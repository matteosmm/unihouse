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
-- ONE PAYOUT PER RESERVATION
--   Each paid reservation sends its own K240 transfer, immediately, rather
--   than batching a week's earnings. It costs one transfer fee per booking,
--   but the assistance is paid the moment the student pays and every
--   transfer maps 1:1 to a reservation, which makes disputes trivial to
--   trace. `payouts` is still the transfer record; each one now points at a
--   single ledger row.
--
-- THE K10 IS NOT TRANSFERRED
--   The K250 collects into the platform wallet and K240 leaves it. The K10
--   is simply what remains - it is already in the wallet. Sending it
--   anywhere would mean paying a transfer fee to move your own money to
--   yourself. The ledger still records it so the split is auditable.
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

DROP FUNCTION IF EXISTS public.claim_agent_payout(UUID);

-- Claims exactly ONE ledger row - one reservation's K240 - and creates the
-- payout for it. FOR UPDATE SKIP LOCKED means a concurrent run cannot claim
-- the same row; it simply finds nothing and moves on.
CREATE OR REPLACE FUNCTION public.claim_ledger_payout(p_ledger_id UUID)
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
  v_row    RECORD;
  v_agent  RECORD;
  v_payout UUID;
  v_ref    TEXT;
BEGIN
  SELECT id, agent_id, amount_ngwee, reservation_id
    INTO v_row
    FROM reservation_ledger
   WHERE id = p_ledger_id
     AND beneficiary = 'agent'
     AND payout_status = 'pending'
   FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    RETURN;  -- already claimed, already paid, or locked by another run
  END IF;

  SELECT id, payout_msisdn, payout_operator, payout_name, full_name
    INTO v_agent
    FROM users WHERE id = v_row.agent_id;

  IF NOT FOUND OR COALESCE(v_agent.payout_msisdn, '') = ''
     OR COALESCE(v_agent.payout_operator, '') = '' THEN
    RETURN;  -- no payout details on file; stays pending until they add them
  END IF;

  -- Reference carries the reservation, so a transfer in the Bila dashboard
  -- can be traced straight back to the booking it paid for.
  v_ref := 'PO-' || substr(v_row.reservation_id::text, 1, 8) || '-'
           || upper(to_hex((extract(epoch from now()))::bigint));

  INSERT INTO payouts (agent_id, amount_ngwee, reference, msisdn, operator, recipient_name)
  VALUES (v_row.agent_id, v_row.amount_ngwee, v_ref, v_agent.payout_msisdn,
          v_agent.payout_operator, COALESCE(v_agent.payout_name, v_agent.full_name))
  RETURNING id INTO v_payout;

  UPDATE reservation_ledger
     SET payout_status = 'processing', payout_id = v_payout
   WHERE id = v_row.id;

  RETURN QUERY
  SELECT v_payout, v_ref, v_row.amount_ngwee, v_agent.payout_msisdn,
         v_agent.payout_operator, COALESCE(v_agent.payout_name, v_agent.full_name);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_ledger_payout(UUID) FROM PUBLIC, anon, authenticated;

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

DROP FUNCTION IF EXISTS public.list_agents_awaiting_payout();

-- Individual unpaid ledger rows. Normally empty: a payout fires the moment
-- the student pays. Rows appear here only when a transfer failed, or when
-- the assistance had not yet saved their payout number. The sweep retries
-- these.
CREATE OR REPLACE FUNCTION public.list_pending_ledger_payouts()
RETURNS TABLE (
  ledger_id          UUID,
  agent_id           UUID,
  reservation_id     UUID,
  amount_ngwee       INTEGER,
  has_payout_details BOOLEAN
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT l.id, l.agent_id, l.reservation_id, l.amount_ngwee,
         (COALESCE(u.payout_msisdn, '') <> '' AND COALESCE(u.payout_operator, '') <> '')
  FROM reservation_ledger l
  JOIN users u ON u.id = l.agent_id
  WHERE l.beneficiary = 'agent' AND l.payout_status = 'pending'
  ORDER BY l.created_at;
$$;

REVOKE ALL ON FUNCTION public.list_pending_ledger_payouts() FROM PUBLIC, anon, authenticated;

-- ============================================================
-- STEP 6 - verify
-- ============================================================

SELECT column_name FROM information_schema.columns
WHERE table_schema='public' AND table_name='users'
  AND column_name LIKE 'payout%'
ORDER BY column_name;

-- Should be empty in steady state; anything here is a retry waiting.
SELECT * FROM public.list_pending_ledger_payouts();
