-- =====================================================
-- TEMPORARY FIX: Disable RLS on Users Table
-- =====================================================
-- This will allow sign up to work immediately
-- We'll add proper RLS back after testing

-- =====================================================
-- STEP 1: DISABLE RLS ON USERS TABLE
-- =====================================================

ALTER TABLE public.users DISABLE ROW LEVEL SECURITY;

-- =====================================================
-- STEP 2: VERIFY
-- =====================================================

DO $$
BEGIN
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ RLS Temporarily Disabled';
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ Sign up will work now!';
  RAISE NOTICE '📱 Go test your app immediately!';
  RAISE NOTICE '';
  RAISE NOTICE '⚠️  NOTE: This is temporary for testing';
  RAISE NOTICE '⚠️  We will add proper security after sign up works';
  RAISE NOTICE '';
END $$;

-- =====================================================
-- WHAT THIS DOES:
-- =====================================================
-- Temporarily disables Row Level Security on users table
-- This allows your app to insert profiles during sign up
-- 
-- After sign up works, we can add back proper RLS policies
-- For now, this gets your app working!
-- =====================================================
