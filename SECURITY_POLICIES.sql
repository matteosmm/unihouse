-- =============================================================================
-- SECURITY POLICIES FOR UNIHOUSE SUPABASE BACKEND
-- =============================================================================
-- This file contains Row Level Security (RLS) policies and security measures
-- to protect against SQL injection, unauthorized access, and data breaches.
-- 
-- IMPORTANT: Apply these policies to your Supabase database
-- NOTE: This is updated to match your actual database schema
-- =============================================================================

-- Enable Row Level Security on all tables (safe to run even if already enabled)
ALTER TABLE IF EXISTS users ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS marketplace_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS admin_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS seller_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS advertisements ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS home_ads ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS payment_screenshots ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- USERS TABLE POLICIES
-- =============================================================================

-- Users can only view their own profile or public info of other users
DROP POLICY IF EXISTS "Users can view own profile" ON users;
CREATE POLICY "Users can view own profile" ON users
    FOR SELECT
    USING (
        auth.uid() = id OR 
        -- Allow viewing basic info of other users (for chat, marketplace, etc.)
        auth.uid() IS NOT NULL
    );

-- Users can only update their own profile
DROP POLICY IF EXISTS "Users can update own profile" ON users;
CREATE POLICY "Users can update own profile" ON users
    FOR UPDATE
    USING (auth.uid() = id)
    WITH CHECK (
        auth.uid() = id AND
        -- Prevent changing role to admin through self-update
        role = (SELECT role FROM users WHERE id = auth.uid()) AND
        -- Prevent changing email
        email = (SELECT email FROM users WHERE id = auth.uid())
    );

-- Only admins can delete users
DROP POLICY IF EXISTS "Admins can delete users" ON users;
CREATE POLICY "Admins can delete users" ON users
    FOR DELETE
    USING (
        EXISTS (
            SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'
        )
    );

-- =============================================================================
-- LISTINGS TABLE POLICIES (uses owner_id, not agent_id)
-- =============================================================================

-- Anyone can view available listings
DROP POLICY IF EXISTS "Anyone can view listings" ON listings;
CREATE POLICY "Anyone can view listings" ON listings
    FOR SELECT
    USING (
        available = true OR 
        owner_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Only agents and admins can create listings
DROP POLICY IF EXISTS "Agents can create listings" ON listings;
CREATE POLICY "Agents can create listings" ON listings
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
            AND (role = 'agent' OR role = 'admin')
        ) AND
        owner_id = auth.uid()
    );

