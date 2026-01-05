-- Update the approve_payment_with_notification function to send specific notifications for advertising
CREATE OR REPLACE FUNCTION approve_payment_with_notification(
  payment_id UUID,
  admin_id UUID
)
RETURNS void AS 
DECLARE
  payment_record RECORD;
  user_push_token TEXT;
  notification_title TEXT;
  notification_message TEXT;
BEGIN
  -- Get payment record
  SELECT * INTO payment_record
  FROM payment_records
  WHERE id = payment_id;
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment record not found';
  END IF;
  
  -- Update payment status
  UPDATE payment_records
  SET status = 'approved',
      approved_by = admin_id,
      approved_at = NOW()
  WHERE id = payment_id;
  
  -- Update related records and set notification messages
  IF payment_record.booking_id IS NOT NULL THEN
    UPDATE bookings
    SET payment_status = 'paid'
    WHERE id = payment_record.booking_id;
    
    notification_title := 'Booking Payment Approved';
    notification_message := 'Your booking payment of K' || payment_record.amount || ' has been approved!';
    
  ELSIF payment_record.advertising_application_id IS NOT NULL THEN
    UPDATE advertising_applications
    SET status = 'approved',
        approved_by = admin_id,
        approved_at = NOW(),
        start_date = CURRENT_DATE,
        end_date = CURRENT_DATE + (duration_weeks || ' weeks')::INTERVAL
    WHERE id = payment_record.advertising_application_id;
    
    notification_title := 'Advertising Application Approved';
    notification_message := 'Your advertising application has been approved! You can now create your advertisements.';
    
  ELSE
    notification_title := 'Payment Approved';
    notification_message := 'Your payment of K' || payment_record.amount || ' has been approved!';
  END IF;
  
  -- Create in-app notification
  INSERT INTO notifications (user_id, type, title, message, data)
  VALUES (
    payment_record.user_id,
    'approval',
    notification_title,
    notification_message,
    jsonb_build_object('payment_id', payment_id)
  );
  
  -- Get user's push token and send push notification
  SELECT push_token INTO user_push_token
  FROM user_push_tokens
  WHERE user_id = payment_record.user_id
  AND active = TRUE
  ORDER BY last_used_at DESC
  LIMIT 1;
  
  -- Log push notification attempt
  IF user_push_token IS NOT NULL THEN
    INSERT INTO push_notification_logs (user_id, push_token, title, body, data, status)
    VALUES (
      payment_record.user_id,
      user_push_token,
      notification_title,
      notification_message,
      jsonb_build_object('payment_id', payment_id, 'type', 'approval'),
      'pending'
    );
  END IF;
END;
 LANGUAGE plpgsql;
