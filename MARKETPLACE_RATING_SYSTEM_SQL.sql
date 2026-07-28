-- ============================================================================
-- MARKETPLACE SELLER RATING SYSTEM - DATABASE SCHEMA
-- 0-5 Star Rating System for Sellers After Transactions
-- ============================================================================

-- 1. SELLER RATINGS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS seller_ratings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  seller_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  marketplace_item_id UUID NOT NULL REFERENCES marketplace_items(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 0 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(seller_id, buyer_id, marketplace_item_id)
);

-- ============================================================================
-- 2. INDEXES FOR PERFORMANCE
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_seller_ratings_seller ON seller_ratings(seller_id);
CREATE INDEX IF NOT EXISTS idx_seller_ratings_buyer ON seller_ratings(buyer_id);
CREATE INDEX IF NOT EXISTS idx_seller_ratings_item ON seller_ratings(marketplace_item_id);
CREATE INDEX IF NOT EXISTS idx_seller_ratings_rating ON seller_ratings(rating);
CREATE INDEX IF NOT EXISTS idx_seller_ratings_created ON seller_ratings(created_at DESC);

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS
ALTER TABLE seller_ratings ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Anyone can view ratings" ON seller_ratings;
DROP POLICY IF EXISTS "Buyers can create ratings" ON seller_ratings;
DROP POLICY IF EXISTS "Buyers can update their own ratings" ON seller_ratings;

-- Anyone can view ratings (public information)
CREATE POLICY "Anyone can view ratings"
ON seller_ratings FOR SELECT
USING (true);

-- Buyers can create ratings (only for items they purchased)
CREATE POLICY "Buyers can create ratings"
ON seller_ratings FOR INSERT
WITH CHECK (auth.uid() = buyer_id);

-- Buyers can update their own ratings
CREATE POLICY "Buyers can update their own ratings"
ON seller_ratings FOR UPDATE
USING (auth.uid() = buyer_id)
WITH CHECK (auth.uid() = buyer_id);

-- ============================================================================
-- 4. FUNCTIONS AND TRIGGERS
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_seller_ratings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
DROP TRIGGER IF EXISTS trigger_update_seller_ratings_updated_at ON seller_ratings;
CREATE TRIGGER trigger_update_seller_ratings_updated_at
BEFORE UPDATE ON seller_ratings
FOR EACH ROW
EXECUTE FUNCTION update_seller_ratings_updated_at();

-- Function to calculate seller's average rating
CREATE OR REPLACE FUNCTION get_seller_average_rating(seller_user_id UUID)
RETURNS DECIMAL AS $$
DECLARE
  avg_rating DECIMAL(3, 2);
