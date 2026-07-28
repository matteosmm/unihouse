-- ============================================================================
-- PUSH NOTIFICATION SYSTEM - DATABASE SCHEMA
-- Stores push tokens and logs for Expo push notifications
-- ============================================================================

-- ============================================================================
-- 1. USER PUSH TOKENS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_push_tokens (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  push_token TEXT NOT NULL UNIQUE,
  device_info JSONB,
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_used_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for user_push_tokens
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_user ON user_push_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_token ON user_push_tokens(push_token);
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_active ON user_push_tokens(active);

-- Enable RLS
ALTER TABLE user_push_tokens ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own tokens" ON user_push_tokens;
DROP POLICY IF EXISTS "Users can insert their own tokens" ON user_push_tokens;
DROP POLICY IF EXISTS "Users can update their own tokens" ON user_push_tokens;
DROP POLICY IF EXISTS "Users can delete their own tokens" ON user_push_tokens;

-- Users can view their own tokens
CREATE POLICY "Users can view their own tokens"
ON user_push_tokens FOR SELECT
USING (auth.uid() = user_id);

-- Users can insert their own tokens
CREATE POLICY "Users can insert their own tokens"
ON user_push_tokens FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Users can update their own tokens
CREATE POLICY "Users can update their own tokens"
ON user_push_tokens FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Users can delete their own tokens
CREATE POLICY "Users can delete their own tokens"
ON user_push_tokens FOR DELETE
USING (auth.uid() = user_id);

-- ============================================================================
-- 2. PUSH NOTIFICATION LOGS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS push_notification_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  push_token TEXT NOT NULL,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  data JSONB,
  status VARCHAR(50) NOT NULL DEFAULT 'pending',
  error_message TEXT,
  expo_receipt_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for push_notification_logs
CREATE INDEX IF NOT EXISTS idx_push_logs_user ON push_notification_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_push_logs_status ON push_notification_logs(status);
CREATE INDEX IF NOT EXISTS idx_push_logs_created ON push_notification_logs(created_at DESC);

-- Enable RLS
ALTER TABLE push_notification_logs ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own logs" ON push_notification_logs;
DROP POLICY IF EXISTS "System can create logs" ON push_notification_logs;

-- Users can view their own logs
CREATE POLICY "Users can view their own logs"
ON push_notification_logs FOR SELECT
USING (auth.uid() = user_id);

-- Authenticated users can create logs
CREATE POLICY "System can create logs"
ON push_notification_logs FOR INSERT
WITH CHECK (auth.role() = 'authenticated');

-- ============================================================================
-- 3. FUNCTIONS AND TRIGGERS
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_user_push_tokens_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
DROP TRIGGER IF EXISTS trigger_update_user_push_tokens_updated_at ON user_push_tokens;
CREATE TRIGGER trigger_update_user_push_tokens_updated_at
BEFORE UPDATE ON user_push_tokens
FOR EACH ROW
EXECUTE FUNCTION update_user_push_tokens_updated_at();

-- Function to update or insert user push token
CREATE OR REPLACE FUNCTION update_user_push_token(
  user_uuid UUID,
  token TEXT,
  device_data JSONB DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.role() NOT IN ('authenticated', 'service_role') THEN
    RAISE EXCEPTION 'insufficient_privilege' USING DETAIL = 'Only authenticated users can register push tokens.';
  END IF;

  IF auth.role() = 'authenticated' AND auth.uid() <> user_uuid THEN
    RAISE EXCEPTION 'insufficient_privilege' USING DETAIL = 'Users can only register push tokens for themselves.';
  END IF;

  -- Deactivate all existing tokens for this user
  UPDATE user_push_tokens
  SET active = FALSE
  WHERE user_id = user_uuid;
  
  -- Insert or update the new token
  INSERT INTO user_push_tokens (user_id, push_token, device_info, active)
  VALUES (user_uuid, token, device_data, TRUE)
  ON CONFLICT (push_token) 
  DO UPDATE SET
    active = TRUE,
    device_info = COALESCE(device_data, user_push_tokens.device_info),
    last_used_at = NOW(),
    updated_at = NOW();
END;
$$;

-- Function to remove user push token
CREATE OR REPLACE FUNCTION remove_user_push_token(user_uuid UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.role() NOT IN ('authenticated', 'service_role') THEN
    RAISE EXCEPTION 'insufficient_privilege' USING DETAIL = 'Only authenticated users can remove push tokens.';
  END IF;

  IF auth.role() = 'authenticated' AND auth.uid() <> user_uuid THEN
    RAISE EXCEPTION 'insufficient_privilege' USING DETAIL = 'Users can only remove their own push tokens.';
  END IF;

  UPDATE user_push_tokens
  SET active = FALSE
  WHERE user_id = user_uuid;
END;
$$;

-- Function to get user push token
CREATE OR REPLACE FUNCTION get_user_push_token(user_uuid UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  token TEXT;
BEGIN
  IF auth.role() NOT IN ('authenticated', 'service_role') THEN
    RAISE EXCEPTION 'insufficient_privilege' USING DETAIL = 'Only authenticated users can request push tokens.';
  END IF;

  SELECT push_token
  INTO token
  FROM user_push_tokens
  WHERE user_id = user_uuid
  AND active = TRUE
  ORDER BY last_used_at DESC
  LIMIT 1;
  
  RETURN token;
END;
$$;

-- Function to get all active push tokens for multiple users
CREATE OR REPLACE FUNCTION get_users_push_tokens(user_uuids UUID[])
RETURNS TABLE (
  user_id UUID,
  push_token TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.role() NOT IN ('authenticated', 'service_role') THEN
    RAISE EXCEPTION 'insufficient_privilege' USING DETAIL = 'Only authenticated users can request push tokens.';
  END IF;

  RETURN QUERY
  SELECT DISTINCT ON (upt.user_id)
    upt.user_id,
    upt.push_token
  FROM user_push_tokens upt
  WHERE upt.user_id = ANY(user_uuids)
  AND upt.active = TRUE
  ORDER BY upt.user_id, upt.last_used_at DESC;
END;
$$;

-- Function to clean up old inactive tokens (older than 90 days)
CREATE OR REPLACE FUNCTION cleanup_old_push_tokens()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.role() NOT IN ('service_role', 'authenticated') THEN
    RAISE EXCEPTION 'insufficient_privilege' USING DETAIL = 'Unauthorized cleanup request.';
  END IF;

  DELETE FROM user_push_tokens
  WHERE active = FALSE
  AND updated_at < NOW() - INTERVAL '90 days';
END;
$$;

-- Function to get push notification statistics
CREATE OR REPLACE FUNCTION get_push_notification_stats(user_uuid UUID)
RETURNS TABLE (
  total_sent INTEGER,
  total_failed INTEGER,
  total_success INTEGER,
  last_sent_at TIMESTAMP WITH TIME ZONE
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF auth.role() NOT IN ('authenticated', 'service_role') THEN
    RAISE EXCEPTION 'insufficient_privilege' USING DETAIL = 'Only authenticated users can view notification stats.';
  END IF;

  IF auth.role() = 'authenticated' AND auth.uid() <> user_uuid THEN
    RAISE EXCEPTION 'insufficient_privilege' USING DETAIL = 'Users can only access their own notification stats.';
  END IF;

  RETURN QUERY
  SELECT 
    COUNT(*)::INTEGER as total_sent,
    COUNT(CASE WHEN status = 'failed' THEN 1 END)::INTEGER as total_failed,
    COUNT(CASE WHEN status = 'sent' THEN 1 END)::INTEGER as total_success,
    MAX(created_at) as last_sent_at
  FROM push_notification_logs
  WHERE user_id = user_uuid;
END;
$$;

-- ============================================================================
-- 4. VERIFICATION QUERIES
-- ============================================================================

-- Check if tables were created
SELECT 
  table_name,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = t.table_name) as column_count
FROM information_schema.tables t
WHERE table_schema = 'public' 
AND table_name IN ('user_push_tokens', 'push_notification_logs')
ORDER BY table_name;

-- Check RLS status
SELECT 
  tablename,
  CASE WHEN rowsecurity THEN 'RLS Enabled ✓' ELSE 'RLS Disabled ✗' END as rls_status
FROM pg_tables
WHERE tablename IN ('user_push_tokens', 'push_notification_logs')
ORDER BY tablename;

-- Check indexes
SELECT 
  tablename,
  indexname
FROM pg_indexes
WHERE tablename IN ('user_push_tokens', 'push_notification_logs')
ORDER BY tablename, indexname;

-- ============================================================================
-- 5. SAMPLE QUERIES FOR TESTING
-- ============================================================================

-- Register a push token for a user
-- SELECT update_user_push_token(
--   'user_id'::UUID,
--   'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]',
--   '{"platform": "ios", "model": "iPhone 13"}'::JSONB
-- );

-- Get user's active push token
-- SELECT get_user_push_token('user_id'::UUID);

-- Get push tokens for multiple users
-- SELECT * FROM get_users_push_tokens(ARRAY['user_id_1'::UUID, 'user_id_2'::UUID]);

-- Remove user's push token (on logout)
-- SELECT remove_user_push_token('user_id'::UUID);

-- Get push notification statistics
-- SELECT * FROM get_push_notification_stats('user_id'::UUID);

-- Clean up old tokens
-- SELECT cleanup_old_push_tokens();

-- View all active tokens
-- SELECT user_id, push_token, device_info, last_used_at
-- FROM user_push_tokens
-- WHERE active = TRUE
-- ORDER BY last_used_at DESC;

-- View recent push notification logs
-- SELECT user_id, title, status, created_at
-- FROM push_notification_logs
-- ORDER BY created_at DESC
-- LIMIT 50;

-- ============================================================================
-- DONE! Push Notification System is ready
-- ============================================================================

-- USAGE NOTES:
-- 1. Users register their Expo push token when they log in
-- 2. Tokens are stored in user_push_tokens table
-- 3. Only one active token per user (latest is used)
-- 4. Push notifications are sent via Expo Push API
-- 5. All sends are logged in push_notification_logs
-- 6. Old inactive tokens are cleaned up automatically
-- 7. RLS ensures users can only see their own data
