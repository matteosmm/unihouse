import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform, Alert } from 'react-native';
import { supabase } from '../config/supabase';

// Configure notification handler
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

import { isExpoGo } from '../utils/expoEnv';
import { PUSH_DELIVERY_MODE, PUSH_HEALTH_TTL_MS } from '../config/push';
import { channelIdForType, ensureNotificationChannels } from './notificationPresenter';

/**
 * Check if token is an Expo push token
 */
const looksLikeExpoPushToken = (token: string) => {
  return token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken[');
};

/**
 * Check if token is an FCM token
 */
const looksLikeFCMToken = (token: string) => {
  // FCM tokens are typically long alphanumeric strings with colons
  return token.length > 100 && token.includes(':') && !looksLikeExpoPushToken(token);
};

const getUserPushTokenBestEffort = async (userId: string): Promise<string | null> => {
  // 1) Prefer RPC (works with either users.push_token or user_push_tokens depending on SQL installed)
  try {
    const { data: tokenData, error: tokenError } = await supabase.rpc('get_user_push_token', {
      user_uuid: userId,
    });

    if (!tokenError && typeof tokenData === 'string' && tokenData) {
      return tokenData;
    }
  } catch {
    // ignore
  }

  // 2) Fallback to user_push_tokens table (newer schema)
  try {
    const { data, error } = await supabase
      .from('user_push_tokens')
      .select('push_token')
      .eq('user_id', userId)
      .eq('active', true)
      .order('last_used_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!error && data?.push_token) {
      return data.push_token;
    }
  } catch {
    // ignore
  }

  // 3) Fallback to users.push_token (older schema)
  try {
    const { data, error } = await supabase
      .from('users')
      .select('push_token')
      .eq('id', userId)
      .maybeSingle();

    if (!error && data?.push_token) {
      return data.push_token;
    }
  } catch {
    // ignore
  }

  return null;
};

/**
 * Register for push notifications and get an Expo push token.
 *
 * We standardise on Expo push tokens (ExponentPushToken[...]). On Android, Expo
 * delivers these through Firebase Cloud Messaging using the bundled
 * google-services.json, so notifications pop up as heads-up banners even when
 * the app is fully closed â€” no Supabase edge function or FCM server key handling
 * required on the client.
 *
 * Requirements for closed-app delivery (all build-time, not code):
 *  - A development or production build (NOT Expo Go â€” remote push is disabled
 *    in Expo Go on Android since SDK 53).
 *  - FCM credentials uploaded to the Expo project (`eas credentials`), so Expo's
 *    push service can talk to your Firebase project.
 */
export const registerForPushNotifications = async (
  userId: string,
  existingToken?: string | null
): Promise<string | null> => {
  try {
    // Always set Android channels first, and before any early return: LOCAL
    // notifications (the logged-out catch-up, realtime, foreground pushes)
    // need them even where remote push is unavailable - simulators, Expo Go,
    // or a device that declines permission.
    await ensureNotificationChannels();

    // Check if device is physical (push notifications don't work on simulator)
    if (!Device.isDevice) {
      console.log('Push notifications only work on physical devices');
      return null;
    }

    // Expo Go limitation (SDK 53+): remote push is not supported on Android.
    // We still keep local notifications + realtime notifications.
    if (Platform.OS === 'android' && isExpoGo()) {
      console.warn(
        'Remote push notifications are not supported in Expo Go on Android (SDK 53+). Use a development build to test/enable remote push.'
      );
      return null;
    }

    // Request permissions
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('Failed to get push notification permissions');
      return null;
    }

    // Resolve project ID from Expo config / env fallbacks
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ||
      Constants.expoConfig?.extra?.expoProjectId ||
      Constants.expoConfig?.extra?.projectId ||
      Constants.easConfig?.projectId ||
      Constants.expoConfig?.extra?.EXPO_PROJECT_ID ||
      (typeof process !== 'undefined' ? process?.env?.EXPO_PROJECT_ID ?? process?.env?.EAS_PROJECT_ID : null) ||
      null;

    if (!projectId) {
      console.warn('Expo project ID not found. Push token registration may fail.');
    }

    // Reuse the existing token only if it is already an Expo push token.
    // Anything else (e.g. a legacy raw FCM token) is discarded so we re-fetch
    // a proper Expo token â€” this migrates old installs onto the new pipeline.
    let token: string | null =
      existingToken && looksLikeExpoPushToken(existingToken) ? existingToken : null;

    if (token) {
      console.log('Using existing Expo push token');
    } else {
      // Get a fresh Expo push token
      const tokenData = await Notifications.getExpoPushTokenAsync(
        projectId
          ? {
              projectId,
            }
          : undefined
      );
      token = tokenData.data;

      console.log('Push token:', token);
    }

    if (!token || typeof token !== 'string' || !looksLikeExpoPushToken(token)) {
      console.warn('Received an invalid Expo push token; skipping registration');
      return null;
    }

    // Prepare device metadata
    const deviceMetadata = {
      platform: Platform.OS,
      brand: Device.brand ?? null,
      model: Device.modelName ?? null,
      osVersion: Device.osVersion ?? null,
    };

    // Prefer SECURITY DEFINER RPC (works even when strict RLS blocks direct inserts).
    // Supports both variants present in this repo:
    // - update_user_push_token(user_uuid, token)
    // - update_user_push_token(user_uuid, token, device_data)
    let registeredViaRpc = false;
    try {
      const { error: rpcError } = await supabase.rpc('update_user_push_token', {
        user_uuid: userId,
        token,
        device_data: deviceMetadata,
      });
      if (!rpcError) {
        registeredViaRpc = true;
      }
    } catch {
      // ignore
    }

    if (!registeredViaRpc) {
      try {
        const { error: rpcError } = await supabase.rpc('update_user_push_token', {
          user_uuid: userId,
          token,
        });
        if (!rpcError) {
          registeredViaRpc = true;
        }
      } catch {
        // ignore
      }
    }

    // Fallback to direct table writes only when RPC is not available and RLS allows it (older deployments).
    if (!registeredViaRpc) {
      const { error: deactivateError } = await supabase
        .from('user_push_tokens')
        .update({ active: false })
        .eq('user_id', userId);

      if (deactivateError) {
        console.warn('Failed to deactivate previous push tokens', deactivateError);
      }

      const { error: upsertError } = await supabase
        .from('user_push_tokens')
        .upsert(
          {
            user_id: userId,
            push_token: token,
            device_info: deviceMetadata,
            active: true,
            last_used_at: new Date().toISOString(),
          },
          { onConflict: 'push_token' }
        );

      if (upsertError) {
        throw upsertError;
      }
    }

    // Keep users.push_token updated too (some installations/functions may still read it).
    try {
      await supabase
        .from('users')
        .update({ push_token: token })
        .eq('id', userId);
    } catch (userTokenError) {
      console.warn('Failed to sync push token to users table (non-fatal)', userTokenError);
    }

    return token;
  } catch (error) {
    console.error('Error registering for push notifications:', error);
    return null;
  }
};

