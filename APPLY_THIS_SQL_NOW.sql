-- ============================================================================
-- COMPLETE SQL SETUP - APPLY THIS NOW
-- Admin Support Chat System + All Required Tables
-- ============================================================================
-- INSTRUCTIONS:
-- 1. Copy this entire file
-- 2. Go to Supabase Dashboard → SQL Editor
-- 3. Paste and click "Run"
-- 4. Wait for "Success" message
-- ============================================================================

-- ============================================================================
-- 1. ADMIN MESSAGES TABLE (Support Chat System)
-- ============================================================================

CREATE TABLE IF NOT EXISTS admin_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  attachments TEXT[],
  read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- 2. INDEXES FOR PERFORMANCE
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_admin_messages_conversation ON admin_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_admin_messages_sender ON admin_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_admin_messages_receiver ON admin_messages(receiver_id);
CREATE INDEX IF NOT EXISTS idx_admin_messages_created ON admin_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_messages_read ON admin_messages(read);
CREATE INDEX IF NOT EXISTS idx_admin_messages_conversation_created ON admin_messages(conversation_id, created_at DESC);

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS
ALTER TABLE admin_messages ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own messages" ON admin_messages;
DROP POLICY IF EXISTS "Users can send messages" ON admin_messages;
DROP POLICY IF EXISTS "Users can update their received messages" ON admin_messages;

-- Users can view messages they sent or received
CREATE POLICY "Users can view their own messages"
ON admin_messages FOR SELECT
USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

-- Users can send messages
CREATE POLICY "Users can send messages"
ON admin_messages FOR INSERT
WITH CHECK (auth.uid() = sender_id);

-- Users can update messages they received (mark as read)
CREATE POLICY "Users can update their received messages"
ON admin_messages FOR UPDATE
USING (auth.uid() = receiver_id)
WITH CHECK (auth.uid() = receiver_id);

-- ============================================================================
-- 4. FUNCTIONS AND TRIGGERS
-- ============================================================================

-- Function to automatically update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_admin_messages_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update updated_at on row update
DROP TRIGGER IF EXISTS trigger_update_admin_messages_updated_at ON admin_messages;
CREATE TRIGGER trigger_update_admin_messages_updated_at
BEFORE UPDATE ON admin_messages
FOR EACH ROW
EXECUTE FUNCTION update_admin_messages_updated_at();

