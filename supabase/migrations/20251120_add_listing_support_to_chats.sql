-- =========================================================================
-- Add listing support to chats so listings and marketplace items can share
-- the same messaging experience.
-- =========================================================================

ALTER TABLE public.chats
  ADD COLUMN IF NOT EXISTS listing_id UUID REFERENCES public.listings(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_chats_listing ON public.chats(listing_id);
