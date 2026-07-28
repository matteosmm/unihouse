-- =====================================================
-- UniHouse Database Setup - Part 5: Real-time Setup
-- =====================================================
-- Enable real-time subscriptions for collaborative features

-- =====================================================
-- ENABLE REALTIME FOR TABLES
-- =====================================================

-- Enable realtime for listings (live updates)
ALTER PUBLICATION supabase_realtime ADD TABLE public.listings;

-- Enable realtime for marketplace items
ALTER PUBLICATION supabase_realtime ADD TABLE public.marketplace_items;

-- Enable realtime for bookings (instant booking updates)
ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;

-- Enable realtime for messages (live chat)
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;

-- Enable realtime for notifications (instant notifications)
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- Enable realtime for favorites (collaborative favorites)
ALTER PUBLICATION supabase_realtime ADD TABLE public.favorites;

-- Enable realtime for reviews (live review updates)
ALTER PUBLICATION supabase_realtime ADD TABLE public.reviews;

-- Enable realtime for users (online status)
ALTER PUBLICATION supabase_realtime ADD TABLE public.users;

-- =====================================================
-- REALTIME PRESENCE TRACKING
-- =====================================================
-- Track online users in real-time

CREATE TABLE IF NOT EXISTS public.user_presence (
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE PRIMARY KEY,
  status TEXT CHECK (status IN ('online', 'away', 'offline')) DEFAULT 'online',
  last_activity TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

-- Enable RLS
ALTER TABLE public.user_presence ENABLE ROW LEVEL SECURITY;

-- Anyone can view presence
CREATE POLICY "Anyone can view presence"
  ON public.user_presence FOR SELECT
  USING (true);

-- Users can update their own presence
CREATE POLICY "Users can update own presence"
  ON public.user_presence FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update own presence status"
  ON public.user_presence FOR UPDATE
  USING (user_id = auth.uid());

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.user_presence;

-- =====================================================
-- TYPING INDICATORS
-- =====================================================
-- Real-time typing indicators for chat

CREATE TABLE IF NOT EXISTS public.typing_indicators (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  conversation_id UUID NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  is_typing BOOLEAN DEFAULT true,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.typing_indicators ENABLE ROW LEVEL SECURITY;

-- Users in conversation can view typing indicators
CREATE POLICY "Users can view typing in their conversations"
  ON public.typing_indicators FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.messages
      WHERE conversation_id = typing_indicators.conversation_id
      AND (sender_id = auth.uid() OR receiver_id = auth.uid())
    )
  );

-- Users can update their typing status
CREATE POLICY "Users can update own typing status"
  ON public.typing_indicators FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update typing indicator"
  ON public.typing_indicators FOR UPDATE
  USING (user_id = auth.uid());

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.typing_indicators;

-- Auto-delete old typing indicators
CREATE OR REPLACE FUNCTION public.cleanup_typing_indicators()
RETURNS void AS $$
BEGIN
  DELETE FROM public.typing_indicators
  WHERE updated_at < NOW() - INTERVAL '30 seconds';
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- COLLABORATIVE VIEWING
-- =====================================================
-- Track who's viewing what in real-time

CREATE TABLE IF NOT EXISTS public.active_viewers (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('listing', 'marketplace_item')),
  entity_id UUID NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  started_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_ping TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_viewer UNIQUE (entity_type, entity_id, user_id)
);

-- Enable RLS
ALTER TABLE public.active_viewers ENABLE ROW LEVEL SECURITY;

-- Anyone can view active viewers
CREATE POLICY "Anyone can view active viewers"
  ON public.active_viewers FOR SELECT
  USING (true);

-- Users can add themselves as viewer
CREATE POLICY "Users can add themselves as viewer"
  ON public.active_viewers FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Users can update their viewing status
CREATE POLICY "Users can update own viewing status"
  ON public.active_viewers FOR UPDATE
  USING (user_id = auth.uid());

-- Users can remove themselves as viewer
CREATE POLICY "Users can remove themselves as viewer"
  ON public.active_viewers FOR DELETE
  USING (user_id = auth.uid());

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.active_viewers;

-- Auto-cleanup inactive viewers
CREATE OR REPLACE FUNCTION public.cleanup_inactive_viewers()
RETURNS void AS $$
BEGIN
  DELETE FROM public.active_viewers
  WHERE last_ping < NOW() - INTERVAL '2 minutes';
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- REAL-TIME BOOKING CONFLICTS
-- =====================================================
-- Prevent double bookings with real-time checks

CREATE OR REPLACE FUNCTION public.check_booking_conflict(
  p_listing_id UUID,
  p_start_date DATE,
  p_end_date DATE
)
RETURNS BOOLEAN AS $$
DECLARE
  conflict_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO conflict_count
  FROM public.bookings
  WHERE listing_id = p_listing_id
    AND status IN ('pending', 'confirmed')
    AND (
      (start_date <= p_start_date AND end_date >= p_start_date) OR
      (start_date <= p_end_date AND end_date >= p_end_date) OR
      (start_date >= p_start_date AND end_date <= p_end_date)
    );
  
  RETURN conflict_count > 0;
