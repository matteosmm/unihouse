-- ============================================================
-- SERVER-SIDE PUSH DELIVERY  (Supabase-compatible)
-- ============================================================
--
-- WHY
--   Push was sent from the SENDER's device. If their app was killed
--   mid-send, nothing went out. This moves delivery for every event that
--   creates a `notifications` row onto the database, so it no longer
--   depends on the sender's phone staying alive.
--
-- WHY THIS SCRIPT CHANGED
--   The first version used
--     ALTER DATABASE postgres SET app.settings.edge_function_url = ...
--   which fails on Supabase with
--     ERROR 42501: permission denied to set parameter
--   because setting custom database parameters requires superuser, and
--   Supabase's managed Postgres does not grant it. Configuration now
--   lives in a small RLS-locked table instead, which needs no special
--   privileges.
--
-- RUN FIX_PUSH_LOG_CONSTRAINT.sql FIRST if you have not already - several
-- variants of push_notification_logs in this repo declare
-- `push_token TEXT NOT NULL`, and a failed log insert aborts the listings
-- insert that triggered it.
--
-- PREFER THE BUILT-IN OPTION IF YOU CAN
--   Supabase has Database Webhooks (Dashboard -> Database -> Webhooks)
--   which do exactly this with no SQL and no secret stored in the
--   database: table `notifications`, event INSERT, type "Supabase Edge
--   Functions", function `send-push-notification`. If you use that, skip
--   STEP 2 and STEP 3 here and do not create the trigger - otherwise both
--   will fire and every notification arrives twice.
--
-- PREREQUISITE
--   supabase functions deploy send-push-notification
--
-- ============================================================
-- STEP 1 - enable pg_net
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- ============================================================
-- STEP 2 - store the edge function URL and service role key
-- ============================================================

CREATE TABLE IF NOT EXISTS public.push_delivery_config (
  id                SMALLINT PRIMARY KEY DEFAULT 1,
  edge_function_url TEXT NOT NULL,
  service_role_key  TEXT NOT NULL,
  updated_at        TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT push_delivery_config_single_row CHECK (id = 1)
);

-- No policies are created, so with RLS enabled no client role can read
-- this table. The trigger below is SECURITY DEFINER and therefore bypasses
-- RLS, which is the only access path.
ALTER TABLE public.push_delivery_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.push_delivery_config FROM anon, authenticated;

-- The URL below is already filled in for this project - it was taken from
-- supabaseUrl in src/config/supabase.ts (project ref zyfingxkfudtltmdljgb).
--
-- YOU ONLY NEED TO REPLACE ONE THING: <your-service-role-key>
--
--   Supabase Dashboard -> your project -> Settings (gear, bottom left)
--     -> API -> Project API keys -> service_role -> Reveal -> Copy
--
--   It is a long token starting with eyJ... Paste it between the quotes,
--   keeping the quotes. Treat it like a password: it bypasses RLS. Do not
--   paste it into chat, screenshots, or anywhere outside this SQL editor.
INSERT INTO public.push_delivery_config (id, edge_function_url, service_role_key)
VALUES (
  1,
  'https://zyfingxkfudtltmdljgb.supabase.co/functions/v1/send-push-notification',
  '<your-service-role-key>'
)
ON CONFLICT (id) DO UPDATE
  SET edge_function_url = EXCLUDED.edge_function_url,
      service_role_key  = EXCLUDED.service_role_key,
      updated_at        = NOW();

-- ============================================================
-- STEP 3 - trigger function
-- ============================================================
-- Every write is wrapped so no delivery or logging problem can propagate
-- back into the transaction that fired it (a listing insert, a booking,
-- a message). A push must never be able to fail a business operation.

CREATE OR REPLACE FUNCTION public.handle_new_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  cfg        RECORD;
  request_id BIGINT;
