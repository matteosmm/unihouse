-- ============================================
-- ONLINE CALL FEATURE - COMPLETE SUPABASE SETUP
-- Run this entire file in Supabase SQL Editor
-- ============================================

-- ============================================
-- STEP 1: Create call_sessions table
-- This stores active and recent calls
-- ============================================

CREATE TABLE IF NOT EXISTS public.call_sessions (
  id TEXT PRIMARY KEY,
  caller_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  caller_name TEXT NOT NULL,
  receiver_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_name TEXT NOT NULL,
  call_type TEXT NOT NULL CHECK (call_type IN ('voice', 'video')),
  status TEXT NOT NULL DEFAULT 'ringing' CHECK (status IN ('ringing', 'connected', 'ended', 'missed', 'declined')),
  channel_id TEXT NOT NULL,
  chat_id UUID,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answered_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- STEP 2: Create call_logs table
-- This stores call history for users
-- ============================================

CREATE TABLE IF NOT EXISTS public.call_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id UUID,
  caller_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  call_type TEXT NOT NULL CHECK (call_type IN ('voice', 'video')),
  status TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'ringing', 'answered', 'missed', 'declined', 'ended')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answered_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- STEP 3: Create indexes for performance
-- ============================================

CREATE INDEX IF NOT EXISTS idx_call_sessions_caller ON public.call_sessions(caller_id);
CREATE INDEX IF NOT EXISTS idx_call_sessions_receiver ON public.call_sessions(receiver_id);
CREATE INDEX IF NOT EXISTS idx_call_sessions_status ON public.call_sessions(status);
CREATE INDEX IF NOT EXISTS idx_call_sessions_created ON public.call_sessions(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_call_logs_chat ON public.call_logs(chat_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_caller ON public.call_logs(caller_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_receiver ON public.call_logs(receiver_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_created ON public.call_logs(created_at DESC);

-- ============================================
-- STEP 4: Enable Row Level Security
-- ============================================

ALTER TABLE public.call_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_logs ENABLE ROW LEVEL SECURITY;

-- ============================================
-- STEP 5: RLS Policies for call_sessions
-- ============================================

-- Users can view calls they're part of
DROP POLICY IF EXISTS "Users can view their call sessions" ON public.call_sessions;
CREATE POLICY "Users can view their call sessions"
  ON public.call_sessions FOR SELECT
  USING (auth.uid() = caller_id OR auth.uid() = receiver_id);

-- Users can create calls as caller
DROP POLICY IF EXISTS "Users can create call sessions" ON public.call_sessions;
CREATE POLICY "Users can create call sessions"
  ON public.call_sessions FOR INSERT
  WITH CHECK (auth.uid() = caller_id);

-- Users can update calls they're part of
DROP POLICY IF EXISTS "Users can update their call sessions" ON public.call_sessions;
CREATE POLICY "Users can update their call sessions"
  ON public.call_sessions FOR UPDATE
  USING (auth.uid() = caller_id OR auth.uid() = receiver_id);

-- Users can delete their calls
DROP POLICY IF EXISTS "Users can delete their call sessions" ON public.call_sessions;
CREATE POLICY "Users can delete their call sessions"
  ON public.call_sessions FOR DELETE
  USING (auth.uid() = caller_id OR auth.uid() = receiver_id);

-- ============================================
-- STEP 6: RLS Policies for call_logs
-- ============================================

DROP POLICY IF EXISTS "Users can view their call logs" ON public.call_logs;
CREATE POLICY "Users can view their call logs"
  ON public.call_logs FOR SELECT
  USING (auth.uid() = caller_id OR auth.uid() = receiver_id);

DROP POLICY IF EXISTS "Users can create call logs" ON public.call_logs;
CREATE POLICY "Users can create call logs"
  ON public.call_logs FOR INSERT
  WITH CHECK (auth.uid() = caller_id);

DROP POLICY IF EXISTS "Users can update their call logs" ON public.call_logs;
CREATE POLICY "Users can update their call logs"
  ON public.call_logs FOR UPDATE
  USING (auth.uid() = caller_id OR auth.uid() = receiver_id);

-- ============================================
-- STEP 7: Grant permissions
-- ============================================

GRANT SELECT, INSERT, UPDATE, DELETE ON public.call_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.call_logs TO authenticated;

-- ============================================
-- STEP 8: Enable Realtime for call signaling
-- This is CRITICAL for call status updates
-- ============================================

-- Check if already added before adding
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
    AND tablename = 'call_sessions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.call_sessions;
  END IF;
END $$;

-- ============================================
-- STEP 9: Helper Functions
-- ============================================

-- Function to get user's active call
CREATE OR REPLACE FUNCTION public.get_active_call(user_uuid UUID)
RETURNS TABLE (
  id TEXT,
  caller_id UUID,
  caller_name TEXT,
  receiver_id UUID,
  receiver_name TEXT,
  call_type TEXT,
  status TEXT,
  channel_id TEXT,
  chat_id UUID,
  started_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cs.id,
    cs.caller_id,
    cs.caller_name,
    cs.receiver_id,
    cs.receiver_name,
    cs.call_type,
    cs.status,
    cs.channel_id,
    cs.chat_id,
    cs.started_at
  FROM call_sessions cs
  WHERE (cs.caller_id = user_uuid OR cs.receiver_id = user_uuid)
    AND cs.status IN ('ringing', 'connected')
  ORDER BY cs.started_at DESC
  LIMIT 1;
END;
$$;

-- Function to get call history
CREATE OR REPLACE FUNCTION public.get_call_history(user_uuid UUID, limit_count INTEGER DEFAULT 50)
RETURNS TABLE (
  id UUID,
  other_user_id UUID,
  other_user_name TEXT,
  call_type TEXT,
  status TEXT,
  is_outgoing BOOLEAN,
  duration_seconds INTEGER,
  created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cl.id,
    CASE WHEN cl.caller_id = user_uuid THEN cl.receiver_id ELSE cl.caller_id END as other_user_id,
    CASE WHEN cl.caller_id = user_uuid THEN 
      (SELECT full_name FROM users WHERE id = cl.receiver_id)
    ELSE 
      (SELECT full_name FROM users WHERE id = cl.caller_id)
    END as other_user_name,
    cl.call_type,
    cl.status,
    (cl.caller_id = user_uuid) as is_outgoing,
    cl.duration_seconds,
    cl.created_at
  FROM call_logs cl
  WHERE cl.caller_id = user_uuid OR cl.receiver_id = user_uuid
  ORDER BY cl.created_at DESC
  LIMIT limit_count;
END;
$$;

-- Function to end stale calls (cleanup)
CREATE OR REPLACE FUNCTION public.cleanup_stale_calls()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  updated_count INTEGER;
BEGIN
  -- End calls that have been ringing for more than 2 minutes
  UPDATE call_sessions
  SET status = 'missed', ended_at = NOW()
  WHERE status = 'ringing'
    AND started_at < NOW() - INTERVAL '2 minutes';
  
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  
  -- End calls that have been connected for more than 4 hours (stuck)
  UPDATE call_sessions
  SET status = 'ended', ended_at = NOW()
  WHERE status = 'connected'
    AND started_at < NOW() - INTERVAL '4 hours';
  
  RETURN updated_count;
END;
$$;

-- Function to create call and log it
CREATE OR REPLACE FUNCTION public.create_call(
  p_call_id TEXT,
  p_caller_id UUID,
  p_caller_name TEXT,
  p_receiver_id UUID,
  p_receiver_name TEXT,
  p_call_type TEXT,
  p_channel_id TEXT,
  p_chat_id UUID DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Insert into call_sessions
  INSERT INTO call_sessions (
    id, caller_id, caller_name, receiver_id, receiver_name,
    call_type, status, channel_id, chat_id, started_at
  ) VALUES (
    p_call_id, p_caller_id, p_caller_name, p_receiver_id, p_receiver_name,
    p_call_type, 'ringing', p_channel_id, p_chat_id, NOW()
  );
  
  -- Also log to call_logs
  INSERT INTO call_logs (
    caller_id, receiver_id, call_type, status, chat_id, started_at
  ) VALUES (
    p_caller_id, p_receiver_id, p_call_type, 'ringing', p_chat_id, NOW()
  );
  
  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RETURN FALSE;
END;
$$;

-- Function to answer call
CREATE OR REPLACE FUNCTION public.answer_call(p_call_id TEXT, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE call_sessions
  SET status = 'connected', answered_at = NOW()
  WHERE id = p_call_id
    AND receiver_id = p_user_id
    AND status = 'ringing';
  
  IF FOUND THEN
    -- Update call_logs too
    UPDATE call_logs
    SET status = 'answered', answered_at = NOW()
    WHERE caller_id = (SELECT caller_id FROM call_sessions WHERE id = p_call_id)
      AND receiver_id = p_user_id
      AND status = 'ringing'
      AND created_at > NOW() - INTERVAL '5 minutes';
    
    RETURN TRUE;
  END IF;
  
  RETURN FALSE;
END;
$$;

-- Function to end call
CREATE OR REPLACE FUNCTION public.end_call(p_call_id TEXT, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_duration INTEGER;
  v_caller_id UUID;
  v_receiver_id UUID;
BEGIN
  -- Get call info and calculate duration
  SELECT 
    caller_id, receiver_id,
    EXTRACT(EPOCH FROM (NOW() - COALESCE(answered_at, started_at)))::INTEGER
  INTO v_caller_id, v_receiver_id, v_duration
  FROM call_sessions
  WHERE id = p_call_id
    AND (caller_id = p_user_id OR receiver_id = p_user_id);
  
  IF v_caller_id IS NULL THEN
    RETURN FALSE;
  END IF;
  
  -- Update call_sessions
  UPDATE call_sessions
  SET status = 'ended', ended_at = NOW(), duration_seconds = v_duration
  WHERE id = p_call_id;
  
  -- Update call_logs
  UPDATE call_logs
  SET status = 'ended', ended_at = NOW(), duration_seconds = v_duration
  WHERE caller_id = v_caller_id
    AND receiver_id = v_receiver_id
    AND status IN ('ringing', 'answered')
    AND created_at > NOW() - INTERVAL '5 hours';
  
  RETURN TRUE;
END;
$$;

-- Function to decline call
CREATE OR REPLACE FUNCTION public.decline_call(p_call_id TEXT, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE call_sessions
  SET status = 'declined', ended_at = NOW()
  WHERE id = p_call_id
    AND receiver_id = p_user_id
    AND status = 'ringing';
  
  IF FOUND THEN
    -- Update call_logs too
    UPDATE call_logs
    SET status = 'declined', ended_at = NOW()
    WHERE receiver_id = p_user_id
      AND status = 'ringing'
      AND created_at > NOW() - INTERVAL '5 minutes';
    
    RETURN TRUE;
  END IF;
  
  RETURN FALSE;
END;
$$;

-- Grant execute permissions on functions
GRANT EXECUTE ON FUNCTION public.get_active_call(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_call_history(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_call(TEXT, UUID, TEXT, UUID, TEXT, TEXT, TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.answer_call(TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.end_call(TEXT, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decline_call(TEXT, UUID) TO authenticated;

-- ============================================
-- STEP 10: Verification Queries
-- ============================================

-- Check tables exist
SELECT 'Tables Created:' as status;
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('call_sessions', 'call_logs');

-- Check RLS is enabled
SELECT 'RLS Status:' as status;
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public' 
AND tablename IN ('call_sessions', 'call_logs');

-- Check functions exist
SELECT 'Functions Created:' as status;
SELECT routine_name FROM information_schema.routines 
WHERE routine_schema = 'public' 
AND routine_name IN ('get_active_call', 'get_call_history', 'create_call', 'answer_call', 'end_call', 'decline_call');

-- Check Realtime is enabled
SELECT 'Realtime Status:' as status;
SELECT * FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'call_sessions';

SELECT '✅ Online Call Feature Database Setup Complete!' as result;
