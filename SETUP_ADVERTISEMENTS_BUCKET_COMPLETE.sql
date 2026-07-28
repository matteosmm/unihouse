-- ============================================================================
-- COMPLETE ADVERTISEMENTS BUCKET SETUP
-- Supports: Images + Videos | Admin + Student Uploads
-- ============================================================================

-- ============================================================================
-- STEP 1: CREATE BUCKET WITH IMAGE & VIDEO SUPPORT
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'advertisements',
  'advertisements',
  true,  -- Public bucket so everyone can view ads
  52428800,  -- 50MB file size limit (for videos)
  ARRAY[
    -- Image formats
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    -- Video formats
    'video/mp4',
    'video/mpeg',
    'video/quicktime',
    'video/x-msvideo',
    'video/webm'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Verify bucket creation
SELECT 
  id as "Bucket Name",
  public as "Is Public",
  file_size_limit as "Max File Size (bytes)",
  pg_size_pretty(file_size_limit::bigint) as "Max Size (readable)",
  array_length(allowed_mime_types, 1) as "Allowed Types Count",
  created_at as "Created At"
FROM storage.buckets 
WHERE id = 'advertisements';

-- ============================================================================
-- STEP 2: STORAGE POLICIES FOR ADMIN & STUDENT UPLOADS
-- ============================================================================

-- Drop existing policies if they exist
DO $$ 
BEGIN
  DROP POLICY IF EXISTS "Anyone can view advertisement media" ON storage.objects;
  DROP POLICY IF EXISTS "Authenticated users can upload advertisement media" ON storage.objects;
  DROP POLICY IF EXISTS "Users can update their own advertisement media" ON storage.objects;
  DROP POLICY IF EXISTS "Users can delete their own advertisement media" ON storage.objects;
  DROP POLICY IF EXISTS "Admin full access to advertisement media" ON storage.objects;
  RAISE NOTICE '✓ Old policies dropped';
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'ℹ️ Some policies did not exist';
END $$;

-- Policy 1: PUBLIC READ - Anyone can view advertisement images/videos
CREATE POLICY "Anyone can view advertisement media"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'advertisements');

-- Policy 2: AUTHENTICATED INSERT - Both admin and students can upload
CREATE POLICY "Authenticated users can upload advertisement media"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'advertisements'
  AND auth.role() = 'authenticated'
);

-- Policy 3: OWNER UPDATE - Users can update their own uploads
CREATE POLICY "Users can update their own advertisement media"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'advertisements'
  AND auth.uid() = owner
)
WITH CHECK (
  bucket_id = 'advertisements'
  AND auth.uid() = owner
);

-- Policy 4: OWNER DELETE - Users can delete their own uploads
CREATE POLICY "Users can delete their own advertisement media"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'advertisements'
  AND auth.uid() = owner
);

-- Policy 5: ADMIN OVERRIDE - Admin has full access to all media
CREATE POLICY "Admin full access to advertisement media"
ON storage.objects
FOR ALL
TO authenticated
USING (
  bucket_id = 'advertisements'
  AND EXISTS (
    SELECT 1 FROM public.users
    WHERE users.id = auth.uid()
    AND users.role = 'admin'
  )
)
WITH CHECK (
  bucket_id = 'advertisements'
  AND EXISTS (
    SELECT 1 FROM public.users
    WHERE users.id = auth.uid()
    AND users.role = 'admin'
  )
);

-- ============================================================================
-- STEP 3: HELPER FUNCTIONS
-- ============================================================================

-- Function to get media URL
CREATE OR REPLACE FUNCTION get_advertisement_media_url(media_path TEXT)
RETURNS TEXT AS $$
BEGIN
  RETURN '/storage/v1/object/public/advertisements/' || media_path;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to validate advertisement media
CREATE OR REPLACE FUNCTION validate_advertisement_media(
  file_size BIGINT, 
  mime_type TEXT
)
RETURNS TABLE (
  is_valid BOOLEAN,
  error_message TEXT,
  file_type TEXT
) AS $$
BEGIN
  -- Check file size (50MB limit)
  IF file_size > 52428800 THEN
    RETURN QUERY SELECT false, 'File size exceeds 50MB limit'::TEXT, 'unknown'::TEXT;
    RETURN;
  END IF;
  
  -- Check if image
  IF mime_type IN ('image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif') THEN
    RETURN QUERY SELECT true, NULL::TEXT, 'image'::TEXT;
    RETURN;
  END IF;
  
  -- Check if video
  IF mime_type IN ('video/mp4', 'video/mpeg', 'video/quicktime', 'video/x-msvideo', 'video/webm') THEN
    RETURN QUERY SELECT true, NULL::TEXT, 'video'::TEXT;
    RETURN;
  END IF;
  
  -- Invalid type
  RETURN QUERY SELECT 
    false, 
    'Invalid file type. Only images (JPEG, PNG, WEBP, GIF) and videos (MP4, MPEG, MOV, AVI, WEBM) are allowed'::TEXT,
    'invalid'::TEXT;
