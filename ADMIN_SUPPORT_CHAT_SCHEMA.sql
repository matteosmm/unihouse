-- ============================================================================
-- ADMIN SUPPORT CHAT SYSTEM - DATABASE SCHEMA
-- Students can send messages to admins for support
-- Admins can view all conversations and respond to students
-- ============================================================================

-- 1. ADMIN MESSAGES TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS admin_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL, -- Using student_id as conversation_id
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  attachments TEXT[], -- Array of attachment URLs (optional for future use)
  read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- 2. INDEXES FOR PERFORMANCE
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_admin_messages_conversation ON admin_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_admin_messages_sender ON admin_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_admin_messages_receiver ON admin_messages(receiver_id);
CREATE INDEX IF NOT EXISTS idx_admin_messages_created ON admin_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_messages_read ON admin_messages(read);
CREATE INDEX IF NOT EXISTS idx_admin_messages_conversation_created ON admin_messages(conversation_id, created_at DESC);

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS
ALTER TABLE admin_messages ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own messages" ON admin_messages;
DROP POLICY IF EXISTS "Users can send messages" ON admin_messages;
DROP POLICY IF EXISTS "Users can update their received messages" ON admin_messages;

-- Students and admins can view messages they sent or received
CREATE POLICY "Users can view their own messages"
ON admin_messages FOR SELECT
USING (
  auth.uid() = sender_id OR auth.uid() = receiver_id
);

-- Users can send messages (students to admins, admins to students)
CREATE POLICY "Users can send messages"
ON admin_messages FOR INSERT
WITH CHECK (
  auth.uid() = sender_id
);

-- Users can update messages they received (mark as read)
CREATE POLICY "Users can update their received messages"
ON admin_messages FOR UPDATE
USING (auth.uid() = receiver_id)
WITH CHECK (auth.uid() = receiver_id);

-- ============================================================================
-- 4. FUNCTIONS AND TRIGGERS
-- ============================================================================

-- Function to automatically update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_admin_messages_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update updated_at on row update
DROP TRIGGER IF EXISTS trigger_update_admin_messages_updated_at ON admin_messages;
CREATE TRIGGER trigger_update_admin_messages_updated_at
BEFORE UPDATE ON admin_messages
FOR EACH ROW
EXECUTE FUNCTION update_admin_messages_updated_at();

-- ============================================================================
-- 5. HELPER FUNCTIONS
-- ============================================================================

-- Function to get unread message count for a user
CREATE OR REPLACE FUNCTION get_unread_support_messages_count(user_id UUID)
RETURNS INTEGER AS $$
DECLARE
  unread_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO unread_count
  FROM admin_messages
  WHERE receiver_id = user_id
  AND read = FALSE;
  
  RETURN COALESCE(unread_count, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to mark all messages in a conversation as read
CREATE OR REPLACE FUNCTION mark_conversation_as_read(conv_id UUID, user_id UUID)
RETURNS VOID AS $$
BEGIN
  UPDATE admin_messages
  SET read = TRUE,
      read_at = NOW()
  WHERE conversation_id = conv_id
  AND receiver_id = user_id
  AND read = FALSE;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 6. VERIFICATION QUERIES
-- ============================================================================

-- Check if table was created
SELECT 
  table_name,
  table_type
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name = 'admin_messages';

-- Check columns
SELECT 
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns 
WHERE table_name = 'admin_messages'
ORDER BY ordinal_position;

-- Check indexes
SELECT 
  indexname,
  indexdef
FROM pg_indexes
WHERE tablename = 'admin_messages'
ORDER BY indexname;

-- Check RLS policies
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE tablename = 'admin_messages'
ORDER BY policyname;

-- Check if RLS is enabled
SELECT 
  tablename,
  rowsecurity
FROM pg_tables
WHERE tablename = 'admin_messages';

-- ============================================================================
-- 7. SAMPLE QUERIES FOR TESTING
-- ============================================================================

-- Get all conversations for an admin (replace 'admin_id' with actual UUID)
-- SELECT DISTINCT ON (conversation_id)
--   conversation_id,
--   sender_id,
--   receiver_id,
--   message as last_message,
--   created_at as last_message_at
-- FROM admin_messages
-- WHERE sender_id = 'admin_id' OR receiver_id = 'admin_id'
-- ORDER BY conversation_id, created_at DESC;

-- Get all messages in a conversation (replace 'conversation_id' with actual UUID)
-- SELECT 
--   id,
--   sender_id,
--   receiver_id,
--   message,
--   read,
--   created_at
-- FROM admin_messages
-- WHERE conversation_id = 'conversation_id'
-- ORDER BY created_at ASC;

-- Get unread count for a user (replace 'user_id' with actual UUID)
-- SELECT get_unread_support_messages_count('user_id');

-- Mark conversation as read (replace UUIDs with actual values)
-- SELECT mark_conversation_as_read('conversation_id', 'user_id');

-- ============================================================================
-- DONE! Admin Support Chat System is ready
-- ============================================================================

-- USAGE NOTES:
-- 1. Students send messages with their user_id as conversation_id
-- 2. Admins respond to the same conversation_id
-- 3. Each message tracks sender_id and receiver_id
-- 4. Messages can be marked as read
-- 5. Real-time updates work via Supabase subscriptions
-- 6. Notifications are sent when new messages arrive
