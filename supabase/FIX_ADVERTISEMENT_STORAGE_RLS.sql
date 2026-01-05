-- =====================================================
-- FIX ADVERTISEMENT STORAGE RLS (BUCKET: advertisements)
-- =====================================================
-- This script simplifies RLS on storage.objects for the "advertisements" bucket
-- so that any client using your Supabase project (anon or authenticated) can
-- upload and delete advertisement media via Storage.
--
-- Run this in the Supabase SQL Editor.

-- 1. Drop existing advertisement-specific storage policies
DROP POLICY IF EXISTS "Anyone can view advertisement media" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload advertisement media" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own advertisement media" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own advertisement media" ON storage.objects;

-- 2. Recreate simple, permissive policies for the advertisements bucket

-- Anyone can view advertisement media
CREATE POLICY "Anyone can view advertisement media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'advertisements');

-- Anyone (including anon) can upload advertisement media
CREATE POLICY "Anyone can upload advertisement media"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'advertisements');

-- Anyone can delete advertisement media (given exact path)
CREATE POLICY "Anyone can delete advertisement media"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'advertisements');

-- Optional: if you ever need UPDATE on objects, you can add a similar policy
-- CREATE POLICY "Anyone can update advertisement media"
--   ON storage.objects FOR UPDATE
--   USING (bucket_id = 'advertisements');

-- 3. Verify effective policies
SELECT schemaname, tablename, policyname, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname LIKE '%advertisement%'
ORDER BY policyname;
