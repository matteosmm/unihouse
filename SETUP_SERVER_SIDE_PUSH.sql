-- ============================================================
-- SERVER-SIDE PUSH DELIVERY
-- ============================================================
--
-- WHY
--   Push was sent from the SENDER's device. If their app was killed
--   mid-send, nothing went out. This moves delivery for every event that
--   creates a `notifications` row onto the database, so it no longer
--   depends on the sender's phone staying alive.
--
-- WHAT THIS COVERS
--   Everything that inserts into `notifications`: payments, approvals,
--   rejections, bookings, listings, marketplace, advertising, support
--   messages, and admin notices.
--
-- WHAT THIS DOES NOT COVER (deliberately)
--   Chat messages and calls. Those never create a `notifications` row, so
--   no trigger can fire for them. They stay client-side — which is fine,
--   because the sender is by definition using the app at that moment.
--
-- AVOIDING DUPLICATES
--   Once this is installed, the app must stop sending its own push for
--   the events below or every one arrives twice. That switch is
--   src/config/push.ts -> SERVER_SIDE_NOTIFICATION_PUSH (already true).
--   If you ever uninstall this trigger, set that flag to false.
--
-- RUN FIX_PUSH_LOG_CONSTRAINT.sql FIRST.
--   Several variants of push_notification_logs in this repo declare
--   `push_token TEXT NOT NULL` and/or `status CHECK (status IN
--   ('sent','failed'))`. This trigger logs rows with no token and a
--   'pending' status, so on those schemas the log insert fails - and
--   because triggers run inside the caller's transaction, that failure
--   aborts the listings insert that started the chain. That script relaxes
--   both constraints and makes logging unable to abort its caller.
--
-- PREREQUISITE
--   Deploy the edge function first:
--     supabase functions deploy send-push-notification
--   and set its Firebase secrets (or let it fall back to the Expo Push
--   API, which is what Expo tokens use anyway):
--     supabase secrets set FIREBASE_PROJECT_ID=... FIREBASE_CLIENT_EMAIL=... FIREBASE_PRIVATE_KEY=...
--
-- ============================================================
-- STEP 1 — enable pg_net (lets Postgres make HTTP calls)
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- ============================================================
-- STEP 2 — store the edge function URL and service role key
-- ============================================================
-- REPLACE both values below, then run.
--
-- <project-ref> is in your Supabase URL: https://<project-ref>.supabase.co
-- The service role key is Settings -> API -> service_role.
--
-- SECURITY NOTE: this stores the service role key in database settings,
-- readable by superusers and anything running as one. That is the standard
-- pg_net pattern, but treat the key as sensitive and rotate it if the
-- database is ever shared.

ALTER DATABASE postgres
  SET app.settings.edge_function_url =
    'https://<project-ref>.supabase.co/functions/v1/send-push-notification';

ALTER DATABASE postgres
  SET app.settings.service_role_key = '<your-service-role-key>';

-- The settings above only apply to NEW connections. Reconnect (or just
-- continue — the SQL editor opens a fresh connection per run) before
-- STEP 4's verification.

-- ============================================================
-- STEP 3 — trigger function
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  edge_function_url TEXT;
  service_role_key  TEXT;
  request_id        BIGINT;
BEGIN
  edge_function_url := current_setting('app.settings.edge_function_url', true);
  service_role_key  := current_setting('app.settings.service_role_key',  true);

  -- Not configured yet: record it and let the insert succeed regardless.
  -- push_token is passed explicitly as NULL and the write is wrapped, so a
  -- NOT NULL or CHECK constraint on the log table cannot abort the caller.
  IF edge_function_url IS NULL OR edge_function_url = ''
     OR edge_function_url LIKE '%<project-ref>%' THEN
    BEGIN
      INSERT INTO push_notification_logs
        (user_id, push_token, title, body, data, status, error_message)
      VALUES (NEW.user_id, NULL, NEW.title, NEW.message, COALESCE(NEW.data, '{}'::jsonb),
              'pending', 'Server-side push not configured (app.settings.edge_function_url)');
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
    RETURN NEW;
  END IF;

  SELECT net.http_post(
    url     := edge_function_url,
    headers := jsonb_build_object(
      'Content-Type',  'application/json',
      'Authorization', 'Bearer ' || service_role_key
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

  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  -- Never let a delivery problem block the notification insert itself.
  BEGIN
    INSERT INTO push_notification_logs
      (user_id, push_token, title, body, data, status, error_message)
    VALUES (NEW.user_id, NULL, NEW.title, NEW.message, COALESCE(NEW.data, '{}'::jsonb),
            'failed', SQLERRM);
  EXCEPTION WHEN OTHERS THEN
    NULL;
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
-- STEP 4 — verify
-- ============================================================

-- a) pg_net present?
SELECT extname AS extension FROM pg_extension WHERE extname = 'pg_net';

-- b) settings readable? (should show your URL, not the placeholder)
SELECT
  current_setting('app.settings.edge_function_url', true) AS edge_function_url,
  CASE
    WHEN COALESCE(current_setting('app.settings.service_role_key', true), '') = ''
      THEN 'NOT SET'
    ELSE 'set (' || length(current_setting('app.settings.service_role_key', true)) || ' chars)'
  END AS service_role_key;

-- c) trigger installed?
SELECT tgname AS trigger_name
FROM pg_trigger
WHERE tgrelid = 'public.notifications'::regclass
  AND NOT tgisinternal
  AND tgname = 'on_notification_created';

-- ============================================================
-- STEP 5 — live test
-- ============================================================
-- Replace the UUID with a user who has signed in on a real build, then
-- watch their device. Their app can be fully closed.

-- SELECT public.create_notification(
--   '<user-uuid>'::uuid, 'system', 'Server push test',
--   'If this popped while the app was closed, server-side delivery works.',
--   '{}'::jsonb
-- );

-- Then inspect the outcome:
-- SELECT created_at, status, error_message, title
-- FROM push_notification_logs
-- ORDER BY created_at DESC
-- LIMIT 5;
--
--   status 'sent'    -> working
--   status 'pending' -> STEP 2 settings not applied
--   status 'failed'  -> read error_message; MismatchSenderId means the
--                       FCM credentials on EAS do not match the Firebase
--                       project in google-services.json
