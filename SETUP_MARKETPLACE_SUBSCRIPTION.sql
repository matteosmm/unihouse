-- =============================================================================
-- Marketplace upload access: K5 per week
-- =============================================================================
-- Students used to request marketplace upload access and wait for an admin to
-- approve it by hand. This replaces that queue with a K5/week subscription paid
-- through Bila: pay, access opens for seven days, pay again to extend.
--
-- Money is stored in NGWEE (integer), never kwacha floats, for the same reason
-- reservations are: 5.00 has no exact binary representation and a subscription
-- that renews weekly would drift.
--
-- Admins keep the ability to grant access by hand - setting
-- users.can_upload_marketplace directly still works and is treated as a
-- permanent grant, because such a user has no subscription row to expire.
--
-- Run this in the Supabase SQL editor.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Price, in one place
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marketplace_subscription_settings (
  id                integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  price_ngwee       integer NOT NULL DEFAULT 500,   -- K5.00
  period_days       integer NOT NULL DEFAULT 7,
  currency          text    NOT NULL DEFAULT 'ZMW',
  updated_at        timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.marketplace_subscription_settings (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.marketplace_subscription_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anyone can read the price" ON public.marketplace_subscription_settings;
CREATE POLICY "anyone can read the price"
  ON public.marketplace_subscription_settings FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "admins set the price" ON public.marketplace_subscription_settings;
CREATE POLICY "admins set the price"
  ON public.marketplace_subscription_settings FOR UPDATE
  TO authenticated
  USING (EXISTS (SELECT 1 FROM public.users u WHERE u.id = auth.uid() AND u.role = 'admin'));

-- -----------------------------------------------------------------------------
-- 2. One subscription per user
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marketplace_subscriptions (
  user_id             uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  status              text NOT NULL DEFAULT 'inactive'
                        CHECK (status IN ('inactive', 'active')),
  current_period_end  timestamptz,
  last_paid_at        timestamptz,
  total_paid_ngwee    bigint NOT NULL DEFAULT 0,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.marketplace_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read own subscription" ON public.marketplace_subscriptions;
CREATE POLICY "read own subscription"
  ON public.marketplace_subscriptions FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.users u
               WHERE u.id = auth.uid() AND u.role IN ('admin', 'minister'))
  );

-- No INSERT/UPDATE policy on purpose. Only the settle RPC (SECURITY DEFINER)
-- writes here; a client that could write its own row could grant itself
-- unlimited free access.

-- -----------------------------------------------------------------------------
-- 3. Payment attempts
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marketplace_subscription_payments (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  provider          text NOT NULL DEFAULT 'bila',
  reference         text NOT NULL UNIQUE,
  amount_ngwee      integer NOT NULL,
  currency          text NOT NULL DEFAULT 'ZMW',
  msisdn            text,
  network           text,
  status            text NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending', 'successful', 'failed', 'cancelled')),
  provider_ref      text,
  provider_payload  jsonb,
  failure_reason    text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  completed_at      timestamptz
);

CREATE INDEX IF NOT EXISTS marketplace_sub_payments_user_idx
  ON public.marketplace_subscription_payments (user_id, created_at DESC);

ALTER TABLE public.marketplace_subscription_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read own payments" ON public.marketplace_subscription_payments;
CREATE POLICY "read own payments"
  ON public.marketplace_subscription_payments FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.users u
               WHERE u.id = auth.uid() AND u.role IN ('admin', 'minister'))
  );

-- -----------------------------------------------------------------------------
-- 4. Settle a successful payment
-- -----------------------------------------------------------------------------
-- Called by the bila-payments edge function from BOTH the webhook and the
-- verify poll, so it must be idempotent: settling the same reference twice
-- must not hand out two weeks of access.
--
-- Extends from whichever is later - now, or the end of the period already
-- paid for - so paying early tops up rather than throwing away the remainder.
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.settle_marketplace_subscription(text, text, jsonb);

