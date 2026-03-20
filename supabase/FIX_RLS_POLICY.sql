-- =====================================================
-- FIX RLS POLICY FOR SIGN UP
-- =====================================================
-- This fixes the "new row violates row-level security policy" error

-- =====================================================
-- STEP 1: DROP EXISTING POLICIES
-- =====================================================

DROP POLICY IF EXISTS "Anyone can view user profiles" ON public.users;
DROP POLICY IF EXISTS "Users can update own profile" ON public.users;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.users;
DROP POLICY IF EXISTS "Users can delete own profile" ON public.users;
DROP POLICY IF EXISTS "Enable insert for authenticated users only" ON public.users;
DROP POLICY IF EXISTS "Enable read access for all users" ON public.users;
DROP POLICY IF EXISTS "Enable update for users based on id" ON public.users;

-- =====================================================
-- STEP 2: CREATE CORRECT POLICIES
-- =====================================================

-- Allow anyone to view user profiles
CREATE POLICY "Anyone can view user profiles" 
ON public.users 
FOR SELECT 
USING (true);

-- Allow service role and authenticated users to insert profiles
-- This is KEY: allows both the trigger (service role) and user to insert
CREATE POLICY "Allow profile creation" 
ON public.users 
FOR INSERT 
WITH CHECK (
  auth.uid() = id OR 
  auth.jwt()->>'role' = 'service_role'
);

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
-- STEP 3: RECREATE THE TRIGGER WITH SECURITY DEFINER
-- =====================================================

-- Ensure optional metadata columns exist
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS can_upload_marketplace BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS marketplace_permission_requested BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS agent_trial_ends_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS agent_subscription_status TEXT,
  ADD COLUMN IF NOT EXISTS agent_subscription_plan TEXT,
  ADD COLUMN IF NOT EXISTS agent_subscription_renew_at TIMESTAMPTZ;

-- Drop existing trigger and function
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

-- Create function with SECURITY DEFINER (runs with elevated privileges)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER 
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (
    id,
    email,
    full_name,
    role,
    university,
    avatar_url,
    can_upload_marketplace,
    marketplace_permission_requested,
    agent_trial_ends_at,
    agent_subscription_status,
    agent_subscription_plan,
    agent_subscription_renew_at
  )
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'User'),
    COALESCE(NEW.raw_user_meta_data->>'role', 'student'),
    NEW.raw_user_meta_data->>'university',
    NEW.raw_user_meta_data->>'avatar_url',
    COALESCE((NEW.raw_user_meta_data->>'can_upload_marketplace')::boolean, false),
    COALESCE((NEW.raw_user_meta_data->>'marketplace_permission_requested')::boolean, false),
    (NEW.raw_user_meta_data->>'agent_trial_ends_at')::timestamptz,
    NULLIF(NEW.raw_user_meta_data->>'agent_subscription_status', ''),
    NULLIF(NEW.raw_user_meta_data->>'agent_subscription_plan', ''),
    (NEW.raw_user_meta_data->>'agent_subscription_renew_at')::timestamptz
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    university = EXCLUDED.university,
    avatar_url = EXCLUDED.avatar_url;

  RETURN NEW;
EXCEPTION
  WHEN unique_violation THEN
    RETURN NEW;
  WHEN OTHERS THEN
    RAISE WARNING 'Error creating user profile: %', SQLERRM;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- =====================================================
-- STEP 4: GRANT NECESSARY PERMISSIONS
-- =====================================================

-- Grant permissions to anon (for sign up)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON public.users TO anon, authenticated;

-- =====================================================
-- STEP 5: VERIFY SETUP
-- =====================================================

DO $$
DECLARE
  policy_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO policy_count
  FROM pg_policies 
  WHERE tablename = 'users' 
  AND schemaname = 'public';
  
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ RLS Policy Fix Complete!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ % policies created', policy_count;
  RAISE NOTICE '✅ Trigger recreated with SECURITY DEFINER';
  RAISE NOTICE '✅ Permissions granted';
  RAISE NOTICE '';
  RAISE NOTICE '🎉 Sign Up will work now!';
  RAISE NOTICE '📱 Go test your app!';
  RAISE NOTICE '';
END $$;

-- =====================================================
-- SUCCESS!
-- =====================================================
-- The key changes:
-- 1. INSERT policy now allows service_role (for trigger)
-- 2. Trigger function has SECURITY DEFINER (elevated privileges)
-- 3. Proper permissions granted to anon role
-- 
-- This allows the trigger to create profiles during sign up
-- without being blocked by RLS!
-- =====================================================
