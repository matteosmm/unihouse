-- =============================================================
-- UniHouse - Relax university constraints
-- =============================================================
-- The original schema only allowed university IN ('CBU','Northrise').
-- Both the app and the web now let users pick from many Zambian
-- universities (UNZA, ZCAS, ZUT, Mukuba, ... and "Other"), so the
-- restrictive CHECK constraints would block those sign-ups / listings.
--
-- This drops the value restrictions while keeping the columns.
-- Paste into the Supabase SQL Editor and run. Idempotent.
-- =============================================================

BEGIN;

-- Users may choose any university at signup (app + web).
ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_university_check;

-- Listings may target any campus (university_proximity) incl. ZUT/Ndola/etc.
ALTER TABLE public.listings
  DROP CONSTRAINT IF EXISTS listings_university_proximity_check;

COMMIT;

-- =============================================================
-- Done. university (users) and university_proximity (listings)
-- now accept any value the clients offer.
-- =============================================================
