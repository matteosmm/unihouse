-- =============================================================================
-- Two-hour response window on paid reservations
-- =============================================================================
-- A student pays K250 and the BH Assistance goes quiet. Until now nobody knew
-- until the student complained. This surfaces it: if the assistance has not
-- replied in the listing chat within two hours of the payment settling, admins
-- are told and can message the assistance directly.
--
-- "Replied" means a message from the ASSISTANCE in the chat for that listing.
-- A student sending three messages into silence is exactly the case this is
-- meant to catch, so only the assistance's own messages count.
--
-- Run this AFTER SETUP_RESERVATION_PAYMENTS.sql.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Remember which ones we have already escalated
-- -----------------------------------------------------------------------------
-- Without this the sweep would notify every admin about the same silent
-- reservation on every run, which trains people to ignore the notification.
ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS escalated_at timestamptz;

COMMENT ON COLUMN public.reservations.escalated_at IS
  'When admins were alerted that the BH Assistance had not replied within the response window. NULL means not yet escalated.';

-- How long an assistance has to reply. One place, so it can be tuned without
-- editing two functions.
CREATE OR REPLACE FUNCTION public.agent_response_window()
RETURNS interval LANGUAGE sql IMMUTABLE AS $$ SELECT interval '2 hours' $$;

-- -----------------------------------------------------------------------------
-- 2. Has the assistance replied on this reservation?
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.agent_has_replied(p_reservation_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM reservations r
    JOIN chats c
      ON c.listing_id = r.listing_id
     AND c.buyer_id  = r.student_id
     AND c.seller_id = r.agent_id
    JOIN chat_messages m
      ON m.chat_id = c.id
     AND m.sender_id = r.agent_id
     -- Only messages sent AFTER the money landed count. A greeting from
     -- before the payment is not a response to it.
     AND m.created_at >= r.paid_at
    WHERE r.id = p_reservation_id
  );
$$;

-- -----------------------------------------------------------------------------
-- 3. The list an admin sees
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.list_unanswered_paid_reservations();

CREATE OR REPLACE FUNCTION public.list_unanswered_paid_reservations()
RETURNS TABLE (
  reservation_id   uuid,
  listing_id       uuid,
  listing_title    text,
  paid_at          timestamptz,
  hours_waiting    numeric,
  student_id       uuid,
  student_name     text,
  student_phone    text,
  agent_id         uuid,
  agent_name       text,
  agent_phone      text,
  escalated_at     timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM users u
     WHERE u.id = auth.uid() AND u.role IN ('admin', 'minister')
  ) THEN
    RAISE EXCEPTION 'Staff only';
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    r.listing_id,
    COALESCE(l.title, 'Listing'),
    r.paid_at,
    ROUND(EXTRACT(EPOCH FROM (now() - r.paid_at)) / 3600.0, 1),
    s.id, s.full_name, s.phone,
    a.id, a.full_name, a.phone,
    r.escalated_at
  FROM reservations r
  JOIN users s        ON s.id = r.student_id
  LEFT JOIN users a   ON a.id = r.agent_id
  LEFT JOIN listings l ON l.id = r.listing_id
  WHERE r.status = 'paid'
    AND r.paid_at IS NOT NULL
    AND r.paid_at < now() - public.agent_response_window()
    -- Once the student has moved in the conversation has served its purpose.
    AND r.checked_in_at IS NULL
    AND NOT public.agent_has_replied(r.id)
  ORDER BY r.paid_at ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.list_unanswered_paid_reservations() FROM public;
GRANT EXECUTE ON FUNCTION public.list_unanswered_paid_reservations() TO authenticated;

-- -----------------------------------------------------------------------------
-- 4. The sweep
-- -----------------------------------------------------------------------------
-- Notifies admins and ministers once per reservation, and nudges the
-- assistance at the same time - most silences are someone who missed the
-- notification, not someone refusing to answer, and a reminder resolves those
-- without anyone having to intervene.
--
-- Schedule hourly with pg_cron:
--   SELECT cron.schedule('escalate-unanswered-reservations', '0 * * * *',
--     $cron$ SELECT public.escalate_unanswered_reservations(); $cron$);
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.escalate_unanswered_reservations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row     RECORD;
  v_count   integer := 0;
  v_listing text;
  v_student text;
  v_agent   text;
