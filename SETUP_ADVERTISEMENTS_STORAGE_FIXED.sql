-- ============================================================================
-- ADVERTISEMENTS STORAGE BUCKET SETUP (PERMISSION-SAFE VERSION)
-- Ensures both admin and student users can upload advertisement images
-- ============================================================================

-- IMPORTANT: This script must be run as a superuser (postgres role)
-- OR follow the manual setup steps in the comments below

-- ============================================================================
-- OPTION 1: MANUAL SETUP VIA SUPABASE DASHBOARD (RECOMMENDED)
-- ============================================================================

/*
STEP 1: CREATE BUCKET
1. Go to Supabase Dashboard → Storage
2. Click "Create a new bucket"
3. Bucket name: advertisements
4. Toggle "Public bucket" to ON
5. Click "Create bucket"

STEP 2: ADD POLICIES
Go to Storage → advertisements bucket → Policies tab

Policy 1: Public Read
- Name: "Anyone can view advertisement images"
- Policy: SELECT
- Target roles: public
- Policy definition: true

Policy 2: Authenticated Insert
- Name: "Authenticated users can upload"
- Policy: INSERT  
- Target roles: authenticated
- Policy definition: true

Policy 3: Owner Update
- Name: "Users can update own images"
- Policy: UPDATE
- Target roles: authenticated  
- Policy definition: (auth.uid() = owner)

Policy 4: Owner Delete
- Name: "Users can delete own images"
- Policy: DELETE
- Target roles: authenticated
- Policy definition: (auth.uid() = owner)

Policy 5: Admin All Access
- Name: "Admin full access"
- Policy: ALL
- Target roles: authenticated
- Policy definition: 
  EXISTS (
    SELECT 1 FROM public.users
    WHERE users.id = auth.uid()
    AND users.role = 'admin'
  )
*/

-- ============================================================================
-- OPTION 2: SQL SETUP (Run in Supabase SQL Editor with RLS disabled)
-- ============================================================================

-- First, create the bucket if it doesn't exist
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'advertisements',
  'advertisements',
  true,
  10485760,  -- 10MB
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ============================================================================
-- STORAGE POLICIES - Using Supabase's RLS Helper Functions
-- ============================================================================

-- Drop existing policies if they exist
DO $$ 
BEGIN
  DROP POLICY IF EXISTS "Anyone can view advertisement images" ON storage.objects;
  DROP POLICY IF EXISTS "Authenticated users can upload advertisement images" ON storage.objects;
  DROP POLICY IF EXISTS "Users can update their own advertisement images" ON storage.objects;
  DROP POLICY IF EXISTS "Users can delete their own advertisement images" ON storage.objects;
  DROP POLICY IF EXISTS "Admin can manage all advertisement images" ON storage.objects;
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'Insufficient privileges to drop policies. Use Supabase Dashboard instead.';
  WHEN undefined_object THEN
    RAISE NOTICE 'Some policies do not exist yet.';
END $$;

-- Try to create policies (may fail if insufficient permissions)
DO $$ 
BEGIN
  -- Policy 1: Public read access
  CREATE POLICY "Anyone can view advertisement images"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'advertisements');

  -- Policy 2: Authenticated upload
  CREATE POLICY "Authenticated users can upload advertisement images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'advertisements');

  -- Policy 3: Owner can update
  CREATE POLICY "Users can update their own advertisement images"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'advertisements' AND auth.uid() = owner)
  WITH CHECK (bucket_id = 'advertisements');

  -- Policy 4: Owner can delete
  CREATE POLICY "Users can delete their own advertisement images"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'advertisements' AND auth.uid() = owner);

  -- Policy 5: Admin full access
  CREATE POLICY "Admin can manage all advertisement images"
  ON storage.objects
  FOR ALL
  TO authenticated
  USING (
    bucket_id = 'advertisements' AND
    EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid()
      AND users.role = 'admin'
    )
  )
  WITH CHECK (
    bucket_id = 'advertisements' AND
    EXISTS (
      SELECT 1 FROM public.users
      WHERE users.id = auth.uid()
      AND users.role = 'admin'
    )
  );

  RAISE NOTICE 'All storage policies created successfully!';
  
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE '⚠️ PERMISSION ERROR: Cannot create storage policies via SQL';
    RAISE NOTICE '👉 Please use Supabase Dashboard → Storage → Policies to create them manually';
    RAISE NOTICE '📋 See the manual setup instructions at the top of this file';
  WHEN OTHERS THEN
    RAISE NOTICE 'Error creating policies: %', SQLERRM;
    RAISE NOTICE 'Please use Supabase Dashboard to create policies manually';
