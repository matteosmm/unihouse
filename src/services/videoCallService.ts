/**
 * Video Call Service
 * 
 * This service handles in-app voice and video calls.
 * 
 * SETUP REQUIRED:
 * 1. Choose a provider: Agora, ZegoCloud, or Stream
 * 2. Create account and get credentials
 * 3. Install the SDK (see IN_APP_CALLING_SETUP.md)
 * 4. Update the credentials below
 * 5. Build with EAS (native modules required)
 */

import { Alert } from 'react-native';
import { supabase } from '../config/supabase';
import { sendPushNotification } from './pushNotificationService';

// ============================================
// CONFIGURATION - Update these with your credentials
// ============================================

// ZegoCloud Configuration
export const ZEGO_CONFIG = {
  appID: 1736167773,
  appSign: '497703194a893a0dfa2cb9e54a568e53a666a666f9e51a0a1ddc62b1489fe733',
  callbackSecret: '497703194a893a0dfa2cb9e54a568e53',
};

// Option 2: Agora
export const AGORA_CONFIG = {
  appId: '', // Your Agora App ID
  channelProfile: 0, // 0 = Communication, 1 = Live Broadcast
};

// Check if video calling is configured
export const isVideoCallConfigured = (): boolean => {
  return (ZEGO_CONFIG.appID > 0 && ZEGO_CONFIG.appSign !== '') || 
         (AGORA_CONFIG.appId !== '');
};

// ============================================
// CALL TYPES
// ============================================

export type CallStatus = 'idle' | 'calling' | 'ringing' | 'connected' | 'ended';

export interface CallSession {
  id: string;
  callerId: string;
  callerName: string;
  receiverId: string;
  receiverName: string;
  callType: 'voice' | 'video';
  status: CallStatus;
  channelId: string;
  startedAt: string;
  answeredAt?: string;
  endedAt?: string;
}

// ============================================
// CALL MANAGEMENT
// ============================================

/**
 * Generate a unique channel/room ID for the call
 */
export const generateCallId = (callerId: string, receiverId: string): string => {
  const sortedIds = [callerId, receiverId].sort().join('_');
  const timestamp = Date.now();
  return `call_${sortedIds}_${timestamp}`;
};

/**
 * Create a call session in the database
 */
export const createCallSession = async (
  callerId: string,
  callerName: string,
  receiverId: string,
  receiverName: string,
  callType: 'voice' | 'video'
): Promise<CallSession | null> => {
  try {
    const callId = generateCallId(callerId, receiverId);
    
    const session: CallSession = {
      id: callId,
      callerId,
      callerName,
      receiverId,
      receiverName,
      callType,
      status: 'calling',
      channelId: callId,
      startedAt: new Date().toISOString(),
    };

    // Store in database
    const { error } = await supabase
      .from('call_sessions')
      .insert({
        id: session.id,
        caller_id: session.callerId,
        caller_name: session.callerName,
        receiver_id: session.receiverId,
        receiver_name: session.receiverName,
        call_type: session.callType,
        status: session.status,
        channel_id: session.channelId,
        started_at: session.startedAt,
      });

    if (error) {
      console.warn('[VIDEO_CALL] Failed to save call session:', error.message);
      // Continue anyway - call can still work
    }

    return session;
  } catch (error) {
    console.error('[VIDEO_CALL] Error creating call session:', error);
    return null;
  }
};

/**
 * Update call session status
 */
export const updateCallStatus = async (
  callId: string,
  status: CallStatus,
  additionalData?: { answeredAt?: string; endedAt?: string }
): Promise<void> => {
  try {
    const updateData: any = { status };
    if (additionalData?.answeredAt) updateData.answered_at = additionalData.answeredAt;
    if (additionalData?.endedAt) updateData.ended_at = additionalData.endedAt;

    await supabase
      .from('call_sessions')
      .update(updateData)
      .eq('id', callId);
  } catch (error) {
    console.warn('[VIDEO_CALL] Failed to update call status:', error);
  }
};

/**
 * Send call notification to receiver
 */
