-- ============================================================================
-- LIST VERIFIED AGENT ACCOUNTS
-- Query to retrieve all verified/approved agents in the system
-- ============================================================================
-- NOTE: Passwords are encrypted and cannot be retrieved from the database
-- This query shows agent account information only
-- ============================================================================

-- ============================================================================
-- QUERY 1: List all verified agents with basic information
-- ============================================================================

SELECT 
  u.id,
  u.email,
  u.full_name,
  u.role,
  u.university,
  u.phone,
  u.created_at,
  u.last_seen,
  avr.status as verification_status,
  avr.approved_at,
  avr.approved_by,
  admin.full_name as approved_by_admin
FROM users u
LEFT JOIN agent_verification_requests avr ON u.id = avr.user_id
LEFT JOIN users admin ON avr.approved_by = admin.id
WHERE u.role = 'agent'
AND avr.status = 'approved'
ORDER BY u.created_at DESC;

-- ============================================================================
-- QUERY 2: List all agent accounts with verification status
-- ============================================================================

SELECT 
  u.id,
  u.email,
  u.full_name,
  u.role,
  u.university,
  u.phone,
  u.created_at,
  COALESCE(avr.status, 'no_request') as verification_status,
  avr.created_at as verification_request_date,
  avr.approved_at
FROM users u
LEFT JOIN agent_verification_requests avr ON u.id = avr.user_id
WHERE u.role = 'agent'
ORDER BY 
  CASE avr.status
    WHEN 'approved' THEN 1
    WHEN 'pending' THEN 2
    WHEN 'rejected' THEN 3
    ELSE 4
  END,
  u.created_at DESC;

-- ============================================================================
-- QUERY 3: Count agents by verification status
-- ============================================================================

SELECT 
  COALESCE(avr.status, 'no_request') as status,
  COUNT(*) as agent_count
FROM users u
LEFT JOIN agent_verification_requests avr ON u.id = avr.user_id
WHERE u.role = 'agent'
GROUP BY avr.status
ORDER BY agent_count DESC;

-- ============================================================================
-- QUERY 4: Detailed verified agent information with statistics
-- ============================================================================

SELECT 
  u.id,
  u.email,
  u.full_name,
  u.role,
  u.university,
  u.phone,
  u.bio,
  u.created_at,
  u.last_seen,
  
  -- Verification details
  avr.status as verification_status,
  avr.approved_at,
  avr.approved_by,
  admin.full_name as approved_by_name,
  
  -- Statistics
  (SELECT COUNT(*) FROM listings WHERE owner_id = u.id) as total_listings,
  (SELECT COUNT(*) FROM listings WHERE owner_id = u.id AND available = true) as active_listings,
  (SELECT COUNT(*) FROM bookings b 
   JOIN listings l ON b.listing_id = l.id 
   WHERE l.owner_id = u.id) as total_bookings,
  (SELECT COUNT(*) FROM messages WHERE sender_id = u.id OR receiver_id = u.id) as total_messages
  
FROM users u
LEFT JOIN agent_verification_requests avr ON u.id = avr.user_id
LEFT JOIN users admin ON avr.approved_by = admin.id
WHERE u.role = 'agent'
AND avr.status = 'approved'
ORDER BY u.created_at DESC;

-- ============================================================================
-- QUERY 5: Export verified agents for web platform (CSV format ready)
-- ============================================================================

SELECT 
  u.email as "Email",
  u.full_name as "Full Name",
  u.university as "University",
  u.phone as "Phone",
  TO_CHAR(u.created_at, 'YYYY-MM-DD') as "Account Created",
  TO_CHAR(avr.approved_at, 'YYYY-MM-DD') as "Verified Date",
  (SELECT COUNT(*) FROM listings WHERE owner_id = u.id) as "Total Listings",
  (SELECT COUNT(*) FROM listings WHERE owner_id = u.id AND available = true) as "Active Listings"
