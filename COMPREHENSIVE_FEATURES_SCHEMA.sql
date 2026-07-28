-- ============================================================================
-- COMPREHENSIVE FEATURES DATABASE SCHEMA
-- Chat System, Home Ads, Payment Screenshots, Marketplace Payments
-- ============================================================================

-- 1. CHAT SYSTEM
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
-- 2. HOME ADVERTISING SYSTEM
-- ============================================================================

CREATE TABLE IF NOT EXISTS home_ads (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT,
  media_url TEXT NOT NULL, -- Image or video URL
  media_type VARCHAR(20) DEFAULT 'image', -- 'image' or 'video'
  link_url TEXT, -- Optional external link
  status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
  payment_status VARCHAR(20) DEFAULT 'unpaid', -- 'unpaid', 'paid', 'verified'
  payment_reference VARCHAR(100),
  payment_screenshot TEXT, -- Screenshot of payment proof
  payment_amount DECIMAL(10, 2) DEFAULT 15.00,
  views INTEGER DEFAULT 0,
  clicks INTEGER DEFAULT 0,
  admin_notes TEXT,
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  expires_at TIMESTAMP WITH TIME ZONE, -- Ad expiry date
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for home ads
CREATE INDEX IF NOT EXISTS idx_home_ads_user ON home_ads(user_id);
CREATE INDEX IF NOT EXISTS idx_home_ads_status ON home_ads(status);
CREATE INDEX IF NOT EXISTS idx_home_ads_payment ON home_ads(payment_status);
CREATE INDEX IF NOT EXISTS idx_home_ads_approved ON home_ads(status, approved_at DESC);

-- ============================================================================
-- 3. PAYMENT SCREENSHOTS
-- ============================================================================

CREATE TABLE IF NOT EXISTS payment_screenshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  reference_type VARCHAR(50) NOT NULL, -- 'booking', 'marketplace', 'home_ad'
  reference_id UUID NOT NULL, -- ID of booking/marketplace_item/home_ad
  amount DECIMAL(10, 2) NOT NULL,
  screenshot_url TEXT NOT NULL,
  payment_method VARCHAR(50), -- 'MTN Money', 'Airtel Money', 'Bank Transfer'
  transaction_id VARCHAR(100),
  status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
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
-- 4. UPDATE MARKETPLACE_ITEMS TABLE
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
-- 5. UPDATE BOOKINGS TABLE (for screenshot payments)
-- ============================================================================

ALTER TABLE bookings
ADD COLUMN IF NOT EXISTS payment_screenshot TEXT,
ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50),
ADD COLUMN IF NOT EXISTS screenshot_verified BOOLEAN DEFAULT FALSE;

-- ============================================================================
-- 6. RLS POLICIES
-- ============================================================================

-- Chat policies
ALTER TABLE chats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own chats"
ON chats FOR SELECT
USING (auth.uid() = buyer_id OR auth.uid() = seller_id);

CREATE POLICY "Users can create chats"
ON chats FOR INSERT
WITH CHECK (auth.uid() = buyer_id);

-- Chat messages policies
ALTER TABLE chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view messages in their chats"
ON chat_messages FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM chats
    WHERE chats.id = chat_messages.chat_id
    AND (chats.buyer_id = auth.uid() OR chats.seller_id = auth.uid())
  )
);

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

CREATE POLICY "Users can view approved ads"
ON home_ads FOR SELECT
USING (status = 'approved' OR user_id = auth.uid());

CREATE POLICY "Users can create their own ads"
ON home_ads FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own ads"
ON home_ads FOR UPDATE
USING (auth.uid() = user_id);

-- Payment screenshots policies
ALTER TABLE payment_screenshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own screenshots"
ON payment_screenshots FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can upload their own screenshots"
ON payment_screenshots FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- 7. FUNCTIONS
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
-- 8. VERIFICATION QUERIES
-- ============================================================================

-- Check tables created
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('chats', 'chat_messages', 'home_ads', 'payment_screenshots')
ORDER BY table_name;

-- Check columns added to marketplace_items
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'marketplace_items' 
AND column_name LIKE 'payment%';

-- Check policies
SELECT tablename, policyname, cmd
FROM pg_policies
WHERE tablename IN ('chats', 'chat_messages', 'home_ads', 'payment_screenshots')
ORDER BY tablename, policyname;

-- ============================================================================
-- DONE! All tables and features are ready
-- ============================================================================
