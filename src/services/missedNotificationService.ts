import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { supabase } from '../config/supabase';
import {
  hasPresentedKey,
  markPresentedKeys,
  presentLocalNotification,
  primePresentedKeys,
} from './notificationPresenter';
import { updateBadgeCount } from './pushNotificationService';

/**
 * Catch-up for everything that happened while this device was signed out.
 *
 * Signing out deactivates the device's push token (see
 * `unregisterPushNotifications`) and tears down the realtime channels, so
 * anything created afterwards reaches the database but never reaches the
 * phone. Signing back in used to only refresh the in-app list and the badge:
 * the user had to go looking for what they had missed.
 *
 * This module replays those rows as real OS notifications on the next sign-in
 * (and on auto-login, which also covers "the app was killed and the push never
 * arrived"). `notificationPresenter`'s registry guarantees each one pops at
 * most once, ever.
 *
 * Two sources are replayed, because the app writes missed events to two places:
 *   - `notifications`  - bookings, approvals, listings, marketplace, support,
 *                        adverts, reviews, admin notices, verifications ...
 *   - `chat_messages`  - marketplace/listing chats, which push directly from
 *                        the sender's device and never create a notification row.
 */

const CHECKPOINT_KEY_PREFIX = 'notif_replay_checkpoint:';

/**
 * How many popups a single catch-up may raise before the rest are collapsed
 * into one summary. Five is enough to be useful without burying the launcher.
 */
const MAX_POPUPS = 5;

/**
 * How far back a device with no checkpoint looks - a fresh install, or one
 * whose storage was cleared. Without this, a first sign-in would replay months
 * of history that was never "missed while logged out" at all.
 */
const FIRST_RUN_LOOKBACK_MS = 24 * 60 * 60 * 1000;

/** Ceiling on the window, however stale the checkpoint is. */
const MAX_LOOKBACK_MS = 30 * 24 * 60 * 60 * 1000;

/** Rows to pull per source. The cap above governs how many actually pop. */
const FETCH_LIMIT = 100;

interface MissedItem {
  dedupeKey: string;
  /** Keys retired alongside this item even if it is only summarised. */
  coveredKeys: string[];
  createdAt: string;
  title: string;
  body: string;
  type: string | null;
  data: Record<string, any>;
}

const readCheckpoint = async (userId: string): Promise<number> => {
  const now = Date.now();
  const floor = now - MAX_LOOKBACK_MS;

  try {
    const raw = await AsyncStorage.getItem(CHECKPOINT_KEY_PREFIX + userId);
    const parsed = raw ? Date.parse(raw) : NaN;

    if (!Number.isNaN(parsed)) {
      return Math.max(parsed, floor);
    }
  } catch (error) {
    console.warn('[CATCHUP] Could not read replay checkpoint', error);
  }

  return now - FIRST_RUN_LOOKBACK_MS;
};

const writeCheckpoint = async (userId: string, at: Date): Promise<void> => {
  try {
    await AsyncStorage.setItem(CHECKPOINT_KEY_PREFIX + userId, at.toISOString());
  } catch (error) {
    console.warn('[CATCHUP] Could not store replay checkpoint', error);
  }
};

/**
 * Unread rows from the `notifications` table.
 *
 * Call notifications are rewritten to `missed_call`: replaying a live call
 * would open the incoming-call screen for a call that ended hours ago, so they
 * become a plain entry that opens the notification list instead.
 */
const collectMissedNotifications = async (
  userId: string,
  sinceIso: string
): Promise<MissedItem[]> => {
  try {
    const { data, error } = await supabase
      .from('notifications')
      .select('id, type, title, message, data, created_at')
      .eq('user_id', userId)
      .eq('read', false)
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: false })
      .limit(FETCH_LIMIT);

    if (error) throw error;

    return (data || []).map((row: any) => {
      const isCall = row.type === 'incoming_call' || row.type === 'call';
      const type = isCall ? 'missed_call' : (row.type ?? null);
      const payload = row.data && typeof row.data === 'object' ? row.data : {};

      return {
        dedupeKey: `notif:${row.id}`,
        coveredKeys: [`notif:${row.id}`],
        createdAt: row.created_at,
        title: isCall ? `Missed call${row.title ? ` - ${row.title}` : ''}` : (row.title || 'UniHouse'),
        body: row.message || '',
        type,
        data: { ...payload, type, notification_id: row.id },
      };
    });
  } catch (error) {
    console.warn('[CATCHUP] Could not load missed notifications', error);
    return [];
  }
};

/**
 * Unread chat messages, collapsed to one entry per conversation.
 *
 * Chat pushes are sent straight from the sender's device to the recipient's
 * push token, so a recipient who was signed out has no notification row and no
 * push - only the message itself. Every message in a conversation is retired
 * from the registry, but only the newest one pops.
 */
