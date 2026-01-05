-- =====================================================
-- COMPREHENSIVE FEATURE MIGRATION
-- =====================================================
-- This migration adds:
-- 1. Advertising system (applications, payments, approvals)
-- 2. Seller ratings for marketplace
-- 3. Enhanced notifications
-- 4. Payment records and tracking
-- 5. Admin controls
-- 6. Welcome popup tracking
-- =====================================================

-- =====================================================
-- 1. ADVERTISING APPLICATIONS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS public.advertising_applications (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  student_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'expired')),
  duration_weeks INTEGER NOT NULL CHECK (duration_weeks > 0),
  amount_paid DECIMAL(10, 2) NOT NULL CHECK (amount_paid >= 0),
  payment_proof_url TEXT,
  payment_phone TEXT NOT NULL,
  start_date DATE,
  end_date DATE,
  approved_by UUID REFERENCES public.users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  rejection_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_advertising_student ON public.advertising_applications(student_id);
CREATE INDEX IF NOT EXISTS idx_advertising_status ON public.advertising_applications(status);
CREATE INDEX IF NOT EXISTS idx_advertising_dates ON public.advertising_applications(start_date, end_date);

-- =====================================================
-- 2. ADVERTISEMENTS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS public.advertisements (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  application_id UUID REFERENCES public.advertising_applications(id) ON DELETE CASCADE NOT NULL,
  student_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  images TEXT[] DEFAULT '{}',
  link_url TEXT,
  contact_info TEXT,
  views_count INTEGER DEFAULT 0,
  clicks_count INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_advertisements_student ON public.advertisements(student_id);
CREATE INDEX IF NOT EXISTS idx_advertisements_active ON public.advertisements(is_active);
CREATE INDEX IF NOT EXISTS idx_advertisements_dates ON public.advertisements(start_date, end_date);

-- =====================================================
-- 3. SELLER RATINGS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS public.seller_ratings (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  seller_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  buyer_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  marketplace_item_id UUID REFERENCES public.marketplace_items(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 0 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Prevent duplicate ratings for same transaction
  CONSTRAINT unique_seller_rating UNIQUE (seller_id, buyer_id, marketplace_item_id)
);

CREATE INDEX IF NOT EXISTS idx_seller_ratings_seller ON public.seller_ratings(seller_id);
CREATE INDEX IF NOT EXISTS idx_seller_ratings_buyer ON public.seller_ratings(buyer_id);
CREATE INDEX IF NOT EXISTS idx_seller_ratings_item ON public.seller_ratings(marketplace_item_id);

-- =====================================================
-- 4. PAYMENT RECORDS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS public.payment_records (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  booking_id UUID REFERENCES public.bookings(id) ON DELETE CASCADE,
  advertising_application_id UUID REFERENCES public.advertising_applications(id) ON DELETE CASCADE,
  amount DECIMAL(10, 2) NOT NULL CHECK (amount >= 0),
  payment_type TEXT NOT NULL CHECK (payment_type IN ('booking', 'advertising', 'other')),
  payment_method TEXT NOT NULL DEFAULT 'mobile_money',
  payment_phone TEXT NOT NULL,
  payment_proof_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  approved_by UUID REFERENCES public.users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  rejection_reason TEXT,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure at least one reference is provided
  CONSTRAINT payment_reference_check CHECK (
    (booking_id IS NOT NULL AND advertising_application_id IS NULL) OR
    (booking_id IS NULL AND advertising_application_id IS NOT NULL) OR
    (booking_id IS NULL AND advertising_application_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_payment_records_user ON public.payment_records(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_booking ON public.payment_records(booking_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_advertising ON public.payment_records(advertising_application_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_status ON public.payment_records(status);

-- =====================================================
-- 5. ADMIN MESSAGES TABLE (for admin-student chat)
-- =====================================================
CREATE TABLE IF NOT EXISTS public.admin_messages (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  conversation_id UUID NOT NULL,
  sender_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  receiver_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  message TEXT NOT NULL,
  attachments TEXT[] DEFAULT '{}',
  read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_messages_conversation ON public.admin_messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_admin_messages_sender ON public.admin_messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_admin_messages_receiver ON public.admin_messages(receiver_id);
CREATE INDEX IF NOT EXISTS idx_admin_messages_unread ON public.admin_messages(receiver_id, read) WHERE read = FALSE;

-- =====================================================
-- 6. ADMIN SETTINGS TABLE
-- =====================================================
CREATE TABLE IF NOT EXISTS public.admin_settings (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  setting_key TEXT UNIQUE NOT NULL,
  setting_value JSONB NOT NULL,
  description TEXT,
  updated_by UUID REFERENCES public.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert default settings
INSERT INTO public.admin_settings (setting_key, setting_value, description)
VALUES 
  ('allow_admin_signup', to_jsonb(true), 'Allow new admin registrations'),
  ('advertising_rate_per_week', to_jsonb(15::numeric), 'Cost per week for advertising in ZMW'),
  ('payment_phone_number', to_jsonb('0572090639'::text), 'Phone number for payments')
ON CONFLICT (setting_key) DO NOTHING;

-- =====================================================
-- 7. USER PREFERENCES TABLE (for welcome popup tracking)
-- =====================================================
CREATE TABLE IF NOT EXISTS public.user_preferences (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE UNIQUE NOT NULL,
  has_seen_welcome BOOLEAN DEFAULT FALSE,
  dark_mode_enabled BOOLEAN DEFAULT FALSE,
  notification_preferences JSONB DEFAULT '{"messages": true, "bookings": true, "listings": true, "approvals": true}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_preferences_user ON public.user_preferences(user_id);

-- =====================================================
-- 8. UPDATE NOTIFICATIONS TABLE (enhance existing)
-- =====================================================
-- Add new notification types
ALTER TABLE public.notifications 
DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE public.notifications 
ADD CONSTRAINT notifications_type_check 
CHECK (type IN ('booking', 'message', 'review', 'listing', 'marketplace', 'system', 'advertising', 'payment', 'approval'));

-- =====================================================
-- 9. ADD AVERAGE RATING TO USERS TABLE
-- =====================================================
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS average_rating DECIMAL(3, 2) DEFAULT 0.00,
ADD COLUMN IF NOT EXISTS total_ratings INTEGER DEFAULT 0;

-- =====================================================
-- 10. FUNCTIONS AND TRIGGERS
-- =====================================================

-- Function to update seller average rating
CREATE OR REPLACE FUNCTION update_seller_rating()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.users
  SET 
    average_rating = (
      SELECT COALESCE(AVG(rating), 0)
      FROM public.seller_ratings
      WHERE seller_id = NEW.seller_id
    ),
    total_ratings = (
      SELECT COUNT(*)
      FROM public.seller_ratings
      WHERE seller_id = NEW.seller_id
    )
  WHERE id = NEW.seller_id;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for seller rating updates
DROP TRIGGER IF EXISTS trigger_update_seller_rating ON public.seller_ratings;
CREATE TRIGGER trigger_update_seller_rating
AFTER INSERT OR UPDATE OR DELETE ON public.seller_ratings
FOR EACH ROW
EXECUTE FUNCTION update_seller_rating();

-- Function to auto-expire advertisements
CREATE OR REPLACE FUNCTION expire_advertisements()
RETURNS void AS $$
BEGIN
  UPDATE public.advertisements
  SET is_active = FALSE
  WHERE end_date < CURRENT_DATE AND is_active = TRUE;
  
  UPDATE public.advertising_applications
  SET status = 'expired'
  WHERE end_date < CURRENT_DATE AND status = 'approved';
END;
$$ LANGUAGE plpgsql;

-- Function to create notification
CREATE OR REPLACE FUNCTION create_notification(
  p_user_id UUID,
  p_type TEXT,
  p_title TEXT,
  p_message TEXT,
  p_data JSONB DEFAULT '{}'::jsonb,
  p_action_url TEXT DEFAULT NULL
)
RETURNS UUID AS $$
DECLARE
  v_notification_id UUID;
BEGIN
  INSERT INTO public.notifications (user_id, type, title, message, data, action_url)
  VALUES (p_user_id, p_type, p_title, p_message, p_data, p_action_url)
  RETURNING id INTO v_notification_id;
  
  RETURN v_notification_id;
END;
$$ LANGUAGE plpgsql;

-- Function to handle advertising approval
CREATE OR REPLACE FUNCTION approve_advertising_application(
  p_application_id UUID,
  p_admin_id UUID
)
RETURNS void AS $$
DECLARE
  v_student_id UUID;
  v_duration_weeks INTEGER;
BEGIN
  -- Get application details
  SELECT student_id, duration_weeks
  INTO v_student_id, v_duration_weeks
  FROM public.advertising_applications
  WHERE id = p_application_id;
  
  -- Update application
  UPDATE public.advertising_applications
  SET 
    status = 'approved',
    approved_by = p_admin_id,
    approved_at = NOW(),
    start_date = CURRENT_DATE,
    end_date = CURRENT_DATE + (v_duration_weeks || ' weeks')::interval
  WHERE id = p_application_id;
  
  -- Create notification
  PERFORM create_notification(
    v_student_id,
    'approval',
    'Advertising Application Approved',
    'Your advertising application has been approved! You can now create your advertisement.',
    jsonb_build_object('application_id', p_application_id),
    '/advertising/dashboard'
  );
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 11. ROW LEVEL SECURITY POLICIES
-- =====================================================

-- Enable RLS on new tables
ALTER TABLE public.advertising_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.advertisements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

-- Advertising Applications Policies
DROP POLICY IF EXISTS "Users can view own advertising applications" ON public.advertising_applications;
CREATE POLICY "Users can view own advertising applications"
  ON public.advertising_applications FOR SELECT
  USING (auth.uid() = student_id OR EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
  ));

DROP POLICY IF EXISTS "Students can create advertising applications" ON public.advertising_applications;
CREATE POLICY "Students can create advertising applications"
  ON public.advertising_applications FOR INSERT
  WITH CHECK (auth.uid() = student_id);

DROP POLICY IF EXISTS "Admins can update advertising applications" ON public.advertising_applications;
CREATE POLICY "Admins can update advertising applications"
  ON public.advertising_applications FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
  ));

-- Advertisements Policies
DROP POLICY IF EXISTS "Anyone can view active advertisements" ON public.advertisements;
CREATE POLICY "Anyone can view active advertisements"
  ON public.advertisements FOR SELECT
  USING (is_active = TRUE OR auth.uid() = student_id OR EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
  ));

DROP POLICY IF EXISTS "Students can manage own advertisements" ON public.advertisements;
CREATE POLICY "Students can manage own advertisements"
  ON public.advertisements FOR ALL
  USING (auth.uid() = student_id);

-- Seller Ratings Policies
DROP POLICY IF EXISTS "Anyone can view seller ratings" ON public.seller_ratings;
CREATE POLICY "Anyone can view seller ratings"
  ON public.seller_ratings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Buyers can create ratings" ON public.seller_ratings;
CREATE POLICY "Buyers can create ratings"
  ON public.seller_ratings FOR INSERT
  WITH CHECK (auth.uid() = buyer_id);

DROP POLICY IF EXISTS "Users can update own ratings" ON public.seller_ratings;
CREATE POLICY "Users can update own ratings"
  ON public.seller_ratings FOR UPDATE
  USING (auth.uid() = buyer_id);

-- Payment Records Policies
DROP POLICY IF EXISTS "Users can view own payment records" ON public.payment_records;
CREATE POLICY "Users can view own payment records"
  ON public.payment_records FOR SELECT
  USING (auth.uid() = user_id OR EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
  ));

DROP POLICY IF EXISTS "Users can create payment records" ON public.payment_records;
CREATE POLICY "Users can create payment records"
  ON public.payment_records FOR INSERT
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can update payment records" ON public.payment_records;
CREATE POLICY "Admins can update payment records"
  ON public.payment_records FOR UPDATE
  USING (EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
  ));

-- Admin Messages Policies
DROP POLICY IF EXISTS "Users can view own messages" ON public.admin_messages;
CREATE POLICY "Users can view own messages"
  ON public.admin_messages FOR SELECT
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

DROP POLICY IF EXISTS "Users can send messages" ON public.admin_messages;
CREATE POLICY "Users can send messages"
  ON public.admin_messages FOR INSERT
  WITH CHECK (auth.uid() = sender_id);

DROP POLICY IF EXISTS "Users can update own messages" ON public.admin_messages;
CREATE POLICY "Users can update own messages"
  ON public.admin_messages FOR UPDATE
  USING (auth.uid() = receiver_id);

-- Admin Settings Policies
DROP POLICY IF EXISTS "Anyone can view admin settings" ON public.admin_settings;
CREATE POLICY "Anyone can view admin settings"
  ON public.admin_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Only admins can update settings" ON public.admin_settings;
CREATE POLICY "Only admins can update settings"
  ON public.admin_settings FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
  ));

-- User Preferences Policies
DROP POLICY IF EXISTS "Users can manage own preferences" ON public.user_preferences;
CREATE POLICY "Users can manage own preferences"
  ON public.user_preferences FOR ALL
  USING (auth.uid() = user_id);

-- =====================================================
-- 12. STORAGE BUCKETS (if not exists)
-- =====================================================
-- Note: Run these in Supabase Dashboard > Storage

-- INSERT INTO storage.buckets (id, name, public)
-- VALUES ('payment-proofs', 'payment-proofs', false)
-- ON CONFLICT (id) DO NOTHING;

-- INSERT INTO storage.buckets (id, name, public)
-- VALUES ('advertisements', 'advertisements', true)
-- ON CONFLICT (id) DO NOTHING;

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================
-- Run this SQL in your Supabase SQL Editor
-- Then verify all tables and policies are created correctly
-- =====================================================
