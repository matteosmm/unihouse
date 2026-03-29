/**
 * Incoming Call Service
 * 
 * Handles incoming call detection and auto-navigation to IncomingCallScreen
 * Works like WhatsApp/Phone - shows full-screen incoming call UI automatically
 * 
 * Features:
 * - Auto-popup when call comes in via Supabase realtime
 * - Auto-popup when push notification received in foreground
 * - Vibration and sound
 * - Works when app is in foreground or background
 */

import { AppState, AppStateStatus, Vibration, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Audio } from 'expo-av';
import { supabase } from '../config/supabase';
import { navigationRef, navigate } from '../navigation/navigationRef';

// Track active subscriptions
let callSubscription: any = null;
let currentUserId: string | null = null;
let appStateSubscription: any = null;
let notificationSubscription: any = null;

// Track if we're already showing an incoming call
let isShowingIncomingCall = false;

// Ringtone sound
let ringtoneSound: Audio.Sound | null = null;
const CALL_RING_TIMEOUT_MS = 45 * 1000;

/**
 * Initialize incoming call listener for a user
 */
export const initializeIncomingCallListener = async (userId: string) => {
  if (!userId) return;
  
  // Clean up existing subscription if user changed
  if (currentUserId && currentUserId !== userId) {
    await cleanupIncomingCallListener();
  }
  
  currentUserId = userId;
  
  console.log('[INCOMING_CALL] Initializing listener for user:', userId);
  
  // Subscribe to call_sessions table for incoming calls via Supabase Realtime
  try {
    const channel = supabase
      .channel(`incoming_calls:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'call_sessions',
          filter: `receiver_id=eq.${userId}`,
        },
        (payload) => {
          console.log('[INCOMING_CALL] 🔔 New call detected via realtime:', payload.new);
          handleIncomingCall(payload.new);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'call_sessions',
          filter: `receiver_id=eq.${userId}`,
        },
        (payload) => {
          console.log('[INCOMING_CALL] Call status updated:', payload.new?.status);
          if (
            payload.new?.status === 'ended' ||
            payload.new?.status === 'cancelled' ||
            payload.new?.status === 'missed' ||
            payload.new?.status === 'declined'
          ) {
            handleCallEnded(payload.new);
          }
        }
      )
      .subscribe((status) => {
        console.log('[INCOMING_CALL] Realtime subscription status:', status);
      });

    callSubscription = channel;
  } catch (error) {
    console.warn('[INCOMING_CALL] Failed to setup realtime subscription:', error);
  }

  // Listen for foreground push notifications
  notificationSubscription = Notifications.addNotificationReceivedListener((notification) => {
    const data = notification?.request?.content?.data as any;
    console.log('[INCOMING_CALL] Push notification received in foreground:', data?.type);
    
    if (data?.type === 'incoming_call' || data?.type === 'call') {
      console.log('[INCOMING_CALL] 🔔 Incoming call from push notification');
      handleIncomingCallFromPush(data);
    }
  });

  // Listen for app state changes
  appStateSubscription = AppState.addEventListener('change', handleAppStateChange);

  // Clean stale ringing calls before checking pending calls
  await cleanupStaleRingingCalls(userId);
  
  // Check for any pending incoming calls on init
  await checkPendingCalls(userId);
};

/**
 * Handle app state changes
 */
const handleAppStateChange = async (nextAppState: AppStateStatus) => {
  console.log('[INCOMING_CALL] App state changed to:', nextAppState);
  
  if (nextAppState === 'active' && currentUserId) {
    await cleanupStaleRingingCalls(currentUserId);
    // App came to foreground, check for pending calls
    await checkPendingCalls(currentUserId);
  }
};

const cleanupStaleRingingCalls = async (userId: string) => {
  try {
    const staleThreshold = new Date(Date.now() - CALL_RING_TIMEOUT_MS).toISOString();
    const endedAt = new Date().toISOString();

    // Incoming ringing calls that are too old
    await supabase
      .from('call_sessions')
      .update({ status: 'missed', ended_at: endedAt })
      .eq('receiver_id', userId)
      .eq('status', 'ringing')
      .lt('started_at', staleThreshold);

    // Outgoing ringing calls that are too old
    await supabase
      .from('call_sessions')
      .update({ status: 'missed', ended_at: endedAt })
      .eq('caller_id', userId)
      .eq('status', 'ringing')
      .lt('started_at', staleThreshold);
  } catch (error) {
    console.warn('[INCOMING_CALL] Failed stale-call cleanup:', error);
  }
};

/**
 * Check for any pending incoming calls
 */
const checkPendingCalls = async (userId: string) => {
  try {
    console.log('[INCOMING_CALL] Checking for pending calls...');
    
    const { data: pendingCalls, error } = await supabase
      .from('call_sessions')
      .select('*')
      .eq('receiver_id', userId)
      .eq('status', 'ringing')
      .order('started_at', { ascending: false })
      .limit(1);

    if (error) {
      console.warn('[INCOMING_CALL] Error checking pending calls:', error);
      return;
    }

    if (pendingCalls && pendingCalls.length > 0) {
      const call = pendingCalls[0];
      const callTime = new Date(call.started_at).getTime();
      const now = Date.now();
      const ageSeconds = (now - callTime) / 1000;
      
      console.log('[INCOMING_CALL] Found pending call, age:', ageSeconds, 'seconds');
      
      // Only show if call is recent (within ring timeout)
      if (ageSeconds < CALL_RING_TIMEOUT_MS / 1000) {
        handleIncomingCall(call);
      } else {
        console.log('[INCOMING_CALL] Call too old, marking as missed');
        await supabase
          .from('call_sessions')
          .update({
            status: 'missed',
            ended_at: new Date().toISOString(),
          })
          .eq('id', call.id)
          .eq('status', 'ringing');
      }
    } else {
      console.log('[INCOMING_CALL] No pending calls found');
    }
  } catch (error) {
    console.warn('[INCOMING_CALL] Error checking pending calls:', error);
  }
};

/**
 * Handle an incoming call from database
 */
const handleIncomingCall = async (callData: any) => {
  if (!callData) {
    console.log('[INCOMING_CALL] No call data');
    return;
  }
  
  if (isShowingIncomingCall) {
    console.log('[INCOMING_CALL] Already showing incoming call screen');
    return;
  }
  
  const {
    id: callId,
    channel_id: channelId,
    caller_id: callerId,
    caller_name: callerName,
    call_type: callType,
    chat_id: chatId,
    status,
  } = callData;

  // Only handle ringing calls
  if (status !== 'ringing') {
    console.log('[INCOMING_CALL] Call status is not ringing:', status);
    return;
  }

  console.log('[INCOMING_CALL] 📞 Showing incoming call screen for:', callerName);
  
  isShowingIncomingCall = true;

  // Start vibration pattern (like phone call)
  startRinging();

  // Show high-priority notification (for when app is in background)
  await showIncomingCallNotification(callerName, callType, callId, callerId, channelId, chatId);

  // Navigate to incoming call screen immediately
  navigateToIncomingCall({
    callId,
    channelId: channelId || callId,
    callerId,
    callerName: callerName || 'Unknown',
    callType: callType || 'voice',
    chatId,
  });
};

/**
 * Handle incoming call from push notification data
 */
const handleIncomingCallFromPush = (data: any) => {
  if (!data) return;
  
  if (isShowingIncomingCall) {
    console.log('[INCOMING_CALL] Already showing incoming call screen');
    return;
  }

  const callId = data.call_id || data.callId;
  const channelId = data.channel_id || data.channelId || callId;
  const callerId = data.caller_id || data.callerId;
  const callerName = data.caller_name || data.callerName || 'Unknown';
  const callType = data.call_type || data.callType || 'voice';
  const chatId = data.chat_id || data.chatId;

  if (!callId) {
    console.log('[INCOMING_CALL] No call ID in push data');
    return;
  }

  console.log('[INCOMING_CALL] 📞 Showing incoming call from push for:', callerName);
  
  isShowingIncomingCall = true;
  
  // Start ringing
  startRinging();

  // Navigate immediately
  navigateToIncomingCall({
    callId,
    channelId,
    callerId,
    callerName,
    callType,
    chatId,
  });
};

/**
 * Navigate to incoming call screen
 */
const navigateToIncomingCall = (params: {
  callId: string;
  channelId: string;
  callerId: string;
  callerName: string;
  callType: string;
  chatId?: string;
}) => {
  const doNavigate = () => {
    if (navigationRef.isReady()) {
      console.log('[INCOMING_CALL] Navigating to IncomingCall screen');
      navigate('IncomingCall', params);
    } else {
      console.log('[INCOMING_CALL] Navigation not ready, retrying...');
      setTimeout(doNavigate, 300);
    }
  };
  
  doNavigate();
};

/**
 * Start ringing (vibration)
 */
const startRinging = () => {
  // Vibration pattern: wait, vibrate, pause, vibrate (repeating)
  Vibration.vibrate([0, 1000, 500, 1000, 500, 1000], true);
};

/**
 * Stop ringing
 */
const stopRinging = () => {
  Vibration.cancel();
  if (ringtoneSound) {
    ringtoneSound.stopAsync().catch(() => {});
    ringtoneSound.unloadAsync().catch(() => {});
    ringtoneSound = null;
  }
};

/**
 * Handle call ended/cancelled
 */
const handleCallEnded = (callData: any) => {
  if (!callData) return;
  
  console.log('[INCOMING_CALL] Call ended/cancelled:', callData.id);
  
  isShowingIncomingCall = false;
  stopRinging();
  
  // Dismiss call notifications
  Notifications.dismissAllNotificationsAsync().catch(() => {});
};

/**
 * Show incoming call notification (high priority)
 */
const showIncomingCallNotification = async (
  callerName: string,
  callType: string,
  callId: string,
  callerId?: string,
  channelId?: string,
  chatId?: string
) => {
  const icon = callType === 'video' ? '📹' : '📞';
  const typeText = callType === 'video' ? 'Video' : 'Voice';

  try {
    // Create a high-priority notification channel for calls on Android
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('calls', {
        name: 'Incoming Calls',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 1000, 500, 1000],
        lightColor: '#FF0000',
        sound: 'default',
        enableVibrate: true,
        enableLights: true,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
        bypassDnd: true,
      });
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${icon} Incoming ${typeText} Call`,
        body: `${callerName} is calling you`,
        data: {
          type: 'incoming_call',
          call_id: callId,
          channel_id: channelId || callId,
          caller_id: callerId,
          caller_name: callerName,
          call_type: callType,
          chat_id: chatId,
        },
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.MAX,
        categoryIdentifier: 'incoming_call',
        ...(Platform.OS === 'android' && { channelId: 'calls' }),
      },
      trigger: null, // Show immediately
    });
    
    console.log('[INCOMING_CALL] Notification shown');
  } catch (error) {
    console.warn('[INCOMING_CALL] Failed to show notification:', error);
  }
};

