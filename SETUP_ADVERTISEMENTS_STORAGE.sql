-- ============================================================================
-- ADVERTISEMENTS STORAGE BUCKET SETUP
-- Ensures both admin and student users can upload advertisement images
-- ============================================================================

-- ============================================================================
-- STEP 1: CREATE STORAGE BUCKET (via Supabase Dashboard OR SQL)
-- ============================================================================

-- Insert the bucket into storage.buckets table
-- Note: If bucket already exists, this will be skipped
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'advertisements',
  'advertisements',
  true,  -- Public bucket so everyone can view ads
  10485760,  -- 10MB file size limit
  ARRAY[
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- STEP 2: DROP EXISTING POLICIES (if any)
-- ============================================================================

-- Drop all existing policies for the advertisements bucket
DROP POLICY IF EXISTS "Anyone can view advertisement images" ON storage.objects;
DROP POLICY IF EXISTS "Public can view advertisement images" ON storage.objects;
DROP POLICY IF EXISTS "Students can upload advertisement images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload advertisement images" ON storage.objects;
DROP POLICY IF EXISTS "Admin can upload advertisement images" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their own advertisement images" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their own advertisement images" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated advertisement uploads" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated advertisement updates" ON storage.objects;
DROP POLICY IF EXISTS "Allow authenticated advertisement deletes" ON storage.objects;

-- ============================================================================
-- STEP 3: CREATE RLS POLICIES FOR ADVERTISEMENTS BUCKET
-- ============================================================================

-- Policy 1: Anyone can view advertisement images (public bucket)
CREATE POLICY "Anyone can view advertisement images"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'advertisements');

-- Policy 2: Authenticated users (both admin and students) can upload
CREATE POLICY "Authenticated users can upload advertisement images"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'advertisements'
  AND auth.role() = 'authenticated'
);

-- Policy 3: Users can update their own uploaded images
CREATE POLICY "Users can update their own advertisement images"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'advertisements'
  AND auth.uid() = owner
)
WITH CHECK (
  bucket_id = 'advertisements'
);

-- Policy 4: Users can delete their own uploaded images
CREATE POLICY "Users can delete their own advertisement images"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'advertisements'
  AND auth.uid() = owner
);

-- Policy 5: Admin users have full access to all advertisement images
CREATE POLICY "Admin can manage all advertisement images"
ON storage.objects
FOR ALL
TO authenticated
USING (
  bucket_id = 'advertisements'
  AND EXISTS (
    SELECT 1 FROM users
    WHERE users.id = auth.uid()
    AND users.role = 'admin'
  )
)
WITH CHECK (
  bucket_id = 'advertisements'
);

-- ============================================================================
-- STEP 4: ENABLE ROW LEVEL SECURITY ON STORAGE.OBJECTS
-- ============================================================================

-- Ensure RLS is enabled on storage.objects table
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- STEP 5: CREATE HELPER FUNCTIONS
-- ============================================================================

-- Function to clean up old advertisement images
CREATE OR REPLACE FUNCTION cleanup_old_advertisement_images(days_old INTEGER DEFAULT 90)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  -- Delete images that are older than specified days and not referenced in advertisements table
  WITH deleted AS (
    DELETE FROM storage.objects
    WHERE bucket_id = 'advertisements'
    AND created_at < NOW() - (days_old || ' days')::INTERVAL
    AND NOT EXISTS (
      SELECT 1 FROM advertisements
      WHERE advertisements.images @> ARRAY[storage.objects.name]
    )
    RETURNING id
  )
  SELECT COUNT(*) INTO deleted_count FROM deleted;
  
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get advertisement image URL
CREATE OR REPLACE FUNCTION get_advertisement_image_url(image_path TEXT)
RETURNS TEXT AS $$
BEGIN
  RETURN 'https://' || current_setting('app.settings.supabase_project_ref', true) || 
         '.supabase.co/storage/v1/object/public/advertisements/' || image_path;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- STEP 6: VERIFICATION QUERIES
-- ============================================================================

-- Verify bucket was created
SELECT 
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types,
  created_at
FROM storage.buckets
WHERE id = 'advertisements';