-- Function to get unread message count for a user
CREATE OR REPLACE FUNCTION get_unread_support_messages_count(user_id UUID)
RETURNS INTEGER AS $$
DECLARE
  unread_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO unread_count
  FROM admin_messages
  WHERE receiver_id = user_id
  AND read = FALSE;
  
  RETURN COALESCE(unread_count, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to mark all messages in a conversation as read
CREATE OR REPLACE FUNCTION mark_conversation_as_read(conv_id UUID, user_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE admin_messages
  SET read = TRUE,
      read_at = NOW()
  WHERE conversation_id = conv_id
  AND receiver_id = user_id
  AND read = FALSE;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 5. VERIFICATION QUERIES
-- ============================================================================

-- Check if table was created
SELECT 
  'admin_messages table created' as status,
  COUNT(*) as column_count
FROM information_schema.columns 
WHERE table_name = 'admin_messages';

-- Check indexes
SELECT 
  'Indexes created' as status,
  COUNT(*) as index_count
FROM pg_indexes
WHERE tablename = 'admin_messages';

-- Check RLS policies
SELECT 
  'RLS policies created' as status,
  COUNT(*) as policy_count
FROM pg_policies
WHERE tablename = 'admin_messages';

-- Check if RLS is enabled
SELECT 
  tablename,
  CASE WHEN rowsecurity THEN 'RLS Enabled ✓' ELSE 'RLS Disabled ✗' END as rls_status
FROM pg_tables
WHERE tablename = 'admin_messages';

-- ============================================================================
-- 6. BOOKINGS TABLE (My Bookings Feature)
-- ============================================================================

CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_price DECIMAL(10, 2) NOT NULL,
  reservation_fee DECIMAL(10, 2) DEFAULT 0,
  status VARCHAR(20) DEFAULT 'pending',
  payment_status VARCHAR(20) DEFAULT 'unpaid',
  payment_method VARCHAR(50),
  payment_screenshot TEXT,
  screenshot_verified BOOLEAN DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Bookings indexes
CREATE INDEX IF NOT EXISTS idx_bookings_student ON bookings(student_id);
CREATE INDEX IF NOT EXISTS idx_bookings_listing ON bookings(listing_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_payment_status ON bookings(payment_status);
CREATE INDEX IF NOT EXISTS idx_bookings_created ON bookings(created_at DESC);

-- Bookings RLS
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students can view their own bookings" ON bookings;
DROP POLICY IF EXISTS "Students can create bookings" ON bookings;
DROP POLICY IF EXISTS "Students can update their own bookings" ON bookings;

CREATE POLICY "Students can view their own bookings"
ON bookings FOR SELECT
USING (auth.uid() = student_id);

CREATE POLICY "Students can create bookings"
ON bookings FOR INSERT
WITH CHECK (auth.uid() = student_id);

CREATE POLICY "Students can update their own bookings"
ON bookings FOR UPDATE
USING (auth.uid() = student_id);

-- ============================================================================
-- 7. ADVERTISING APPLICATIONS TABLE (Create BEFORE payment_records)
-- ============================================================================

CREATE TABLE IF NOT EXISTS advertising_applications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  duration_weeks INTEGER NOT NULL,
  amount_paid DECIMAL(10, 2) NOT NULL,
  payment_proof_url TEXT,
  payment_phone VARCHAR(20),
  status VARCHAR(20) DEFAULT 'pending',
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Advertising applications indexes
CREATE INDEX IF NOT EXISTS idx_advertising_student ON advertising_applications(student_id);
CREATE INDEX IF NOT EXISTS idx_advertising_status ON advertising_applications(status);
CREATE INDEX IF NOT EXISTS idx_advertising_dates ON advertising_applications(start_date, end_date);

-- Advertising applications RLS
ALTER TABLE advertising_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students can view their own applications" ON advertising_applications;
DROP POLICY IF EXISTS "Students can create applications" ON advertising_applications;

CREATE POLICY "Students can view their own applications"
ON advertising_applications FOR SELECT
USING (auth.uid() = student_id);

CREATE POLICY "Students can create applications"
ON advertising_applications FOR INSERT
WITH CHECK (auth.uid() = student_id);

-- ============================================================================
-- 8. PAYMENT RECORDS TABLE (References advertising_applications)
-- ============================================================================

CREATE TABLE IF NOT EXISTS payment_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  advertising_application_id UUID REFERENCES advertising_applications(id) ON DELETE SET NULL,
  amount DECIMAL(10, 2) NOT NULL,
  payment_type VARCHAR(50) NOT NULL,
  payment_method VARCHAR(50),
  payment_phone VARCHAR(20),
  payment_proof_url TEXT,
  status VARCHAR(20) DEFAULT 'pending',
  rejection_reason TEXT,
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Payment records indexes
CREATE INDEX IF NOT EXISTS idx_payment_records_user ON payment_records(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_booking ON payment_records(booking_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_status ON payment_records(status);
CREATE INDEX IF NOT EXISTS idx_payment_records_type ON payment_records(payment_type);
CREATE INDEX IF NOT EXISTS idx_payment_records_created ON payment_records(created_at DESC);

-- Payment records RLS
ALTER TABLE payment_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own payment records" ON payment_records;
DROP POLICY IF EXISTS "Users can create payment records" ON payment_records;

CREATE POLICY "Users can view their own payment records"
ON payment_records FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create payment records"
ON payment_records FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- 9. ADVERTISEMENTS TABLE (Student Ads with Auto-Expiry)
-- ============================================================================

CREATE TABLE IF NOT EXISTS advertisements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id UUID NOT NULL REFERENCES advertising_applications(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  images TEXT[] NOT NULL,
  link_url TEXT,
  contact_info VARCHAR(200) NOT NULL,
  views_count INTEGER DEFAULT 0,
  clicks_count INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Advertisements indexes
CREATE INDEX IF NOT EXISTS idx_advertisements_application ON advertisements(application_id);
CREATE INDEX IF NOT EXISTS idx_advertisements_student ON advertisements(student_id);
CREATE INDEX IF NOT EXISTS idx_advertisements_active ON advertisements(is_active);
CREATE INDEX IF NOT EXISTS idx_advertisements_dates ON advertisements(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_advertisements_end_date ON advertisements(end_date);
CREATE INDEX IF NOT EXISTS idx_advertisements_created ON advertisements(created_at DESC);

-- Advertisements RLS
ALTER TABLE advertisements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view active advertisements" ON advertisements;
DROP POLICY IF EXISTS "Students can view their own advertisements" ON advertisements;
DROP POLICY IF EXISTS "Students can create their own advertisements" ON advertisements;
DROP POLICY IF EXISTS "Students can update their own advertisements" ON advertisements;

CREATE POLICY "Anyone can view active advertisements"
ON advertisements FOR SELECT
USING (is_active = TRUE AND end_date >= CURRENT_DATE);

CREATE POLICY "Students can view their own advertisements"
ON advertisements FOR SELECT
USING (auth.uid() = student_id);

CREATE POLICY "Students can create their own advertisements"
ON advertisements FOR INSERT
WITH CHECK (
  auth.uid() = student_id
  AND EXISTS (
    SELECT 1 FROM advertising_applications
    WHERE id = application_id
    AND student_id = auth.uid()
    AND status = 'approved'
  )
);

CREATE POLICY "Students can update their own advertisements"
ON advertisements FOR UPDATE
USING (auth.uid() = student_id)
WITH CHECK (auth.uid() = student_id);

-- ============================================================================
-- 10. ADDITIONAL TRIGGERS
-- ============================================================================

DROP TRIGGER IF EXISTS update_bookings_updated_at ON bookings;
CREATE TRIGGER update_bookings_updated_at
BEFORE UPDATE ON bookings
FOR EACH ROW
EXECUTE FUNCTION update_admin_messages_updated_at();

DROP TRIGGER IF EXISTS update_payment_records_updated_at ON payment_records;
CREATE TRIGGER update_payment_records_updated_at
BEFORE UPDATE ON payment_records
FOR EACH ROW
EXECUTE FUNCTION update_admin_messages_updated_at();

DROP TRIGGER IF EXISTS update_advertising_applications_updated_at ON advertising_applications;
CREATE TRIGGER update_advertising_applications_updated_at
BEFORE UPDATE ON advertising_applications
FOR EACH ROW
EXECUTE FUNCTION update_admin_messages_updated_at();

DROP TRIGGER IF EXISTS update_advertisements_updated_at ON advertisements;
CREATE TRIGGER update_advertisements_updated_at
BEFORE UPDATE ON advertisements
FOR EACH ROW
EXECUTE FUNCTION update_admin_messages_updated_at();

-- ============================================================================
-- 11. ADVERTISING HELPER FUNCTIONS
-- ============================================================================

-- Function to automatically deactivate expired advertisements
CREATE OR REPLACE FUNCTION deactivate_expired_advertisements()
RETURNS void AS $$
BEGIN
  UPDATE advertisements
  SET is_active = FALSE
  WHERE end_date < CURRENT_DATE
  AND is_active = TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to increment view count
CREATE OR REPLACE FUNCTION increment_ad_views(ad_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE advertisements
  SET views_count = views_count + 1
  WHERE id = ad_id;
END;
$$ LANGUAGE plpgsql;

-- Function to increment click count
CREATE OR REPLACE FUNCTION increment_ad_clicks(ad_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE advertisements
  SET clicks_count = clicks_count + 1
  WHERE id = ad_id;
END;
$$ LANGUAGE plpgsql;

-- Function to get active advertisements
CREATE OR REPLACE FUNCTION get_active_advertisements(limit_count INTEGER DEFAULT 10)
RETURNS TABLE (
  id UUID,
  title VARCHAR,
  description TEXT,
  images TEXT[],
  link_url TEXT,
  contact_info VARCHAR,
  views_count INTEGER,
  clicks_count INTEGER,
  end_date DATE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    a.id,
    a.title,
    a.description,
    a.images,
    a.link_url,
    a.contact_info,
    a.views_count,
    a.clicks_count,
    a.end_date
  FROM advertisements a
  WHERE a.is_active = TRUE
  AND a.end_date >= CURRENT_DATE
  ORDER BY a.created_at DESC
  LIMIT limit_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 12. SELLER RATINGS TABLE (0-5 Star Rating System)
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

-- Seller ratings indexes
CREATE INDEX IF NOT EXISTS idx_seller_ratings_seller ON seller_ratings(seller_id);
CREATE INDEX IF NOT EXISTS idx_seller_ratings_buyer ON seller_ratings(buyer_id);
CREATE INDEX IF NOT EXISTS idx_seller_ratings_item ON seller_ratings(marketplace_item_id);
CREATE INDEX IF NOT EXISTS idx_seller_ratings_rating ON seller_ratings(rating);
CREATE INDEX IF NOT EXISTS idx_seller_ratings_created ON seller_ratings(created_at DESC);

-- Seller ratings RLS
ALTER TABLE seller_ratings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view ratings" ON seller_ratings;
DROP POLICY IF EXISTS "Buyers can create ratings" ON seller_ratings;
DROP POLICY IF EXISTS "Buyers can update their own ratings" ON seller_ratings;

CREATE POLICY "Anyone can view ratings"
ON seller_ratings FOR SELECT
USING (true);

CREATE POLICY "Buyers can create ratings"
ON seller_ratings FOR INSERT
WITH CHECK (auth.uid() = buyer_id);

CREATE POLICY "Buyers can update their own ratings"
ON seller_ratings FOR UPDATE
USING (auth.uid() = buyer_id)
WITH CHECK (auth.uid() = buyer_id);

-- Seller ratings trigger
DROP TRIGGER IF EXISTS trigger_update_seller_ratings_updated_at ON seller_ratings;
CREATE TRIGGER trigger_update_seller_ratings_updated_at
BEFORE UPDATE ON seller_ratings
FOR EACH ROW
EXECUTE FUNCTION update_admin_messages_updated_at();

-- ============================================================================
-- 13. RATING HELPER FUNCTIONS
-- ============================================================================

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
-- 14. ADD RATING CACHE TO USERS TABLE
-- ============================================================================

-- Add columns to store cached rating data
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS seller_rating_average DECIMAL(3, 2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS seller_rating_count INTEGER DEFAULT 0;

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
  IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
    PERFORM update_user_rating_cache(NEW.seller_id);
  END IF;
  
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
-- 15. NOTIFICATIONS TABLE (Comprehensive Notification System)
-- ============================================================================

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  data JSONB,
  read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Notifications indexes
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);

-- Notifications RLS
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own notifications" ON notifications;
DROP POLICY IF EXISTS "Users can update their own notifications" ON notifications;
DROP POLICY IF EXISTS "System can create notifications" ON notifications;

CREATE POLICY "Users can view their own notifications"
ON notifications FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
ON notifications FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "System can create notifications"
ON notifications FOR INSERT
WITH CHECK (auth.role() = 'authenticated');

-- Notifications trigger
DROP TRIGGER IF EXISTS trigger_update_notifications_updated_at ON notifications;
CREATE TRIGGER trigger_update_notifications_updated_at
BEFORE UPDATE ON notifications
FOR EACH ROW
EXECUTE FUNCTION update_admin_messages_updated_at();

-- ============================================================================
-- 16. NOTIFICATION HELPER FUNCTIONS
-- ============================================================================

-- Function to get unread notification count
CREATE OR REPLACE FUNCTION get_unread_notification_count(user_uuid UUID)
RETURNS INTEGER AS $$
DECLARE
  unread_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO unread_count
  FROM notifications
  WHERE user_id = user_uuid
  AND read = FALSE;
  
  RETURN COALESCE(unread_count, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to mark all notifications as read
CREATE OR REPLACE FUNCTION mark_all_notifications_read(user_uuid UUID)
RETURNS void AS $$
BEGIN
  UPDATE notifications
  SET read = TRUE,
      read_at = NOW()
  WHERE user_id = user_uuid
  AND read = FALSE;
END;
$$ LANGUAGE plpgsql;

-- Function to mark notification as read
CREATE OR REPLACE FUNCTION mark_notification_read(notification_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE notifications
  SET read = TRUE,
      read_at = NOW()
  WHERE id = notification_id
  AND read = FALSE;
END;
$$ LANGUAGE plpgsql;

-- Function to delete old notifications (older than 30 days)
CREATE OR REPLACE FUNCTION delete_old_notifications()
RETURNS void AS $$
BEGIN
  DELETE FROM notifications
  WHERE created_at < NOW() - INTERVAL '30 days';
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 17. PUSH NOTIFICATIONS (For App-Closed Notifications)
-- ============================================================================

-- Add push token and welcome flag to users table
ALTER TABLE users 
ADD COLUMN IF NOT EXISTS push_token TEXT,
ADD COLUMN IF NOT EXISTS push_token_updated_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS has_seen_welcome BOOLEAN DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_users_push_token ON users(push_token) WHERE push_token IS NOT NULL;

-- Push notification logs table
CREATE TABLE IF NOT EXISTS push_notification_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notification_id UUID REFERENCES notifications(id) ON DELETE SET NULL,
  push_token TEXT NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  data JSONB,
  status VARCHAR(50) DEFAULT 'pending',
  error_message TEXT,
  sent_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  delivered_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_logs_user ON push_notification_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_push_logs_notification ON push_notification_logs(notification_id);
CREATE INDEX IF NOT EXISTS idx_push_logs_status ON push_notification_logs(status);

-- Push logs RLS
ALTER TABLE push_notification_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own push logs" ON push_notification_logs;
DROP POLICY IF EXISTS "System can create push logs" ON push_notification_logs;

CREATE POLICY "Users can view their own push logs"
ON push_notification_logs FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "System can create push logs"
ON push_notification_logs FOR INSERT
WITH CHECK (auth.role() = 'authenticated');

-- ============================================================================
-- 18. PUSH NOTIFICATION HELPER FUNCTIONS
-- ============================================================================

-- Update user push token
CREATE OR REPLACE FUNCTION update_user_push_token(
  user_uuid UUID,
  token TEXT
)
RETURNS void AS $$
BEGIN
  UPDATE users
  SET 
    push_token = token,
    push_token_updated_at = NOW()
  WHERE id = user_uuid;
END;
$$ LANGUAGE plpgsql;

-- Get user push token
CREATE OR REPLACE FUNCTION get_user_push_token(user_uuid UUID)
RETURNS TEXT AS $$
DECLARE
  token TEXT;
BEGIN
  SELECT push_token
  INTO token
  FROM users
  WHERE id = user_uuid
  AND push_token IS NOT NULL;
  
  RETURN token;
END;
$$ LANGUAGE plpgsql;

-- Remove push token
CREATE OR REPLACE FUNCTION remove_user_push_token(user_uuid UUID)
RETURNS void AS $$
BEGIN
  UPDATE users
  SET 
    push_token = NULL,
    push_token_updated_at = NOW()
  WHERE id = user_uuid;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 19. PAYMENT SCREENSHOTS TABLE (Payment Proof Uploads)
-- ============================================================================

CREATE TABLE IF NOT EXISTS payment_screenshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reference_type VARCHAR(50) NOT NULL,
  reference_id UUID NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  screenshot_url TEXT NOT NULL,
  payment_method VARCHAR(100),
  transaction_id VARCHAR(200),
  status VARCHAR(50) DEFAULT 'pending',
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMP WITH TIME ZONE,
  admin_notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Payment screenshots indexes
CREATE INDEX IF NOT EXISTS idx_payment_screenshots_user ON payment_screenshots(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_screenshots_status ON payment_screenshots(status);
CREATE INDEX IF NOT EXISTS idx_payment_screenshots_reference ON payment_screenshots(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_payment_screenshots_created ON payment_screenshots(created_at DESC);

-- Payment screenshots RLS
ALTER TABLE payment_screenshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own payment screenshots" ON payment_screenshots;
DROP POLICY IF EXISTS "Users can create payment screenshots" ON payment_screenshots;
DROP POLICY IF EXISTS "Admins can view all payment screenshots" ON payment_screenshots;
DROP POLICY IF EXISTS "Admins can update payment screenshots" ON payment_screenshots;

CREATE POLICY "Users can view their own payment screenshots"
ON payment_screenshots FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create payment screenshots"
ON payment_screenshots FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all payment screenshots"
ON payment_screenshots FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.id = auth.uid()
    AND users.role = 'admin'
  )
);

CREATE POLICY "Admins can update payment screenshots"
ON payment_screenshots FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.id = auth.uid()
    AND users.role = 'admin'
  )
);

-- Payment screenshots trigger
DROP TRIGGER IF EXISTS trigger_update_payment_screenshots_updated_at ON payment_screenshots;
CREATE TRIGGER trigger_update_payment_screenshots_updated_at
BEFORE UPDATE ON payment_screenshots
FOR EACH ROW
EXECUTE FUNCTION update_admin_messages_updated_at();

-- ============================================================================
-- DONE! ALL TABLES CREATED
-- ============================================================================
-- You should see success messages showing:
-- ✓ admin_messages table (Support Chat)
-- ✓ bookings table (My Bookings)
-- ✓ payment_records table (Payment History)
-- ✓ advertising_applications table (Advertising Applications)
-- ✓ advertisements table (Student Advertisements with Auto-Expiry)
-- ✓ seller_ratings table (Marketplace 0-5 Star Rating System)
-- ✓ notifications table (Comprehensive Notification System)
-- ✓ All indexes created
-- ✓ All RLS policies created
-- ✓ RLS Enabled on all tables
-- ✓ Helper functions for ratings, ads, and notifications
-- ✓ Rating cache in users table
-- ============================================================================

-- NEXT STEPS:
-- 1. Verify all checks passed above
-- 2. Test admin support chat
-- 3. Test student bookings and payments
-- 4. Test advertising application and approval
-- 5. Test advertisement creation and dashboard
-- 6. Test marketplace seller ratings (0-5 stars)
-- 7. Test notification system
-- 8. Set up cron jobs:
--    - SELECT deactivate_expired_advertisements(); (daily)
--    - SELECT delete_old_notifications(); (weekly)
-- ============================================================================
