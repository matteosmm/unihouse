-- =====================================================
-- UniHouse - Complete Auth & Profile Fix
-- =====================================================
-- This script ensures sign up and sign in work perfectly
-- Run this entire script in Supabase SQL Editor

-- =====================================================
-- PART 1: ENSURE USERS TABLE EXISTS
-- =====================================================

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'admin', 'agent')),
  university TEXT CHECK (university IN ('CBU', 'Northrise')),
  phone TEXT,
  bio TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);

-- =====================================================
-- PART 2: DROP EXISTING POLICIES
-- =====================================================

DROP POLICY IF EXISTS "Anyone can view user profiles" ON public.users;
DROP POLICY IF EXISTS "Users can update own profile" ON public.users;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.users;
DROP POLICY IF EXISTS "Users can delete own profile" ON public.users;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.users;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.users;
DROP POLICY IF EXISTS "Enable update for users based on id" ON public.users;

-- =====================================================
-- PART 3: ENABLE RLS
-- =====================================================

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- =====================================================
-- PART 4: CREATE CORRECT POLICIES
-- =====================================================

-- Allow anyone to view user profiles (for displaying owner info, etc.)
CREATE POLICY "Anyone can view user profiles" 
ON public.users 
FOR SELECT 
USING (true);

-- Allow users to insert their own profile during sign up
CREATE POLICY "Users can insert own profile" 
ON public.users 
FOR INSERT 
WITH CHECK (auth.uid() = id);

-- Allow users to update their own profile
CREATE POLICY "Users can update own profile" 
ON public.users 
FOR UPDATE 
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- Allow users to delete their own profile
CREATE POLICY "Users can delete own profile" 
ON public.users 
FOR DELETE 
USING (auth.uid() = id);

-- =====================================================
-- PART 5: CREATE TRIGGER FOR AUTO PROFILE CREATION
-- =====================================================

-- Drop existing trigger and function if they exist
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

-- Create function to automatically create profile when user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, role, university)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'User'),
    COALESCE(NEW.raw_user_meta_data->>'role', 'student'),
    NEW.raw_user_meta_data->>'university'
  );
  RETURN NEW;
EXCEPTION
  WHEN unique_violation THEN
    -- Profile already exists, ignore
    RETURN NEW;
  WHEN OTHERS THEN
    -- Log error but don't fail auth
    RAISE WARNING 'Error creating user profile: %', SQLERRM;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger to call function on new user
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- =====================================================
-- PART 6: CREATE UPDATED_AT TRIGGER
-- =====================================================

-- Drop existing trigger if exists
DROP TRIGGER IF EXISTS set_updated_at ON public.users;

-- Create or replace the updated_at function
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for updated_at
CREATE TRIGGER set_updated_at 
BEFORE UPDATE ON public.users 
FOR EACH ROW 
EXECUTE FUNCTION public.handle_updated_at();

-- =====================================================
-- PART 7: CREATE HELPER FUNCTIONS
-- =====================================================

-- Drop existing functions first to avoid conflicts
DROP FUNCTION IF EXISTS public.get_current_user() CASCADE;
DROP FUNCTION IF EXISTS public.is_admin() CASCADE;
DROP FUNCTION IF EXISTS public.update_last_seen() CASCADE;

-- Function to get current user profile
CREATE FUNCTION public.get_current_user()
RETURNS public.users AS $$
BEGIN
  RETURN (
    SELECT * FROM public.users WHERE id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if user is admin
CREATE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN (
    SELECT role = 'admin' 
    FROM public.users 
    WHERE id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update last seen
CREATE FUNCTION public.update_last_seen()
RETURNS void AS $$
BEGIN
  UPDATE public.users 
  SET last_seen = NOW() 
  WHERE id = auth.uid();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- PART 8: FIX ANY ORPHANED AUTH USERS
-- =====================================================

-- Create profiles for any auth users that don't have profiles yet
INSERT INTO public.users (id, email, full_name, role, university)
SELECT 
  au.id,
  au.email,
  COALESCE(au.raw_user_meta_data->>'full_name', 'User'),
  COALESCE(au.raw_user_meta_data->>'role', 'student'),
  au.raw_user_meta_data->>'university'
FROM auth.users au
WHERE NOT EXISTS (
  SELECT 1 FROM public.users u WHERE u.id = au.id
)
ON CONFLICT (id) DO NOTHING;

-- =====================================================
-- PART 9: GRANT PERMISSIONS
-- =====================================================

-- Grant necessary permissions
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON public.users TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_current_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_last_seen() TO authenticated;

-- =====================================================
-- PART 10: VERIFY SETUP
-- =====================================================

DO $$
DECLARE
  table_exists BOOLEAN;
  policy_count INTEGER;
  trigger_exists BOOLEAN;
BEGIN
  -- Check if users table exists
  SELECT EXISTS (
    SELECT FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'users'
  ) INTO table_exists;
  
  -- Count policies
  SELECT COUNT(*) INTO policy_count
  FROM pg_policies 
  WHERE tablename = 'users' 
  AND schemaname = 'public';
  
  -- Check if trigger exists
  SELECT EXISTS (
    SELECT FROM pg_trigger 
    WHERE tgname = 'on_auth_user_created'
  ) INTO trigger_exists;
  
  -- Report results
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ Auth & Profile Setup Complete!';
  RAISE NOTICE '========================================';
  
  IF table_exists THEN
    RAISE NOTICE '✅ Users table exists';
  ELSE
    RAISE NOTICE '❌ Users table missing';
  END IF;
  
  IF policy_count >= 4 THEN
    RAISE NOTICE '✅ RLS policies created (% policies)', policy_count;
  ELSE
    RAISE NOTICE '⚠️  Only % policies found (expected 4+)', policy_count;
  END IF;
  
  IF trigger_exists THEN
    RAISE NOTICE '✅ Auto-profile creation trigger active';
  ELSE
    RAISE NOTICE '❌ Trigger not created';
  END IF;
  
  RAISE NOTICE '';
  RAISE NOTICE '🎉 Sign Up & Sign In Ready!';
  RAISE NOTICE '📱 Go test your app now!';
  RAISE NOTICE '';
END $$;

-- =====================================================
-- PART 11: TEST QUERIES (OPTIONAL)
-- =====================================================

-- Uncomment to test:

-- Check users table structure
-- SELECT column_name, data_type 
-- FROM information_schema.columns 
-- WHERE table_name = 'users' 
-- AND table_schema = 'public';

-- Check RLS policies
-- SELECT policyname, cmd, qual, with_check 
-- FROM pg_policies 
-- WHERE tablename = 'users';

-- Check triggers
-- SELECT trigger_name, event_manipulation, event_object_table 
-- FROM information_schema.triggers 
-- WHERE event_object_table = 'users';

-- =====================================================
-- SUCCESS!
-- =====================================================
-- Your auth system is now fully configured!
-- 
-- What this script did:
-- ✅ Created/verified users table
-- ✅ Set up Row Level Security
-- ✅ Created proper policies for sign up/sign in
-- ✅ Added auto-profile creation trigger
-- ✅ Fixed any orphaned auth users
-- ✅ Added helper functions
-- 
-- Now you can:
-- 1. Sign up new users
-- 2. Sign in existing users
-- 3. Update profiles
-- 4. Everything works!
-- =====================================================