BEGIN
  BEGIN
    SELECT edge_function_url, service_role_key
      INTO cfg
      FROM public.push_delivery_config
     WHERE id = 1;

    IF NOT FOUND
       OR cfg.edge_function_url IS NULL
       OR cfg.edge_function_url = ''
       OR cfg.edge_function_url LIKE '%<project-ref>%' THEN
      BEGIN
        INSERT INTO push_notification_logs
          (user_id, push_token, title, body, data, status, error_message)
        VALUES
          (NEW.user_id, NULL, NEW.title, NEW.message, COALESCE(NEW.data, '{}'::jsonb),
           'pending', 'Server-side push not configured (push_delivery_config)');
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
      RETURN NEW;
    END IF;

    SELECT net.http_post(
      url     := cfg.edge_function_url,
      headers := jsonb_build_object(
        'Content-Type',  'application/json',
        'Authorization', 'Bearer ' || cfg.service_role_key
      ),
      body := jsonb_build_object(
        'record', jsonb_build_object(
          'id',      NEW.id,
          'user_id', NEW.user_id,
          'type',    NEW.type,
          'title',   NEW.title,
          'message', NEW.message,
          'data',    COALESCE(NEW.data, '{}'::jsonb)
        )
      )
    ) INTO request_id;

  EXCEPTION WHEN OTHERS THEN
    BEGIN
      INSERT INTO push_notification_logs
        (user_id, push_token, title, body, data, status, error_message)
      VALUES
        (NEW.user_id, NULL, NEW.title, NEW.message, COALESCE(NEW.data, '{}'::jsonb),
         'failed', SQLERRM);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_notification_created ON public.notifications;
CREATE TRIGGER on_notification_created
  AFTER INSERT ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_notification();

-- ============================================================
-- STEP 3b - health check the app calls
-- ============================================================
-- The app asks this before deciding whether to send a push itself. It must
-- answer true ONLY when the database really will deliver: the trigger is
-- installed AND the config is present and not still a placeholder.
--
-- If this function does not exist at all, the app treats that as "server
-- push not available" and sends the notification itself. That is why the
-- fallback is safe on a database where this script was never run.

CREATE OR REPLACE FUNCTION public.server_push_ready()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  has_trigger BOOLEAN;
  has_config  BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.notifications'::regclass
      AND NOT tgisinternal
      AND tgname = 'on_notification_created'
  ) INTO has_trigger;

  SELECT EXISTS (
    SELECT 1 FROM public.push_delivery_config
    WHERE id = 1
      AND COALESCE(edge_function_url, '') <> ''
      AND edge_function_url NOT LIKE '%<project-ref>%'
      AND COALESCE(service_role_key, '') <> ''
      AND service_role_key NOT LIKE '%<your-service-role-key>%'
  ) INTO has_config;

  RETURN has_trigger AND has_config;
EXCEPTION WHEN OTHERS THEN
  -- Missing table, missing permission, anything: report not ready so the
  -- app keeps sending. Never let this throw.
  RETURN FALSE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.server_push_ready() TO authenticated;

-- ============================================================
-- STEP 4 - verify
-- ============================================================

-- Should return true once STEP 2 and STEP 3 are done. While it returns
-- false the app sends push itself, so nothing is lost either way.
SELECT public.server_push_ready() AS server_push_ready;

-- a) pg_net present?
SELECT extname AS extension FROM pg_extension WHERE extname = 'pg_net';

-- b) config stored? (URL should be yours, not the placeholder)
SELECT
  edge_function_url,
  CASE
    WHEN COALESCE(service_role_key, '') = '' THEN 'NOT SET'
    ELSE 'set (' || length(service_role_key) || ' chars)'
  END AS service_role_key
FROM public.push_delivery_config
WHERE id = 1;

-- c) config is NOT readable by clients - this should return no policies,
--    which combined with RLS enabled means anon/authenticated get nothing.
SELECT policyname FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'push_delivery_config';

-- d) trigger installed?
SELECT tgname AS trigger_name
FROM pg_trigger
WHERE tgrelid = 'public.notifications'::regclass
  AND NOT tgisinternal
  AND tgname = 'on_notification_created';

-- ============================================================
-- STEP 5 - live test
-- ============================================================
-- Replace the UUID with a user who has signed in on a real build, then
-- watch their device. Their app can be fully closed.

-- SELECT public.create_notification(
--   '<user-uuid>'::uuid, 'system', 'Server push test',
--   'If this popped while the app was closed, server-side delivery works.',
--   '{}'::jsonb
-- );

-- SELECT created_at, status, error_message, title
-- FROM push_notification_logs
-- ORDER BY created_at DESC
-- LIMIT 5;
--
--   status 'sent'    -> working. NOW set SERVER_SIDE_NOTIFICATION_PUSH = true
--                       in src/config/push.ts and rebuild.
--   status 'pending' -> STEP 2 values not applied
--   status 'failed'  -> read error_message; MismatchSenderId means the FCM
--                       credentials on EAS do not match the Firebase project
--                       in google-services.json
