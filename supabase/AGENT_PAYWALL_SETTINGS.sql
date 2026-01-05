-- =====================================================
-- UniHouse Agent Paywall Settings
-- =====================================================
-- Stores configurable paywall metadata that agents expose to students
-- when collecting reservation fees for their listings.
-- =====================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.agent_paywall_settings (
  agent_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  payment_phone TEXT NOT NULL,
  reservation_fee NUMERIC(10, 2) NOT NULL DEFAULT 250,
  instructions TEXT DEFAULT 'Send mobile money to the number above and upload proof.',
  accepted_methods TEXT[] DEFAULT ARRAY['MTN Money', 'Airtel Money'],
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Keep timestamps fresh
CREATE OR REPLACE FUNCTION public.touch_agent_paywall_settings()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_touch_agent_paywall_settings ON public.agent_paywall_settings;
CREATE TRIGGER trigger_touch_agent_paywall_settings
BEFORE UPDATE ON public.agent_paywall_settings
FOR EACH ROW EXECUTE FUNCTION public.touch_agent_paywall_settings();

-- Enable RLS
ALTER TABLE public.agent_paywall_settings ENABLE ROW LEVEL SECURITY;

-- Policies: agents manage their own record, admins manage all
DROP POLICY IF EXISTS "Agents manage their paywall" ON public.agent_paywall_settings;
CREATE POLICY "Agents manage their paywall"
  ON public.agent_paywall_settings FOR ALL
  USING (agent_id = auth.uid())
  WITH CHECK (agent_id = auth.uid());

DROP POLICY IF EXISTS "Admins manage agent paywall" ON public.agent_paywall_settings;
CREATE POLICY "Admins manage agent paywall"
  ON public.agent_paywall_settings FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Convenience: ensure one row per agent (optional helper)
CREATE OR REPLACE FUNCTION public.ensure_agent_paywall_settings()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.agent_id IS NULL THEN
    NEW.agent_id := auth.uid();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_ensure_agent_paywall_settings ON public.agent_paywall_settings;
CREATE TRIGGER trigger_ensure_agent_paywall_settings
BEFORE INSERT ON public.agent_paywall_settings
FOR EACH ROW EXECUTE FUNCTION public.ensure_agent_paywall_settings();

COMMIT;
