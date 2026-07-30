import { supabase } from '../config/supabase';
import * as Notifications from 'expo-notifications';
import { RealtimeChannel } from '@supabase/supabase-js';
import { sendPushNotification, updateBadgeCount } from './pushNotificationService';
import { SERVER_SIDE_NOTIFICATION_PUSH } from '../config/push';

/**
 * Real-time Notification Service - Facebook Messenger-style notifications
 * Features:
 * - Instant delivery via Supabase Realtime
 * - Background sync
 * - Automatic retry
 * - Offline queue
 * - Read receipts
 * - Typing indicators
 */

let notificationChannel: RealtimeChannel | null = null;
let messageChannel: RealtimeChannel | null = null;
let typingChannel: RealtimeChannel | null = null;

// Notification queue for offline mode
const offlineQueue: Array<{
  userId: string;
  type: string;
  title: string;
  message: string;
  data?: any;
}> = [];

/**
 * Initialize real-time notification listeners
 */
export const initializeRealtimeNotifications = async (
  userId: string,
  onNotificationReceived?: (notification: any) => void
) => {
  try {
    // Unsubscribe from existing channels
    if (notificationChannel) {
      await supabase.removeChannel(notificationChannel);
    }

    // Subscribe to user's notification channel
    notificationChannel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        async (payload) => {
          console.log('New notification received:', payload.new);
          
          const notification = payload.new;
          
          // Show local notification immediately
          await showLocalNotification(
            notification.title,
            notification.message,
            notification.data
          );
          
          // Update badge count
          await updateBadgeCount(userId);
          
          // Callback for in-app handling
          if (onNotificationReceived) {
            onNotificationReceived(notification);
          }
        }
      )
      .subscribe((status) => {
        console.log('Notification channel status:', status);
      });

    console.log('Real-time notifications initialized for user:', userId);
  } catch (error) {
    console.error('Error initializing real-time notifications:', error);
  }
};

/**
 * Initialize real-time message listeners (for chat)
 */
