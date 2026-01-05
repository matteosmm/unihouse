-- =====================================================
-- FIX AGENT ADVERTISEMENT RLS POLICIES
-- =====================================================
-- Allow agents to upload advertisements and insert into advertisement tables

-- =====================================================
-- 1. FIX ADVERTISEMENTS TABLE POLICIES
-- =====================================================

-- Drop existing policies
DROP POLICY IF EXISTS "Anyone can view active advertisements" ON public.advertisements;
DROP POLICY IF EXISTS "Students can manage own advertisements" ON public.advertisements;
DROP POLICY IF EXISTS "Users can insert own advertisements" ON public.advertisements;
DROP POLICY IF EXISTS "Users can manage own advertisements" ON public.advertisements;
DROP POLICY IF EXISTS "Users can delete own advertisements" ON public.advertisements;

-- Anyone can view active advertisements
CREATE POLICY "Anyone can view active advertisements"
  ON public.advertisements FOR SELECT
  USING (is_active = TRUE OR auth.uid() = student_id OR EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role IN ('admin', 'agent', 'student')
  ));

-- All authenticated users can insert advertisements
CREATE POLICY "Users can insert own advertisements"
  ON public.advertisements FOR INSERT
  WITH CHECK (
    (auth.uid() = student_id OR auth.uid() IS NOT NULL) AND
    EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = auth.uid() AND role IN ('student', 'agent', 'admin')
    )
  );

-- Students and agents can manage their own advertisements
CREATE POLICY "Users can manage own advertisements"
  ON public.advertisements FOR UPDATE
  USING (auth.uid() = student_id);

CREATE POLICY "Users can delete own advertisements"
  ON public.advertisements FOR DELETE
  USING (auth.uid() = student_id);

-- =====================================================
-- 2. FIX HOME_ADS TABLE POLICIES (if RLS is enabled)
-- =====================================================

-- Check if home_ads table exists and enable RLS if needed
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'home_ads') THEN
    -- Enable RLS if not already enabled
    ALTER TABLE public.home_ads ENABLE ROW LEVEL SECURITY;
    
    -- Drop existing policies
    DROP POLICY IF EXISTS "Anyone can view home ads" ON public.home_ads;
    DROP POLICY IF EXISTS "Users can insert home ads" ON public.home_ads;
    DROP POLICY IF EXISTS "Users can update own home ads" ON public.home_ads;
    DROP POLICY IF EXISTS "Users can delete own home ads" ON public.home_ads;
    DROP POLICY IF EXISTS "Admins can manage home ads" ON public.home_ads;
    
    -- Anyone can view approved home ads
    CREATE POLICY "Anyone can view home ads"
      ON public.home_ads FOR SELECT
      USING (status = 'approved' OR auth.uid() = user_id OR EXISTS (
        SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
      ));
    
    -- All authenticated users can insert home ads
    CREATE POLICY "Users can insert home ads"
      ON public.home_ads FOR INSERT
      WITH CHECK (
        auth.uid() = user_id AND
        EXISTS (
          SELECT 1 FROM public.users 
          WHERE id = auth.uid() AND role IN ('admin', 'agent', 'student')
        )
      );
    
    -- Users can update their own home ads
    CREATE POLICY "Users can update own home ads"
      ON public.home_ads FOR UPDATE
      USING (auth.uid() = user_id);
    
    -- Users can delete their own home ads
    CREATE POLICY "Users can delete own home ads"
      ON public.home_ads FOR DELETE
      USING (auth.uid() = user_id);
    
    -- Admins can manage all home ads
    CREATE POLICY "Admins can manage home ads"
      ON public.home_ads FOR ALL
      USING (EXISTS (
        SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
      ));
  END IF;
END $$;

-- =====================================================
-- VERIFICATION
-- =====================================================
-- Check that policies are in place
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  qual,
  with_check
FROM pg_policies
WHERE tablename IN ('advertisements', 'home_ads')
ORDER BY tablename, policyname;
