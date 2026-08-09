import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

/**
 * The single place where the app turns something into an OS popup.
 *
 * Two things were quietly stopping notifications from popping up:
 *
 *  1. ANDROID CHANNELS. `scheduleNotificationAsync({ trigger: null })` does NOT
 *     use the channels created below - it lands in the low-importance fallback
 *     channel expo-notifications creates for itself, which never produces a
 *     heads-up banner. Only a `{ channelId }` trigger targets a real channel.
 *     Every local notification must therefore go through
 *     `presentLocalNotification` rather than calling expo-notifications directly.
 *
 *  2. DUPLICATES / REPEATS. The same notification can reach the device twice
 *     (remote push AND the Supabase realtime INSERT), and the logged-out
 *     catch-up in `missedNotificationService` would otherwise re-pop the same
 *     rows on every launch. A small persisted registry of keys we have already
 *     popped makes both cases idempotent.
 */

export const CHANNEL_DEFAULT = 'default';
export const CHANNEL_URGENT = 'urgent';

/**
 * Types that ring like a phone call rather than arriving like mail. These go to
 * the `urgent` channel, which can bypass Do Not Disturb.
 */
const URGENT_TYPES = new Set([
  'call',
  'incoming_call',
  'message',
  'chat',
  'support_message',
]);

export const channelIdForType = (type?: string | null): string =>
  type && URGENT_TYPES.has(type) ? CHANNEL_URGENT : CHANNEL_DEFAULT;

// ---------------------------------------------------------------------------
// Android channels
// ---------------------------------------------------------------------------

let channelsPromise: Promise<void> | null = null;

/**
 * A channel's `sound` is the FILENAME of a custom sound bundled in res/raw,
 * not a mode. Passing 'default' made the native module log
 * "Custom sound 'default' not found in native app" and fall through. `null`
 * is how you ask for the system default.
 */
const CHANNEL_DEFAULT_SOUND = null;

const createChannels = async (): Promise<void> => {
  await Notifications.setNotificationChannelAsync(CHANNEL_DEFAULT, {
    name: 'UniHouse Notifications',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#42A5F5',
    sound: CHANNEL_DEFAULT_SOUND,
    enableVibrate: true,
    enableLights: true,
    showBadge: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: false,
  });

  await Notifications.setNotificationChannelAsync(CHANNEL_URGENT, {
    name: 'Messages & Calls',
    description: 'Urgent notifications for messages and calls',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 500, 200, 500],
    lightColor: '#FF0000',
    sound: CHANNEL_DEFAULT_SOUND,
    enableVibrate: true,
    enableLights: true,
    showBadge: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: true,
  });

  console.log('[NOTIFY] Android notification channels ready');
};

/**
 * Create the notification channels once per app run.
 *
 * Safe to call from anywhere and on any platform; it is a no-op off Android.
 * A failure clears the cached promise so the next notification retries rather
 * than being stuck without a channel for the rest of the session.
 */
export const ensureNotificationChannels = (): Promise<void> => {
  if (Platform.OS !== 'android') return Promise.resolve();

  if (!channelsPromise) {
    channelsPromise = createChannels().catch((error) => {
      console.warn('[NOTIFY] Failed to create Android notification channels', error);
      channelsPromise = null;
    });
  }

  return channelsPromise;
};

// ---------------------------------------------------------------------------
// "Already popped" registry
// ---------------------------------------------------------------------------

const PRESENTED_KEY_PREFIX = 'notif_presented_keys:';

/** Keep the registry bounded; anything this old has long since been read. */
const MAX_TRACKED_KEYS = 400;

let registryUserId: string | null = null;
let registryKeys = new Set<string>();
let registryLoad: Promise<void> | null = null;

/**
 * Load the registry for a user into memory. Callers must await this before
 * relying on `hasPresentedKey`, because the claim itself has to be synchronous
 * (see `claimKey`).
 */
export const primePresentedKeys = (userId: string): Promise<void> => {
  if (registryUserId === userId && registryLoad) return registryLoad;

  registryUserId = userId;
  registryKeys = new Set();
  registryLoad = (async () => {
    try {
      const raw = await AsyncStorage.getItem(PRESENTED_KEY_PREFIX + userId);
      if (!raw) return;

      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        registryKeys = new Set(parsed.filter((key): key is string => typeof key === 'string'));
      }
    } catch (error) {
      console.warn('[NOTIFY] Could not load presented-notification registry', error);
    }
  })();

  return registryLoad;
};

