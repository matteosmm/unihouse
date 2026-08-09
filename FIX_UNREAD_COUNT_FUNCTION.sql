-- ============================================
-- FIX: ERROR 42P13 "cannot change name of input parameter p_user_id"
-- ============================================
--
-- CAUSE
--   The database already has:
--       get_unread_notification_count(p_user_id UUID)   <- SECURITY_POLICIES.sql
--   and the push scripts try to CREATE OR REPLACE it as:
--       get_unread_notification_count(user_uuid UUID)   <- RELIABLE_PUSH_SQL.sql
--   Postgres allows CREATE OR REPLACE to change a function's BODY but never its
--   parameter NAMES, so it aborts with 42P13. The old function must be dropped.
--
-- WHICH NAME IS CORRECT
--   `user_uuid`. Supabase RPC binds arguments by NAME, and the app calls:
--       supabase.rpc('get_unread_notification_count', { user_uuid: userId })
--   (src/services/pushNotificationService.ts). Against the current p_user_id
--   function that call fails, which is why badge counts have been falling back
--   to the manual COUNT(*) query.
--
-- SECURITY NOTE
--   The RELIABLE_PUSH_SQL.sql version is SECURITY DEFINER with NO caller check,
--   which would let any authenticated user read any other user's unread count.
--   The version below keeps the auth.uid() guard from SECURITY_POLICIES.sql
--   while using the `user_uuid` parameter name the app expects.
--
-- Run this ONCE, then re-run your push notification script.
-- ============================================

-- Remove every existing overload so the rename can proceed.
DROP FUNCTION IF EXISTS public.get_unread_notification_count(UUID);
DROP FUNCTION IF EXISTS get_unread_notification_count(UUID);

CREATE FUNCTION public.get_unread_notification_count(user_uuid UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Callers may only read their own unread count.
  IF user_uuid IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Unauthorized access';
  END IF;

  RETURN (
    SELECT COUNT(*)::INTEGER
    FROM notifications
    WHERE user_id = user_uuid
      AND read = false
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_unread_notification_count(UUID) TO authenticated;

-- ============================================
-- VERIFY: should return exactly one row, with argument name "user_uuid"
-- ============================================
SELECT
  p.proname          AS function_name,
  pg_get_function_arguments(p.oid) AS arguments,
  p.prosecdef        AS security_definer
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname = 'get_unread_notification_count';
