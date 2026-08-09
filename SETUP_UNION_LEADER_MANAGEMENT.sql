-- =============================================================================
-- Union leader (minister) account management
-- =============================================================================
-- Admins could already CREATE union leaders from the dashboard, but there was
-- no way to correct a mistyped name or remove someone who has left the role.
-- This adds the two missing halves: update and delete.
--
-- Updating a profile is an ordinary UPDATE on public.users, which existing
-- staff RLS already permits. Deleting is not - removing the auth.users row
-- needs privileges the anon/authenticated roles do not have, so it goes
-- through a SECURITY DEFINER function that checks the caller is an admin
-- before doing anything.
--
-- Run this in the Supabase SQL editor.
-- =============================================================================

-- Drop first: the return type and argument names below have changed across
-- revisions, and Postgres refuses to redefine either in place (42P13).
DROP FUNCTION IF EXISTS public.admin_delete_staff_account(uuid);

CREATE OR REPLACE FUNCTION public.admin_delete_staff_account(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role text;
  v_target_role text;
BEGIN
  -- 1. Only admins may delete accounts. auth.uid() is the caller's real id and
  --    cannot be spoofed from the client, so this is the whole authorisation
  --    check.
  SELECT role INTO v_caller_role FROM public.users WHERE id = auth.uid();

  IF v_caller_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'Only admins can delete staff accounts'
      USING ERRCODE = '42501';
  END IF;

  -- 2. An admin deleting themselves would lock the dashboard behind an account
  --    that no longer exists.
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot delete your own account'
      USING ERRCODE = '22023';
  END IF;

  SELECT role INTO v_target_role FROM public.users WHERE id = p_user_id;

  IF v_target_role IS NULL THEN
    RAISE EXCEPTION 'That account no longer exists'
      USING ERRCODE = 'P0002';
  END IF;

  -- 3. Deliberately narrow. This function exists for union leaders and BH
  --    Assistances; students and other admins are removed through their own
  --    flows, which carry their own data-retention rules.
  IF v_target_role NOT IN ('minister', 'agent') THEN
    RAISE EXCEPTION 'Only union leader and BH Assistance accounts can be deleted here'
      USING ERRCODE = '22023';
  END IF;

  -- 4. Detach anything that would otherwise block the delete or be silently
  --    destroyed with it. Listings outlive the person who uploaded them, so
  --    they are handed back to the deleting admin rather than removed.
  UPDATE public.listings SET owner_id = auth.uid() WHERE owner_id = p_user_id;

  DELETE FROM public.agent_verification_requests WHERE user_id = p_user_id;

  -- 5. Remove the profile, then the auth user. Projects that have
  --    ON DELETE CASCADE from auth.users will have taken the profile with it
  --    anyway; doing it in this order works either way.
  DELETE FROM public.users WHERE id = p_user_id;
  DELETE FROM auth.users WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_delete_staff_account(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.admin_delete_staff_account(uuid) TO authenticated;

-- =============================================================================
-- Verify
-- =============================================================================
-- Signed in as an admin, this should succeed; as anyone else it should raise
-- "Only admins can delete staff accounts".
--
--   SELECT public.admin_delete_staff_account('00000000-0000-0000-0000-000000000000');
--
-- (that id does not exist, so an admin gets "That account no longer exists" -
-- which still proves the authorisation check passed.)
-- =============================================================================
