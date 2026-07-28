-- =============================================================
-- UniHouse - Agent Role Constraint Fix
-- =============================================================
-- This migration updates the users.role check constraint so that
-- the Supabase database accepts the new "agent" role during sign-up.
--
-- 🛠️ How to apply:
--   1. Open the Supabase SQL Editor for your project.
--   2. Paste the contents of this file.
--   3. Run the script.
--
-- After running the migration, retry agent registration in the app.
-- =============================================================

BEGIN;

-- Drop the old constraint if it exists (it likely only allowed student/admin)
ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_role_check;

-- Recreate the constraint including the agent role
ALTER TABLE public.users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('student', 'admin', 'agent'));

COMMIT;