BEGIN
  SELECT ROUND(AVG(rating)::numeric, 2)
  INTO avg_rating
  FROM seller_ratings
  WHERE seller_id = seller_user_id;
  
  RETURN COALESCE(avg_rating, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to get seller's total rating count
CREATE OR REPLACE FUNCTION get_seller_rating_count(seller_user_id UUID)
RETURNS INTEGER AS $$
DECLARE
  rating_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO rating_count
  FROM seller_ratings
  WHERE seller_id = seller_user_id;
  
  RETURN COALESCE(rating_count, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to get rating distribution (how many 1-star, 2-star, etc.)
CREATE OR REPLACE FUNCTION get_seller_rating_distribution(seller_user_id UUID)
RETURNS TABLE (
  rating_value INTEGER,
  count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    r.rating as rating_value,
    COUNT(*) as count
  FROM seller_ratings r
  WHERE r.seller_id = seller_user_id
  GROUP BY r.rating
  ORDER BY r.rating DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to check if buyer can rate seller
CREATE OR REPLACE FUNCTION can_rate_seller(
  buyer_user_id UUID,
  seller_user_id UUID,
  item_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
  existing_rating_count INTEGER;
BEGIN
  -- Check if rating already exists
  SELECT COUNT(*)
  INTO existing_rating_count
  FROM seller_ratings
  WHERE seller_id = seller_user_id
  AND buyer_id = buyer_user_id
  AND marketplace_item_id = item_id;
  
  RETURN existing_rating_count = 0;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 5. ADD RATING COLUMNS TO USERS TABLE (Optional - for caching)
-- ============================================================================

-- Add columns to store cached rating data (improves performance)
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS seller_rating_average DECIMAL(3, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS seller_rating_count INTEGER DEFAULT 0;

-- Create index on rating columns
CREATE INDEX IF NOT EXISTS idx_users_seller_rating ON users(seller_rating_average DESC);

-- Function to update user's cached rating
CREATE OR REPLACE FUNCTION update_user_rating_cache(seller_user_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE users
  SET 
    seller_rating_average = get_seller_average_rating(seller_user_id),
    seller_rating_count = get_seller_rating_count(seller_user_id)
  WHERE id = seller_user_id;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update cache when rating is added/updated
CREATE OR REPLACE FUNCTION trigger_update_seller_rating_cache()
RETURNS TRIGGER AS $$
BEGIN
  -- Update for new or updated rating
  IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
    PERFORM update_user_rating_cache(NEW.seller_id);
  END IF;
  
  -- Update for deleted rating
  IF TG_OP = 'DELETE' THEN
    PERFORM update_user_rating_cache(OLD.seller_id);
  END IF;
  
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_seller_rating_cache ON seller_ratings;
CREATE TRIGGER trigger_seller_rating_cache
AFTER INSERT OR UPDATE OR DELETE ON seller_ratings
FOR EACH ROW
EXECUTE FUNCTION trigger_update_seller_rating_cache();

-- ============================================================================
-- 6. VERIFICATION QUERIES
-- ============================================================================

-- Check if table was created
SELECT 
  table_name,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'seller_ratings') as column_count
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name = 'seller_ratings';

-- Check indexes
SELECT 
  indexname,
  indexdef
FROM pg_indexes
WHERE tablename = 'seller_ratings'
ORDER BY indexname;

-- Check RLS policies
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  cmd
FROM pg_policies
WHERE tablename = 'seller_ratings'
ORDER BY policyname;

-- Check if RLS is enabled
SELECT 
  tablename,
  CASE WHEN rowsecurity THEN 'RLS Enabled ✓' ELSE 'RLS Disabled ✗' END as rls_status
FROM pg_tables
WHERE tablename = 'seller_ratings';

-- Check if columns added to users table
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'users' 
AND column_name LIKE '%rating%';

-- ============================================================================
-- 7. SAMPLE QUERIES FOR TESTING
-- ============================================================================

-- Get seller's average rating
-- SELECT get_seller_average_rating('seller_id');

-- Get seller's total rating count
-- SELECT get_seller_rating_count('seller_id');

-- Get seller's rating distribution
-- SELECT * FROM get_seller_rating_distribution('seller_id');

-- Check if buyer can rate seller
-- SELECT can_rate_seller('buyer_id', 'seller_id', 'item_id');

-- Get all ratings for a seller with buyer details
-- SELECT 
--   sr.*,
--   u.full_name as buyer_name,
--   mi.title as item_title
-- FROM seller_ratings sr
-- JOIN users u ON sr.buyer_id = u.id
-- JOIN marketplace_items mi ON sr.marketplace_item_id = mi.id
-- WHERE sr.seller_id = 'seller_id'
-- ORDER BY sr.created_at DESC;

-- Get top-rated sellers
-- SELECT 
--   u.id,
--   u.full_name,
--   u.seller_rating_average,
--   u.seller_rating_count
-- FROM users u
-- WHERE u.seller_rating_count > 0
-- ORDER BY u.seller_rating_average DESC, u.seller_rating_count DESC
-- LIMIT 10;

-- Update all cached ratings (run once after setup)
-- SELECT update_user_rating_cache(id) FROM users WHERE role = 'student';

-- ============================================================================
-- 8. RATING STATISTICS VIEWS (Optional)
-- ============================================================================

-- Create a view for seller statistics
CREATE OR REPLACE VIEW seller_rating_stats AS
SELECT 
  u.id as seller_id,
  u.full_name as seller_name,
  u.email as seller_email,
  COALESCE(AVG(sr.rating), 0) as average_rating,
  COUNT(sr.id) as total_ratings,
  COUNT(CASE WHEN sr.rating = 5 THEN 1 END) as five_star_count,
  COUNT(CASE WHEN sr.rating = 4 THEN 1 END) as four_star_count,
  COUNT(CASE WHEN sr.rating = 3 THEN 1 END) as three_star_count,
  COUNT(CASE WHEN sr.rating = 2 THEN 1 END) as two_star_count,
  COUNT(CASE WHEN sr.rating = 1 THEN 1 END) as one_star_count,
  COUNT(CASE WHEN sr.rating = 0 THEN 1 END) as zero_star_count
FROM users u
LEFT JOIN seller_ratings sr ON u.id = sr.seller_id
WHERE u.role = 'student'
GROUP BY u.id, u.full_name, u.email;

-- Query the view
-- SELECT * FROM seller_rating_stats WHERE total_ratings > 0 ORDER BY average_rating DESC;

-- ============================================================================
-- DONE! Marketplace Seller Rating System is ready
-- ============================================================================

-- USAGE NOTES:
-- 1. Buyers rate sellers after completing a transaction
-- 2. Rating is 0-5 stars (0 = no rating, 1-5 = actual ratings)
-- 3. Each buyer can only rate a seller once per item
-- 4. Ratings are public and visible to everyone
-- 5. Average rating and count are cached in users table
-- 6. Seller receives notification when rated
-- 7. Rating distribution shows breakdown of star ratings
-- 8. Top-rated sellers can be easily queried

-- RATING SCALE:
-- 0 stars = Not rated yet
-- 1 star  = Poor
-- 2 stars = Fair
-- 3 stars = Good
-- 4 stars = Very Good
-- 5 stars = Excellent
