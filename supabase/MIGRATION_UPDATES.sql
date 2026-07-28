-- =====================================================
-- UniHouse Database Migration - Feature Updates
-- =====================================================
-- This script adds new features:
-- 1. Phone numbers for listings
-- 2. Marketplace approval system
-- 3. Enhanced booking fields
-- 4. Remove 'studio' type from listings

-- =====================================================
-- 1. ADD PHONE NUMBERS TO LISTINGS
-- =====================================================

-- Add phone_numbers column to listings table
ALTER TABLE public.listings 
ADD COLUMN IF NOT EXISTS phone_numbers TEXT[] DEFAULT '{}';

-- Add comment for documentation
COMMENT ON COLUMN public.listings.phone_numbers IS 'Array of contact phone numbers for the listing';

-- =====================================================
-- 2. UPDATE LISTING TYPE CONSTRAINT (Remove 'studio')
-- =====================================================

-- Drop the old constraint
ALTER TABLE public.listings 
DROP CONSTRAINT IF EXISTS listings_type_check;

-- Add new constraint without 'studio'
ALTER TABLE public.listings 
ADD CONSTRAINT listings_type_check 
CHECK (type IN ('apartment', 'room', 'house'));

-- Update any existing 'studio' listings to 'apartment'
UPDATE public.listings 
SET type = 'apartment' 
WHERE type = 'studio';

-- =====================================================
-- 3. ADD MARKETPLACE APPROVAL FIELDS
-- =====================================================

-- Add pending_approval column
ALTER TABLE public.marketplace_items 
ADD COLUMN IF NOT EXISTS pending_approval BOOLEAN DEFAULT true;

-- Add approved_by column (references admin user)
ALTER TABLE public.marketplace_items 
ADD COLUMN IF NOT EXISTS approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

-- Add approved_at timestamp
ALTER TABLE public.marketplace_items 
ADD COLUMN IF NOT EXISTS approved_at TIMESTAMP WITH TIME ZONE;

-- Add index for pending approvals
CREATE INDEX IF NOT EXISTS idx_marketplace_pending 
ON public.marketplace_items(pending_approval) 
WHERE pending_approval = true;

-- Add comments for documentation
COMMENT ON COLUMN public.marketplace_items.pending_approval IS 'Whether the item is pending admin approval';
COMMENT ON COLUMN public.marketplace_items.approved_by IS 'Admin user who approved the item';
COMMENT ON COLUMN public.marketplace_items.approved_at IS 'Timestamp when the item was approved';

-- =====================================================
-- 4. ENHANCE BOOKINGS TABLE
-- =====================================================

-- Add notes column if not exists
ALTER TABLE public.bookings 
ADD COLUMN IF NOT EXISTS notes TEXT;

-- Add updated_at column if not exists
ALTER TABLE public.bookings 
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

-- Add confirmed_at column if not exists
ALTER TABLE public.bookings 
ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMP WITH TIME ZONE;

-- Add cancelled_at column if not exists
ALTER TABLE public.bookings 
ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMP WITH TIME ZONE;

-- Add comments
COMMENT ON COLUMN public.bookings.notes IS 'Additional notes from the student';
COMMENT ON COLUMN public.bookings.confirmed_at IS 'Timestamp when booking was confirmed';
COMMENT ON COLUMN public.bookings.cancelled_at IS 'Timestamp when booking was cancelled';

-- =====================================================
-- 5. CREATE TRIGGER FOR BOOKINGS UPDATED_AT
-- =====================================================

-- Create function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_bookings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
DROP TRIGGER IF EXISTS trigger_update_bookings_updated_at ON public.bookings;
CREATE TRIGGER trigger_update_bookings_updated_at
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION update_bookings_updated_at();

-- =====================================================
-- 6. UPDATE RLS POLICIES FOR NEW FEATURES
-- =====================================================

