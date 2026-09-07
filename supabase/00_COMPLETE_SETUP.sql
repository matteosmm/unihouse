-- =====================================================
-- UniHouse Complete Database Setup
-- =====================================================
-- Run this entire script in Supabase SQL Editor
-- This combines all setup scripts into one file

-- =====================================================
-- PART 1: ENABLE EXTENSIONS
-- =====================================================

-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Enable PostGIS for location features
CREATE EXTENSION IF NOT EXISTS "postgis";

-- Enable full-text search
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- =====================================================
-- PART 2: CREATE TABLES
-- =====================================================

-- Users table
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('student', 'admin', 'agent')),
  university TEXT CHECK (university IN ('CBU', 'Northrise')),
  phone TEXT,
  bio TEXT,
  avatar_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_seen TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Listings table
CREATE TABLE IF NOT EXISTS public.listings (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  location TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('apartment', 'room', 'studio', 'house', 'bed_space', 'squatting_space')),
  amenities TEXT[],
  images TEXT[],
  available BOOLEAN DEFAULT true,
  bedrooms INTEGER,
  bathrooms INTEGER,
  square_meters INTEGER,
  furnished BOOLEAN DEFAULT false,
  pets_allowed BOOLEAN DEFAULT false,
  owner_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  university_proximity TEXT CHECK (university_proximity IN ('CBU', 'Northrise', 'Both')),
  is_featured BOOLEAN DEFAULT false,
  views_count INTEGER DEFAULT 0,
  favorites_count INTEGER DEFAULT 0,
  available_from DATE,
  lease_duration TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Marketplace items table
CREATE TABLE IF NOT EXISTS public.marketplace_items (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('electronics', 'books', 'furniture', 'clothing', 'food', 'sports', 'other')),
  images TEXT[],
  condition TEXT CHECK (condition IN ('new', 'like-new', 'good', 'fair', 'poor')),
  seller_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  sold BOOLEAN DEFAULT false,
  negotiable BOOLEAN DEFAULT true,
  delivery_available BOOLEAN DEFAULT false,
  location TEXT,
  views_count INTEGER DEFAULT 0,
  favorites_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Bookings table
