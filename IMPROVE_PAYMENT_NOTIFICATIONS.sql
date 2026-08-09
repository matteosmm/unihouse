-- =============================================================================
-- Payment notifications: tell the assistance what sold, tell admins about
-- every movement of money
-- =============================================================================
-- Two gaps this closes.
--
-- 1. The assistance was told "A student has reserved one of your boarding
--    houses" - not WHICH house, not by whom, and not what they earned. With
--    several listings that message is close to useless.
--
-- 2. Admins were notified when money came IN (a reservation payment) but not
--    when it went OUT (a payout to an assistance) and not when it failed. A
--    failed payout is the one an admin most needs to see, because someone is
--    owed money and nothing is retrying it visibly.
--
-- Both functions are replaced whole rather than patched, because a CREATE OR
-- REPLACE cannot edit part of a body. The logic outside the notifications is
-- unchanged from SETUP_RESERVATION_PAYMENTS.sql and SETUP_AGENT_PAYOUTS.sql.
--
-- Every create_notification row fires on_notification_created, which is what
-- turns it into a push. If pushes are not arriving, that trigger is the thing
-- to check - not this file.
--
-- Run this AFTER SETUP_RESERVATION_PAYMENTS.sql and SETUP_AGENT_PAYOUTS.sql.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Reservation settled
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
  v_payment      RECORD;
  v_reservation  RECORD;
  v_platform     INTEGER;
  v_agent_share  INTEGER;
  v_listing      TEXT;
  v_student      TEXT;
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
  v_agent_share := v_payment.amount_ngwee - v_platform;

  -- Split. UNIQUE(payment_id, beneficiary) makes a replay a no-op.
  INSERT INTO reservation_ledger (reservation_id, payment_id, beneficiary, agent_id, amount_ngwee)
  VALUES
    (v_reservation.id, v_payment.id, 'agent',    v_reservation.agent_id, v_agent_share),
    (v_reservation.id, v_payment.id, 'platform', NULL, v_platform)
  ON CONFLICT (payment_id, beneficiary) DO NOTHING;

  -- Names for the messages. Best-effort: a missing title must never fail a
  -- settled payment, so both fall back rather than raising.
  SELECT title INTO v_listing FROM listings WHERE id = v_reservation.listing_id;
  SELECT full_name INTO v_student FROM users WHERE id = v_reservation.student_id;

  v_listing := COALESCE(v_listing, 'your boarding house');
  v_student := COALESCE(v_student, 'A student');

  -- Every one of these carries `reference`. That is what the app keys the
  -- receipt off - tapping a notification with a reference opens the printable
  -- receipt rather than a list screen. Leave it out and the receipt is
  -- unreachable from the notification.
  PERFORM create_notification(
    v_reservation.student_id, 'booking', 'Reservation confirmed',
    'Your reservation is paid. The location and contact details are now unlocked. '
      || 'Tap to open your receipt.',
    jsonb_build_object(
      'reservation_id', v_reservation.id,
      'listing_id',     v_reservation.listing_id,
      'reference',      v_payment.reference
    )
  );

  -- Names the house, the student, the money and the date. With several
  -- listings, an assistance needs all four to know what just happened.
  PERFORM create_notification(
    v_reservation.agent_id, 'booking', 'Payment received - ' || v_listing,
    v_student || ' has paid K'
      || to_char(v_payment.amount_ngwee / 100.0, 'FM999999990.00')
      || ' to reserve ' || v_listing || '. You earn K'
      || to_char(v_agent_share / 100.0, 'FM999999990.00')
      || ', sent to your mobile money shortly. Reporting date: '
      || to_char(v_reservation.reporting_date, 'DD Mon YYYY') || '.',
    jsonb_build_object(
      'reservation_id', v_reservation.id,
      'listing_id',     v_reservation.listing_id,
      'listing_title',  v_listing,
      'student_id',     v_reservation.student_id,
      'amount_ngwee',   v_payment.amount_ngwee,
      'earning_ngwee',  v_agent_share,
      'reference',      v_payment.reference
    )
  );

  -- Admins and ministers get every completed payment, with the split spelled
  -- out, so the money is visible without opening the Bila dashboard.
  PERFORM create_notification(
    u.id, 'payment', 'Payment in - K'
      || to_char(v_payment.amount_ngwee / 100.0, 'FM999999990.00'),
    v_student || ' paid K' || to_char(v_payment.amount_ngwee / 100.0, 'FM999999990.00')
      || ' for ' || v_listing || '. K' || to_char(v_agent_share / 100.0, 'FM999999990.00')
      || ' to the BH Assistance, K' || to_char(v_platform / 100.0, 'FM999999990.00')
      || ' retained.',
    jsonb_build_object(
      'reservation_id', v_reservation.id,
      'payment_id',     v_payment.id,
      'reference',      v_payment.reference,
      'listing_title',  v_listing,
      'total_ngwee',    v_payment.amount_ngwee,
      'agent_ngwee',    v_agent_share,
      'platform_ngwee', v_platform
    )
  )
  FROM users u
  WHERE u.role IN ('admin', 'minister');

  RETURN v_reservation.id;
