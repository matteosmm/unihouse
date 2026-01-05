-- =====================================================
-- UniHouse Database Setup - Part 6: Storage Setup
-- =====================================================
-- Configure storage buckets and policies for images

-- =====================================================
-- CREATE STORAGE BUCKETS
-- =====================================================

-- Create bucket for listing images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'listings',
  'listings',
  true,
  5242880, -- 5MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
)
ON CONFLICT (id) DO NOTHING;

-- Create bucket for marketplace images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'marketplace',
  'marketplace',
  true,
  5242880, -- 5MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
)
ON CONFLICT (id) DO NOTHING;

-- Create bucket for user avatars
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'avatars',
  'avatars',
  true,
  2097152, -- 2MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
)
ON CONFLICT (id) DO NOTHING;

-- Create bucket for review images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'reviews',
  'reviews',
  true,
  3145728, -- 3MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
)
ON CONFLICT (id) DO NOTHING;

-- Create bucket for chat images
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'chat',
  'chat',
  true,
  5242880, -- 5MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg']
)
ON CONFLICT (id) DO NOTHING;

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
-- STORAGE POLICIES FOR LISTINGS BUCKET
-- =====================================================

-- Anyone can view listing images
CREATE POLICY "Anyone can view listing images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'listings');

-- Admins can upload listing images
CREATE POLICY "Admins can upload listing images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'listings' AND
    EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- Admins can update their listing images
CREATE POLICY "Admins can update listing images"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'listings' AND
    EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- Admins can delete their listing images
CREATE POLICY "Admins can delete listing images"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'listings' AND
    EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- =====================================================
-- STORAGE POLICIES FOR MARKETPLACE BUCKET
-- =====================================================

-- Anyone can view marketplace images
CREATE POLICY "Anyone can view marketplace images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'marketplace');

-- Authenticated users can upload marketplace images
CREATE POLICY "Users can upload marketplace images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'marketplace' AND
    auth.uid() IS NOT NULL
  );

-- Users can update their marketplace images
CREATE POLICY "Users can update own marketplace images"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'marketplace' AND
    auth.uid() IS NOT NULL
  );

-- Users can delete their marketplace images
CREATE POLICY "Users can delete own marketplace images"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'marketplace' AND
    auth.uid() IS NOT NULL
  );

-- =====================================================
-- STORAGE POLICIES FOR AVATARS BUCKET
-- =====================================================

-- Anyone can view avatars
CREATE POLICY "Anyone can view avatars"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

-- Users can upload their own avatar
CREATE POLICY "Users can upload own avatar"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'avatars' AND
    auth.uid() IS NOT NULL AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

-- Users can update their own avatar
CREATE POLICY "Users can update own avatar"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'avatars' AND
    auth.uid() IS NOT NULL AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

-- Users can delete their own avatar
CREATE POLICY "Users can delete own avatar"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'avatars' AND
    auth.uid() IS NOT NULL AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

-- =====================================================
-- STORAGE POLICIES FOR REVIEWS BUCKET
-- =====================================================

-- Anyone can view review images
CREATE POLICY "Anyone can view review images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'reviews');

-- Authenticated users can upload review images
CREATE POLICY "Users can upload review images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'reviews' AND
    auth.uid() IS NOT NULL
  );

-- Users can update their review images
CREATE POLICY "Users can update own review images"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'reviews' AND
    auth.uid() IS NOT NULL
  );

-- Users can delete their review images
CREATE POLICY "Users can delete own review images"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'reviews' AND
    auth.uid() IS NOT NULL
  );

-- =====================================================
-- STORAGE POLICIES FOR CHAT BUCKET
-- =====================================================

-- Users can view images in their conversations
CREATE POLICY "Users can view chat images in their conversations"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'chat' AND
    auth.uid() IS NOT NULL
  );

-- Users can upload chat images
CREATE POLICY "Users can upload chat images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'chat' AND
    auth.uid() IS NOT NULL
  );

-- Users can delete their chat images
CREATE POLICY "Users can delete own chat images"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'chat' AND
    auth.uid() IS NOT NULL
  );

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

-- =====================================================
-- HELPER FUNCTIONS FOR STORAGE
-- =====================================================

-- Get public URL for storage object
CREATE OR REPLACE FUNCTION public.get_storage_url(
  bucket_name TEXT,
  file_path TEXT
)
RETURNS TEXT AS $$
BEGIN
  RETURN 'https://zyfingxkfudtltmdljgb.supabase.co/storage/v1/object/public/' || bucket_name || '/' || file_path;
END;
$$ LANGUAGE plpgsql;

-- Upload and get URL helper
CREATE OR REPLACE FUNCTION public.process_image_upload(
  p_bucket TEXT,
  p_file_path TEXT,
  p_entity_type TEXT,
  p_entity_id UUID
)
RETURNS TEXT AS $$
DECLARE
  image_url TEXT;
BEGIN
  image_url := public.get_storage_url(p_bucket, p_file_path);
  
  -- Log the upload activity
  PERFORM public.log_activity(
    'image_upload',
    p_entity_type,
    p_entity_id,
    jsonb_build_object('bucket', p_bucket, 'path', p_file_path)
  );
  
  RETURN image_url;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