END;
$$ LANGUAGE plpgsql;

-- Function to get user's advertisement media
CREATE OR REPLACE FUNCTION get_user_advertisement_media(user_id UUID)
RETURNS TABLE (
  name TEXT,
  size BIGINT,
  mime_type TEXT,
  created_at TIMESTAMPTZ,
  public_url TEXT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    o.name::TEXT,
    (o.metadata->>'size')::BIGINT as size,
    (o.metadata->>'mimetype')::TEXT as mime_type,
    o.created_at,
    '/storage/v1/object/public/advertisements/' || o.name as public_url
  FROM storage.objects o
  WHERE o.bucket_id = 'advertisements'
    AND o.owner = user_id
  ORDER BY o.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to cleanup old unused media
CREATE OR REPLACE FUNCTION cleanup_unused_advertisement_media(days_old INTEGER DEFAULT 90)
RETURNS TABLE (
  deleted_count INTEGER,
  freed_space BIGINT
) AS $$
DECLARE
  total_deleted INTEGER := 0;
  total_size BIGINT := 0;
BEGIN
  -- Get size before deletion
  SELECT 
    COUNT(*),
    COALESCE(SUM((metadata->>'size')::BIGINT), 0)
  INTO total_deleted, total_size
  FROM storage.objects
  WHERE bucket_id = 'advertisements'
    AND created_at < NOW() - (days_old || ' days')::INTERVAL
    AND NOT EXISTS (
      SELECT 1 FROM advertisements
      WHERE advertisements.images @> ARRAY[storage.objects.name]
    );
  
  -- Delete old unused files
  DELETE FROM storage.objects
  WHERE bucket_id = 'advertisements'
    AND created_at < NOW() - (days_old || ' days')::INTERVAL
    AND NOT EXISTS (
      SELECT 1 FROM advertisements
      WHERE advertisements.images @> ARRAY[storage.objects.name]
    );
  
  RETURN QUERY SELECT total_deleted, total_size;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- STEP 4: VERIFICATION
-- ============================================================================

-- Check bucket configuration
SELECT 
  '✅ Bucket Configuration' as "Status",
  id as "Bucket Name",
  CASE WHEN public THEN '✓ Public' ELSE '✗ Private' END as "Access",
  pg_size_pretty(file_size_limit::bigint) as "Max Size",
  array_length(allowed_mime_types, 1) as "Allowed Types"
FROM storage.buckets 
WHERE id = 'advertisements';

-- Check policies
SELECT 
  '✅ Storage Policies' as "Status",
  COUNT(*) as "Total Policies",
  COUNT(*) FILTER (WHERE cmd = 'SELECT') as "Read Policies",
  COUNT(*) FILTER (WHERE cmd = 'INSERT') as "Upload Policies",
  COUNT(*) FILTER (WHERE cmd = 'UPDATE') as "Update Policies",
  COUNT(*) FILTER (WHERE cmd = 'DELETE') as "Delete Policies",
  COUNT(*) FILTER (WHERE cmd = 'ALL') as "Full Access Policies"
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND policyname ILIKE '%advertisement%';

-- List all advertisement policies
SELECT 
  policyname as "Policy Name",
  cmd as "Operation",
  CASE 
    WHEN roles = '{public}' THEN 'Public'
    WHEN roles = '{authenticated}' THEN 'Authenticated Users'
    ELSE 'Custom'
  END as "Target"
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND policyname ILIKE '%advertisement%'
ORDER BY policyname;

-- Check RLS status
SELECT 
  '✅ Security Status' as "Status",
  tablename as "Table",
  CASE 
    WHEN rowsecurity THEN '✓ RLS Enabled' 
    ELSE '✗ RLS Disabled' 
  END as "Row Level Security"
FROM pg_tables
WHERE schemaname = 'storage'
  AND tablename = 'objects';

-- Count existing media
SELECT 
  '📊 Current Storage' as "Status",
  COUNT(*) as "Total Files",
  COUNT(*) FILTER (WHERE name LIKE '%.jpg' OR name LIKE '%.jpeg' OR name LIKE '%.png' OR name LIKE '%.gif' OR name LIKE '%.webp') as "Images",
  COUNT(*) FILTER (WHERE name LIKE '%.mp4' OR name LIKE '%.mov' OR name LIKE '%.avi' OR name LIKE '%.webm') as "Videos",
  pg_size_pretty(COALESCE(SUM((metadata->>'size')::BIGINT), 0)) as "Total Size"
FROM storage.objects
WHERE bucket_id = 'advertisements';

-- ============================================================================
-- STEP 5: TEST QUERIES
-- ============================================================================

-- Test: Validate image file
SELECT * FROM validate_advertisement_media(2048000, 'image/jpeg');
-- Expected: is_valid = true, file_type = 'image'

-- Test: Validate video file
SELECT * FROM validate_advertisement_media(10485760, 'video/mp4');
-- Expected: is_valid = true, file_type = 'video'

-- Test: Invalid file type
SELECT * FROM validate_advertisement_media(1024, 'application/pdf');
-- Expected: is_valid = false, error_message shown

-- Test: File too large
SELECT * FROM validate_advertisement_media(53428800, 'video/mp4');
-- Expected: is_valid = false, error about size

-- ============================================================================
-- USAGE EXAMPLES
-- ============================================================================

/*
=== UPLOAD IMAGE (Student or Admin) ===

const uploadAdvertisementImage = async (file: File, userId: string) => {
  const fileExt = file.name.split('.').pop();
  const fileName = `${userId}/${Date.now()}.${fileExt}`;
  
  const { data, error } = await supabase.storage
    .from('advertisements')
    .upload(fileName, file, {
      cacheControl: '3600',
      upsert: false
    });
    
  if (error) {
    console.error('Upload failed:', error.message);
    return null;
  }
  
  const { data: { publicUrl } } = supabase.storage
    .from('advertisements')
    .getPublicUrl(fileName);
    
  return publicUrl;
};

=== UPLOAD VIDEO ===

const uploadAdvertisementVideo = async (file: File, userId: string) => {
  // Check file size (max 50MB)
  if (file.size > 52428800) {
    alert('Video must be less than 50MB');
    return null;
  }
  
  const fileExt = file.name.split('.').pop();
  const fileName = `${userId}/videos/${Date.now()}.${fileExt}`;
  
  const { data, error } = await supabase.storage
    .from('advertisements')
    .upload(fileName, file, {
      cacheControl: '3600',
      upsert: false
    });
    
  if (error) {
    console.error('Video upload failed:', error.message);
    return null;
  }
  
  const { data: { publicUrl } } = supabase.storage
    .from('advertisements')
    .getPublicUrl(fileName);
    
  return publicUrl;
};

=== DELETE MEDIA ===

const deleteAdvertisementMedia = async (filePath: string) => {
  const { error } = await supabase.storage
    .from('advertisements')
    .remove([filePath]);
    
  if (error) {
    console.error('Delete failed:', error.message);
    return false;
  }
  
  return true;
};

=== GET USER'S MEDIA ===

-- SQL query
SELECT * FROM get_user_advertisement_media('user-uuid-here');

-- Or in app
const { data, error } = await supabase
  .from('storage.objects')
  .select('*')
  .eq('bucket_id', 'advertisements')
  .eq('owner', userId);
*/

-- ============================================================================
-- FINAL SUMMARY
-- ============================================================================

DO $$
DECLARE
  bucket_exists BOOLEAN;
  policy_count INTEGER;
BEGIN
  -- Check bucket
  SELECT EXISTS(SELECT 1 FROM storage.buckets WHERE id = 'advertisements') INTO bucket_exists;
  
  -- Count policies
  SELECT COUNT(*) INTO policy_count
  FROM pg_policies
  WHERE schemaname = 'storage'
    AND tablename = 'objects'
    AND policyname ILIKE '%advertisement%';
  
  RAISE NOTICE '';
  RAISE NOTICE '═══════════════════════════════════════════════════════';
  RAISE NOTICE '✅ ADVERTISEMENTS BUCKET SETUP COMPLETE!';
  RAISE NOTICE '═══════════════════════════════════════════════════════';
  RAISE NOTICE '';
  RAISE NOTICE 'Bucket Status: %', CASE WHEN bucket_exists THEN '✓ Created' ELSE '✗ Not Found' END;
  RAISE NOTICE 'Policies Created: % policies', policy_count;
  RAISE NOTICE '';
  RAISE NOTICE 'Supported Formats:';
  RAISE NOTICE '  📷 Images: JPEG, PNG, WEBP, GIF';
  RAISE NOTICE '  🎥 Videos: MP4, MPEG, MOV, AVI, WEBM';
  RAISE NOTICE '  📦 Max Size: 50MB per file';
  RAISE NOTICE '';
  RAISE NOTICE 'Permissions:';
  RAISE NOTICE '  ✓ Students can upload images & videos';
  RAISE NOTICE '  ✓ Admin can upload & manage all media';
  RAISE NOTICE '  ✓ Public can view all advertisements';
  RAISE NOTICE '  ✓ Users can edit/delete their own uploads';
  RAISE NOTICE '';
  RAISE NOTICE '🚀 Ready to use! Test uploads in your app.';
  RAISE NOTICE '═══════════════════════════════════════════════════════';
END $$;
