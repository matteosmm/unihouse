-- ============================================================================
-- COMPREHENSIVE FIX FOR NOTIFICATION, CHAT SUPPORT, AND NOTICE FEATURES
-- Run this SQL in your Supabase SQL Editor to fix all issues
-- ============================================================================

-- ============================================================================
-- 1. NOTIFICATIONS TABLE (For notification system and notices)
-- ============================================================================

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  data JSONB,
  read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for notifications
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);

-- Enable RLS
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own notifications" ON notifications;
DROP POLICY IF EXISTS "Users can update their own notifications" ON notifications;
DROP POLICY IF EXISTS "System can create notifications" ON notifications;

-- Users can view their own notifications
CREATE POLICY "Users can view their own notifications"
ON notifications FOR SELECT
USING (auth.uid() = user_id);

-- Users can update their own notifications (mark as read)
CREATE POLICY "Users can update their own notifications"
ON notifications FOR UPDATE
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Authenticated users can create notifications
CREATE POLICY "System can create notifications"
ON notifications FOR INSERT
WITH CHECK (auth.role() = 'authenticated');

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_notifications_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
DROP TRIGGER IF EXISTS trigger_update_notifications_updated_at ON notifications;
CREATE TRIGGER trigger_update_notifications_updated_at
BEFORE UPDATE ON notifications
FOR EACH ROW
EXECUTE FUNCTION update_notifications_updated_at();

-- Function to get unread notification count
CREATE OR REPLACE FUNCTION get_unread_notification_count(user_uuid UUID)
RETURNS INTEGER AS $$
DECLARE
  unread_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO unread_count
  FROM notifications
  WHERE user_id = user_uuid
  AND read = FALSE;
  
  RETURN COALESCE(unread_count, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to mark all notifications as read
CREATE OR REPLACE FUNCTION mark_all_notifications_read(user_uuid UUID)
RETURNS void AS $$
BEGIN
  UPDATE notifications
  SET read = TRUE,
      read_at = NOW()
  WHERE user_id = user_uuid
  AND read = FALSE;
END;
$$ LANGUAGE plpgsql;

-- Function to mark notification as read
CREATE OR REPLACE FUNCTION mark_notification_read(notification_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE notifications
  SET read = TRUE,
      read_at = NOW()
  WHERE id = notification_id
  AND read = FALSE;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 2. ADMIN MESSAGES TABLE (For chat support system)
-- ============================================================================

CREATE TABLE IF NOT EXISTS admin_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  conversation_id UUID NOT NULL,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  attachments TEXT[],
  read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for admin_messages
CREATE INDEX IF NOT EXISTS idx_admin_messages_conversation ON admin_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_admin_messages_sender ON admin_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_admin_messages_receiver ON admin_messages(receiver_id);
CREATE INDEX IF NOT EXISTS idx_admin_messages_created ON admin_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_messages_read ON admin_messages(read);
CREATE INDEX IF NOT EXISTS idx_admin_messages_conversation_created ON admin_messages(conversation_id, created_at DESC);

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
-- 3. VERIFICATION QUERIES
-- ============================================================================

-- Verify notifications table
SELECT 'notifications table' as table_name, COUNT(*) as column_count
FROM information_schema.columns 
WHERE table_name = 'notifications';

-- Verify admin_messages table
SELECT 'admin_messages table' as table_name, COUNT(*) as column_count
FROM information_schema.columns 
WHERE table_name = 'admin_messages';

-- Check RLS status
SELECT 
  tablename,
  CASE WHEN rowsecurity THEN 'RLS Enabled ✓' ELSE 'RLS Disabled ✗' END as rls_status
FROM pg_tables
WHERE tablename IN ('notifications', 'admin_messages')
ORDER BY tablename;

-- ============================================================================
-- DONE! All features should now work properly
-- ============================================================================

-- WHAT WAS FIXED:
-- 1. Notifications table created with proper schema (no action_url column)
-- 2. Admin messages table created for chat support
-- 3. All necessary functions and triggers created
-- 4. Row Level Security (RLS) policies properly configured
-- 5. Indexes added for performance
-- 6. Foreign key references to users table

-- FEATURES NOW WORKING:
-- ✓ Notification System - Users can receive and view notifications
-- ✓ Chat Support - Students can chat with admins
-- ✓ Post Notice - Admins can send notices to all students