const collectMissedChatMessages = async (
  userId: string,
  sinceIso: string
): Promise<MissedItem[]> => {
  try {
    const { data: chats, error: chatsError } = await supabase
      .from('chats')
      .select('id')
      .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`);

    if (chatsError) throw chatsError;

    const chatIds = (chats || []).map((chat: any) => chat.id).filter(Boolean);
    if (chatIds.length === 0) return [];

    const { data: messages, error: messagesError } = await supabase
      .from('chat_messages')
      .select('id, chat_id, sender_id, message, created_at')
      .in('chat_id', chatIds)
      .neq('sender_id', userId)
      .eq('read', false)
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: false })
      .limit(FETCH_LIMIT);

    if (messagesError) throw messagesError;
    if (!messages || messages.length === 0) return [];

    const senderIds = Array.from(new Set(messages.map((message: any) => message.sender_id)));
    const senderNames = new Map<string, string>();

    try {
      const { data: senders } = await supabase
        .from('users')
        .select('id, full_name')
        .in('id', senderIds);

      (senders || []).forEach((sender: any) => {
        senderNames.set(sender.id, sender.full_name);
      });
    } catch {
      // Names are cosmetic; fall back to a generic title.
    }

    // Messages arrive newest-first, so the first one seen per chat is the newest.
    const byChat = new Map<string, { newest: any; keys: string[]; count: number }>();

    messages.forEach((message: any) => {
      const existing = byChat.get(message.chat_id);
      if (existing) {
        existing.keys.push(`msg:${message.id}`);
        existing.count += 1;
        return;
      }

      byChat.set(message.chat_id, {
        newest: message,
        keys: [`msg:${message.id}`],
        count: 1,
      });
    });

    return Array.from(byChat.values()).map(({ newest, keys, count }) => {
      const senderName = senderNames.get(newest.sender_id) || 'Someone';
      const preview =
        typeof newest.message === 'string' && newest.message.length > 80
          ? `${newest.message.substring(0, 80)}...`
          : newest.message || 'Sent you a message';

      return {
        dedupeKey: `msg:${newest.id}`,
        coveredKeys: keys,
        createdAt: newest.created_at,
        title: `\u{1F4AC} ${senderName}`,
        body: count > 1 ? `${count} new messages` : preview,
        type: 'message',
        data: { type: 'message', chat_id: newest.chat_id },
      };
    });
  } catch (error) {
    console.warn('[CATCHUP] Could not load missed chat messages', error);
    return [];
  }
};

/**
 * Retire whatever is already sitting in the notification shade.
 *
 * A push that arrives while the app is killed is displayed by the OS with no
 * JS running, so nothing recorded it. Without this, the catch-up would pop a
 * second copy of a notification the user can already see.
 */
const retireAlreadyVisible = async (userId: string): Promise<void> => {
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    const keys: string[] = [];

    presented.forEach((notification) => {
      const data = notification?.request?.content?.data as any;
      if (!data) return;

      if (data.notification_id) keys.push(`notif:${data.notification_id}`);
      if (data.message_id) {
        keys.push(data.chat_id ? `msg:${data.message_id}` : `support:${data.message_id}`);
      }
    });

    if (keys.length > 0) {
      await markPresentedKeys(keys, userId);
    }
  } catch (error) {
    console.warn('[CATCHUP] Could not read already-visible notifications', error);
  }
};

/**
 * The catch-up currently running, if any.
 *
 * AuthContext calls this from a code path that can fire several times in quick
 * succession (initial session, sign-in and token refresh all reach it). The
 * presenter's registry stops duplicate POPUPS, but three overlapping runs still
 * cost three times the queries, so concurrent callers share one run.
 */
let inFlight: { userId: string; promise: Promise<number> } | null = null;

/**
 * Pop everything this device missed while signed out.
 *
 * Safe to call on every sign-in and every auto-login: items already popped are
 * filtered out by the presenter's registry, so a repeat call does nothing.
 */
export const replayMissedNotifications = (userId: string): Promise<number> => {
  if (!userId) return Promise.resolve(0);

  if (inFlight && inFlight.userId === userId) return inFlight.promise;

  const promise = runReplay(userId).finally(() => {
    if (inFlight?.promise === promise) inFlight = null;
  });

  inFlight = { userId, promise };
  return promise;
};

const runReplay = async (userId: string): Promise<number> => {
  try {
    await primePresentedKeys(userId);
    await retireAlreadyVisible(userId);

    const startedAt = new Date();
    const since = await readCheckpoint(userId);
    const sinceIso = new Date(since).toISOString();

    const [missedNotifications, missedMessages] = await Promise.all([
      collectMissedNotifications(userId, sinceIso),
      collectMissedChatMessages(userId, sinceIso),
    ]);

    // Oldest first, so the newest ends up on top of the notification shade.
    const fresh = [...missedNotifications, ...missedMessages]
      .filter((item) => !hasPresentedKey(item.dedupeKey))
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

    if (fresh.length === 0) {
      await writeCheckpoint(userId, startedAt);
      await updateBadgeCount(userId);
      return 0;
    }

    console.log(`[CATCHUP] Replaying ${fresh.length} missed notification(s) for ${userId}`);

    // Beyond the cap, keep the newest few and summarise the rest rather than
    // filling the shade with a launch-time avalanche.
    const summarised = fresh.length > MAX_POPUPS ? fresh.slice(0, fresh.length - MAX_POPUPS) : [];
    const toPop = fresh.length > MAX_POPUPS ? fresh.slice(fresh.length - MAX_POPUPS) : fresh;

    if (summarised.length > 0) {
      await markPresentedKeys(
        summarised.flatMap((item) => item.coveredKeys),
        userId
      );

      await presentLocalNotification({
        userId,
        title: 'While you were away',
        body: `You have ${summarised.length} more unread notification${
          summarised.length === 1 ? '' : 's'
        }`,
        type: 'summary',
        data: { type: 'summary' },
      });
    }

    for (const item of toPop) {
      await presentLocalNotification({
        userId,
        title: item.title,
        body: item.body,
        type: item.type,
        data: item.data,
        dedupeKey: item.dedupeKey,
      });

      // Retire the rest of a collapsed conversation alongside the one that popped.
      const extraKeys = item.coveredKeys.filter((key) => key !== item.dedupeKey);
      if (extraKeys.length > 0) {
        await markPresentedKeys(extraKeys, userId);
      }
    }

    await writeCheckpoint(userId, startedAt);
    await updateBadgeCount(userId);

    return fresh.length;
  } catch (error) {
    console.error('[CATCHUP] Failed to replay missed notifications', error);
    return 0;
  }
};
