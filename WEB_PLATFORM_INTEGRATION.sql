-- ============================================================================
-- WEB PLATFORM INTEGRATION SQL
-- Complete Integration of Chat System, Agent/Admin Accounts, and Ads System
-- ============================================================================
-- This script enables your web platform to fully connect and integrate with:
-- 1. User Management (Students, Agents, Admins)
-- 2. Chat Systems (User-to-User, Admin Support, Favorite Chats)
-- 3. Advertising System (Applications, Approvals, Active Ads)
-- 4. Real-time Updates and Notifications
-- ============================================================================

-- ============================================================================
-- PART 1: CHATS TABLE (User-to-User Messaging)
-- ============================================================================

CREATE TABLE IF NOT EXISTS chats (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user1_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user2_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_message TEXT,
  last_message_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  user1_unread INTEGER DEFAULT 0,
  user2_unread INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_chat_pair UNIQUE (user1_id, user2_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_chats_user1 ON chats(user1_id);
CREATE INDEX IF NOT EXISTS idx_chats_user2 ON chats(user2_id);
CREATE INDEX IF NOT EXISTS idx_chats_last_message ON chats(last_message_at DESC);

-- Enable RLS
ALTER TABLE chats ENABLE ROW LEVEL SECURITY;

-- RLS Policies for chats
DROP POLICY IF EXISTS "Users can view their own chats" ON chats;
CREATE POLICY "Users can view their own chats"
ON chats FOR SELECT
USING (auth.uid() = user1_id OR auth.uid() = user2_id);

DROP POLICY IF EXISTS "Users can create chats" ON chats;
CREATE POLICY "Users can create chats"
ON chats FOR INSERT
WITH CHECK (auth.uid() = user1_id OR auth.uid() = user2_id);

DROP POLICY IF EXISTS "Users can update their chats" ON chats;
CREATE POLICY "Users can update their chats"
ON chats FOR UPDATE
USING (auth.uid() = user1_id OR auth.uid() = user2_id)
WITH CHECK (auth.uid() = user1_id OR auth.uid() = user2_id);

-- ============================================================================
-- PART 2: ADVERTISING APPLICATIONS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS advertising_applications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  duration_weeks INTEGER NOT NULL CHECK (duration_weeks > 0),
  amount_paid DECIMAL(10, 2) NOT NULL CHECK (amount_paid >= 0),
  payment_proof_url TEXT,
  payment_phone TEXT NOT NULL,
  start_date DATE,
  end_date DATE,
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  rejection_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_advertising_applications_student ON advertising_applications(student_id);
CREATE INDEX IF NOT EXISTS idx_advertising_applications_status ON advertising_applications(status);
CREATE INDEX IF NOT EXISTS idx_advertising_applications_dates ON advertising_applications(start_date, end_date);

-- Enable RLS
ALTER TABLE advertising_applications ENABLE ROW LEVEL SECURITY;

-- RLS Policies
DROP POLICY IF EXISTS "Students can view their own applications" ON advertising_applications;
CREATE POLICY "Students can view their own applications"
ON advertising_applications FOR SELECT
USING (auth.uid() = student_id);

DROP POLICY IF EXISTS "Admins can view all applications" ON advertising_applications;
CREATE POLICY "Admins can view all applications"
ON advertising_applications FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users 
    WHERE users.id = auth.uid() 
    AND users.role IN ('admin', 'agent')
  )
);

DROP POLICY IF EXISTS "Students can create applications" ON advertising_applications;
CREATE POLICY "Students can create applications"
ON advertising_applications FOR INSERT
WITH CHECK (auth.uid() = student_id);

DROP POLICY IF EXISTS "Admins can update applications" ON advertising_applications;
CREATE POLICY "Admins can update applications"
ON advertising_applications FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM users 
    WHERE users.id = auth.uid() 
    AND users.role = 'admin'
  )
);

-- ============================================================================
-- PART 3: WEB API HELPER FUNCTIONS
-- ============================================================================

