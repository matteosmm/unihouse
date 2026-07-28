-- =====================================================
-- UniHouse Database Setup - Part 7: SAFE Seed Data
-- =====================================================
-- This script only inserts analytics data (safe to run anytime)
-- For listings and marketplace items, use the app interface

-- =====================================================
-- ANALYTICS SEED DATA (Safe to run without users)
-- =====================================================

-- Insert daily analytics for the past 7 days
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

INSERT INTO public.analytics (date, metric_type, metric_value, metadata)
SELECT
  CURRENT_DATE - (n || ' days')::INTERVAL,
  'daily_revenue',
  FLOOR(RANDOM() * 5000 + 1000)::DECIMAL,
  jsonb_build_object('currency', 'ZMW')
FROM generate_series(0, 6) n
ON CONFLICT (date, metric_type) DO NOTHING;

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================
DO $$
BEGIN
  RAISE NOTICE '✅ Analytics seed data inserted successfully!';
  RAISE NOTICE '📝 To add listings and marketplace items:';
  RAISE NOTICE '   1. Create an admin account in your app';
  RAISE NOTICE '   2. Use the "Add Listing" screen to add properties';
  RAISE NOTICE '   3. Use the marketplace to add items';
END $$;
