-- ============================================================================
-- FIX NOTIFICATIONS TYPE CONSTRAINT
-- ============================================================================
-- This migration adds 'approval' and 'advertising' to the allowed notification types

-- Drop the existing constraint
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;

-- Add the new constraint with additional types
ALTER TABLE public.notifications 
ADD CONSTRAINT notifications_type_check 
CHECK (type IN (
  'booking',
  'message',
  'review',
  'listing',
  'marketplace',
  'system',
  'approval',
  'advertising',
  'payment',
  'payment_approval'
));

-- Update the comment
COMMENT ON COLUMN public.notifications.type IS 'Type of notification: booking, message, review, listing, marketplace, system, approval, advertising, payment';
