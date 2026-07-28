-- Enable Realtime for call_sessions table
-- Run this in Supabase SQL Editor

-- First, ensure the call_sessions table exists
CREATE TABLE IF NOT EXISTS call_sessions (
  id TEXT PRIMARY KEY,
  caller_id UUID NOT NULL REFERENCES users(id),
  caller_name TEXT,
  receiver_id UUID NOT NULL REFERENCES users(id),
  receiver_name TEXT,
  call_type TEXT DEFAULT 'voice' CHECK (call_type IN ('voice', 'video')),
  status TEXT DEFAULT 'ringing' CHECK (status IN ('ringing', 'connected', 'ended', 'missed', 'declined', 'cancelled')),
  channel_id TEXT,
  chat_id UUID REFERENCES chats(id),
  started_at TIMESTAMPTZ DEFAULT NOW(),
  answered_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_call_sessions_receiver_id ON call_sessions(receiver_id);
CREATE INDEX IF NOT EXISTS idx_call_sessions_caller_id ON call_sessions(caller_id);
CREATE INDEX IF NOT EXISTS idx_call_sessions_status ON call_sessions(status);
CREATE INDEX IF NOT EXISTS idx_call_sessions_started_at ON call_sessions(started_at DESC);

-- Enable Row Level Security
ALTER TABLE call_sessions ENABLE ROW LEVEL SECURITY;

-- RLS Policies
DROP POLICY IF EXISTS "Users can view their own calls" ON call_sessions;
CREATE POLICY "Users can view their own calls" ON call_sessions
  FOR SELECT USING (
    auth.uid() = caller_id OR auth.uid() = receiver_id
  );

DROP POLICY IF EXISTS "Users can insert calls" ON call_sessions;
CREATE POLICY "Users can insert calls" ON call_sessions
  FOR INSERT WITH CHECK (auth.uid() = caller_id);

DROP POLICY IF EXISTS "Users can update their own calls" ON call_sessions;
CREATE POLICY "Users can update their own calls" ON call_sessions
  FOR UPDATE USING (
    auth.uid() = caller_id OR auth.uid() = receiver_id
  );

-- ⚠️ IMPORTANT: Enable Realtime for this table
-- This allows the app to receive instant updates when calls come in

-- Method 1: Using Supabase Dashboard
-- Go to Database > Replication > Add table > Select 'call_sessions'

-- Method 2: Using SQL (if your Supabase version supports it)
-- Note: This may not work on all Supabase versions
DO $$
BEGIN
  -- Try to enable realtime publication
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
    AND tablename = 'call_sessions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE call_sessions;
    RAISE NOTICE 'Realtime enabled for call_sessions table';
  ELSE
    RAISE NOTICE 'Realtime already enabled for call_sessions table';
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Could not enable realtime via SQL. Please enable it manually in Supabase Dashboard > Database > Replication';
END $$;

-- Verify realtime is enabled
SELECT tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime';

-- Grant necessary permissions
GRANT SELECT, INSERT, UPDATE ON call_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON call_sessions TO service_role;
