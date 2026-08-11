-- =============================================================================
-- Store the address a listing's pin resolves to
-- =============================================================================
-- `location` is what the uploader typed - an area name, usually. This is what
-- Mapbox reverse-geocoded the actual coordinates to, kept separate so the two
-- never overwrite each other and so a mismatch between them is visible rather
-- than silently merged.
--
-- Nullable on purpose: not every point in Zambia has a resolvable address, and
-- a pin with coordinates but no address is still a perfectly good pin.
--
-- Run this in the Supabase SQL editor.
-- =============================================================================

ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS pinned_address text;

COMMENT ON COLUMN public.listings.pinned_address IS
  'Reverse-geocoded address for (latitude, longitude), captured when the pin was placed. Display only - routing uses the coordinates.';

-- =============================================================================
-- Verify
-- =============================================================================
--   SELECT column_name, data_type, is_nullable
--     FROM information_schema.columns
--    WHERE table_name = 'listings' AND column_name = 'pinned_address';
-- =============================================================================
