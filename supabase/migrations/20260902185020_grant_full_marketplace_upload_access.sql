-- Marketplace uploads are available to every authenticated user. Keep the
-- ownership check, but remove the legacy approval flag from the insert path.
DROP POLICY IF EXISTS "Users can create marketplace items"
  ON public.marketplace_items;
DROP POLICY IF EXISTS "Users can insert marketplace items"
  ON public.marketplace_items;
DROP POLICY IF EXISTS "Authenticated users can create own marketplace items"
  ON public.marketplace_items;

CREATE POLICY "Authenticated users can create own marketplace items"
  ON public.marketplace_items
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = seller_id);

REVOKE INSERT ON public.marketplace_items FROM anon;
GRANT INSERT ON public.marketplace_items TO authenticated;

-- Remove duplicate historical storage policies and keep one clear upload rule.
DROP POLICY IF EXISTS "Users can upload marketplace images"
  ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload marketplace images"
  ON storage.objects;

CREATE POLICY "Authenticated users can upload marketplace images"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'marketplace');