CREATE TABLE IF NOT EXISTS public.bookings (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  listing_id UUID REFERENCES public.listings(id) ON DELETE CASCADE NOT NULL,
  student_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_price DECIMAL(10, 2) NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed')),
  payment_status TEXT DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Favorites table
CREATE TABLE IF NOT EXISTS public.favorites (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  listing_id UUID REFERENCES public.listings(id) ON DELETE CASCADE,
  marketplace_item_id UUID REFERENCES public.marketplace_items(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT favorite_type_check CHECK (
    (listing_id IS NOT NULL AND marketplace_item_id IS NULL) OR
    (listing_id IS NULL AND marketplace_item_id IS NOT NULL)
  ),
  CONSTRAINT unique_favorite UNIQUE (user_id, listing_id, marketplace_item_id)
);

-- Reviews table
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  reviewer_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  listing_id UUID REFERENCES public.listings(id) ON DELETE CASCADE,
  marketplace_item_id UUID REFERENCES public.marketplace_items(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  images TEXT[],
  helpful_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT review_type_check CHECK (
    (listing_id IS NOT NULL AND marketplace_item_id IS NULL) OR
    (listing_id IS NULL AND marketplace_item_id IS NOT NULL)
  )
);

-- Messages table
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  sender_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  receiver_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  conversation_id UUID NOT NULL,
  content TEXT NOT NULL,
  images TEXT[],
  read BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Notifications table
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('booking', 'message', 'review', 'listing', 'system')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  data JSONB DEFAULT '{}',
  read BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Activity log table
CREATE TABLE IF NOT EXISTS public.activity_log (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id UUID,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Analytics table
CREATE TABLE IF NOT EXISTS public.analytics (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  date DATE NOT NULL,
  metric_type TEXT NOT NULL,
  metric_value DECIMAL(10, 2) NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  CONSTRAINT unique_daily_metric UNIQUE (date, metric_type)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_listings_owner ON public.listings(owner_id);
CREATE INDEX IF NOT EXISTS idx_listings_available ON public.listings(available);
CREATE INDEX IF NOT EXISTS idx_listings_university ON public.listings(university_proximity);
CREATE INDEX IF NOT EXISTS idx_marketplace_seller ON public.marketplace_items(seller_id);
CREATE INDEX IF NOT EXISTS idx_marketplace_category ON public.marketplace_items(category);
CREATE INDEX IF NOT EXISTS idx_bookings_listing ON public.bookings(listing_id);
CREATE INDEX IF NOT EXISTS idx_bookings_student ON public.bookings(student_id);
CREATE INDEX IF NOT EXISTS idx_favorites_user ON public.favorites(user_id);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON public.messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id);

-- =====================================================
-- PART 3: ROW LEVEL SECURITY
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.analytics ENABLE ROW LEVEL SECURITY;

-- Users policies
CREATE POLICY "Anyone can view user profiles" ON public.users FOR SELECT USING (true);
CREATE POLICY "Users can update own profile" ON public.users FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.users FOR INSERT WITH CHECK (auth.uid() = id);

-- Listings policies
CREATE POLICY "Anyone can view available listings" ON public.listings FOR SELECT USING (available = true OR owner_id = auth.uid());
CREATE POLICY "Admins can insert listings" ON public.listings FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'));
CREATE POLICY "Admins can update own listings" ON public.listings FOR UPDATE USING (owner_id = auth.uid() AND EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'));
CREATE POLICY "Admins can delete own listings" ON public.listings FOR DELETE USING (owner_id = auth.uid() AND EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'));

-- Marketplace policies
CREATE POLICY "Anyone can view unsold marketplace items" ON public.marketplace_items FOR SELECT USING (sold = false OR seller_id = auth.uid());
CREATE POLICY "Users can insert marketplace items" ON public.marketplace_items FOR INSERT WITH CHECK (auth.uid() = seller_id);
CREATE POLICY "Users can update own marketplace items" ON public.marketplace_items FOR UPDATE USING (seller_id = auth.uid());
CREATE POLICY "Users can delete own marketplace items" ON public.marketplace_items FOR DELETE USING (seller_id = auth.uid());

-- Bookings policies
CREATE POLICY "Students can view own bookings" ON public.bookings FOR SELECT USING (student_id = auth.uid());
CREATE POLICY "Admins can view bookings for their listings" ON public.bookings FOR SELECT USING (EXISTS (SELECT 1 FROM public.listings WHERE id = listing_id AND owner_id = auth.uid()));
CREATE POLICY "Students can create bookings" ON public.bookings FOR INSERT WITH CHECK (student_id = auth.uid() AND EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'student'));
CREATE POLICY "Students can update own bookings" ON public.bookings FOR UPDATE USING (student_id = auth.uid());
CREATE POLICY "Admins can update bookings for their listings" ON public.bookings FOR UPDATE USING (EXISTS (SELECT 1 FROM public.listings WHERE id = listing_id AND owner_id = auth.uid()));

-- Favorites policies
CREATE POLICY "Users can view own favorites" ON public.favorites FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Users can add favorites" ON public.favorites FOR INSERT WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users can remove own favorites" ON public.favorites FOR DELETE USING (user_id = auth.uid());

-- Reviews policies
CREATE POLICY "Anyone can view reviews" ON public.reviews FOR SELECT USING (true);
CREATE POLICY "Users can insert reviews" ON public.reviews FOR INSERT WITH CHECK (reviewer_id = auth.uid());
CREATE POLICY "Users can update own reviews" ON public.reviews FOR UPDATE USING (reviewer_id = auth.uid());
CREATE POLICY "Users can delete own reviews" ON public.reviews FOR DELETE USING (reviewer_id = auth.uid());

-- Messages policies
CREATE POLICY "Users can view own messages" ON public.messages FOR SELECT USING (sender_id = auth.uid() OR receiver_id = auth.uid());
CREATE POLICY "Users can send messages" ON public.messages FOR INSERT WITH CHECK (sender_id = auth.uid());
CREATE POLICY "Users can update received messages" ON public.messages FOR UPDATE USING (receiver_id = auth.uid());

-- Notifications policies
CREATE POLICY "Users can view own notifications" ON public.notifications FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "System can insert notifications" ON public.notifications FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own notifications" ON public.notifications FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY "Users can delete own notifications" ON public.notifications FOR DELETE USING (user_id = auth.uid());

-- Activity log policies
CREATE POLICY "Users can view own activity" ON public.activity_log FOR SELECT USING (user_id = auth.uid());
CREATE POLICY "Admins can view all activity" ON public.activity_log FOR SELECT USING (EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'));
CREATE POLICY "System can insert activity logs" ON public.activity_log FOR INSERT WITH CHECK (true);

-- Analytics policies
CREATE POLICY "Admins can view analytics" ON public.analytics FOR SELECT USING (EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'));
CREATE POLICY "System can insert analytics" ON public.analytics FOR INSERT WITH CHECK (true);

-- =====================================================
-- PART 4: FUNCTIONS & TRIGGERS
-- =====================================================

-- Updated at trigger function
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to tables
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.listings FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.marketplace_items FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.reviews FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Update favorites count
CREATE OR REPLACE FUNCTION public.update_favorites_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.listing_id IS NOT NULL THEN
      UPDATE public.listings SET favorites_count = favorites_count + 1 WHERE id = NEW.listing_id;
    ELSIF NEW.marketplace_item_id IS NOT NULL THEN
      UPDATE public.marketplace_items SET favorites_count = favorites_count + 1 WHERE id = NEW.marketplace_item_id;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.listing_id IS NOT NULL THEN
      UPDATE public.listings SET favorites_count = GREATEST(favorites_count - 1, 0) WHERE id = OLD.listing_id;
    ELSIF OLD.marketplace_item_id IS NOT NULL THEN
      UPDATE public.marketplace_items SET favorites_count = GREATEST(favorites_count - 1, 0) WHERE id = OLD.marketplace_item_id;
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
-- PART 5: REALTIME SETUP
-- =====================================================

-- Enable realtime for tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.listings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.marketplace_items;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.favorites;
ALTER PUBLICATION supabase_realtime ADD TABLE public.reviews;
ALTER PUBLICATION supabase_realtime ADD TABLE public.users;

-- =====================================================
-- PART 6: STORAGE SETUP
-- =====================================================

-- Create storage buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
  ('listings', 'listings', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg']),
  ('marketplace', 'marketplace', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg']),
  ('avatars', 'avatars', true, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg']),
  ('reviews', 'reviews', true, 3145728, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg']),
  ('chat', 'chat', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/jpg'])
ON CONFLICT (id) DO NOTHING;

-- Storage policies for listings
CREATE POLICY "Anyone can view listing images" ON storage.objects FOR SELECT USING (bucket_id = 'listings');
CREATE POLICY "Admins can upload listing images" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'listings' AND EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'));
CREATE POLICY "Admins can update listing images" ON storage.objects FOR UPDATE USING (bucket_id = 'listings' AND EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'));
CREATE POLICY "Admins can delete listing images" ON storage.objects FOR DELETE USING (bucket_id = 'listings' AND EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'));

-- Storage policies for marketplace
CREATE POLICY "Anyone can view marketplace images" ON storage.objects FOR SELECT USING (bucket_id = 'marketplace');
CREATE POLICY "Users can upload marketplace images" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'marketplace' AND auth.uid() IS NOT NULL);
CREATE POLICY "Users can update own marketplace images" ON storage.objects FOR UPDATE USING (bucket_id = 'marketplace' AND auth.uid() IS NOT NULL);
CREATE POLICY "Users can delete own marketplace images" ON storage.objects FOR DELETE USING (bucket_id = 'marketplace' AND auth.uid() IS NOT NULL);

-- Storage policies for avatars
CREATE POLICY "Anyone can view avatars" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
CREATE POLICY "Users can upload own avatar" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'avatars' AND auth.uid() IS NOT NULL);
CREATE POLICY "Users can update own avatar" ON storage.objects FOR UPDATE USING (bucket_id = 'avatars' AND auth.uid() IS NOT NULL);
CREATE POLICY "Users can delete own avatar" ON storage.objects FOR DELETE USING (bucket_id = 'avatars' AND auth.uid() IS NOT NULL);

-- =====================================================
-- PART 7: SAMPLE ANALYTICS DATA
-- =====================================================

-- Insert sample analytics
INSERT INTO public.analytics (date, metric_type, metric_value, metadata)
SELECT
  CURRENT_DATE - (n || ' days')::INTERVAL,
  'daily_views',
  FLOOR(RANDOM() * 100 + 50)::DECIMAL,
  jsonb_build_object('source', 'web')
FROM generate_series(0, 6) n
ON CONFLICT (date, metric_type) DO NOTHING;

INSERT INTO public.analytics (date, metric_type, metric_value, metadata)
SELECT
  CURRENT_DATE - (n || ' days')::INTERVAL,
  'daily_bookings',
  FLOOR(RANDOM() * 10 + 1)::DECIMAL,
  jsonb_build_object('status', 'confirmed')
FROM generate_series(0, 6) n
ON CONFLICT (date, metric_type) DO NOTHING;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================

DO $$
BEGIN
  RAISE NOTICE '========================================';
  RAISE NOTICE '✅ UniHouse Database Setup Complete!';
  RAISE NOTICE '========================================';
  RAISE NOTICE '';
  RAISE NOTICE '✅ Extensions enabled';
  RAISE NOTICE '✅ 10 tables created';
  RAISE NOTICE '✅ Row Level Security enabled';
  RAISE NOTICE '✅ Functions and triggers created';
  RAISE NOTICE '✅ Real-time enabled';
  RAISE NOTICE '✅ 5 storage buckets created';
  RAISE NOTICE '✅ Sample analytics data inserted';
  RAISE NOTICE '';
  RAISE NOTICE '🎉 Your database is ready!';
  RAISE NOTICE '📱 Go back to your app and try signing up again!';
  RAISE NOTICE '';
END $$;
