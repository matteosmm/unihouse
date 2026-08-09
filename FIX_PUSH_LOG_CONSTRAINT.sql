-- ============================================================
-- FIX: "null value in column push_token of relation
--       push_notification_logs violates not-null constraint"
--       -- shown when creating a listing
-- ============================================================
--
-- WHY A PUSH LOG BREAKS LISTING CREATION
--
--   INSERT INTO listings
--     -> trigger notify_on_new_listing
--        -> INSERT INTO notifications
--           -> trigger on_notification_created
--              -> INSERT INTO push_notification_logs   <-- fails here
--
-- Triggers run inside the caller's transaction, so a failure at the
-- deepest level aborts everything above it. A push LOG failing must never
-- stop a landlord from creating a listing.
--
-- TWO CONSTRAINTS CAUSE IT. This repo contains several different
-- definitions of push_notification_logs and which one you have depends on
-- which script was run:
--
--   1. push_token TEXT NOT NULL
--      The trigger has no token to log when delivery has not been
--      attempted yet, so it inserts NULL. -> not-null violation.
--
--   2. status TEXT CHECK (status IN ('sent','failed'))
--      The trigger records 'pending' for queued sends. -> check violation.
--
-- This script relaxes both, then reinstalls the trigger so that logging
-- can never abort the transaction that fired it.
--
-- Safe to run more than once.
--
-- ============================================================
-- STEP 1 - relax the log constraints
-- ============================================================

-- A log row may legitimately have no token (no device registered yet, or
-- delivery never attempted).
ALTER TABLE public.push_notification_logs
  ALTER COLUMN push_token DROP NOT NULL;

-- Some variants also mark these NOT NULL; the trigger always supplies them,
-- but a log must never be the thing that fails.
DO $$
DECLARE
  col TEXT;
BEGIN
  FOREACH col IN ARRAY ARRAY['title', 'body', 'user_id']
  LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'push_notification_logs'
        AND column_name = col
        AND is_nullable = 'NO'
    ) THEN
      EXECUTE format(
        'ALTER TABLE public.push_notification_logs ALTER COLUMN %I DROP NOT NULL', col);
      RAISE NOTICE 'push_notification_logs.% is now nullable', col;
    END IF;
  END LOOP;
END $$;

-- Allow 'pending' (and anything else the app records) alongside sent/failed.
DO $$
DECLARE
  con RECORD;
BEGIN
  FOR con IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.push_notification_logs'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.push_notification_logs DROP CONSTRAINT %I', con.conname);
    RAISE NOTICE 'dropped restrictive status check: %', con.conname;
  END LOOP;
END $$;

ALTER TABLE public.push_notification_logs
  ADD CONSTRAINT push_notification_logs_status_check
  CHECK (status IN ('pending', 'sent', 'failed', 'skipped'));

-- ============================================================
-- STEP 2 - make the trigger incapable of aborting its caller
-- ============================================================
-- Every write is wrapped so that no logging problem can ever propagate
-- back up into the listings / bookings / messages insert that fired it.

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
  BEGIN
    -- Config lives in push_delivery_config (see SETUP_SERVER_SIDE_PUSH.sql).
    -- ALTER DATABASE ... SET is not usable on Supabase - it needs superuser
    -- and fails with 42501 - so the table is the primary source. The
    -- current_setting fallback is kept so this works either way, whichever
    -- script was run first.
    BEGIN
      SELECT c.edge_function_url, c.service_role_key
        INTO edge_function_url, service_role_key
        FROM public.push_delivery_config c
       WHERE c.id = 1;
    EXCEPTION WHEN undefined_table THEN
      edge_function_url := NULL;
    END;

    IF edge_function_url IS NULL OR edge_function_url = '' THEN
      edge_function_url := current_setting('app.settings.edge_function_url', true);
      service_role_key  := current_setting('app.settings.service_role_key',  true);
    END IF;

    IF edge_function_url IS NULL
       OR edge_function_url = ''
       OR edge_function_url LIKE '%<project-ref>%' THEN
      -- Not configured. Record it, but never fail the caller.
      BEGIN
        INSERT INTO push_notification_logs
          (user_id, push_token, title, body, data, status, error_message)
        VALUES
          (NEW.user_id, NULL, NEW.title, NEW.message, COALESCE(NEW.data, '{}'::jsonb),
           'pending', 'Server-side push not configured');
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
      RETURN NEW;
    END IF;

    SELECT net.http_post(
      url     := edge_function_url,  -- resolved above from config table or setting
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

  EXCEPTION WHEN OTHERS THEN
    -- Delivery problem: log best-effort and swallow.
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
-- STEP 3 - verify
-- ============================================================

-- push_token / title / body should all read YES.
SELECT column_name, is_nullable, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'push_notification_logs'
  AND column_name IN ('push_token', 'title', 'body', 'user_id', 'status')
ORDER BY column_name;

-- Should show the permissive status check only.
SELECT conname, pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE conrelid = 'public.push_notification_logs'::regclass
  AND contype = 'c';

-- End-to-end: this must succeed now. Replace the UUID with a real user.
-- SELECT public.create_notification(
--   '<user-uuid>'::uuid, 'system', 'Constraint test',
--   'If this inserted without error, listing creation is unblocked.',
--   '{}'::jsonb
-- );

-- SELECT created_at, status, error_message, title
-- FROM push_notification_logs ORDER BY created_at DESC LIMIT 5;
