-- =============================================================================
-- Printable payment receipts
-- =============================================================================
-- One function that returns everything a receipt needs for any payment the
-- platform takes, and decides who is allowed to see it.
--
-- WHY A FUNCTION AND NOT A VIEW
--   A receipt spans users, listings, reservations, payments and the ledger,
--   and three different roles need three different rights to it. Expressing
--   that as RLS across five tables would mean opening each of them wider than
--   the receipt itself. SECURITY DEFINER with one explicit authorisation check
--   keeps the tables shut and the rule in one readable place.
--
-- WHO CAN OPEN ONE
--   the student who paid, the BH Assistance who was paid, admins, ministers.
--   Nobody else, whatever reference they guess.
--
-- Covers both payment kinds, told apart by the reference prefix:
--   UH-  reservation (K250, split K240 / K10)
--   MS-  marketplace subscription (K5 a week)
--
-- Run this AFTER SETUP_RESERVATION_PAYMENTS.sql and
-- SETUP_MARKETPLACE_SUBSCRIPTION.sql.
-- =============================================================================

DROP FUNCTION IF EXISTS public.get_payment_receipt(text);

CREATE OR REPLACE FUNCTION public.get_payment_receipt(p_reference text)
RETURNS TABLE (
  kind              text,      -- 'reservation' | 'marketplace'
  reference         text,
  provider_ref      text,
  status            text,
  paid_at           timestamptz,
  amount_ngwee      integer,
  currency          text,
  msisdn            text,
  network           text,
  -- Who paid
  payer_id          uuid,
  payer_name        text,
  payer_email       text,
  payer_phone       text,
  -- What for
  description       text,
  listing_id        uuid,
  listing_title     text,
  listing_location  text,
  reporting_date    date,
  -- Who received (reservation only)
  agent_id          uuid,
  agent_name        text,
  agent_ngwee       integer,
  platform_ngwee    integer,
  -- Marketplace only
  period_end        timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller    uuid := auth.uid();
  v_is_staff  boolean;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM users u
     WHERE u.id = v_caller AND u.role IN ('admin', 'minister')
  ) INTO v_is_staff;

  -- ---------------------------------------------------------------------
  -- Reservation payment
  -- ---------------------------------------------------------------------
  IF p_reference LIKE 'UH-%' THEN
    RETURN QUERY
    SELECT
      'reservation'::text,
      rp.reference,
      rp.provider_ref,
      rp.status,
      COALESCE(rp.completed_at, rp.created_at),
      rp.amount_ngwee,
      rp.currency,
      rp.msisdn,
      rp.network,
      s.id, s.full_name, s.email, s.phone,
      'Boarding house reservation fee'::text,
      l.id, l.title, COALESCE(l.pinned_address, l.location),
      r.reporting_date,
      a.id, a.full_name,
      led_agent.amount_ngwee,
      led_plat.amount_ngwee,
      NULL::timestamptz
    FROM reservation_payments rp
    JOIN reservations r ON r.id = rp.reservation_id
    JOIN users s        ON s.id = r.student_id
    LEFT JOIN users a   ON a.id = r.agent_id
    LEFT JOIN listings l ON l.id = r.listing_id
    LEFT JOIN reservation_ledger led_agent
           ON led_agent.payment_id = rp.id AND led_agent.beneficiary = 'agent'
    LEFT JOIN reservation_ledger led_plat
           ON led_plat.payment_id = rp.id AND led_plat.beneficiary = 'platform'
    WHERE rp.reference = p_reference
      -- The authorisation check. Written into the WHERE clause rather than a
      -- separate lookup so there is no window where the row is read before the
      -- caller is checked.
      AND (v_is_staff OR r.student_id = v_caller OR r.agent_id = v_caller);

    RETURN;
  END IF;

  -- ---------------------------------------------------------------------
  -- Marketplace subscription
  -- ---------------------------------------------------------------------
  IF p_reference LIKE 'MS-%' THEN
    RETURN QUERY
    SELECT
      'marketplace'::text,
      mp.reference,
      mp.provider_ref,
      mp.status,
      COALESCE(mp.completed_at, mp.created_at),
      mp.amount_ngwee,
      mp.currency,
      mp.msisdn,
      mp.network,
      u.id, u.full_name, u.email, u.phone,
      'Marketplace selling access'::text,
      NULL::uuid, NULL::text, NULL::text,
      NULL::date,
      NULL::uuid, NULL::text,
      NULL::integer, mp.amount_ngwee,
      ms.current_period_end
    FROM marketplace_subscription_payments mp
    JOIN users u ON u.id = mp.user_id
    LEFT JOIN marketplace_subscriptions ms ON ms.user_id = mp.user_id
    WHERE mp.reference = p_reference
      AND (v_is_staff OR mp.user_id = v_caller);

    RETURN;
  END IF;

  -- Unknown prefix: return nothing rather than raising, so a stale
  -- notification opens an empty receipt instead of an error screen.
  RETURN;
END;
$$;

REVOKE ALL ON FUNCTION public.get_payment_receipt(text) FROM public;
GRANT EXECUTE ON FUNCTION public.get_payment_receipt(text) TO authenticated;

-- -----------------------------------------------------------------------------
-- List the receipts a caller may open
-- -----------------------------------------------------------------------------
-- Backs a "Receipts" list. Same authorisation rule as above; staff see all.
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.list_my_receipts(integer);

CREATE OR REPLACE FUNCTION public.list_my_receipts(p_limit integer DEFAULT 50)
RETURNS TABLE (
  kind         text,
  reference    text,
  paid_at      timestamptz,
  amount_ngwee integer,
  description  text,
  status       text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller   uuid := auth.uid();
  v_is_staff boolean;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM users u
     WHERE u.id = v_caller AND u.role IN ('admin', 'minister')
  ) INTO v_is_staff;

  RETURN QUERY
  (
    SELECT 'reservation'::text, rp.reference,
           COALESCE(rp.completed_at, rp.created_at),
           rp.amount_ngwee,
           COALESCE(l.title, 'Boarding house reservation'),
           rp.status
      FROM reservation_payments rp
      JOIN reservations r  ON r.id = rp.reservation_id
      LEFT JOIN listings l ON l.id = r.listing_id
     WHERE rp.status = 'successful'
       AND (v_is_staff OR r.student_id = v_caller OR r.agent_id = v_caller)
    UNION ALL
    SELECT 'marketplace'::text, mp.reference,
           COALESCE(mp.completed_at, mp.created_at),
           mp.amount_ngwee,
           'Marketplace selling access',
           mp.status
      FROM marketplace_subscription_payments mp
     WHERE mp.status = 'successful'
       AND (v_is_staff OR mp.user_id = v_caller)
  )
  ORDER BY 3 DESC
  LIMIT GREATEST(p_limit, 1);
END;
$$;

REVOKE ALL ON FUNCTION public.list_my_receipts(integer) FROM public;
GRANT EXECUTE ON FUNCTION public.list_my_receipts(integer) TO authenticated;

-- =============================================================================
-- Verify
-- =============================================================================
--   SELECT * FROM public.list_my_receipts(10);
--   SELECT * FROM public.get_payment_receipt('UH-xxxxxxxx-XXXX');
--
-- Signed in as an unrelated student, get_payment_receipt on someone else's
-- reference must return zero rows.
-- =============================================================================
