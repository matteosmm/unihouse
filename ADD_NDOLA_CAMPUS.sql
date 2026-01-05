-- ============================================================================
-- ADD NDOLA CAMPUS OPTION TO UNIVERSITY PROXIMITY
-- Run this script in your Supabase SQL Editor
-- ============================================================================

-- 1. Update the university_proximity column to allow 'Ndola' value
-- Note: If you have a CHECK constraint, you'll need to drop and recreate it

-- First, check if there's an existing constraint
SELECT constraint_name 
FROM information_schema.constraint_column_usage 
WHERE table_name = 'listings' 
AND column_name = 'university_proximity';

-- If a constraint exists, drop it (replace 'constraint_name' with actual name)
-- ALTER TABLE listings DROP CONSTRAINT IF EXISTS listings_university_proximity_check;

-- Now the column can accept any text value including 'Ndola'
-- No schema change needed if using TEXT type

-- 2. Optionally add a new CHECK constraint that includes Ndola
ALTER TABLE listings 
DROP CONSTRAINT IF EXISTS listings_university_proximity_check;

ALTER TABLE listings 
ADD CONSTRAINT listings_university_proximity_check 
CHECK (university_proximity IN ('CBU', 'Northrise', 'Ndola', 'Both'));

-- 3. Update existing listings if needed (optional)
-- Example: Update listings in Ndola area to have 'Ndola' proximity
-- UPDATE listings 
-- SET university_proximity = 'Ndola' 
-- WHERE location ILIKE '%ndola%';

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Check the constraint
SELECT constraint_name, check_clause
FROM information_schema.check_constraints
WHERE constraint_name LIKE '%university_proximity%';

-- View all unique university_proximity values
SELECT DISTINCT university_proximity, COUNT(*) as count
FROM listings
GROUP BY university_proximity
ORDER BY count DESC;

-- View sample listings
SELECT id, title, location, university_proximity
FROM listings
ORDER BY created_at DESC
LIMIT 10;

-- ============================================================================
-- DONE! Ndola campus option is now available
-- ============================================================================