END;
$$;

REVOKE ALL ON FUNCTION public.settle_reservation_payment(TEXT, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Payout settled or failed
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.settle_agent_payout(
  p_reference    TEXT,
  p_provider_ref TEXT DEFAULT NULL,
  p_success      BOOLEAN DEFAULT TRUE,
  p_reason       TEXT DEFAULT NULL,
  p_payload      JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payout     RECORD;
  v_agent_name TEXT;
  v_amount     TEXT;
BEGIN
  SELECT * INTO v_payout
  FROM payouts
  WHERE reference = p_reference
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Unknown payout reference %', p_reference;
  END IF;

  IF v_payout.status = 'settled' THEN
    RETURN v_payout.id;  -- idempotent: webhook re-delivery
  END IF;

  SELECT full_name INTO v_agent_name FROM users WHERE id = v_payout.agent_id;
  v_agent_name := COALESCE(v_agent_name, 'a BH Assistance');
  v_amount := to_char(v_payout.amount_ngwee / 100.0, 'FM999999990.00');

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
      'K' || v_amount || ' has been sent to your mobile money account.',
      jsonb_build_object('payout_id', v_payout.id)
    );

    -- Money leaving the wallet is as much an admin's business as money
    -- arriving, and this is the only record of it outside Bila.
    PERFORM create_notification(
      u.id, 'payment', 'Payout out - K' || v_amount,
      'K' || v_amount || ' paid to ' || v_agent_name || '.',
      jsonb_build_object(
        'payout_id',    v_payout.id,
        'agent_id',     v_payout.agent_id,
        'reference',    p_reference,
        'amount_ngwee', v_payout.amount_ngwee,
        'outcome',      'settled'
      )
    )
    FROM users u
    WHERE u.role IN ('admin', 'minister');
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

    -- The one an admin most needs: someone is owed money and the automatic
    -- retry may keep failing for the same reason (a wrong payout number).
    PERFORM create_notification(
      u.id, 'payment', 'Payout FAILED - K' || v_amount,
      'K' || v_amount || ' to ' || v_agent_name || ' failed: '
        || COALESCE(p_reason, 'unknown error') || '. It is queued for retry.',
      jsonb_build_object(
        'payout_id',    v_payout.id,
        'agent_id',     v_payout.agent_id,
        'reference',    p_reference,
        'amount_ngwee', v_payout.amount_ngwee,
        'outcome',      'failed',
        'reason',       p_reason
      )
    )
    FROM users u
    WHERE u.role IN ('admin', 'minister');
  END IF;

  RETURN v_payout.id;
END;
$$;

REVOKE ALL ON FUNCTION public.settle_agent_payout(TEXT, TEXT, BOOLEAN, TEXT, JSONB)
  FROM PUBLIC, anon, authenticated;

-- =============================================================================
-- Verify
-- =============================================================================
-- Both should list one row:
--   SELECT proname FROM pg_proc WHERE proname = 'settle_reservation_payment';
--   SELECT proname FROM pg_proc WHERE proname = 'settle_agent_payout';
--
-- After the next real payment, the assistance's notification should name the
-- listing and the amount:
--   SELECT title, message FROM notifications
--    WHERE type IN ('booking','payment')
--    ORDER BY created_at DESC LIMIT 10;
-- =============================================================================
