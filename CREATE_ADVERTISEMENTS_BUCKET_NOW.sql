-- ============================================================================
-- QUICK FIX: Create Advertisements Bucket
-- Run this in Supabase SQL Editor
-- ============================================================================

-- Step 1: Create the bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'advertisements',
  'advertisements',
  true,  -- Public bucket
  10485760,  -- 10MB limit
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Step 2: Verify bucket was created
SELECT 
  id,
  name,
  public,
  file_size_limit,
  created_at
FROM storage.buckets 
WHERE id = 'advertisements';

-- ============================================================================
-- IMPORTANT: After running this, you MUST add policies via Dashboard
-- ============================================================================

/*
Go to: Supabase Dashboard → Storage → advertisements bucket → Policies

Create these 5 policies by clicking "New Policy":

1️⃣ POLICY: "Public can view"
   - Operation: SELECT
   - Target: public
   - Definition: bucket_id = 'advertisements'

2️⃣ POLICY: "Authenticated can upload"
   - Operation: INSERT
   - Target: authenticated
   - Definition: bucket_id = 'advertisements'

3️⃣ POLICY: "Owner can update"
   - Operation: UPDATE
   - Target: authenticated
   - Definition: (bucket_id = 'advertisements') AND (auth.uid() = owner)

4️⃣ POLICY: "Owner can delete"
   - Operation: DELETE
   - Target: authenticated
   - Definition: (bucket_id = 'advertisements') AND (auth.uid() = owner)

5️⃣ POLICY: "Admin full access"
   - Operation: ALL
   - Target: authenticated
   - Definition: (bucket_id = 'advertisements') AND (EXISTS (SELECT 1 FROM public.users WHERE users.id = auth.uid() AND users.role = 'admin'))

*/

-- ============================================================================
-- Once policies are added, test with this query:
-- ============================================================================

-- Count policies for advertisements bucket
SELECT COUNT(*) as policy_count
FROM pg_policies
WHERE schemaname = 'storage'
  AND tablename = 'objects'
  AND policyname ILIKE '%advertisement%';

-- Should return 5 policies

-- ============================================================================
-- TEST YOUR UPLOAD
-- ============================================================================

-- After setup, test upload in your app with:
/*
const { data, error } = await supabase.storage
  .from('advertisements')
  .upload('test.jpg', file);

if (error) {
  console.error('Error:', error.message);
} else {
  console.log('✅ Upload successful!');
}
*/
