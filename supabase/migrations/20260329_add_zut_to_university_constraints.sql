-- Add ZUT support across user university and listing proximity constraints.
-- Run via Supabase migrations or SQL editor.

DO $$
DECLARE
  r RECORD;
BEGIN
  -- Replace any existing users.university check constraints with an expanded set.
  FOR r IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'users'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%university%'
  LOOP
    EXECUTE format('ALTER TABLE public.users DROP CONSTRAINT %I', r.conname);
  END LOOP;

  ALTER TABLE public.users
  ADD CONSTRAINT users_university_check
  CHECK (
    university IS NULL OR university IN (
      'CBU', 'CBU-SOM', 'Northrise', 'Mukuba', 'UNZA', 'ZAOU', 'Cavendish',
      'UNILUS', 'LAMU', 'ZCAS', 'Chalimbana', 'LMMU', 'DMI', 'Texila',
      'Mulungushi', 'VFUT', 'KNU', 'Mansa', 'ZCU', 'ICU', 'ZUT', 'ZESCO', 'Other'
    )
  );

  -- Replace any existing listings.university_proximity check constraints with expanded set.
  FOR r IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'listings'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%university_proximity%'
  LOOP
    EXECUTE format('ALTER TABLE public.listings DROP CONSTRAINT %I', r.conname);
  END LOOP;

  ALTER TABLE public.listings
  ADD CONSTRAINT listings_university_proximity_check
  CHECK (
    university_proximity IS NULL OR university_proximity IN (
      'Both', 'CBU', 'CBU-SOM', 'Northrise', 'Ndola', 'Mukuba', 'UNZA', 'ZAOU',
      'Cavendish', 'UNILUS', 'LAMU', 'ZCAS', 'Chalimbana', 'LMMU', 'DMI',
      'Texila', 'Mulungushi', 'VFUT', 'KNU', 'Mansa', 'ZCU', 'ICU', 'ZUT',
      'ZESCO', 'Other'
    )
  );
END $$;