-- Allow students to see only approved marketplace items
DROP POLICY IF EXISTS "Students can view approved marketplace items" ON public.marketplace_items;
CREATE POLICY "Students can view approved marketplace items"
ON public.marketplace_items FOR SELECT
TO authenticated
USING (
  pending_approval = false 
  OR seller_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.users 
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- Allow students to insert marketplace items (pending approval)
DROP POLICY IF EXISTS "Students can create marketplace items" ON public.marketplace_items;
CREATE POLICY "Students can create marketplace items"
ON public.marketplace_items FOR INSERT
TO authenticated
WITH CHECK (
  seller_id = auth.uid() 
  AND pending_approval = true
);

-- Allow admins to update marketplace items (for approval)
DROP POLICY IF EXISTS "Admins can update marketplace items" ON public.marketplace_items;
CREATE POLICY "Admins can update marketplace items"
ON public.marketplace_items FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.users 
    WHERE id = auth.uid() AND role = 'admin'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.users 
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- =====================================================
-- 7. CREATE NOTIFICATION FUNCTION FOR BOOKINGS
-- =====================================================

-- Function to notify admins of new bookings
CREATE OR REPLACE FUNCTION notify_admins_new_booking()
RETURNS TRIGGER AS $$
DECLARE
  admin_record RECORD;
  listing_title TEXT;
BEGIN
  -- Get listing title
  SELECT title INTO listing_title 
  FROM public.listings 
  WHERE id = NEW.listing_id;

  -- Create notification for all admins
  FOR admin_record IN 
    SELECT id FROM public.users WHERE role = 'admin'
  LOOP
    INSERT INTO public.notifications (
      user_id,
      type,
      title,
      message,
      data,
      read
    ) VALUES (
      admin_record.id,
      'booking',
      'New Booking Request',
      'A new booking request has been received for ' || listing_title,
      jsonb_build_object(
        'booking_id', NEW.id,
        'listing_id', NEW.listing_id,
        'student_id', NEW.student_id
      ),
      false
    );
  END LOOP;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for new bookings
DROP TRIGGER IF EXISTS trigger_notify_admins_new_booking ON public.bookings;
CREATE TRIGGER trigger_notify_admins_new_booking
  AFTER INSERT ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION notify_admins_new_booking();

-- =====================================================
-- 8. CREATE NOTIFICATION FUNCTION FOR BOOKING UPDATES
-- =====================================================

-- Function to notify students of booking status changes
CREATE OR REPLACE FUNCTION notify_student_booking_update()
RETURNS TRIGGER AS $$
DECLARE
  listing_title TEXT;
  status_message TEXT;
BEGIN
  -- Only notify on status changes
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    -- Get listing title
    SELECT title INTO listing_title 
    FROM public.listings 
    WHERE id = NEW.listing_id;

    -- Set message based on status
    CASE NEW.status
      WHEN 'confirmed' THEN
        status_message := 'Your booking for ' || listing_title || ' has been confirmed!';
      WHEN 'cancelled' THEN
        status_message := 'Your booking for ' || listing_title || ' has been cancelled.';
      WHEN 'completed' THEN
        status_message := 'Your booking for ' || listing_title || ' has been completed.';
      ELSE
        status_message := 'Your booking status has been updated.';
    END CASE;

    -- Create notification for student
    INSERT INTO public.notifications (
      user_id,
      type,
      title,
      message,
      data,
      read
    ) VALUES (
      NEW.student_id,
      'booking',
      'Booking Status Update',
      status_message,
      jsonb_build_object(
        'booking_id', NEW.id,
        'listing_id', NEW.listing_id,
        'status', NEW.status
      ),
      false
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for booking updates
DROP TRIGGER IF EXISTS trigger_notify_student_booking_update ON public.bookings;
CREATE TRIGGER trigger_notify_student_booking_update
  AFTER UPDATE ON public.bookings
  FOR EACH ROW
  EXECUTE FUNCTION notify_student_booking_update();

-- =====================================================
-- 9. CREATE FUNCTION FOR MARKETPLACE APPROVAL NOTIFICATION
-- =====================================================

-- Function to notify seller when item is approved
CREATE OR REPLACE FUNCTION notify_seller_item_approved()
RETURNS TRIGGER AS $$
BEGIN
  -- Only notify when item is approved (pending changes from true to false)
  IF OLD.pending_approval = true AND NEW.pending_approval = false THEN
    INSERT INTO public.notifications (
      user_id,
      type,
      title,
      message,
      data,
      read
    ) VALUES (
      NEW.seller_id,
      'marketplace',
      'Item Approved',
      'Your marketplace item "' || NEW.title || '" has been approved and is now visible to all students!',
      jsonb_build_object(
        'item_id', NEW.id,
        'approved_by', NEW.approved_by
      ),
      false
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for marketplace approval
DROP TRIGGER IF EXISTS trigger_notify_seller_item_approved ON public.marketplace_items;
CREATE TRIGGER trigger_notify_seller_item_approved
  AFTER UPDATE ON public.marketplace_items
  FOR EACH ROW
  EXECUTE FUNCTION notify_seller_item_approved();

-- =====================================================
-- 10. ENABLE REALTIME FOR BOOKINGS
-- =====================================================

-- Enable realtime for bookings table (only if not already added)
DO $$
BEGIN
  -- Check if bookings table is already in the publication
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' 
    AND tablename = 'bookings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
    RAISE NOTICE 'Added bookings table to realtime publication';
  ELSE
    RAISE NOTICE 'Bookings table already in realtime publication - skipping';
  END IF;
END $$;

-- =====================================================
-- VERIFICATION QUERIES
-- =====================================================

-- Verify phone_numbers column exists
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'listings' AND column_name = 'phone_numbers';

-- Verify marketplace approval columns exist
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'marketplace_items' 
AND column_name IN ('pending_approval', 'approved_by', 'approved_at');

-- Verify booking enhancement columns exist
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'bookings' 
AND column_name IN ('notes', 'updated_at', 'confirmed_at', 'cancelled_at');

-- Check listing type constraint
SELECT constraint_name, check_clause
FROM information_schema.check_constraints
WHERE constraint_name = 'listings_type_check';

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================

-- Log migration completion
DO $$
BEGIN
  RAISE NOTICE 'Migration completed successfully!';
  RAISE NOTICE '- Phone numbers added to listings';
  RAISE NOTICE '- Studio type removed from listings';
  RAISE NOTICE '- Marketplace approval system implemented';
  RAISE NOTICE '- Booking enhancements added';
  RAISE NOTICE '- Real-time notifications configured';
END $$;
