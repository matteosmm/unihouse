-- ============================================================================
-- ENHANCED NOTIFICATION SYSTEM WITH SOCIAL FEATURES
-- Real-time notifications for messages, approvals, listings, comments, likes, shares
-- ============================================================================

-- ============================================================================
-- 1. COMMENTS TABLE (for marketplace items and listings)
-- ============================================================================

CREATE TABLE IF NOT EXISTS comments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type VARCHAR(20) NOT NULL CHECK (target_type IN ('marketplace_item', 'listing')),
  target_id UUID NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- 2. LIKES TABLE (for marketplace items and listings)
-- ============================================================================

CREATE TABLE IF NOT EXISTS likes (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type VARCHAR(20) NOT NULL CHECK (target_type IN ('marketplace_item', 'listing')),
  target_id UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, target_type, target_id) -- Prevent duplicate likes
);

-- ============================================================================
-- 3. SHARES TABLE (for marketplace items and listings)
-- ============================================================================

CREATE TABLE IF NOT EXISTS shares (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_type VARCHAR(20) NOT NULL CHECK (target_type IN ('marketplace_item', 'listing')),
  target_id UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- 4. INDEXES FOR PERFORMANCE
-- ============================================================================

-- Comments indexes
CREATE INDEX IF NOT EXISTS idx_comments_target ON comments(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_comments_user ON comments(user_id);
CREATE INDEX IF NOT EXISTS idx_comments_created ON comments(created_at DESC);

-- Likes indexes
CREATE INDEX IF NOT EXISTS idx_likes_target ON likes(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_likes_user ON likes(user_id);

-- Shares indexes
CREATE INDEX IF NOT EXISTS idx_shares_target ON shares(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_shares_user ON shares(user_id);

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE shares ENABLE ROW LEVEL SECURITY;

-- Comments policies (public read, authenticated create, owner update/delete)
DROP POLICY IF EXISTS "Anyone can view comments" ON comments;
DROP POLICY IF EXISTS "Authenticated users can create comments" ON comments;
DROP POLICY IF EXISTS "Users can update their own comments" ON comments;
DROP POLICY IF EXISTS "Users can delete their own comments" ON comments;
DROP POLICY IF EXISTS "Users can view home ad comments" ON public.home_ad_comments;
DROP POLICY IF EXISTS "Users can comment on home ads" ON public.home_ad_comments;
DROP POLICY IF EXISTS "Users can manage their home ad comments" ON public.home_ad_comments;
DROP POLICY IF EXISTS "Users can delete their home ad comments" ON public.home_ad_comments;

CREATE POLICY "Anyone can view comments"
ON comments FOR SELECT
USING (true);

CREATE POLICY "Authenticated users can create comments"
ON comments FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own comments"
ON comments FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own comments"
ON comments FOR DELETE
USING (auth.uid() = user_id);

-- Likes policies (public read, authenticated create/delete)
DROP POLICY IF EXISTS "Anyone can view likes" ON likes;
DROP POLICY IF EXISTS "Authenticated users can manage likes" ON likes;

CREATE POLICY "Anyone can view likes"
ON likes FOR SELECT
USING (true);

CREATE POLICY "Authenticated users can manage likes"
ON likes FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Shares policies (public read, authenticated create)
DROP POLICY IF EXISTS "Anyone can view shares" ON shares;
DROP POLICY IF EXISTS "Authenticated users can create shares" ON shares;

CREATE POLICY "Anyone can view shares"
ON shares FOR SELECT
USING (true);

CREATE POLICY "Authenticated users can create shares"
ON shares FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- REAL-TIME COUNT FUNCTIONS AND TRIGGERS
-- ============================================================================

-- Function to update item stats when comments/likes/shares change
CREATE OR REPLACE FUNCTION update_item_stats(target_type TEXT, target_id UUID)
RETURNS void AS $$
DECLARE
  comment_count INTEGER := 0;
  like_count INTEGER := 0;
  share_count INTEGER := 0;
BEGIN
  -- Get current counts
  SELECT COUNT(*) INTO comment_count FROM comments WHERE comments.target_type = update_item_stats.target_type AND comments.target_id = update_item_stats.target_id;
  SELECT COUNT(*) INTO like_count FROM likes WHERE likes.target_type = update_item_stats.target_type AND likes.target_id = update_item_stats.target_id;
  SELECT COUNT(*) INTO share_count FROM shares WHERE shares.target_type = update_item_stats.target_type AND shares.target_id = update_item_stats.target_id;

  -- Update marketplace_items table if it's a marketplace item
  IF target_type = 'marketplace_item' THEN
    UPDATE marketplace_items
    SET
      comment_count = update_item_stats.comment_count,
      like_count = update_item_stats.like_count,
      share_count = update_item_stats.share_count,
      updated_at = NOW()
    WHERE id = update_item_stats.target_id;
  END IF;

  -- Update listings table if it's a listing
  IF target_type = 'listing' THEN
    UPDATE listings
    SET
      comment_count = update_item_stats.comment_count,
      like_count = update_item_stats.like_count,
      share_count = update_item_stats.share_count,
      updated_at = NOW()
    WHERE id = update_item_stats.target_id;
  END IF;

END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- UPDATE MARKETPLACE_ITEMS AND LISTINGS TABLES TO INCLUDE COUNTS
-- ============================================================================

-- Add count columns to marketplace_items if they don't exist
ALTER TABLE marketplace_items
ADD COLUMN IF NOT EXISTS comment_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS like_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS share_count INTEGER DEFAULT 0;

-- Add count columns to listings if they don't exist
ALTER TABLE listings
ADD COLUMN IF NOT EXISTS comment_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS like_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS share_count INTEGER DEFAULT 0;

-- ============================================================================
-- UPDATE TRIGGERS TO MAINTAIN REAL-TIME COUNTS
-- ============================================================================

-- Function to handle comment changes
CREATE OR REPLACE FUNCTION handle_comment_change()
RETURNS TRIGGER AS $$
BEGIN
  -- Update counts for the affected item
  PERFORM update_item_stats(NEW.target_type, NEW.target_id);

  -- Return appropriate value based on operation
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Function to handle like changes
CREATE OR REPLACE FUNCTION handle_like_change()
RETURNS TRIGGER AS $$
BEGIN
  -- Update counts for the affected item
  PERFORM update_item_stats(NEW.target_type, NEW.target_id);

  -- Return appropriate value based on operation
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Function to handle share changes
CREATE OR REPLACE FUNCTION handle_share_change()
RETURNS TRIGGER AS $$
BEGIN
  -- Update counts for the affected item
  PERFORM update_item_stats(NEW.target_type, NEW.target_id);

  -- Return appropriate value based on operation
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Drop existing triggers if they exist
DROP TRIGGER IF EXISTS trigger_update_comment_counts ON comments;
DROP TRIGGER IF EXISTS trigger_update_like_counts ON likes;
DROP TRIGGER IF EXISTS trigger_update_share_counts ON shares;

-- Create triggers for real-time count updates
CREATE TRIGGER trigger_update_comment_counts
AFTER INSERT OR UPDATE OR DELETE ON comments
FOR EACH ROW
EXECUTE FUNCTION handle_comment_change();

CREATE TRIGGER trigger_update_like_counts
AFTER INSERT OR UPDATE OR DELETE ON likes
FOR EACH ROW
EXECUTE FUNCTION handle_like_change();

CREATE TRIGGER trigger_update_share_counts
AFTER INSERT OR UPDATE OR DELETE ON shares
FOR EACH ROW
EXECUTE FUNCTION handle_share_change();

-- ============================================================================
-- INITIALIZE COUNTS FOR EXISTING ITEMS
-- ============================================================================

-- Update all existing marketplace items with current counts
UPDATE marketplace_items
SET
  comment_count = COALESCE((
    SELECT COUNT(*) FROM comments
    WHERE target_type = 'marketplace_item' AND target_id = marketplace_items.id
  ), 0),
  like_count = COALESCE((
    SELECT COUNT(*) FROM likes
    WHERE target_type = 'marketplace_item' AND target_id = marketplace_items.id
  ), 0),
  share_count = COALESCE((
    SELECT COUNT(*) FROM shares
    WHERE target_type = 'marketplace_item' AND target_id = marketplace_items.id
  ), 0);

-- Update all existing listings with current counts
UPDATE listings
SET
  comment_count = COALESCE((
    SELECT COUNT(*) FROM comments
    WHERE target_type = 'listing' AND target_id = listings.id
  ), 0),
  like_count = COALESCE((
    SELECT COUNT(*) FROM likes
    WHERE target_type = 'listing' AND target_id = listings.id
  ), 0),
  share_count = COALESCE((
    SELECT COUNT(*) FROM shares
    WHERE target_type = 'listing' AND target_id = listings.id
  ), 0);

-- ============================================================================
-- FUNCTIONS FOR GETTING ITEMS WITH REAL-TIME COUNTS
-- ============================================================================

-- Function to get marketplace items with real-time stats
CREATE OR REPLACE FUNCTION get_marketplace_items_with_stats(
  limit_count INTEGER DEFAULT 50,
  offset_count INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  title TEXT,
  description TEXT,
  price DECIMAL,
  category TEXT,
  images TEXT[],
  condition TEXT,
  seller_id UUID,
  sold BOOLEAN,
  comment_count INTEGER,
  like_count INTEGER,
  share_count INTEGER,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    mi.id,
    mi.title,
    mi.description,
    mi.price,
    mi.category,
    mi.images,
    mi.condition,
    mi.seller_id,
    mi.sold,
    mi.comment_count,
    mi.like_count,
    mi.share_count,
    mi.created_at
  FROM marketplace_items mi
  ORDER BY mi.created_at DESC
  LIMIT limit_count
  OFFSET offset_count;
END;
$$ LANGUAGE plpgsql;

-- Function to get listings with real-time stats
CREATE OR REPLACE FUNCTION get_listings_with_stats(
  limit_count INTEGER DEFAULT 50,
  offset_count INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  title TEXT,
  description TEXT,
  price DECIMAL,
  location TEXT,
  type TEXT,
  images TEXT[],
  bedrooms INTEGER,
  bathrooms INTEGER,
  owner_id UUID,
  comment_count INTEGER,
  like_count INTEGER,
  share_count INTEGER,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    l.id,
    l.title,
    l.description,
    l.price,
    l.location,
    l.type,
    l.images,
    l.bedrooms,
    l.bathrooms,
    l.owner_id,
    l.comment_count,
    l.like_count,
    l.share_count,
    l.created_at
  FROM listings l
  WHERE l.available = true
  ORDER BY l.created_at DESC
  LIMIT limit_count
  OFFSET offset_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 6. FUNCTIONS AND TRIGGERS FOR SOCIAL FEATURES
-- ============================================================================

-- Function to get comment count for a target
CREATE OR REPLACE FUNCTION get_comment_count(target_type TEXT, target_id UUID)
RETURNS INTEGER AS $$
DECLARE
  comment_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO comment_count
  FROM comments
  WHERE comments.target_type = get_comment_count.target_type
  AND comments.target_id = get_comment_count.target_id;

  RETURN COALESCE(comment_count, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to get like count for a target
CREATE OR REPLACE FUNCTION get_like_count(target_type TEXT, target_id UUID)
RETURNS INTEGER AS $$
DECLARE
  like_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO like_count
  FROM likes
  WHERE likes.target_type = get_like_count.target_type
  AND likes.target_id = get_like_count.target_id;

  RETURN COALESCE(like_count, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to get share count for a target
CREATE OR REPLACE FUNCTION get_share_count(target_type TEXT, target_id UUID)
RETURNS INTEGER AS $$
DECLARE
  share_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO share_count
  FROM shares
  WHERE shares.target_type = get_share_count.target_type
  AND shares.target_id = get_share_count.target_id;

  RETURN COALESCE(share_count, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to check if user liked a target
CREATE OR REPLACE FUNCTION has_user_liked(user_uuid UUID, target_type TEXT, target_id UUID)
RETURNS BOOLEAN AS $$
DECLARE
  liked BOOLEAN;
BEGIN
  SELECT EXISTS(
    SELECT 1 FROM likes
    WHERE likes.user_id = user_uuid
    AND likes.target_type = has_user_liked.target_type
    AND likes.target_id = has_user_liked.target_id
  ) INTO liked;

  RETURN liked;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 7. NOTIFICATION TRIGGER FUNCTIONS
-- ============================================================================

-- Function to send notification when someone comments on marketplace item/listing
CREATE OR REPLACE FUNCTION notify_on_comment()
RETURNS TRIGGER AS $$
DECLARE
  target_owner_id UUID;
  commenter_name TEXT;
BEGIN
  -- Get the owner of the target
  IF NEW.target_type = 'marketplace_item' THEN
    SELECT user_id INTO target_owner_id
    FROM marketplace_items
    WHERE id = NEW.target_id;
  ELSIF NEW.target_type = 'listing' THEN
    SELECT owner_id INTO target_owner_id
    FROM listings
    WHERE id = NEW.target_id;
  END IF;

  -- Don't notify if user comments on their own post
  IF target_owner_id = NEW.user_id THEN
    RETURN NEW;
  END IF;

  -- Get commenter name
  SELECT COALESCE(full_name, 'Someone') INTO commenter_name
  FROM users
  WHERE id = NEW.user_id;

  -- Send notification
  INSERT INTO notifications (user_id, type, title, message, data)
  VALUES (
    target_owner_id,
    'comment',
    'New Comment',
    commenter_name || ' commented on your ' || REPLACE(NEW.target_type, '_', ' '),
    jsonb_build_object(
      'target_type', NEW.target_type,
      'target_id', NEW.target_id,
      'comment_id', NEW.id,
      'commenter_id', NEW.user_id,
      'commenter_name', commenter_name
    )
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to send notification when someone likes marketplace item/listing
CREATE OR REPLACE FUNCTION notify_on_like()
RETURNS TRIGGER AS $$
DECLARE
  target_owner_id UUID;
  liker_name TEXT;
BEGIN
  -- Get the owner of the target
  IF NEW.target_type = 'marketplace_item' THEN
    SELECT user_id INTO target_owner_id
    FROM marketplace_items
    WHERE id = NEW.target_id;
  ELSIF NEW.target_type = 'listing' THEN
    SELECT user_id INTO target_owner_id
    FROM listings
    WHERE id = NEW.target_id;
  END IF;

  -- Don't notify if user likes their own post
  IF target_owner_id = NEW.user_id THEN
    RETURN NEW;
  END IF;

  -- Get liker name
  SELECT COALESCE(full_name, 'Someone') INTO liker_name
  FROM users
  WHERE id = NEW.user_id;

  -- Send notification
  INSERT INTO notifications (user_id, type, title, message, data)
  VALUES (
    target_owner_id,
    'like',
    'New Like',
    liker_name || ' liked your ' || REPLACE(NEW.target_type, '_', ' '),
    jsonb_build_object(
      'target_type', NEW.target_type,
      'target_id', NEW.target_id,
      'liker_id', NEW.user_id,
      'liker_name', liker_name
    )
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to send notification when someone shares marketplace item/listing
CREATE OR REPLACE FUNCTION notify_on_share()
RETURNS TRIGGER AS $$
DECLARE
  target_owner_id UUID;
  sharer_name TEXT;
BEGIN
  -- Get the owner of the target
  IF NEW.target_type = 'marketplace_item' THEN
    SELECT user_id INTO target_owner_id
    FROM marketplace_items
    WHERE id = NEW.target_id;
  ELSIF NEW.target_type = 'listing' THEN
    SELECT user_id INTO target_owner_id
    FROM listings
    WHERE id = NEW.target_id;
  END IF;

  -- Don't notify if user shares their own post
  IF target_owner_id = NEW.user_id THEN
    RETURN NEW;
  END IF;

  -- Get sharer name
  SELECT COALESCE(full_name, 'Someone') INTO sharer_name
  FROM users
  WHERE id = NEW.user_id;

  -- Send notification
  INSERT INTO notifications (user_id, type, title, message, data)
  VALUES (
    target_owner_id,
    'share',
    'Item Shared',
    liker_name || ' shared your ' || REPLACE(NEW.target_type, '_', ' '),
    jsonb_build_object(
      'target_type', NEW.target_type,
      'target_id', NEW.target_id,
      'sharer_id', NEW.user_id,
      'sharer_name', sharer_name
    )
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to send notification when new listing is posted
CREATE OR REPLACE FUNCTION notify_on_new_listing()
RETURNS TRIGGER AS $$
DECLARE
  listing_user RECORD;
BEGIN
  -- Get listing details
  SELECT * INTO listing_user
  FROM users
  WHERE id = NEW.owner_id;

  -- Notify all students (not the listing owner) about new listing
  INSERT INTO notifications (user_id, type, title, message, data)
  SELECT
    u.id,
    'listing',
    'New Listing Available',
    'A new ' || NEW.type || ' is now available near ' || COALESCE(NEW.location, 'your area'),
    jsonb_build_object(
      'listing_id', NEW.id,
      'title', NEW.title,
      'location', NEW.location,
      'type', NEW.type,
      'price', NEW.price
    )
  FROM users u
  WHERE u.role = 'student'
  AND u.id != NEW.owner_id;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to send notification when agent receives booking
CREATE OR REPLACE FUNCTION notify_on_booking_received()
RETURNS TRIGGER AS $$
DECLARE
  agent_id UUID;
  student_name TEXT;
  listing_title TEXT;
BEGIN
  -- Get agent ID and listing title from the booking
  SELECT
    l.owner_id,
    l.title,
    u.full_name
  INTO agent_id, listing_title, student_name
  FROM listings l
  JOIN users u ON u.id = NEW.student_id
  WHERE l.id = NEW.listing_id;

  -- Send notification to agent
  INSERT INTO notifications (user_id, type, title, message, data)
  VALUES (
    agent_id,
    'booking',
    'New Booking Request',
    student_name || ' wants to book your listing: ' || listing_title,
    jsonb_build_object(
      'booking_id', NEW.id,
      'student_id', NEW.student_id,
      'student_name', student_name,
      'listing_id', NEW.listing_id,
      'listing_title', listing_title,
      'reservation_fee', NEW.reservation_fee
    )
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Function to send notification when admin receives payment to approve
CREATE OR REPLACE FUNCTION notify_admin_payment_approval()
RETURNS TRIGGER AS $$
DECLARE
  admin_user RECORD;
  payer_name TEXT;
  payment_type TEXT;
BEGIN
  -- Only notify for new pending payments
  IF NEW.status != 'pending' THEN
    RETURN NEW;
  END IF;

  -- Get payer name
  SELECT COALESCE(full_name, 'Unknown User') INTO payer_name
  FROM users
  WHERE id = NEW.user_id;

  -- Determine payment type
  IF NEW.booking_id IS NOT NULL THEN
    payment_type := 'booking payment';
  ELSIF NEW.advertising_application_id IS NOT NULL THEN
    payment_type := 'advertising application';
  ELSE
    payment_type := 'payment';
  END IF;

  -- Notify all admins
  INSERT INTO notifications (user_id, type, title, message, data)
  SELECT
    u.id,
    'payment_approval',
    'Payment Requires Approval',
    payer_name || ' submitted a ' || payment_type || ' of K' || NEW.amount,
    jsonb_build_object(
      'payment_id', NEW.id,
      'user_id', NEW.user_id,
      'payer_name', payer_name,
      'amount', NEW.amount,
      'payment_type', payment_type,
      'booking_id', NEW.booking_id,
      'advertising_application_id', NEW.advertising_application_id
    )
  FROM users u
  WHERE u.role = 'admin';

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 8. TRIGGERS
-- ============================================================================

-- Triggers for updated_at timestamps
DROP TRIGGER IF EXISTS update_comments_updated_at ON comments;
CREATE TRIGGER update_comments_updated_at
BEFORE UPDATE ON comments
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Notification triggers
DROP TRIGGER IF EXISTS trigger_notify_on_comment ON comments;
CREATE TRIGGER trigger_notify_on_comment
AFTER INSERT ON comments
FOR EACH ROW
EXECUTE FUNCTION notify_on_comment();

DROP TRIGGER IF EXISTS trigger_notify_on_like ON likes;
CREATE TRIGGER trigger_notify_on_like
AFTER INSERT ON likes
FOR EACH ROW
EXECUTE FUNCTION notify_on_like();

DROP TRIGGER IF EXISTS trigger_notify_on_share ON shares;
CREATE TRIGGER trigger_notify_on_share
AFTER INSERT ON shares
FOR EACH ROW
EXECUTE FUNCTION notify_on_share();

DROP TRIGGER IF EXISTS trigger_notify_on_new_listing ON listings;
CREATE TRIGGER trigger_notify_on_new_listing
AFTER INSERT ON listings
FOR EACH ROW
EXECUTE FUNCTION notify_on_new_listing();

DROP TRIGGER IF EXISTS trigger_notify_on_booking ON bookings;
CREATE TRIGGER trigger_notify_on_booking
AFTER INSERT ON bookings
FOR EACH ROW
EXECUTE FUNCTION notify_on_booking_received();

DROP TRIGGER IF EXISTS trigger_notify_payment_approval ON payment_records;
CREATE TRIGGER trigger_notify_payment_approval
AFTER INSERT ON payment_records
FOR EACH ROW
EXECUTE FUNCTION notify_admin_payment_approval();

-- ============================================================================
-- 9. VERIFICATION QUERIES
-- ============================================================================

-- Check if tables were created
SELECT
  table_name,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = t.table_name) as column_count
FROM information_schema.tables t
WHERE table_schema = 'public'
AND table_name IN ('comments', 'likes', 'shares')
ORDER BY table_name;

-- Check RLS status
SELECT
  tablename,
  CASE WHEN rowsecurity THEN 'RLS Enabled ✓' ELSE 'RLS Disabled ✗' END as rls_status
FROM pg_tables
WHERE tablename IN ('comments', 'likes', 'shares')
ORDER BY tablename;

-- ============================================================================
-- 10. EXAMPLE QUERIES FOR TESTING
-- ============================================================================

-- Get social stats for a marketplace item
-- SELECT
--   mi.id,
--   mi.title,
--   get_comment_count('marketplace_item', mi.id) as comment_count,
--   get_like_count('marketplace_item', mi.id) as like_count,
--   get_share_count('marketplace_item', mi.id) as share_count
-- FROM marketplace_items mi
-- WHERE mi.id = 'item_id';

-- Check if user liked an item
-- SELECT has_user_liked('user_id', 'marketplace_item', 'item_id');

-- Get recent comments for an item
-- SELECT
--   c.content,
--   u.full_name,
--   c.created_at
-- FROM comments c
-- JOIN users u ON u.id = c.user_id
-- WHERE c.target_type = 'marketplace_item'
-- AND c.target_id = 'item_id'
-- ORDER BY c.created_at DESC;

-- ============================================================================
-- DONE! Enhanced notification system with social features is ready
-- ============================================================================
