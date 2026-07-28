-- =====================================================
-- UniHouse Database Setup - Part 3: Row Level Security
-- =====================================================
-- Enable RLS and create security policies for all tables

-- =====================================================
-- 1. USERS TABLE POLICIES
-- =====================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Users can view all profiles
CREATE POLICY "Anyone can view user profiles"
  ON public.users FOR SELECT
  USING (true);

-- Users can update their own profile
CREATE POLICY "Users can update own profile"
  ON public.users FOR UPDATE
  USING (auth.uid() = id);

-- Users can insert their own profile (on signup)
CREATE POLICY "Users can insert own profile"
  ON public.users FOR INSERT
  WITH CHECK (auth.uid() = id);

-- =====================================================
-- 2. LISTINGS TABLE POLICIES
-- =====================================================
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;

-- Anyone can view available listings
CREATE POLICY "Anyone can view available listings"
  ON public.listings FOR SELECT
  USING (available = true OR owner_id = auth.uid());

-- Admins can insert listings
CREATE POLICY "Admins can insert listings"
  ON public.listings FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- Admins can update their own listings
CREATE POLICY "Admins can update own listings"
  ON public.listings FOR UPDATE
  USING (
    owner_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- Admins can delete their own listings
CREATE POLICY "Admins can delete own listings"
  ON public.listings FOR DELETE
  USING (
    owner_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- =====================================================
-- 3. MARKETPLACE ITEMS TABLE POLICIES
-- =====================================================
ALTER TABLE public.marketplace_items ENABLE ROW LEVEL SECURITY;

-- Anyone can view unsold items
CREATE POLICY "Anyone can view unsold marketplace items"
  ON public.marketplace_items FOR SELECT
  USING (sold = false OR seller_id = auth.uid());

-- Authenticated users can insert marketplace items
CREATE POLICY "Users can insert marketplace items"
  ON public.marketplace_items FOR INSERT
  WITH CHECK (auth.uid() = seller_id);

-- Users can update their own items
CREATE POLICY "Users can update own marketplace items"
  ON public.marketplace_items FOR UPDATE
  USING (seller_id = auth.uid());

-- Users can delete their own items
CREATE POLICY "Users can delete own marketplace items"
  ON public.marketplace_items FOR DELETE
  USING (seller_id = auth.uid());

-- =====================================================
-- 4. BOOKINGS TABLE POLICIES
-- =====================================================
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

-- Students can view their own bookings
CREATE POLICY "Students can view own bookings"
  ON public.bookings FOR SELECT
  USING (student_id = auth.uid());

-- Admins can view bookings for their listings
CREATE POLICY "Admins can view bookings for their listings"
  ON public.bookings FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.listings 
      WHERE id = listing_id AND owner_id = auth.uid()
    )
  );

-- Students can create bookings
CREATE POLICY "Students can create bookings"
  ON public.bookings FOR INSERT
  WITH CHECK (
    student_id = auth.uid() AND
    EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = auth.uid() AND role = 'student'
    )
  );

-- Students can update their own bookings (cancel)
CREATE POLICY "Students can update own bookings"
  ON public.bookings FOR UPDATE
  USING (student_id = auth.uid());

-- Admins can update bookings for their listings
CREATE POLICY "Admins can update bookings for their listings"
  ON public.bookings FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.listings 
      WHERE id = listing_id AND owner_id = auth.uid()
    )
  );

-- =====================================================
-- 5. FAVORITES TABLE POLICIES
-- =====================================================
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;

-- Users can view their own favorites
CREATE POLICY "Users can view own favorites"
  ON public.favorites FOR SELECT
  USING (user_id = auth.uid());

-- Users can add favorites
CREATE POLICY "Users can add favorites"
  ON public.favorites FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Users can remove their favorites
CREATE POLICY "Users can remove own favorites"
  ON public.favorites FOR DELETE
  USING (user_id = auth.uid());

-- =====================================================
-- 6. REVIEWS TABLE POLICIES
-- =====================================================
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

-- Anyone can view reviews
CREATE POLICY "Anyone can view reviews"
  ON public.reviews FOR SELECT
  USING (true);

-- Users can insert reviews
CREATE POLICY "Users can insert reviews"
  ON public.reviews FOR INSERT
  WITH CHECK (reviewer_id = auth.uid());

-- Users can update their own reviews
CREATE POLICY "Users can update own reviews"
  ON public.reviews FOR UPDATE
  USING (reviewer_id = auth.uid());

-- Users can delete their own reviews
CREATE POLICY "Users can delete own reviews"
  ON public.reviews FOR DELETE
  USING (reviewer_id = auth.uid());

-- =====================================================
-- 7. MESSAGES TABLE POLICIES
-- =====================================================
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Users can view messages they sent or received
CREATE POLICY "Users can view own messages"
  ON public.messages FOR SELECT
  USING (sender_id = auth.uid() OR receiver_id = auth.uid());

-- Users can send messages
CREATE POLICY "Users can send messages"
  ON public.messages FOR INSERT
  WITH CHECK (sender_id = auth.uid());

-- Users can update messages they received (mark as read)
CREATE POLICY "Users can update received messages"
  ON public.messages FOR UPDATE
  USING (receiver_id = auth.uid());

-- =====================================================
-- 8. NOTIFICATIONS TABLE POLICIES
-- =====================================================
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Users can view their own notifications
CREATE POLICY "Users can view own notifications"
  ON public.notifications FOR SELECT
  USING (user_id = auth.uid());

-- System can insert notifications (via service role)
CREATE POLICY "System can insert notifications"
  ON public.notifications FOR INSERT
  WITH CHECK (true);

-- Users can update their own notifications (mark as read)
CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE
  USING (user_id = auth.uid());

-- Users can delete their own notifications
CREATE POLICY "Users can delete own notifications"
  ON public.notifications FOR DELETE
  USING (user_id = auth.uid());

-- =====================================================
-- 9. ACTIVITY LOG TABLE POLICIES
-- =====================================================
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;

-- Users can view their own activity
CREATE POLICY "Users can view own activity"
  ON public.activity_log FOR SELECT
  USING (user_id = auth.uid());

-- Admins can view all activity
CREATE POLICY "Admins can view all activity"
  ON public.activity_log FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- System can insert activity logs
CREATE POLICY "System can insert activity logs"
  ON public.activity_log FOR INSERT
  WITH CHECK (true);

-- =====================================================
-- 10. ANALYTICS TABLE POLICIES
-- =====================================================
ALTER TABLE public.analytics ENABLE ROW LEVEL SECURITY;

-- Only admins can view analytics
CREATE POLICY "Admins can view analytics"
  ON public.analytics FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.users 
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- System can insert analytics
CREATE POLICY "System can insert analytics"
  ON public.analytics FOR INSERT
  WITH CHECK (true);
