-- =============================================================
-- UniHouse - Boarding house location, landlord line & occupancy
-- =============================================================
-- Adds map location, the landlord's phone line, and an occupancy
-- status + deadline to listings so agents can:
--   * capture / pin a boarding house's exact location (Mapbox),
--   * store the landlord's contact line,
--   * mark a house booked/occupied (it disappears from student
--     listings), and refresh it back to available once the
--     occupancy deadline passes or tenants leave.
--
-- How to apply: paste into the Supabase SQL Editor and run.
-- Idempotent and safe to re-run.
-- =============================================================

BEGIN;

ALTER TABLE public.listings
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS landlord_phone TEXT,
  ADD COLUMN IF NOT EXISTS occupancy_status TEXT NOT NULL DEFAULT 'available',
  ADD COLUMN IF NOT EXISTS occupied_until DATE,
  ADD COLUMN IF NOT EXISTS booked_at TIMESTAMPTZ;

-- Constrain the occupancy status values (drop first so re-runs are safe).
ALTER TABLE public.listings
  DROP CONSTRAINT IF EXISTS listings_occupancy_status_check;
ALTER TABLE public.listings
  ADD CONSTRAINT listings_occupancy_status_check
  CHECK (occupancy_status IN ('available', 'booked', 'occupied'));

-- Existing rows: keep occupancy_status in sync with the current
-- `available` flag (available=true -> 'available', else 'occupied').
UPDATE public.listings
   SET occupancy_status = CASE WHEN available THEN 'available' ELSE 'occupied' END
 WHERE occupancy_status IS NULL
    OR occupancy_status NOT IN ('available', 'booked', 'occupied');

CREATE INDEX IF NOT EXISTS idx_listings_occupancy_status
  ON public.listings(occupancy_status);

COMMIT;

-- =============================================================
-- Done. listings now stores latitude/longitude, landlord_phone,
-- occupancy_status ('available'|'booked'|'occupied'), occupied_until
-- and booked_at.
-- =============================================================
