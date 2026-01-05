-- =============================================================
-- UniHouse - Agent Viewing Restrictions
-- =============================================================
-- Blocks agents from selecting listings or marketplace items that
-- they do not own, while preserving access for students and admins.
-- Run this script in the Supabase SQL editor.
-- =============================================================

BEGIN;

-- -----------------------------
-- Listings select policies
-- -----------------------------
DROP POLICY IF EXISTS "Anyone can view available listings" ON public.listings;
DROP POLICY IF EXISTS "Students can view all listings" ON public.listings;

-- Non-agent authenticated users can view available listings
CREATE POLICY "Non-agents can view available listings"
  ON public.listings FOR SELECT
  TO authenticated
  USING (
    available = true
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
        AND u.role <> 'agent'
    )
  );

-- Owners (including agents) can always view their own listings
CREATE POLICY "Owners can view own listings"
  ON public.listings FOR SELECT
  TO authenticated
  USING (owner_id = auth.uid());

-- Admins retain full visibility
CREATE POLICY "Admins can view all listings"
  ON public.listings FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
        AND u.role = 'admin'
    )
  );

-- -----------------------------
-- Marketplace items select policies
-- -----------------------------
DROP POLICY IF EXISTS "Anyone can view unsold marketplace items" ON public.marketplace_items;
DROP POLICY IF EXISTS "Students can view approved marketplace items" ON public.marketplace_items;

-- Authenticated non-agents can view approved items
CREATE POLICY "Non-agents can view approved marketplace items"
  ON public.marketplace_items FOR SELECT
  TO authenticated
  USING (
    pending_approval = false
    AND EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
        AND u.role <> 'agent'
    )
  );

-- Sellers (including agents) can always view their own items
CREATE POLICY "Sellers can view own marketplace items"
  ON public.marketplace_items FOR SELECT
  TO authenticated
  USING (seller_id = auth.uid());

-- Admins retain full visibility for moderation
CREATE POLICY "Admins can view all marketplace items"
  ON public.marketplace_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
        AND u.role = 'admin'
    )
  );

COMMIT;