/**
 * Should the APP send this push itself?
 *
 * Returns true unless the database is confirmed to be delivering these
 * notifications. Every uncertain case answers true, because the failure
 * modes are not equal: a duplicate notification is a nuisance, a missing one
 * is a broken feature. So a missing RPC, an error, a timeout or an
 * unconfigured trigger all fall back to the app sending.
 *
 * The result is cached for PUSH_HEALTH_TTL_MS so this costs one round trip
 * every few minutes rather than one per notification, and so installing the
 * trigger starts taking effect without an app restart.
 */
let serverPushHealthy: boolean | null = null;
let serverPushCheckedAt = 0;

export const shouldAppSendPush = async (): Promise<boolean> => {
  if (PUSH_DELIVERY_MODE === 'client') return true;
  if (PUSH_DELIVERY_MODE === 'server') return false;

  const fresh = Date.now() - serverPushCheckedAt < PUSH_HEALTH_TTL_MS;
  if (fresh && serverPushHealthy !== null) return !serverPushHealthy;

  try {
    const { data, error } = await supabase.rpc('server_push_ready');

    // A missing function (server path never installed) lands here.
    if (error) throw error;

    serverPushHealthy = data === true;
  } catch {
    serverPushHealthy = false;
  }

  serverPushCheckedAt = Date.now();

  if (!serverPushHealthy) {
    console.log('[PUSH] Server-side delivery unavailable — sending from the app.');
  }
  return !serverPushHealthy;
};

