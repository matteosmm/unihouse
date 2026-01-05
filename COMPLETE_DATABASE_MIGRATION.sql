-- ============================================================================
-- COMPLETE DATABASE MIGRATION - RUN THIS ENTIRE FILE
-- All features: Chat, Home Ads, Payment Screenshots, Room Availability
-- ============================================================================

-- ============================================================================
-- 1. ROOM AVAILABILITY FOR LISTINGS
-- ============================================================================

-- Add room availability columns to listings table
ALTER TABLE listings 
ADD COLUMN IF NOT EXISTS total_rooms INTEGER DEFAULT 1,
ADD COLUMN IF NOT EXISTS available_rooms INTEGER DEFAULT 1;

-- Update existing listings with default values
UPDATE listings
SET 
  total_rooms = COALESCE(total_rooms, bedrooms),
  available_rooms = COALESCE(available_rooms, bedrooms)
WHERE total_rooms IS NULL OR available_rooms IS NULL;

-- Add check constraint
ALTER TABLE listings 
DROP CONSTRAINT IF EXISTS available_rooms_check;

ALTER TABLE listings 
ADD CONSTRAINT available_rooms_check 
CHECK (available_rooms >= 0 AND available_rooms <= total_rooms);

-- Create index
CREATE INDEX IF NOT EXISTS idx_listings_available_rooms 
ON listings(available_rooms);

-- Function to restore room when booking is cancelled
CREATE OR REPLACE FUNCTION restore_room_on_cancel()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status != 'cancelled' AND NEW.status = 'cancelled' THEN
    UPDATE listings
    SET 
      available_rooms = available_rooms + 1,
      available = true
    WHERE id = NEW.listing_id;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to auto-restore rooms
DROP TRIGGER IF EXISTS trigger_restore_room_on_cancel ON bookings;
CREATE TRIGGER trigger_restore_room_on_cancel
AFTER UPDATE ON bookings
FOR EACH ROW
EXECUTE FUNCTION restore_room_on_cancel();

-- ============================================================================
-- 2. CHAT SYSTEM
-- ============================================================================