export const hasPresentedKey = (key: string): boolean => registryKeys.has(key);

/**
 * Claim a key for popping. Synchronous on purpose: a remote push and the
 * realtime INSERT for the same row can land in the same tick, and an `await`
 * between the check and the write would let both through.
 */
const claimKey = (key: string): boolean => {
  if (registryKeys.has(key)) return false;
  registryKeys.add(key);
  return true;
};

const persistRegistry = async (userId: string): Promise<void> => {
  try {
    // Sets preserve insertion order, so dropping from the front discards the
    // oldest keys.
    const keys = Array.from(registryKeys);
    const trimmed = keys.length > MAX_TRACKED_KEYS ? keys.slice(keys.length - MAX_TRACKED_KEYS) : keys;

    if (trimmed.length !== keys.length) {
      registryKeys = new Set(trimmed);
    }

    await AsyncStorage.setItem(PRESENTED_KEY_PREFIX + userId, JSON.stringify(trimmed));
  } catch (error) {
    console.warn('[NOTIFY] Could not persist presented-notification registry', error);
  }
};

/**
 * The signed-in user, for callers that do not have it to hand (App.tsx's
 * notification listeners run outside the auth context). AuthContext keeps this
 * key in sync on login, auto-login and logout.
 */
const resolveUserId = async (explicit?: string | null): Promise<string | null> => {
  if (explicit) return explicit;

  try {
    return await AsyncStorage.getItem('logged_in_user_id');
  } catch {
    return null;
  }
};

/**
 * Record keys as popped without popping them.
 *
 * Used when the OS has already shown a notification for us - an incoming remote
 * push - so neither the realtime listener nor the next logged-out catch-up
 * shows it a second time. Also used to retire the rows a catch-up summarised
 * instead of popping individually.
 */
export const markPresentedKeys = async (
  keys: string[],
  userId?: string | null
): Promise<void> => {
  const usable = keys.filter(Boolean);
  if (usable.length === 0) return;

  const owner = await resolveUserId(userId);
  if (!owner) return;

  await primePresentedKeys(owner);
  usable.forEach((key) => registryKeys.add(key));
  await persistRegistry(owner);
};

// ---------------------------------------------------------------------------
// Presenting
// ---------------------------------------------------------------------------

export interface LocalNotificationInput {
  title: string;
  body: string;
  data?: Record<string, any>;
  /** Falls back to `data.type`. Decides which Android channel is used. */
  type?: string | null;
  /**
   * Stable identity for this notification (`notif:<id>`, `msg:<id>`, ...).
   * Omit only for one-off notifications the app generates itself, which by
   * definition cannot arrive twice.
   */
  dedupeKey?: string | null;
  userId?: string | null;
}

/**
 * Pop a notification now, on the right channel, at most once.
 *
 * Returns false when it was suppressed as a duplicate or failed.
 */
export const presentLocalNotification = async ({
  title,
  body,
  data,
  type,
  dedupeKey,
  userId,
}: LocalNotificationInput): Promise<boolean> => {
  try {
    const resolvedType = type ?? (data?.type as string | undefined) ?? null;

    if (dedupeKey) {
      const owner = await resolveUserId(userId);
      if (owner) {
        await primePresentedKeys(owner);
        if (!claimKey(dedupeKey)) {
          console.log(`[NOTIFY] Skipping duplicate notification (${dedupeKey})`);
          return false;
        }
        void persistRegistry(owner);
      }
    }

    await ensureNotificationChannels();

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        data: data ?? {},
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.MAX,
        vibrate: [0, 250, 250, 250],
      },
      // Naming the channel is what makes this a heads-up banner on Android.
      // `null` would drop it into the low-importance fallback channel instead.
      trigger:
        Platform.OS === 'android' ? { channelId: channelIdForType(resolvedType) } : null,
    });

    return true;
  } catch (error) {
    console.error('[NOTIFY] Failed to present local notification', error);
    return false;
  }
};
