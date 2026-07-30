/**
 * Push delivery configuration.
 *
 * Events that create a row in `notifications` (payments, approvals,
 * rejections, bookings, listings, marketplace, advertising, support
 * messages, admin notices) are delivered by the database:
 *
 *   INSERT INTO notifications
 *     -> trigger on_notification_created
 *     -> pg_net
 *     -> send-push-notification edge function
 *     -> Expo Push / FCM
 *
 * That path does not depend on the sending device staying alive, so the
 * recipient still gets the notification if the sender's app is killed
 * mid-action. See SETUP_SERVER_SIDE_PUSH.sql.
 *
 * While this is true, the app deliberately does NOT also send its own push
 * for those events — doing both delivers every one twice.
 *
 * Set this to false if SETUP_SERVER_SIDE_PUSH.sql has not been applied, or
 * if you remove the trigger. The app then sends them client-side again.
 *
 * Chat messages and calls are unaffected either way: they never create a
 * `notifications` row, so no trigger can fire for them and they are always
 * sent client-side.
 */
export const SERVER_SIDE_NOTIFICATION_PUSH = true;