/** Force the next check to hit the database. Useful right after running the SQL. */
export const resetPushDeliveryCache = (): void => {
  serverPushHealthy = null;
  serverPushCheckedAt = 0;
};

/**
 * Watch for FCM/APNs rotating the device push token.
 *
 * A rotated token silently invalidates the one stored in Supabase, so the user
 * stops receiving notifications with no visible error. When rotation happens we
 * re-fetch a fresh Expo token and persist it. Passing `null` as the existing
 * token forces a new fetch rather than reusing the stale one.
 */
let tokenRotationSubscription: { remove: () => void } | null = null;

export const startPushTokenRotationWatch = (userId: string): void => {
  // Remote-push APIs throw fatally in Expo Go on Android (SDK 53+).
  if (Platform.OS === 'android' && isExpoGo()) return;

  stopPushTokenRotationWatch();

  try {
    tokenRotationSubscription = Notifications.addPushTokenListener(() => {
      console.log('[PUSH] Device push token rotated â€” re-registering');
      registerForPushNotifications(userId, null).catch((error) =>
        console.warn('[PUSH] Failed to re-register after token rotation', error)
      );
    });
  } catch (error) {
    console.warn('[PUSH] Could not subscribe to push token rotation', error);
  }
};

export const stopPushTokenRotationWatch = (): void => {
  try {
    tokenRotationSubscription?.remove();
  } catch {
    // ignore
  }
  tokenRotationSubscription = null;
};

/**
 * Remove push token from database (on logout)
 */
export const unregisterPushNotifications = async (userId: string): Promise<void> => {
  try {
    let unregisteredViaRpc = false;
    try {
      const { error: rpcError } = await supabase.rpc('remove_user_push_token', {
        user_uuid: userId,
      });
      if (!rpcError) {
        unregisteredViaRpc = true;
      }
    } catch {
      // ignore
    }

    if (!unregisteredViaRpc) {
      const { error } = await supabase
        .from('user_push_tokens')
        .update({ active: false })
        .eq('user_id', userId);

      if (error) throw error;
    }

    try {
      await supabase
        .from('users')
        .update({ push_token: null })
        .eq('id', userId);
    } catch (userTokenError) {
      console.warn('Failed to clear users.push_token (non-fatal)', userTokenError);
    }

    console.log('Push tokens marked inactive');
  } catch (error) {
    console.error('Error removing push token:', error);
  }
};

/**
 * Send a push notification to a user directly via the Expo Push API.
 *
 * This is intentionally client-side and Supabase-free: the sender's app posts
 * to https://exp.host/--/api/v2/push/send with the recipient's Expo push token.
 * Expo forwards to FCM (Android) / APNs (iOS), so the OS shows a heads-up popup
 * even when the recipient's app is closed â€” the WhatsApp-style behaviour.
 */
export const sendPushNotification = async (
  userId: string,
  title: string,
  body: string,
  data?: any,
  retryCount: number = 0
): Promise<boolean> => {
  const MAX_RETRIES = 2;

  try {
    console.log(`[PUSH] Sending notification to user: ${userId} (attempt ${retryCount + 1})`);

    const pushToken = await getUserPushTokenBestEffort(userId);

    if (!pushToken) {
      console.warn(`[PUSH] No push token found for user: ${userId}`);
      return false;
    }

    console.log(`[PUSH] Token found: ${pushToken.substring(0, 40)}...`);

    if (looksLikeExpoPushToken(pushToken)) {
      return await sendViaExpoPushAPI(pushToken, title, body, data, userId, retryCount);
    }

    // Legacy: a raw FCM token from an older install. We no longer register these,
    // and delivering them requires server-side FCM credentials we deliberately
    // avoid. The recipient gets a fresh Expo token the next time their app opens.
    console.warn(
      '[PUSH] Recipient still has a legacy FCM token; skipping. It will be replaced with an Expo token on their next app launch.'
    );
    return false;
  } catch (error) {
    console.error('[PUSH] Error:', error);

    // Retry on network errors
    if (retryCount < MAX_RETRIES) {
      console.log(`[PUSH] Network error, retrying in 2 seconds...`);
      await new Promise(resolve => setTimeout(resolve, 2000));
      return sendPushNotification(userId, title, body, data, retryCount + 1);
    }

    return false;
  }
};