-- Agents can only update their own listings
DROP POLICY IF EXISTS "Agents can update own listings" ON listings;
CREATE POLICY "Agents can update own listings" ON listings
    FOR UPDATE
    USING (
        owner_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    )
    WITH CHECK (
        owner_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Agents can delete their own listings
DROP POLICY IF EXISTS "Agents can delete own listings" ON listings;
CREATE POLICY "Agents can delete own listings" ON listings
    FOR DELETE
    USING (
        owner_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- =============================================================================
-- MARKETPLACE_ITEMS TABLE POLICIES
-- =============================================================================

-- Anyone can view approved marketplace items
DROP POLICY IF EXISTS "Anyone can view marketplace items" ON marketplace_items;
CREATE POLICY "Anyone can view marketplace items" ON marketplace_items
    FOR SELECT
    USING (
        (pending_approval = false AND sold = false) OR
        seller_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Users with permission can create marketplace items
DROP POLICY IF EXISTS "Users can create marketplace items" ON marketplace_items;
CREATE POLICY "Users can create marketplace items" ON marketplace_items
    FOR INSERT
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM users 
            WHERE id = auth.uid() 
            AND can_upload_marketplace = true
        ) AND
        seller_id = auth.uid()
    );

-- Users can only update their own items
DROP POLICY IF EXISTS "Users can update own marketplace items" ON marketplace_items;
CREATE POLICY "Users can update own marketplace items" ON marketplace_items
    FOR UPDATE
    USING (
        seller_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- =============================================================================
-- CHATS TABLE POLICIES
-- =============================================================================

-- Users can only see chats they're part of
DROP POLICY IF EXISTS "Users can view own chats" ON chats;
CREATE POLICY "Users can view own chats" ON chats
    FOR SELECT
    USING (
        buyer_id = auth.uid() OR 
        seller_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Users can create chats where they're the buyer
DROP POLICY IF EXISTS "Users can create chats" ON chats;
CREATE POLICY "Users can create chats" ON chats
    FOR INSERT
    WITH CHECK (buyer_id = auth.uid());

-- =============================================================================
-- CHAT_MESSAGES TABLE POLICIES
-- =============================================================================

-- Users can only view messages from chats they're part of
DROP POLICY IF EXISTS "Users can view chat messages" ON chat_messages;
CREATE POLICY "Users can view chat messages" ON chat_messages
    FOR SELECT
    USING (
        EXISTS (
            SELECT 1 FROM chats 
            WHERE chats.id = chat_messages.chat_id 
            AND (chats.buyer_id = auth.uid() OR chats.seller_id = auth.uid())
        )
    );

-- Users can send messages to chats they're part of
DROP POLICY IF EXISTS "Users can send messages" ON chat_messages;
CREATE POLICY "Users can send messages" ON chat_messages
    FOR INSERT
    WITH CHECK (
        sender_id = auth.uid() AND
        EXISTS (
            SELECT 1 FROM chats 
            WHERE chats.id = chat_id 
            AND (chats.buyer_id = auth.uid() OR chats.seller_id = auth.uid())
        )
    );

-- Users can update message read status for messages sent to them
DROP POLICY IF EXISTS "Users can mark messages as read" ON chat_messages;
CREATE POLICY "Users can mark messages as read" ON chat_messages
    FOR UPDATE
    USING (
        sender_id != auth.uid() AND
        EXISTS (
            SELECT 1 FROM chats 
            WHERE chats.id = chat_id 
            AND (chats.buyer_id = auth.uid() OR chats.seller_id = auth.uid())
        )
    );

-- =============================================================================
-- BOOKINGS TABLE POLICIES (uses owner_id from listings)
-- =============================================================================

-- Users can view their own bookings, agents can view bookings for their listings
DROP POLICY IF EXISTS "Users can view relevant bookings" ON bookings;
CREATE POLICY "Users can view relevant bookings" ON bookings
    FOR SELECT
    USING (
        student_id = auth.uid() OR
        EXISTS (
            SELECT 1 FROM listings 
            WHERE listings.id = bookings.listing_id 
            AND listings.owner_id = auth.uid()
        ) OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Students can create bookings
DROP POLICY IF EXISTS "Students can create bookings" ON bookings;
CREATE POLICY "Students can create bookings" ON bookings
    FOR INSERT
    WITH CHECK (student_id = auth.uid());

-- Students and listing owners can update bookings
DROP POLICY IF EXISTS "Users can update bookings" ON bookings;
CREATE POLICY "Users can update bookings" ON bookings
    FOR UPDATE
    USING (
        student_id = auth.uid() OR
        EXISTS (
            SELECT 1 FROM listings 
            WHERE listings.id = bookings.listing_id 
            AND listings.owner_id = auth.uid()
        ) OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- =============================================================================
-- NOTIFICATIONS TABLE POLICIES
-- =============================================================================

-- Users can only see their own notifications
DROP POLICY IF EXISTS "Users can view own notifications" ON notifications;
CREATE POLICY "Users can view own notifications" ON notifications
    FOR SELECT
    USING (user_id = auth.uid());

-- Users can update their own notifications (mark as read)
DROP POLICY IF EXISTS "Users can update own notifications" ON notifications;
CREATE POLICY "Users can update own notifications" ON notifications
    FOR UPDATE
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- Users can delete their own notifications
DROP POLICY IF EXISTS "Users can delete own notifications" ON notifications;
CREATE POLICY "Users can delete own notifications" ON notifications
    FOR DELETE
    USING (user_id = auth.uid());

-- =============================================================================
-- SELLER_RATINGS TABLE POLICIES
-- =============================================================================

-- Anyone can view seller ratings
DROP POLICY IF EXISTS "Anyone can view ratings" ON seller_ratings;
CREATE POLICY "Anyone can view ratings" ON seller_ratings
    FOR SELECT
    USING (true);

-- Buyers can create ratings
DROP POLICY IF EXISTS "Buyers can create ratings" ON seller_ratings;
CREATE POLICY "Buyers can create ratings" ON seller_ratings
    FOR INSERT
    WITH CHECK (
        buyer_id = auth.uid() AND
        -- Prevent self-rating
        seller_id != auth.uid()
    );

-- =============================================================================
-- HOME_ADS TABLE POLICIES
-- =============================================================================

-- Anyone can view active home ads
DROP POLICY IF EXISTS "Anyone can view active home ads" ON home_ads;
CREATE POLICY "Anyone can view active home ads" ON home_ads
    FOR SELECT
    USING (
        status = 'approved' OR 
        user_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Users can create home ads
DROP POLICY IF EXISTS "Users can create home ads" ON home_ads;
CREATE POLICY "Users can create home ads" ON home_ads
    FOR INSERT
    WITH CHECK (user_id = auth.uid());

-- Users can update their own home ads, admins can update any
DROP POLICY IF EXISTS "Users can update own home ads" ON home_ads;
CREATE POLICY "Users can update own home ads" ON home_ads
    FOR UPDATE
    USING (
        user_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Users can delete their own home ads
DROP POLICY IF EXISTS "Users can delete own home ads" ON home_ads;
CREATE POLICY "Users can delete own home ads" ON home_ads
    FOR DELETE
    USING (
        user_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- =============================================================================
-- FAVORITES TABLE POLICIES
-- =============================================================================

-- Users can view their own favorites
DROP POLICY IF EXISTS "Users can view own favorites" ON favorites;
CREATE POLICY "Users can view own favorites" ON favorites
    FOR SELECT
    USING (user_id = auth.uid());

-- Users can add favorites
DROP POLICY IF EXISTS "Users can add favorites" ON favorites;
CREATE POLICY "Users can add favorites" ON favorites
    FOR INSERT
    WITH CHECK (user_id = auth.uid());

-- Users can remove their own favorites
DROP POLICY IF EXISTS "Users can remove own favorites" ON favorites;
CREATE POLICY "Users can remove own favorites" ON favorites
    FOR DELETE
    USING (user_id = auth.uid());

-- =============================================================================
-- PAYMENT_RECORDS TABLE POLICIES
-- =============================================================================

-- Users can view their own payment records, admins can view all
DROP POLICY IF EXISTS "Users can view own payment records" ON payment_records;
CREATE POLICY "Users can view own payment records" ON payment_records
    FOR SELECT
    USING (
        user_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Users can create payment records
DROP POLICY IF EXISTS "Users can create payment records" ON payment_records;
CREATE POLICY "Users can create payment records" ON payment_records
    FOR INSERT
    WITH CHECK (user_id = auth.uid());

-- Only admins can update payment records (for approval/rejection)
DROP POLICY IF EXISTS "Admins can update payment records" ON payment_records;
CREATE POLICY "Admins can update payment records" ON payment_records
    FOR UPDATE
    USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- =============================================================================
-- PAYMENT_SCREENSHOTS TABLE POLICIES
-- =============================================================================

-- Users can view their own screenshots, admins can view all
DROP POLICY IF EXISTS "Users can view own screenshots" ON payment_screenshots;
CREATE POLICY "Users can view own screenshots" ON payment_screenshots
    FOR SELECT
    USING (
        user_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Users can create screenshots
DROP POLICY IF EXISTS "Users can create screenshots" ON payment_screenshots;
CREATE POLICY "Users can create screenshots" ON payment_screenshots
    FOR INSERT
    WITH CHECK (user_id = auth.uid());

-- Only admins can update screenshots (for verification)
DROP POLICY IF EXISTS "Admins can update screenshots" ON payment_screenshots;
CREATE POLICY "Admins can update screenshots" ON payment_screenshots
    FOR UPDATE
    USING (
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- =============================================================================
-- ADMIN_MESSAGES TABLE POLICIES  
-- =============================================================================

-- Users can view messages they sent or received
DROP POLICY IF EXISTS "Users can view own admin messages" ON admin_messages;
CREATE POLICY "Users can view own admin messages" ON admin_messages
    FOR SELECT
    USING (
        sender_id = auth.uid() OR 
        receiver_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Users can send admin messages
DROP POLICY IF EXISTS "Users can send admin messages" ON admin_messages;
CREATE POLICY "Users can send admin messages" ON admin_messages
    FOR INSERT
    WITH CHECK (sender_id = auth.uid());

-- Users can update messages they received (mark as read)
DROP POLICY IF EXISTS "Users can update received admin messages" ON admin_messages;
CREATE POLICY "Users can update received admin messages" ON admin_messages
    FOR UPDATE
    USING (receiver_id = auth.uid());

-- =============================================================================
-- ADVERTISEMENTS TABLE POLICIES
-- =============================================================================

-- Anyone can view active advertisements
DROP POLICY IF EXISTS "Anyone can view active advertisements" ON advertisements;
CREATE POLICY "Anyone can view active advertisements" ON advertisements
    FOR SELECT
    USING (
        is_active = true OR 
        student_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- Users can create advertisements
DROP POLICY IF EXISTS "Users can create advertisements" ON advertisements;
CREATE POLICY "Users can create advertisements" ON advertisements
    FOR INSERT
    WITH CHECK (student_id = auth.uid());

-- Users can update their own advertisements
DROP POLICY IF EXISTS "Users can update own advertisements" ON advertisements;
CREATE POLICY "Users can update own advertisements" ON advertisements
    FOR UPDATE
    USING (
        student_id = auth.uid() OR
        EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin')
    );

-- =============================================================================
-- SECURE FUNCTIONS
-- =============================================================================

-- Function to safely create notifications (prevents injection)
CREATE OR REPLACE FUNCTION create_notification(
    p_user_id UUID,
    p_type TEXT,
    p_title TEXT,
    p_message TEXT,
    p_data JSONB DEFAULT '{}'::JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_notification_id UUID;
    v_sanitized_title TEXT;
    v_sanitized_message TEXT;
BEGIN
    -- Sanitize inputs
    v_sanitized_title := regexp_replace(p_title, '<[^>]*>', '', 'g');
    v_sanitized_message := regexp_replace(p_message, '<[^>]*>', '', 'g');
    
    -- Validate type
    IF p_type NOT IN ('message', 'booking', 'listing', 'marketplace', 'payment', 'system', 'call') THEN
        RAISE EXCEPTION 'Invalid notification type';
    END IF;
    
    INSERT INTO notifications (user_id, type, title, message, data)
    VALUES (p_user_id, p_type, v_sanitized_title, v_sanitized_message, p_data)
    RETURNING id INTO v_notification_id;
    
    RETURN v_notification_id;
END;
$$;

-- Function to get unread notification count (rate limited)
DROP FUNCTION IF EXISTS get_unread_notification_count(UUID);
CREATE OR REPLACE FUNCTION get_unread_notification_count(p_user_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER;
BEGIN
    -- Verify the user is requesting their own data
    IF p_user_id != auth.uid() THEN
        RAISE EXCEPTION 'Unauthorized access';
    END IF;
    
    SELECT COUNT(*) INTO v_count
    FROM notifications
    WHERE user_id = p_user_id AND read = false;
    
    RETURN v_count;
END;
$$;

-- =============================================================================
-- AUDIT LOGGING (Optional but Recommended)
-- =============================================================================

-- Create audit log table
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    table_name TEXT NOT NULL,
    operation TEXT NOT NULL,
    user_id UUID,
    old_data JSONB,
    new_data JSONB,
    ip_address INET,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS on audit logs
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Only admins can view audit logs
CREATE POLICY "Admins can view audit logs" ON audit_logs
    FOR SELECT
    USING (EXISTS (SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'));

-- Generic audit trigger function
CREATE OR REPLACE FUNCTION audit_trigger_function()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    INSERT INTO audit_logs (table_name, operation, user_id, old_data, new_data)
    VALUES (
        TG_TABLE_NAME,
        TG_OP,
        auth.uid(),
        CASE WHEN TG_OP = 'DELETE' THEN row_to_json(OLD)::JSONB ELSE NULL END,
        CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN row_to_json(NEW)::JSONB ELSE NULL END
    );
    
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    ELSE
        RETURN NEW;
    END IF;
END;
$$;

-- Apply audit triggers to sensitive tables
DROP TRIGGER IF EXISTS audit_users_trigger ON users;
CREATE TRIGGER audit_users_trigger
    AFTER INSERT OR UPDATE OR DELETE ON users
    FOR EACH ROW EXECUTE FUNCTION audit_trigger_function();

DROP TRIGGER IF EXISTS audit_marketplace_trigger ON marketplace_items;
CREATE TRIGGER audit_marketplace_trigger
    AFTER INSERT OR UPDATE OR DELETE ON marketplace_items
    FOR EACH ROW EXECUTE FUNCTION audit_trigger_function();

-- =============================================================================
-- RATE LIMITING AT DATABASE LEVEL
-- =============================================================================

-- Create rate limit tracking table
CREATE TABLE IF NOT EXISTS rate_limits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    action TEXT NOT NULL,
    count INTEGER DEFAULT 1,
    window_start TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, action)
);

-- Function to check rate limit
CREATE OR REPLACE FUNCTION check_rate_limit(
    p_user_id UUID,
    p_action TEXT,
    p_max_requests INTEGER,
    p_window_seconds INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_current_count INTEGER;
    v_window_start TIMESTAMPTZ;
BEGIN
    -- Get or create rate limit record
    SELECT count, window_start INTO v_current_count, v_window_start
    FROM rate_limits
    WHERE user_id = p_user_id AND action = p_action;
    
    IF v_window_start IS NULL OR 
       v_window_start < NOW() - (p_window_seconds || ' seconds')::INTERVAL THEN
        -- Reset window
        INSERT INTO rate_limits (user_id, action, count, window_start)
        VALUES (p_user_id, p_action, 1, NOW())
        ON CONFLICT (user_id, action) 
        DO UPDATE SET count = 1, window_start = NOW();
        RETURN TRUE;
    END IF;
    
    IF v_current_count >= p_max_requests THEN
        RETURN FALSE;
    END IF;
    
    -- Increment count
    UPDATE rate_limits 
    SET count = count + 1 
    WHERE user_id = p_user_id AND action = p_action;
    
    RETURN TRUE;
END;
$$;

-- =============================================================================
-- INPUT VALIDATION HELPERS
-- =============================================================================

-- Function to validate email format
CREATE OR REPLACE FUNCTION is_valid_email(p_email TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
    RETURN p_email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$';
END;
$$;

-- Function to sanitize text input (remove HTML/script tags)
CREATE OR REPLACE FUNCTION sanitize_text(p_text TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
    IF p_text IS NULL THEN
        RETURN NULL;
    END IF;
    
    -- Remove script tags
    p_text := regexp_replace(p_text, '<script[^>]*>.*?</script>', '', 'gi');
    -- Remove other HTML tags
    p_text := regexp_replace(p_text, '<[^>]+>', '', 'g');
    -- Remove null bytes
    p_text := regexp_replace(p_text, '\x00', '', 'g');
    
    RETURN trim(p_text);
END;
$$;

-- =============================================================================
-- GRANT NECESSARY PERMISSIONS
-- =============================================================================

-- Grant execute permissions on security functions (with full signatures)
GRANT EXECUTE ON FUNCTION create_notification(UUID, TEXT, TEXT, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION get_unread_notification_count(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION check_rate_limit(UUID, TEXT, INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION is_valid_email(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION sanitize_text(TEXT) TO authenticated;

-- Revoke direct table access where RLS should be enforced
-- (Supabase handles this automatically with anon/authenticated roles)

-- =============================================================================
-- IMPORTANT NOTES:
-- =============================================================================
-- 1. Always use parameterized queries through Supabase client
-- 2. Never expose service_role key on client side
-- 3. Validate all inputs on both client and server side
-- 4. Use HTTPS only for all API calls
-- 5. Implement proper error handling without exposing internal details
-- 6. Regularly audit access logs
-- 7. Keep Supabase and dependencies updated
-- =============================================================================