BEGIN
  FOR v_row IN
    SELECT r.*
    FROM reservations r
    WHERE r.status = 'paid'
      AND r.paid_at IS NOT NULL
      AND r.paid_at < now() - public.agent_response_window()
      AND r.checked_in_at IS NULL
      AND r.escalated_at IS NULL
      AND NOT public.agent_has_replied(r.id)
  LOOP
    SELECT title INTO v_listing FROM listings WHERE id = v_row.listing_id;
    SELECT full_name INTO v_student FROM users WHERE id = v_row.student_id;
    SELECT full_name INTO v_agent   FROM users WHERE id = v_row.agent_id;

    v_listing := COALESCE(v_listing, 'a listing');
    v_student := COALESCE(v_student, 'A student');
    v_agent   := COALESCE(v_agent, 'the BH Assistance');

    -- Mark BEFORE notifying. If a notification fails we would rather miss one
    -- alert than send the same one every hour forever.
    UPDATE reservations SET escalated_at = now() WHERE id = v_row.id;

    BEGIN
      PERFORM create_notification(
        u.id, 'system', 'No reply from ' || v_agent,
        v_student || ' paid for ' || v_listing || ' over two hours ago and '
          || v_agent || ' has not replied. Tap to message them.',
        jsonb_build_object(
          'type',           'agent_unresponsive',
          'reservation_id', v_row.id,
          'listing_id',     v_row.listing_id,
          'agent_id',       v_row.agent_id,
          'student_id',     v_row.student_id
        )
      )
      FROM users u
      WHERE u.role IN ('admin', 'minister');

      -- The assistance gets one too. Most silences are a missed notification.
      PERFORM create_notification(
        v_row.agent_id, 'booking', 'A student is waiting for you',
        v_student || ' paid for ' || v_listing
          || ' over two hours ago and has had no reply. Please message them now.',
        jsonb_build_object(
          'type',           'booking',
          'reservation_id', v_row.id,
          'listing_id',     v_row.listing_id
        )
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;  -- notifications are a courtesy, never fail the sweep
    END;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.escalate_unanswered_reservations() FROM public;
GRANT EXECUTE ON FUNCTION public.escalate_unanswered_reservations() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. Let staff open a chat with an assistance
-- -----------------------------------------------------------------------------
-- The chats table is buyer/seller shaped and its RLS only lets the two
-- participants in, so an admin cannot simply INSERT one. This creates (or
-- finds) an admin-to-assistance chat against the listing, with the admin in
-- the buyer slot. Idempotent, so tapping twice reopens the same thread.
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.staff_open_agent_chat(uuid, uuid);

CREATE OR REPLACE FUNCTION public.staff_open_agent_chat(
  p_agent_id   uuid,
  p_listing_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_staff uuid := auth.uid();
  v_chat  uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM users u
     WHERE u.id = v_staff AND u.role IN ('admin', 'minister')
  ) THEN
    RAISE EXCEPTION 'Staff only';
  END IF;

  SELECT id INTO v_chat
  FROM chats
  WHERE listing_id = p_listing_id
    AND buyer_id  = v_staff
    AND seller_id = p_agent_id
  LIMIT 1;

  IF v_chat IS NOT NULL THEN
    RETURN v_chat;
  END IF;

  INSERT INTO chats (listing_id, buyer_id, seller_id)
  VALUES (p_listing_id, v_staff, p_agent_id)
  RETURNING id INTO v_chat;

  RETURN v_chat;
END;
$$;

REVOKE ALL ON FUNCTION public.staff_open_agent_chat(uuid, uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.staff_open_agent_chat(uuid, uuid) TO authenticated;

-- =============================================================================
-- Verify
-- =============================================================================
--   SELECT * FROM public.list_unanswered_paid_reservations();
--   SELECT public.escalate_unanswered_reservations();   -- returns how many it alerted
--
-- To test without waiting two hours, temporarily shorten the window:
--   CREATE OR REPLACE FUNCTION public.agent_response_window()
--   RETURNS interval LANGUAGE sql IMMUTABLE AS $$ SELECT interval '1 minute' $$;
-- ...then set it back to '2 hours'.
-- =============================================================================