CREATE OR REPLACE FUNCTION public.settle_marketplace_subscription(
  p_reference   text,
  p_provider_ref text DEFAULT NULL,
  p_payload     jsonb DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment   public.marketplace_subscription_payments%ROWTYPE;
  v_days      integer;
  v_new_end   timestamptz;
BEGIN
  -- FOR UPDATE serialises a webhook and a verify poll arriving together.
  SELECT * INTO v_payment
  FROM public.marketplace_subscription_payments
  WHERE reference = p_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No marketplace subscription payment for reference %', p_reference;
  END IF;

  -- Already settled. Return the user so the caller still gets an answer.
  IF v_payment.status = 'successful' THEN
    RETURN v_payment.user_id;
  END IF;

  SELECT period_days INTO v_days
  FROM public.marketplace_subscription_settings WHERE id = 1;
  v_days := COALESCE(v_days, 7);

  UPDATE public.marketplace_subscription_payments
     SET status = 'successful',
         provider_ref = COALESCE(p_provider_ref, provider_ref),
         provider_payload = COALESCE(p_payload, provider_payload),
         completed_at = now()
   WHERE id = v_payment.id;

  INSERT INTO public.marketplace_subscriptions AS s
        (user_id, status, current_period_end, last_paid_at, total_paid_ngwee)
  VALUES (v_payment.user_id,
          'active',
          now() + make_interval(days => v_days),
          now(),
          v_payment.amount_ngwee)
  ON CONFLICT (user_id) DO UPDATE
    SET status = 'active',
        -- GREATEST, so paying before the week is up adds to what is left
        -- instead of resetting it.
        current_period_end = GREATEST(now(), COALESCE(s.current_period_end, now()))
                             + make_interval(days => v_days),
        last_paid_at = now(),
        total_paid_ngwee = s.total_paid_ngwee + v_payment.amount_ngwee,
        updated_at = now()
  RETURNING current_period_end INTO v_new_end;

  -- The flag the rest of the app already reads.
  UPDATE public.users
     SET can_upload_marketplace = true,
         marketplace_permission_requested = false
   WHERE id = v_payment.user_id;

  -- Tell them, and tell the admins money came in.
  BEGIN
    INSERT INTO public.notifications (user_id, type, title, message, data, read)
    VALUES (
      v_payment.user_id,
      'marketplace',
      'Marketplace access is open',
      'Your K' || to_char(v_payment.amount_ngwee / 100.0, 'FM999990.00') ||
      ' payment went through. You can post items until ' ||
      to_char(v_new_end, 'DD Mon YYYY') || '. Tap to open your receipt.',
      -- `reference` is what the app keys the printable receipt off. The type
      -- is 'payment' rather than 'marketplace' for the same reason: that is
      -- the type the receipt route matches on.
      jsonb_build_object(
        'type', 'payment',
        'period_end', v_new_end,
        'reference', v_payment.reference
      ),
      false
    );

    INSERT INTO public.notifications (user_id, type, title, message, data, read)
    SELECT u.id,
           'payment',
           'Marketplace subscription paid',
           COALESCE(payer.full_name, 'A student') || ' paid K' ||
             to_char(v_payment.amount_ngwee / 100.0, 'FM999990.00') ||
             ' for marketplace access.',
           jsonb_build_object(
             'type', 'payment',
             'student_id', v_payment.user_id,
             'reference', v_payment.reference
           ),
           false
    FROM public.users u
    CROSS JOIN (SELECT full_name FROM public.users WHERE id = v_payment.user_id) payer
    WHERE u.role IN ('admin', 'minister');
  EXCEPTION WHEN OTHERS THEN
    -- Notifications are a courtesy. Never let one fail a settled payment -
    -- the money has already moved.
    NULL;
  END;

  RETURN v_payment.user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.settle_marketplace_subscription(text, text, jsonb) FROM public;
-- service_role only: this is the function that grants paid access.
GRANT EXECUTE ON FUNCTION public.settle_marketplace_subscription(text, text, jsonb) TO service_role;

-- -----------------------------------------------------------------------------
-- 5. Expiry
-- -----------------------------------------------------------------------------
-- A weekly subscription that never lapses is not a subscription. This closes
-- access for anyone whose paid period has ended.
--
-- Deliberately safe to call from anywhere and by anyone: it only ever REVOKES,
-- it only touches rows with an expired subscription, and it takes no arguments,
-- so the worst a hostile caller can do is enforce the rule.
--
-- Users with no subscription row are untouched - that is how an admin's manual
-- grant survives.
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.expire_marketplace_subscriptions();

CREATE OR REPLACE FUNCTION public.expire_marketplace_subscriptions()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
BEGIN
  WITH lapsed AS (
    UPDATE public.marketplace_subscriptions
       SET status = 'inactive', updated_at = now()
     WHERE status = 'active'
       AND current_period_end IS NOT NULL
       AND current_period_end < now()
    RETURNING user_id
  )
  UPDATE public.users u
     SET can_upload_marketplace = false
    FROM lapsed
   WHERE u.id = lapsed.user_id
     -- Staff always keep it; their access has nothing to do with this.
     AND u.role NOT IN ('admin', 'agent', 'minister');

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_marketplace_subscriptions() FROM public;
GRANT EXECUTE ON FUNCTION public.expire_marketplace_subscriptions() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. Schedule the sweep (optional but recommended)
-- -----------------------------------------------------------------------------
-- The app calls expire_marketplace_subscriptions() whenever a student opens the
-- marketplace, which covers the case that matters. This makes it hourly
-- regardless, so a lapsed subscription does not sit "active" in reports.
--
-- Requires the pg_cron extension (Database > Extensions in the dashboard).
--
--   SELECT cron.schedule(
--     'expire-marketplace-subscriptions',
--     '0 * * * *',
--     $cron$ SELECT public.expire_marketplace_subscriptions(); $cron$
--   );
-- =============================================================================

-- =============================================================================
-- Verify
-- =============================================================================
--   SELECT * FROM public.marketplace_subscription_settings;         -- 500 / 7
--   SELECT public.expire_marketplace_subscriptions();               -- 0 on a fresh db
-- =============================================================================
