-- ============================================================================
-- MY BOOKINGS & PAYMENT RECORDS - DATABASE SCHEMA
-- Students can view their bookings and payment history
-- ============================================================================

-- 1. BOOKINGS TABLE (if not exists)
-- ============================================================================

CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_price DECIMAL(10, 2) NOT NULL,
  reservation_fee DECIMAL(10, 2) DEFAULT 0,
  status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'confirmed', 'cancelled', 'completed'
  payment_status VARCHAR(20) DEFAULT 'unpaid', -- 'unpaid', 'pending', 'paid'
  payment_method VARCHAR(50),
  payment_screenshot TEXT,
  screenshot_verified BOOLEAN DEFAULT FALSE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. PAYMENT RECORDS TABLE (if not exists)
-- ============================================================================

CREATE TABLE IF NOT EXISTS payment_records (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  advertising_application_id UUID REFERENCES advertising_applications(id) ON DELETE SET NULL,
  amount DECIMAL(10, 2) NOT NULL,
  payment_type VARCHAR(50) NOT NULL, -- 'booking', 'advertising', 'marketplace'
  payment_method VARCHAR(50), -- 'mobile_money', 'bank_transfer', 'cash'
  payment_phone VARCHAR(20),
  payment_proof_url TEXT,
  status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
  rejection_reason TEXT,
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. ADVERTISING APPLICATIONS TABLE (if not exists)
-- ============================================================================

CREATE TABLE IF NOT EXISTS advertising_applications (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  duration_weeks INTEGER NOT NULL,
  amount_paid DECIMAL(10, 2) NOT NULL,
  payment_proof_url TEXT,
  payment_phone VARCHAR(20),
  status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMP WITH TIME ZONE,
  start_date DATE,
  end_date DATE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- 4. INDEXES FOR PERFORMANCE
-- ============================================================================

-- Bookings indexes
CREATE INDEX IF NOT EXISTS idx_bookings_student ON bookings(student_id);
CREATE INDEX IF NOT EXISTS idx_bookings_listing ON bookings(listing_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_payment_status ON bookings(payment_status);
CREATE INDEX IF NOT EXISTS idx_bookings_created ON bookings(created_at DESC);

-- Payment records indexes
CREATE INDEX IF NOT EXISTS idx_payment_records_user ON payment_records(user_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_booking ON payment_records(booking_id);
CREATE INDEX IF NOT EXISTS idx_payment_records_status ON payment_records(status);
CREATE INDEX IF NOT EXISTS idx_payment_records_type ON payment_records(payment_type);
CREATE INDEX IF NOT EXISTS idx_payment_records_created ON payment_records(created_at DESC);

-- Advertising applications indexes
CREATE INDEX IF NOT EXISTS idx_advertising_student ON advertising_applications(student_id);
CREATE INDEX IF NOT EXISTS idx_advertising_status ON advertising_applications(status);
CREATE INDEX IF NOT EXISTS idx_advertising_dates ON advertising_applications(start_date, end_date);

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS on tables
ALTER TABLE bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE advertising_applications ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Students can view their own bookings" ON bookings;
DROP POLICY IF EXISTS "Students can create bookings" ON bookings;
DROP POLICY IF EXISTS "Students can update their own bookings" ON bookings;
DROP POLICY IF EXISTS "Users can view their own payment records" ON payment_records;
DROP POLICY IF EXISTS "Users can create payment records" ON payment_records;
DROP POLICY IF EXISTS "Students can view their own applications" ON advertising_applications;
DROP POLICY IF EXISTS "Students can create applications" ON advertising_applications;

-- Bookings policies
CREATE POLICY "Students can view their own bookings"
ON bookings FOR SELECT
USING (auth.uid() = student_id);

CREATE POLICY "Students can create bookings"
ON bookings FOR INSERT
WITH CHECK (auth.uid() = student_id);

CREATE POLICY "Students can update their own bookings"
ON bookings FOR UPDATE
USING (auth.uid() = student_id);

-- Payment records policies
CREATE POLICY "Users can view their own payment records"
ON payment_records FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can create payment records"
ON payment_records FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Advertising applications policies
CREATE POLICY "Students can view their own applications"
ON advertising_applications FOR SELECT
USING (auth.uid() = student_id);

CREATE POLICY "Students can create applications"
ON advertising_applications FOR INSERT
WITH CHECK (auth.uid() = student_id);

-- ============================================================================
-- 6. FUNCTIONS AND TRIGGERS
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers for updated_at
DROP TRIGGER IF EXISTS update_bookings_updated_at ON bookings;
CREATE TRIGGER update_bookings_updated_at
BEFORE UPDATE ON bookings
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_payment_records_updated_at ON payment_records;
CREATE TRIGGER update_payment_records_updated_at
BEFORE UPDATE ON payment_records
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_advertising_applications_updated_at ON advertising_applications;
CREATE TRIGGER update_advertising_applications_updated_at
BEFORE UPDATE ON advertising_applications
FOR EACH ROW
EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- 7. HELPER FUNCTIONS
-- ============================================================================

-- Function to get pending payments count for a student
CREATE OR REPLACE FUNCTION get_pending_payments_count(student_id UUID)
RETURNS INTEGER AS $$
DECLARE
  pending_count INTEGER;
BEGIN
  SELECT COUNT(*)
  INTO pending_count
  FROM bookings
  WHERE student_id = student_id
  AND payment_status IN ('unpaid', 'pending');
  
  RETURN COALESCE(pending_count, 0);
END;
$$ LANGUAGE plpgsql;

-- Function to get total amount spent by student
CREATE OR REPLACE FUNCTION get_total_spent(student_id UUID)
RETURNS DECIMAL AS $$
DECLARE
  total_amount DECIMAL(10, 2);
BEGIN
  SELECT COALESCE(SUM(amount), 0)
  INTO total_amount
  FROM payment_records
  WHERE user_id = student_id
  AND status = 'approved';
  
  RETURN total_amount;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 8. VERIFICATION QUERIES
-- ============================================================================

-- Check if tables exist
SELECT 
  table_name,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = t.table_name) as column_count
FROM information_schema.tables t
WHERE table_schema = 'public' 
AND table_name IN ('bookings', 'payment_records', 'advertising_applications')
ORDER BY table_name;

-- Check indexes
SELECT 
  tablename,
  COUNT(*) as index_count
FROM pg_indexes
WHERE tablename IN ('bookings', 'payment_records', 'advertising_applications')
GROUP BY tablename
ORDER BY tablename;

-- Check RLS policies
SELECT 
  tablename,
  COUNT(*) as policy_count
FROM pg_policies
WHERE tablename IN ('bookings', 'payment_records', 'advertising_applications')
GROUP BY tablename
ORDER BY tablename;

-- Check if RLS is enabled
SELECT 
  tablename,
  CASE WHEN rowsecurity THEN 'RLS Enabled ✓' ELSE 'RLS Disabled ✗' END as rls_status
FROM pg_tables
WHERE tablename IN ('bookings', 'payment_records', 'advertising_applications')
ORDER BY tablename;

-- ============================================================================
-- 9. SAMPLE QUERIES FOR TESTING
-- ============================================================================

-- Get all bookings for a student (replace 'student_id' with actual UUID)
-- SELECT 
--   b.*,
--   l.title as listing_title,
--   l.location as listing_location
-- FROM bookings b
-- JOIN listings l ON b.listing_id = l.id
-- WHERE b.student_id = 'student_id'
-- ORDER BY b.created_at DESC;

-- Get all payment records for a student
-- SELECT * FROM payment_records
-- WHERE user_id = 'student_id'
-- ORDER BY created_at DESC;

-- Get pending payments count
-- SELECT get_pending_payments_count('student_id');

-- Get total amount spent
-- SELECT get_total_spent('student_id');

-- ============================================================================
-- DONE! My Bookings & Payment Records System is ready
-- ============================================================================

-- USAGE NOTES:
-- 1. Students can view their bookings with listing details
-- 2. Students can see payment status for each booking
-- 3. Students can make payments for unpaid bookings
-- 4. Students can view all their payment records
-- 5. Payment records track bookings, advertising, and marketplace payments
-- 6. Admins can approve/reject payments via ManagePaymentsScreen
