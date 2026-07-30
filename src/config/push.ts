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
 * CURRENTLY true — the database is expected to deliver these.
 *
 * THAT MAKES THREE THINGS LOAD-BEARING. If any is missing, the app has
 * stopped sending and the database never starts, so the notifications
 * vanish silently with no error anywhere:
 *
 *   1. The send-push-notification edge function is deployed.
 *   2. SETUP_SERVER_SIDE_PUSH.sql has been run, with real values filled in
 *      at STEP 2 (edge function URL + service role key).
 *   3. Its STEP 5 live test shows push_notification_logs status 'sent' —
 *      not 'pending' (config missing) and not 'failed'.
 *
 * If notifications stop arriving for payments, approvals, support messages
 * or admin notices, set this back to false and rebuild. That restores
 * client-side sending immediately while the server path is diagnosed.
 *
 * Chat messages and calls are unaffected either way: they never create a
 * `notifications` row, so no trigger can fire for them and they are always
 * sent by the app.
 */
export const SERVER_SIDE_NOTIFICATION_PUSH = true;