export const initializeRealtimeMessages = async (
  userId: string,
  onMessageReceived?: (message: any) => void
) => {
  try {
    if (messageChannel) {
      await supabase.removeChannel(messageChannel);
    }

    // Subscribe to messages where user is recipient
    messageChannel = supabase
      .channel(`messages:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'support_messages',
          filter: `receiver_id=eq.${userId}`,
        },
        async (payload) => {
          console.log('New message received:', payload.new);
          
          const message = payload.new;
          
          // Show notification for new message
          await showLocalNotification(
            'New Message',
            message.message,
            {
              type: 'message',
              message_id: message.id,
              sender_id: message.sender_id,
            }
          );
          
          // Update badge count
          await updateBadgeCount(userId);
          
          // Callback for in-app handling
          if (onMessageReceived) {
            onMessageReceived(message);
          }
        }
      )
      .subscribe((status) => {
        console.log('Message channel status:', status);
      });

    console.log('Real-time messages initialized for user:', userId);
  } catch (error) {
    console.error('Error initializing real-time messages:', error);
  }
};

/**
 * Initialize typing indicators
 */
export const initializeTypingIndicators = async (
  chatId: string,
  onTypingStatusChanged?: (userId: string, isTyping: boolean) => void
) => {
  try {
    if (typingChannel) {
      await supabase.removeChannel(typingChannel);
    }

    typingChannel = supabase
      .channel(`typing:${chatId}`)
      .on('presence', { event: 'sync' }, () => {
        const state = typingChannel?.presenceState();
        if (state && onTypingStatusChanged) {
          Object.keys(state).forEach((userId) => {
            const presence = state[userId][0] as any;
            onTypingStatusChanged(userId, presence?.typing || false);
          });
        }
      })
      .subscribe();

    console.log('Typing indicators initialized for chat:', chatId);
  } catch (error) {
    console.error('Error initializing typing indicators:', error);
  }
};

/**
 * Send typing indicator
 */
export const sendTypingIndicator = async (
  chatId: string,
  userId: string,
  isTyping: boolean
) => {
  try {
    if (!typingChannel) {
      await initializeTypingIndicators(chatId);
    }

    await typingChannel?.track({
      user_id: userId,
      typing: isTyping,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error sending typing indicator:', error);
  }
};

/**
 * Show local notification (appears even when app is in foreground)
 */
export const showLocalNotification = async (
  title: string,
  body: string,
  data?: any
) => {
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: title,
        body: body,
        data: data || {},
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.HIGH,
        vibrate: [0, 250, 250, 250],
      },
      trigger: null, // Show immediately
    });
  } catch (error) {
    console.error('Error showing local notification:', error);
  }
};

/**
 * Send instant notification (real-time + push)
 */
export const sendInstantNotification = async (
  userId: string,
  type: string,
  title: string,
  message: string,
  data?: any
): Promise<boolean> => {
  try {
    // Create in-app notification using secure RPC (bypasses RLS safely)
    const { data: notificationId, error: rpcError } = await supabase.rpc('create_notification', {
      p_user_id: userId,
      p_type: type,
      p_title: title,
      p_message: message,
      p_data: (data || {}) as any,
      p_action_url: null,
    });

    if (rpcError) {
      throw rpcError;
    }

    // Delivered server-side by the notifications trigger; sending here too
    // would duplicate it. See src/config/push.ts.
    if (!SERVER_SIDE_NOTIFICATION_PUSH) {
      await sendPushNotification(userId, title, message, {
        ...data,
        notification_id: notificationId ?? undefined,
      });
    }

    return true;
  } catch (error) {
    console.error('Error sending instant notification:', error);
    
    // Add to offline queue
    offlineQueue.push({ userId, type, title, message, data });
    
    return false;
  }
};

/**
 * Process offline queue
 */
export const processOfflineQueue = async (): Promise<void> => {
  if (offlineQueue.length === 0) return;

  console.log(`Processing ${offlineQueue.length} queued notifications...`);

  const queue = [...offlineQueue];
  offlineQueue.length = 0; // Clear queue

  for (const item of queue) {
    const success = await sendInstantNotification(
      item.userId,
      item.type,
      item.title,
      item.message,
      item.data
    );

    if (!success) {
      // Re-add to queue if failed
      offlineQueue.push(item);
    }
  }
};

/**
 * Mark notification as read
 */
export const markNotificationAsRead = async (notificationId: string): Promise<void> => {
  try {
    await supabase
      .from('notifications')
      .update({ read: true, read_at: new Date().toISOString() })
      .eq('id', notificationId);
  } catch (error) {
    console.error('Error marking notification as read:', error);
  }
};

/**
 * Mark all notifications as read
 */
export const markAllNotificationsAsRead = async (userId: string): Promise<void> => {
  try {
    await supabase
      .from('notifications')
      .update({ read: true, read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('read', false);
    
    // Clear badge
    await Notifications.setBadgeCountAsync(0);
  } catch (error) {
    console.error('Error marking all notifications as read:', error);
  }
};

/**
 * Delete notification
 */
export const deleteNotification = async (notificationId: string): Promise<void> => {
  try {
    await supabase
      .from('notifications')
      .delete()
      .eq('id', notificationId);
  } catch (error) {
    console.error('Error deleting notification:', error);
  }
};

/**
 * Subscribe to online status changes
 */
export const subscribeToOnlineStatus = async (
  userId: string,
  onStatusChanged?: (isOnline: boolean) => void
) => {
  try {
    const channel = supabase.channel(`online:${userId}`);
    
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const isOnline = Object.keys(state).length > 0;
        if (onStatusChanged) {
          onStatusChanged(isOnline);
        }
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            user_id: userId,
            online_at: new Date().toISOString(),
          });
        }
      });

    return channel;
  } catch (error) {
    console.error('Error subscribing to online status:', error);
    return null;
  }
};

/**
 * Cleanup all real-time subscriptions
 */
export const cleanupRealtimeSubscriptions = async (): Promise<void> => {
  try {
    if (notificationChannel) {
      await supabase.removeChannel(notificationChannel);
      notificationChannel = null;
    }
    
    if (messageChannel) {
      await supabase.removeChannel(messageChannel);
      messageChannel = null;
    }
    
    if (typingChannel) {
      await supabase.removeChannel(typingChannel);
      typingChannel = null;
    }

    console.log('Real-time subscriptions cleaned up');
  } catch (error) {
    console.error('Error cleaning up subscriptions:', error);
  }
};

/**
 * Get unread notification count
 */
export const getUnreadNotificationCount = async (userId: string): Promise<number> => {
  try {
    const { count, error } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('read', false);

    if (error) throw error;
    return count || 0;
  } catch (error) {
    console.error('Error getting unread count:', error);
    return 0;
  }
};

/**
 * Initialize complete notification system
 */
export const initializeNotificationSystem = async (
  userId: string,
  callbacks?: {
    onNotificationReceived?: (notification: any) => void;
    onMessageReceived?: (message: any) => void;
  }
): Promise<void> => {
  try {
    // Initialize real-time listeners
    await initializeRealtimeNotifications(userId, callbacks?.onNotificationReceived);
    await initializeRealtimeMessages(userId, callbacks?.onMessageReceived);
    
    // Update badge count
    await updateBadgeCount(userId);
    
    // Process any queued notifications
    await processOfflineQueue();
    
    console.log('Complete notification system initialized');
  } catch (error) {
    console.error('Error initializing notification system:', error);
  }
};
