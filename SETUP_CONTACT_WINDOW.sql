-- ============================================================
-- CONTACT + LOCATION VISIBILITY WINDOW
-- ============================================================
--
-- Run AFTER SETUP_RESERVATION_PAYMENTS.sql.
--
-- THE RULE
--   A student sees the exact map pin and the BH Assistance's contact
--   details only:
--     * after the reservation is PAID, and
--     * up to and including the day they confirm they have moved in.
--
--   Before paying: nothing. After confirming entry: the window closes at
--   the end of that day.
--
-- WHY IT CLOSES
--   The fee buys help finding and reaching the house. Once the student is
--   in, the introduction is done - leaving contact details exposed
--   indefinitely lets them be copied, shared, or reused to arrange future
--   lettings around the platform. Closing the window keeps the value in
--   the transaction the student actually paid for.
--
-- WHY THE END OF THE DAY RATHER THAN THE INSTANT THEY CONFIRM
--   A student who confirms on arrival may still need to call about keys,
--   a gate code or a wrong room an hour later. Cutting them off mid-move
--   would create support load for no benefit.
--
-- NEVER CONFIRMING DOES NOT REVOKE ACCESS. That is deliberate: a student
-- who cannot reach the house is exactly who still needs the number.
--
-- ============================================================
-- STEP 1 - record the move-in
-- ============================================================

ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ;

COMMENT ON COLUMN public.reservations.checked_in_at IS
  'When the student confirmed they entered the house. Contact and map access ends at the end of this day.';

-- ============================================================
-- STEP 2 - the student confirms entry
-- ============================================================

CREATE OR REPLACE FUNCTION public.confirm_check_in(p_reservation_id UUID)
RETURNS TIMESTAMPTZ
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_res RECORD;
BEGIN
  SELECT * INTO v_res
  FROM reservations
  WHERE id = p_reservation_id
    AND student_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not found';
  END IF;

  IF v_res.status <> 'paid' THEN
    RAISE EXCEPTION 'This reservation is not paid';
  END IF;

  -- Idempotent: confirming twice must not extend the window.
  IF v_res.checked_in_at IS NOT NULL THEN
    RETURN v_res.checked_in_at;
  END IF;

  UPDATE reservations
     SET checked_in_at = NOW()
   WHERE id = p_reservation_id;

  -- Tell the assistance the student has arrived, and remind the student
  -- the details are about to close.
  PERFORM create_notification(
    v_res.agent_id, 'booking', 'Student has moved in',
    'A student confirmed they entered the boarding house.',
    jsonb_build_object('reservation_id', v_res.id, 'listing_id', v_res.listing_id)
  );

  PERFORM create_notification(
    v_res.student_id, 'booking', 'Move-in confirmed',
    'The location and contact details stay available for the rest of today. '
      || 'Save anything you still need.',
    jsonb_build_object('reservation_id', v_res.id, 'listing_id', v_res.listing_id)
  );

  RETURN NOW();
END;
$$;

GRANT EXECUTE ON FUNCTION public.confirm_check_in(UUID) TO authenticated;

-- ============================================================
-- STEP 3 - enforce the window at the source
-- ============================================================
-- This function is the only sanctioned way to read coordinates and
-- contact details. Hiding them in the app is presentation; this is the
-- control. Without it a student could read them straight from the REST
-- API before paying, or long after moving in.

-- The earlier version returned six columns; this one adds checked_in_at.
-- CREATE OR REPLACE can change a function's body but never its return type,
-- so the old one has to go first:
--   ERROR 42P13: cannot change return type of existing function
DROP FUNCTION IF EXISTS public.get_unlocked_listing_details(UUID);

CREATE OR REPLACE FUNCTION public.get_unlocked_listing_details(p_listing_id UUID)
RETURNS TABLE (
  latitude        DOUBLE PRECISION,
  longitude       DOUBLE PRECISION,
  landlord_phone  TEXT,
  agent_id        UUID,
  agent_name      TEXT,
  agent_phone     TEXT,
  checked_in_at   TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_res RECORD;
BEGIN
  SELECT r.* INTO v_res
  FROM reservations r
  WHERE r.listing_id = p_listing_id
    AND r.student_id = auth.uid()
    AND r.status = 'paid'
  ORDER BY r.paid_at DESC NULLS LAST
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reservation not paid for this listing';
  END IF;

  -- Open until the end of the day the student confirmed entry.
  IF v_res.checked_in_at IS NOT NULL
     AND v_res.checked_in_at::date < CURRENT_DATE THEN
    RAISE EXCEPTION 'Contact details closed after move-in was confirmed';
  END IF;

  RETURN QUERY
  SELECT l.latitude, l.longitude, l.landlord_phone,
         u.id, u.full_name, u.phone, v_res.checked_in_at
  FROM listings l
  JOIN users u ON u.id = l.owner_id
  WHERE l.id = p_listing_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_unlocked_listing_details(UUID) TO authenticated;

-- ============================================================
-- STEP 4 - stop listings leaking contact details to everyone
-- ============================================================
-- listings.landlord_phone and listings.phone_numbers are readable by any
-- authenticated user through the REST API, which defeats the paywall no
-- matter what the app renders. This view is what the browse screens should
-- read; the raw columns stay for the owner and staff.

CREATE OR REPLACE VIEW public.listings_public AS
SELECT
  l.id, l.title, l.description, l.price, l.location, l.type,
  l.amenities, l.images, l.available, l.bedrooms, l.bathrooms,
  l.total_rooms, l.available_rooms, l.owner_id, l.created_at,
  l.university_proximity, l.occupancy_status, l.occupied_until,
  -- Coordinates and numbers are deliberately absent. Use
  -- get_unlocked_listing_details() once the reservation is paid.
  NULL::DOUBLE PRECISION AS latitude,
  NULL::DOUBLE PRECISION AS longitude,
  NULL::TEXT             AS landlord_phone,
  ARRAY[]::TEXT[]        AS phone_numbers
FROM public.listings l;

GRANT SELECT ON public.listings_public TO authenticated, anon;

-- ============================================================
-- STEP 5 - verify
-- ============================================================

SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema='public' AND table_name='reservations' AND column_name='checked_in_at';

-- Should error with 'Reservation not paid for this listing' for a listing
-- you have not paid for:
-- SELECT * FROM public.get_unlocked_listing_details('<listing-uuid>'::uuid);
