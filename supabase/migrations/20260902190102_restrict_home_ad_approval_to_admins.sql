-- Ministers may submit home advertisements, but only administrators may
-- approve, reject, or otherwise moderate them.
DROP POLICY IF EXISTS "Staff manage home ads" ON public.home_ads;

-- Historical owner policies allowed a user to change moderation columns on
-- their own row. Replace them with policies that keep submissions pending.
DROP POLICY IF EXISTS "Users can update own home ads" ON public.home_ads;
DROP POLICY IF EXISTS "Users can update their own ads" ON public.home_ads;
DROP POLICY IF EXISTS "Users can create home ads" ON public.home_ads;
DROP POLICY IF EXISTS "Users can create their own ads" ON public.home_ads;
DROP POLICY IF EXISTS "Users can insert home ads" ON public.home_ads;
DROP POLICY IF EXISTS "Users can submit own home ads for admin review" ON public.home_ads;
DROP POLICY IF EXISTS "Users can edit own pending home ads" ON public.home_ads;

CREATE POLICY "Users can submit own home ads for admin review"
ON public.home_ads
FOR INSERT
TO authenticated
WITH CHECK (
  (SELECT auth.uid()) = user_id
  AND status = 'pending'
  AND approved_by IS NULL
  AND approved_at IS NULL
);

CREATE POLICY "Users can edit own pending home ads"
ON public.home_ads
FOR UPDATE
TO authenticated
USING (
  (SELECT auth.uid()) = user_id
  AND status = 'pending'
  AND approved_by IS NULL
  AND approved_at IS NULL
)
WITH CHECK (
  (SELECT auth.uid()) = user_id
  AND status = 'pending'
  AND approved_by IS NULL
  AND approved_at IS NULL
);
