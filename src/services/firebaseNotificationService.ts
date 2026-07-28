/**
 * Firebase Cloud Messaging (FCM) Notification Service
 * 
 * This service handles push notifications using Firebase for reliable
 * delivery even when the app is closed or in background.
 */

import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from '../config/supabase';
import { handleIncomingCallNotification } from './incomingCallService';

const resolveExpoProjectId = () => {
  return (
    Constants.expoConfig?.extra?.eas?.projectId ||
    Constants.expoConfig?.extra?.expoProjectId ||
    Constants.expoConfig?.extra?.projectId ||
    Constants.easConfig?.projectId ||
    Constants.expoConfig?.extra?.EXPO_PROJECT_ID ||
    (typeof process !== 'undefined'
      ? process?.env?.EXPO_PROJECT_ID ?? process?.env?.EAS_PROJECT_ID
      : null) ||
    null
  );
};

// In Expo Go (SDK 53+), any remote-push API — getDevicePushTokenAsync,
// getExpoPushTokenAsync, addPushTokenListener — THROWS a fatal error, crashing
// the app to a red screen. Remote push requires a development build. We detect
// Expo Go and skip those calls so the app still loads there for UI testing.
const isExpoGo = () => {
  try {
    return Constants.appOwnership === 'expo';
  } catch {
    return false;
  }
};

// Configure notification handler for foreground notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

// Firebase messaging instance (will be initialized when package is installed)
let messaging: any = null;

/**
 * Initialize Firebase Messaging
 */
const initializeFirebase = async () => {
  try {
    // Dynamic import to handle cases where Firebase isn't installed yet
    const firebaseMessaging = await import('@react-native-firebase/messaging');
    messaging = firebaseMessaging.default;
    console.log('[FCM] Firebase Messaging initialized');
    return true;
  } catch (error) {
    console.log('[FCM] Firebase not available, using Expo notifications');
    return false;
  }
};

/**
 * Set up Android notification channel for high priority notifications
 */
const setupAndroidChannel = async () => {
  if (Platform.OS !== 'android') return;

  try {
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

    await Notifications.setNotificationChannelAsync('messages', {
      name: 'Messages',
      description: 'Chat messages and calls',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 500, 200, 500],
      lightColor: '#FF0000',
      sound: 'default',
      enableVibrate: true,
      enableLights: true,
      showBadge: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      bypassDnd: true,
    });

    console.log('[FCM] Android notification channels created');
  } catch (error) {
    console.warn('[FCM] Failed to create notification channels:', error);
  }
};

/**
 * Request notification permissions
 */
export const requestNotificationPermissions = async (): Promise<boolean> => {
  try {
    if (!Device.isDevice) {
      console.log('[FCM] Push notifications only work on physical devices');
      return false;
    }

    // Initialize Firebase
    const firebaseAvailable = await initializeFirebase();

    if (firebaseAvailable && messaging) {
      // Request Firebase permissions
      const authStatus = await messaging().requestPermission();
      const enabled =
        authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
        authStatus === messaging.AuthorizationStatus.PROVISIONAL;

      if (enabled) {
        console.log('[FCM] Firebase notification permissions granted');
      }
      return enabled;
    } else {
      // Fallback to Expo notifications
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      return finalStatus === 'granted';
    }
  } catch (error) {
    console.error('[FCM] Error requesting permissions:', error);
    return false;
  }
};

/**
 * Get an Expo push token for the device.
 *
 * We standardise on Expo push tokens even though Firebase is the underlying
 * Android transport. Raw FCM tokens are intentionally NOT used, because
 * delivering to them needs server-side FCM credentials; Expo tokens are sent
 * client-side via the Expo Push API and still arrive when the app is closed.
 * (Name kept as getFCMToken for backwards compatibility with existing callers.)
 */
export const getFCMToken = async (): Promise<string | null> => {
  try {
    // Never touch remote-push APIs in Expo Go — they throw fatally there.
    if (Platform.OS === 'android' && isExpoGo()) {
      console.warn(
        '[FCM] Skipping push token in Expo Go (SDK 53+). Use a development build for push.'
      );
      return null;
    }

    const projectId = resolveExpoProjectId();
    if (!projectId) {
      console.warn('[FCM] Expo project ID not found; token registration may fail.');
    }

    const tokenData = await Notifications.getExpoPushTokenAsync(
      projectId
        ? {
            projectId,
          }
        : undefined
    );
    console.log('[FCM] Expo token obtained:', tokenData.data?.substring(0, 30) + '...');
    return tokenData.data;
  } catch (error) {
    console.error('[FCM] Error getting token:', error);
    return null;
  }
};

