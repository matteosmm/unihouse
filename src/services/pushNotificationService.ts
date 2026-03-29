import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform, Alert } from 'react-native';
import { supabase } from '../config/supabase';
import { 
  registerForPushNotificationsFirebase, 
  setupFirebaseMessageHandlers,
  getFCMToken 
} from './firebaseNotificationService';

// Configure notification handler
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const isExpoGo = () => {
  try {
    // `appOwnership === 'expo'` indicates the Expo Go app.
    // In SDK 53, remote push (device) notifications are not supported in Expo Go on Android.
    return Constants.appOwnership === 'expo';
  } catch {
    return false;
  }
};

const maybeSetAndroidNotificationChannel = async () => {
  if (Platform.OS !== 'android') return;

  try {
    // Create high-priority channel for important notifications
    await Notifications.setNotificationChannelAsync('default', {
      name: 'UniHouse Notifications',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#42A5F5',
      sound: 'default',
      enableVibrate: true,
      enableLights: true,
      showBadge: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      bypassDnd: false,
    });

    // Create urgent channel for messages and calls
    await Notifications.setNotificationChannelAsync('urgent', {
      name: 'Messages & Calls',
      description: 'Urgent notifications for messages and calls',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 500, 200, 500],
      lightColor: '#FF0000',
      sound: 'default',
      enableVibrate: true,
      enableLights: true,
      showBadge: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      bypassDnd: true, // Can bypass Do Not Disturb
    });

    console.log('[PUSH] Android notification channels created');
  } catch (error) {
    console.warn('Failed to set Android notification channel', error);
  }
};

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
 * Register for push notifications and get Expo push token
 * Now also tries Firebase for better reliability
 */
export const registerForPushNotifications = async (
  userId: string,
  existingToken?: string | null
): Promise<string | null> => {
  try {
    // Check if device is physical (push notifications don't work on simulator)
    if (!Device.isDevice) {
      console.log('Push notifications only work on physical devices');
      return null;
    }

    // Always set Android channel so local notifications work reliably.
    await maybeSetAndroidNotificationChannel();

    // Try Firebase first for better reliability (works when app is closed)
    try {
      const fcmToken = await registerForPushNotificationsFirebase(userId);
      if (fcmToken) {
        console.log('[PUSH] Registered with Firebase FCM');
        return fcmToken;
      }
    } catch (fcmError) {
      console.log('[PUSH] Firebase not available, falling back to Expo:', fcmError);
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

    let token = existingToken ?? null;

    if (token) {
      console.log('Using existing push token');
    } else {
      // Get Expo push token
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
 * Send push notification to a user with retry logic
 * Uses multiple approaches for maximum reliability
 * Supports both Expo and FCM tokens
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
    
    // Method 1: Try server-side via Supabase Edge Function (handles both FCM and Expo)
    try {
      const response = await supabase.functions.invoke('send-push-notification', {
        body: {
          userId,
          title,
          body,
          data: data || {},
        },
      });
      
      if (!response.error && response.data?.success) {
        console.log(`[PUSH] ✅ Sent via Edge Function (${response.data.tokenType})`);
        return true;
      }
      console.log('[PUSH] Edge Function response:', response.data);
    } catch (edgeFnErr) {
      console.log('[PUSH] Edge Function not available, trying direct methods');
    }

    // Method 2: Try server-side via Supabase RPC
    try {
      const { data: rpcResult, error: rpcError } = await supabase.rpc('send_push_notification_direct', {
        p_user_id: userId,
        p_title: title,
        p_body: body,
        p_data: data || {},
      });
      
      if (!rpcError && rpcResult === true) {
        console.log(`[PUSH] ✅ Sent via server-side RPC`);
        return true;
      }
    } catch (rpcErr) {
      console.log('[PUSH] Server-side RPC not available, falling back to client-side');
    }

    // Method 3: Client-side - get token and determine type
    const pushToken = await getUserPushTokenBestEffort(userId);

    if (!pushToken) {
      console.warn(`[PUSH] No push token found for user: ${userId}`);
      return false;
    }

    console.log(`[PUSH] Token found: ${pushToken.substring(0, 40)}...`);

    // Determine token type and send accordingly
    if (looksLikeExpoPushToken(pushToken)) {
      // Send via Expo Push API
      return await sendViaExpoPushAPI(pushToken, title, body, data, userId, retryCount);
    } else if (looksLikeFCMToken(pushToken)) {
      // Send via Edge Function for FCM tokens
      console.log('[PUSH] FCM token detected, sending via Edge Function...');
      try {
        const response = await supabase.functions.invoke('send-push-notification', {
          body: {
            token: pushToken,
            title,
            body,
            data: data || {},
            tokenType: 'fcm',
          },
        });
        
        if (!response.error && response.data?.success) {
          console.log(`[PUSH] ✅ Sent FCM notification via Edge Function`);
          return true;
        }
        console.warn('[PUSH] FCM via Edge Function failed:', response.data?.error);
      } catch (fcmErr) {
        console.warn('[PUSH] FCM Edge Function error:', fcmErr);
      }
      return false;
    } else {
      console.warn('[PUSH] Unknown token format, skipping');
      return false;
    }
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
  
  // Build message with enhanced settings for reliability
  const message = {
    to: pushToken,
    sound: 'default',
    title: title,
    body: body,
    data: data || {},
    priority: 'high',
    channelId: 'default',
    android: {
      channelId: 'default',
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

  if (isSuccess) {
    console.log(`[PUSH] ✅ Notification sent successfully!`);
  } else {
    console.warn('[PUSH] ❌ Failed:', errorMessage || 'Unknown error');
    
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
 * Send push notification to multiple users
 */
export const sendBulkPushNotifications = async (
  userIds: string[],
  title: string,
  body: string,
  data?: any
): Promise<number> => {
  let successCount = 0;

  for (const userId of userIds) {
    const success = await sendPushNotification(userId, title, body, data);
    if (success) successCount++;
  }

  return successCount;
};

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
  response: Notifications.NotificationResponse,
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

    let role: 'student' | 'admin' | 'agent' | undefined;
    try {
      const rootState = navigation?.getRootState?.();
      const topRoute = rootState?.routes?.[rootState.index ?? 0];
      const topName = (topRoute?.name ?? undefined) as string | undefined;

      if (topName === 'AdminMain') {
        role = 'admin';
      } else if (topName === 'AgentMain') {
        role = 'agent';
      } else if (topName === 'StudentMain') {
        role = 'student';
      }
    } catch (stateError) {
      console.error('Error resolving role from navigation state:', stateError);
    }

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
            safeNavigate('Payment', { bookingId });
          } else {
            safeNavigate('MyBookings');
          }
        } else if (role === 'admin') {
          safeNavigate('ManageBookings');
        } else if (role === 'agent') {
          safeNavigate('AgentBilling');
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
          safeNavigate('AgentBilling');
        } else {
          safeNavigate('Notifications');
        }
        break;
      }
      case 'listing': {
        if (role === 'student') {
          safeNavigate('Listings');
        } else if (role === 'admin') {
          safeNavigate('ManageListings');
        } else if (role === 'agent') {
          safeNavigate('AgentManageListings');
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