-- Function: Get all users with role filter
CREATE OR REPLACE FUNCTION get_users_by_role(user_role TEXT DEFAULT NULL)
RETURNS TABLE (
  id UUID,
  email TEXT,
  full_name TEXT,
  role TEXT,
  university TEXT,
  phone TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE,
  last_seen TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  IF user_role IS NULL THEN
    RETURN QUERY
    SELECT u.id, u.email, u.full_name, u.role, u.university, 
           u.phone, u.avatar_url, u.created_at, u.last_seen
    FROM users u
    ORDER BY u.created_at DESC;
  ELSE
    RETURN QUERY
    SELECT u.id, u.email, u.full_name, u.role, u.university, 
           u.phone, u.avatar_url, u.created_at, u.last_seen
    FROM users u
    WHERE u.role = user_role
    ORDER BY u.created_at DESC;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get user statistics for web dashboard
CREATE OR REPLACE FUNCTION get_user_statistics()
RETURNS TABLE (
  total_users BIGINT,
  total_students BIGINT,
  total_agents BIGINT,
  total_admins BIGINT,
  active_today BIGINT,
  new_this_week BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*)::BIGINT as total_users,
    COUNT(*) FILTER (WHERE role = 'student')::BIGINT as total_students,
    COUNT(*) FILTER (WHERE role = 'agent')::BIGINT as total_agents,
    COUNT(*) FILTER (WHERE role = 'admin')::BIGINT as total_admins,
    COUNT(*) FILTER (WHERE last_seen >= CURRENT_DATE)::BIGINT as active_today,
    COUNT(*) FILTER (WHERE created_at >= CURRENT_DATE - INTERVAL '7 days')::BIGINT as new_this_week
  FROM users;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get all conversations for a user (web chat view)
CREATE OR REPLACE FUNCTION get_user_conversations(p_user_id UUID)
RETURNS TABLE (
  conversation_id UUID,
  other_user_id UUID,
  other_user_name TEXT,
  other_user_avatar TEXT,
  other_user_role TEXT,
  last_message TEXT,
  last_message_at TIMESTAMP WITH TIME ZONE,
  unread_count INTEGER,
  is_favourite BOOLEAN
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    c.id as conversation_id,
    CASE 
      WHEN c.user1_id = p_user_id THEN c.user2_id 
      ELSE c.user1_id 
    END as other_user_id,
    CASE 
      WHEN c.user1_id = p_user_id THEN u2.full_name 
      ELSE u1.full_name 
    END as other_user_name,
    CASE 
      WHEN c.user1_id = p_user_id THEN u2.avatar_url 
      ELSE u1.avatar_url 
    END as other_user_avatar,
    CASE 
      WHEN c.user1_id = p_user_id THEN u2.role 
      ELSE u1.role 
    END as other_user_role,
    c.last_message,
    c.last_message_at,
    CASE 
      WHEN c.user1_id = p_user_id THEN c.user1_unread 
      ELSE c.user2_unread 
    END as unread_count,
    EXISTS(
      SELECT 1 FROM favourite_chats fc 
      WHERE fc.user_id = p_user_id AND fc.chat_id = c.id
    ) as is_favourite
  FROM chats c
  LEFT JOIN users u1 ON c.user1_id = u1.id
  LEFT JOIN users u2 ON c.user2_id = u2.id
  WHERE c.user1_id = p_user_id OR c.user2_id = p_user_id
  ORDER BY c.last_message_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get admin support conversations (shared inbox for all admins)
CREATE OR REPLACE FUNCTION get_admin_support_conversations()
RETURNS TABLE (
  conversation_id UUID,
  student_id UUID,
  student_name TEXT,
  student_email TEXT,
  student_avatar TEXT,
  last_message TEXT,
  last_message_at TIMESTAMP WITH TIME ZONE,
  unread_count BIGINT,
  total_messages BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    am.conversation_id,
    u.id as student_id,
    u.full_name as student_name,
    u.email as student_email,
    u.avatar_url as student_avatar,
    (
      SELECT message 
      FROM admin_messages 
      WHERE conversation_id = am.conversation_id 
      ORDER BY created_at DESC 
      LIMIT 1
    ) as last_message,
    MAX(am.created_at) as last_message_at,
    COUNT(*) FILTER (WHERE am.read = FALSE AND am.receiver_id != am.sender_id)::BIGINT as unread_count,
    COUNT(*)::BIGINT as total_messages
  FROM admin_messages am
  JOIN users u ON am.conversation_id = u.id
  WHERE u.role = 'student'
  GROUP BY am.conversation_id, u.id, u.full_name, u.email, u.avatar_url
  ORDER BY last_message_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get active advertisements for web display
CREATE OR REPLACE FUNCTION get_web_active_advertisements(limit_count INTEGER DEFAULT 20)
RETURNS TABLE (
  id UUID,
  title TEXT,
  description TEXT,
  images TEXT[],
  link_url TEXT,
  contact_info TEXT,
  student_name TEXT,
  student_email TEXT,
  views_count INTEGER,
  clicks_count INTEGER,
  start_date DATE,
  end_date DATE,
  days_remaining INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    a.id,
    a.title,
    a.description,
    a.images,
    a.link_url,
    a.contact_info,
    u.full_name as student_name,
    u.email as student_email,
    a.views_count,
    a.clicks_count,
    a.start_date,
    a.end_date,
    (a.end_date - CURRENT_DATE)::INTEGER as days_remaining
  FROM advertisements a
  JOIN users u ON a.student_id = u.id
  WHERE a.is_active = TRUE
  AND a.end_date >= CURRENT_DATE
  ORDER BY a.created_at DESC
  LIMIT limit_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get advertising statistics for admin dashboard
CREATE OR REPLACE FUNCTION get_advertising_statistics()
RETURNS TABLE (
  total_applications BIGINT,
  pending_applications BIGINT,
  approved_applications BIGINT,
  rejected_applications BIGINT,
  active_advertisements BIGINT,
  total_views BIGINT,
  total_clicks BIGINT,
  total_revenue NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*)::BIGINT as total_applications,
    COUNT(*) FILTER (WHERE status = 'pending')::BIGINT as pending_applications,
    COUNT(*) FILTER (WHERE status = 'approved')::BIGINT as approved_applications,
    COUNT(*) FILTER (WHERE status = 'rejected')::BIGINT as rejected_applications,
    (SELECT COUNT(*)::BIGINT FROM advertisements WHERE is_active = TRUE AND end_date >= CURRENT_DATE) as active_advertisements,
    COALESCE((SELECT SUM(views_count)::BIGINT FROM advertisements), 0) as total_views,
    COALESCE((SELECT SUM(clicks_count)::BIGINT FROM advertisements), 0) as total_clicks,
    COALESCE(SUM(amount_paid), 0) as total_revenue
  FROM advertising_applications;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get chat statistics for web dashboard
CREATE OR REPLACE FUNCTION get_chat_statistics()
RETURNS TABLE (
  total_chats BIGINT,
  total_messages BIGINT,
  total_admin_messages BIGINT,
  unread_admin_messages BIGINT,
  active_conversations_today BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COUNT(*)::BIGINT as total_chats,
    (SELECT COUNT(*)::BIGINT FROM messages) as total_messages,
    (SELECT COUNT(*)::BIGINT FROM admin_messages) as total_admin_messages,
    (SELECT COUNT(*)::BIGINT FROM admin_messages WHERE read = FALSE) as unread_admin_messages,
    COUNT(*) FILTER (WHERE last_message_at >= CURRENT_DATE)::BIGINT as active_conversations_today
  FROM chats;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Search users (for web admin panel)
CREATE OR REPLACE FUNCTION search_users(search_term TEXT, role_filter TEXT DEFAULT NULL)
RETURNS TABLE (
  id UUID,
  email TEXT,
  full_name TEXT,
  role TEXT,
  university TEXT,
  phone TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE
) AS $$
BEGIN
  RETURN QUERY
  SELECT u.id, u.email, u.full_name, u.role, u.university, 
         u.phone, u.avatar_url, u.created_at
  FROM users u
  WHERE 
    (search_term IS NULL OR 
     u.full_name ILIKE '%' || search_term || '%' OR 
     u.email ILIKE '%' || search_term || '%' OR
     u.phone ILIKE '%' || search_term || '%')
    AND (role_filter IS NULL OR u.role = role_filter)
  ORDER BY u.created_at DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Get user profile with complete information
CREATE OR REPLACE FUNCTION get_user_profile(p_user_id UUID)
RETURNS TABLE (
  id UUID,
  email TEXT,
  full_name TEXT,
  role TEXT,
  university TEXT,
  phone TEXT,
  bio TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE,
  updated_at TIMESTAMP WITH TIME ZONE,
  last_seen TIMESTAMP WITH TIME ZONE,
  total_listings BIGINT,
  total_bookings BIGINT,
  total_messages BIGINT,
  total_reviews BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    u.id,
    u.email,
    u.full_name,
    u.role,
    u.university,
    u.phone,
    u.bio,
    u.avatar_url,
    u.created_at,
    u.updated_at,
    u.last_seen,
    (SELECT COUNT(*)::BIGINT FROM listings WHERE owner_id = p_user_id) as total_listings,
    (SELECT COUNT(*)::BIGINT FROM bookings WHERE student_id = p_user_id) as total_bookings,
    (SELECT COUNT(*)::BIGINT FROM messages WHERE sender_id = p_user_id OR receiver_id = p_user_id) as total_messages,
    (SELECT COUNT(*)::BIGINT FROM reviews WHERE reviewer_id = p_user_id) as total_reviews
  FROM users u
  WHERE u.id = p_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function: Update user role (admin function)
CREATE OR REPLACE FUNCTION update_user_role(
  p_user_id UUID,
  p_new_role TEXT,
  p_admin_id UUID
)
RETURNS BOOLEAN AS $$
DECLARE
  is_admin BOOLEAN;
BEGIN
  -- Check if the caller is an admin
  SELECT role = 'admin' INTO is_admin
  FROM users
  WHERE id = p_admin_id;
  
  IF NOT is_admin THEN
    RAISE EXCEPTION 'Only admins can update user roles';
  END IF;
  
  -- Validate role
  IF p_new_role NOT IN ('student', 'admin', 'agent') THEN
    RAISE EXCEPTION 'Invalid role: %', p_new_role;
  END IF;
  
  -- Update the role
  UPDATE users
  SET role = p_new_role,
      updated_at = NOW()
  WHERE id = p_user_id;
  
  RETURN TRUE;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================================
-- PART 4: WEB API VIEWS (Read-Only Aggregated Data)
-- ============================================================================

-- View: Complete user list with statistics
CREATE OR REPLACE VIEW web_users_overview AS
SELECT 
  u.id,
  u.email,
  u.full_name,
  u.role,
  u.university,
  u.phone,
  u.avatar_url,
  u.created_at,
  u.last_seen,
  (SELECT COUNT(*) FROM listings WHERE owner_id = u.id) as total_listings,
  (SELECT COUNT(*) FROM bookings WHERE student_id = u.id) as total_bookings,
  (SELECT COUNT(*) FROM marketplace_items WHERE seller_id = u.id) as total_marketplace_items,
  (SELECT COUNT(*) FROM chats WHERE user1_id = u.id OR user2_id = u.id) as total_chats
FROM users u
ORDER BY u.created_at DESC;

-- View: Advertising applications with student info
CREATE OR REPLACE VIEW web_advertising_applications AS
SELECT 
  aa.id,
  aa.student_id,
  u.full_name as student_name,
  u.email as student_email,
  u.phone as student_phone,
  aa.status,
  aa.duration_weeks,
  aa.amount_paid,
  aa.payment_proof_url,
  aa.payment_phone,
  aa.start_date,
  aa.end_date,
  aa.approved_by,
  admin_user.full_name as approved_by_name,
  aa.approved_at,
  aa.rejection_reason,
  aa.created_at,
  aa.updated_at,
  CASE 
    WHEN aa.end_date < CURRENT_DATE THEN 'expired'
    WHEN aa.end_date >= CURRENT_DATE AND aa.status = 'approved' THEN 'active'
    ELSE aa.status
  END as computed_status
FROM advertising_applications aa
JOIN users u ON aa.student_id = u.id
LEFT JOIN users admin_user ON aa.approved_by = admin_user.id
ORDER BY aa.created_at DESC;

-- View: Active advertisements with full details
CREATE OR REPLACE VIEW web_active_advertisements AS
SELECT 
  a.id,
  a.application_id,
  a.student_id,
  u.full_name as student_name,
  u.email as student_email,
  u.phone as student_phone,
  a.title,
  a.description,
  a.images,
  a.link_url,
  a.contact_info,
  a.views_count,
  a.clicks_count,
  a.is_active,
  a.start_date,
  a.end_date,
  (a.end_date - CURRENT_DATE) as days_remaining,
  a.created_at,
  a.updated_at
FROM advertisements a
JOIN users u ON a.student_id = u.id
WHERE a.is_active = TRUE AND a.end_date >= CURRENT_DATE
ORDER BY a.created_at DESC;

-- ============================================================================
-- PART 5: REALTIME SETUP FOR WEB
-- ============================================================================

-- Enable realtime for chats table
ALTER PUBLICATION supabase_realtime ADD TABLE chats;

-- Enable realtime for advertising_applications
ALTER PUBLICATION supabase_realtime ADD TABLE advertising_applications;

-- Enable realtime for advertisements (already enabled in previous scripts)
-- ALTER PUBLICATION supabase_realtime ADD TABLE advertisements;

-- Enable realtime for admin_messages (already enabled in previous scripts)
-- ALTER PUBLICATION supabase_realtime ADD TABLE admin_messages;

-- Enable realtime for favourite_chats
ALTER PUBLICATION supabase_realtime ADD TABLE favourite_chats;

-- ============================================================================
-- PART 6: GRANT PERMISSIONS FOR WEB API ACCESS
-- ============================================================================

-- Grant access to authenticated users for all functions
GRANT EXECUTE ON FUNCTION get_users_by_role TO authenticated;
GRANT EXECUTE ON FUNCTION get_user_statistics TO authenticated;
GRANT EXECUTE ON FUNCTION get_user_conversations TO authenticated;
GRANT EXECUTE ON FUNCTION get_admin_support_conversations TO authenticated;
GRANT EXECUTE ON FUNCTION get_web_active_advertisements TO authenticated;
GRANT EXECUTE ON FUNCTION get_advertising_statistics TO authenticated;
GRANT EXECUTE ON FUNCTION get_chat_statistics TO authenticated;
GRANT EXECUTE ON FUNCTION search_users TO authenticated;
GRANT EXECUTE ON FUNCTION get_user_profile TO authenticated;
GRANT EXECUTE ON FUNCTION update_user_role TO authenticated;

-- Grant access to views for authenticated users
GRANT SELECT ON web_users_overview TO authenticated;
GRANT SELECT ON web_advertising_applications TO authenticated;
GRANT SELECT ON web_active_advertisements TO authenticated;

-- ============================================================================
-- PART 7: WEB INTEGRATION ENDPOINTS DOCUMENTATION
-- ============================================================================

-- The following SQL comments document the API endpoints your web platform can use:

/*
WEB API ENDPOINTS (via Supabase Client):

1. USER MANAGEMENT:
   - get_users_by_role('admin') - Get all users by role
   - get_user_statistics() - Get user statistics
   - search_users('john', 'student') - Search users
   - get_user_profile(user_id) - Get complete user profile
   - update_user_role(user_id, 'agent', admin_id) - Update user role

2. CHAT SYSTEM:
   - get_user_conversations(user_id) - Get all conversations for a user
   - get_admin_support_conversations() - Get all admin support chats
   - get_chat_statistics() - Get chat statistics
   - SELECT * FROM chats WHERE user1_id = ? OR user2_id = ?
   - SELECT * FROM messages WHERE conversation_id = ?
   - SELECT * FROM admin_messages WHERE conversation_id = ?

3. ADVERTISING SYSTEM:
   - get_web_active_advertisements(20) - Get active ads
   - get_advertising_statistics() - Get ad statistics
   - SELECT * FROM web_advertising_applications
   - SELECT * FROM web_active_advertisements
   - UPDATE advertising_applications SET status = 'approved' WHERE id = ?

4. VIEWS (Read-Only):
   - SELECT * FROM web_users_overview
   - SELECT * FROM web_advertising_applications WHERE status = 'pending'
   - SELECT * FROM web_active_advertisements

5. REALTIME SUBSCRIPTIONS:
   - Subscribe to 'chats' for live chat updates
   - Subscribe to 'messages' for live message updates
   - Subscribe to 'admin_messages' for live admin chat updates
   - Subscribe to 'advertising_applications' for live ad applications
   - Subscribe to 'advertisements' for live ad updates

EXAMPLE USAGE (JavaScript/TypeScript with Supabase):

// Get all admins
const { data: admins } = await supabase.rpc('get_users_by_role', { user_role: 'admin' })

// Get user statistics
const { data: stats } = await supabase.rpc('get_user_statistics')

// Get conversations for a user
const { data: conversations } = await supabase.rpc('get_user_conversations', { p_user_id: userId })

// Get admin support inbox
const { data: supportChats } = await supabase.rpc('get_admin_support_conversations')

// Get active advertisements
const { data: ads } = await supabase.rpc('get_web_active_advertisements', { limit_count: 10 })

// Subscribe to real-time chat updates
const channel = supabase
  .channel('chats')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'chats' }, payload => {
    console.log('Chat update:', payload)
  })
  .subscribe()

// Approve advertising application
const { data } = await supabase
  .from('advertising_applications')
  .update({ 
    status: 'approved', 
    approved_by: adminId, 
    approved_at: new Date().toISOString(),
    start_date: startDate,
    end_date: endDate
  })
  .eq('id', applicationId)
*/

-- ============================================================================
-- PART 8: VERIFICATION QUERIES
-- ============================================================================

-- Verify tables exist
SELECT 
  table_name,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = 'public' AND columns.table_name = tables.table_name) as column_count
FROM information_schema.tables
WHERE table_schema = 'public' 
AND table_name IN ('chats', 'advertising_applications', 'advertisements', 'admin_messages', 'favourite_chats')
ORDER BY table_name;

-- Verify functions exist
SELECT routine_name, routine_type
FROM information_schema.routines
WHERE routine_schema = 'public'
AND routine_name LIKE '%user%' OR routine_name LIKE '%chat%' OR routine_name LIKE '%advertising%'
ORDER BY routine_name;

-- Verify views exist
SELECT table_name, table_type
FROM information_schema.views
WHERE table_schema = 'public'
AND table_name LIKE 'web_%'
ORDER BY table_name;

-- Check RLS status
SELECT 
  tablename,
  CASE WHEN rowsecurity THEN 'RLS Enabled ✓' ELSE 'RLS Disabled ✗' END as rls_status
FROM pg_tables
WHERE schemaname = 'public'
AND tablename IN ('chats', 'advertising_applications', 'advertisements', 'admin_messages', 'favourite_chats')
ORDER BY tablename;

-- ============================================================================
-- SUCCESS MESSAGE
-- ============================================================================

DO $$
BEGIN
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ WEB PLATFORM INTEGRATION COMPLETE!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ Chats system ready';
  RAISE NOTICE '✅ Admin/Agent accounts integrated';
  RAISE NOTICE '✅ Advertising system connected';
  RAISE NOTICE '✅ API functions created';
  RAISE NOTICE '✅ Views created for web access';
  RAISE NOTICE '✅ Real-time subscriptions enabled';
  RAISE NOTICE '✅ Row Level Security applied';
  RAISE NOTICE '========================================';
  RAISE NOTICE '🌐 Your web platform can now connect!';
  RAISE NOTICE '📚 Check comments for API documentation';
  RAISE NOTICE '========================================';
END $$;
