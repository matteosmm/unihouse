-- ============================================================================
-- LENCO PAYMENT INTEGRATION - DATABASE MIGRATION
-- Run this entire script in your Supabase SQL Editor
-- ============================================================================

-- 1. Add payment-related columns to bookings table
ALTER TABLE bookings 
ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'unpaid',
ADD COLUMN IF NOT EXISTS payment_reference TEXT,
ADD COLUMN IF NOT EXISTS payment_method TEXT,
ADD COLUMN IF NOT EXISTS reservation_fee DECIMAL(10,2) DEFAULT 250,
ADD COLUMN IF NOT EXISTS payment_deadline TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS paid_at TIMESTAMP WITH TIME ZONE;

-- 2. Add check constraint for payment_status
ALTER TABLE bookings 
ADD CONSTRAINT payment_status_check 
CHECK (payment_status IN ('unpaid', 'paid', 'expired'));

-- 3. Add check constraint for payment_method
ALTER TABLE bookings 
ADD CONSTRAINT payment_method_check 
CHECK (payment_method IN ('mtn_money', 'airtel_money') OR payment_method IS NULL);

-- 4. Create index for faster payment status queries
CREATE INDEX IF NOT EXISTS idx_bookings_payment_status 
ON bookings(payment_status);

-- 5. Create index for payment deadline queries
CREATE INDEX IF NOT EXISTS idx_bookings_payment_deadline 
ON bookings(payment_deadline);

-- 6. Update existing bookings with default payment values (if any exist)
UPDATE bookings
SET 
  payment_status = 'unpaid',
  reservation_fee = 250,
  payment_deadline = created_at + INTERVAL '3 days'
WHERE payment_status IS NULL;

-- 7. Create function to auto-expire unpaid bookings
CREATE OR REPLACE FUNCTION expire_unpaid_bookings()
RETURNS void AS $$
BEGIN
  UPDATE bookings
  SET payment_status = 'expired',
      status = 'cancelled'
  WHERE payment_status = 'unpaid'
    AND payment_deadline < NOW()
    AND status = 'pending';
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- VERIFICATION QUERIES (Run these to confirm everything worked)
-- ============================================================================

-- Check if columns were added
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'bookings'
  AND column_name IN ('payment_status', 'payment_reference', 'payment_method', 'reservation_fee', 'payment_deadline', 'paid_at');

-- Check constraints
SELECT constraint_name, constraint_type
FROM information_schema.table_constraints
WHERE table_name = 'bookings'
  AND constraint_name LIKE '%payment%';

-- Check indexes
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename = 'bookings'
  AND indexname LIKE '%payment%';

-- ============================================================================
-- DONE! Your database is now ready for Lenco payment integration
-- ============================================================================
