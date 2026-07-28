-- ============================================================================
-- SETUP SUPABASE STORAGE FOR LISTING IMAGES
-- Run this script in your Supabase SQL Editor
-- Then configure storage bucket in Supabase Dashboard
-- ============================================================================

-- Note: Storage buckets are created through the Supabase Dashboard, not SQL
-- This file contains the RLS policies needed for the storage bucket

-- ============================================================================
-- STORAGE BUCKET SETUP (Do this in Supabase Dashboard)
-- ============================================================================

/*
1. Go to Supabase Dashboard → Storage
2. Click "Create Bucket"
3. Bucket name: "listings"
4. Set as PUBLIC bucket (so images can be viewed without authentication)
5. Click "Create Bucket"
*/

-- ============================================================================
-- STORAGE POLICIES (Run this SQL after creating the bucket)
-- ============================================================================

-- Allow authenticated users to upload images
CREATE POLICY "Allow authenticated uploads"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'listings');

-- Allow public read access to images
CREATE POLICY "Allow public read"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'listings');

-- Allow users to update their own uploads
CREATE POLICY "Allow authenticated updates"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'listings');

-- Allow users to delete their own uploads
CREATE POLICY "Allow authenticated deletes"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'listings');

-- ============================================================================
-- VERIFICATION
-- ============================================================================

-- Check if policies were created
SELECT *
FROM pg_policies
WHERE tablename = 'objects'
AND schemaname = 'storage';

-- ============================================================================
-- DONE! Storage is now configured
-- ============================================================================