/**
 * Send notification via Expo Push API
 */
const sendViaExpoPushAPI = async (
  pushToken: string,
  title: string,
  body: string,
  data: any,
  userId: string,
  retryCount: number
): Promise<boolean> => {
  const MAX_RETRIES = 2;

  // Route urgent types (messages/calls) to the high-priority 'urgent' channel so
  // they pop up as heads-up banners and can bypass Do Not Disturb. Everything
  // else goes to 'default', which is also MAX importance - so every type pops.
  const type = (data && (data.type as string)) || '';
  const channelId = channelIdForType(type);

  // Build message with enhanced settings for reliable closed-app delivery.
  const message = {
    to: pushToken,
    sound: 'default',
    title: title,
    body: body,
    data: data || {},
    priority: 'high',
    channelId,
    android: {
      channelId,
      priority: 'high',
      sound: 'default',
      vibrate: [0, 250, 250, 250],
    },
    ios: {
      sound: 'default',
      _displayInForeground: true,
    },
    ttl: 3600,
    expiration: Math.floor(Date.now() / 1000) + 3600,
  };

  console.log(`[PUSH] Calling Expo API...`);
  const response = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Accept-encoding': 'gzip, deflate',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(message),
  });

  const result = await response.json();
  console.log(`[PUSH] Expo response:`, JSON.stringify(result));

  const tickets = Array.isArray(result?.data) ? result.data : [];
  const ticket = tickets[0] ?? result?.data ?? null;
  const status = ticket?.status ?? null;
  const isSuccess = status === 'ok';
  const errorMessage =
    ticket?.message ||
    ticket?.details?.error ||
    (Array.isArray(result?.errors) ? result.errors[0]?.message : undefined) ||
    null;

  const errorCode = ticket?.details?.error ?? null;

  if (isSuccess) {
    console.log(`[PUSH] âœ… Notification sent successfully!`);
  } else {
    console.warn('[PUSH] âŒ Failed:', errorMessage || 'Unknown error');
    
    // DeviceNotRegistered means this token is dead - the app was uninstalled,
    // or the token rotated and we still hold the old one. Retrying cannot
    // help, and leaving it active silently blocks EVERY future notification
    // to this user. Retire it; the next app open issues a fresh one.
    if (errorCode === 'DeviceNotRegistered') {
      console.warn('[PUSH] Token no longer registered - deactivating it.');
      try {
        await supabase
          .from('user_push_tokens')
          .update({ active: false })
          .eq('push_token', pushToken);
        await supabase
          .from('users')
          .update({ push_token: null })
          .eq('id', userId)
          .eq('push_token', pushToken);
      } catch (cleanupError) {
        console.warn('[PUSH] Could not deactivate dead token', cleanupError);
      }
      return false;
    }

    // Retry on failure
    if (retryCount < MAX_RETRIES && !errorMessage?.includes('InvalidCredentials')) {
      console.log(`[PUSH] Retrying in 2 seconds...`);
      await new Promise(resolve => setTimeout(resolve, 2000));
      return sendViaExpoPushAPI(pushToken, title, body, data, userId, retryCount + 1);
    }
  }

  // Log push notification outcome
  try {
    await supabase.from('push_notification_logs').insert({
      user_id: userId,
      push_token: pushToken,
      title: title,
      body: body,
      data: data || {},
      status: isSuccess ? 'sent' : 'failed',
      error_message: errorMessage,
      receipt_id: ticket?.id || null,
    });
  } catch (logErr) {
    console.warn('[PUSH] Failed to log (non-fatal)');
  }

  return isSuccess;
};