/**
 * Register device for push notifications
 */
export const registerForPushNotificationsFirebase = async (
  userId: string
): Promise<string | null> => {
  try {
    // Set up Android channels
    await setupAndroidChannel();

    // Request permissions
    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) {
      console.log('[FCM] Notification permissions not granted');
      return null;
    }

    // Get token
    const token = await getFCMToken();
    if (!token) {
      console.log('[FCM] Failed to get push token');
      return null;
    }

    // Determine token type
    const tokenType = token.startsWith('ExponentPushToken') || token.startsWith('ExpoPushToken')
      ? 'expo'
      : 'fcm';

    // Save token to database
    const deviceInfo = {
      platform: Platform.OS,
      brand: Device.brand,
      model: Device.modelName,
      osVersion: Device.osVersion,
      tokenType,
    };

    // Try RPC first
    try {
      const { error: rpcError } = await supabase.rpc('update_user_push_token', {
        user_uuid: userId,
        token,
        device_data: deviceInfo,
      });

      if (!rpcError) {
        console.log('[FCM] Token saved via RPC');
      }
    } catch {
      // Fallback to direct insert
      await supabase
        .from('user_push_tokens')
        .upsert({
          user_id: userId,
          push_token: token,
          device_info: deviceInfo,
          active: true,
          last_used_at: new Date().toISOString(),
        }, { onConflict: 'push_token' });
    }

    // Also update users table
    await supabase
      .from('users')
      .update({ push_token: token })
      .eq('id', userId);

    console.log('[FCM] Push notification registration complete');
    return token;
  } catch (error) {
    console.error('[FCM] Registration error:', error);
    return null;
  }
};

/**
 * Set up Firebase message handlers
 */
export const setupFirebaseMessageHandlers = (navigation: any) => {
  const setupHandlers = async () => {
    const firebaseAvailable = await initializeFirebase();

    if (firebaseAvailable && messaging) {
      // Handle background messages
      messaging().setBackgroundMessageHandler(async (remoteMessage: any) => {
        console.log('[FCM] Background message:', remoteMessage);
        // The notification will be displayed automatically by Firebase
      });

      // Handle foreground messages
      const unsubscribeForeground = messaging().onMessage(async (remoteMessage: any) => {
        console.log('[FCM] Foreground message:', remoteMessage);
        
        // Show local notification for foreground messages
        await Notifications.scheduleNotificationAsync({
          content: {
            title: remoteMessage.notification?.title || 'UniHouse',
            body: remoteMessage.notification?.body || '',
            data: remoteMessage.data || {},
            sound: 'default',
          },
          trigger: null, // Show immediately
        });
      });

      // Handle notification opened app
      const unsubscribeOpened = messaging().onNotificationOpenedApp((remoteMessage: any) => {
        console.log('[FCM] Notification opened app:', remoteMessage);
        handleNotificationNavigation(remoteMessage.data, navigation);
      });

      // Check if app was opened from notification
      messaging()
        .getInitialNotification()
        .then((remoteMessage: any) => {
          if (remoteMessage) {
            console.log('[FCM] App opened from notification:', remoteMessage);
            handleNotificationNavigation(remoteMessage.data, navigation);
          }
        });

      // Handle token refresh
      const unsubscribeTokenRefresh = messaging().onTokenRefresh(async (token: string) => {
        console.log('[FCM] Token refreshed');
        // Re-register with new token
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          await registerForPushNotificationsFirebase(user.id);
        }
      });

      return () => {
        unsubscribeForeground();
        unsubscribeOpened();
        unsubscribeTokenRefresh();
      };
    }

    return () => {};
  };

  setupHandlers();
};

/**
 * Handle notification navigation
 */
