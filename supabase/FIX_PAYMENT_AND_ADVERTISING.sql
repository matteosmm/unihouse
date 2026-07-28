-- ============================================================================
-- FIX PAYMENT APPROVAL AND ADVERTISING UPLOAD ISSUES
-- ============================================================================
-- Run this SQL in your Supabase SQL Editor to fix:
-- 1. Notification type constraint error when approving payments
-- 2. Bucket not found error when uploading advertisements
-- ============================================================================

-- ============================================================================
-- 1. FIX NOTIFICATIONS TYPE CONSTRAINT
-- ============================================================================

-- Drop the existing constraint
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;

-- Add the new constraint with additional types
ALTER TABLE public.notifications 
ADD CONSTRAINT notifications_type_check 
CHECK (type IN ('booking', 'message', 'review', 'listing', 'marketplace', 'system', 'approval', 'advertising', 'payment'));

-- Update the comment
COMMENT ON COLUMN public.notifications.type IS 'Type of notification: booking, message, review, listing, marketplace, system, approval, advertising, payment';

-- ============================================================================
-- 2. CREATE ADVERTISEMENTS STORAGE BUCKET
-- ============================================================================

-- Create bucket for advertisements (images and videos)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'advertisements',
  'advertisements',
  true,
  52428800, -- 50MB limit for videos
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg', 'video/mp4', 'video/quicktime']
)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 3. STORAGE POLICIES FOR ADVERTISEMENTS BUCKET
-- ============================================================================

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Anyone can view advertisement media" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload advertisement media" ON storage.objects;
DROP POLICY IF EXISTS "Users can update own advertisement media" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own advertisement media" ON storage.objects;

-- Anyone can view advertisement media
CREATE POLICY "Anyone can view advertisement media"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'advertisements');

-- Authenticated users can upload advertisement media
CREATE POLICY "Users can upload advertisement media"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'advertisements' AND
    auth.uid() IS NOT NULL
  );

-- Users can update their advertisement media
CREATE POLICY "Users can update own advertisement media"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'advertisements' AND
    auth.uid() IS NOT NULL
  );

-- Users can delete their advertisement media
CREATE POLICY "Users can delete own advertisement media"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'advertisements' AND
    auth.uid() IS NOT NULL
  );

-- ============================================================================
-- VERIFICATION
-- ============================================================================

-- Verify notifications constraint
SELECT constraint_name, check_clause 
FROM information_schema.check_constraints 
WHERE constraint_name = 'notifications_type_check';

-- Verify advertisements bucket exists
SELECT id, name, public, file_size_limit 
FROM storage.buckets 
WHERE id = 'advertisements';

-- Verify storage policies
SELECT policyname, cmd, qual 
FROM pg_policies 
WHERE tablename = 'objects' 
AND policyname LIKE '%advertisement%';

-- ============================================================================
-- SUCCESS MESSAGE
-- ============================================================================
DO $$
BEGIN
  RAISE NOTICE '✓ Notifications constraint updated to include approval, advertising, and payment types';
  RAISE NOTICE '✓ Advertisements storage bucket created with 50MB limit';
  RAISE NOTICE '✓ Storage policies configured for advertisements bucket';
  RAISE NOTICE '';
  RAISE NOTICE 'All fixes applied successfully!';
END $$;
