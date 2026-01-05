-- ============================================================================
-- SELLER RATING REPLIES TABLE
-- Allows any authenticated user to reply to an existing seller review
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.seller_rating_replies (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  rating_id UUID NOT NULL REFERENCES public.seller_ratings(id) ON DELETE CASCADE,
  commenter_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  comment TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rating_replies_rating ON public.seller_rating_replies(rating_id);
CREATE INDEX IF NOT EXISTS idx_rating_replies_commenter ON public.seller_rating_replies(commenter_id);

ALTER TABLE public.seller_rating_replies ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view rating replies" ON public.seller_rating_replies;
DROP POLICY IF EXISTS "Authenticated users can create rating replies" ON public.seller_rating_replies;
DROP POLICY IF EXISTS "Users can manage their rating replies" ON public.seller_rating_replies;

CREATE POLICY "Anyone can view rating replies"
ON public.seller_rating_replies
FOR SELECT
USING (true);

CREATE POLICY "Authenticated users can create rating replies"
ON public.seller_rating_replies
FOR INSERT
WITH CHECK (auth.uid() = commenter_id);

CREATE POLICY "Users can manage their rating replies"
ON public.seller_rating_replies
FOR UPDATE USING (auth.uid() = commenter_id)
WITH CHECK (auth.uid() = commenter_id);

CREATE POLICY "Users can delete their rating replies"
ON public.seller_rating_replies
FOR DELETE USING (auth.uid() = commenter_id);