const handleNotificationNavigation = (data: any, navigation: any) => {
  if (!data || !navigation) return;

  console.log('[FCM] Handling notification navigation, data:', JSON.stringify(data));
  
  const type = data.type;

  switch (type) {
    case 'incoming_call':
    case 'call':
      // Use the centralized incoming call handler
      console.log('[FCM] Routing to incoming call handler');
      handleIncomingCallNotification(data);
      break;
    case 'message':
    case 'chat':
      if (data.chat_id) {
        navigation.navigate('Chat', { chatId: data.chat_id });
      }
      break;
    case 'booking':
      if (data.booking_id) {
        navigation.navigate('Payment', { bookingId: data.booking_id });
      } else {
        navigation.navigate('MyBookings');
      }
      break;
    case 'listing':
      navigation.navigate('Listings');
      break;
    case 'marketplace':
      if (data.item_id) {
        navigation.navigate('MarketplaceDetail', { itemId: data.item_id });
      } else {
        navigation.navigate('Marketplace');
      }
      break;
    default:
      navigation.navigate('Notifications');
  }
};

/**
 * Send push notification via Firebase Cloud Functions or Supabase Edge Function
 */
export const sendPushNotificationFirebase = async (
  userId: string,
  title: string,
  body: string,
  data?: any
): Promise<boolean> => {
  try {
    console.log('[FCM] Sending notification to user:', userId);

    // Get user's push token
    const { data: tokenData } = await supabase
      .from('user_push_tokens')
      .select('push_token, device_info')
      .eq('user_id', userId)
      .eq('active', true)
      .order('last_used_at', { ascending: false })
      .limit(1)
      .single();

    if (!tokenData?.push_token) {
      console.log('[FCM] No push token found for user');
      return false;
    }

    const token = tokenData.push_token;
    const tokenType = tokenData.device_info?.tokenType || 
      (token.startsWith('ExponentPushToken') || token.startsWith('ExpoPushToken') ? 'expo' : 'fcm');

    if (tokenType === 'fcm') {
      // Send via Firebase (requires server-side function)
      const { error } = await supabase.rpc('send_fcm_notification', {
        p_token: token,
        p_title: title,
        p_body: body,
        p_data: data || {},
      });

      if (error) {
        console.warn('[FCM] RPC failed, trying Edge Function');
        // Fallback to Edge Function
        return await sendViaEdgeFunction(token, title, body, data, 'fcm');
      }
      return true;
    } else {
      // Send via Expo
      return await sendViaExpo(token, title, body, data);
    }
  } catch (error) {
    console.error('[FCM] Error sending notification:', error);
    return false;
  }
};

/**
 * Send notification via Supabase Edge Function
 */
const sendViaEdgeFunction = async (
  token: string,
  title: string,
  body: string,
  data: any,
  tokenType: 'fcm' | 'expo'
): Promise<boolean> => {
  try {
    const response = await supabase.functions.invoke('send-push-notification', {
      body: {
        token,
        title,
        body,
        data,
        tokenType,
      },
    });

    return !response.error;
  } catch (error) {
    console.error('[FCM] Edge function error:', error);
    return false;
  }
};

/**
 * Send notification via Expo Push API
 */
const sendViaExpo = async (
  token: string,
  title: string,
  body: string,
  data: any
): Promise<boolean> => {
  try {
    const message = {
      to: token,
      sound: 'default',
      title,
      body,
      data: data || {},
      priority: 'high',
      channelId: 'default',
    };

    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(message),
    });

    const result = await response.json();
    return result?.data?.status === 'ok';
  } catch (error) {
    console.error('[FCM] Expo push error:', error);
    return false;
  }
};

/**
 * Unregister push notifications (on logout)
 */
export const unregisterPushNotificationsFirebase = async (userId: string): Promise<void> => {
  try {
    // Deactivate tokens
    await supabase
      .from('user_push_tokens')
      .update({ active: false })
      .eq('user_id', userId);

    // Clear from users table
    await supabase
      .from('users')
      .update({ push_token: null })
      .eq('id', userId);

    // Delete Firebase token
    const firebaseAvailable = await initializeFirebase();
    if (firebaseAvailable && messaging) {
      await messaging().deleteToken();
    }

    console.log('[FCM] Push notifications unregistered');
  } catch (error) {
    console.error('[FCM] Error unregistering:', error);
  }
};

/**
 * Show local notification (for testing or immediate display)
 */
export const showLocalNotification = async (
  title: string,
  body: string,
  data?: any
): Promise<void> => {
  await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      data: data || {},
      sound: 'default',
    },
    trigger: null,
  });
};

export default {
  registerForPushNotificationsFirebase,
  sendPushNotificationFirebase,
  unregisterPushNotificationsFirebase,
  setupFirebaseMessageHandlers,
  showLocalNotification,
  requestNotificationPermissions,
  getFCMToken,
};
