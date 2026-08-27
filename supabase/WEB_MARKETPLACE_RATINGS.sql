-- =============================================================
-- UniHouse - Seller ratings (marketplace) — ensure table + RLS
-- =============================================================
-- The web "Rate seller" flow (item.html) and the app both write to
-- public.seller_ratings. If ratings don't save on the web, it's almost
-- always because this table or its RLS policies aren't set up. This
-- migration creates the table if missing and opens the correct RLS so
-- any signed-in buyer can rate a seller and everyone can read ratings.
--
-- Paste into the Supabase SQL Editor and run. Idempotent.
-- =============================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.seller_ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  buyer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  marketplace_item_id UUID REFERENCES public.marketplace_items(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_seller_ratings_seller ON public.seller_ratings(seller_id);
CREATE INDEX IF NOT EXISTS idx_seller_ratings_buyer ON public.seller_ratings(buyer_id);

ALTER TABLE public.seller_ratings ENABLE ROW LEVEL SECURITY;

-- Everyone can read ratings (to show averages on item pages).
DROP POLICY IF EXISTS "Anyone can read seller ratings" ON public.seller_ratings;
CREATE POLICY "Anyone can read seller ratings"
  ON public.seller_ratings FOR SELECT USING (true);

-- A signed-in buyer can create a rating as themselves (not for themselves).
DROP POLICY IF EXISTS "Buyers can insert own rating" ON public.seller_ratings;
CREATE POLICY "Buyers can insert own rating"
  ON public.seller_ratings FOR INSERT TO authenticated
  WITH CHECK (buyer_id = auth.uid() AND seller_id <> auth.uid());

-- A buyer can update/delete their own rating.
DROP POLICY IF EXISTS "Buyers manage own rating" ON public.seller_ratings;
CREATE POLICY "Buyers manage own rating"
  ON public.seller_ratings FOR UPDATE TO authenticated
  USING (buyer_id = auth.uid()) WITH CHECK (buyer_id = auth.uid());

COMMIT;

-- =============================================================
-- Done. seller_ratings is ready — web + app ratings will persist.
-- =============================================================
