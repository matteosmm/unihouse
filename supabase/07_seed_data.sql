-- =====================================================
-- UniHouse Database Setup - Part 7: Seed Data
-- =====================================================
-- Insert sample data for testing (OPTIONAL)

-- ⚠️ IMPORTANT: This script will only work AFTER you create users through the app
-- Do NOT run this script until you have created at least one admin account

-- =====================================================
-- HOW TO USE THIS SCRIPT
-- =====================================================
-- 1. Create an admin account through your app first
-- 2. Get the admin's UUID from the users table:
--    SELECT id, email FROM public.users WHERE role = 'admin';
-- 3. Replace 'YOUR_ADMIN_UUID_HERE' below with the actual UUID
-- 4. Then run this script

-- =====================================================
-- SAMPLE LISTINGS
-- =====================================================
-- ⚠️ REPLACE 'YOUR_ADMIN_UUID_HERE' WITH ACTUAL ADMIN UUID BEFORE RUNNING

-- First, let's create a variable to hold the admin UUID
-- You can get this by running: SELECT id FROM public.users WHERE role = 'admin' LIMIT 1;

-- ⚠️ STOP! Before running this script:
-- 1. Create an admin account in your app
-- 2. Get the admin UUID by running:
--    SELECT id, email FROM public.users WHERE role = 'admin' LIMIT 1;
-- 3. Replace 'YOUR_ADMIN_UUID_HERE' in all INSERT statements below

-- Uncomment and run ONLY AFTER replacing YOUR_ADMIN_UUID_HERE with actual UUID

/*
-- Sample Apartment
INSERT INTO public.listings (
  title,
  description,
  price,
  location,
  type,
  amenities,
  images,
  available,
  bedrooms,
  bathrooms,
  square_meters,
  furnished,
  pets_allowed,
  owner_id,
  university_proximity,
  is_featured,
  available_from,
  lease_duration
) VALUES (
  'Modern 2-Bedroom Apartment Near CBU',
  'Spacious and modern 2-bedroom apartment located just 5 minutes from Copperbelt University. Features include a fully equipped kitchen, high-speed WiFi, and 24/7 security. Perfect for students looking for comfortable and convenient accommodation.',
  2500.00,
  'Riverside, Kitwe',
  'apartment',
  ARRAY['WiFi', 'Security', 'Parking', 'Kitchen', 'Laundry'],
  ARRAY['https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800', 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800'],
  true,
  2,
  1,
  65,
  true,
  false,
  'YOUR_ADMIN_UUID_HERE'::uuid, -- ⚠️ REPLACE THIS
  'CBU',
  true,
  CURRENT_DATE,
  '12 months'
);

-- Sample Room
INSERT INTO public.listings (
  title,
  description,
  price,
  location,
  type,
  amenities,
  images,
  available,
  bedrooms,
  bathrooms,
  furnished,
  owner_id,
  university_proximity,
  available_from
) VALUES (
  'Affordable Single Room - Northrise Area',
  'Clean and affordable single room perfect for students. Shared bathroom and kitchen facilities. Close to Northrise University campus with easy access to public transport.',
  800.00,
  'Ndola Central',
  'room',
  ARRAY['WiFi', 'Shared Kitchen', 'Security'],
  ARRAY['https://images.unsplash.com/photo-1540518614846-7eded433c457?w=800'],
  true,
  1,
  1,
  false,
  'YOUR_ADMIN_UUID_HERE'::uuid, -- ⚠️ REPLACE THIS
  'Northrise',
  CURRENT_DATE
);

-- Sample Studio
INSERT INTO public.listings (
  title,
  description,
  price,
  location,
  type,
  amenities,
  images,
  available,
  bedrooms,
  bathrooms,
  square_meters,
  furnished,
  owner_id,
  university_proximity,
  is_featured
) VALUES (
  'Cozy Studio Apartment - Both Universities',
  'Perfect studio apartment located between CBU and Northrise. Ideal for students who value privacy and convenience. Fully furnished with modern amenities.',
  1500.00,
  'Kitwe Town Center',
  'studio',
  ARRAY['WiFi', 'Furnished', 'AC', 'Security', 'Parking'],
  ARRAY['https://images.unsplash.com/photo-1554995207-c18c203602cb?w=800'],
  true,
  1,
  1,
  35,
  true,
  'YOUR_ADMIN_UUID_HERE'::uuid, -- ⚠️ REPLACE THIS
  'Both',
  true
);

-- =====================================================
-- SAMPLE MARKETPLACE ITEMS
-- =====================================================

-- Sample Electronics
INSERT INTO public.marketplace_items (
  title,
  description,
  price,
  category,
  images,
  condition,
  seller_id,
  negotiable,
  delivery_available,
  location
) VALUES (
  'HP Laptop - Core i5, 8GB RAM',
  'Gently used HP laptop in excellent condition. Perfect for students. Comes with charger and laptop bag. Core i5 processor, 8GB RAM, 256GB SSD.',
  2800.00,
  'electronics',
  ARRAY['https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=800'],
  'good',
  'YOUR_ADMIN_UUID_HERE'::uuid, -- ⚠️ REPLACE THIS
  true,
  true,
  'CBU Campus'
);

-- Sample Books
INSERT INTO public.marketplace_items (
  title,
  description,
  price,
  category,
  images,
  condition,
  seller_id,
  negotiable,
  location
) VALUES (
  'Engineering Textbooks Bundle',
  'Set of 5 engineering textbooks for first and second year students. Includes Mathematics, Physics, and Engineering Drawing books. All in great condition with minimal highlighting.',
  500.00,
  'books',
  ARRAY['https://images.unsplash.com/photo-1495446815901-a7297e633e8d?w=800'],
  'like-new',
  'YOUR_ADMIN_UUID_HERE'::uuid, -- ⚠️ REPLACE THIS
  true,
  'Northrise Campus'
);

-- Sample Furniture
INSERT INTO public.marketplace_items (
  title,
  description,
  price,
  category,
  images,
  condition,
  seller_id,
  negotiable,
  delivery_available,
  location
) VALUES (
  'Study Desk and Chair Set',
  'Sturdy wooden study desk with matching chair. Perfect for student accommodation. Desk has drawers for storage. Selling due to relocation.',
  600.00,
  'furniture',
  ARRAY['https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?w=800'],
  'good',
  'YOUR_ADMIN_UUID_HERE'::uuid, -- ⚠️ REPLACE THIS
  true,
  true,
  'Riverside, Kitwe'
);

-- =====================================================
-- SAMPLE ANALYTICS DATA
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

*/

-- =====================================================
-- ANALYTICS SEED DATA (Safe to run anytime)
-- =====================================================
-- This section is safe to run without user accounts