FROM users u
LEFT JOIN agent_verification_requests avr ON u.id = avr.user_id
WHERE u.role = 'agent'
AND avr.status = 'approved'
ORDER BY avr.approved_at DESC;

-- ============================================================================
-- DOCUMENTATION: TEST ACCOUNTS FOR DEVELOPMENT/REVIEW
-- ============================================================================

/*
==============================================
TEST AGENT ACCOUNTS (From GOOGLE_PLAY_REVIEW_ACCESS.md)
==============================================

1. AGENT ACCOUNT (Pre-approved for testing):
   Email: googlereviewagent@unihouse.app
   Password: GoogleReviewAgent2026!
   Status: Should be APPROVED in agent_verification_requests
   
   Features:
   - Post new property listings
   - Upload property images
   - Edit/delete own listings
   - View listing analytics
   - Manage inquiries from students

2. STUDENT ACCOUNT (For comparison):
   Email: googlereview@unihouse.app
   Password: GoogleReview2026!
   
==============================================
IMPORTANT SECURITY NOTES:
==============================================

1. PASSWORDS CANNOT BE RETRIEVED:
   - Passwords are hashed using bcrypt/scrypt in Supabase Auth
   - They are stored ONLY in auth.users (encrypted)
   - NO SQL query can retrieve plain-text passwords
   - This is by design for security

2. TO RESET A PASSWORD:
   - Use Supabase Dashboard → Authentication → Users
   - Click on user → Send password reset email
   - Or use the app's "Forgot Password" feature

3. TO CREATE NEW TEST AGENTS:
   - Use the app's registration flow
   - Select "Agent" role during signup
   - Submit agent verification request
   - Admin approves the request
   - Agent can now access agent features

4. TO CHECK IF AN AGENT IS VERIFIED:
   - Run Query 1 or 2 above
   - Check if status = 'approved'

==============================================
WEB PLATFORM INTEGRATION:
==============================================

Use these functions (from WEB_PLATFORM_INTEGRATION.sql):

-- Get all verified agents
SELECT * FROM get_users_by_role('agent');

-- Search for specific agent
SELECT * FROM search_users('email@example.com', 'agent');

-- Get agent profile with statistics
SELECT * FROM get_user_profile('agent_user_id');

==============================================
*/

-- ============================================================================
-- FUNCTION: Create a function to easily check agent verification status
-- ============================================================================

CREATE OR REPLACE FUNCTION check_agent_verification_status(agent_email TEXT)
RETURNS TABLE (
  user_id UUID,
  email TEXT,
  full_name TEXT,
  role TEXT,
  verification_status TEXT,
  is_verified BOOLEAN,
  approved_at TIMESTAMP WITH TIME ZONE,
  total_listings BIGINT,
  active_listings BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    u.id as user_id,
    u.email,
    u.full_name,
    u.role,
    COALESCE(avr.status, 'no_request') as verification_status,
    CASE WHEN avr.status = 'approved' THEN TRUE ELSE FALSE END as is_verified,
    avr.approved_at,
    (SELECT COUNT(*)::BIGINT FROM listings WHERE owner_id = u.id) as total_listings,
    (SELECT COUNT(*)::BIGINT FROM listings WHERE owner_id = u.id AND available = true) as active_listings
  FROM users u
  LEFT JOIN agent_verification_requests avr ON u.id = avr.user_id
  WHERE u.email = agent_email
  AND u.role = 'agent';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION check_agent_verification_status TO authenticated;

-- ============================================================================
-- USAGE EXAMPLES:
-- ============================================================================

-- Check specific agent status
-- SELECT * FROM check_agent_verification_status('googlereviewagent@unihouse.app');

-- List all verified agents (simple)
-- SELECT email, full_name, university FROM users 
-- WHERE role = 'agent' 
-- AND id IN (SELECT user_id FROM agent_verification_requests WHERE status = 'approved');

-- ============================================================================
-- END OF SCRIPT
-- ============================================================================
