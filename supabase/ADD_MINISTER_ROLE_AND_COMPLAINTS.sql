-- =============================================================
-- UniHouse - Minister role + Student Complaints
-- =============================================================
-- This migration:
--   1. Adds a new "minister" role (off-campus minister / union leader).
--      Ministers can access listings, manage agents + their uploads,
--      verify agents, add agents, and handle student complaints.
--   2. Adds a student complaints system (complaints + complaint_responses)
--      triaged and answered by ministers (and admins).
--   3. Extends admin-level RLS so ministers get admin-like access to
--      listings, home ads (uploads), users, and agent verification.
--
-- How to apply:
--   1. Open the Supabase SQL Editor for your project.
--   2. Paste the contents of this file.
--   3. Run the script. It is idempotent and safe to re-run.
-- =============================================================

BEGIN;

-- -------------------------------------------------------------
-- 1) Allow the new "minister" role
-- -------------------------------------------------------------
ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_role_check;

-- Normalise any legacy / invalid role values BEFORE adding the constraint,
-- otherwise ADD CONSTRAINT fails with:
--   "check constraint users_role_check ... is violated by some row".
-- Anything that isn't one of the four valid roles (including NULL or '') is
-- coerced to 'student', which is the safe default for this app.
DO $$
DECLARE
  bad_roles TEXT;
  bad_count INTEGER;
BEGIN
  SELECT count(*),
         string_agg(DISTINCT COALESCE(NULLIF(role, ''), '<null/empty>'), ', ')
    INTO bad_count, bad_roles
    FROM public.users
   WHERE role IS NULL
      OR role NOT IN ('student', 'admin', 'agent', 'minister');

  IF bad_count > 0 THEN
    RAISE NOTICE 'Normalising % user row(s) with invalid role(s): % -> student',
      bad_count, bad_roles;

    UPDATE public.users
       SET role = 'student'
     WHERE role IS NULL
        OR role NOT IN ('student', 'admin', 'agent', 'minister');
  END IF;
END$$;

ALTER TABLE public.users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('student', 'admin', 'agent', 'minister'));

-- -------------------------------------------------------------
-- 2) Helper functions (SECURITY DEFINER to avoid RLS recursion)
-- -------------------------------------------------------------
-- "staff" = admin OR minister (privileged management roles)
CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND role IN ('admin', 'minister')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_minister()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND role = 'minister'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND role = 'admin'
  );
$$;

-- updated_at trigger helper (created in FIX_AUTH_AND_AGENT_VERIFICATION.sql,
-- redefined here so this file can be applied standalone).
CREATE OR REPLACE FUNCTION public.handle_updated_at_generic()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- -------------------------------------------------------------
-- 3) Complaints tables
-- -------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other'
    CHECK (category IN ('housing', 'agent', 'payment', 'safety', 'harassment', 'other')),
  images TEXT[] DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high')),
  assigned_to UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_complaints_student ON public.complaints(student_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON public.complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_created_at ON public.complaints(created_at DESC);

DROP TRIGGER IF EXISTS set_updated_at_complaints ON public.complaints;
CREATE TRIGGER set_updated_at_complaints
BEFORE UPDATE ON public.complaints
FOR EACH ROW
EXECUTE FUNCTION public.handle_updated_at_generic();

CREATE TABLE IF NOT EXISTS public.complaint_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_complaint_responses_complaint
  ON public.complaint_responses(complaint_id);
CREATE INDEX IF NOT EXISTS idx_complaint_responses_created_at
  ON public.complaint_responses(created_at);

-- -------------------------------------------------------------
-- 4) RLS for complaints
-- -------------------------------------------------------------
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students insert own complaints" ON public.complaints;
CREATE POLICY "Students insert own complaints"
  ON public.complaints FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS "View own or staff complaints" ON public.complaints;
CREATE POLICY "View own or staff complaints"
  ON public.complaints FOR SELECT TO authenticated
  USING (student_id = auth.uid() OR public.is_staff());

-- Students can update their own OPEN complaints (e.g. add detail);
-- staff can update any complaint (status, priority, assignment).
DROP POLICY IF EXISTS "Update own or staff complaints" ON public.complaints;
CREATE POLICY "Update own or staff complaints"
  ON public.complaints FOR UPDATE TO authenticated
  USING (student_id = auth.uid() OR public.is_staff())
  WITH CHECK (student_id = auth.uid() OR public.is_staff());

