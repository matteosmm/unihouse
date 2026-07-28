-- =====================================================
-- Verify Database Setup
-- =====================================================
-- Run this to check if everything is set up correctly

-- Check if tables exist
SELECT 
    'Tables Check' as check_type,
    COUNT(*) as count,
    CASE 
        WHEN COUNT(*) >= 10 THEN '✅ All tables exist'
        ELSE '❌ Missing tables'
    END as status
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN (
    'users', 'listings', 'marketplace_items', 'bookings', 
    'favorites', 'reviews', 'messages', 'notifications', 
    'activity_log', 'analytics'
);

-- Check if RLS is enabled
SELECT 
    'RLS Check' as check_type,
    COUNT(*) as count,
    CASE 
        WHEN COUNT(*) >= 10 THEN '✅ RLS enabled on all tables'
        ELSE '❌ RLS not enabled'
    END as status
FROM pg_tables 
WHERE schemaname = 'public' 
AND rowsecurity = true;

-- Check if storage buckets exist
SELECT 
    'Storage Check' as check_type,
    COUNT(*) as count,
    CASE 
        WHEN COUNT(*) >= 5 THEN '✅ All storage buckets exist'
        ELSE '❌ Missing storage buckets'
    END as status
FROM storage.buckets
WHERE id IN ('listings', 'marketplace', 'avatars', 'reviews', 'chat');

-- Check if policies exist
SELECT 
    'Policies Check' as check_type,
    COUNT(*) as count,
    CASE 
        WHEN COUNT(*) > 20 THEN '✅ Policies created'
        ELSE '❌ Missing policies'
    END as status
FROM pg_policies 
WHERE schemaname = 'public';

-- List all tables
SELECT 
    '📋 Table: ' || table_name as info
FROM information_schema.tables 
WHERE table_schema = 'public'
ORDER BY table_name;

-- List all storage buckets
SELECT 
    '🗄️ Bucket: ' || id as info
FROM storage.buckets
ORDER BY id;
