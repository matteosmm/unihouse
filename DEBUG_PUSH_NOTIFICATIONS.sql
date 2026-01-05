-- DEBUG PUSH NOTIFICATIONS
-- Run these queries in Supabase SQL Editor to diagnose push notification issues

-- 1. Check if users have push tokens
SELECT 
  id,
  full_name,
  email,
  role,
  push_token,
  created_at
FROM users
WHERE push_token IS NOT NULL
ORDER BY created_at DESC
LIMIT 10;

-- 2. Check user_push_tokens table (if exists)
SELECT 
  upt.user_id,
  u.full_name,
  upt.push_token,
  upt.active,
  upt.device_info,
  upt.last_used_at
FROM user_push_tokens upt
JOIN users u ON u.id = upt.user_id
WHERE upt.active = true
ORDER BY upt.last_used_at DESC
LIMIT 10;

-- 3. Check push notification logs (if table exists)
SELECT 
  pnl.user_id,
  u.full_name,
  pnl.title,
  pnl.body,
  pnl.status,
  pnl.error_message,
  pnl.created_at
FROM push_notification_logs pnl
JOIN users u ON u.id = pnl.user_id
ORDER BY pnl.created_at DESC
LIMIT 20;

-- 4. Check if get_user_push_token function exists and works
SELECT public.get_user_push_token('YOUR_USER_ID_HERE'::uuid);

-- 5. Check admin users (who should receive new user notifications)
SELECT id, full_name, email, push_token
FROM users
WHERE role = 'admin';

-- 6. Check recent notifications
SELECT 
  n.id,
  n.user_id,
  u.full_name,
  n.type,
  n.title,
  n.message,
  n.read,
  n.created_at
FROM notifications n
JOIN users u ON u.id = n.user_id
ORDER BY n.created_at DESC
LIMIT 20;

-- ============================================
-- FIXES IF NEEDED
-- ============================================

-- Create push_notification_logs table if not exists
CREATE TABLE IF NOT EXISTS public.push_notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  push_token TEXT,
  title TEXT,
  body TEXT,
  data JSONB DEFAULT '{}',
  status TEXT DEFAULT 'pending',
  error_message TEXT,
  receipt_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create user_push_tokens table if not exists
CREATE TABLE IF NOT EXISTS public.user_push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  push_token TEXT NOT NULL UNIQUE,
  device_info JSONB DEFAULT '{}',
  active BOOLEAN DEFAULT true,
  last_used_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_push_tokens_user_id ON public.user_push_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_active ON public.user_push_tokens(active);

-- Enable RLS
ALTER TABLE public.user_push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_notification_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
DROP POLICY IF EXISTS "Users can manage own push tokens" ON public.user_push_tokens;
CREATE POLICY "Users can manage own push tokens"
  ON public.user_push_tokens FOR ALL
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own push logs" ON public.push_notification_logs;
CREATE POLICY "Users can view own push logs"
  ON public.push_notification_logs FOR SELECT
  USING (auth.uid() = user_id);

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_push_tokens TO authenticated;
GRANT SELECT, INSERT ON public.push_notification_logs TO authenticated;

-- Create/Update get_user_push_token function
CREATE OR REPLACE FUNCTION public.get_user_push_token(user_uuid UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  token TEXT;
BEGIN
  -- Try user_push_tokens first
  SELECT push_token INTO token
  FROM user_push_tokens 
  WHERE user_id = user_uuid AND active = true 
  ORDER BY last_used_at DESC 
  LIMIT 1;
  
  IF token IS NOT NULL THEN
    RETURN token;
  END IF;
  
  -- Fallback to users.push_token
  SELECT push_token INTO token
  FROM users
  WHERE id = user_uuid;
  
  RETURN token;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_user_push_token(UUID) TO authenticated, anon;

-- Create update_user_push_token function
CREATE OR REPLACE FUNCTION public.update_user_push_token(
  user_uuid UUID,
  token TEXT,
  device_data JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Deactivate old tokens for this user
  UPDATE user_push_tokens
  SET active = false
  WHERE user_id = user_uuid AND active = true;
  
  -- Insert or update the new token
  INSERT INTO user_push_tokens (user_id, push_token, device_info, active, last_used_at)
  VALUES (user_uuid, token, device_data, true, NOW())
  ON CONFLICT (push_token) 
  DO UPDATE SET 
    user_id = user_uuid,
    device_info = device_data,
    active = true,
    last_used_at = NOW();
  
  -- Also update users.push_token for backward compatibility
  UPDATE users
  SET push_token = token
  WHERE id = user_uuid;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_user_push_token(UUID, TEXT, JSONB) TO authenticated;

-- Create remove_user_push_token function
CREATE OR REPLACE FUNCTION public.remove_user_push_token(user_uuid UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE user_push_tokens
  SET active = false
  WHERE user_id = user_uuid;
  
  UPDATE users
  SET push_token = NULL
  WHERE id = user_uuid;
END;
$$;

GRANT EXECUTE ON FUNCTION public.remove_user_push_token(UUID) TO authenticated;