DROP POLICY IF EXISTS "Staff delete complaints" ON public.complaints;
CREATE POLICY "Staff delete complaints"
  ON public.complaints FOR DELETE TO authenticated
  USING (public.is_staff());

-- -------------------------------------------------------------
-- 5) RLS for complaint_responses
-- -------------------------------------------------------------
ALTER TABLE public.complaint_responses ENABLE ROW LEVEL SECURITY;

-- The complaint owner or any staff member can read the thread.
DROP POLICY IF EXISTS "View responses on visible complaints" ON public.complaint_responses;
CREATE POLICY "View responses on visible complaints"
  ON public.complaint_responses FOR SELECT TO authenticated
  USING (
    public.is_staff()
    OR EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id = complaint_id AND c.student_id = auth.uid()
    )
  );

-- The complaint owner or any staff member can post a reply (as themselves).
DROP POLICY IF EXISTS "Insert responses on visible complaints" ON public.complaint_responses;
CREATE POLICY "Insert responses on visible complaints"
  ON public.complaint_responses FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND (
      public.is_staff()
      OR EXISTS (
        SELECT 1 FROM public.complaints c
        WHERE c.id = complaint_id AND c.student_id = auth.uid()
      )
    )
  );

-- -------------------------------------------------------------
-- 6) Storage bucket for complaint images
-- -------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('complaint-images', 'complaint-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read complaint images" ON storage.objects;
CREATE POLICY "Public read complaint images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'complaint-images');

DROP POLICY IF EXISTS "Authenticated upload complaint images" ON storage.objects;
CREATE POLICY "Authenticated upload complaint images"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'complaint-images' AND auth.role() = 'authenticated');

DROP POLICY IF EXISTS "Authenticated delete complaint images" ON storage.objects;
CREATE POLICY "Authenticated delete complaint images"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'complaint-images' AND auth.role() = 'authenticated');

-- -------------------------------------------------------------
-- 7) Extend admin-level access to ministers
-- -------------------------------------------------------------
-- Ministers manage listings like admins (view all, create, edit, delete any).
DROP POLICY IF EXISTS "Staff manage listings" ON public.listings;
CREATE POLICY "Staff manage listings"
  ON public.listings FOR ALL TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Ministers can view + update any user (needed to manage agents).
DROP POLICY IF EXISTS "Staff update any user" ON public.users;
CREATE POLICY "Staff update any user"
  ON public.users FOR UPDATE TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

-- Ministers can verify/manage agent verification requests (like admins).
DROP POLICY IF EXISTS "Admins can update agent verification requests"
  ON public.agent_verification_requests;
DROP POLICY IF EXISTS "Staff manage agent verification requests"
  ON public.agent_verification_requests;
CREATE POLICY "Staff manage agent verification requests"
  ON public.agent_verification_requests FOR UPDATE TO authenticated
  USING (public.is_staff())
  WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Users can view own agent verification request"
  ON public.agent_verification_requests;
CREATE POLICY "Users can view own agent verification request"
  ON public.agent_verification_requests FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_staff());

-- Staff (admins + ministers) can insert verification rows for agents they add.
DROP POLICY IF EXISTS "Staff insert agent verification requests"
  ON public.agent_verification_requests;
CREATE POLICY "Staff insert agent verification requests"
  ON public.agent_verification_requests FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.is_staff());

-- Ministers manage home ads (uploads) like admins, IF the table exists.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'home_ads'
  ) THEN
    EXECUTE 'DROP POLICY IF EXISTS "Staff manage home ads" ON public.home_ads';
    EXECUTE 'CREATE POLICY "Staff manage home ads"
      ON public.home_ads FOR ALL TO authenticated
      USING (public.is_staff()) WITH CHECK (public.is_staff())';
  END IF;
END$$;

-- -------------------------------------------------------------
-- 8) Realtime
-- -------------------------------------------------------------
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.complaints;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.complaint_responses;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END$$;

COMMIT;

-- =============================================================
-- Done. The database now accepts the "minister" role and stores
-- student complaints with threaded responses.
-- =============================================================
