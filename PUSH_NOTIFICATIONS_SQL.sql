-- ============================================================================
-- PUSH NOTIFICATIONS SYSTEM - DATABASE SCHEMA
-- Store push tokens and enable notifications when app is closed
-- ============================================================================

-- 1. ADD PUSH TOKEN COLUMN TO USERS TABLE
-- ============================================================================

ALTER TABLE users 
ADD COLUMN IF NOT EXISTS push_token TEXT,
ADD COLUMN IF NOT EXISTS push_token_updated_at TIMESTAMP WITH TIME ZONE;

-- Create index for push token lookups
CREATE INDEX IF NOT EXISTS idx_users_push_token ON users(push_token) WHERE push_token IS NOT NULL;

-- ============================================================================
-- 2. PUSH NOTIFICATION LOGS TABLE (Optional - for tracking)
-- ============================================================================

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

-- Indexes for push logs
CREATE INDEX IF NOT EXISTS idx_push_logs_user ON push_notification_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_push_logs_notification ON push_notification_logs(notification_id);
CREATE INDEX IF NOT EXISTS idx_push_logs_status ON push_notification_logs(status);
CREATE INDEX IF NOT EXISTS idx_push_logs_sent ON push_notification_logs(sent_at DESC);

-- ============================================================================
-- 3. RLS POLICIES FOR PUSH LOGS
-- ============================================================================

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
-- 4. HELPER FUNCTIONS
-- ============================================================================

-- Function to update user push token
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

-- Function to get active push tokens for a user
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

-- Function to remove push token (on logout)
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

-- Function to get all users with push tokens (for broadcast)
CREATE OR REPLACE FUNCTION get_all_push_tokens()
RETURNS TABLE (
  user_id UUID,
  push_token TEXT,
  full_name VARCHAR,
  role VARCHAR
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    u.id,
    u.push_token,
    u.full_name,
    u.role
  FROM users u
  WHERE u.push_token IS NOT NULL;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 5. VERIFICATION QUERIES
-- ============================================================================

-- Check if push_token column exists
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'users' 
AND column_name IN ('push_token', 'push_token_updated_at');

-- Check if push_notification_logs table exists
SELECT table_name
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name = 'push_notification_logs';

-- Check indexes
SELECT indexname
FROM pg_indexes
WHERE tablename IN ('users', 'push_notification_logs')
AND indexname LIKE '%push%';

-- ============================================================================
-- 6. SAMPLE QUERIES
-- ============================================================================

-- Update user push token
-- SELECT update_user_push_token('user_id', 'ExponentPushToken[...]');

-- Get user push token
-- SELECT get_user_push_token('user_id');

-- Remove push token
-- SELECT remove_user_push_token('user_id');

-- Get all users with push tokens
-- SELECT * FROM get_all_push_tokens();

-- Get push notification statistics
-- SELECT 
--   status,
--   COUNT(*) as count
-- FROM push_notification_logs
-- WHERE sent_at > NOW() - INTERVAL '7 days'
-- GROUP BY status;

-- ============================================================================
-- DONE! Push Notification System Database is ready
-- ============================================================================

-- USAGE NOTES:
-- 1. Store user's Expo push token when they log in
-- 2. Update token if it changes
-- 3. Remove token when user logs out
-- 4. Use token to send push notifications via Expo API
-- 5. Log all push notification attempts
-- 6. Track delivery status
