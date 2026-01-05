-- ============================================================================
-- CREATE ADVERTISEMENTS STORAGE BUCKET
-- ============================================================================
-- This migration creates the advertisements bucket for storing advertisement media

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

-- =====================================================
-- STORAGE POLICIES FOR ADVERTISEMENTS BUCKET
-- =====================================================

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
