-- ============================================================================
-- ADVERTISEMENT VIDEO BUCKETS - 100 BUCKETS FOR LOAD BALANCING
-- Creates 100 storage buckets for video advertisements with automatic failover
-- ============================================================================

-- 1. CREATE 100 VIDEO ADVERTISEMENT BUCKETS
-- ============================================================================

DO $$
DECLARE
  bucket_num INTEGER;
  v_bucket_name TEXT;
BEGIN
  FOR bucket_num IN 1..100 LOOP
    v_bucket_name := 'ad-videos-' || LPAD(bucket_num::TEXT, 3, '0');
    
    -- Create bucket if it doesn't exist
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      v_bucket_name,
      v_bucket_name,
      true,
      524288000, -- 500MB limit per file
      ARRAY['video/mp4', 'video/quicktime', 'video/x-msvideo', 'video/x-matroska', 'video/webm']
    )
    ON CONFLICT (id) DO NOTHING;
    
    RAISE NOTICE 'Created bucket: %', v_bucket_name;
  END LOOP;
END $$;

-- 2. CREATE BUCKET USAGE TRACKING TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS ad_video_bucket_usage (
  bucket_name TEXT PRIMARY KEY,
  file_count INTEGER DEFAULT 0,
  total_size_bytes BIGINT DEFAULT 0,
  last_used_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  is_full BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Initialize tracking for all 100 buckets
DO $$
DECLARE
  bucket_num INTEGER;
  v_bucket_name TEXT;
BEGIN
  FOR bucket_num IN 1..100 LOOP
    v_bucket_name := 'ad-videos-' || LPAD(bucket_num::TEXT, 3, '0');
    
    INSERT INTO ad_video_bucket_usage (bucket_name)
    VALUES (v_bucket_name)
    ON CONFLICT (bucket_name) DO NOTHING;
  END LOOP;
END $$;

-- 3. CREATE FUNCTION TO GET NEXT AVAILABLE BUCKET
-- ============================================================================

CREATE OR REPLACE FUNCTION get_next_available_video_bucket()
RETURNS TEXT AS $$
DECLARE
  selected_bucket TEXT;
  max_files_per_bucket INTEGER := 10000; -- Max 10,000 files per bucket
  max_size_per_bucket BIGINT := 107374182400; -- Max 100GB per bucket
BEGIN
  -- Find the least used bucket that's not full
  SELECT bucket_name INTO selected_bucket
  FROM ad_video_bucket_usage
  WHERE is_full = FALSE
    AND file_count < max_files_per_bucket
    AND total_size_bytes < max_size_per_bucket
  ORDER BY file_count ASC, total_size_bytes ASC, last_used_at ASC
  LIMIT 1;
  
  -- If no bucket found, try to find any bucket with space
  IF selected_bucket IS NULL THEN
    SELECT bucket_name INTO selected_bucket
    FROM ad_video_bucket_usage
    WHERE file_count < max_files_per_bucket
      AND total_size_bytes < max_size_per_bucket
    ORDER BY file_count ASC
    LIMIT 1;
  END IF;
  
  -- If still no bucket, reset the fullest bucket (emergency fallback)
  IF selected_bucket IS NULL THEN
    SELECT bucket_name INTO selected_bucket
    FROM ad_video_bucket_usage
    ORDER BY file_count DESC
    LIMIT 1;
    
    -- Reset the bucket
    UPDATE ad_video_bucket_usage
    SET is_full = FALSE
    WHERE bucket_name = selected_bucket;
  END IF;
  
  -- Update last used timestamp
  UPDATE ad_video_bucket_usage
  SET last_used_at = NOW()
  WHERE bucket_name = selected_bucket;
  
  RETURN selected_bucket;
END;
$$ LANGUAGE plpgsql;

-- 4. CREATE FUNCTION TO UPDATE BUCKET USAGE
-- ============================================================================

CREATE OR REPLACE FUNCTION update_bucket_usage(
  p_bucket_name TEXT,
  p_file_size BIGINT
)
RETURNS VOID AS $$
DECLARE
  max_files_per_bucket INTEGER := 10000;
  max_size_per_bucket BIGINT := 107374182400; -- 100GB
BEGIN
  -- Update bucket statistics
  UPDATE ad_video_bucket_usage
  SET 
    file_count = file_count + 1,
    total_size_bytes = total_size_bytes + p_file_size,
    last_used_at = NOW(),
    updated_at = NOW(),
    is_full = (file_count + 1 >= max_files_per_bucket) OR 
              (total_size_bytes + p_file_size >= max_size_per_bucket)
  WHERE bucket_name = p_bucket_name;
END;
$$ LANGUAGE plpgsql;

-- 5. CREATE VIDEO METADATA TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS ad_video_metadata (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bucket_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  duration_seconds INTEGER,
  public_url TEXT NOT NULL,
  thumbnail_url TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'deleted', 'processing')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_ad_video_metadata_user ON ad_video_metadata(user_id);
CREATE INDEX IF NOT EXISTS idx_ad_video_metadata_bucket ON ad_video_metadata(bucket_name);
CREATE INDEX IF NOT EXISTS idx_ad_video_metadata_status ON ad_video_metadata(status);
CREATE INDEX IF NOT EXISTS idx_ad_video_metadata_created ON ad_video_metadata(created_at DESC);

-- 6. ENABLE RLS ON VIDEO METADATA TABLE
-- ============================================================================

ALTER TABLE ad_video_metadata ENABLE ROW LEVEL SECURITY;

-- Users can view their own videos
CREATE POLICY "Users can view own videos"
ON ad_video_metadata FOR SELECT
USING (auth.uid() = user_id);

-- Users can insert their own videos
CREATE POLICY "Users can insert own videos"
ON ad_video_metadata FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Users can update their own videos
CREATE POLICY "Users can update own videos"
ON ad_video_metadata FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Admins can view all videos
CREATE POLICY "Admins can view all videos"
ON ad_video_metadata FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users 
    WHERE users.id = auth.uid() 
    AND users.role = 'admin'
  )
);

