-- ============================================================================
-- COMPREHENSIVE NOTIFICATION SYSTEM - DATABASE SCHEMA
-- Real-time notifications for messages, approvals, listings, and more
-- ============================================================================

-- 1. NOTIFICATIONS TABLE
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

-- ============================================================================
-- 2. INDEXES FOR PERFORMANCE
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type);
CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);
CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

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

-- ============================================================================
-- 4. FUNCTIONS AND TRIGGERS
-- ============================================================================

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

-- Function to delete old notifications (older than 30 days)
CREATE OR REPLACE FUNCTION delete_old_notifications()
RETURNS void AS $$
BEGIN
  DELETE FROM notifications
  WHERE created_at < NOW() - INTERVAL '30 days';
END;
$$ LANGUAGE plpgsql;

-- Function to get notifications by type
CREATE OR REPLACE FUNCTION get_notifications_by_type(
  user_uuid UUID,
  notification_type VARCHAR
)
RETURNS TABLE (
  id UUID,
  type VARCHAR,
  title VARCHAR,
  message TEXT,
  data JSONB,
  read BOOLEAN,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    n.id,
    n.type,
    n.title,
    n.message,
    n.data,
    n.read,
    n.created_at
  FROM notifications n
  WHERE n.user_id = user_uuid
  AND n.type = notification_type
  ORDER BY n.created_at DESC;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 5. NOTIFICATION TYPES
-- ============================================================================

-- Supported notification types:
-- 'message'       - New chat message
-- 'approval'      - Payment/application approved
-- 'rejection'     - Payment/application rejected
-- 'review'        - New rating/review received
-- 'listing'       - New listing posted
-- 'marketplace'   - Marketplace related
-- 'advertising'   - Advertising related
-- 'booking'       - Booking related
-- 'system'        - System announcements
-- 'reminder'      - Reminders
-- 'update'        - General updates

-- ============================================================================
-- 6. VERIFICATION QUERIES
-- ============================================================================

-- Check if table was created
SELECT 
  table_name,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'notifications') as column_count
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name = 'notifications';

-- Check indexes
SELECT 
  indexname,
  indexdef
FROM pg_indexes
WHERE tablename = 'notifications'
ORDER BY indexname;

-- Check RLS policies
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  cmd
FROM pg_policies
WHERE tablename = 'notifications'
ORDER BY policyname;

-- Check if RLS is enabled
SELECT 
  tablename,
  CASE WHEN rowsecurity THEN 'RLS Enabled ✓' ELSE 'RLS Disabled ✗' END as rls_status
FROM pg_tables
WHERE tablename = 'notifications';

-- ============================================================================
-- 7. SAMPLE QUERIES FOR TESTING
-- ============================================================================

-- Get all notifications for a user
-- SELECT * FROM notifications
-- WHERE user_id = 'user_id'
-- ORDER BY created_at DESC;

-- Get unread notifications
-- SELECT * FROM notifications
-- WHERE user_id = 'user_id'
-- AND read = FALSE
-- ORDER BY created_at DESC;

-- Get unread count
-- SELECT get_unread_notification_count('user_id');

-- Mark notification as read
-- SELECT mark_notification_read('notification_id');

-- Mark all as read
-- SELECT mark_all_notifications_read('user_id');

-- Get notifications by type
-- SELECT * FROM get_notifications_by_type('user_id', 'message');

-- Delete old notifications
-- SELECT delete_old_notifications();

-- Get notification statistics
-- SELECT 
--   type,
--   COUNT(*) as count,
--   COUNT(CASE WHEN read = FALSE THEN 1 END) as unread_count
-- FROM notifications
-- WHERE user_id = 'user_id'
-- GROUP BY type
-- ORDER BY count DESC;

-- ============================================================================
-- 8. EXAMPLE NOTIFICATION INSERTS
-- ============================================================================

-- New message notification
-- INSERT INTO notifications (user_id, type, title, message, data)
-- VALUES (
--   'user_id',
--   'message',
--   'New Message',
--   'You have a new message from John Doe',
--   '{"sender_id": "sender_id", "conversation_id": "conv_id"}'::jsonb
-- );

-- Payment approved notification
-- INSERT INTO notifications (user_id, type, title, message, data)
-- VALUES (
--   'user_id',
--   'approval',
--   'Payment Approved',
--   'Your payment of K150.00 has been approved!',
--   '{"payment_id": "payment_id", "amount": 150.00}'::jsonb
-- );

-- New listing notification
-- INSERT INTO notifications (user_id, type, title, message, data)
-- VALUES (
--   'user_id',
--   'listing',
--   'New Listing Available',
--   'A new 2-bedroom apartment near CBU is now available',
--   '{"listing_id": "listing_id", "location": "Near CBU"}'::jsonb
-- );

-- Rating received notification
-- INSERT INTO notifications (user_id, type, title, message, data)
-- VALUES (
--   'user_id',
--   'review',
--   'New Rating Received',
--   'John Doe rated you 5 stars',
--   '{"rating": 5, "buyer_id": "buyer_id"}'::jsonb
-- );

-- ============================================================================
-- 9. SCHEDULED CLEANUP (Optional)
-- ============================================================================

-- Set up a cron job in Supabase to run delete_old_notifications() weekly
-- Schedule: 0 0 * * 0 (every Sunday at midnight)
-- SQL: SELECT delete_old_notifications();

-- ============================================================================
-- DONE! Notification System is ready
-- ============================================================================

-- USAGE NOTES:
-- 1. Create notifications when events occur
-- 2. Users can view their own notifications
-- 3. Users can mark notifications as read
-- 4. Unread count available via function
-- 5. Real-time updates via Supabase subscriptions
-- 6. Old notifications auto-deleted after 30 days
-- 7. Notifications organized by type
-- 8. JSONB data field for flexible metadata

-- NOTIFICATION FLOW:
-- 1. Event occurs (message sent, payment approved, etc.)
-- 2. Insert notification record
-- 3. User sees notification in app
-- 4. User taps notification
-- 5. Navigate to relevant screen
-- 6. Mark notification as read
-- 7. Unread count decreases
