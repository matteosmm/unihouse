-- =============================================================================
-- Keep the spaces count honest
-- =============================================================================
-- A listing that says four spaces when it has none wastes everybody's time:
-- students pay K10 to unlock a house that is full, and the assistance fields
-- calls about a room that is gone.
--
-- Two prompts:
--   1. The moment a student reserves, the assistance is told to update the
--      count. That is when they actually know something changed.
--   2. If they have not touched it a day later, they are reminded once, and
--      admins are told too so somebody can chase it.
--
-- Admins are given the same reach as the owner: they can update the count on
-- ANY listing, and they receive the reminders. Currently only the owner could
-- fix a stale listing, which meant a house nobody could book stayed that way
-- until its assistance came back.
--
-- Run this AFTER SETUP_RESERVATION_PAYMENTS.sql.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Track when the count was last touched
-- -----------------------------------------------------------------------------
ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS availability_updated_at timestamptz;

ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS availability_reminded_at timestamptz;

COMMENT ON COLUMN public.listings.availability_updated_at IS
  'Last time available_rooms changed. Used to tell a stale listing from one that is simply still correct.';

-- Stamp it whenever the number actually moves. A trigger rather than trusting
-- every write path to remember - the count is edited from the assistance app,
-- the admin app, and the reservation flow itself.
CREATE OR REPLACE FUNCTION public.touch_listing_availability()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.available_rooms IS DISTINCT FROM OLD.available_rooms
     OR NEW.available IS DISTINCT FROM OLD.available THEN
    NEW.availability_updated_at := now();
    -- A fresh edit resets the reminder clock, so the next nudge is measured
    -- from this change and not from the one before it.
    NEW.availability_reminded_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_touch_listing_availability ON public.listings;
CREATE TRIGGER trg_touch_listing_availability
  BEFORE UPDATE ON public.listings
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_listing_availability();

-- -----------------------------------------------------------------------------
-- 2. Admins can update any listing's count
-- -----------------------------------------------------------------------------
-- Deliberately narrow: this sets the two availability fields and nothing else.
-- A general "admin can update listings" policy would also let a mistyped
-- request rewrite the price or the address.
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.set_listing_availability(uuid, integer, boolean);

CREATE OR REPLACE FUNCTION public.set_listing_availability(
  p_listing_id      uuid,
  p_available_rooms integer,
  p_available       boolean DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_owner  uuid;
  v_total  integer;
BEGIN
  SELECT owner_id, total_rooms INTO v_owner, v_total
  FROM listings WHERE id = p_listing_id;

  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'Listing not found';
  END IF;

  IF v_caller <> v_owner AND NOT EXISTS (
    SELECT 1 FROM users u
     WHERE u.id = v_caller AND u.role IN ('admin', 'minister')
  ) THEN
    RAISE EXCEPTION 'Only the BH Assistance who posted this listing, or an admin, can change it';
  END IF;

  IF p_available_rooms < 0 THEN
    RAISE EXCEPTION 'Spaces cannot be negative';
  END IF;

  IF v_total IS NOT NULL AND p_available_rooms > v_total THEN
    RAISE EXCEPTION 'Only % spaces exist in this listing', v_total;
  END IF;

  UPDATE listings
     SET available_rooms = p_available_rooms,
         -- Passing NULL means "derive it": a listing with no spaces is not
         -- available, one with spaces is. Callers who want to keep a house
         -- closed while it still has rooms pass false explicitly.
         available = COALESCE(p_available, p_available_rooms > 0)
   WHERE id = p_listing_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_listing_availability(uuid, integer, boolean) FROM public;
GRANT EXECUTE ON FUNCTION public.set_listing_availability(uuid, integer, boolean) TO authenticated;

-- -----------------------------------------------------------------------------
-- 3. Prompt on every reservation
-- -----------------------------------------------------------------------------
-- Fires when a reservation becomes paid. The assistance is told at the one
-- moment they definitely know the house changed.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.prompt_availability_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title text;
  v_free  integer;
BEGIN
  IF NEW.status <> 'paid' OR OLD.status = 'paid' THEN
    RETURN NEW;
  END IF;

  SELECT title, available_rooms INTO v_title, v_free
  FROM listings WHERE id = NEW.listing_id;

  BEGIN
    PERFORM create_notification(
      NEW.agent_id, 'listing', 'Update your spaces - ' || COALESCE(v_title, 'your listing'),
      'A student has just reserved it. It still shows '
        || COALESCE(v_free, 0) || ' space(s) free. Tap to correct that if a room has gone.',
      jsonb_build_object(
        'type',       'availability',
        'listing_id', NEW.listing_id,
        'reservation_id', NEW.id
      )
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;   -- a notification must never fail a settled reservation
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prompt_availability_update ON public.reservations;
CREATE TRIGGER trg_prompt_availability_update
  AFTER UPDATE ON public.reservations
  FOR EACH ROW
  EXECUTE FUNCTION public.prompt_availability_update();

-- -----------------------------------------------------------------------------
-- 4. Chase the ones that were ignored
-- -----------------------------------------------------------------------------
-- A listing with a paid reservation in the last week whose count has not moved
-- since before that reservation. Reminds the assistance once, and tells admins
-- so a listing nobody is maintaining does not sit there indefinitely.
--
-- Schedule daily with pg_cron:
--   SELECT cron.schedule('remind-stale-availability', '0 9 * * *',
--     $cron$ SELECT public.remind_stale_availability(); $cron$);
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.remind_stale_availability()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row   RECORD;
  v_count integer := 0;
BEGIN
  FOR v_row IN
    SELECT DISTINCT ON (l.id)
           l.id, l.title, l.owner_id, l.available_rooms, r.paid_at
      FROM listings l
      JOIN reservations r ON r.listing_id = l.id
     WHERE r.status = 'paid'
       AND r.paid_at > now() - interval '7 days'
       AND r.paid_at < now() - interval '24 hours'
       -- Never touched, or last touched before the reservation landed.
       AND (l.availability_updated_at IS NULL OR l.availability_updated_at < r.paid_at)
       -- Not already chased since that change.
       AND l.availability_reminded_at IS NULL
     ORDER BY l.id, r.paid_at DESC
  LOOP
    -- Mark first: better to miss one reminder than to send it every day.
    UPDATE listings SET availability_reminded_at = now() WHERE id = v_row.id;

    BEGIN
      PERFORM create_notification(
        v_row.owner_id, 'listing', 'Still showing ' || COALESCE(v_row.available_rooms, 0) || ' free',
        COALESCE(v_row.title, 'Your listing') || ' was reserved yesterday and the spaces '
          || 'count has not changed. Students are paying to unlock a house that may be full.',
        jsonb_build_object('type', 'availability', 'listing_id', v_row.id)
      );

      PERFORM create_notification(
        u.id, 'listing', 'Stale availability - ' || COALESCE(v_row.title, 'a listing'),
        'Reserved over a day ago and the spaces count has not been updated. '
          || 'You can correct it yourself.',
        jsonb_build_object('type', 'availability', 'listing_id', v_row.id)
      )
      FROM users u
      WHERE u.role IN ('admin', 'minister');
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.remind_stale_availability() FROM public;
GRANT EXECUTE ON FUNCTION public.remind_stale_availability() TO authenticated, service_role;

-- =============================================================================
-- Verify
-- =============================================================================
--   SELECT public.remind_stale_availability();      -- how many it chased
--   SELECT id, title, available_rooms, availability_updated_at FROM listings LIMIT 5;
--
--   -- As an admin, on someone else's listing:
--   SELECT public.set_listing_availability('<listing-uuid>', 2);
-- =============================================================================
