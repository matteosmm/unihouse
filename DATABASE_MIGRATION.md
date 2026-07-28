# Database Migration for Lenco Payment Integration

## Required Database Changes

You need to update your Supabase `bookings` table to support the payment functionality. Run these SQL commands in your Supabase SQL Editor:

### 1. Add Payment Columns to Bookings Table

```sql
-- Add payment-related columns
ALTER TABLE bookings 
ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'unpaid',
ADD COLUMN IF NOT EXISTS payment_reference TEXT,
ADD COLUMN IF NOT EXISTS payment_method TEXT,
ADD COLUMN IF NOT EXISTS reservation_fee DECIMAL(10,2) DEFAULT 250,
ADD COLUMN IF NOT EXISTS payment_deadline TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS paid_at TIMESTAMP WITH TIME ZONE;

-- Add check constraint for payment_status
ALTER TABLE bookings 
ADD CONSTRAINT payment_status_check 
CHECK (payment_status IN ('unpaid', 'paid', 'expired'));

-- Add check constraint for payment_method
ALTER TABLE bookings 
ADD CONSTRAINT payment_method_check 
CHECK (payment_method IN ('mtn_money', 'airtel_money') OR payment_method IS NULL);
```

### 2. Create Index for Payment Queries

```sql
-- Create index for faster payment status queries
CREATE INDEX IF NOT EXISTS idx_bookings_payment_status 
ON bookings(payment_status);

-- Create index for payment deadline queries
CREATE INDEX IF NOT EXISTS idx_bookings_payment_deadline 
ON bookings(payment_deadline);
```

### 3. Create Function to Auto-Expire Unpaid Bookings (Optional)

```sql
-- Function to mark expired bookings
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

-- Create a cron job to run this function daily (requires pg_cron extension)
-- SELECT cron.schedule('expire-unpaid-bookings', '0 0 * * *', 'SELECT expire_unpaid_bookings()');
```

### 4. Update Row Level Security (RLS) Policies

```sql
-- Allow students to view their own payment information
CREATE POLICY "Students can view their own booking payments"
ON bookings FOR SELECT
USING (auth.uid() = student_id);

-- Allow students to update payment reference when initiating payment
CREATE POLICY "Students can update payment reference"
ON bookings FOR UPDATE
USING (auth.uid() = student_id)
WITH CHECK (auth.uid() = student_id);

-- Allow admins to view all payment information
CREATE POLICY "Admins can view all booking payments"
ON bookings FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM users
    WHERE users.id = auth.uid()
    AND users.role = 'admin'
  )
);
```

### 5. Update Existing Bookings (Optional)

If you have existing bookings, you may want to set default values:

```sql
-- Update existing bookings with default payment values
UPDATE bookings
SET 
  payment_status = 'unpaid',
  reservation_fee = 250,
  payment_deadline = created_at + INTERVAL '3 days'
WHERE payment_status IS NULL;
```

## Verification

After running the migrations, verify the changes:

```sql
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
```

## Rollback (If Needed)

If you need to rollback the changes:

```sql
-- Remove columns
ALTER TABLE bookings 
DROP COLUMN IF EXISTS payment_status,
DROP COLUMN IF EXISTS payment_reference,
DROP COLUMN IF EXISTS payment_method,
DROP COLUMN IF EXISTS reservation_fee,
DROP COLUMN IF EXISTS payment_deadline,
DROP COLUMN IF EXISTS paid_at;

-- Drop indexes
DROP INDEX IF EXISTS idx_bookings_payment_status;
DROP INDEX IF EXISTS idx_bookings_payment_deadline;

-- Drop function
DROP FUNCTION IF EXISTS expire_unpaid_bookings();
```

## Notes

- The `reservation_fee` is set to K250 ZMW by default
- Payment deadline is automatically set to 3 days from booking creation
- Payment status can be: 'unpaid', 'paid', or 'expired'
- Payment method can be: 'mtn_money' or 'airtel_money'
- All timestamps are stored in UTC with timezone