-- Chat conversations table
CREATE TABLE IF NOT EXISTS chats (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  marketplace_item_id UUID REFERENCES marketplace_items(id) ON DELETE CASCADE,
  buyer_id UUID REFERENCES users(id) ON DELETE CASCADE,
  seller_id UUID REFERENCES users(id) ON DELETE CASCADE,
  last_message TEXT,
  last_message_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Chat messages table
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  chat_id UUID REFERENCES chats(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  image_url TEXT,
  read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for chat
CREATE INDEX IF NOT EXISTS idx_chats_buyer ON chats(buyer_id);
CREATE INDEX IF NOT EXISTS idx_chats_seller ON chats(seller_id);
CREATE INDEX IF NOT EXISTS idx_chats_item ON chats(marketplace_item_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_chat ON chat_messages(chat_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created ON chat_messages(created_at DESC);

-- ============================================================================
-- 3. HOME ADVERTISING SYSTEM
-- ============================================================================

CREATE TABLE IF NOT EXISTS home_ads (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  media_url TEXT NOT NULL,
  media_type VARCHAR(20) DEFAULT 'image',
  link_url TEXT,
  status VARCHAR(20) DEFAULT 'pending',
  payment_status VARCHAR(20) DEFAULT 'unpaid',
  payment_reference VARCHAR(100),
  payment_screenshot TEXT,
  payment_amount DECIMAL(10, 2) DEFAULT 15.00,
  views INTEGER DEFAULT 0,
  clicks INTEGER DEFAULT 0,
  admin_notes TEXT,
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  expires_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for home ads
CREATE INDEX IF NOT EXISTS idx_home_ads_user ON home_ads(user_id);
CREATE INDEX IF NOT EXISTS idx_home_ads_status ON home_ads(status);
CREATE INDEX IF NOT EXISTS idx_home_ads_payment ON home_ads(payment_status);
CREATE INDEX IF NOT EXISTS idx_home_ads_approved ON home_ads(status, approved_at DESC);

-- ============================================================================
-- 4. PAYMENT SCREENSHOTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS payment_screenshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  reference_type VARCHAR(50) NOT NULL,
  reference_id UUID NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  screenshot_url TEXT NOT NULL,
  payment_method VARCHAR(50),
  transaction_id VARCHAR(100),
  status VARCHAR(20) DEFAULT 'pending',
  admin_notes TEXT,
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for payment screenshots
CREATE INDEX IF NOT EXISTS idx_payment_screenshots_user ON payment_screenshots(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_screenshots_status ON payment_screenshots(status);
CREATE INDEX IF NOT EXISTS idx_payment_screenshots_reference ON payment_screenshots(reference_type, reference_id);

-- ============================================================================
-- 5. UPDATE MARKETPLACE_ITEMS TABLE
-- ============================================================================

-- Add payment fields to marketplace_items
ALTER TABLE marketplace_items 
ADD COLUMN IF NOT EXISTS payment_required BOOLEAN DEFAULT TRUE,
ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) DEFAULT 'unpaid',
ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(100),
ADD COLUMN IF NOT EXISTS payment_amount DECIMAL(10, 2) DEFAULT 5.00,
ADD COLUMN IF NOT EXISTS payment_screenshot TEXT,
ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMP WITH TIME ZONE;

-- ============================================================================
-- 6. UPDATE BOOKINGS TABLE
-- ============================================================================

ALTER TABLE bookings
ADD COLUMN IF NOT EXISTS payment_screenshot TEXT,
ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50),
ADD COLUMN IF NOT EXISTS screenshot_verified BOOLEAN DEFAULT FALSE;

-- ============================================================================
-- 7. UPDATE LISTINGS TABLE (University Proximity)
-- ============================================================================

-- Update constraint to include Ndola
ALTER TABLE listings 
DROP CONSTRAINT IF EXISTS listings_university_proximity_check;

ALTER TABLE listings 
ADD CONSTRAINT listings_university_proximity_check 
CHECK (university_proximity IN ('CBU', 'Northrise', 'Ndola', 'Both'));

-- ============================================================================
-- 8. ROW LEVEL SECURITY POLICIES
-- ============================================================================

-- Chat policies
ALTER TABLE chats ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own chats" ON chats;
CREATE POLICY "Users can view their own chats"
ON chats FOR SELECT
USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

DROP POLICY IF EXISTS "Users can create chats" ON chats;
CREATE POLICY "Users can create chats"
ON chats FOR INSERT
WITH CHECK (auth.uid() = buyer_id);

-- Chat messages policies
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view messages in their chats" ON chat_messages;
CREATE POLICY "Users can view messages in their chats"
ON chat_messages FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM chats
    WHERE chats.id = chat_messages.chat_id
    AND (chats.buyer_id = auth.uid() OR chats.seller_id = auth.uid())
  )
);

DROP POLICY IF EXISTS "Users can send messages in their chats" ON chat_messages;
CREATE POLICY "Users can send messages in their chats"
ON chat_messages FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM chats
    WHERE chats.id = chat_messages.chat_id
    AND (chats.buyer_id = auth.uid() OR chats.seller_id = auth.uid())
  )
  AND auth.uid() = sender_id
);

-- Home ads policies
ALTER TABLE home_ads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view approved ads" ON home_ads;
CREATE POLICY "Users can view approved ads"
ON home_ads FOR SELECT
USING (status = 'approved' OR user_id = auth.uid());

DROP POLICY IF EXISTS "Users can create their own ads" ON home_ads;
CREATE POLICY "Users can create their own ads"
ON home_ads FOR INSERT
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own ads" ON home_ads;
CREATE POLICY "Users can update their own ads"
ON home_ads FOR UPDATE
USING (auth.uid() = user_id);

-- Payment screenshots policies
ALTER TABLE payment_screenshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their own screenshots" ON payment_screenshots;
CREATE POLICY "Users can view their own screenshots"
ON payment_screenshots FOR SELECT
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can upload their own screenshots" ON payment_screenshots;
CREATE POLICY "Users can upload their own screenshots"
ON payment_screenshots FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- 9. FUNCTIONS
-- ============================================================================

-- Function to update chat last message
CREATE OR REPLACE FUNCTION update_chat_last_message()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE chats
  SET 
    last_message = NEW.message,
    last_message_at = NEW.created_at,
    updated_at = NOW()
  WHERE id = NEW.chat_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updating chat last message
DROP TRIGGER IF EXISTS trigger_update_chat_last_message ON chat_messages;
CREATE TRIGGER trigger_update_chat_last_message
AFTER INSERT ON chat_messages
FOR EACH ROW
EXECUTE FUNCTION update_chat_last_message();

