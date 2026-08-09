/**
 * Push delivery configuration.
 *
 * Events that create a row in `notifications` (support messages, payments,
 * approvals, rejections, bookings, listings, marketplace, admin notices) can
 * be delivered two ways:
 *
 *   server — the database delivers it:
 *       INSERT INTO notifications
 *         -> trigger on_notification_created
 *         -> pg_net
 *         -> send-push-notification edge function
 *     Does not depend on the sending device staying alive.
 *
 *   client — the app sends the push itself, right after creating the row.
 *     Always works, but a sender whose app is killed mid-send delivers
 *     nothing.
 *
 * 'auto' (the default) asks the database at runtime whether the server path
 * is actually wired up, and sends from the app when it is not.
 *
 * WHY AUTO RATHER THAN A FIXED CHOICE
 *   A hard 'server' setting is only correct while the trigger really is
 *   installed and configured. The moment it is not, the app has stopped
 *   sending and the database has not started, so notifications vanish with
 *   no error anywhere. That is exactly how support-chat push broke before.
 *   'auto' cannot fail that way: an unreachable, missing or unconfigured
 *   server path simply falls back to the app sending.
 *
 * Force a mode only for testing, or if the detection itself misbehaves.
 */
export type PushDeliveryMode = 'auto' | 'server' | 'client';

export const PUSH_DELIVERY_MODE: PushDeliveryMode = 'auto';

/**
 * How long a health check is trusted before being re-checked, in ms.
 *
 * Short enough that installing the trigger starts taking effect within a few
 * minutes without an app restart; long enough that it is not one extra round
 * trip per notification.
 */
export const PUSH_HEALTH_TTL_MS = 5 * 60 * 1000;
