-- ============================================
-- VERIFY PUSH NOTIFICATIONS & CALLS SETUP
-- Run this in Supabase SQL Editor to ensure
-- all required functions exist
-- ============================================

-- ============================================
-- PUSH NOTIFICATION FUNCTIONS
-- ============================================

-- Function to update user push token (supports FCM and Expo)
CREATE OR REPLACE FUNCTION public.update_user_push_token(
  user_uuid UUID,
  token TEXT,
  device_data JSONB DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Deactivate old tokens for this user
  UPDATE user_push_tokens
  SET active = false
  WHERE user_id = user_uuid AND push_token != token;
  
  -- Upsert the new token
  INSERT INTO user_push_tokens (user_id, push_token, device_info, active, last_used_at)
  VALUES (user_uuid, token, COALESCE(device_data, '{}'::jsonb), true, NOW())
  ON CONFLICT (push_token) 
  DO UPDATE SET 
    user_id = user_uuid,
    device_info = COALESCE(device_data, user_push_tokens.device_info),
    active = true,
    last_used_at = NOW();
  
  -- Also update users table for backward compatibility
  UPDATE users SET push_token = token WHERE id = user_uuid;
  
  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RETURN FALSE;
END;
$$;

-- Function to get user push token
CREATE OR REPLACE FUNCTION public.get_user_push_token(user_uuid UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_token TEXT;
BEGIN
  -- Try user_push_tokens first
  SELECT push_token INTO v_token
  FROM user_push_tokens
  WHERE user_id = user_uuid AND active = true
  ORDER BY last_used_at DESC
  LIMIT 1;
  
  IF v_token IS NOT NULL THEN
    RETURN v_token;
  END IF;
  
  -- Fallback to users table
  SELECT push_token INTO v_token
  FROM users
  WHERE id = user_uuid;
  
  RETURN v_token;
END;
$$;

-- Function to remove user push token
CREATE OR REPLACE FUNCTION public.remove_user_push_token(user_uuid UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE user_push_tokens SET active = false WHERE user_id = user_uuid;
  UPDATE users SET push_token = NULL WHERE id = user_uuid;
  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RETURN FALSE;
END;
$$;

-- Function to create notification with push
CREATE OR REPLACE FUNCTION public.create_notification(
  p_user_id UUID,
  p_type TEXT,
  p_title TEXT,
  p_message TEXT,
  p_data JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_notification_id UUID;
BEGIN
  INSERT INTO notifications (user_id, type, title, message, data, read, created_at)
  VALUES (p_user_id, p_type, p_title, p_message, p_data, false, NOW())
  RETURNING id INTO v_notification_id;
  
  RETURN v_notification_id;
END;
$$;

-- Function to get unread notification count
CREATE OR REPLACE FUNCTION public.get_unread_notification_count(user_uuid UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM notifications
  WHERE user_id = user_uuid AND read = false;
  
  RETURN COALESCE(v_count, 0);
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.update_user_push_token(UUID, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_user_push_token(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_user_push_token(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_notification(UUID, TEXT, TEXT, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_unread_notification_count(UUID) TO authenticated;

-- ============================================
-- ENSURE user_push_tokens TABLE EXISTS
-- ============================================

CREATE TABLE IF NOT EXISTS public.user_push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  push_token TEXT NOT NULL,
  device_info JSONB DEFAULT '{}',
  active BOOLEAN DEFAULT true,
  last_used_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(push_token)
);

CREATE INDEX IF NOT EXISTS idx_user_push_tokens_user ON public.user_push_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_active ON public.user_push_tokens(active);

ALTER TABLE public.user_push_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their push tokens" ON public.user_push_tokens;
CREATE POLICY "Users can manage their push tokens"
  ON public.user_push_tokens FOR ALL
  USING (auth.uid() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_push_tokens TO authenticated;

-- ============================================
-- ENSURE push_notification_logs TABLE EXISTS
-- ============================================

CREATE TABLE IF NOT EXISTS public.push_notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  push_token TEXT,
  title TEXT,
  body TEXT,
  data JSONB DEFAULT '{}',
  status TEXT DEFAULT 'pending',
  error_message TEXT,
  receipt_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_logs_user ON public.push_notification_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_push_logs_created ON public.push_notification_logs(created_at DESC);

ALTER TABLE public.push_notification_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view their push logs" ON public.push_notification_logs;
CREATE POLICY "Users can view their push logs"
  ON public.push_notification_logs FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Service can insert push logs" ON public.push_notification_logs;
CREATE POLICY "Service can insert push logs"
  ON public.push_notification_logs FOR INSERT
  WITH CHECK (true);

GRANT SELECT, INSERT ON public.push_notification_logs TO authenticated;

-- ============================================
-- VERIFICATION
-- ============================================

SELECT 'Push Notification Functions:' as status;
SELECT routine_name FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name IN (
  'update_user_push_token', 
  'get_user_push_token', 
  'remove_user_push_token',
  'create_notification',
  'get_unread_notification_count'
);

SELECT 'Call Functions:' as status;
SELECT routine_name FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name IN (
  'create_call', 
  'answer_call', 
  'end_call',
  'decline_call',
  'get_active_call',
  'get_call_history'
);

SELECT 'Tables:' as status;
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN (
  'user_push_tokens', 
  'push_notification_logs',
  'call_sessions',
  'call_logs',
  'notifications'
);

SELECT '✅ Push Notifications & Calls Verification Complete!' as result;
