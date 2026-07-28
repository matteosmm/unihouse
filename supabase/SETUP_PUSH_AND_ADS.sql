-- ============================================================================
-- PUSH NOTIFICATIONS AND HOME ADS - CLEAN SETUP
-- ============================================================================
-- Run this file to set up all required functions
-- ============================================================================

-- ============================================================================
-- STEP 1: DROP ALL EXISTING FUNCTIONS (Clean slate)
-- ============================================================================

DROP FUNCTION IF EXISTS update_user_push_token(UUID, TEXT);
DROP FUNCTION IF EXISTS remove_user_push_token(UUID);
DROP FUNCTION IF EXISTS get_user_push_token(UUID);
DROP FUNCTION IF EXISTS get_unread_notification_count(UUID);
DROP FUNCTION IF EXISTS increment_ad_views(UUID);
DROP FUNCTION IF EXISTS increment_ad_clicks(UUID);
DROP FUNCTION IF EXISTS get_active_notices();
DROP FUNCTION IF EXISTS increment_notice_views(UUID);
DROP FUNCTION IF EXISTS deactivate_expired_notices();

-- ============================================================================
-- STEP 2: ENSURE REQUIRED COLUMNS EXIST
-- ============================================================================

-- Add push_token column to users table if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'push_token'
  ) THEN
    ALTER TABLE users ADD COLUMN push_token TEXT;
    RAISE NOTICE '✓ Added push_token column to users table';
  ELSE
    RAISE NOTICE '✓ push_token column already exists';
  END IF;
END $$;

-- ============================================================================
-- STEP 3: CREATE PUSH NOTIFICATION FUNCTIONS
-- ============================================================================

-- Update user's push token
CREATE FUNCTION update_user_push_token(
  user_uuid UUID,
  token TEXT
) RETURNS VOID AS $$
BEGIN
  UPDATE users
  SET push_token = token,
      updated_at = NOW()
  WHERE id = user_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Remove user's push token
CREATE FUNCTION remove_user_push_token(
  user_uuid UUID
) RETURNS VOID AS $$
BEGIN
  UPDATE users
  SET push_token = NULL,
      updated_at = NOW()
  WHERE id = user_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Get user's push token
CREATE FUNCTION get_user_push_token(
  user_uuid UUID
) RETURNS TEXT AS $$
  SELECT push_token FROM users WHERE id = user_uuid;
$$ LANGUAGE sql SECURITY DEFINER;

-- Get unread notification count
CREATE FUNCTION get_unread_notification_count(
  user_uuid UUID
) RETURNS INTEGER AS $$
  SELECT COUNT(*)::INTEGER
  FROM notifications
  WHERE user_id = user_uuid AND read = FALSE;
$$ LANGUAGE sql SECURITY DEFINER;

-- ============================================================================
-- STEP 4: CREATE HOME ADS TRACKING FUNCTIONS
-- ============================================================================

-- Increment ad views
CREATE FUNCTION increment_ad_views(
  ad_id UUID
) RETURNS VOID AS $$
BEGIN
  UPDATE home_ads
  SET views = views + 1,
      updated_at = NOW()
  WHERE id = ad_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Increment ad clicks
CREATE FUNCTION increment_ad_clicks(
  ad_id UUID
) RETURNS VOID AS $$
BEGIN
  UPDATE home_ads
  SET clicks = clicks + 1,
      updated_at = NOW()
  WHERE id = ad_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- STEP 5: CREATE ADMIN NOTICES FUNCTIONS
-- ============================================================================

-- Get active admin notices
CREATE FUNCTION get_active_notices()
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
  FROM admin_notices n
  JOIN users u ON n.admin_id = u.id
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

-- Increment notice views
CREATE FUNCTION increment_notice_views(
  notice_id UUID
) RETURNS VOID AS $$
BEGIN
  UPDATE admin_notices
  SET views_count = views_count + 1,
      updated_at = NOW()
  WHERE id = notice_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Deactivate expired notices
CREATE FUNCTION deactivate_expired_notices()
RETURNS INTEGER AS $$
DECLARE
  affected_rows INTEGER;
BEGIN
  UPDATE admin_notices
  SET is_active = FALSE,
      updated_at = NOW()
  WHERE is_active = TRUE
    AND expires_at <= NOW();
  
  GET DIAGNOSTICS affected_rows = ROW_COUNT;
  RETURN affected_rows;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- STEP 6: CREATE PUSH NOTIFICATION LOGS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS push_notification_logs (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES users(id) ON DELETE CASCADE NOT NULL,
  push_token TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  data JSONB DEFAULT '{}'::jsonb,
  status TEXT CHECK (status IN ('sent', 'failed')) DEFAULT 'sent',
  error_message TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_push_logs_user_id ON push_notification_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_push_logs_created_at ON push_notification_logs(created_at DESC);

-- Enable RLS
ALTER TABLE push_notification_logs ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own push logs" ON push_notification_logs;
DROP POLICY IF EXISTS "Admins can view all push logs" ON push_notification_logs;

-- Create RLS policies
CREATE POLICY "Users can view their own push logs"
  ON push_notification_logs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all push logs"
  ON push_notification_logs FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM users
      WHERE users.id = auth.uid()
      AND users.role = 'admin'
    )
  );

-- ============================================================================
-- STEP 7: VERIFICATION
-- ============================================================================

DO $$
BEGIN
  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE '✓ SETUP COMPLETE!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '';
  RAISE NOTICE 'Push Notification Functions:';
  RAISE NOTICE '  ✓ update_user_push_token()';
  RAISE NOTICE '  ✓ remove_user_push_token()';
  RAISE NOTICE '  ✓ get_user_push_token()';
  RAISE NOTICE '  ✓ get_unread_notification_count()';
  RAISE NOTICE '';
  RAISE NOTICE 'Home Ads Functions:';
  RAISE NOTICE '  ✓ increment_ad_views()';
  RAISE NOTICE '  ✓ increment_ad_clicks()';
  RAISE NOTICE '';
  RAISE NOTICE 'Admin Notices Functions:';
  RAISE NOTICE '  ✓ get_active_notices()';
  RAISE NOTICE '  ✓ increment_notice_views()';
  RAISE NOTICE '  ✓ deactivate_expired_notices()';
  RAISE NOTICE '';
  RAISE NOTICE 'Tables:';
  RAISE NOTICE '  ✓ push_notification_logs';
  RAISE NOTICE '  ✓ RLS policies enabled';
  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'You can now use the app!';
  RAISE NOTICE '========================================';
END $$;
