-- ============================================================================
-- FIX AUTH + AGENT VERIFICATION PIPELINE (IDEMPOTENT)
-- ============================================================================
-- Apply this AFTER running INSPECT_AUTH_AND_AGENT_VERIFICATION.sql
-- This fixes:
-- 1) Missing user profiles after email verification
-- 2) Missing/hidden agent verification requests
-- 3) Constraint mismatches that silently break bootstrap trigger inserts
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1) Ensure required extension
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 2) Ensure users table has fields used by current app
-- ----------------------------------------------------------------------------
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS can_upload_marketplace BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS marketplace_permission_requested BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS push_token TEXT,
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- ----------------------------------------------------------------------------
-- 3) Expand users.university constraint to match app register options
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'users'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%university%'
  LOOP
    EXECUTE format('ALTER TABLE public.users DROP CONSTRAINT %I', r.conname);
  END LOOP;

  ALTER TABLE public.users
    ADD CONSTRAINT users_university_check
    CHECK (
      university IS NULL OR university IN (
        'CBU','CBU-SOM','Northrise','Mukuba','UNZA','ZAOU','Cavendish',
        'UNILUS','LAMU','ZCAS','Chalimbana','LMMU','DMI','Texila',
        'Mulungushi','VFUT','KNU','Mansa','ZCU','ICU','ZUT','ZESCO','Other'
      )
    );
END $$;

-- ----------------------------------------------------------------------------
-- 4) Ensure notifications type constraint covers app-used types
-- ----------------------------------------------------------------------------
ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check;

ALTER TABLE public.notifications
  ADD CONSTRAINT notifications_type_check
  CHECK (
    type IN (
      'booking',
      'message',
      'review',
      'listing',
      'marketplace',
      'system',
      'approval',
      'rejection',
      'advertising',
      'advertisement',
      'payment',
      'payment_approval',
      'agent_verification',
      'new_user',
      'chat',
      'comment',
      'like',
      'share',
      'incoming_call'
    )
  );

-- ----------------------------------------------------------------------------
-- 5) Create agent_verification_requests table if missing
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agent_verification_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  student_number TEXT NOT NULL,
  portal_password TEXT NOT NULL,
  mobile_line TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_verification_requests_status
  ON public.agent_verification_requests(status);

CREATE INDEX IF NOT EXISTS idx_agent_verification_requests_created_at
  ON public.agent_verification_requests(created_at DESC);

-- updated_at trigger helper
CREATE OR REPLACE FUNCTION public.handle_updated_at_generic()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_updated_at_agent_verification_requests ON public.agent_verification_requests;
CREATE TRIGGER set_updated_at_agent_verification_requests
BEFORE UPDATE ON public.agent_verification_requests
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at_generic();

-- ----------------------------------------------------------------------------
-- 6) RLS policies for agent_verification_requests
-- ----------------------------------------------------------------------------
ALTER TABLE public.agent_verification_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can insert own agent verification request" ON public.agent_verification_requests;
CREATE POLICY "Users can insert own agent verification request"
  ON public.agent_verification_requests
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can view own agent verification request" ON public.agent_verification_requests;
CREATE POLICY "Users can view own agent verification request"
  ON public.agent_verification_requests
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "Admins can update agent verification requests" ON public.agent_verification_requests;
CREATE POLICY "Admins can update agent verification requests"
  ON public.agent_verification_requests
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role = 'admin'
    )
  );

-- ----------------------------------------------------------------------------
-- 7) Canonical auth bootstrap trigger (profile + agent verification)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_agent_signup_bootstrap()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT := COALESCE(NEW.raw_user_meta_data->>'role', 'student');
  v_full_name TEXT := COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email, 'User');
  v_university TEXT := COALESCE(NEW.raw_user_meta_data->>'university', 'CBU');
  v_avatar_url TEXT := NEW.raw_user_meta_data->>'avatar_url';
  v_agent_verification JSONB := NEW.raw_user_meta_data->'agent_verification';
  v_student_number TEXT := NULLIF(COALESCE(v_agent_verification->>'student_number', ''), '');
  v_portal_password TEXT := NULLIF(COALESCE(v_agent_verification->>'portal_password', ''), '');
  v_mobile_line TEXT := NULLIF(COALESCE(v_agent_verification->>'mobile_line', ''), '');
