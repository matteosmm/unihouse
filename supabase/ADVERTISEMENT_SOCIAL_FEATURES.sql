-- ============================================================================
-- ADVERTISEMENT SOCIAL FEATURES - Like, Comment, Share
-- ============================================================================
-- This migration adds social features to advertisements
-- ============================================================================

-- ============================================================================
-- STEP 1: DROP EXISTING FUNCTIONS (Clean slate)
-- ============================================================================

DROP FUNCTION IF EXISTS get_advertisement_stats(UUID);
DROP FUNCTION IF EXISTS get_advertisement_comments(UUID);
DROP FUNCTION IF EXISTS like_advertisement(UUID, UUID);
DROP FUNCTION IF EXISTS unlike_advertisement(UUID, UUID);
DROP FUNCTION IF EXISTS add_advertisement_comment(UUID, UUID, TEXT);
DROP FUNCTION IF EXISTS delete_advertisement_comment(UUID, UUID);
DROP FUNCTION IF EXISTS increment_advertisement_views(UUID);
DROP FUNCTION IF EXISTS increment_advertisement_shares(UUID);

-- ============================================================================
-- STEP 2: CREATE TABLES FOR SOCIAL FEATURES
-- ============================================================================

-- Advertisement likes table
CREATE TABLE IF NOT EXISTS advertisement_likes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  advertisement_id UUID REFERENCES home_ads(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(advertisement_id, user_id)
);

