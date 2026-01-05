-- =====================================================
-- UniHouse Agent Billing Schema & Automation
-- =====================================================
-- Creates tables, policies, and helpers for managing agent
-- subscriptions, invoices, and manual payment verification.
-- =====================================================

BEGIN;

-- -----------------------------------------------------
-- 1. Helper function to detect admin role (reusable)
-- -----------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id = auth.uid()
      AND u.role = 'admin'
  );
END;
$$;

-- -----------------------------------------------------
-- 2. User profile additions
-- -----------------------------------------------------
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS agent_trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS agent_subscription_status TEXT CHECK (agent_subscription_status IN ('trial', 'active', 'past_due', 'inactive')),
  ADD COLUMN IF NOT EXISTS agent_subscription_plan TEXT CHECK (agent_subscription_plan IN ('weekly', 'monthly')),
  ADD COLUMN IF NOT EXISTS agent_subscription_renew_at TIMESTAMPTZ;

-- -----------------------------------------------------
-- 3. Billing reference data
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agent_subscription_plans (
  plan TEXT PRIMARY KEY CHECK (plan IN ('weekly', 'monthly')),
  amount NUMERIC(10, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'ZMW',
  duration_days INTEGER NOT NULL CHECK (duration_days > 0),
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO public.agent_subscription_plans (plan, amount, currency, duration_days, description)
VALUES
  ('weekly', 20.00, 'ZMW', 7, 'Access for 7 days at ZMW 20'),
  ('monthly', 200.00, 'ZMW', 30, 'Access for 30 days at ZMW 200')
ON CONFLICT (plan) DO UPDATE
SET amount = EXCLUDED.amount,
    currency = EXCLUDED.currency,
    duration_days = EXCLUDED.duration_days,
    description = EXCLUDED.description;

-- -----------------------------------------------------
-- 4. Invoices
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agent_subscription_invoices (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  plan TEXT NOT NULL REFERENCES public.agent_subscription_plans(plan),
  amount NUMERIC(10, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'ZMW',
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  due_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due', 'paid', 'forgiven', 'void', 'cancelled')),
  paid_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_subscription_invoices_agent ON public.agent_subscription_invoices(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_subscription_invoices_due ON public.agent_subscription_invoices(due_at);

-- Trigger to keep updated_at fresh
CREATE OR REPLACE FUNCTION public.touch_agent_subscription_invoices()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_touch_agent_subscription_invoices ON public.agent_subscription_invoices;
CREATE TRIGGER trigger_touch_agent_subscription_invoices
BEFORE UPDATE ON public.agent_subscription_invoices
FOR EACH ROW EXECUTE FUNCTION public.touch_agent_subscription_invoices();

-- -----------------------------------------------------
-- 5. Manual payment submissions
-- -----------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agent_subscription_payments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  agent_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES public.agent_subscription_invoices(id) ON DELETE SET NULL,
  plan TEXT CHECK (plan IN ('weekly', 'monthly')),
  amount NUMERIC(10, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'ZMW',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
  proof_url TEXT,
  reference TEXT,
  notes TEXT,
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_subscription_payments_agent ON public.agent_subscription_payments(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_subscription_payments_invoice ON public.agent_subscription_payments(invoice_id);
CREATE INDEX IF NOT EXISTS idx_agent_subscription_payments_status ON public.agent_subscription_payments(status);

CREATE OR REPLACE FUNCTION public.touch_agent_subscription_payments()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_touch_agent_subscription_payments ON public.agent_subscription_payments;
CREATE TRIGGER trigger_touch_agent_subscription_payments
BEFORE UPDATE ON public.agent_subscription_payments
FOR EACH ROW EXECUTE FUNCTION public.touch_agent_subscription_payments();

-- -----------------------------------------------------
-- 6. Row Level Security policies for billing tables
-- -----------------------------------------------------
ALTER TABLE public.agent_subscription_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_subscription_payments ENABLE ROW LEVEL SECURITY;

-- Invoices: agents can view their own, admins view all
DROP POLICY IF EXISTS "Agents view their invoices" ON public.agent_subscription_invoices;
DROP POLICY IF EXISTS "Admins manage invoices" ON public.agent_subscription_invoices;

CREATE POLICY "Agents view their invoices"
  ON public.agent_subscription_invoices FOR SELECT
  USING (
    agent_id = auth.uid()
    OR public.is_admin()
  );

CREATE POLICY "Admins manage invoices"
  ON public.agent_subscription_invoices FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Payments: agents manage their submissions, admins verify
DROP POLICY IF EXISTS "Agents view their payments" ON public.agent_subscription_payments;
DROP POLICY IF EXISTS "Agents submit payments" ON public.agent_subscription_payments;
DROP POLICY IF EXISTS "Admins manage payments" ON public.agent_subscription_payments;

CREATE POLICY "Agents view their payments"
  ON public.agent_subscription_payments FOR SELECT
  USING (
    agent_id = auth.uid()
    OR public.is_admin()
  );

CREATE POLICY "Agents submit payments"
  ON public.agent_subscription_payments FOR INSERT
  WITH CHECK (agent_id = auth.uid());

CREATE POLICY "Admins manage payments"
  ON public.agent_subscription_payments FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- -----------------------------------------------------
-- 7. Helper functions
-- -----------------------------------------------------
-- Fetch plan metadata
CREATE OR REPLACE FUNCTION public.get_agent_plan_details(p_plan TEXT)
RETURNS TABLE(plan TEXT, amount NUMERIC, duration_days INTEGER, currency TEXT) AS $$
BEGIN
  RETURN QUERY
  SELECT plan, amount, duration_days, currency
  FROM public.agent_subscription_plans
  WHERE plan = p_plan;
END;
$$ LANGUAGE plpgsql STABLE;

-- Create an invoice for the given agent & plan
CREATE OR REPLACE FUNCTION public.create_agent_invoice(
  p_agent_id UUID,
  p_plan TEXT,
  p_due_at TIMESTAMPTZ DEFAULT NOW()
)
RETURNS UUID AS $$
DECLARE
  v_plan public.agent_subscription_plans%ROWTYPE;
  v_period_start DATE;
  v_period_end DATE;
  v_invoice_id UUID;
BEGIN
  SELECT * INTO v_plan
  FROM public.agent_subscription_plans
  WHERE plan = p_plan;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown plan: %', p_plan USING ERRCODE = 'P0001';
  END IF;

  v_period_start := CURRENT_DATE;
  v_period_end := v_period_start + (v_plan.duration_days - 1);

  INSERT INTO public.agent_subscription_invoices (
    agent_id,
    plan,
    amount,
    currency,
    period_start,
    period_end,
    due_at
  )
  VALUES (
    p_agent_id,
    v_plan.plan,
    v_plan.amount,
    v_plan.currency,
    v_period_start,
    v_period_end,
    p_due_at
  )
  RETURNING id INTO v_invoice_id;

  RETURN v_invoice_id;
END;
$$ LANGUAGE plpgsql;

-- Mark invoice as paid and advance subscription
CREATE OR REPLACE FUNCTION public.mark_agent_invoice_paid(
  p_invoice_id UUID,
  p_payment_id UUID DEFAULT NULL
)
RETURNS VOID AS $$
DECLARE
  v_invoice public.agent_subscription_invoices%ROWTYPE;
  v_duration INTEGER;
BEGIN
  SELECT * INTO v_invoice
  FROM public.agent_subscription_invoices
  WHERE id = p_invoice_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invoice not found';
  END IF;

  SELECT duration_days INTO v_duration
  FROM public.agent_subscription_plans
  WHERE plan = v_invoice.plan;

  UPDATE public.agent_subscription_invoices
  SET status = 'paid',
      paid_at = NOW(),
      notes = COALESCE(notes, '') || CASE WHEN p_payment_id IS NOT NULL THEN '\nPaid via payment ' || p_payment_id::TEXT ELSE '' END
  WHERE id = p_invoice_id;

  UPDATE public.users
  SET agent_subscription_status = 'active',
      agent_subscription_plan = v_invoice.plan,
      agent_subscription_renew_at = v_invoice.due_at + (v_duration || ' days')::INTERVAL
  WHERE id = v_invoice.agent_id;
END;
$$ LANGUAGE plpgsql;

-- Record payment verification
CREATE OR REPLACE FUNCTION public.verify_agent_payment(
  p_payment_id UUID,
  p_invoice_id UUID,
  p_verified_by UUID
)
RETURNS VOID AS $$
BEGIN
  UPDATE public.agent_subscription_payments
  SET status = 'verified',
      verified_at = NOW(),
      verified_by = p_verified_by,
      invoice_id = p_invoice_id
  WHERE id = p_payment_id;

  PERFORM public.mark_agent_invoice_paid(p_invoice_id, p_payment_id);
END;
$$ LANGUAGE plpgsql;

-- Daily billing processor
CREATE OR REPLACE FUNCTION public.process_agent_billing()
RETURNS INTEGER AS $$
DECLARE
  v_processed INTEGER := 0;
  rec RECORD;
  v_plan TEXT;
BEGIN
  FOR rec IN
    SELECT
      u.id,
      u.agent_trial_ends_at,
      u.agent_subscription_status,
      COALESCE(u.agent_subscription_plan, 'weekly') AS desired_plan,
      u.agent_subscription_renew_at
    FROM public.users u
    WHERE u.role = 'agent'
  LOOP
    v_plan := rec.desired_plan;

    IF rec.agent_subscription_status = 'trial' AND rec.agent_trial_ends_at IS NOT NULL AND rec.agent_trial_ends_at <= NOW() THEN
      UPDATE public.users
      SET agent_subscription_status = 'past_due',
          agent_subscription_plan = v_plan,
          agent_subscription_renew_at = NULL
      WHERE id = rec.id;

      PERFORM public.create_agent_invoice(rec.id, v_plan, NOW());
      v_processed := v_processed + 1;

    ELSIF rec.agent_subscription_status = 'active' AND rec.agent_subscription_renew_at IS NOT NULL AND rec.agent_subscription_renew_at <= NOW() THEN
      PERFORM public.create_agent_invoice(rec.id, v_plan, rec.agent_subscription_renew_at);

      UPDATE public.users
      SET agent_subscription_status = 'past_due',
          agent_subscription_renew_at = NULL
      WHERE id = rec.id;

      v_processed := v_processed + 1;

    ELSIF rec.agent_subscription_status = 'past_due' THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.agent_subscription_invoices inv
        WHERE inv.agent_id = rec.id AND inv.status = 'due'
      ) THEN
        PERFORM public.create_agent_invoice(rec.id, v_plan, NOW());
        v_processed := v_processed + 1;
      END IF;
    END IF;
  END LOOP;

  RETURN v_processed;
END;
$$ LANGUAGE plpgsql;

-- -----------------------------------------------------
-- 8. Optional pg_cron scheduling (execute separately)
-- -----------------------------------------------------
-- Example (run at 04:00 every day):
-- SELECT cron.schedule(
--   'agent-billing-daily',
--   '0 4 * * *',
--   $$SELECT public.process_agent_billing();$$
-- );

COMMIT;
