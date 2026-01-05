-- =====================================================
-- UniHouse Database Migration - Marketplace Permissions
-- =====================================================
-- This script adds marketplace upload permission system
-- for students to request and admins to approve

-- =====================================================
-- 1. ADD MARKETPLACE PERMISSION FIELDS TO USERS
-- =====================================================

-- Add can_upload_marketplace column
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS can_upload_marketplace BOOLEAN DEFAULT false;

-- Add marketplace_permission_requested column
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS marketplace_permission_requested BOOLEAN DEFAULT false;

-- Add marketplace_approved_by column (references admin user)
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS marketplace_approved_by UUID REFERENCES public.users(id) ON DELETE SET NULL;

-- Add marketplace_approved_at timestamp
ALTER TABLE public.users 
ADD COLUMN IF NOT EXISTS marketplace_approved_at TIMESTAMP WITH TIME ZONE;

-- Add index for pending permission requests
CREATE INDEX IF NOT EXISTS idx_users_marketplace_pending 
ON public.users(marketplace_permission_requested, can_upload_marketplace) 
WHERE marketplace_permission_requested = true AND can_upload_marketplace = false;

-- Add comments for documentation
COMMENT ON COLUMN public.users.can_upload_marketplace IS 'Whether the student can upload items to marketplace';
COMMENT ON COLUMN public.users.marketplace_permission_requested IS 'Whether the student has requested marketplace upload permission';
COMMENT ON COLUMN public.users.marketplace_approved_by IS 'Admin user who approved marketplace access';
COMMENT ON COLUMN public.users.marketplace_approved_at IS 'Timestamp when marketplace access was approved';

-- =====================================================
-- 2. UPDATE RLS POLICIES FOR MARKETPLACE ITEMS
-- =====================================================

-- Students can only insert if they have permission
DROP POLICY IF EXISTS "Students can create marketplace items" ON public.marketplace_items;
CREATE POLICY "Students can create marketplace items"
ON public.marketplace_items FOR INSERT
TO authenticated
WITH CHECK (
  seller_id = auth.uid() 
  AND EXISTS (
    SELECT 1 FROM public.users 
    WHERE id = auth.uid() 
    AND (role = 'admin' OR can_upload_marketplace = true)
  )
);

-- Students can view approved items or their own pending items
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

-- =====================================================
-- 3. CREATE NOTIFICATION FUNCTION FOR PERMISSION REQUESTS
-- =====================================================

-- Function to notify admins when student requests marketplace access
CREATE OR REPLACE FUNCTION notify_admins_marketplace_request()
RETURNS TRIGGER AS $$
DECLARE
  admin_record RECORD;
  student_name TEXT;
BEGIN
  -- Only notify when permission is requested (changes from false to true)
  IF OLD.marketplace_permission_requested = false AND NEW.marketplace_permission_requested = true THEN
    -- Get student name
    SELECT full_name INTO student_name 
    FROM public.users 
    WHERE id = NEW.id;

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
        'marketplace',
        'Marketplace Access Request',
        student_name || ' has requested permission to upload items to the marketplace.',
        jsonb_build_object(
          'student_id', NEW.id,
          'student_name', student_name
        ),
        false
      );
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for marketplace permission requests
DROP TRIGGER IF EXISTS trigger_notify_admins_marketplace_request ON public.users;
CREATE TRIGGER trigger_notify_admins_marketplace_request
  AFTER UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION notify_admins_marketplace_request();

-- =====================================================
-- 4. CREATE NOTIFICATION FUNCTION FOR PERMISSION APPROVAL
-- =====================================================

-- Function to notify student when marketplace access is approved
CREATE OR REPLACE FUNCTION notify_student_marketplace_approved()
RETURNS TRIGGER AS $$
BEGIN
  -- Only notify when permission is granted (can_upload changes from false to true)
  IF OLD.can_upload_marketplace = false AND NEW.can_upload_marketplace = true THEN
    INSERT INTO public.notifications (
      user_id,
      type,
      title,
      message,
      data,
      read
    ) VALUES (
      NEW.id,
      'marketplace',
      'Marketplace Access Approved!',
      'You can now upload items to the marketplace.',
      jsonb_build_object(
        'approved_by', NEW.marketplace_approved_by,
        'approved_at', NEW.marketplace_approved_at
      ),
      false
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger for marketplace approval
DROP TRIGGER IF EXISTS trigger_notify_student_marketplace_approved ON public.users;
CREATE TRIGGER trigger_notify_student_marketplace_approved
  AFTER UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION notify_student_marketplace_approved();

-- =====================================================
-- 5. GRANT MARKETPLACE ACCESS TO ALL EXISTING ADMINS
-- =====================================================

-- Automatically grant marketplace upload permission to all admins
UPDATE public.users 
SET can_upload_marketplace = true 
WHERE role = 'admin' AND can_upload_marketplace = false;

-- =====================================================
-- VERIFICATION QUERIES
-- =====================================================

-- Verify marketplace permission columns exist
SELECT column_name, data_type, column_default
FROM information_schema.columns 
WHERE table_name = 'users' 
AND column_name IN ('can_upload_marketplace', 'marketplace_permission_requested', 'marketplace_approved_by', 'marketplace_approved_at');

-- Check how many students have marketplace access
SELECT 
  COUNT(*) FILTER (WHERE can_upload_marketplace = true) as approved_students,
  COUNT(*) FILTER (WHERE marketplace_permission_requested = true AND can_upload_marketplace = false) as pending_requests,
  COUNT(*) FILTER (WHERE can_upload_marketplace = false AND marketplace_permission_requested = false) as no_access
FROM public.users 
WHERE role = 'student';

-- =====================================================
-- MIGRATION COMPLETE
-- =====================================================

-- Log migration completion
DO $$
BEGIN
  RAISE NOTICE 'Marketplace permissions migration completed successfully!';
  RAISE NOTICE '- Marketplace permission fields added to users table';
  RAISE NOTICE '- RLS policies updated for permission-based access';
  RAISE NOTICE '- Notification triggers created';
  RAISE NOTICE '- All admins granted marketplace upload access';
END $$;