-- Function to increment ad views
CREATE OR REPLACE FUNCTION increment_ad_views(ad_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE home_ads
  SET views = views + 1
  WHERE id = ad_id;
END;
$$ LANGUAGE plpgsql;

-- Function to increment ad clicks
CREATE OR REPLACE FUNCTION increment_ad_clicks(ad_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE home_ads
  SET clicks = clicks + 1
  WHERE id = ad_id;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 10. VERIFICATION QUERIES
-- ============================================================================

-- Check new tables created
SELECT 
  table_name,
  CASE 
    WHEN table_name IN ('chats', 'chat_messages', 'home_ads', 'payment_screenshots') 
    THEN '✅ NEW TABLE'
    ELSE '✅ EXISTING'
  END as status
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('chats', 'chat_messages', 'home_ads', 'payment_screenshots', 'listings', 'marketplace_items', 'bookings')
ORDER BY table_name;

-- Check columns added to marketplace_items
SELECT 
  column_name, 
  data_type,
  column_default
FROM information_schema.columns 
WHERE table_name = 'marketplace_items' 
AND column_name LIKE 'payment%';

-- Check columns added to bookings
SELECT 
  column_name, 
  data_type
FROM information_schema.columns 
WHERE table_name = 'bookings' 
AND column_name IN ('payment_screenshot', 'payment_method', 'screenshot_verified');

-- Check columns added to listings
SELECT 
  column_name, 
  data_type
FROM information_schema.columns 
WHERE table_name = 'listings' 
AND column_name IN ('total_rooms', 'available_rooms');

-- Check policies
SELECT 
  schemaname,
  tablename,
  policyname,
  cmd
FROM pg_policies
WHERE tablename IN ('chats', 'chat_messages', 'home_ads', 'payment_screenshots')
ORDER BY tablename, policyname;

-- Check functions
SELECT 
  routine_name,
  routine_type
FROM information_schema.routines
WHERE routine_schema = 'public'
AND routine_name IN ('update_chat_last_message', 'increment_ad_views', 'increment_ad_clicks', 'restore_room_on_cancel')
ORDER BY routine_name;

-- Check triggers
SELECT 
  trigger_name,
  event_object_table,
  action_timing,
  event_manipulation
FROM information_schema.triggers
WHERE trigger_schema = 'public'
AND trigger_name IN ('trigger_update_chat_last_message', 'trigger_restore_room_on_cancel')
ORDER BY trigger_name;

-- ============================================================================
-- 11. SAMPLE DATA (OPTIONAL - FOR TESTING)
-- ============================================================================

-- Uncomment to insert sample data for testing

/*
-- Sample home ad (replace user_id with actual user ID)
INSERT INTO home_ads (
  user_id,
  title,
  description,
  media_url,
  media_type,
  status,
  payment_status,
  payment_amount,
  expires_at
) VALUES (
  'YOUR_USER_ID_HERE',
  'Sample Advertisement',
  'This is a test advertisement',
  'https://via.placeholder.com/800x400',
  'image',
  'pending',
  'unpaid',
  15.00,
  NOW() + INTERVAL '30 days'
);
*/

-- ============================================================================
-- 12. FINAL SUMMARY
-- ============================================================================

DO $$ 
BEGIN
  RAISE NOTICE '============================================';
  RAISE NOTICE 'DATABASE MIGRATION COMPLETE!';
  RAISE NOTICE '============================================';
  RAISE NOTICE '';
  RAISE NOTICE '✅ Tables Created:';
  RAISE NOTICE '   - chats';
  RAISE NOTICE '   - chat_messages';
  RAISE NOTICE '   - home_ads';
  RAISE NOTICE '   - payment_screenshots';
  RAISE NOTICE '';
  RAISE NOTICE '✅ Tables Updated:';
  RAISE NOTICE '   - listings (room availability + Ndola)';
  RAISE NOTICE '   - marketplace_items (payment fields)';
  RAISE NOTICE '   - bookings (screenshot fields)';
  RAISE NOTICE '';
  RAISE NOTICE '✅ Features Enabled:';
  RAISE NOTICE '   - Real-time chat system';
  RAISE NOTICE '   - Home advertising';
  RAISE NOTICE '   - Payment screenshot upload';
  RAISE NOTICE '   - Room availability tracking';
  RAISE NOTICE '   - Ndola campus option';
  RAISE NOTICE '';
  RAISE NOTICE '✅ Security:';
  RAISE NOTICE '   - Row Level Security policies applied';
  RAISE NOTICE '   - User data protected';
  RAISE NOTICE '';
  RAISE NOTICE '🎉 Your database is ready!';
  RAISE NOTICE '============================================';
END $$;

-- ============================================================================
-- DONE! All features are now enabled in your database.
-- ============================================================================