-- Advertisement comments table
CREATE TABLE IF NOT EXISTS advertisement_comments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  advertisement_id UUID REFERENCES home_ads(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  comment TEXT NOT NULL,
  parent_comment_id UUID REFERENCES advertisement_comments(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_ad_likes_ad_id ON advertisement_likes(advertisement_id);
CREATE INDEX IF NOT EXISTS idx_ad_likes_user_id ON advertisement_likes(user_id);
CREATE INDEX IF NOT EXISTS idx_ad_comments_ad_id ON advertisement_comments(advertisement_id);
CREATE INDEX IF NOT EXISTS idx_ad_comments_user_id ON advertisement_comments(user_id);
CREATE INDEX IF NOT EXISTS idx_ad_comments_parent ON advertisement_comments(parent_comment_id);

-- ============================================================================
-- STEP 3: ENABLE RLS
-- ============================================================================

ALTER TABLE advertisement_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE advertisement_comments ENABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view all likes" ON advertisement_likes;
DROP POLICY IF EXISTS "Users can like advertisements" ON advertisement_likes;
DROP POLICY IF EXISTS "Users can unlike their own likes" ON advertisement_likes;
DROP POLICY IF EXISTS "Users can view all comments" ON advertisement_comments;
DROP POLICY IF EXISTS "Users can add comments" ON advertisement_comments;
DROP POLICY IF EXISTS "Users can update their own comments" ON advertisement_comments;
DROP POLICY IF EXISTS "Users can delete their own comments" ON advertisement_comments;

-- RLS Policies for likes
CREATE POLICY "Users can view all likes"
  ON advertisement_likes FOR SELECT
  USING (true);

CREATE POLICY "Users can like advertisements"
  ON advertisement_likes FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can unlike their own likes"
  ON advertisement_likes FOR DELETE
  USING (auth.uid() = user_id);

-- RLS Policies for comments
CREATE POLICY "Users can view all comments"
  ON advertisement_comments FOR SELECT
  USING (true);

CREATE POLICY "Users can add comments"
  ON advertisement_comments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own comments"
  ON advertisement_comments FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own comments"
  ON advertisement_comments FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================================
-- STEP 4: CREATE SOCIAL FUNCTIONS
-- ============================================================================

-- Get advertisement stats (likes, comments, shares, user's like status)
CREATE FUNCTION get_advertisement_stats(ad_id UUID)
RETURNS TABLE (
  likes_count BIGINT,
  comments_count BIGINT,
  shares_count INTEGER,
  is_liked BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    (SELECT COUNT(*) FROM advertisement_likes WHERE advertisement_id = ad_id) as likes_count,
    (SELECT COUNT(*) FROM advertisement_comments WHERE advertisement_id = ad_id AND parent_comment_id IS NULL) as comments_count,
    (SELECT shares FROM home_ads WHERE id = ad_id) as shares_count,
    EXISTS(SELECT 1 FROM advertisement_likes WHERE advertisement_id = ad_id AND user_id = auth.uid()) as is_liked;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Get advertisement comments with user info
CREATE FUNCTION get_advertisement_comments(ad_id UUID)
RETURNS TABLE (
  id UUID,
  user_id UUID,
  user_name TEXT,
  user_avatar TEXT,
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE,
  replies_count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    c.id,
    c.user_id,
    u.full_name as user_name,
    u.avatar_url as user_avatar,
    c.comment,
    c.created_at,
    (SELECT COUNT(*) FROM advertisement_comments WHERE parent_comment_id = c.id) as replies_count
  FROM advertisement_comments c
  JOIN users u ON c.user_id = u.id
  WHERE c.advertisement_id = ad_id
    AND c.parent_comment_id IS NULL
  ORDER BY c.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Like an advertisement
CREATE FUNCTION like_advertisement(ad_id UUID, user_uuid UUID)
RETURNS VOID AS $$
BEGIN
  INSERT INTO advertisement_likes (advertisement_id, user_id)
  VALUES (ad_id, user_uuid)
  ON CONFLICT (advertisement_id, user_id) DO NOTHING;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Unlike an advertisement
CREATE FUNCTION unlike_advertisement(ad_id UUID, user_uuid UUID)
RETURNS VOID AS $$
BEGIN
  DELETE FROM advertisement_likes
  WHERE advertisement_id = ad_id AND user_id = user_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Add a comment to an advertisement
CREATE FUNCTION add_advertisement_comment(
  ad_id UUID,
  user_uuid UUID,
  comment_text TEXT
) RETURNS UUID AS $$
DECLARE
  new_comment_id UUID;
BEGIN
  INSERT INTO advertisement_comments (advertisement_id, user_id, comment)
  VALUES (ad_id, user_uuid, comment_text)
  RETURNING id INTO new_comment_id;
  
  RETURN new_comment_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Delete a comment
CREATE FUNCTION delete_advertisement_comment(
  comment_id UUID,
  user_uuid UUID
) RETURNS VOID AS $$
BEGIN
  DELETE FROM advertisement_comments
  WHERE id = comment_id AND user_id = user_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Increment advertisement views
CREATE FUNCTION increment_advertisement_views(ad_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE home_ads
  SET views = views + 1,
      updated_at = NOW()
  WHERE id = ad_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Increment advertisement shares
CREATE FUNCTION increment_advertisement_shares(ad_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE home_ads
  SET shares = COALESCE(shares, 0) + 1,
      updated_at = NOW()
  WHERE id = ad_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- STEP 5: ADD SHARES COLUMN TO home_ads IF NOT EXISTS
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'home_ads' AND column_name = 'shares'
  ) THEN
    ALTER TABLE home_ads ADD COLUMN shares INTEGER DEFAULT 0;
    RAISE NOTICE '✓ Added shares column to home_ads table';
  ELSE
    RAISE NOTICE '✓ shares column already exists';
  END IF;
END $$;

-- ============================================================================
-- STEP 6: VERIFICATION
-- ============================================================================

DO $$
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE '✓ ADVERTISEMENT SOCIAL FEATURES SETUP COMPLETE!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '';
  RAISE NOTICE 'Tables Created:';
  RAISE NOTICE '  ✓ advertisement_likes';
  RAISE NOTICE '  ✓ advertisement_comments';
  RAISE NOTICE '';
  RAISE NOTICE 'Functions Created:';
  RAISE NOTICE '  ✓ get_advertisement_stats()';
  RAISE NOTICE '  ✓ get_advertisement_comments()';
  RAISE NOTICE '  ✓ like_advertisement()';
  RAISE NOTICE '  ✓ unlike_advertisement()';
  RAISE NOTICE '  ✓ add_advertisement_comment()';
  RAISE NOTICE '  ✓ delete_advertisement_comment()';
  RAISE NOTICE '  ✓ increment_advertisement_views()';
  RAISE NOTICE '  ✓ increment_advertisement_shares()';
  RAISE NOTICE '';
  RAISE NOTICE 'RLS Policies:';
  RAISE NOTICE '  ✓ Enabled on all tables';
  RAISE NOTICE '  ✓ Users can like/unlike';
  RAISE NOTICE '  ✓ Users can comment';
  RAISE NOTICE '  ✓ Users can delete own comments';
  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'Users can now like, comment, and share ads!';
  RAISE NOTICE '========================================';
END $$;

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Check tables exist
SELECT 
  CASE 
    WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'advertisement_likes')
    THEN '✓ advertisement_likes table exists'
    ELSE '✗ advertisement_likes table missing'
  END as status;

SELECT 
  CASE 
    WHEN EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'advertisement_comments')
    THEN '✓ advertisement_comments table exists'
    ELSE '✗ advertisement_comments table missing'
  END as status;

-- Check shares column exists
SELECT 
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'home_ads' AND column_name = 'shares'
    ) THEN '✓ shares column exists in home_ads'
    ELSE '✗ shares column missing from home_ads'
  END as status;
