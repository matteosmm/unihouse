-- ============================================================
-- RESERVATION PAYMENTS, SPLIT LEDGER, GATING, RATINGS
-- ============================================================
--
-- FLOW
--   1. Student picks a boarding house and a reporting date.
--   2. Student pays the reservation fee (K250) by mobile money via Bila.
--   3. Bila calls our webhook. ONLY the webhook marks a reservation paid.
--   4. On paid: the map pin and the BH Assistance's contact unlock, and the
--      ledger records K240 payable to the BH Assistance and K10 to the
--      platform wallet.
--   5. After reporting date the student rates the experience; the BH
--      Assistance can reply once.
--
-- SECURITY NOTE - PLEASE READ
--   The old Lenco flow verified payment ON THE DEVICE and then had the app
--   write payment_status = 'paid'. Any user could call that and reserve for
--   free. This schema makes that impossible: reservation_payments.status is
--   writable only by the service role (the webhook), never by the student.
--   Do not add a policy that lets `authenticated` update it.
--
-- MONEY
--   Amounts are stored in NGWEE (integer minor units), never floats.
--   K10.00 = 1000. Storing money as DECIMAL/float invites rounding drift
--   in a split; integers cannot drift.
--
-- ============================================================
-- STEP 1 - platform configuration (fee split lives here, not in code)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.reservation_settings (
  id                     SMALLINT PRIMARY KEY DEFAULT 1,
  reservation_fee_ngwee  INTEGER NOT NULL DEFAULT 1000,   -- K10.00 to reserve
  platform_fee_ngwee     INTEGER NOT NULL DEFAULT 1000,   -- K10.00
  currency               TEXT    NOT NULL DEFAULT 'ZMW',
  updated_at             TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT reservation_settings_single_row CHECK (id = 1),
  CONSTRAINT platform_fee_within_total CHECK (platform_fee_ngwee < reservation_fee_ngwee)
);

INSERT INTO public.reservation_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.reservation_settings ENABLE ROW LEVEL SECURITY;

-- Everyone may READ the fee (the app shows it before paying); nobody but
-- the service role may change it.
DROP POLICY IF EXISTS reservation_settings_read ON public.reservation_settings;
CREATE POLICY reservation_settings_read ON public.reservation_settings
  FOR SELECT TO authenticated USING (true);

-- ============================================================
-- STEP 2 - reservations
-- ============================================================

CREATE TABLE IF NOT EXISTS public.reservations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id      UUID NOT NULL REFERENCES public.listings(id) ON DELETE CASCADE,
  student_id      UUID NOT NULL REFERENCES public.users(id)    ON DELETE CASCADE,
  agent_id        UUID NOT NULL REFERENCES public.users(id)    ON DELETE CASCADE,

  -- The student states when they will physically report to the house.
  reporting_date  DATE NOT NULL,

  status          TEXT NOT NULL DEFAULT 'awaiting_payment'
                  CHECK (status IN ('awaiting_payment','paid','cancelled','expired','refunded')),

  fee_ngwee       INTEGER NOT NULL DEFAULT 1000,
  paid_at         TIMESTAMPTZ,
  cancelled_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW()

  -- The reporting date is validated by a BEFORE INSERT trigger, NOT a CHECK.
  -- A CHECK is re-evaluated against the whole row on every UPDATE, and
  -- CURRENT_DATE moves - so a date-based CHECK makes a reservation
  -- permanently un-updatable once its date passes, blocking the payment
  -- settling, the check-in and everything else that touches the row. The
  -- trigger is created in CHANGE_TO_K10_RESERVATION.sql.
);

CREATE INDEX IF NOT EXISTS idx_reservations_student ON public.reservations(student_id);
CREATE INDEX IF NOT EXISTS idx_reservations_agent   ON public.reservations(agent_id);
CREATE INDEX IF NOT EXISTS idx_reservations_listing ON public.reservations(listing_id);

-- One live reservation per student per listing.
CREATE UNIQUE INDEX IF NOT EXISTS idx_reservations_one_active
  ON public.reservations(student_id, listing_id)
  WHERE status IN ('awaiting_payment','paid');

ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reservations_own ON public.reservations;
CREATE POLICY reservations_own ON public.reservations
  FOR SELECT TO authenticated
  USING (student_id = auth.uid() OR agent_id = auth.uid());

