-- =============================================================================
-- SECURITY HARDENING - public.users
--
-- Fixes three live problems, confirmed against the production project:
--
--   1. EVERY user row was readable by anyone.
--      03_row_level_security.sql created:
--          "Anyone can view user profiles" ... FOR SELECT USING (true)
--      RLS policies are OR'ed, so this one grants the `anon` role a full read
--      of public.users regardless of what any later policy says. The anon key
--      is shipped inside the APK and is therefore public, so this exposed all
--      149 rows - email, full_name, role, university - to anyone who pulled
--      the key out of the app.
--
--   2. DELETE on users raised "infinite recursion detected in policy" (42P17).
--      SECURITY_POLICIES.sql's delete policy subqueries public.users from
--      inside a policy ON public.users. Postgres re-enters the same policy to
--      evaluate the subquery and gives up. Any policy that needs to know the
--      caller's role must read it through a SECURITY DEFINER function, which
--      runs with the definer's rights and so is not re-filtered by RLS.
--
--   3. A signed-in user could change their own `role`.
--      "Users can update own profile" is USING (auth.uid() = id) with no
--      WITH CHECK constraining which columns may change, so a student could
--      PATCH their own row to role='admin' with nothing but their own token
--      and the public anon key. The WITH CHECK written in SECURITY_POLICIES.sql
--      would itself have recursed (it subqueries users), so the guard is a
--      trigger here instead - triggers are not subject to RLS.
--
-- Idempotent: safe to run more than once, and safe to run before or after any
-- of the older scripts.
-- =============================================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- Staff check that cannot recurse.
--
-- This is ADD_MINISTER_ROLE_AND_COMPLAINTS.sql's is_staff(), repeated verbatim
-- so this script stands alone if that one was never applied. SECURITY DEFINER
-- is what makes it safe to call from a policy ON public.users: the body runs as
-- the function owner, so its SELECT is not re-filtered by the very policy being
-- evaluated. Replacing it with an identical body changes nothing for the other
-- policies that already depend on it.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND role IN ('admin', 'minister')
  );
$$;

-- -----------------------------------------------------------------------------
-- 1. Close the open read.
--
-- Every historical name for the permissive policy is dropped, because which of
-- them exists depends on which of the setup scripts was last run against this
-- database.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Anyone can view user profiles" ON public.users;
DROP POLICY IF EXISTS "Users can view own profile"    ON public.users;
DROP POLICY IF EXISTS "Users can view all profiles"   ON public.users;
DROP POLICY IF EXISTS "Public profiles are viewable"  ON public.users;

-- Signed-in callers only. The app needs to read other people's names and
-- avatars (chat, marketplace, listings), so this stays broad for authenticated
-- users - but `anon`, and therefore anyone holding the shipped key, gets
-- nothing.
CREATE POLICY "Authenticated users can view profiles"
  ON public.users FOR SELECT
  TO authenticated
  USING (true);

-- -----------------------------------------------------------------------------
-- 2. Non-recursive delete policy.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins can delete users" ON public.users;

CREATE POLICY "Admins can delete users"
  ON public.users FOR DELETE
  TO authenticated
  USING (public.is_staff());

-- -----------------------------------------------------------------------------
-- 3. Self-update stays, privilege escalation goes.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "Users can update own profile" ON public.users;

CREATE POLICY "Users can update own profile"
  ON public.users FOR UPDATE
  TO authenticated
  USING (auth.uid() = id OR public.is_staff())
  WITH CHECK (auth.uid() = id OR public.is_staff());

-- The trigger is what actually pins `role` and `email`. A WITH CHECK cannot do
-- it without subquerying users and recursing; a BEFORE UPDATE trigger sees OLD
-- and NEW directly and is not subject to RLS at all.
CREATE OR REPLACE FUNCTION public.guard_user_privileged_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Service role and admins may legitimately change a role (promoting an
  -- agent, running a migration). auth.uid() is NULL for the service role.
  IF auth.uid() IS NULL OR public.is_staff() THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'role cannot be changed by the account holder';
  END IF;

  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'email cannot be changed here; use the auth flow';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS guard_user_privileged_columns ON public.users;
CREATE TRIGGER guard_user_privileged_columns
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_user_privileged_columns();

-- -----------------------------------------------------------------------------
-- Verification. Run these after applying.
--
--   -- Expect ZERO rows: anon must not be able to read users.
--   SET ROLE anon;  SELECT count(*) FROM public.users;  RESET ROLE;
--
--   -- Expect the four policies above and nothing permissive to `anon`.
--   SELECT polname, roles::regrole[], cmd
--     FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
--    WHERE c.relname = 'users';
-- -----------------------------------------------------------------------------