export const sendCallInvitation = async (
  receiverId: string,
  callerName: string,
  callType: 'voice' | 'video',
  callId: string
): Promise<boolean> => {
  const icon = callType === 'video' ? '📹' : '📞';
  const typeText = callType === 'video' ? 'Video' : 'Voice';

  return await sendPushNotification(
    receiverId,
    `${icon} Incoming ${typeText} Call`,
    `${callerName} is calling you`,
    {
      type: 'incoming_call',
      call_type: callType,
      call_id: callId,
      caller_name: callerName,
      action: 'ring',
    }
  );
};

/**
 * Initiate an in-app call
 */
export const initiateInAppCall = async (
  callerId: string,
  callerName: string,
  receiverId: string,
  receiverName: string,
  callType: 'voice' | 'video',
  navigation: any
): Promise<boolean> => {
  // Check if video calling is configured
  if (!isVideoCallConfigured()) {
    Alert.alert(
      'Video Calling Not Available',
      'In-app video calling is not yet configured. Would you like to use WhatsApp instead?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Open WhatsApp',
          onPress: () => {
            // Fallback to WhatsApp - you'd need the phone number here
            Alert.alert('Info', 'Please use the phone call or WhatsApp buttons to contact this user.');
          },
        },
      ]
    );
    return false;
  }

  try {
    // Create call session
    const session = await createCallSession(
      callerId,
      callerName,
      receiverId,
      receiverName,
      callType
    );

    if (!session) {
      Alert.alert('Error', 'Failed to initiate call. Please try again.');
      return false;
    }

    // Send notification to receiver
    await sendCallInvitation(receiverId, callerName, callType, session.id);

    // Navigate to ZegoCall screen for real audio/video
    navigation.navigate('ZegoCall', {
      callId: session.id,
      channelId: session.channelId,
      userId: callerId,
      userName: callerName,
      isVideoCall: callType === 'video',
      isCaller: true,
      receiverId,
      receiverName,
    });

    return true;
  } catch (error) {
    console.error('[VIDEO_CALL] Error initiating call:', error);
    Alert.alert('Error', 'Failed to start call. Please try again.');
    return false;
  }
};

/**
 * Answer an incoming call
 */
export const answerIncomingCall = async (
  callId: string,
  userId: string,
  userName: string,
  callType: 'voice' | 'video',
  navigation: any
): Promise<boolean> => {
  if (!isVideoCallConfigured()) {
    Alert.alert('Error', 'Video calling is not configured.');
    return false;
  }

  try {
    // Update call status
    await updateCallStatus(callId, 'connected', {
      answeredAt: new Date().toISOString(),
    });

    // Navigate to ZegoCall screen for real audio/video
    navigation.navigate('ZegoCall', {
      callId,
      channelId: callId,
      userId,
      userName,
      isVideoCall: callType === 'video',
      isCaller: false,
    });

    return true;
  } catch (error) {
    console.error('[VIDEO_CALL] Error answering call:', error);
    return false;
  }
};

/**
 * Decline an incoming call
 */
export const declineIncomingCall = async (callId: string): Promise<void> => {
  try {
    await updateCallStatus(callId, 'ended', {
      endedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[VIDEO_CALL] Error declining call:', error);
  }
};

/**
 * End an active call
 */
export const endCall = async (callId: string): Promise<void> => {
  try {
    await updateCallStatus(callId, 'ended', {
      endedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[VIDEO_CALL] Error ending call:', error);
  }
};

/**
 * Get active call for a user (if any)
 */
export const getActiveCall = async (userId: string): Promise<CallSession | null> => {
  try {
    const { data, error } = await supabase
      .from('call_sessions')
      .select('*')
      .or(`caller_id.eq.${userId},receiver_id.eq.${userId}`)
      .in('status', ['calling', 'ringing', 'connected'])
      .order('started_at', { ascending: false })
      .limit(1)
      .single();

    if (error || !data) return null;

    return {
      id: data.id,
      callerId: data.caller_id,
      callerName: data.caller_name,
      receiverId: data.receiver_id,
      receiverName: data.receiver_name,
      callType: data.call_type,
      status: data.status,
      channelId: data.channel_id,
      startedAt: data.started_at,
      answeredAt: data.answered_at,
      endedAt: data.ended_at,
    };
  } catch (error) {
    console.error('[VIDEO_CALL] Error getting active call:', error);
    return null;
  }
};
