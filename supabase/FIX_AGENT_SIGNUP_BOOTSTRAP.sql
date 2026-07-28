-- Ensure new signups always get a public user profile and agent verification bootstrap data.
-- Run this in Supabase SQL editor.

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
  v_inserted_request BOOLEAN := FALSE;
BEGIN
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
    email = COALESCE(EXCLUDED.email, users.email),
    full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), users.full_name),
    role = COALESCE(NULLIF(EXCLUDED.role, ''), users.role),
    university = COALESCE(NULLIF(EXCLUDED.university, ''), users.university),
    avatar_url = COALESCE(EXCLUDED.avatar_url, users.avatar_url);

  IF v_role = 'agent'
     AND v_student_number IS NOT NULL
     AND v_portal_password IS NOT NULL
     AND v_mobile_line IS NOT NULL
     AND to_regclass('public.agent_verification_requests') IS NOT NULL
  THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.agent_verification_requests
      WHERE user_id = NEW.id
    ) THEN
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
      );

      v_inserted_request := TRUE;
    END IF;

    IF v_inserted_request AND to_regclass('public.notifications') IS NOT NULL THEN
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
  END IF;

  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    RAISE WARNING 'handle_agent_signup_bootstrap failed for %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_agent_bootstrap ON auth.users;

CREATE TRIGGER on_auth_user_created_agent_bootstrap
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_agent_signup_bootstrap();