-- 7. CREATE STORAGE POLICIES FOR ALL VIDEO BUCKETS
-- ============================================================================

DO $$
DECLARE
  bucket_num INTEGER;
  v_bucket_name TEXT;
  policy_name TEXT;
BEGIN
  FOR bucket_num IN 1..100 LOOP
    v_bucket_name := 'ad-videos-' || LPAD(bucket_num::TEXT, 3, '0');
    
    -- Allow authenticated users to upload
    policy_name := v_bucket_name || '_upload';
    EXECUTE format('
      DROP POLICY IF EXISTS %I ON storage.objects;
      CREATE POLICY %I ON storage.objects
      FOR INSERT TO authenticated
      WITH CHECK (bucket_id = %L);
    ', policy_name, policy_name, v_bucket_name);
    
    -- Allow public read access
    policy_name := v_bucket_name || '_read';
    EXECUTE format('
      DROP POLICY IF EXISTS %I ON storage.objects;
      CREATE POLICY %I ON storage.objects
      FOR SELECT TO public
      USING (bucket_id = %L);
    ', policy_name, policy_name, v_bucket_name);
    
    -- Allow users to delete their own files
    policy_name := v_bucket_name || '_delete';
    EXECUTE format('
      DROP POLICY IF EXISTS %I ON storage.objects;
      CREATE POLICY %I ON storage.objects
      FOR DELETE TO authenticated
      USING (bucket_id = %L AND auth.uid()::text = (storage.foldername(name))[1]);
    ', policy_name, policy_name, v_bucket_name);
    
    RAISE NOTICE 'Created policies for bucket: %', v_bucket_name;
  END LOOP;
END $$;

-- 8. CREATE FUNCTION TO GET BUCKET STATISTICS
-- ============================================================================

CREATE OR REPLACE FUNCTION get_bucket_statistics()
RETURNS TABLE (
  bucket_name TEXT,
  file_count INTEGER,
  total_size_gb NUMERIC,
  is_full BOOLEAN,
  usage_percentage NUMERIC,
  last_used_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    u.bucket_name,
    u.file_count,
    ROUND((u.total_size_bytes::NUMERIC / 1073741824), 2) as total_size_gb,
    u.is_full,
    ROUND((u.total_size_bytes::NUMERIC / 107374182400 * 100), 2) as usage_percentage,
    u.last_used_at
  FROM ad_video_bucket_usage u
  ORDER BY u.file_count DESC, u.total_size_bytes DESC;
END;
$$ LANGUAGE plpgsql;

-- 9. CREATE CLEANUP FUNCTION FOR OLD VIDEOS
-- ============================================================================

CREATE OR REPLACE FUNCTION cleanup_old_ad_videos(days_old INTEGER DEFAULT 90)
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER := 0;
BEGIN
  -- Mark videos as deleted (soft delete)
  UPDATE ad_video_metadata
  SET status = 'deleted', updated_at = NOW()
  WHERE created_at < NOW() - (days_old || ' days')::INTERVAL
    AND status = 'active';
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- 10. VERIFICATION QUERIES
-- ============================================================================

-- Check created buckets
SELECT 
  id,
  name,
  public,
  file_size_limit / 1048576 as max_size_mb,
  allowed_mime_types
FROM storage.buckets
WHERE name LIKE 'ad-videos-%'
ORDER BY name
LIMIT 10;

-- Check bucket usage tracking
SELECT * FROM ad_video_bucket_usage ORDER BY bucket_name LIMIT 10;

-- Test getting next available bucket
SELECT get_next_available_video_bucket();

-- View bucket statistics
SELECT * FROM get_bucket_statistics() LIMIT 10;

-- ============================================================================
-- DONE! 100 video buckets created with automatic load balancing
-- ============================================================================

-- USAGE NOTES:
-- 1. Videos are automatically distributed across 100 buckets
-- 2. Each bucket can hold up to 10,000 files or 100GB
-- 3. System automatically selects least-used bucket
-- 4. If a bucket fills up, next available bucket is used
-- 5. Videos support up to 7 minutes (500MB max file size)
-- 6. Automatic cleanup function for videos older than 90 days

-- EXAMPLE USAGE IN APPLICATION:
-- 1. Call get_next_available_video_bucket() to get bucket name
-- 2. Upload video to that bucket
-- 3. Call update_bucket_usage(bucket_name, file_size) after upload
-- 4. Store metadata in ad_video_metadata table
