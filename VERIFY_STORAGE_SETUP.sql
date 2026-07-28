-- ============================================================================
-- VERIFY STORAGE SETUP
-- Run this to check if everything is configured correctly
-- ============================================================================

-- 1. Check if listings bucket exists
SELECT 
  id,
  name,
  public,
  created_at
FROM storage.buckets
WHERE name = 'listings';

-- Expected result:
-- id: listings
-- name: listings
-- public: true


-- 2. Check all storage policies
SELECT 
  policyname,
  cmd as operation,
  CASE 
    WHEN roles = '{authenticated}' THEN 'authenticated'
    WHEN roles = '{public}' THEN 'public'
    ELSE roles::text
  END as roles
FROM pg_policies
WHERE tablename = 'objects'
AND schemaname = 'storage'
ORDER BY policyname;

-- Expected to see multiple policies including ones for 'listings' bucket


-- 3. Check specifically for listings bucket policies
SELECT 
  policyname,
  cmd as operation
FROM pg_policies
WHERE tablename = 'objects'
AND schemaname = 'storage'
AND (
  policyname LIKE '%listings%' 
  OR policyname LIKE '%authenticated%'
  OR policyname LIKE '%public%'
);

-- Should see at least:
-- - Upload policy (INSERT)
-- - Read policy (SELECT)
-- - Update policy (UPDATE)
-- - Delete policy (DELETE)


-- ============================================================================
-- IF POLICIES ALREADY EXIST, YOU'RE GOOD TO GO! ✅
-- ============================================================================

-- The error means policies were already created
-- Just verify the bucket is PUBLIC:

SELECT 
  name,
  public,
  CASE 
    WHEN public = true THEN '✅ PUBLIC - Images can be viewed'
    ELSE '❌ PRIVATE - Need to make public'
  END as status
FROM storage.buckets
WHERE name = 'listings';
