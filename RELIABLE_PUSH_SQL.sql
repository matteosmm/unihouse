-- RELIABLE PUSH NOTIFICATIONS - SERVER-SIDE SETUP
-- This creates database triggers that automatically send push notifications
-- when notifications are inserted into the database.
-- 
-- Run this in Supabase SQL Editor AFTER deploying the Edge Function

-- ============================================
-- STEP 1: Ensure tables exist
-- ============================================

-- Create notifications table if not exists
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  data JSONB DEFAULT '{}',
  read BOOLEAN DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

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

-- Add push_token column to users if not exists
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS push_token TEXT;

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON public.notifications(read);
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_user_id ON public.user_push_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_active ON public.user_push_tokens(active);
CREATE INDEX IF NOT EXISTS idx_push_notification_logs_user_id ON public.push_notification_logs(user_id);

-- Enable RLS
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_notification_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
DROP POLICY IF EXISTS "Users can view own notifications" ON public.notifications;
CREATE POLICY "Users can view own notifications"
  ON public.notifications FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can manage own push tokens" ON public.user_push_tokens;
CREATE POLICY "Users can manage own push tokens"
  ON public.user_push_tokens FOR ALL
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own push logs" ON public.push_notification_logs;
CREATE POLICY "Users can view own push logs"
  ON public.push_notification_logs FOR SELECT
  USING (auth.uid() = user_id);

-- Grant permissions
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_push_tokens TO authenticated;
GRANT SELECT ON public.push_notification_logs TO authenticated;

-- ============================================
-- STEP 2: Create helper functions
-- ============================================

