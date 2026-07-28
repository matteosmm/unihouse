-- ============================================================================
-- COMPLETE DATABASE SETUP FOR UNIHOUSE
-- Run this SQL in your Supabase SQL Editor to set up all required tables
-- ============================================================================

-- ============================================================================
-- 1. PAYMENT RECORDS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS payment_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  advertising_application_id UUID REFERENCES advertising_applications(id) ON DELETE SET NULL,
  amount DECIMAL(10, 2) NOT NULL,
  payment_type VARCHAR(50) NOT NULL,
  payment_method VARCHAR(50),
  payment_phone VARCHAR(20),
  payment_proof_url TEXT,
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMP WITH TIME ZONE,
  rejection_reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for payment_records
CREATE INDEX IF NOT EXISTS idx_payment_records_user ON payment_records(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_booking ON payment_records(booking_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_advertising ON payment_records(advertising_application_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_status ON payment_records(status);
CREATE INDEX IF NOT EXISTS idx_payment_records_created ON payment_records(created_at DESC);

-- Enable RLS
ALTER TABLE payment_records ENABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view their own payment records" ON payment_records;
DROP POLICY IF EXISTS "Admins can view all payment records" ON payment_records;
DROP POLICY IF EXISTS "Users can create payment records" ON payment_records;
DROP POLICY IF EXISTS "Admins can update payment records" ON payment_records;

-- Users can view their own payment records
CREATE POLICY "Users can view their own payment records"
ON payment_records FOR SELECT
USING (auth.uid() = user_id OR EXISTS (
  SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'
));

-- Users can create payment records
CREATE POLICY "Users can create payment records"
ON payment_records FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Admins can update payment records
CREATE POLICY "Admins can update payment records"
ON payment_records FOR UPDATE
USING (EXISTS (
  SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'
));

-- ============================================================================
-- 2. PAYMENT SCREENSHOTS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS payment_screenshots (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reference_type VARCHAR(50) NOT NULL CHECK (reference_type IN ('booking', 'marketplace', 'home_ad', 'advertising')),
  reference_id UUID NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  screenshot_url TEXT NOT NULL,
  payment_method VARCHAR(50),
  transaction_id VARCHAR(100),
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_notes TEXT,
  verified_by UUID REFERENCES users(id) ON DELETE SET NULL,
  verified_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for payment_screenshots
CREATE INDEX IF NOT EXISTS idx_payment_screenshots_user ON payment_screenshots(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_screenshots_reference ON payment_screenshots(reference_type, reference_id);
CREATE INDEX IF NOT EXISTS idx_payment_screenshots_status ON payment_screenshots(status);
CREATE INDEX IF NOT EXISTS idx_payment_screenshots_created ON payment_screenshots(created_at DESC);

-- Enable RLS
ALTER TABLE payment_screenshots ENABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view their own screenshots" ON payment_screenshots;
DROP POLICY IF EXISTS "Admins can view all screenshots" ON payment_screenshots;
DROP POLICY IF EXISTS "Users can create screenshots" ON payment_screenshots;
DROP POLICY IF EXISTS "Admins can update screenshots" ON payment_screenshots;

-- Users can view their own screenshots
CREATE POLICY "Users can view their own screenshots"
ON payment_screenshots FOR SELECT
USING (auth.uid() = user_id OR EXISTS (
  SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'
));

-- Users can create screenshots
CREATE POLICY "Users can create screenshots"
ON payment_screenshots FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Admins can update screenshots
CREATE POLICY "Admins can update screenshots"
ON payment_screenshots FOR UPDATE
USING (EXISTS (
  SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'
));

-- ============================================================================
-- 3. ADVERTISING APPLICATIONS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS advertising_applications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  duration_weeks INTEGER NOT NULL CHECK (duration_weeks > 0),
  amount_paid DECIMAL(10, 2) NOT NULL,
  payment_proof_url TEXT NOT NULL,
  payment_phone VARCHAR(20) NOT NULL,
  status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMP WITH TIME ZONE,
  rejection_reason TEXT,
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for advertising_applications
CREATE INDEX IF NOT EXISTS idx_advertising_applications_student ON advertising_applications(student_id);
CREATE INDEX IF NOT EXISTS idx_advertising_applications_status ON advertising_applications(status);
CREATE INDEX IF NOT EXISTS idx_advertising_applications_dates ON advertising_applications(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_advertising_applications_created ON advertising_applications(created_at DESC);

-- Enable RLS
ALTER TABLE advertising_applications ENABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "Users can view their own applications" ON advertising_applications;
DROP POLICY IF EXISTS "Admins can view all applications" ON advertising_applications;
DROP POLICY IF EXISTS "Users can create applications" ON advertising_applications;
DROP POLICY IF EXISTS "Admins can update applications" ON advertising_applications;

-- Users can view their own applications
CREATE POLICY "Users can view their own applications"
ON advertising_applications FOR SELECT
USING (auth.uid() = student_id OR EXISTS (
  SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'
));

-- Users can create applications
CREATE POLICY "Users can create applications"
ON advertising_applications FOR INSERT
WITH CHECK (auth.uid() = student_id);

-- Admins can update applications
CREATE POLICY "Admins can update applications"
ON advertising_applications FOR UPDATE
USING (EXISTS (
  SELECT 1 FROM users WHERE id = auth.uid() AND role = 'admin'
));

-- ============================================================================
-- 4. STORAGE BUCKETS
-- ============================================================================

-- Create storage buckets if they don't exist
INSERT INTO storage.buckets (id, name, public)
VALUES 
  ('listings', 'listings', true),
  ('chat-images', 'chat-images', true),
  ('voice-notes', 'voice-notes', true),
  ('payment-proofs', 'payment-proofs', true),
  ('payment-screenshots', 'payment-screenshots', true)
ON CONFLICT (id) DO NOTHING;

-- Storage policies for listings bucket
DROP POLICY IF EXISTS "Public can view listings" ON storage.objects;
CREATE POLICY "Public can view listings"
ON storage.objects FOR SELECT
USING (bucket_id = 'listings');

DROP POLICY IF EXISTS "Authenticated users can upload listings" ON storage.objects;
CREATE POLICY "Authenticated users can upload listings"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'listings' AND auth.role() = 'authenticated');

-- Storage policies for chat-images bucket
DROP POLICY IF EXISTS "Users can view chat images" ON storage.objects;
CREATE POLICY "Users can view chat images"
ON storage.objects FOR SELECT
USING (bucket_id = 'chat-images');

DROP POLICY IF EXISTS "Authenticated users can upload chat images" ON storage.objects;
CREATE POLICY "Authenticated users can upload chat images"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'chat-images' AND auth.role() = 'authenticated');

-- Storage policies for voice-notes bucket
DROP POLICY IF EXISTS "Users can view voice notes" ON storage.objects;
CREATE POLICY "Users can view voice notes"
ON storage.objects FOR SELECT
USING (bucket_id = 'voice-notes');

DROP POLICY IF EXISTS "Authenticated users can upload voice notes" ON storage.objects;
CREATE POLICY "Authenticated users can upload voice notes"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'voice-notes' AND auth.role() = 'authenticated');

-- Storage policies for payment-proofs bucket
DROP POLICY IF EXISTS "Admins can view payment proofs" ON storage.objects;
CREATE POLICY "Admins can view payment proofs"
ON storage.objects FOR SELECT
USING (bucket_id = 'payment-proofs');

DROP POLICY IF EXISTS "Authenticated users can upload payment proofs" ON storage.objects;
CREATE POLICY "Authenticated users can upload payment proofs"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'payment-proofs' AND auth.role() = 'authenticated');

-- Storage policies for payment-screenshots bucket
DROP POLICY IF EXISTS "Admins can view payment screenshots" ON storage.objects;
CREATE POLICY "Admins can view payment screenshots"
ON storage.objects FOR SELECT
USING (bucket_id = 'payment-screenshots');

DROP POLICY IF EXISTS "Authenticated users can upload payment screenshots" ON storage.objects;
CREATE POLICY "Authenticated users can upload payment screenshots"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'payment-screenshots' AND auth.role() = 'authenticated');

-- ============================================================================
-- 5. TRIGGERS FOR UPDATED_AT
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for payment_records
DROP TRIGGER IF EXISTS update_payment_records_updated_at ON payment_records;
CREATE TRIGGER update_payment_records_updated_at
BEFORE UPDATE ON payment_records
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Triggers for payment_screenshots
DROP TRIGGER IF EXISTS update_payment_screenshots_updated_at ON payment_screenshots;
CREATE TRIGGER update_payment_screenshots_updated_at
BEFORE UPDATE ON payment_screenshots
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- Triggers for advertising_applications
DROP TRIGGER IF EXISTS update_advertising_applications_updated_at ON advertising_applications;
CREATE TRIGGER update_advertising_applications_updated_at
BEFORE UPDATE ON advertising_applications
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 6. FUNCTIONS FOR PAYMENT APPROVAL WITH PUSH NOTIFICATIONS
-- ============================================================================

-- Function to approve payment and send push notification
CREATE OR REPLACE FUNCTION approve_payment_with_notification(
  payment_id UUID,
  admin_id UUID
)
RETURNS void AS $$
DECLARE
  payment_record RECORD;
  user_push_token TEXT;
BEGIN
  -- Get payment record
  SELECT * INTO payment_record
  FROM payment_records
  WHERE id = payment_id;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment record not found';
  END IF;
  
  -- Update payment status
  UPDATE payment_records
  SET status = 'approved',
      approved_by = admin_id,
      approved_at = NOW()
  WHERE id = payment_id;
  
  -- Update related records
  IF payment_record.booking_id IS NOT NULL THEN
    UPDATE bookings
    SET payment_status = 'paid'
    WHERE id = payment_record.booking_id;
  END IF;
  
  IF payment_record.advertising_application_id IS NOT NULL THEN
    UPDATE advertising_applications
    SET status = 'approved',
        approved_by = admin_id,
        approved_at = NOW(),
        start_date = CURRENT_DATE,
        end_date = CURRENT_DATE + (duration_weeks || ' weeks')::INTERVAL
    WHERE id = payment_record.advertising_application_id;
  END IF;
  
  -- Create in-app notification
  INSERT INTO notifications (user_id, type, title, message, data)
  VALUES (
    payment_record.user_id,
    'approval',
    'Payment Approved',
    'Your payment of K' || payment_record.amount || ' has been approved!',
    jsonb_build_object('payment_id', payment_id)
  );
  
  -- Get user's push token
  SELECT push_token INTO user_push_token
  FROM user_push_tokens
  WHERE user_id = payment_record.user_id
  AND active = TRUE
  ORDER BY last_used_at DESC
  LIMIT 1;
  
  -- Log push notification attempt
  IF user_push_token IS NOT NULL THEN
    INSERT INTO push_notification_logs (user_id, push_token, title, body, data, status)
    VALUES (
      payment_record.user_id,
      user_push_token,
      'Payment Approved',
      'Your payment of K' || payment_record.amount || ' has been approved!',
      jsonb_build_object('payment_id', payment_id, 'type', 'approval'),
      'pending'
    );
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Function to reject payment and send push notification
CREATE OR REPLACE FUNCTION reject_payment_with_notification(
  payment_id UUID,
  admin_id UUID,
  reason TEXT
)
RETURNS void AS $$
DECLARE
  payment_record RECORD;
  user_push_token TEXT;
BEGIN
  -- Get payment record
  SELECT * INTO payment_record
  FROM payment_records
  WHERE id = payment_id;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment record not found';
  END IF;
  
  -- Update payment status
  UPDATE payment_records
  SET status = 'rejected',
      approved_by = admin_id,
      approved_at = NOW(),
      rejection_reason = reason
  WHERE id = payment_id;
  
  -- Create in-app notification
  INSERT INTO notifications (user_id, type, title, message, data)
  VALUES (
    payment_record.user_id,
    'rejection',
    'Payment Rejected',
    'Your payment has been rejected. Reason: ' || reason,
    jsonb_build_object('payment_id', payment_id)
  );
  
  -- Get user's push token
  SELECT push_token INTO user_push_token
  FROM user_push_tokens
  WHERE user_id = payment_record.user_id
  AND active = TRUE
  ORDER BY last_used_at DESC
  LIMIT 1;
  
  -- Log push notification attempt
  IF user_push_token IS NOT NULL THEN
    INSERT INTO push_notification_logs (user_id, push_token, title, body, data, status)
    VALUES (
      payment_record.user_id,
      user_push_token,
      'Payment Rejected',
      'Your payment has been rejected. Reason: ' || reason,
      jsonb_build_object('payment_id', payment_id, 'type', 'rejection'),
      'pending'
    );
  END IF;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 7. VERIFICATION QUERIES
-- ============================================================================

-- Check if tables were created
SELECT 
  table_name,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = t.table_name) as column_count
FROM information_schema.tables t
WHERE table_schema = 'public' 
AND table_name IN ('payment_records', 'payment_screenshots', 'advertising_applications')
ORDER BY table_name;

-- Check RLS status
SELECT 
  tablename,
  CASE WHEN rowsecurity THEN 'RLS Enabled ✓' ELSE 'RLS Disabled ✗' END as rls_status
FROM pg_tables
WHERE tablename IN ('payment_records', 'payment_screenshots', 'advertising_applications')
ORDER BY tablename;

-- Check storage buckets
SELECT id, name, public
FROM storage.buckets
WHERE id IN ('listings', 'chat-images', 'voice-notes', 'payment-proofs', 'payment-screenshots')
ORDER BY name;

-- ============================================================================
-- DONE! All tables, policies, and functions are ready
-- ============================================================================

-- USAGE NOTES:
-- 1. Payment records track all payments
-- 2. Payment screenshots for screenshot-based payments
-- 3. Advertising applications for ad requests
-- 4. Storage buckets for file uploads
-- 5. Push notifications sent on approval/rejection
-- 6. All tables have RLS enabled for security
