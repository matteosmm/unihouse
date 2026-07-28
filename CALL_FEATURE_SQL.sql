-- MARKETPLACE CHAT CALL FEATURE
-- Run this in Supabase SQL Editor to enable call logging

-- Create call_logs table
CREATE TABLE IF NOT EXISTS public.call_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_id UUID NOT NULL REFERENCES public.chats(id) ON DELETE CASCADE,
  caller_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  call_type TEXT NOT NULL CHECK (call_type IN ('voice', 'video')),
  status TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'ringing', 'answered', 'missed', 'declined', 'ended')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  answered_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_call_logs_chat_id ON public.call_logs(chat_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_caller_id ON public.call_logs(caller_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_receiver_id ON public.call_logs(receiver_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_created_at ON public.call_logs(created_at DESC);

-- Enable RLS
ALTER TABLE public.call_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies - Users can see calls they're involved in
DROP POLICY IF EXISTS "Users can view own calls" ON public.call_logs;
CREATE POLICY "Users can view own calls"
  ON public.call_logs FOR SELECT
  USING (auth.uid() = caller_id OR auth.uid() = receiver_id);

-- Users can create call logs
DROP POLICY IF EXISTS "Users can create call logs" ON public.call_logs;
CREATE POLICY "Users can create call logs"
  ON public.call_logs FOR INSERT
  WITH CHECK (auth.uid() = caller_id);

-- Users can update their own call logs
DROP POLICY IF EXISTS "Users can update own calls" ON public.call_logs;
CREATE POLICY "Users can update own calls"
  ON public.call_logs FOR UPDATE
  USING (auth.uid() = caller_id OR auth.uid() = receiver_id);

-- Grant permissions
GRANT SELECT, INSERT, UPDATE ON public.call_logs TO authenticated;

-- Add phone column to users table if not exists (for call feature)
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS phone TEXT;

-- Create index on phone for faster lookups
CREATE INDEX IF NOT EXISTS idx_users_phone ON public.users(phone) WHERE phone IS NOT NULL;

-- Function to get call statistics for a user
CREATE OR REPLACE FUNCTION public.get_user_call_stats(user_uuid UUID)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result JSON;
BEGIN
  SELECT json_build_object(
    'total_calls', COUNT(*),
    'voice_calls', COUNT(*) FILTER (WHERE call_type = 'voice'),
    'video_calls', COUNT(*) FILTER (WHERE call_type = 'video'),
    'answered_calls', COUNT(*) FILTER (WHERE status = 'answered' OR status = 'ended'),
    'missed_calls', COUNT(*) FILTER (WHERE status = 'missed'),
    'total_duration_minutes', COALESCE(SUM(duration_seconds) / 60, 0)
  ) INTO result
  FROM call_logs
  WHERE caller_id = user_uuid OR receiver_id = user_uuid;
  
  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_user_call_stats(UUID) TO authenticated;