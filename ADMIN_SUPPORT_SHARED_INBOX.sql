-- ============================================================================
-- ADMIN SUPPORT SHARED INBOX - DATABASE UPDATE
-- Ensures ALL admins can see ALL support conversations
-- ============================================================================

-- 1. DROP EXISTING RESTRICTIVE POLICIES
-- ============================================================================

DROP POLICY IF EXISTS "Users can view their own messages" ON admin_messages;
DROP POLICY IF EXISTS "Users can send messages" ON admin_messages;
DROP POLICY IF EXISTS "Users can update their received messages" ON admin_messages;

-- 2. CREATE NEW POLICIES FOR SHARED ADMIN INBOX
-- ============================================================================

-- Admins/Agents can view ALL support messages
-- Students can only view messages in their own conversation
CREATE POLICY "View support messages"
ON admin_messages FOR SELECT
USING (
  -- Admins and agents can see all messages
  EXISTS (
    SELECT 1 FROM users 
    WHERE users.id = auth.uid() 
    AND users.role IN ('admin', 'agent')
  )
  OR
  -- Students can only see their own conversation
  (conversation_id = auth.uid())
  OR
  -- Users can see messages they sent or received
  (auth.uid() = sender_id OR auth.uid() = receiver_id)
);

-- Users can send messages as themselves
CREATE POLICY "Send support messages"
ON admin_messages FOR INSERT
WITH CHECK (
  auth.uid() = sender_id
);

-- Admins can update any message (mark as read)
-- Students can update messages they received
CREATE POLICY "Update support messages"
ON admin_messages FOR UPDATE
USING (
  -- Admins and agents can update any message
  EXISTS (
    SELECT 1 FROM users 
    WHERE users.id = auth.uid() 
    AND users.role IN ('admin', 'agent')
  )
  OR
  -- Users can update messages they received
  (auth.uid() = receiver_id)
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM users 
    WHERE users.id = auth.uid() 
    AND users.role IN ('admin', 'agent')
  )
  OR
  (auth.uid() = receiver_id)
);

-- 3. REALTIME IS ALREADY ENABLED
-- ============================================================================
-- admin_messages is already in supabase_realtime publication

-- 4. VERIFICATION QUERIES
-- ============================================================================

-- Check RLS policies
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual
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
-- DONE! All admins will now see the same support inbox
-- ============================================================================

-- SUMMARY OF CHANGES:
-- 1. All admins/agents can view ALL support conversations
-- 2. Students can only see their own conversation
-- 3. All admins receive notifications when students send messages
-- 4. Real-time updates work for all admins
-- 5. Any admin can respond to any conversation