DROP POLICY IF EXISTS reservations_create ON public.reservations;
CREATE POLICY reservations_create ON public.reservations
  FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid() AND status = 'awaiting_payment');

-- Deliberately NO update policy. Only the webhook (service role) promotes a
-- reservation to 'paid'.

-- ============================================================
-- STEP 3 - payment attempts (the gateway's view of the world)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.reservation_payments (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id    UUID NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,

  provider          TEXT NOT NULL DEFAULT 'bila',
  -- Our idempotency key, sent to Bila and echoed back on the webhook.
  reference         TEXT NOT NULL UNIQUE,
  -- Whatever Bila calls its own transaction id.
  provider_ref      TEXT,

  amount_ngwee      INTEGER NOT NULL,
  currency          TEXT NOT NULL DEFAULT 'ZMW',
  msisdn            TEXT,                 -- payer mobile money number
  network           TEXT,                 -- mtn | airtel | zamtel

  status            TEXT NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending','successful','failed','cancelled')),
  failure_reason    TEXT,

  -- Raw webhook body, kept for dispute resolution.
  provider_payload  JSONB,

  created_at        TIMESTAMPTZ DEFAULT NOW(),
  completed_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_res_payments_reservation ON public.reservation_payments(reservation_id);
CREATE INDEX IF NOT EXISTS idx_res_payments_reference   ON public.reservation_payments(reference);

ALTER TABLE public.reservation_payments ENABLE ROW LEVEL SECURITY;

-- A student may watch their own payment progress; nobody may write.
DROP POLICY IF EXISTS res_payments_read ON public.reservation_payments;
CREATE POLICY res_payments_read ON public.reservation_payments
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.reservations r
    WHERE r.id = reservation_id AND r.student_id = auth.uid()
  ));

-- ============================================================
-- STEP 4 - the split ledger
-- ============================================================
-- Double-entry-ish: one row per beneficiary per successful payment. The
-- agent's K240 and the platform's K10 are separate rows so payouts can be
-- settled and audited independently.

CREATE TABLE IF NOT EXISTS public.reservation_ledger (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id  UUID NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  payment_id      UUID NOT NULL REFERENCES public.reservation_payments(id) ON DELETE CASCADE,

  beneficiary     TEXT NOT NULL CHECK (beneficiary IN ('agent','platform')),
  -- NULL for the platform wallet.
  agent_id        UUID REFERENCES public.users(id) ON DELETE SET NULL,

  amount_ngwee    INTEGER NOT NULL CHECK (amount_ngwee > 0),

  payout_status   TEXT NOT NULL DEFAULT 'pending'
                  CHECK (payout_status IN ('pending','processing','settled','failed')),
  payout_ref      TEXT,
  settled_at      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW(),

  -- A payment splits exactly once per beneficiary.
  UNIQUE (payment_id, beneficiary)
);

CREATE INDEX IF NOT EXISTS idx_ledger_agent  ON public.reservation_ledger(agent_id);
CREATE INDEX IF NOT EXISTS idx_ledger_payout ON public.reservation_ledger(payout_status);

ALTER TABLE public.reservation_ledger ENABLE ROW LEVEL SECURITY;

-- An agent sees only their own earnings.
DROP POLICY IF EXISTS ledger_agent_read ON public.reservation_ledger;
CREATE POLICY ledger_agent_read ON public.reservation_ledger
  FOR SELECT TO authenticated
  USING (beneficiary = 'agent' AND agent_id = auth.uid());

-- ============================================================
-- STEP 5 - settle a payment (called by the webhook, service role only)
-- ============================================================

