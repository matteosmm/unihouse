-- ============================================================================
-- ADD ROOM AVAILABILITY TRACKING TO LISTINGS
-- Run this script in your Supabase SQL Editor
-- ============================================================================

-- 1. Add room availability columns to listings table
ALTER TABLE listings 
ADD COLUMN IF NOT EXISTS total_rooms INTEGER DEFAULT 1,
ADD COLUMN IF NOT EXISTS available_rooms INTEGER DEFAULT 1;

-- 2. Update existing listings with default values
-- Set total_rooms equal to bedrooms and available_rooms equal to total_rooms
UPDATE listings
SET 
  total_rooms = bedrooms,
  available_rooms = bedrooms
WHERE total_rooms IS NULL OR available_rooms IS NULL;

-- 3. Add check constraint to ensure available_rooms doesn't exceed total_rooms
ALTER TABLE listings 
ADD CONSTRAINT available_rooms_check 
CHECK (available_rooms >= 0 AND available_rooms <= total_rooms);

-- 4. Create index for faster availability queries
CREATE INDEX IF NOT EXISTS idx_listings_available_rooms 
ON listings(available_rooms);

-- 5. Create function to restore room when booking is cancelled
CREATE OR REPLACE FUNCTION restore_room_on_cancel()
RETURNS TRIGGER AS $$
BEGIN
  -- If booking status changed to cancelled, restore the room
  IF OLD.status != 'cancelled' AND NEW.status = 'cancelled' THEN
    UPDATE listings
    SET 
      available_rooms = available_rooms + 1,
      available = true
    WHERE id = NEW.listing_id;
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 6. Create trigger to auto-restore rooms on booking cancellation
DROP TRIGGER IF EXISTS trigger_restore_room_on_cancel ON bookings;
CREATE TRIGGER trigger_restore_room_on_cancel
AFTER UPDATE ON bookings
FOR EACH ROW
EXECUTE FUNCTION restore_room_on_cancel();

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Check if columns were added
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'listings'
  AND column_name IN ('total_rooms', 'available_rooms');

-- Check constraints
SELECT constraint_name, constraint_type
FROM information_schema.table_constraints
WHERE table_name = 'listings'
  AND constraint_name LIKE '%room%';

-- Check indexes
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename = 'listings'
  AND indexname LIKE '%room%';

-- View listings with room availability
SELECT 
  id,
  title,
  bedrooms,
  total_rooms,
  available_rooms,
  available,
  CASE 
    WHEN available_rooms = 0 THEN 'Fully Booked'
    WHEN available_rooms < total_rooms THEN 'Partially Available'
    ELSE 'Fully Available'
  END as availability_status
FROM listings
ORDER BY created_at DESC
LIMIT 10;

-- ============================================================================
-- DONE! Room availability tracking is now enabled
-- ============================================================================