BEGIN
  -- Always upsert profile first
  INSERT INTO public.users (
    id,
    email,
    full_name,
    role,
    university,
    avatar_url,
    can_upload_marketplace,
    marketplace_permission_requested
  )
  VALUES (
    NEW.id,
    NEW.email,
    v_full_name,
    v_role,
    v_university,
    v_avatar_url,
    (v_role IN ('admin', 'agent')),
    FALSE
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), users.full_name),
    role = COALESCE(NULLIF(EXCLUDED.role, ''), users.role),
    university = COALESCE(NULLIF(EXCLUDED.university, ''), users.university),
    avatar_url = COALESCE(EXCLUDED.avatar_url, users.avatar_url),
    can_upload_marketplace = COALESCE(EXCLUDED.can_upload_marketplace, users.can_upload_marketplace);

  -- Agent verification bootstrap
  IF v_role = 'agent'
     AND v_student_number IS NOT NULL
     AND v_portal_password IS NOT NULL
     AND v_mobile_line IS NOT NULL
     AND to_regclass('public.agent_verification_requests') IS NOT NULL
  THEN
    INSERT INTO public.agent_verification_requests (
      user_id,
      student_number,
      portal_password,
      mobile_line,
      status
    )
    VALUES (
      NEW.id,
      v_student_number,
      v_portal_password,
      v_mobile_line,
      'pending'
    )
    ON CONFLICT (user_id) DO NOTHING;

    -- Isolate admin-notification failures so they never rollback profile/request insert
    BEGIN
      IF to_regclass('public.notifications') IS NOT NULL THEN
        INSERT INTO public.notifications (user_id, type, title, message, data)
        SELECT
          u.id,
          'agent_verification',
          'New Agent Verification Request',
          v_full_name || ' (agent) has joined UniHouse from ' || v_university,
          jsonb_build_object('user_id', NEW.id, 'role', v_role, 'university', v_university)
        FROM public.users u
        WHERE u.role = 'admin';
      END IF;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Admin notification insert skipped for %, error: %', NEW.id, SQLERRM;
    END;
  END IF;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'handle_agent_signup_bootstrap failed for %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

-- keep only one signup trigger to avoid duplicate side effects
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_created_agent_bootstrap ON auth.users;

CREATE TRIGGER on_auth_user_created_agent_bootstrap
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_agent_signup_bootstrap();

-- ----------------------------------------------------------------------------
-- 8) Backfill missing profiles from auth.users
-- ----------------------------------------------------------------------------
INSERT INTO public.users (
  id,
  email,
  full_name,
  role,
  university,
  avatar_url,
  can_upload_marketplace,
  marketplace_permission_requested
)
SELECT
  au.id,
  au.email,
  COALESCE(au.raw_user_meta_data->>'full_name', 'User') AS full_name,
  COALESCE(au.raw_user_meta_data->>'role', 'student') AS role,
  COALESCE(au.raw_user_meta_data->>'university', 'CBU') AS university,
  au.raw_user_meta_data->>'avatar_url' AS avatar_url,
  COALESCE(au.raw_user_meta_data->>'role', 'student') IN ('admin', 'agent') AS can_upload_marketplace,
  FALSE AS marketplace_permission_requested
FROM auth.users au
LEFT JOIN public.users u ON u.id = au.id
WHERE u.id IS NULL
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 9) Backfill missing agent verification rows from metadata
-- ----------------------------------------------------------------------------
INSERT INTO public.agent_verification_requests (
  user_id,
  student_number,
  portal_password,
  mobile_line,
  status
)
SELECT
  au.id,
  NULLIF(COALESCE(au.raw_user_meta_data->'agent_verification'->>'student_number', ''), ''),
  NULLIF(COALESCE(au.raw_user_meta_data->'agent_verification'->>'portal_password', ''), ''),
  NULLIF(COALESCE(au.raw_user_meta_data->'agent_verification'->>'mobile_line', ''), ''),
  'pending'
FROM auth.users au
JOIN public.users u ON u.id = au.id
LEFT JOIN public.agent_verification_requests avr ON avr.user_id = au.id
WHERE u.role = 'agent'
  AND avr.id IS NULL
  AND NULLIF(COALESCE(au.raw_user_meta_data->'agent_verification'->>'student_number', ''), '') IS NOT NULL
  AND NULLIF(COALESCE(au.raw_user_meta_data->'agent_verification'->>'portal_password', ''), '') IS NOT NULL
  AND NULLIF(COALESCE(au.raw_user_meta_data->'agent_verification'->>'mobile_line', ''), '') IS NOT NULL
ON CONFLICT (user_id) DO NOTHING;

COMMIT;

-- ----------------------------------------------------------------------------
-- 10) Post-fix verification snapshot
-- ----------------------------------------------------------------------------
SELECT
  (SELECT COUNT(*) FROM auth.users) AS auth_users,
  (SELECT COUNT(*) FROM public.users) AS public_profiles,
  (SELECT COUNT(*) FROM auth.users au LEFT JOIN public.users u ON u.id = au.id WHERE u.id IS NULL) AS missing_profiles,
  (SELECT COUNT(*) FROM public.users WHERE role = 'agent') AS agent_profiles,
  (SELECT COUNT(*) FROM public.agent_verification_requests) AS agent_verification_rows,
  (SELECT COUNT(*) FROM public.agent_verification_requests WHERE status = 'pending') AS pending_agent_verifications;
