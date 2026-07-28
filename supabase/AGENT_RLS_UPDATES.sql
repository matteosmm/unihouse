-- =====================================================
-- UniHouse Agent RLS Updates
-- Extends access so agents can manage their own assets.
-- =====================================================

BEGIN;

-- -----------------------------------------------------
-- LISTINGS: allow admins and agents to manage own listings
-- -----------------------------------------------------
DROP POLICY IF EXISTS "Admins can insert listings" ON public.listings;
CREATE POLICY "Staff can insert listings"
  ON public.listings FOR INSERT
  WITH CHECK (
    owner_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role IN ('admin', 'agent')
    )
  );

DROP POLICY IF EXISTS "Admins can update own listings" ON public.listings;
CREATE POLICY "Staff can update own listings"
  ON public.listings FOR UPDATE
  USING (
    owner_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role IN ('admin', 'agent')
    )
  )
  WITH CHECK (
    owner_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role IN ('admin', 'agent')
    )
  );

DROP POLICY IF EXISTS "Admins can delete own listings" ON public.listings;
CREATE POLICY "Staff can delete own listings"
  ON public.listings FOR DELETE
  USING (
    owner_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid() AND u.role IN ('admin', 'agent')
    )
  );

-- -----------------------------------------------------
-- BOOKINGS: allow agents to act like admins for their listings
-- -----------------------------------------------------
DROP POLICY IF EXISTS "Admins can view bookings for their listings" ON public.bookings;
CREATE POLICY "Staff can view bookings for their listings"
  ON public.bookings FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = listing_id
        AND l.owner_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM public.users u
          WHERE u.id = auth.uid() AND u.role IN ('admin', 'agent')
        )
    )
  );

DROP POLICY IF EXISTS "Admins can update bookings for their listings" ON public.bookings;
CREATE POLICY "Staff can update bookings for their listings"
  ON public.bookings FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = listing_id
        AND l.owner_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM public.users u
          WHERE u.id = auth.uid() AND u.role IN ('admin', 'agent')
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.listings l
      WHERE l.id = listing_id
        AND l.owner_id = auth.uid()
        AND EXISTS (
          SELECT 1 FROM public.users u
          WHERE u.id = auth.uid() AND u.role IN ('admin', 'agent')
        )
    )
  );

-- -----------------------------------------------------
-- MARKETPLACE: ensure agents can manage their own items (already true)
-- (No policy changes required at this time.)
-- -----------------------------------------------------

-- -----------------------------------------------------
-- SUPPORT CHAT (admin_messages): allow agents to receive/send
-- Existing policies already allow any participant (sender/receiver).
-- Add explicit statement for clarity if needed.
-- -----------------------------------------------------
DROP POLICY IF EXISTS "Users can view their own messages" ON public.admin_messages;
CREATE POLICY "Participants can view messages"
  ON public.admin_messages FOR SELECT
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

DROP POLICY IF EXISTS "Users can send messages" ON public.admin_messages;
CREATE POLICY "Participants can send messages"
  ON public.admin_messages FOR INSERT
  WITH CHECK (auth.uid() = sender_id);

DROP POLICY IF EXISTS "Users can update their received messages" ON public.admin_messages;
CREATE POLICY "Recipients can update messages"
  ON public.admin_messages FOR UPDATE
  USING (auth.uid() = receiver_id)
  WITH CHECK (auth.uid() = receiver_id);

COMMIT;