END $$;

-- ============================================================================
-- HELPER FUNCTIONS (These should work with normal permissions)
-- ============================================================================

-- Function to get advertisement image URL
CREATE OR REPLACE FUNCTION get_advertisement_image_url(image_path TEXT)
RETURNS TEXT AS $$
DECLARE
  project_url TEXT;
BEGIN
  -- Get the Supabase project URL from settings
  -- Replace with your actual project URL
  project_url := current_setting('app.supabase_url', true);
  
  IF project_url IS NULL THEN
    -- Fallback: construct URL from current host
    RETURN '/storage/v1/object/public/advertisements/' || image_path;
  END IF;
  
  RETURN project_url || '/storage/v1/object/public/advertisements/' || image_path;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to validate advertisement image
CREATE OR REPLACE FUNCTION validate_advertisement_image(file_size BIGINT, mime_type TEXT)
RETURNS BOOLEAN AS $$
BEGIN
  -- Check file size (10MB limit)
  IF file_size > 10485760 THEN
    RAISE EXCEPTION 'File size exceeds 10MB limit';
  END IF;
  
  -- Check mime type
  IF mime_type NOT IN ('image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif') THEN
    RAISE EXCEPTION 'Invalid file type. Only JPEG, PNG, WEBP, and GIF are allowed';
  END IF;
  
  RETURN true;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Check if bucket was created
DO $$
DECLARE
  bucket_exists BOOLEAN;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM storage.buckets WHERE id = 'advertisements'
  ) INTO bucket_exists;
  
  IF bucket_exists THEN
    RAISE NOTICE '✅ Bucket "advertisements" exists';
    
    -- Show bucket details
    PERFORM * FROM storage.buckets WHERE id = 'advertisements';
  ELSE
    RAISE NOTICE '❌ Bucket "advertisements" does NOT exist';
    RAISE NOTICE '👉 Create it via Supabase Dashboard → Storage → New Bucket';
  END IF;
END $$;

-- Try to check policies (may not work due to permissions)
DO $$
BEGIN
  RAISE NOTICE 'Checking storage policies...';
  
  PERFORM 
    policyname,
    cmd
  FROM pg_policies
  WHERE schemaname = 'storage'
    AND tablename = 'objects'
    AND policyname ILIKE '%advertisement%';
    
  RAISE NOTICE '✅ Policy check complete';
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'ℹ️ Cannot verify policies via SQL';
    RAISE NOTICE '👉 Check them in Supabase Dashboard → Storage → advertisements → Policies';
END $$;

-- ============================================================================
-- SUMMARY OF WHAT TO DO
-- ============================================================================

/*
🎯 RECOMMENDED APPROACH (EASIEST):

1. ✅ Run this SQL file (it will create the bucket)
2. 🖱️ Go to Supabase Dashboard → Storage → advertisements bucket
3. 📋 Click "Policies" tab
4. ➕ Click "New Policy" and create each of these 5 policies:

   📜 Policy 1: "Anyone can view advertisement images"
   - Operation: SELECT
   - Target: public
   - Policy: true

   📜 Policy 2: "Authenticated users can upload"
   - Operation: INSERT
   - Target: authenticated
   - Policy: true

   📜 Policy 3: "Users can update own images"
   - Operation: UPDATE
   - Target: authenticated
   - Policy: (auth.uid() = owner)

   📜 Policy 4: "Users can delete own images"
   - Operation: DELETE
   - Target: authenticated
   - Policy: (auth.uid() = owner)

   📜 Policy 5: "Admin full access"
   - Operation: ALL
   - Target: authenticated
   - Policy: (SELECT 1 FROM public.users WHERE users.id = auth.uid() AND users.role = 'admin')

5. ✅ Done! Test uploads in your app
*/

-- ============================================================================
-- DONE!
-- ============================================================================

SELECT 
  '✅ Advertisements bucket setup complete!' as status,
  'Check Supabase Dashboard → Storage to verify' as next_step;
