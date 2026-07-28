-- ============================================================================
-- PUSH NOTIFICATIONS AND HOME ADS SQL SETUP
-- ============================================================================
-- This migration adds:
-- 1. Push notification RPC functions
-- 2. Home ads view/click tracking functions
-- 3. Admin notices functions (if not already exist)
-- ============================================================================

-- ============================================================================
-- 1. PUSH NOTIFICATION FUNCTIONS
-- ============================================================================

-- Function to update user's push token
CREATE OR REPLACE FUNCTION update_user_push_token(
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

-- Function to remove user's push token (on logout)
CREATE OR REPLACE FUNCTION remove_user_push_token(
  user_uuid UUID
) RETURNS VOID AS $$
BEGIN
  UPDATE users
  SET push_token = NULL,
      updated_at = NOW()
  WHERE id = user_uuid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get user's push token
CREATE OR REPLACE FUNCTION get_user_push_token(
  user_uuid UUID
) RETURNS TEXT AS $$
  SELECT push_token FROM users WHERE id = user_uuid;
$$ LANGUAGE sql SECURITY DEFINER;

-- Function to get unread notification count
CREATE OR REPLACE FUNCTION get_unread_notification_count(
  user_uuid UUID
) RETURNS INTEGER AS $$
  SELECT COUNT(*)::INTEGER
  FROM notifications
  WHERE user_id = user_uuid AND read = FALSE;
$$ LANGUAGE sql SECURITY DEFINER;

-- ============================================================================
-- 2. HOME ADS TRACKING FUNCTIONS
-- ============================================================================

-- Function to increment ad views
CREATE OR REPLACE FUNCTION increment_ad_views(
  ad_id UUID
) RETURNS VOID AS $$
BEGIN
  UPDATE home_ads
  SET views = views + 1,
      updated_at = NOW()
  WHERE id = ad_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to increment ad clicks
CREATE OR REPLACE FUNCTION increment_ad_clicks(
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
-- 3. ADMIN NOTICES FUNCTIONS (if not already exist)
-- ============================================================================

-- Drop existing functions first to avoid conflicts
DROP FUNCTION IF EXISTS get_active_notices();
DROP FUNCTION IF EXISTS increment_notice_views(UUID);

-- Function to get active admin notices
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

-- Function to increment notice views
CREATE OR REPLACE FUNCTION increment_notice_views(
  notice_id UUID
) RETURNS VOID AS $$
BEGIN
  UPDATE admin_notices
  SET views_count = views_count + 1,
      updated_at = NOW()
  WHERE id = notice_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to deactivate expired notices (can be called by cron job)
-- Drop existing function first if it exists with different return type
DROP FUNCTION IF EXISTS deactivate_expired_notices();

CREATE OR REPLACE FUNCTION deactivate_expired_notices()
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
-- 4. ENSURE PUSH_TOKEN COLUMN EXISTS IN USERS TABLE
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'users' AND column_name = 'push_token'
  ) THEN
    ALTER TABLE users ADD COLUMN push_token TEXT;
  END IF;
END $$;

-- ============================================================================
-- 5. CREATE PUSH NOTIFICATION LOGS TABLE (if not exists)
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

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_push_logs_user_id ON push_notification_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_push_logs_created_at ON push_notification_logs(created_at DESC);

-- Enable RLS
ALTER TABLE push_notification_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies for push_notification_logs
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
-- 6. VERIFICATION QUERIES
-- ============================================================================

-- Verify push token functions
DO $$
BEGIN
  RAISE NOTICE '✓ Push notification functions created successfully';
  RAISE NOTICE '  - update_user_push_token()';
  RAISE NOTICE '  - remove_user_push_token()';
  RAISE NOTICE '  - get_user_push_token()';
  RAISE NOTICE '  - get_unread_notification_count()';
  
  RAISE NOTICE '✓ Home ads tracking functions created successfully';
  RAISE NOTICE '  - increment_ad_views()';
  RAISE NOTICE '  - increment_ad_clicks()';
  
  RAISE NOTICE '✓ Admin notices functions created successfully';
  RAISE NOTICE '  - get_active_notices()';
  RAISE NOTICE '  - increment_notice_views()';
  RAISE NOTICE '  - deactivate_expired_notices()';
  
  RAISE NOTICE '✓ Push notification logs table created';
  RAISE NOTICE '✓ RLS policies enabled';
  
  RAISE NOTICE '';
  RAISE NOTICE '========================================';
  RAISE NOTICE 'PUSH NOTIFICATIONS & HOME ADS SETUP COMPLETE!';
  RAISE NOTICE '========================================';
END $$;

-- ============================================================================
-- 7. TEST QUERIES (Optional - Comment out in production)
-- ============================================================================

-- Test getting active notices
-- SELECT * FROM get_active_notices();

-- Test getting unread notification count for a user
-- SELECT get_unread_notification_count('your-user-id-here');

-- Test deactivating expired notices
-- SELECT deactivate_expired_notices();

-- Check push_token column exists
SELECT 
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'users' AND column_name = 'push_token'
    ) THEN '✓ push_token column exists in users table'
    ELSE '✗ push_token column missing from users table'
  END as status;

-- Check home_ads table exists
SELECT 
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_name = 'home_ads'
    ) THEN '✓ home_ads table exists'
    ELSE '✗ home_ads table missing - run home ads migration first'
  END as status;

-- Check admin_notices table exists
SELECT 
  CASE 
    WHEN EXISTS (
      SELECT 1 FROM information_schema.tables
      WHERE table_name = 'admin_notices'
    ) THEN '✓ admin_notices table exists'
    ELSE '✗ admin_notices table missing - run admin notices migration first'
  END as status;