/**
 * Expo accepts up to 100 messages per request, and they do not have to be
 * identical - each entry carries its own token and data payload.
 */
const EXPO_PUSH_BATCH_SIZE = 100;

/** Cap on the size of a single `.in(...)` filter, to keep the URL sane. */
const TOKEN_LOOKUP_CHUNK = 200;

const chunk = <T,>(items: T[], size: number): T[][] => {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
};

/**
 * Resolve push tokens for many users at once.
 *
 * The per-user path (`getUserPushTokenBestEffort`) costs up to three round
 * trips EACH, which is ruinous for a broadcast. This does the same job for the
 * whole audience in a couple of queries.
 */
const getPushTokensForUsers = async (userIds: string[]): Promise<Map<string, string>> => {
  const tokens = new Map<string, string>();

  for (const group of chunk(userIds, TOKEN_LOOKUP_CHUNK)) {
    try {
      const { data } = await supabase
        .from('user_push_tokens')
        .select('user_id, push_token, last_used_at')
        .in('user_id', group)
        .eq('active', true)
        .order('last_used_at', { ascending: false });

      // Ordered newest-first, so the first token seen per user is the freshest.
      (data || []).forEach((row: any) => {
        if (row.push_token && !tokens.has(row.user_id)) {
          tokens.set(row.user_id, row.push_token);
        }
      });
    } catch (error) {
      console.warn('[PUSH] Bulk token lookup failed for a chunk', error);
    }
  }

  // Older deployments only ever wrote users.push_token.
  const missing = userIds.filter((userId) => !tokens.has(userId));

  for (const group of chunk(missing, TOKEN_LOOKUP_CHUNK)) {
    try {
      const { data } = await supabase.from('users').select('id, push_token').in('id', group);

      (data || []).forEach((row: any) => {
        if (row.push_token) {
          tokens.set(row.id, row.push_token);
        }
      });
    } catch (error) {
      console.warn('[PUSH] Bulk fallback token lookup failed for a chunk', error);
    }
  }

  return tokens;
};

export interface BulkPushMessage {
  userId: string;
  title: string;
  body: string;
  data?: any;
}

/**
 * Deliver many push notifications in as few requests as possible.
 *
 * Sending a broadcast one recipient at a time meant roughly five sequential
 * round trips per person (three token lookups, the Expo call, a log insert),
 * with 2-second sleeps on any retry. For an audience of a few hundred that is
 * minutes of work - and it ran while the uploader sat on a spinner.
 *
 * Messages may differ per recipient, so callers can still give each person
 * their own `notification_id` for tap-routing and de-duplication.
 */
export const sendPushNotificationsBatch = async (
  messages: BulkPushMessage[]
): Promise<number> => {
  const userIds = Array.from(new Set(messages.map((message) => message.userId).filter(Boolean)));
  if (userIds.length === 0) return 0;

  const tokens = await getPushTokensForUsers(userIds);

  // Legacy raw FCM tokens cannot be delivered client-side; they are replaced
  // with an Expo token the next time that user opens the app.
  const deliverable = messages.filter((message) => {
    const token = tokens.get(message.userId);
    return Boolean(token && looksLikeExpoPushToken(token));
  });

  if (deliverable.length === 0) {
    console.log('[PUSH] Bulk send: no deliverable Expo tokens in this audience');
    return 0;
  }

  let successCount = 0;

  for (const batch of chunk(deliverable, EXPO_PUSH_BATCH_SIZE)) {
    const payloads = batch.map((message) => {
      const channelId = channelIdForType((message.data?.type as string) || '');

      return {
        to: tokens.get(message.userId) as string,
        sound: 'default',
        title: message.title,
        body: message.body,
        data: message.data || {},
        priority: 'high',
        channelId,
        android: {
          channelId,
          priority: 'high',
          sound: 'default',
          vibrate: [0, 250, 250, 250],
        },
        ios: {
          sound: 'default',
          _displayInForeground: true,
        },
        ttl: 3600,
      };
    });

    try {
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payloads),
      });

      const result = await response.json();
      const tickets = Array.isArray(result?.data) ? result.data : [];

      const logs: any[] = [];
      const deadTokens: string[] = [];

      batch.forEach((message, index) => {
        const token = tokens.get(message.userId) as string;
        const ticket = tickets[index];
        const isSuccess = ticket?.status === 'ok';
        const errorMessage = ticket?.message || ticket?.details?.error || null;

        if (isSuccess) successCount += 1;
        if (ticket?.details?.error === 'DeviceNotRegistered') deadTokens.push(token);

        logs.push({
          user_id: message.userId,
          push_token: token,
          title: message.title,
          body: message.body,
          data: message.data || {},
          status: isSuccess ? 'sent' : 'failed',
          error_message: errorMessage,
          receipt_id: ticket?.id || null,
        });
      });

      // A dead token silently blocks EVERY future notification to that user,
      // so retire it here exactly as the single-send path does.
      if (deadTokens.length > 0) {
        try {
          await supabase
            .from('user_push_tokens')
            .update({ active: false })
            .in('push_token', deadTokens);
        } catch (cleanupError) {
          console.warn('[PUSH] Could not deactivate dead tokens', cleanupError);
        }
      }

      try {
        await supabase.from('push_notification_logs').insert(logs);
      } catch {
        console.warn('[PUSH] Failed to log batch (non-fatal)');
      }
    } catch (error) {
      console.error('[PUSH] Bulk send failed for a batch', error);
    }
  }

  console.log(`[PUSH] Bulk send: ${successCount}/${deliverable.length} delivered`);
  return successCount;
};

