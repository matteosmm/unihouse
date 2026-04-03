-- ============================================================================
-- INSPECT AUTH + AGENT VERIFICATION PIPELINE
-- ============================================================================
-- Run this first in Supabase SQL Editor to identify why:
-- 1) Users fail to login after email verification
-- 2) Agent verification requests don't appear in admin dashboard
-- ============================================================================

-- 1) Core table existence
SELECT
  'users table exists' AS check_name,
  to_regclass('public.users') IS NOT NULL AS ok
UNION ALL
SELECT
  'agent_verification_requests table exists',
  to_regclass('public.agent_verification_requests') IS NOT NULL
UNION ALL
SELECT
  'notifications table exists',
  to_regclass('public.notifications') IS NOT NULL;

-- 2) Auth users without public profile (critical)
SELECT
  au.id,
  au.email,
  au.created_at,
  au.email_confirmed_at,
  au.raw_user_meta_data
FROM auth.users au
LEFT JOIN public.users u ON u.id = au.id
WHERE u.id IS NULL
ORDER BY au.created_at DESC
LIMIT 200;

-- 3) Count mismatch snapshot
SELECT
  (SELECT COUNT(*) FROM auth.users) AS auth_user_count,
  (SELECT COUNT(*) FROM public.users) AS public_user_count,
  (SELECT COUNT(*) FROM auth.users au LEFT JOIN public.users u ON u.id = au.id WHERE u.id IS NULL) AS missing_profile_count;

-- 4) Universities in auth metadata that violate current users constraint
WITH allowed AS (
  SELECT unnest(ARRAY[
    'CBU','CBU-SOM','Northrise','Mukuba','UNZA','ZAOU','Cavendish',
    'UNILUS','LAMU','ZCAS','Chalimbana','LMMU','DMI','Texila',
    'Mulungushi','VFUT','KNU','Mansa','ZCU','ICU','ZUT','ZESCO','Other'
  ]) AS code
)
SELECT
  COALESCE(au.raw_user_meta_data->>'university', '<null>') AS metadata_university,
  COUNT(*) AS users_count
FROM auth.users au
LEFT JOIN allowed a ON a.code = (au.raw_user_meta_data->>'university')
WHERE a.code IS NULL
GROUP BY COALESCE(au.raw_user_meta_data->>'university', '<null>')
ORDER BY users_count DESC;

-- 5) Existing users.university check constraints
SELECT
  c.conname,
  pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
JOIN pg_class t ON c.conrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
WHERE n.nspname = 'public'
  AND t.relname = 'users'
  AND c.contype = 'c'
  AND pg_get_constraintdef(c.oid) ILIKE '%university%';

-- 6) Notifications type constraint (common trigger rollback source)
SELECT
  c.conname,
  pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
JOIN pg_class t ON c.conrelid = t.oid
JOIN pg_namespace n ON t.relnamespace = n.oid
WHERE n.nspname = 'public'
  AND t.relname = 'notifications'
  AND c.contype = 'c'
  AND pg_get_constraintdef(c.oid) ILIKE '%type%';

-- 7) Triggers on auth.users (bootstrap/profile creation)
SELECT
  t.tgname AS trigger_name,
  p.proname AS function_name,
  pg_get_triggerdef(t.oid, true) AS trigger_def
FROM pg_trigger t
JOIN pg_proc p ON p.oid = t.tgfoid
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'auth'
  AND c.relname = 'users'
  AND NOT t.tgisinternal;

-- 8) Check if app-relevant trigger function exists
SELECT
  p.proname,
  pg_get_functiondef(p.oid) AS function_def
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('handle_new_user', 'handle_agent_signup_bootstrap');

-- 9) Agent verification request health snapshot
SELECT
  (SELECT COUNT(*) FROM public.users WHERE role = 'agent') AS agent_profiles,
  CASE WHEN to_regclass('public.agent_verification_requests') IS NULL THEN NULL ELSE (SELECT COUNT(*) FROM public.agent_verification_requests) END AS verification_requests,
  CASE WHEN to_regclass('public.agent_verification_requests') IS NULL THEN NULL ELSE (SELECT COUNT(*) FROM public.agent_verification_requests WHERE status = 'pending') END AS pending_requests;

-- 10) Agent profiles without verification row
DO $$
BEGIN
  IF to_regclass('public.agent_verification_requests') IS NULL THEN
    RAISE NOTICE 'agent_verification_requests does not exist; skipping orphan check';
  ELSE
    RAISE NOTICE 'Listing agent profiles without verification row...';
  END IF;
END $$;

SELECT
  u.id,
  u.email,
  u.full_name,
  u.created_at
FROM public.users u
LEFT JOIN public.agent_verification_requests avr ON avr.user_id = u.id
WHERE u.role = 'agent'
  AND avr.id IS NULL
ORDER BY u.created_at DESC
LIMIT 200;

-- 11) RLS + policy checks for verification table
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('users', 'agent_verification_requests', 'notifications');

SELECT
  schemaname,
  tablename,
  policyname,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('users', 'agent_verification_requests', 'notifications')
ORDER BY tablename, policyname;
