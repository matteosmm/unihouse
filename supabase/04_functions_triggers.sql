-- =====================================================
-- UniHouse Database Setup - Part 4: Functions & Triggers
-- =====================================================
-- Create database functions and triggers for automation

-- =====================================================
-- 1. UPDATED_AT TRIGGER FUNCTION
-- =====================================================
-- Automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to all tables with updated_at
CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.listings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.marketplace_items
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- =====================================================
-- 2. UPDATE FAVORITES COUNT
-- =====================================================
-- Update favorites_count when favorite is added/removed
CREATE OR REPLACE FUNCTION public.update_favorites_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.listing_id IS NOT NULL THEN
      UPDATE public.listings 
      SET favorites_count = favorites_count + 1 
      WHERE id = NEW.listing_id;
    ELSIF NEW.marketplace_item_id IS NOT NULL THEN
      UPDATE public.marketplace_items 
      SET favorites_count = favorites_count + 1 
      WHERE id = NEW.marketplace_item_id;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.listing_id IS NOT NULL THEN
      UPDATE public.listings 
      SET favorites_count = GREATEST(favorites_count - 1, 0) 
      WHERE id = OLD.listing_id;
    ELSIF OLD.marketplace_item_id IS NOT NULL THEN
      UPDATE public.marketplace_items 
      SET favorites_count = GREATEST(favorites_count - 1, 0) 
      WHERE id = OLD.marketplace_item_id;
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_favorites_count_trigger
  AFTER INSERT OR DELETE ON public.favorites
  FOR EACH ROW
  EXECUTE FUNCTION public.update_favorites_count();

-- =====================================================
-- 3. UPDATE LAST SEEN
-- =====================================================
-- Update user's last_seen timestamp
CREATE OR REPLACE FUNCTION public.update_last_seen()
RETURNS TRIGGER AS $$
BEGIN
  UPDATE public.users 
  SET last_seen = NOW() 
  WHERE id = auth.uid();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 4. CREATE NOTIFICATION ON BOOKING
-- =====================================================
-- Notify admin when new booking is created
CREATE OR REPLACE FUNCTION public.notify_on_booking()
RETURNS TRIGGER AS $$
DECLARE
  listing_owner UUID;
  listing_title TEXT;
BEGIN
  -- Get listing owner and title
  SELECT owner_id, title INTO listing_owner, listing_title
  FROM public.listings
  WHERE id = NEW.listing_id;
  
  -- Create notification for listing owner
  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (
    listing_owner,
    'booking',
    'New Booking Request',
    'You have a new booking request for ' || listing_title,
    jsonb_build_object(
      'booking_id', NEW.id,
      'listing_id', NEW.listing_id,
      'student_id', NEW.student_id
    )
  );
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER notify_on_booking_trigger
  AFTER INSERT ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_booking();

-- =====================================================
-- 5. CREATE NOTIFICATION ON REVIEW
-- =====================================================
-- Notify owner when review is created
CREATE OR REPLACE FUNCTION public.notify_on_review()
RETURNS TRIGGER AS $$
DECLARE
  owner_id UUID;
  item_title TEXT;
BEGIN
  IF NEW.listing_id IS NOT NULL THEN
    SELECT owner_id, title INTO owner_id, item_title
    FROM public.listings
    WHERE id = NEW.listing_id;
  ELSIF NEW.marketplace_item_id IS NOT NULL THEN
    SELECT seller_id, title INTO owner_id, item_title
    FROM public.marketplace_items
    WHERE id = NEW.marketplace_item_id;
  END IF;
  
  -- Create notification
  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (
    owner_id,
    'review',
    'New Review',
    'You received a new review for ' || item_title,
    jsonb_build_object(
      'review_id', NEW.id,
      'rating', NEW.rating
    )
  );
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER notify_on_review_trigger
  AFTER INSERT ON public.reviews
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_review();

-- =====================================================
-- 6. CREATE NOTIFICATION ON MESSAGE
-- =====================================================
-- Notify user when they receive a message
CREATE OR REPLACE FUNCTION public.notify_on_message()
RETURNS TRIGGER AS $$
DECLARE
  sender_name TEXT;
BEGIN
  SELECT full_name INTO sender_name
  FROM public.users
  WHERE id = NEW.sender_id;
  
  -- Create notification
  INSERT INTO public.notifications (user_id, type, title, message, data)
  VALUES (
    NEW.receiver_id,
    'message',
    'New Message',
    'You received a message from ' || sender_name,
    jsonb_build_object(
      'message_id', NEW.id,
      'sender_id', NEW.sender_id,
      'conversation_id', NEW.conversation_id
    )
  );
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER notify_on_message_trigger
  AFTER INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_message();

-- =====================================================
-- 7. LOG ACTIVITY
-- =====================================================
-- Log user activities
CREATE OR REPLACE FUNCTION public.log_activity(
  p_action TEXT,
  p_entity_type TEXT,
  p_entity_id UUID,
  p_metadata JSONB DEFAULT '{}'
)
RETURNS void AS $$
BEGIN
  INSERT INTO public.activity_log (user_id, action, entity_type, entity_id, metadata)
  VALUES (auth.uid(), p_action, p_entity_type, p_entity_id, p_metadata);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 8. INCREMENT VIEW COUNT
