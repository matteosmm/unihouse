-- ============================================================================
-- COMPLETE ADVERTISING SYSTEM - DATABASE SCHEMA
-- Students apply, pay, get approved, create ads, ads expire automatically
-- ============================================================================

-- 1. ADVERTISEMENTS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS advertisements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  application_id UUID NOT NULL REFERENCES advertising_applications(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  images TEXT[] NOT NULL,
  link_url TEXT,
  contact_info VARCHAR(200) NOT NULL,
  views_count INTEGER DEFAULT 0,
  clicks_count INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================================================
-- 2. INDEXES FOR PERFORMANCE
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_advertisements_application ON advertisements(application_id);
CREATE INDEX IF NOT EXISTS idx_advertisements_student ON advertisements(student_id);
CREATE INDEX IF NOT EXISTS idx_advertisements_active ON advertisements(is_active);
CREATE INDEX IF NOT EXISTS idx_advertisements_dates ON advertisements(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_advertisements_end_date ON advertisements(end_date);
CREATE INDEX IF NOT EXISTS idx_advertisements_created ON advertisements(created_at DESC);

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS
ALTER TABLE advertisements ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Anyone can view active advertisements" ON advertisements;
DROP POLICY IF EXISTS "Students can view their own advertisements" ON advertisements;
DROP POLICY IF EXISTS "Students can create their own advertisements" ON advertisements;
DROP POLICY IF EXISTS "Students can update their own advertisements" ON advertisements;

-- Anyone can view active, non-expired advertisements
CREATE POLICY "Anyone can view active advertisements"
ON advertisements FOR SELECT
USING (
  is_active = TRUE 
  AND end_date >= CURRENT_DATE
);

-- Students can view their own advertisements (even if inactive/expired)
CREATE POLICY "Students can view their own advertisements"
ON advertisements FOR SELECT
USING (auth.uid() = student_id);

-- Students can create advertisements (if they have approved application)
CREATE POLICY "Students can create their own advertisements"
ON advertisements FOR INSERT
WITH CHECK (
  auth.uid() = student_id
  AND EXISTS (
    SELECT 1 FROM advertising_applications
    WHERE id = application_id
    AND student_id = auth.uid()
    AND status = 'approved'
  )
);

-- Students can update their own advertisements
CREATE POLICY "Students can update their own advertisements"
ON advertisements FOR UPDATE
USING (auth.uid() = student_id)
WITH CHECK (auth.uid() = student_id);

-- ============================================================================
-- 4. FUNCTIONS AND TRIGGERS
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_advertisements_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger for updated_at
DROP TRIGGER IF EXISTS trigger_update_advertisements_updated_at ON advertisements;
CREATE TRIGGER trigger_update_advertisements_updated_at
BEFORE UPDATE ON advertisements
FOR EACH ROW
EXECUTE FUNCTION update_advertisements_updated_at();

-- Function to automatically deactivate expired advertisements
CREATE OR REPLACE FUNCTION deactivate_expired_advertisements()
RETURNS void AS $$
BEGIN
  UPDATE advertisements
  SET is_active = FALSE
  WHERE end_date < CURRENT_DATE
  AND is_active = TRUE;
END;
$$ LANGUAGE plpgsql;

-- Function to increment view count
CREATE OR REPLACE FUNCTION increment_ad_views(ad_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE advertisements
  SET views_count = views_count + 1
  WHERE id = ad_id;
END;
$$ LANGUAGE plpgsql;

-- Function to increment click count
CREATE OR REPLACE FUNCTION increment_ad_clicks(ad_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE advertisements
  SET clicks_count = clicks_count + 1
  WHERE id = ad_id;
END;
$$ LANGUAGE plpgsql;

-- Function to get active advertisements for home screen
CREATE OR REPLACE FUNCTION get_active_advertisements(limit_count INTEGER DEFAULT 10)
RETURNS TABLE (
  id UUID,
  title VARCHAR,
  description TEXT,
  images TEXT[],
  link_url TEXT,
  contact_info VARCHAR,
  views_count INTEGER,
  clicks_count INTEGER,
  end_date DATE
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
    a.views_count,
    a.clicks_count,
    a.end_date
  FROM advertisements a
  WHERE a.is_active = TRUE
  AND a.end_date >= CURRENT_DATE
  ORDER BY a.created_at DESC
  LIMIT limit_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- 5. SCHEDULED JOB (Run daily to deactivate expired ads)
-- ============================================================================

-- Note: This needs to be set up in Supabase Dashboard → Database → Cron Jobs
-- Or you can manually run: SELECT deactivate_expired_advertisements();

-- Example cron job (add via Supabase Dashboard):
-- Schedule: 0 0 * * * (daily at midnight)
-- SQL: SELECT deactivate_expired_advertisements();

-- ============================================================================
-- 6. VERIFICATION QUERIES
-- ============================================================================

-- Check if table was created
SELECT 
  table_name,
  (SELECT COUNT(*) FROM information_schema.columns WHERE table_name = 'advertisements') as column_count
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name = 'advertisements';

-- Check indexes
SELECT 
  indexname,
  indexdef
FROM pg_indexes
WHERE tablename = 'advertisements'
ORDER BY indexname;

-- Check RLS policies
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  cmd
FROM pg_policies
WHERE tablename = 'advertisements'
ORDER BY policyname;

-- Check if RLS is enabled
SELECT 
  tablename,
  CASE WHEN rowsecurity THEN 'RLS Enabled ✓' ELSE 'RLS Disabled ✗' END as rls_status
FROM pg_tables
WHERE tablename = 'advertisements';

-- ============================================================================
-- 7. SAMPLE QUERIES FOR TESTING
-- ============================================================================

-- Get all active advertisements
-- SELECT * FROM get_active_advertisements(10);

-- Get advertisements for a specific student
-- SELECT * FROM advertisements
-- WHERE student_id = 'student_id'
-- ORDER BY created_at DESC;

-- Manually deactivate expired ads
-- SELECT deactivate_expired_advertisements();

-- Increment views for an ad
-- SELECT increment_ad_views('ad_id');

-- Increment clicks for an ad
-- SELECT increment_ad_clicks('ad_id');

-- Check expired but still active ads (should be none after running deactivate function)
-- SELECT id, title, end_date, is_active
-- FROM advertisements
-- WHERE end_date < CURRENT_DATE
-- AND is_active = TRUE;

-- ============================================================================
-- 8. STORAGE BUCKET SETUP
-- ============================================================================

-- Make sure to create the 'advertisements' storage bucket in Supabase:
-- 1. Go to Storage in Supabase Dashboard
-- 2. Create new bucket named 'advertisements'
-- 3. Set it to public
-- 4. Configure RLS policies for the bucket

-- Example bucket policy (add via Supabase Dashboard):
-- Policy name: "Anyone can view advertisement images"
-- SELECT operation
-- Policy: true

-- Policy name: "Students can upload advertisement images"
-- INSERT operation
-- Policy: auth.role() = 'authenticated'

-- ============================================================================
-- DONE! Advertising System is ready
-- ============================================================================

-- USAGE NOTES:
-- 1. Students apply for advertising via ApplyAdvertisingScreen
-- 2. Admin approves application and sets start_date/end_date
-- 3. Student creates advertisement via AdvertisingDashboardScreen
-- 4. Advertisement appears on home screen for all users
-- 5. Views and clicks are tracked automatically
-- 6. Advertisement automatically deactivates when end_date is reached
-- 7. Student can view stats (views, clicks, days remaining) in dashboard
-- 8. Student can edit advertisement anytime before expiry

-- AUTOMATIC EXPIRY:
-- - Set up a cron job in Supabase to run deactivate_expired_advertisements() daily
-- - Or run it manually when needed
-- - Expired ads won't show on home screen even if is_active is TRUE