/**
 * Send the same push notification to multiple users.
 */
export const sendBulkPushNotifications = async (
  userIds: string[],
  title: string,
  body: string,
  data?: any
): Promise<number> =>
  sendPushNotificationsBatch(userIds.map((userId) => ({ userId, title, body, data })));

/**
 * Create notification and send push
 */
export const createNotificationWithPush = async (
  userId: string,
  type: string,
  title: string,
  message: string,
  data?: any
): Promise<void> => {
  try {
    // Create in-app notification using secure RPC
    const { data: notificationId, error } = await supabase.rpc('create_notification', {
      p_user_id: userId,
      p_type: type,
      p_title: title,
      p_message: message,
      p_data: data || {},
    });

    if (error) throw error;

    // Send push notification
    await sendPushNotification(userId, title, message, {
      ...data,
      notification_id: notificationId,
    });
  } catch (error) {
    console.error('Error creating notification with push:', error);
  }
};

/**
 * Handle notification tap (when user taps notification)
 */
export const handleNotificationResponse = async (
  response: any,
  navigation: any
) => {
  try {
    const rawData = response?.notification?.request?.content?.data;
    const data: any = rawData && typeof rawData === 'object' ? rawData : {};

    const notificationId =
      typeof data.notification_id === 'string' ? data.notification_id : undefined;

    if (notificationId) {
      try {
        await supabase
          .from('notifications')
          .update({ read: true, read_at: new Date().toISOString() })
          .eq('id', notificationId);
      } catch (markError) {
        console.error('Error auto-marking notification as read from push:', markError);
      }
    }

    let notificationType: string | undefined;
    let payload: any = data || {};

    if (notificationId) {
      try {
        const { data: notificationRow, error } = await supabase
          .from('notifications')
          .select('id, type, data')
          .eq('id', notificationId)
          .single();

        if (!error && notificationRow) {
          notificationType = notificationRow.type as string;
          payload = notificationRow.data || {};
        }
      } catch (fetchError) {
        console.error('Error fetching notification details from push:', fetchError);
      }
    }

    if (!notificationType && typeof data.type === 'string') {
      notificationType = data.type;
    }

    const type = notificationType;

    // Which stack is mounted IS the role: RootNavigator picks it from
    // users.role. MinisterMain was missing here, so a union leader tapping
    // any notification fell through to the generic list instead of the
    // screen it was about.
    let role: 'student' | 'admin' | 'agent' | 'minister' | undefined;
    try {
      const rootState = navigation?.getRootState?.();
      const topRoute = rootState?.routes?.[rootState.index ?? 0];
      const topName = (topRoute?.name ?? undefined) as string | undefined;

      if (topName === 'AdminMain') {
        role = 'admin';
      } else if (topName === 'MinisterMain') {
        role = 'minister';
      } else if (topName === 'AgentMain') {
        role = 'agent';
      } else if (topName === 'StudentMain') {
        role = 'student';
      }
    } catch (stateError) {
      console.error('Error resolving role from navigation state:', stateError);
    }

    // Ministers do staff work but their stack registers only some of the
    // admin screens. Route them where a screen exists and let everything
    // else fall back to the notification list rather than a dead route.
    const isStaff = role === 'admin' || role === 'minister';

    const safeNavigate = (routeName: string, params?: any) => {
      try {
        if (!navigation || typeof navigation.navigate !== 'function') {
          Alert.alert(
            'Notification',
            'Unable to open the linked screen. Please open the app to view it.'
          );
          return;
        }

        if (params !== undefined) {
          navigation.navigate(routeName, params);
        } else {
          navigation.navigate(routeName);
        }
      } catch (navError) {
        console.error('Error navigating from push notification:', navError);
        Alert.alert(
          'Notification',
          'Unable to open the linked screen. Please navigate to it manually from the app.'
        );
      }
    };

    if (!type) {
      safeNavigate('Notifications');
      return;
    }

    // A payment reference means there is a receipt behind this notification,
    // and that is what all three roles want when they tap it - proof for the
    // student, what sold for the assistance, the split for an admin. Handled
    // before the switch so one branch covers every role. The Receipt screen is
    // registered on all four stacks.
    const receiptRef = (payload.reference || data.reference) as string | undefined;
    if (receiptRef && (type === 'payment' || type === 'booking')) {
      safeNavigate('Receipt', { reference: receiptRef });
      return;
    }

    // A paid student who has heard nothing from their assistance.
    // A prompt to correct the spaces count.
    if ((payload.type || data.type) === 'availability') {
      if (isStaff) {
        safeNavigate('ManageListings');
      } else if (role === 'agent') {
        safeNavigate('AgentManageListings');
      }
      return;
    }

    if ((payload.type || data.type) === 'agent_unresponsive') {
      if (isStaff) {
        safeNavigate('AdminUnanswered');
      } else if (role === 'agent') {
        safeNavigate('AgentChats');
      }
      return;
    }

    switch (type) {
      case 'incoming_call':
      case 'call': {
        // Navigate to incoming call screen
        const callId = payload.call_id || data.call_id;
        const channelId = payload.channel_id || data.channel_id || callId;
        const callerId = payload.caller_id || data.caller_id;
        const callerName = payload.caller_name || data.caller_name || 'Unknown';
        const callType = payload.call_type || data.call_type || 'voice';
        const callChatId = payload.chat_id || data.chat_id;

        if (callId) {
          safeNavigate('IncomingCall', {
            callId,
            channelId,
            callerId,
            callerName,
            callType,
            chatId: callChatId,
          });
        } else {
          // Fallback to active call if no call ID
          safeNavigate('ActiveCall', {
            callId: `call_${Date.now()}`,
            channelId: `call_${Date.now()}`,
            callerId,
            callerName,
            isVideoCall: callType === 'video',
            isCaller: false,
            isAnswering: true,
          });
        }
        break;
      }
      case 'message': {
        const chatId = (payload.chat_id || payload.chatId) as string | undefined;
        const conversationId = payload.conversation_id as string | undefined;

        if (role === 'student') {
          if (chatId) {
            safeNavigate('Chat', { chatId });
          } else {
            safeNavigate('StudentSupportChat');
          }
        } else if (role === 'agent') {
          if (chatId) {
            safeNavigate('Chat', { chatId });
          } else {
            safeNavigate('AgentSupportChat');
          }
        } else if (role === 'admin') {
          if (conversationId) {
            safeNavigate('AdminSupportChat', { conversationId });
          } else {
            safeNavigate('AdminSupportDashboard');
          }
        } else {
          safeNavigate('Notifications');
        }
        break;
      }
      case 'booking': {
        const bookingId = payload.booking_id as string | undefined;
        if (role === 'student') {
          if (bookingId) {
            safeNavigate('MyBookings');
          } else {
            safeNavigate('MyBookings');
          }
        } else if (role === 'admin') {
          safeNavigate('ManageBookings');
        } else if (role === 'agent') {
          safeNavigate('AgentEarnings');
        } else {
          safeNavigate('Notifications');
        }
        break;
      }
      case 'approval':
      case 'rejection': {
        const referenceType = payload.reference_type as string | undefined;
        if (role === 'student') {
          if (referenceType === 'home_ad') {
            safeNavigate('AdvertisingDashboard');
          } else {
            safeNavigate('MyBookings');
          }
        } else if (role === 'admin') {
          safeNavigate('ManagePayments');
        } else if (role === 'agent') {
          safeNavigate('AgentEarnings');
        } else {
          safeNavigate('Notifications');
        }
        break;
      }
      case 'listing': {
        if (role === 'student') {
          safeNavigate('Listings');
        } else if (isStaff) {
          // Both AdminStack and MinisterStack register ManageListings.
          safeNavigate('ManageListings');
        } else if (role === 'agent') {
          safeNavigate('AgentManageListings');
        } else {
          safeNavigate('Notifications');
        }
        break;
      }
      case 'complaint': {
        // Only MinisterStack and AdminStack have these.
        if (isStaff) {
          const complaintId = payload.complaint_id as string | undefined;
          if (complaintId) {
            safeNavigate('ComplaintDetail', { complaintId });
          } else {
            safeNavigate('ManageComplaints');
          }
        } else {
          safeNavigate('MyComplaints');
        }
        break;
      }
      case 'verification': {
        if (isStaff) {
          safeNavigate('ManageAgentVerifications');
        } else {
          safeNavigate('Notifications');
        }
        break;
      }
      case 'marketplace': {
        const itemId = (payload.item_id || payload.marketplace_item_id) as string | undefined;
        if (role === 'student') {
          if (itemId) {
            safeNavigate('MarketplaceDetail', { itemId });
          } else {
            safeNavigate('Marketplace');
          }
        } else if (role === 'agent') {
          if (itemId) {
            safeNavigate('AgentMarketplaceDetail', { itemId });
          } else {
            safeNavigate('AgentMarketplace');
          }
        } else if (role === 'admin') {
          safeNavigate('ManageMarketplace');
        } else {
          safeNavigate('Notifications');
        }
        break;
      }
      case 'advertising': {
        if (role === 'student') {
          safeNavigate('AdvertisingDashboard');
        } else if (role === 'agent') {
          safeNavigate('AgentAdvertisements');
        } else if (role === 'admin') {
          safeNavigate('ManagePayments');
        } else {
          safeNavigate('Notifications');
        }
        break;
      }
      case 'review': {
        if (role === 'agent' || role === 'student') {
          safeNavigate('UserReviews');
        } else {
          safeNavigate('Notifications');
        }
        break;
      }
      case 'payment_approval': {
        if (role === 'admin') {
          safeNavigate('ManagePayments');
        } else {
          safeNavigate('Notifications');
        }
        break;
      }
      default: {
        safeNavigate('Notifications');
      }
    }
  } catch (error) {
    console.error('Error handling notification response:', error);
  }
};

/**
 * Get notification badge count
 */
export const updateBadgeCount = async (userId: string): Promise<void> => {
  try {
    const { data, error } = await supabase.rpc('get_unread_notification_count', {
      user_uuid: userId,
    });

    if (!error && typeof data === 'number') {
      await Notifications.setBadgeCountAsync(data);
      return;
    }

    // Fallback when RPC is missing or returns invalid data.
    const { count, error: countError } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('read', false);

    if (!countError) {
      await Notifications.setBadgeCountAsync(count || 0);
    }
  } catch (error) {
    console.error('Error updating badge count:', error);
  }
};

/**
 * Clear badge count
 */
export const clearBadgeCount = async (): Promise<void> => {
  try {
    await Notifications.setBadgeCountAsync(0);
  } catch (error) {
    console.error('Error clearing badge count:', error);
  }
};
