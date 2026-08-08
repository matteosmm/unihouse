-- =============================================================================
-- Reservation fee becomes K10, and the K240 is paid to the assistance directly
-- =============================================================================
-- Old model: the student paid K250 to the platform, the platform kept K10 and
-- transferred K240 on to the BH Assistance.
--
-- New model:
--   * The student pays K10 to reserve. All of it stays in the platform wallet.
--     That K10 unlocks the location and the contact details, exactly as before.
--   * The remaining K240 is settled between the student and the assistance -
--     in person, or through the app. Paying it through the app is still a Bila
--     collection into the platform wallet followed by a transfer out to the
--     assistance, because Bila cannot move money between two customers
--     directly; the platform keeps nothing from it.
--
-- The two payments live in the same table, told apart by `kind`. That keeps one
-- settle path, one webhook, one receipt function - rather than a parallel set
-- of tables that would drift out of step with the first one.
--
-- Run this AFTER SETUP_RESERVATION_PAYMENTS.sql (and after
-- IMPROVE_PAYMENT_NOTIFICATIONS.sql, which this supersedes for the settle
-- function).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Prices
-- -----------------------------------------------------------------------------
-- The old CHECK required the platform fee to be strictly LESS than the
-- reservation fee. Under the new model they are the same number, so it has to
-- go before the values can be set.
ALTER TABLE public.reservation_settings
  DROP CONSTRAINT IF EXISTS platform_fee_within_total;

ALTER TABLE public.reservation_settings
  ADD COLUMN IF NOT EXISTS balance_fee_ngwee integer NOT NULL DEFAULT 24000; -- K240.00

ALTER TABLE public.reservation_settings
  ADD CONSTRAINT platform_fee_within_total
  CHECK (platform_fee_ngwee <= reservation_fee_ngwee);

UPDATE public.reservation_settings
   SET reservation_fee_ngwee = 1000,   -- K10.00 to reserve
       platform_fee_ngwee    = 1000,   -- all of it is ours
       balance_fee_ngwee     = 24000   -- K240.00 owed to the assistance
 WHERE id = 1;

-- -----------------------------------------------------------------------------
-- reporting_date_not_past has to stop being a CHECK
-- -----------------------------------------------------------------------------
-- It was written as CHECK (reporting_date >= CURRENT_DATE - 1). A CHECK is
-- re-evaluated against the WHOLE row on every UPDATE, and CURRENT_DATE moves.
-- So the moment a reservation's reporting date passes, that row becomes
-- permanently un-updatable - and the update is rejected no matter which column
-- you were actually touching.
--
-- That breaks far more than this migration. Every one of these updates a
-- reservation and would fail on any row whose date has gone by:
--
--   settle_reservation_payment      marking it paid
--   mark_balance_paid_in_person     recording the K240
--   confirm_check_in                the student saying they moved in
--   escalate_unanswered_reservations  the two-hour sweep
--
-- A student paying for a house they report to tomorrow is fine; one paying for
-- a house they were due at yesterday would have the settle throw, after their
-- money had already left. The rule is only ever meant to apply when the
-- reservation is CREATED, so it becomes a BEFORE INSERT trigger.
ALTER TABLE public.reservations
  DROP CONSTRAINT IF EXISTS reporting_date_not_past;

CREATE OR REPLACE FUNCTION public.check_reporting_date_not_past()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- Same one-day grace the CHECK allowed, for timezone edges.
  IF NEW.reporting_date < CURRENT_DATE - 1 THEN
    RAISE EXCEPTION 'The reporting date cannot be in the past';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reporting_date_not_past ON public.reservations;
CREATE TRIGGER trg_reporting_date_not_past
  BEFORE INSERT ON public.reservations
  FOR EACH ROW
  EXECUTE FUNCTION public.check_reporting_date_not_past();

-- Reservations froze the price onto their own row at creation time, back when
-- each assistance could set their own fee. Any row created before this change
-- still says 25000, and an unpaid one would keep prompting the handset for
-- K250 while every screen in the app said K10.
--
-- Only the unpaid ones. A reservation that has already been paid is a
-- historical record: rewriting its fee would make its receipt disagree with
-- the money that actually moved.
UPDATE public.reservations
   SET fee_ngwee = 1000
 WHERE status <> 'paid'
   AND fee_ngwee <> 1000;

-- New rows default to the live figure, so a stale app build that inserts a
-- reservation without reading the settings first cannot reintroduce K250.
ALTER TABLE public.reservations
  ALTER COLUMN fee_ngwee SET DEFAULT 1000;

-- -----------------------------------------------------------------------------
-- 2. Two kinds of payment
-- -----------------------------------------------------------------------------
ALTER TABLE public.reservation_payments
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'reservation';