END;
$$ LANGUAGE plpgsql;

-- Trigger to prevent conflicting bookings
CREATE OR REPLACE FUNCTION public.prevent_booking_conflicts()
RETURNS TRIGGER AS $$
BEGIN
  IF public.check_booking_conflict(NEW.listing_id, NEW.start_date, NEW.end_date) THEN
    RAISE EXCEPTION 'Booking conflict: This property is already booked for the selected dates';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER prevent_booking_conflicts_trigger
  BEFORE INSERT ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_booking_conflicts();

-- =====================================================
-- REAL-TIME NOTIFICATION BROADCAST
-- =====================================================
-- Function to broadcast notifications

CREATE OR REPLACE FUNCTION public.broadcast_notification(
  p_user_id UUID,
  p_type TEXT,
  p_title TEXT,
  p_message TEXT,
  p_data JSONB DEFAULT '{}'
)
RETURNS UUID AS $$
DECLARE
  notification_id UUID;
BEGIN
  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (p_user_id, p_type, p_title, p_message, p_data)
  RETURNING id INTO notification_id;
  
  RETURN notification_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- COLLABORATIVE FAVORITES SYNC
-- =====================================================
-- Sync favorites across devices in real-time

CREATE OR REPLACE FUNCTION public.sync_favorite(
  p_entity_type TEXT,
  p_entity_id UUID
)
RETURNS UUID AS $$
DECLARE
  favorite_id UUID;
  existing_favorite UUID;
BEGIN
  -- Check if favorite already exists
  IF p_entity_type = 'listing' THEN
    SELECT id INTO existing_favorite
    FROM public.favorites
    WHERE user_id = auth.uid() AND listing_id = p_entity_id;
    
    IF existing_favorite IS NULL THEN
      INSERT INTO public.favorites (user_id, listing_id)
      VALUES (auth.uid(), p_entity_id)
      RETURNING id INTO favorite_id;
    ELSE
      DELETE FROM public.favorites WHERE id = existing_favorite;
      favorite_id := NULL;
    END IF;
  ELSIF p_entity_type = 'marketplace_item' THEN
    SELECT id INTO existing_favorite
    FROM public.favorites
    WHERE user_id = auth.uid() AND marketplace_item_id = p_entity_id;
    
    IF existing_favorite IS NULL THEN
      INSERT INTO public.favorites (user_id, marketplace_item_id)
      VALUES (auth.uid(), p_entity_id)
      RETURNING id INTO favorite_id;
    ELSE
      DELETE FROM public.favorites WHERE id = existing_favorite;
      favorite_id := NULL;
    END IF;
  END IF;
  
  RETURN favorite_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- REAL-TIME PRICE UPDATES
-- =====================================================
-- Notify users when prices change on favorited items

CREATE OR REPLACE FUNCTION public.notify_price_change()
RETURNS TRIGGER AS $$
DECLARE
  favorite_user UUID;
BEGIN
  IF OLD.price != NEW.price THEN
    -- Notify all users who favorited this listing
    FOR favorite_user IN
      SELECT user_id FROM public.favorites WHERE listing_id = NEW.id
    LOOP
      PERFORM public.broadcast_notification(
        favorite_user,
        'listing',
        'Price Update',
        'The price for ' || NEW.title || ' has changed from K' || OLD.price || ' to K' || NEW.price,
        jsonb_build_object('listing_id', NEW.id, 'old_price', OLD.price, 'new_price', NEW.price)
      );
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER notify_price_change_trigger
  AFTER UPDATE ON public.listings
  FOR EACH ROW
  WHEN (OLD.price IS DISTINCT FROM NEW.price)
  EXECUTE FUNCTION public.notify_price_change();

-- =====================================================
-- REAL-TIME AVAILABILITY UPDATES
-- =====================================================
-- Notify when listings become available/unavailable

CREATE OR REPLACE FUNCTION public.notify_availability_change()
RETURNS TRIGGER AS $$
DECLARE
  favorite_user UUID;
BEGIN
  IF OLD.available != NEW.available THEN
    FOR favorite_user IN
      SELECT user_id FROM public.favorites WHERE listing_id = NEW.id
    LOOP
      IF NEW.available THEN
        PERFORM public.broadcast_notification(
          favorite_user,
          'listing',
          'Now Available',
          NEW.title || ' is now available for booking!',
          jsonb_build_object('listing_id', NEW.id)
        );
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER notify_availability_change_trigger
  AFTER UPDATE ON public.listings
  FOR EACH ROW
  WHEN (OLD.available IS DISTINCT FROM NEW.available)
  EXECUTE FUNCTION public.notify_availability_change();