-- =====================================================
-- Increment view count for listings/marketplace items
CREATE OR REPLACE FUNCTION public.increment_view_count(
  p_entity_type TEXT,
  p_entity_id UUID
)
RETURNS void AS $$
BEGIN
  IF p_entity_type = 'listing' THEN
    UPDATE public.listings 
    SET views_count = views_count + 1 
    WHERE id = p_entity_id;
  ELSIF p_entity_type = 'marketplace_item' THEN
    UPDATE public.marketplace_items 
    SET views_count = views_count + 1 
    WHERE id = p_entity_id;
  END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- =====================================================
-- 9. SEARCH LISTINGS
-- =====================================================
-- Full-text search for listings
CREATE OR REPLACE FUNCTION public.search_listings(
  search_query TEXT,
  p_type TEXT DEFAULT NULL,
  p_university TEXT DEFAULT NULL,
  p_min_price DECIMAL DEFAULT NULL,
  p_max_price DECIMAL DEFAULT NULL
)
RETURNS SETOF public.listings AS $$
BEGIN
  RETURN QUERY
  SELECT *
  FROM public.listings
  WHERE available = true
    AND (search_query IS NULL OR 
         to_tsvector('english', title || ' ' || description || ' ' || location) @@ plainto_tsquery('english', search_query))
    AND (p_type IS NULL OR type = p_type)
    AND (p_university IS NULL OR university_proximity = p_university OR university_proximity = 'Both')
    AND (p_min_price IS NULL OR price >= p_min_price)
    AND (p_max_price IS NULL OR price <= p_max_price)
  ORDER BY 
    CASE WHEN is_featured THEN 0 ELSE 1 END,
    created_at DESC;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 10. SEARCH MARKETPLACE ITEMS
-- =====================================================
-- Full-text search for marketplace items
CREATE OR REPLACE FUNCTION public.search_marketplace_items(
  search_query TEXT,
  p_category TEXT DEFAULT NULL,
  p_condition TEXT DEFAULT NULL,
  p_min_price DECIMAL DEFAULT NULL,
  p_max_price DECIMAL DEFAULT NULL
)
RETURNS SETOF public.marketplace_items AS $$
BEGIN
  RETURN QUERY
  SELECT *
  FROM public.marketplace_items
  WHERE sold = false
    AND (search_query IS NULL OR 
         to_tsvector('english', title || ' ' || description) @@ plainto_tsquery('english', search_query))
    AND (p_category IS NULL OR category = p_category)
    AND (p_condition IS NULL OR condition = p_condition)
    AND (p_min_price IS NULL OR price >= p_min_price)
    AND (p_max_price IS NULL OR price <= p_max_price)
  ORDER BY created_at DESC;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 11. GET USER STATISTICS
-- =====================================================
-- Get statistics for a user
CREATE OR REPLACE FUNCTION public.get_user_statistics(p_user_id UUID)
RETURNS TABLE (
  total_listings BIGINT,
  total_bookings BIGINT,
  total_reviews BIGINT,
  average_rating DECIMAL,
  total_favorites BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    (SELECT COUNT(*) FROM public.listings WHERE owner_id = p_user_id),
    (SELECT COUNT(*) FROM public.bookings WHERE student_id = p_user_id),
    (SELECT COUNT(*) FROM public.reviews WHERE reviewer_id = p_user_id),
    (SELECT AVG(rating) FROM public.reviews r 
     JOIN public.listings l ON r.listing_id = l.id 
     WHERE l.owner_id = p_user_id),
    (SELECT COUNT(*) FROM public.favorites WHERE user_id = p_user_id);
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 12. GET ADMIN ANALYTICS
-- =====================================================
-- Get comprehensive analytics for admin dashboard
CREATE OR REPLACE FUNCTION public.get_admin_analytics()
RETURNS TABLE (
  total_listings BIGINT,
  total_bookings BIGINT,
  total_revenue DECIMAL,
  active_students BIGINT,
  marketplace_items BIGINT,
  pending_bookings BIGINT,
  confirmed_bookings BIGINT,
  cbu_students BIGINT,
  northrise_students BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    (SELECT COUNT(*) FROM public.listings WHERE available = true),
    (SELECT COUNT(*) FROM public.bookings),
    (SELECT COALESCE(SUM(total_price), 0) FROM public.bookings WHERE status = 'confirmed'),
    (SELECT COUNT(*) FROM public.users WHERE role = 'student'),
    (SELECT COUNT(*) FROM public.marketplace_items WHERE sold = false),
    (SELECT COUNT(*) FROM public.bookings WHERE status = 'pending'),
    (SELECT COUNT(*) FROM public.bookings WHERE status = 'confirmed'),
    (SELECT COUNT(*) FROM public.users WHERE role = 'student' AND university = 'CBU'),
    (SELECT COUNT(*) FROM public.users WHERE role = 'student' AND university = 'Northrise');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