/**
 * Mark that incoming call screen was dismissed
 */
export const dismissIncomingCall = () => {
  console.log('[INCOMING_CALL] Dismissing incoming call');
  isShowingIncomingCall = false;
  stopRinging();
  Notifications.dismissAllNotificationsAsync().catch(() => {});
};

/**
 * Clean up incoming call listener
 */
export const cleanupIncomingCallListener = async () => {
  console.log('[INCOMING_CALL] Cleaning up listener');
  
  if (callSubscription) {
    await supabase.removeChannel(callSubscription).catch(() => {});
    callSubscription = null;
  }
  
  if (appStateSubscription) {
    appStateSubscription.remove();
    appStateSubscription = null;
  }
  
  if (notificationSubscription) {
    notificationSubscription.remove();
    notificationSubscription = null;
  }
  
  currentUserId = null;
  isShowingIncomingCall = false;
  stopRinging();
};

/**
 * Handle incoming call from push notification tap
 * Called when user taps on incoming call notification
 */
export const handleIncomingCallNotification = (data: any) => {
  if (!data) {
    console.log('[INCOMING_CALL] No data in notification tap');
    return;
  }
  
  console.log('[INCOMING_CALL] Notification tapped, data:', JSON.stringify(data));
  
  const callId = data.call_id || data.callId;
  const channelId = data.channel_id || data.channelId || callId;
  const callerId = data.caller_id || data.callerId;
  const callerName = data.caller_name || data.callerName || 'Unknown';
  const callType = data.call_type || data.callType || 'voice';
  const chatId = data.chat_id || data.chatId;

  if (!callId) {
    console.log('[INCOMING_CALL] No call ID found');
    return;
  }

  // Reset flag and navigate
  isShowingIncomingCall = false;
  
  navigateToIncomingCall({
    callId,
    channelId,
    callerId,
    callerName,
    callType,
    chatId,
  });
};

/**
 * Manually trigger incoming call screen (for testing)
 */
export const triggerIncomingCall = (
  callId: string,
  callerName: string,
  callType: 'voice' | 'video' = 'voice'
) => {
  console.log('[INCOMING_CALL] Manually triggering incoming call');
  
  handleIncomingCall({
    id: callId,
    channel_id: callId,
    caller_id: 'test-caller',
    caller_name: callerName,
    call_type: callType,
    status: 'ringing',
  });
};

export default {
  initializeIncomingCallListener,
  cleanupIncomingCallListener,
  dismissIncomingCall,
  handleIncomingCallNotification,
  triggerIncomingCall,
};
