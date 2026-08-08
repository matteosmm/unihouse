-- =============================================================================
-- First three weeks of marketplace selling are free
-- =============================================================================
-- Every student gets 21 days from the day their account was created, during
-- which selling costs nothing. After that the K5 week applies as before.
--
-- Measured from users.created_at rather than from a "trial started" column on
-- purpose: there is nothing to start, nothing to forget to start, and nobody
-- can restart it by tapping something twice.
--
-- Run this AFTER SETUP_MARKETPLACE_SUBSCRIPTION.sql.
-- =============================================================================

ALTER TABLE public.marketplace_subscription_settings
  ADD COLUMN IF NOT EXISTS free_trial_days integer NOT NULL DEFAULT 21;

UPDATE public.marketplace_subscription_settings
   SET free_trial_days = 21
 WHERE id = 1;

-- -----------------------------------------------------------------------------
-- When a given account's free period ends
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.marketplace_free_until(p_user_id uuid)
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.created_at
       + make_interval(days => COALESCE(
           (SELECT free_trial_days FROM marketplace_subscription_settings WHERE id = 1),
           21))
    FROM users u
   WHERE u.id = p_user_id;
$$;

REVOKE ALL ON FUNCTION public.marketplace_free_until(uuid) FROM public;
GRANT EXECUTE ON FUNCTION public.marketplace_free_until(uuid) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Reconcile who may sell
-- -----------------------------------------------------------------------------
-- This function used to only ever revoke, which was safe because revoking is
-- not something a hostile caller would want. It now GRANTS as well, for
-- students inside the free window - so the name understates it, but the name
-- is kept because a deployed app already calls it and an over-the-air update
-- must keep working against whichever version of the database it meets.
--
-- Still safe to call from anywhere and by anyone: it takes no arguments and
-- derives everything from the row it is looking at. Nobody can grant
-- themselves access by calling it, because the free window comes from
-- created_at, which they cannot change.
--
-- Returns the number of rows it changed.
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.expire_marketplace_subscriptions();

CREATE OR REPLACE FUNCTION public.expire_marketplace_subscriptions()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_granted integer := 0;
  v_revoked integer := 0;
BEGIN
  -- 1. Lapse subscriptions whose paid period has ended. Independent of the
  --    free window: a subscription that has run out has run out, even if the
  --    account happens to still be inside its first three weeks.
  UPDATE public.marketplace_subscriptions
     SET status = 'inactive', updated_at = now()
   WHERE status = 'active'
     AND current_period_end IS NOT NULL
     AND current_period_end < now();

  -- 2. Grant: students inside their free window who do not have the flag yet.
  UPDATE public.users u
     SET can_upload_marketplace = true
   WHERE u.role = 'student'
     AND u.can_upload_marketplace IS DISTINCT FROM true
     AND now() < public.marketplace_free_until(u.id);

  GET DIAGNOSTICS v_granted = ROW_COUNT;

  -- 3. Revoke: students past the free window with no active subscription.
  --    Staff and assistances are never touched - their access has nothing to
  --    do with this, and an admin's manual grant to a student survives only
  --    while a subscription backs it, which is the documented behaviour.
  UPDATE public.users u
     SET can_upload_marketplace = false
   WHERE u.role = 'student'
     AND u.can_upload_marketplace IS DISTINCT FROM false
     AND now() >= public.marketplace_free_until(u.id)
     AND NOT EXISTS (
       SELECT 1 FROM public.marketplace_subscriptions s
        WHERE s.user_id = u.id
          AND s.status = 'active'
          AND s.current_period_end IS NOT NULL
          AND s.current_period_end > now()
     );

  GET DIAGNOSTICS v_revoked = ROW_COUNT;

  RETURN v_granted + v_revoked;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_marketplace_subscriptions() FROM public;
GRANT EXECUTE ON FUNCTION public.expire_marketplace_subscriptions() TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- What the app asks for
-- -----------------------------------------------------------------------------
-- One call, so the screen does not have to assemble the answer from three
-- reads and get the precedence wrong.
-- -----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_marketplace_access();

CREATE OR REPLACE FUNCTION public.get_marketplace_access()
RETURNS TABLE (
  can_upload          boolean,
  in_free_trial       boolean,
  free_trial_ends_at  timestamptz,
  subscription_status text,
  period_end          timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;

  RETURN QUERY
  SELECT
    COALESCE(u.can_upload_marketplace, false)
      OR now() < public.marketplace_free_until(v_user),
    now() < public.marketplace_free_until(v_user),
    public.marketplace_free_until(v_user),
    COALESCE(s.status, 'inactive'),
    s.current_period_end
  FROM users u
  LEFT JOIN marketplace_subscriptions s ON s.user_id = u.id
  WHERE u.id = v_user;
END;
$$;

REVOKE ALL ON FUNCTION public.get_marketplace_access() FROM public;
GRANT EXECUTE ON FUNCTION public.get_marketplace_access() TO authenticated;

-- -----------------------------------------------------------------------------
-- Backfill
-- -----------------------------------------------------------------------------
-- Opens selling for every student still inside their first three weeks, so the
-- change applies to accounts that already exist rather than only to new ones.
SELECT public.expire_marketplace_subscriptions();

-- =============================================================================
-- Verify
-- =============================================================================
--   SELECT free_trial_days FROM marketplace_subscription_settings WHERE id = 1;
--   SELECT * FROM public.get_marketplace_access();
--
--   -- How many students are currently inside the free window:
--   SELECT count(*) FROM users u
--    WHERE u.role = 'student' AND now() < public.marketplace_free_until(u.id);
-- =============================================================================
