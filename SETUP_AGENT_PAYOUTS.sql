-- ============================================================
-- AGENT PAYOUTS  (Option 1: collect to platform wallet, then transfer out)
-- ============================================================
--
-- Run AFTER SETUP_RESERVATION_PAYMENTS.sql.
--
-- HOW MONEY MOVES
--   K250 collects into the platform Bila wallet. settle_reservation_payment
--   writes two ledger rows: K240 payable to the BH Assistance, K10 retained.
--   This script adds the machinery that turns those K240 rows into actual
--   mobile money transfers.
--
-- WHY A PAYOUTS TABLE RATHER THAN PAYING EACH LEDGER ROW
--   Bila charges per transfer. An assistance with six reservations this week
--   should receive one K1,440 transfer, not six K240 ones. `payouts` is the
--   real transfer; ledger rows point at it. Reconciliation stays exact
--   because the payout amount is the sum of its rows.
--
-- THE RULE THAT PREVENTS DOUBLE PAYMENT
--   Rows are claimed - flipped pending -> processing and stamped with a
--   payout_id - inside one transaction BEFORE Bila is called. A second
--   invocation finds nothing to claim. Never call Bila first and record
--   after: a timeout would then pay twice.
--
-- ============================================================
-- STEP 1 - where an assistance gets paid
-- ============================================================

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS payout_msisdn   TEXT,
  ADD COLUMN IF NOT EXISTS payout_operator TEXT,
  -- Name as Bila's resolve endpoint returns it. Storing it lets us warn when
  -- the mobile money account name does not match the account holder.
  ADD COLUMN IF NOT EXISTS payout_name     TEXT,
  ADD COLUMN IF NOT EXISTS payout_verified BOOLEAN DEFAULT FALSE;

COMMENT ON COLUMN public.users.payout_operator IS 'airtel | mtn | zamtel';

-- ============================================================
-- STEP 2 - payouts
-- ============================================================

CREATE TABLE IF NOT EXISTS public.payouts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,

  amount_ngwee   INTEGER NOT NULL CHECK (amount_ngwee > 0),
  currency       TEXT NOT NULL DEFAULT 'ZMW',

  -- Our idempotency key, echoed back on the transfer webhook.
  reference      TEXT NOT NULL UNIQUE,
  provider_ref   TEXT,

  msisdn         TEXT NOT NULL,
  operator       TEXT NOT NULL,
  recipient_name TEXT,

  status         TEXT NOT NULL DEFAULT 'processing'
                 CHECK (status IN ('processing','settled','failed')),
  failure_reason TEXT,

  provider_payload JSONB,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  settled_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_payouts_agent  ON public.payouts(agent_id);
CREATE INDEX IF NOT EXISTS idx_payouts_status ON public.payouts(status);

ALTER TABLE public.payouts ENABLE ROW LEVEL SECURITY;

-- An assistance sees their own payouts and nothing else. No write policy:
-- payouts are created and settled only by the service role.
DROP POLICY IF EXISTS payouts_own ON public.payouts;
CREATE POLICY payouts_own ON public.payouts
  FOR SELECT TO authenticated USING (agent_id = auth.uid());