-- Verify all storage policies for advertisements bucket
SELECT 
  policyname AS "Policy Name",
  cmd AS "Operation",
  qual AS "USING Clause",
  with_check AS "WITH CHECK Clause"
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND policyname ILIKE '%advertisement%'
ORDER BY policyname;

-- Check if RLS is enabled
SELECT 
  schemaname,
  tablename,
  CASE 
    WHEN rowsecurity THEN 'RLS Enabled ✓' 
    ELSE 'RLS Disabled ✗' 
  END AS rls_status
FROM pg_tables
WHERE schemaname = 'storage'
  AND tablename = 'objects';

-- ============================================================================
-- STEP 7: TEST QUERIES
-- ============================================================================

-- Check current user permissions
SELECT 
  auth.uid() AS "Current User ID",
  auth.role() AS "Current Role";

-- Count images in advertisements bucket
SELECT COUNT(*) AS "Total Advertisement Images"
FROM storage.objects
WHERE bucket_id = 'advertisements';

-- List recent advertisement images
SELECT 
  name AS "Image Name",
  owner AS "Owner ID",
  created_at AS "Uploaded At",
  metadata->>'size' AS "Size (bytes)",
  metadata->>'mimetype' AS "MIME Type"
FROM storage.objects
WHERE bucket_id = 'advertisements'
ORDER BY created_at DESC
LIMIT 10;

-- ============================================================================
-- USAGE INSTRUCTIONS
-- ============================================================================

/*
=== FOR ADMIN USERS ===
1. Upload advertisement images when creating ads for students
2. Full access to view, update, and delete any advertisement image
3. Can clean up old unused images: SELECT cleanup_old_advertisement_images(90);

=== FOR STUDENT USERS ===
1. Upload advertisement images when creating their own ads
2. Can update or delete only their own uploaded images
3. Can view all public advertisement images

=== UPLOAD EXAMPLE (TypeScript/JavaScript) ===

// Upload image
const file = selectedImage; // File from image picker
const fileExt = file.name.split('.').pop();
const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
const filePath = `${user.id}/${fileName}`;

const { data, error } = await supabase.storage
  .from('advertisements')
  .upload(filePath, file);

if (error) {
  console.error('Upload error:', error);
} else {
  const imageUrl = supabase.storage
    .from('advertisements')
    .getPublicUrl(filePath).data.publicUrl;
  console.log('Image URL:', imageUrl);
}

=== DELETE EXAMPLE ===

const { error } = await supabase.storage
  .from('advertisements')
  .remove([filePath]);

=== CLEANUP OLD IMAGES ===

-- Run this periodically (e.g., monthly) to remove unused images
SELECT cleanup_old_advertisement_images(90); -- Remove images older than 90 days

*/

-- ============================================================================
-- SECURITY NOTES
-- ============================================================================

/*
✓ Public bucket allows anyone to VIEW images (necessary for displaying ads)
✓ Only authenticated users can UPLOAD images
✓ Users can only UPDATE/DELETE their OWN images
✓ Admin users have full access to all images
✓ File size limited to 10MB per image
✓ Only image formats allowed (JPEG, PNG, WEBP, GIF)
✓ RLS policies prevent unauthorized access
✓ Cleanup function helps manage storage space
*/

-- ============================================================================
-- TROUBLESHOOTING
-- ============================================================================

/*
If uploads are failing:

1. Check if bucket exists:
   SELECT * FROM storage.buckets WHERE id = 'advertisements';

2. Check if RLS is enabled:
   SELECT tablename, rowsecurity FROM pg_tables 
   WHERE schemaname = 'storage' AND tablename = 'objects';

3. Check current user's role:
   SELECT auth.uid(), auth.role();

4. Verify policies:
   SELECT * FROM pg_policies 
   WHERE schemaname = 'storage' AND tablename = 'objects'
   AND policyname ILIKE '%advertisement%';

5. Check file size and type:
   - Max file size: 10MB
   - Allowed types: JPEG, PNG, WEBP, GIF

6. Test bucket access:
   SELECT bucket_id, name FROM storage.objects 
   WHERE bucket_id = 'advertisements' LIMIT 5;
*/

-- ============================================================================
-- DONE! Advertisements storage bucket is ready for both admin and student uploads
-- ============================================================================

NOTIFY pgsql, 'Advertisements storage bucket setup complete! ✓';
