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
-- Widening those columns fails on its own with:
--   0A000: cannot alter type of a column used in a trigger definition
--   DETAIL: trigger notify_price_change_trigger ... depends on column "price"
--
-- because notify_price_change_trigger carries a WHEN clause that references
-- `price` (WHEN OLD.price IS DISTINCT FROM NEW.price). Postgres will not alter
-- a column any trigger's definition depends on, so the trigger must be dropped
-- and recreated around the change.
--
-- STEP 2 below does that automatically: it captures every trigger on `listings`
-- using pg_get_triggerdef() — so the definitions restored are exactly the ones
-- in YOUR database, not whatever this repo happens to contain — drops them,
-- widens the columns, then recreates them verbatim. The whole thing runs inside
-- one DO block, so if any part fails the triggers are rolled back intact.
--
-- ============================================================
-- STEP 1 — DIAGNOSE: run this FIRST and read the output
-- ============================================================

SELECT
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

-- Optional: see which triggers currently exist on listings.
SELECT tgname AS trigger_name
FROM pg_trigger
WHERE tgrelid = 'public.listings'::regclass
  AND NOT tgisinternal
ORDER BY tgname;

-- ============================================================
-- STEP 2 — FIX: drop dependent triggers, widen, restore triggers
-- ============================================================
-- Safe to run more than once. Widening a NUMERIC never loses data.

DO $$
DECLARE
  r            RECORD;
  saved_defs   TEXT[] := ARRAY[]::TEXT[];
  d            TEXT;
  col          TEXT;
BEGIN
  -- 1. Capture and drop every user trigger on listings.
  FOR r IN
    SELECT tgname, pg_get_triggerdef(oid) AS def
    FROM pg_trigger
    WHERE tgrelid = 'public.listings'::regclass
      AND NOT tgisinternal
  LOOP
    saved_defs := saved_defs || r.def;
    EXECUTE format('DROP TRIGGER %I ON public.listings', r.tgname);
    RAISE NOTICE 'dropped trigger % (will be restored)', r.tgname;
  END LOOP;

  -- 2. Widen money to allow up to 9,999,999,999.99 — but ONLY if it is
  --    currently constrained to something narrower. An unconstrained
  --    `numeric` is already unlimited, and forcing NUMERIC(12,2) onto it
  --    would NARROW it and could fail on an existing large value.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='listings'
      AND column_name='price'
      AND numeric_precision IS NOT NULL
      AND numeric_precision < 12
  ) THEN
    ALTER TABLE public.listings
      ALTER COLUMN price TYPE NUMERIC(12, 2) USING price::NUMERIC(12, 2);
    RAISE NOTICE 'price -> NUMERIC(12,2)';
  ELSE
    RAISE NOTICE 'price already wide enough — left unchanged';
  END IF;

  -- 3. Coordinates must be DOUBLE PRECISION. If an older migration created
  --    these as NUMERIC(x,y), full-precision GPS values overflow.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='listings'
      AND column_name='latitude' AND data_type IN ('numeric','decimal')
  ) THEN
    ALTER TABLE public.listings
      ALTER COLUMN latitude TYPE DOUBLE PRECISION USING latitude::DOUBLE PRECISION;
    RAISE NOTICE 'latitude -> DOUBLE PRECISION';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='listings'
      AND column_name='longitude' AND data_type IN ('numeric','decimal')
  ) THEN
    ALTER TABLE public.listings
      ALTER COLUMN longitude TYPE DOUBLE PRECISION USING longitude::DOUBLE PRECISION;
    RAISE NOTICE 'longitude -> DOUBLE PRECISION';
  END IF;

  -- 4. Room counts should be plain integers, not tight numerics.
  FOREACH col IN ARRAY ARRAY['bedrooms','bathrooms','total_rooms','available_rooms']
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema='public' AND table_name='listings'
        AND column_name=col AND data_type IN ('numeric','decimal')
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.listings ALTER COLUMN %I TYPE INTEGER USING %I::INTEGER', col, col);
      RAISE NOTICE '% -> INTEGER', col;
    END IF;
  END LOOP;

  -- 5. Restore every trigger exactly as it was.
  FOREACH d IN ARRAY saved_defs
  LOOP
    EXECUTE d;
  END LOOP;
  RAISE NOTICE 'restored % trigger(s)', COALESCE(array_length(saved_defs, 1), 0);
END $$;

-- ============================================================
-- STEP 3 — VERIFY
-- ============================================================
-- price should be numeric precision 12 scale 2; latitude/longitude should be
-- double precision. The trigger list should match what STEP 1 showed.

SELECT
  c.column_name, c.data_type, c.numeric_precision, c.numeric_scale
FROM information_schema.columns c
WHERE c.table_schema='public' AND c.table_name='listings'
  AND c.column_name IN ('price','latitude','longitude','bedrooms','bathrooms','total_rooms','available_rooms')
ORDER BY c.column_name;

SELECT tgname AS trigger_name
FROM pg_trigger
WHERE tgrelid = 'public.listings'::regclass
  AND NOT tgisinternal
ORDER BY tgname;

-- ============================================================
-- If you instead get:  "cannot alter type of a column used by a view"
-- then a view references the column. Find it with:
--
--   SELECT viewname FROM pg_views WHERE definition ILIKE '%listings%';
--
-- Drop that view, re-run STEP 2, then recreate the view.
-- ============================================================
