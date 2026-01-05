-- Admin Delete User Account Function
-- Run this in Supabase SQL Editor

-- Create function for admins to delete user accounts
CREATE OR REPLACE FUNCTION admin_delete_user_account(
  target_user_id UUID,
  admin_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  admin_role TEXT;
BEGIN
  -- Verify the caller is an admin
  SELECT role INTO admin_role FROM public.users WHERE id = admin_user_id;
  
  IF admin_role != 'admin' THEN
    RAISE EXCEPTION 'Only admins can delete user accounts';
  END IF;
  
  -- Delete in order to respect foreign key constraints
  
  -- 1. Delete notifications
  DELETE FROM public.notifications WHERE user_id = target_user_id;
  
  -- 2. Delete push tokens
  DELETE FROM public.user_push_tokens WHERE user_id = target_user_id;
  
  -- 3. Delete push notification logs
  DELETE FROM public.push_notification_logs WHERE user_id = target_user_id;
  
  -- 4. Delete marketplace item images first
  DELETE FROM public.marketplace_item_images 
  WHERE item_id IN (SELECT id FROM public.marketplace_items WHERE seller_id = target_user_id);
  
  -- 5. Delete marketplace items
  DELETE FROM public.marketplace_items WHERE seller_id = target_user_id;
  
  -- 6. Delete chat messages
  DELETE FROM public.messages WHERE sender_id = target_user_id;
  
  -- 7. Delete chats
  DELETE FROM public.chats WHERE student_id = target_user_id OR agent_id = target_user_id;
  
  -- 8. Delete bookings
  DELETE FROM public.bookings WHERE student_id = target_user_id;
  
  -- 9. Delete favorites
  DELETE FROM public.favorites WHERE user_id = target_user_id;
  
  -- 10. Delete call sessions
  DELETE FROM public.call_sessions WHERE caller_id = target_user_id OR receiver_id = target_user_id;
  
  -- 11. Delete call logs
  DELETE FROM public.call_logs WHERE caller_id = target_user_id OR receiver_id = target_user_id;
  
  -- 12. Delete reviews
  DELETE FROM public.reviews WHERE reviewer_id = target_user_id OR reviewee_id = target_user_id;
  
  -- 13. Delete support conversations
  DELETE FROM public.support_conversations WHERE user_id = target_user_id;
  
  -- 14. Delete home ads
  DELETE FROM public.home_ads WHERE user_id = target_user_id;
  
  -- 15. Finally delete the user record
  DELETE FROM public.users WHERE id = target_user_id;
  
  -- Note: The auth.users record should be deleted separately via Supabase Admin API
  -- or the user can be disabled in the Supabase dashboard
  
  RETURN TRUE;
EXCEPTION
  WHEN OTHERS THEN
    RAISE EXCEPTION 'Failed to delete user: %', SQLERRM;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION admin_delete_user_account(UUID, UUID) TO authenticated;

-- Also create a simpler version that just marks user as deleted (soft delete)
CREATE OR REPLACE FUNCTION admin_soft_delete_user(
  target_user_id UUID,
  admin_user_id UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  admin_role TEXT;
BEGIN
  -- Verify the caller is an admin
  SELECT role INTO admin_role FROM public.users WHERE id = admin_user_id;
  
  IF admin_role != 'admin' THEN
    RAISE EXCEPTION 'Only admins can delete user accounts';
  END IF;
  
  -- Soft delete - mark as deleted and anonymize
  UPDATE public.users
  SET 
    full_name = 'Deleted User',
    email = 'deleted_' || target_user_id || '@deleted.com',
    phone = NULL,
    avatar_url = NULL,
    push_token = NULL,
    deleted_at = NOW(),
    deleted_by = admin_user_id
  WHERE id = target_user_id;
  
  -- Deactivate push tokens
  UPDATE public.user_push_tokens
  SET active = false
  WHERE user_id = target_user_id;
  
  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION admin_soft_delete_user(UUID, UUID) TO authenticated;

-- Add deleted_at column if not exists
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS deleted_by UUID REFERENCES public.users(id);