DO $$
BEGIN
  ALTER TABLE public.reservation_payments
    ADD CONSTRAINT reservation_payments_kind_check
    CHECK (kind IN ('reservation', 'balance'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

COMMENT ON COLUMN public.reservation_payments.kind IS
  'reservation = the K10 that unlocks the listing; balance = the K240 owed to the BH Assistance.';

-- How the K240 was settled, if it has been.
ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS balance_status text NOT NULL DEFAULT 'unpaid';

DO $$
BEGIN
  ALTER TABLE public.reservations
    ADD CONSTRAINT reservations_balance_status_check
    CHECK (balance_status IN ('unpaid', 'paid_in_app', 'paid_in_person'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS balance_settled_at timestamptz;

-- -----------------------------------------------------------------------------
-- 3. Settle
-- -----------------------------------------------------------------------------
-- One function, branching on the payment's kind. Still idempotent: Bila
-- re-delivers webhooks, and the app polls verify alongside them.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.settle_reservation_payment(
  p_reference    TEXT,
  p_provider_ref TEXT DEFAULT NULL,
  p_payload      JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payment     RECORD;
  v_reservation RECORD;
  v_listing     TEXT;
  v_student     TEXT;
BEGIN
  SELECT * INTO v_payment
  FROM reservation_payments
  WHERE reference = p_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown payment reference %', p_reference;
  END IF;

  IF v_payment.status = 'successful' THEN
    RETURN v_payment.reservation_id;   -- replay
  END IF;

  UPDATE reservation_payments
     SET status = 'successful',
         provider_ref = COALESCE(p_provider_ref, provider_ref),
         provider_payload = p_payload,
         completed_at = NOW()
   WHERE id = v_payment.id;

  SELECT * INTO v_reservation FROM reservations WHERE id = v_payment.reservation_id;

  SELECT title INTO v_listing FROM listings WHERE id = v_reservation.listing_id;
  SELECT full_name INTO v_student FROM users WHERE id = v_reservation.student_id;
  v_listing := COALESCE(v_listing, 'a boarding house');
  v_student := COALESCE(v_student, 'A student');

  -- =========================================================================
  -- The K240 owed to the assistance, paid through the app
  -- =========================================================================
  IF v_payment.kind = 'balance' THEN
    UPDATE reservations
       SET balance_status = 'paid_in_app', balance_settled_at = NOW()
     WHERE id = v_reservation.id;

    -- The whole amount is the assistance's. The platform keeps nothing from
    -- this one; it only passes through our wallet because Bila cannot move
    -- money between two customers directly.
    INSERT INTO reservation_ledger
          (reservation_id, payment_id, beneficiary, agent_id, amount_ngwee)
    VALUES (v_reservation.id, v_payment.id, 'agent', v_reservation.agent_id,
            v_payment.amount_ngwee)
    ON CONFLICT (payment_id, beneficiary) DO NOTHING;

    BEGIN
      PERFORM create_notification(
        v_reservation.agent_id, 'payment', 'Payment received - ' || v_listing,
        v_student || ' has paid you K'
          || to_char(v_payment.amount_ngwee / 100.0, 'FM999999990.00')
          || ' for ' || v_listing || '. It is on its way to your mobile money.',
        jsonb_build_object(
          'reservation_id', v_reservation.id,
          'listing_id',     v_reservation.listing_id,
          'amount_ngwee',   v_payment.amount_ngwee,
          'reference',      v_payment.reference
        )
      );

      PERFORM create_notification(
        v_reservation.student_id, 'payment', 'Payment sent',
        'You paid K' || to_char(v_payment.amount_ngwee / 100.0, 'FM999999990.00')
          || ' for ' || v_listing || '. Tap to open your receipt.',
        jsonb_build_object(
          'reservation_id', v_reservation.id,
          'listing_id',     v_reservation.listing_id,
          'reference',      v_payment.reference
        )
      );

      PERFORM create_notification(
        u.id, 'payment', 'Balance paid - K'
          || to_char(v_payment.amount_ngwee / 100.0, 'FM999999990.00'),
        v_student || ' paid the balance for ' || v_listing
          || ' through the app. The full amount goes to the BH Assistance.',
        jsonb_build_object(
          'reservation_id', v_reservation.id,
          'reference',      v_payment.reference,
          'amount_ngwee',   v_payment.amount_ngwee,
          'platform_ngwee', 0
        )
      )
      FROM users u
      WHERE u.role IN ('admin', 'minister');
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;

    RETURN v_reservation.id;
  END IF;

  -- =========================================================================
  -- The K10 that unlocks the listing
  -- =========================================================================
  UPDATE reservations
     SET status = 'paid', paid_at = NOW()
   WHERE id = v_reservation.id
  RETURNING * INTO v_reservation;

  -- All of it is the platform's, so there is no agent row and nothing to pay
  -- out. This is why the automatic transfer no longer fires on a reservation.
  INSERT INTO reservation_ledger
        (reservation_id, payment_id, beneficiary, agent_id, amount_ngwee)
  VALUES (v_reservation.id, v_payment.id, 'platform', NULL, v_payment.amount_ngwee)
  ON CONFLICT (payment_id, beneficiary) DO NOTHING;

  BEGIN
    PERFORM create_notification(
      v_reservation.student_id, 'booking', 'Reservation confirmed',
      'The location and contact details are unlocked. The balance is paid '
        || 'directly to the BH Assistance - in person or through the app. '
        || 'Tap to open your receipt.',
      jsonb_build_object(
        'reservation_id', v_reservation.id,
        'listing_id',     v_reservation.listing_id,
        'reference',      v_payment.reference
      )
    );

    PERFORM create_notification(
      v_reservation.agent_id, 'booking', 'New reservation - ' || v_listing,
      v_student || ' has reserved ' || v_listing
        || ' and can now see your contact details. They will settle the '
        || 'balance with you directly. Reporting date: '
        || to_char(v_reservation.reporting_date, 'DD Mon YYYY') || '.',
      jsonb_build_object(
        'reservation_id', v_reservation.id,
        'listing_id',     v_reservation.listing_id,
        'listing_title',  v_listing,
        'student_id',     v_reservation.student_id,
        'reference',      v_payment.reference
      )
    );

    PERFORM create_notification(
      u.id, 'payment', 'Reservation fee - K'
        || to_char(v_payment.amount_ngwee / 100.0, 'FM999999990.00'),
      v_student || ' paid the reservation fee for ' || v_listing
        || '. The full amount is retained.',
      jsonb_build_object(
        'reservation_id', v_reservation.id,
        'payment_id',     v_payment.id,
        'reference',      v_payment.reference,
        'total_ngwee',    v_payment.amount_ngwee,
        'agent_ngwee',    0,
        'platform_ngwee', v_payment.amount_ngwee
      )
    )
    FROM users u
    WHERE u.role IN ('admin', 'minister');
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN v_reservation.id;
END;
$$;

REVOKE ALL ON FUNCTION public.settle_reservation_payment(TEXT, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. Settling the balance in cash
-- -----------------------------------------------------------------------------
-- Either side can record it, because either side might be the one holding the
-- phone when the money changes hands. Recorded, never enforced - the app has
-- no way to know whether cash actually moved, and pretending otherwise would
-- be worse than saying plainly that this is a note both parties agreed to.
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.mark_balance_paid_in_person(uuid);

CREATE OR REPLACE FUNCTION public.mark_balance_paid_in_person(p_reservation_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_res    RECORD;
BEGIN
  SELECT * INTO v_res FROM reservations WHERE id = p_reservation_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found';
  END IF;

  IF v_caller <> v_res.student_id AND v_caller <> v_res.agent_id THEN
    RAISE EXCEPTION 'Only the student or the BH Assistance can record this';
  END IF;

  IF v_res.status <> 'paid' THEN
    RAISE EXCEPTION 'Reserve the listing first';
  END IF;

  -- Never overwrite a real in-app payment with a cash note.
  IF v_res.balance_status = 'paid_in_app' THEN
    RETURN;
  END IF;

  UPDATE reservations
     SET balance_status = 'paid_in_person', balance_settled_at = NOW()
   WHERE id = p_reservation_id;

  BEGIN
    PERFORM create_notification(
      CASE WHEN v_caller = v_res.student_id THEN v_res.agent_id ELSE v_res.student_id END,
      'booking', 'Balance marked as paid',
      'The balance for this reservation was recorded as settled in person. '
        || 'If that is wrong, raise it now.',
      jsonb_build_object('reservation_id', p_reservation_id)
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_balance_paid_in_person(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.mark_balance_paid_in_person(uuid) TO authenticated;

-- =============================================================================
-- Verify
-- =============================================================================
--   SELECT reservation_fee_ngwee, platform_fee_ngwee, balance_fee_ngwee
--     FROM reservation_settings WHERE id = 1;      -- 1000 / 1000 / 24000
--
-- Nothing unpaid should still be carrying the old price:
--   SELECT count(*) FROM reservations WHERE status <> 'paid' AND fee_ngwee <> 1000;  -- 0
--
-- Existing K250 reservations are untouched: their payments keep kind
-- 'reservation', their ledger rows keep the old split, and any agent payout
-- already queued still runs.
-- =============================================================================
