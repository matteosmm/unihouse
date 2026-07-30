/**
 * Push delivery configuration.
 *
 * Events that create a row in `notifications` (support messages, payments,
 * approvals, rejections, bookings, listings, marketplace, advertising,
 * admin notices) can be delivered two ways:
 *
 *   false (default) — the app sends the push itself, right after creating
 *     the notification row. Always works, but depends on the SENDING
 *     device staying alive long enough to make the request.
 *
 *   true — the database delivers it:
 *       INSERT INTO notifications
 *         -> trigger on_notification_created
 *         -> pg_net
 *         -> send-push-notification edge function
 *     This does not depend on the sender's device, but it requires
 *     SETUP_SERVER_SIDE_PUSH.sql to have been applied AND verified.
 *
 * DEFAULT IS false ON PURPOSE. If this is true while the trigger is not
 * installed, the app stops sending these notifications and the database
 * never starts — they vanish silently, with no error anywhere. A duplicate
 * notification is a nuisance; a missing one is a broken feature, so the
 * safe default is the one that always delivers.
 *
 * TO ENABLE SERVER-SIDE DELIVERY:
 *   1. supabase functions deploy send-push-notification
 *   2. Run SETUP_SERVER_SIDE_PUSH.sql (fill in both STEP 2 placeholders).
 *   3. Run its STEP 5 live test and confirm push_notification_logs shows
 *      status 'sent' — not 'pending' or 'failed'.
 *   4. Only then set this to true, and rebuild.
 *
 * Chat messages and calls are unaffected either way: they never create a
 * `notifications` row, so no trigger can fire for them and they are always
 * sent by the app.
 */
export const SERVER_SIDE_NOTIFICATION_PUSH = false;