ALTER TABLE public.reservation_ledger
  ADD COLUMN IF NOT EXISTS payout_id UUID REFERENCES public.payouts(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_ledger_payout_id ON public.reservation_ledger(payout_id);

-- ============================================================
-- STEP 3 - claim what is owed (atomic; the anti-double-pay step)
-- ============================================================
-- Returns the payout row to send, or NULL when there is nothing owing.
-- FOR UPDATE SKIP LOCKED means two concurrent runs never claim the same
-- rows; the second simply finds none.

CREATE OR REPLACE FUNCTION public.claim_agent_payout(p_agent_id UUID)
RETURNS TABLE (
  payout_id      UUID,
  reference      TEXT,
  amount_ngwee   INTEGER,
  msisdn         TEXT,
  operator       TEXT,
  recipient_name TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_agent   RECORD;
  v_total   INTEGER;
  v_payout  UUID;
  v_ref     TEXT;
  v_ids     UUID[];
BEGIN
  SELECT id, payout_msisdn, payout_operator, payout_name, full_name
    INTO v_agent
    FROM users WHERE id = p_agent_id;

  IF NOT FOUND OR COALESCE(v_agent.payout_msisdn, '') = ''
     OR COALESCE(v_agent.payout_operator, '') = '' THEN
    RETURN;  -- no payout details on file
  END IF;

  SELECT array_agg(id), COALESCE(SUM(amount_ngwee), 0)
    INTO v_ids, v_total
  FROM (
    SELECT id, amount_ngwee
    FROM reservation_ledger
    WHERE beneficiary = 'agent'
      AND agent_id = p_agent_id
      AND payout_status = 'pending'
    FOR UPDATE SKIP LOCKED
  ) claimable;

  IF v_ids IS NULL OR v_total <= 0 THEN
    RETURN;
  END IF;

  v_ref := 'PO-' || substr(p_agent_id::text, 1, 8) || '-'
           || upper(to_hex((extract(epoch from now()))::bigint));

  INSERT INTO payouts (agent_id, amount_ngwee, reference, msisdn, operator, recipient_name)
  VALUES (p_agent_id, v_total, v_ref, v_agent.payout_msisdn, v_agent.payout_operator,
          COALESCE(v_agent.payout_name, v_agent.full_name))
  RETURNING id INTO v_payout;

  UPDATE reservation_ledger
     SET payout_status = 'processing', payout_id = v_payout
   WHERE id = ANY(v_ids);

  RETURN QUERY
  SELECT v_payout, v_ref, v_total, v_agent.payout_msisdn, v_agent.payout_operator,
         COALESCE(v_agent.payout_name, v_agent.full_name);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_agent_payout(UUID) FROM PUBLIC, anon, authenticated;

-- ============================================================
-- STEP 4 - settle or reverse a payout (called by the transfer webhook)
-- ============================================================

CREATE OR REPLACE FUNCTION public.settle_agent_payout(
  p_reference    TEXT,
  p_provider_ref TEXT,
  p_success      BOOLEAN,
  p_reason       TEXT DEFAULT NULL,
  p_payload      JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payout RECORD;
BEGIN
  SELECT * INTO v_payout FROM payouts WHERE reference = p_reference FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown payout reference %', p_reference;
  END IF;

  IF v_payout.status <> 'processing' THEN
    RETURN v_payout.id;  -- idempotent: webhook re-delivery
  END IF;

  IF p_success THEN
    UPDATE payouts
       SET status = 'settled', provider_ref = COALESCE(p_provider_ref, provider_ref),
           provider_payload = p_payload, settled_at = NOW()
     WHERE id = v_payout.id;

    UPDATE reservation_ledger
       SET payout_status = 'settled', payout_ref = p_reference, settled_at = NOW()
     WHERE payout_id = v_payout.id;

    PERFORM create_notification(
      v_payout.agent_id, 'payment', 'Payout sent',
      'K' || to_char(v_payout.amount_ngwee / 100.0, 'FM999999990.00')
        || ' has been sent to your mobile money account.',
      jsonb_build_object('payout_id', v_payout.id)
    );
  ELSE
    UPDATE payouts
       SET status = 'failed', failure_reason = p_reason,
           provider_payload = p_payload
     WHERE id = v_payout.id;

    -- Return the money to the queue so the next run retries it. Without
    -- this the earnings would be stranded in 'processing' forever.
    UPDATE reservation_ledger
       SET payout_status = 'pending', payout_id = NULL
     WHERE payout_id = v_payout.id;

    PERFORM create_notification(
      v_payout.agent_id, 'payment', 'Payout failed',
      'We could not send your payout: ' || COALESCE(p_reason, 'unknown error')
        || '. Check your payout number in your profile.',
      jsonb_build_object('payout_id', v_payout.id)
    );
  END IF;

  RETURN v_payout.id;
END;
$$;

REVOKE ALL ON FUNCTION public.settle_agent_payout(TEXT, TEXT, BOOLEAN, TEXT, JSONB) FROM PUBLIC, anon, authenticated;

-- ============================================================
-- STEP 5 - who is owed money right now
-- ============================================================

CREATE OR REPLACE FUNCTION public.list_agents_awaiting_payout()
RETURNS TABLE (agent_id UUID, amount_ngwee BIGINT, has_payout_details BOOLEAN)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT l.agent_id,
         SUM(l.amount_ngwee)::BIGINT,
         (COALESCE(u.payout_msisdn, '') <> '' AND COALESCE(u.payout_operator, '') <> '')
  FROM reservation_ledger l
  JOIN users u ON u.id = l.agent_id
  WHERE l.beneficiary = 'agent' AND l.payout_status = 'pending'
  GROUP BY l.agent_id, u.payout_msisdn, u.payout_operator;
$$;

REVOKE ALL ON FUNCTION public.list_agents_awaiting_payout() FROM PUBLIC, anon, authenticated;

-- ============================================================
-- STEP 6 - verify
-- ============================================================

SELECT column_name FROM information_schema.columns
WHERE table_schema='public' AND table_name='users'
  AND column_name LIKE 'payout%'
ORDER BY column_name;

SELECT * FROM public.list_agents_awaiting_payout();
