-- ============================================
-- SEND OTA UPDATE NOTIFICATION TO ALL USERS
-- Run this in Supabase SQL Editor after publishing an OTA update
-- ============================================

-- Function to send update notification to all users
CREATE OR REPLACE FUNCTION public.notify_all_users_of_update(
  p_version TEXT DEFAULT 'latest',
  p_message TEXT DEFAULT 'A new update is available! Open the app to get the latest features and improvements.'
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user RECORD;
  v_count INTEGER := 0;
  v_title TEXT := '🚀 App Update Available';
BEGIN
  -- Loop through all users with active push tokens
  FOR v_user IN 
    SELECT DISTINCT u.id, u.full_name, upt.push_token, upt.device_info
    FROM users u
    INNER JOIN user_push_tokens upt ON u.id = upt.user_id
    WHERE upt.active = true
      AND upt.push_token IS NOT NULL
  LOOP
    -- Create in-app notification
    INSERT INTO notifications (user_id, type, title, message, data, read, created_at)
    VALUES (
      v_user.id,
      'app_update',
      v_title,
      p_message,
      jsonb_build_object('version', p_version, 'type', 'ota_update'),
      false,
      NOW()
    );
    
    v_count := v_count + 1;
  END LOOP;
  
  RETURN v_count;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.notify_all_users_of_update(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.notify_all_users_of_update(TEXT, TEXT) TO service_role;

-- ============================================
-- TO SEND UPDATE NOTIFICATION, RUN:
-- ============================================
-- SELECT notify_all_users_of_update('1.0.1', 'New features: Firebase push notifications and in-app calling!');

-- Or with default message:
-- SELECT notify_all_users_of_update();

SELECT '✅ Update notification function created!' as result;