-- Function to get user's push token
CREATE OR REPLACE FUNCTION public.get_user_push_token(user_uuid UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  token TEXT;
BEGIN
  -- Try user_push_tokens first (preferred)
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

-- Function to update user's push token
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

-- Function to remove user's push token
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

-- Function to create notification (used by app)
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
  notification_id UUID;
BEGIN
  INSERT INTO notifications (user_id, type, title, message, data, read, created_at)
  VALUES (p_user_id, p_type, p_title, p_message, p_data, false, NOW())
  RETURNING id INTO notification_id;
  
  RETURN notification_id;
END;
$$;

-- Function to get unread notification count
CREATE OR REPLACE FUNCTION public.get_unread_notification_count(user_uuid UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (
    SELECT COUNT(*)::INTEGER
    FROM notifications
    WHERE user_id = user_uuid AND read = false
  );
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.get_user_push_token(UUID) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.update_user_push_token(UUID, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_user_push_token(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_notification(UUID, TEXT, TEXT, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_unread_notification_count(UUID) TO authenticated;

-- ============================================
-- STEP 3: Create the webhook trigger function
-- ============================================

-- This function calls the Edge Function when a notification is inserted
CREATE OR REPLACE FUNCTION public.handle_new_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  edge_function_url TEXT;
  service_role_key TEXT;
  request_id BIGINT;
BEGIN
  -- Get the Edge Function URL from your Supabase project
  -- Format: https://<project-ref>.supabase.co/functions/v1/send-push-notification
  edge_function_url := current_setting('app.settings.edge_function_url', true);
  service_role_key := current_setting('app.settings.service_role_key', true);
  
  -- If settings not configured, try to use pg_net extension directly
  IF edge_function_url IS NULL OR edge_function_url = '' THEN
    -- Log that we couldn't send (settings not configured)
    INSERT INTO push_notification_logs (user_id, title, body, data, status, error_message)
    VALUES (NEW.user_id, NEW.title, NEW.message, NEW.data, 'pending', 'Edge function URL not configured');
    RETURN NEW;
  END IF;

  -- Use pg_net to make HTTP request to Edge Function
  SELECT net.http_post(
    url := edge_function_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || service_role_key
    ),
    body := jsonb_build_object(
      'record', jsonb_build_object(
        'id', NEW.id,
        'user_id', NEW.user_id,
        'type', NEW.type,
        'title', NEW.title,
        'message', NEW.message,
        'data', NEW.data
      )
    )
  ) INTO request_id;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log error but don't fail the insert
    INSERT INTO push_notification_logs (user_id, title, body, data, status, error_message)
    VALUES (NEW.user_id, NEW.title, NEW.message, NEW.data, 'failed', SQLERRM);
    RETURN NEW;
END;
$$;

-- ============================================
-- STEP 4: Create the trigger
-- ============================================

-- Drop existing trigger if exists
DROP TRIGGER IF EXISTS on_notification_created ON public.notifications;

-- Create trigger that fires on new notification
CREATE TRIGGER on_notification_created
  AFTER INSERT ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_notification();

-- ============================================
-- STEP 5: Alternative - Direct Push Function
-- ============================================

-- This function can be called directly to send push notifications
-- without relying on Edge Functions (uses Expo API directly via pg_net)
CREATE OR REPLACE FUNCTION public.send_push_notification_direct(
  p_user_id UUID,
  p_title TEXT,
  p_body TEXT,
  p_data JSONB DEFAULT '{}'::jsonb
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  push_token TEXT;
  request_id BIGINT;
  expo_message JSONB;
BEGIN
  -- Get user's push token
  SELECT public.get_user_push_token(p_user_id) INTO push_token;
  
  IF push_token IS NULL THEN
    INSERT INTO push_notification_logs (user_id, title, body, data, status, error_message)
    VALUES (p_user_id, p_title, p_body, p_data, 'failed', 'No push token found');
    RETURN FALSE;
  END IF;
  
  -- Validate token format
  IF NOT (push_token LIKE 'ExponentPushToken[%' OR push_token LIKE 'ExpoPushToken[%') THEN
    INSERT INTO push_notification_logs (user_id, push_token, title, body, data, status, error_message)
    VALUES (p_user_id, push_token, p_title, p_body, p_data, 'failed', 'Invalid token format');
    RETURN FALSE;
  END IF;
  
  -- Build Expo message
  expo_message := jsonb_build_object(
    'to', push_token,
    'sound', 'default',
    'title', p_title,
    'body', p_body,
    'data', p_data,
    'priority', 'high',
    'channelId', 'default'
  );
  
  -- Send via pg_net (requires pg_net extension enabled)
  BEGIN
    SELECT net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb,
      body := expo_message
    ) INTO request_id;
    
    -- Log success (actual delivery status checked later)
    INSERT INTO push_notification_logs (user_id, push_token, title, body, data, status)
    VALUES (p_user_id, push_token, p_title, p_body, p_data, 'sent');
    
    RETURN TRUE;
  EXCEPTION
    WHEN OTHERS THEN
      INSERT INTO push_notification_logs (user_id, push_token, title, body, data, status, error_message)
      VALUES (p_user_id, push_token, p_title, p_body, p_data, 'failed', SQLERRM);
      RETURN FALSE;
  END;
END;
$$;

GRANT EXECUTE ON FUNCTION public.send_push_notification_direct(UUID, TEXT, TEXT, JSONB) TO authenticated;

-- ============================================
-- STEP 6: Enable pg_net extension (if not already)
-- ============================================

-- This extension allows making HTTP requests from PostgreSQL
-- Run this if you get errors about net.http_post
CREATE EXTENSION IF NOT EXISTS pg_net;

-- ============================================
-- STEP 7: Configure Edge Function URL (IMPORTANT!)
-- ============================================

-- Replace <your-project-ref> with your actual Supabase project reference
-- You can find this in your Supabase Dashboard URL

-- Option A: Set via SQL (temporary, resets on restart)
-- ALTER DATABASE postgres SET app.settings.edge_function_url = 'https://<your-project-ref>.supabase.co/functions/v1/send-push-notification';
-- ALTER DATABASE postgres SET app.settings.service_role_key = 'your-service-role-key';

-- Option B: Use Supabase Vault for secrets (recommended)
-- Go to Supabase Dashboard → Settings → Vault → Add Secret

-- ============================================
-- VERIFICATION QUERIES
-- ============================================

-- Check if trigger exists
SELECT tgname, tgrelid::regclass, tgenabled 
FROM pg_trigger 
WHERE tgname = 'on_notification_created';

-- Check if functions exist
SELECT proname, proargtypes::regtype[] 
FROM pg_proc 
WHERE proname IN ('handle_new_notification', 'send_push_notification_direct', 'get_user_push_token');

-- Check pg_net extension
SELECT * FROM pg_extension WHERE extname = 'pg_net';

-- Test direct push (replace with actual user ID)
-- SELECT public.send_push_notification_direct(
--   'your-user-id'::uuid,
--   'Test Notification',
--   'This is a test!',
--   '{"test": true}'::jsonb
-- );