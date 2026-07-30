-- ============================================================
-- FIX: "numeric field overflow" when uploading a listing
-- ============================================================
--
-- Postgres raises 22003 "numeric field overflow" when a value needs more
-- digits BEFORE the decimal point than the column allows. For NUMERIC(p,s)
-- the integer part is limited to (p - s) digits:
--
--   DECIMAL(10,2) -> max  99,999,999.99   (8 integer digits)
--   DECIMAL(3,2)  -> max          9.99    (1 integer digit)   <-- common trap
--   DECIMAL(10,8) -> max         99.99999999 (2 integer digits) <-- lat/lng trap
--
-- This repo contains two conflicting schemas, so your live database may have
-- either. STEP 1 tells you exactly what you have; STEP 2 fixes it.
--
-- ============================================================
-- STEP 1 — DIAGNOSE: run this FIRST and read the output
-- ============================================================

SELECT
  c.table_name,
  c.column_name,
  c.data_type,
  c.numeric_precision  AS precision,
  c.numeric_scale      AS scale,
  CASE
    WHEN c.data_type IN ('double precision','real') THEN 'unbounded — safe'
    WHEN c.numeric_precision IS NULL THEN 'unconstrained numeric — safe'
    ELSE 'max integer part: ' ||
         repeat('9', GREATEST(c.numeric_precision - COALESCE(c.numeric_scale,0), 0))
  END AS max_value_before_overflow
FROM information_schema.columns c
WHERE c.table_schema = 'public'
  AND c.table_name = 'listings'
  AND c.data_type IN ('numeric','decimal','double precision','real','smallint','integer')
ORDER BY c.column_name;

-- Look for any row whose "max integer part" is smaller than the value you are
-- entering. The usual offenders are `price`, `latitude` and `longitude`.

-- ============================================================
-- STEP 2 — FIX: widen the columns the app writes on insert
-- ============================================================
-- Safe to run more than once. Widening a NUMERIC never loses data.

-- Money: allow up to 9,999,999,999.99
ALTER TABLE public.listings
  ALTER COLUMN price TYPE NUMERIC(12, 2) USING price::NUMERIC(12, 2);

-- Coordinates must be DOUBLE PRECISION. If an older migration created these
-- as NUMERIC(x,y) the app's full-precision GPS values overflow.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='listings'
      AND column_name='latitude' AND data_type IN ('numeric','decimal')
  ) THEN
    ALTER TABLE public.listings
      ALTER COLUMN latitude TYPE DOUBLE PRECISION USING latitude::DOUBLE PRECISION;
    RAISE NOTICE 'latitude widened to DOUBLE PRECISION';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='listings'
      AND column_name='longitude' AND data_type IN ('numeric','decimal')
  ) THEN
    ALTER TABLE public.listings
      ALTER COLUMN longitude TYPE DOUBLE PRECISION USING longitude::DOUBLE PRECISION;
    RAISE NOTICE 'longitude widened to DOUBLE PRECISION';
  END IF;
END $$;

-- Room counts: make sure they are plain integers, not tight numerics.
DO $$
DECLARE
  col TEXT;
BEGIN
  FOREACH col IN ARRAY ARRAY['bedrooms','bathrooms','total_rooms','available_rooms']
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema='public' AND table_name='listings'
        AND column_name=col AND data_type IN ('numeric','decimal')
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.listings ALTER COLUMN %I TYPE INTEGER USING %I::INTEGER', col, col);
      RAISE NOTICE '% widened to INTEGER', col;
    END IF;
  END LOOP;
END $$;

-- ============================================================
-- STEP 3 — VERIFY: re-run the STEP 1 query.
-- price should show precision 12 / scale 2, and latitude & longitude
-- should show "double precision — unbounded — safe".
-- ============================================================
