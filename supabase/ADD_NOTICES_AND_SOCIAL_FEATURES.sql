-- ============================================================================
-- ADD ADMIN NOTICES AND ADVERTISEMENT SOCIAL FEATURES
-- ============================================================================
-- This migration adds:
-- 1. Admin notices table for posting announcements on home screen (3-day expiry)
-- 2. Advertisement likes, comments, and shares functionality
-- ============================================================================

-- ============================================================================
-- 1. ADMIN NOTICES TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.admin_notices (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  admin_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  priority TEXT DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  image_url TEXT,
  link_url TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  views_count INTEGER DEFAULT 0,
  expires_at TIMESTAMP WITH TIME ZONE DEFAULT (NOW() + INTERVAL '3 days'),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for admin_notices
CREATE INDEX IF NOT EXISTS idx_admin_notices_admin ON public.admin_notices(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_notices_active ON public.admin_notices(is_active, expires_at);
CREATE INDEX IF NOT EXISTS idx_admin_notices_created ON public.admin_notices(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_notices_priority ON public.admin_notices(priority);

-- ============================================================================
-- 2. ADVERTISEMENT LIKES TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.advertisement_likes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  advertisement_id UUID REFERENCES public.advertisements(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(advertisement_id, user_id)
);

-- Indexes for advertisement_likes
CREATE INDEX IF NOT EXISTS idx_advertisement_likes_ad ON public.advertisement_likes(advertisement_id);
CREATE INDEX IF NOT EXISTS idx_advertisement_likes_user ON public.advertisement_likes(user_id);
CREATE INDEX IF NOT EXISTS idx_advertisement_likes_created ON public.advertisement_likes(created_at DESC);

-- ============================================================================
-- 3. ADVERTISEMENT COMMENTS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.advertisement_comments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  advertisement_id UUID REFERENCES public.advertisements(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  comment TEXT NOT NULL,
  parent_comment_id UUID REFERENCES public.advertisement_comments(id) ON DELETE CASCADE,
  likes_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for advertisement_comments
CREATE INDEX IF NOT EXISTS idx_advertisement_comments_ad ON public.advertisement_comments(advertisement_id);
CREATE INDEX IF NOT EXISTS idx_advertisement_comments_user ON public.advertisement_comments(user_id);
CREATE INDEX IF NOT EXISTS idx_advertisement_comments_parent ON public.advertisement_comments(parent_comment_id);
CREATE INDEX IF NOT EXISTS idx_advertisement_comments_created ON public.advertisement_comments(created_at DESC);

-- ============================================================================
-- 4. ADVERTISEMENT SHARES TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.advertisement_shares (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  advertisement_id UUID REFERENCES public.advertisements(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  share_method TEXT CHECK (share_method IN ('whatsapp', 'facebook', 'twitter', 'email', 'copy_link', 'other')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for advertisement_shares
CREATE INDEX IF NOT EXISTS idx_advertisement_shares_ad ON public.advertisement_shares(advertisement_id);
CREATE INDEX IF NOT EXISTS idx_advertisement_shares_user ON public.advertisement_shares(user_id);
CREATE INDEX IF NOT EXISTS idx_advertisement_shares_created ON public.advertisement_shares(created_at DESC);

-- ============================================================================
-- 5. ADD SOCIAL STATS COLUMNS TO ADVERTISEMENTS TABLE
-- ============================================================================

-- Add columns if they don't exist
ALTER TABLE public.advertisements 
ADD COLUMN IF NOT EXISTS likes_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS comments_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS shares_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS views_count INTEGER DEFAULT 0;

-- ============================================================================
-- 6. ROW LEVEL SECURITY POLICIES
-- ============================================================================

-- Enable RLS
ALTER TABLE public.admin_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertisement_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertisement_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertisement_shares ENABLE ROW LEVEL SECURITY;

-- Admin Notices Policies
DROP POLICY IF EXISTS "Anyone can view active notices" ON public.admin_notices;
CREATE POLICY "Anyone can view active notices"
  ON public.admin_notices FOR SELECT
  USING (is_active = TRUE AND expires_at > NOW());

DROP POLICY IF EXISTS "Admins can create notices" ON public.admin_notices;
CREATE POLICY "Admins can create notices"
  ON public.admin_notices FOR INSERT
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin')
  );

DROP POLICY IF EXISTS "Admins can update their notices" ON public.admin_notices;
CREATE POLICY "Admins can update their notices"
  ON public.admin_notices FOR UPDATE
  USING (
    admin_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin')
  );

DROP POLICY IF EXISTS "Admins can delete their notices" ON public.admin_notices;
CREATE POLICY "Admins can delete their notices"
  ON public.admin_notices FOR DELETE
  USING (
    admin_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin')
  );

-- Advertisement Likes Policies
DROP POLICY IF EXISTS "Anyone can view likes" ON public.advertisement_likes;
CREATE POLICY "Anyone can view likes"
  ON public.advertisement_likes FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Authenticated users can like" ON public.advertisement_likes;
CREATE POLICY "Authenticated users can like"
  ON public.advertisement_likes FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can unlike" ON public.advertisement_likes;
CREATE POLICY "Users can unlike"
  ON public.advertisement_likes FOR DELETE
  USING (auth.uid() = user_id);

-- Advertisement Comments Policies
DROP POLICY IF EXISTS "Anyone can view comments" ON public.advertisement_comments;
CREATE POLICY "Anyone can view comments"
  ON public.advertisement_comments FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Authenticated users can comment" ON public.advertisement_comments;
CREATE POLICY "Authenticated users can comment"
  ON public.advertisement_comments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their comments" ON public.advertisement_comments;
CREATE POLICY "Users can update their comments"
  ON public.advertisement_comments FOR UPDATE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete their comments" ON public.advertisement_comments;
CREATE POLICY "Users can delete their comments"
  ON public.advertisement_comments FOR DELETE
  USING (auth.uid() = user_id);

-- Advertisement Shares Policies
DROP POLICY IF EXISTS "Anyone can view shares" ON public.advertisement_shares;
CREATE POLICY "Anyone can view shares"
  ON public.advertisement_shares FOR SELECT
  USING (TRUE);

DROP POLICY IF EXISTS "Authenticated users can share" ON public.advertisement_shares;
CREATE POLICY "Authenticated users can share"
  ON public.advertisement_shares FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- 7. FUNCTIONS AND TRIGGERS
-- ============================================================================

-- Function to update advertisement like count
CREATE OR REPLACE FUNCTION update_advertisement_likes_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.advertisements
    SET likes_count = likes_count + 1
    WHERE id = NEW.advertisement_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.advertisements
    SET likes_count = GREATEST(0, likes_count - 1)
    WHERE id = OLD.advertisement_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_advertisement_likes_count ON public.advertisement_likes;
CREATE TRIGGER trigger_update_advertisement_likes_count
AFTER INSERT OR DELETE ON public.advertisement_likes
FOR EACH ROW EXECUTE FUNCTION update_advertisement_likes_count();

-- Function to update advertisement comment count
CREATE OR REPLACE FUNCTION update_advertisement_comments_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.advertisements
    SET comments_count = comments_count + 1
    WHERE id = NEW.advertisement_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.advertisements
    SET comments_count = GREATEST(0, comments_count - 1)
    WHERE id = OLD.advertisement_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_advertisement_comments_count ON public.advertisement_comments;
CREATE TRIGGER trigger_update_advertisement_comments_count
AFTER INSERT OR DELETE ON public.advertisement_comments
FOR EACH ROW EXECUTE FUNCTION update_advertisement_comments_count();

-- Function to update advertisement share count
CREATE OR REPLACE FUNCTION update_advertisement_shares_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.advertisements
    SET shares_count = shares_count + 1
    WHERE id = NEW.advertisement_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_advertisement_shares_count ON public.advertisement_shares;
CREATE TRIGGER trigger_update_advertisement_shares_count
AFTER INSERT ON public.advertisement_shares
FOR EACH ROW EXECUTE FUNCTION update_advertisement_shares_count();

-- ============================================================================
-- 9. HOME AD (ADMIN) SOCIAL FEATURES
-- ============================================================================

-- Ensure home_ads has social metrics columns
ALTER TABLE public.home_ads
  ADD COLUMN IF NOT EXISTS likes_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS comments_count INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shares INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS views INTEGER DEFAULT 0;

-- --------------------------------------------------------------------------
-- Home ad likes table (admin ads)
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.home_ad_likes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  home_ad_id UUID REFERENCES public.home_ads(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(home_ad_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_home_ad_likes_ad ON public.home_ad_likes(home_ad_id);
CREATE INDEX IF NOT EXISTS idx_home_ad_likes_user ON public.home_ad_likes(user_id);

-- --------------------------------------------------------------------------
-- Home ad comments table (admin ads)
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.home_ad_comments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  home_ad_id UUID REFERENCES public.home_ads(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  comment TEXT NOT NULL,
  parent_comment_id UUID REFERENCES public.home_ad_comments(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_home_ad_comments_ad ON public.home_ad_comments(home_ad_id);
CREATE INDEX IF NOT EXISTS idx_home_ad_comments_user ON public.home_ad_comments(user_id);
CREATE INDEX IF NOT EXISTS idx_home_ad_comments_parent ON public.home_ad_comments(parent_comment_id);

-- --------------------------------------------------------------------------
-- Home ad shares table (admin ads)
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.home_ad_shares (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  home_ad_id UUID REFERENCES public.home_ads(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  share_method TEXT CHECK (share_method IN ('whatsapp', 'facebook', 'twitter', 'email', 'copy_link', 'other')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_home_ad_shares_ad ON public.home_ad_shares(home_ad_id);
CREATE INDEX IF NOT EXISTS idx_home_ad_shares_user ON public.home_ad_shares(user_id);

-- --------------------------------------------------------------------------
-- Enable RLS on new tables
-- --------------------------------------------------------------------------

ALTER TABLE public.home_ad_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.home_ad_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.home_ad_shares ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view home ad likes" ON public.home_ad_likes;
DROP POLICY IF EXISTS "Users can like home ads" ON public.home_ad_likes;
DROP POLICY IF EXISTS "Users can unlike home ads" ON public.home_ad_likes;

CREATE POLICY "Users can view home ad likes"
  ON public.home_ad_likes FOR SELECT
  USING (TRUE);

CREATE POLICY "Users can like home ads"
  ON public.home_ad_likes FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can unlike home ads"
  ON public.home_ad_likes FOR DELETE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view home ad comments" ON public.home_ad_comments;
DROP POLICY IF EXISTS "Users can comment on home ads" ON public.home_ad_comments;
DROP POLICY IF EXISTS "Users can manage their home ad comments" ON public.home_ad_comments;
DROP POLICY IF EXISTS "Users can delete their home ad comments" ON public.home_ad_comments;

CREATE POLICY "Users can view home ad comments"
  ON public.home_ad_comments FOR SELECT
  USING (TRUE);

CREATE POLICY "Users can comment on home ads"
  ON public.home_ad_comments FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can manage their home ad comments"
  ON public.home_ad_comments FOR UPDATE USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their home ad comments"
  ON public.home_ad_comments FOR DELETE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view home ad shares" ON public.home_ad_shares;
DROP POLICY IF EXISTS "Users can share home ads" ON public.home_ad_shares;

CREATE POLICY "Users can view home ad shares"
  ON public.home_ad_shares FOR SELECT
  USING (TRUE);

CREATE POLICY "Users can share home ads"
  ON public.home_ad_shares FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- --------------------------------------------------------------------------
-- Home ad social helper functions
-- --------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.get_home_ad_stats(UUID);
CREATE FUNCTION public.get_home_ad_stats(home_ad UUID)
RETURNS TABLE (
  likes_count BIGINT,
  comments_count BIGINT,
  shares_count BIGINT,
  views_count BIGINT,
  is_liked BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    (SELECT COUNT(*)::BIGINT FROM public.home_ad_likes WHERE home_ad_id = home_ad) AS likes_count,
    (SELECT COUNT(*)::BIGINT FROM public.home_ad_comments WHERE home_ad_id = home_ad AND parent_comment_id IS NULL) AS comments_count,
    (SELECT COALESCE(SUM(1), 0)::BIGINT FROM public.home_ad_shares WHERE home_ad_id = home_ad) AS shares_count,
    (SELECT COALESCE(MAX(views), 0)::BIGINT FROM public.home_ads WHERE id = home_ad) AS views_count,
    EXISTS(SELECT 1 FROM public.home_ad_likes WHERE home_ad_id = home_ad AND user_id = auth.uid()) AS is_liked;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP FUNCTION IF EXISTS public.get_home_ad_comments(UUID);
CREATE FUNCTION public.get_home_ad_comments(home_ad UUID)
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
    u.full_name AS user_name,
    u.avatar_url AS user_avatar,
    c.comment,
    c.created_at,
    (SELECT COUNT(*) FROM public.home_ad_comments WHERE parent_comment_id = c.id) AS replies_count
  FROM public.home_ad_comments c
  JOIN public.users u ON u.id = c.user_id
  WHERE c.home_ad_id = home_ad
    AND c.parent_comment_id IS NULL
  ORDER BY c.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP FUNCTION IF EXISTS public.add_home_ad_comment(UUID, UUID, TEXT, UUID);
CREATE FUNCTION public.add_home_ad_comment(
  home_ad UUID,
  user_uuid UUID,
  comment_text TEXT,
  parent_comment UUID DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
  new_comment_id UUID;
BEGIN
  INSERT INTO public.home_ad_comments (home_ad_id, user_id, comment, parent_comment_id)
  VALUES (home_ad, user_uuid, comment_text, parent_comment)
  RETURNING id INTO new_comment_id;

  RETURN new_comment_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP FUNCTION IF EXISTS public.delete_home_ad_comment(UUID, UUID);
CREATE FUNCTION public.delete_home_ad_comment(comment_id UUID, user_uuid UUID)
RETURNS VOID AS $$
BEGIN
  DELETE FROM public.home_ad_comments
  WHERE id = comment_id AND user_id = user_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP FUNCTION IF EXISTS public.like_home_ad(UUID, UUID);
CREATE FUNCTION public.like_home_ad(home_ad UUID, user_uuid UUID)
RETURNS VOID AS $$
BEGIN
  INSERT INTO public.home_ad_likes (home_ad_id, user_id)
  VALUES (home_ad, user_uuid)
  ON CONFLICT (home_ad_id, user_id) DO NOTHING;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP FUNCTION IF EXISTS public.unlike_home_ad(UUID, UUID);
CREATE FUNCTION public.unlike_home_ad(home_ad UUID, user_uuid UUID)
RETURNS VOID AS $$
BEGIN
  DELETE FROM public.home_ad_likes
  WHERE home_ad_id = home_ad AND user_id = user_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP FUNCTION IF EXISTS public.increment_home_ad_views(UUID);
CREATE FUNCTION public.increment_home_ad_views(home_ad UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE public.home_ads
  SET views = COALESCE(views, 0) + 1,
      updated_at = NOW()
  WHERE id = home_ad;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP FUNCTION IF EXISTS public.increment_home_ad_shares(UUID, TEXT, UUID);
CREATE FUNCTION public.increment_home_ad_shares(
  home_ad UUID,
  share_method TEXT DEFAULT 'other',
  user_uuid UUID DEFAULT NULL
) RETURNS VOID AS $$
BEGIN
  INSERT INTO public.home_ad_shares (home_ad_id, user_id, share_method)
  VALUES (home_ad, user_uuid, share_method)
  ON CONFLICT DO NOTHING;

  UPDATE public.home_ads
  SET shares = COALESCE(shares, 0) + 1,
      updated_at = NOW()
  WHERE id = home_ad;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- --------------------------------------------------------------------------
-- Triggers to keep aggregated counts in sync
-- --------------------------------------------------------------------------

DROP TRIGGER IF EXISTS trigger_update_home_ad_likes_count ON public.home_ad_likes;
DROP FUNCTION IF EXISTS public.refresh_home_ad_like_counts();
CREATE FUNCTION public.refresh_home_ad_like_counts()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.home_ads
  SET likes_count = (
      SELECT COUNT(*) FROM public.home_ad_likes WHERE home_ad_id = COALESCE(NEW.home_ad_id, OLD.home_ad_id)
    )
  WHERE id = COALESCE(NEW.home_ad_id, OLD.home_ad_id);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_home_ad_likes_count
AFTER INSERT OR DELETE ON public.home_ad_likes
FOR EACH ROW EXECUTE FUNCTION public.refresh_home_ad_like_counts();

DROP TRIGGER IF EXISTS trigger_update_home_ad_comments_count ON public.home_ad_comments;
DROP FUNCTION IF EXISTS public.refresh_home_ad_comment_counts();
CREATE FUNCTION public.refresh_home_ad_comment_counts()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.home_ads
  SET comments_count = (
      SELECT COUNT(*) FROM public.home_ad_comments
      WHERE home_ad_id = COALESCE(NEW.home_ad_id, OLD.home_ad_id)
        AND parent_comment_id IS NULL
    )
  WHERE id = COALESCE(NEW.home_ad_id, OLD.home_ad_id);
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_home_ad_comments_count
AFTER INSERT OR DELETE ON public.home_ad_comments
FOR EACH ROW EXECUTE FUNCTION public.refresh_home_ad_comment_counts();

-- Shares trigger is covered in increment function; ensure views are updated via RPC


-- Function to update admin notice views
CREATE OR REPLACE FUNCTION increment_notice_views(notice_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE public.admin_notices
  SET views_count = views_count + 1
  WHERE id = notice_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update advertisement views
CREATE OR REPLACE FUNCTION increment_advertisement_views(ad_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE public.advertisements
  SET views_count = views_count + 1
  WHERE id = ad_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP FUNCTION IF EXISTS public.deactivate_expired_notices();
CREATE OR REPLACE FUNCTION deactivate_expired_notices()
RETURNS void AS $$
BEGIN
  UPDATE public.admin_notices
  SET is_active = FALSE
  WHERE is_active = TRUE AND expires_at <= NOW();
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 8. HELPER FUNCTIONS
-- ============================================================================

-- Get active notices for home screen
CREATE OR REPLACE FUNCTION get_active_notices()
RETURNS TABLE (
  id UUID,
  admin_id UUID,
  admin_name TEXT,
  title TEXT,
  content TEXT,
  priority TEXT,
  image_url TEXT,
  link_url TEXT,
  views_count INTEGER,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    n.id,
    n.admin_id,
    u.full_name as admin_name,
    n.title,
    n.content,
    n.priority,
    n.image_url,
    n.link_url,
    n.views_count,
    n.expires_at,
    n.created_at
  FROM public.admin_notices n
  JOIN public.users u ON n.admin_id = u.id
  WHERE n.is_active = TRUE 
    AND n.expires_at > NOW()
  ORDER BY 
    CASE n.priority
      WHEN 'urgent' THEN 1
      WHEN 'high' THEN 2
      WHEN 'normal' THEN 3
      WHEN 'low' THEN 4
    END,
    n.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- VERIFICATION
-- ============================================================================

-- Verify tables exist
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN ('admin_notices', 'advertisement_likes', 'advertisement_comments', 'advertisement_shares')
ORDER BY table_name;

-- Verify columns added to advertisements
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_schema = 'public' 
  AND table_name = 'advertisements'
  AND column_name IN ('likes_count', 'comments_count', 'shares_count', 'views_count');

-- ============================================================================
-- SUCCESS MESSAGE
-- ============================================================================
DO $$
BEGIN
  RAISE NOTICE '✓ Admin notices table created with 3-day auto-expiry';
  RAISE NOTICE '✓ Advertisement likes, comments, and shares tables created';
  RAISE NOTICE '✓ Social stats columns added to advertisements table';
  RAISE NOTICE '✓ RLS policies configured for all new tables';
  RAISE NOTICE '✓ Triggers created to auto-update counts';
  RAISE NOTICE '✓ Helper functions created for views and active notices';
  RAISE NOTICE '';
  RAISE NOTICE 'All social features added successfully!';
END $$;