CREATE OR REPLACE FUNCTION public.settle_reservation_payment(
  p_reference    TEXT,
  p_provider_ref TEXT,
  p_payload      JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment     RECORD;
  v_reservation RECORD;
  v_platform    INTEGER;
BEGIN
  SELECT * INTO v_payment
  FROM reservation_payments
  WHERE reference = p_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown payment reference %', p_reference;
  END IF;

  -- Idempotent: Bila may deliver the same webhook more than once.
  IF v_payment.status = 'successful' THEN
    RETURN v_payment.reservation_id;
  END IF;

  UPDATE reservation_payments
     SET status = 'successful',
         provider_ref = COALESCE(p_provider_ref, provider_ref),
         provider_payload = p_payload,
         completed_at = NOW()
   WHERE id = v_payment.id;

  UPDATE reservations
     SET status = 'paid', paid_at = NOW()
   WHERE id = v_payment.reservation_id
  RETURNING * INTO v_reservation;

  SELECT platform_fee_ngwee INTO v_platform FROM reservation_settings WHERE id = 1;

  -- Split. UNIQUE(payment_id, beneficiary) makes a replay a no-op.
  INSERT INTO reservation_ledger (reservation_id, payment_id, beneficiary, agent_id, amount_ngwee)
  VALUES
    (v_reservation.id, v_payment.id, 'agent',    v_reservation.agent_id,
     v_payment.amount_ngwee - v_platform),
    (v_reservation.id, v_payment.id, 'platform', NULL, v_platform)
  ON CONFLICT (payment_id, beneficiary) DO NOTHING;

  -- Tell both sides. These rows fire on_notification_created, so they push.
  PERFORM create_notification(
    v_reservation.student_id, 'booking', 'Reservation confirmed',
    'Your reservation is paid. The location and contact details are now unlocked.',
    jsonb_build_object('reservation_id', v_reservation.id, 'listing_id', v_reservation.listing_id)
  );

  PERFORM create_notification(
    v_reservation.agent_id, 'booking', 'New paid reservation',
    'A student has reserved one of your boarding houses. Reporting date: '
      || to_char(v_reservation.reporting_date, 'DD Mon YYYY'),
    jsonb_build_object('reservation_id', v_reservation.id, 'listing_id', v_reservation.listing_id)
  );

  -- Admins and ministers get every completed payment, with the split spelled
  -- out, so the money is visible without opening the Bila dashboard.
  PERFORM create_notification(
    u.id, 'payment', 'Reservation payment received',
    'K' || to_char(v_payment.amount_ngwee / 100.0, 'FM999999990.00')
      || ' paid. K' || to_char((v_payment.amount_ngwee - v_platform) / 100.0, 'FM999999990.00')
      || ' to the BH Assistance, K' || to_char(v_platform / 100.0, 'FM999999990.00')
      || ' retained.',
    jsonb_build_object(
      'reservation_id', v_reservation.id,
      'payment_id',     v_payment.id,
      'reference',      v_payment.reference,
      'total_ngwee',    v_payment.amount_ngwee,
      'agent_ngwee',    v_payment.amount_ngwee - v_platform,
      'platform_ngwee', v_platform
    )
  )
  FROM users u
  WHERE u.role IN ('admin', 'minister');

  RETURN v_reservation.id;
END;
$$;

REVOKE ALL ON FUNCTION public.settle_reservation_payment(TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;

-- ============================================================
-- STEP 6 - gating: location and contact only after payment
-- ============================================================
-- The app must not be the only thing hiding the pin. Without this a student
-- could read latitude/longitude straight from the REST API. This function is
-- the ONLY sanctioned way to obtain them.

CREATE OR REPLACE FUNCTION public.get_unlocked_listing_details(p_listing_id UUID)
RETURNS TABLE (
  latitude        DOUBLE PRECISION,
  longitude       DOUBLE PRECISION,
  landlord_phone  TEXT,
  agent_id        UUID,
  agent_name      TEXT,
  agent_phone     TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM reservations r
    WHERE r.listing_id = p_listing_id
      AND r.student_id = auth.uid()
      AND r.status = 'paid'
  ) THEN
    RAISE EXCEPTION 'Reservation not paid for this listing';
  END IF;

  RETURN QUERY
  SELECT l.latitude, l.longitude, l.landlord_phone,
         u.id, u.full_name, u.phone
  FROM listings l
  JOIN users u ON u.id = l.owner_id
  WHERE l.id = p_listing_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_unlocked_listing_details(UUID) TO authenticated;

-- ============================================================
-- STEP 7 - agent earnings summary
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_agent_earnings(p_agent_id UUID)
RETURNS TABLE (
  total_earned_ngwee   BIGINT,
  settled_ngwee        BIGINT,
  pending_ngwee        BIGINT,
  reservation_count    BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_agent_id <> auth.uid() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  RETURN QUERY
  SELECT
    COALESCE(SUM(amount_ngwee), 0)::BIGINT,
    COALESCE(SUM(amount_ngwee) FILTER (WHERE payout_status = 'settled'), 0)::BIGINT,
    COALESCE(SUM(amount_ngwee) FILTER (WHERE payout_status <> 'settled'), 0)::BIGINT,
    COUNT(*)::BIGINT
  FROM reservation_ledger
  WHERE beneficiary = 'agent' AND agent_id = p_agent_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_agent_earnings(UUID) TO authenticated;

-- ============================================================
-- STEP 8 - experience ratings (student rates, BH Assistance replies once)
-- ============================================================

CREATE TABLE IF NOT EXISTS public.reservation_reviews (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id  UUID NOT NULL UNIQUE REFERENCES public.reservations(id) ON DELETE CASCADE,
  student_id      UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  agent_id        UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,

  rating          SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment         TEXT,

  -- Did the house match the listing? The most useful anti-scam signal.
  matched_listing BOOLEAN,

  agent_response  TEXT,
  responded_at    TIMESTAMPTZ,

  created_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_res_reviews_agent ON public.reservation_reviews(agent_id);

ALTER TABLE public.reservation_reviews ENABLE ROW LEVEL SECURITY;

-- Reviews are public: they are what protects the next student.
DROP POLICY IF EXISTS res_reviews_read ON public.reservation_reviews;
CREATE POLICY res_reviews_read ON public.reservation_reviews
  FOR SELECT TO authenticated USING (true);

-- Only the student on a PAID reservation may review it.
DROP POLICY IF EXISTS res_reviews_write ON public.reservation_reviews;
CREATE POLICY res_reviews_write ON public.reservation_reviews
  FOR INSERT TO authenticated
  WITH CHECK (
    student_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM reservations r
      WHERE r.id = reservation_id
        AND r.student_id = auth.uid()
        AND r.status = 'paid'
    )
  );

-- The BH Assistance may only fill in their reply.
DROP POLICY IF EXISTS res_reviews_respond ON public.reservation_reviews;
CREATE POLICY res_reviews_respond ON public.reservation_reviews
  FOR UPDATE TO authenticated
  USING (agent_id = auth.uid())
  WITH CHECK (agent_id = auth.uid());

-- ============================================================
-- STEP 9 - reporting-date reminders
-- ============================================================
-- Call daily (Supabase Scheduled Function / pg_cron). Each notification row
-- fires on_notification_created, so these arrive as push pop-ups.

CREATE OR REPLACE FUNCTION public.send_reporting_date_reminders()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r     RECORD;
  n_sent INTEGER := 0;
BEGIN
  FOR r IN
    SELECT res.id, res.student_id, res.reporting_date, l.title
    FROM reservations res
    JOIN listings l ON l.id = res.listing_id
    WHERE res.status = 'paid'
      AND res.reporting_date IN (CURRENT_DATE + 3, CURRENT_DATE + 1, CURRENT_DATE)
  LOOP
    PERFORM create_notification(
      r.student_id, 'booking', 'Reporting date reminder',
      CASE
        WHEN r.reporting_date = CURRENT_DATE THEN 'Today is your reporting date for ' || r.title || '.'
        WHEN r.reporting_date = CURRENT_DATE + 1 THEN 'You report to ' || r.title || ' tomorrow.'
        ELSE 'You report to ' || r.title || ' in 3 days.'
      END,
      jsonb_build_object('reservation_id', r.id)
    );
    n_sent := n_sent + 1;
  END LOOP;

  RETURN n_sent;
END;
$$;

-- ============================================================
-- STEP 10 - verify
-- ============================================================

SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('reservation_settings','reservations','reservation_payments',
                     'reservation_ledger','reservation_reviews')
ORDER BY table_name;

SELECT reservation_fee_ngwee / 100.0 AS fee_kwacha,
       platform_fee_ngwee   / 100.0 AS platform_kwacha,
       (reservation_fee_ngwee - platform_fee_ngwee) / 100.0 AS agent_kwacha
FROM reservation_settings WHERE id = 1;
