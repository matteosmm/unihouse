import { Linking, Alert, Platform } from 'react-native';
import { supabase } from '../config/supabase';
import { sendPushNotification } from './pushNotificationService';

export type CallType = 'voice' | 'video';

export interface CallLog {
  id: string;
  chat_id: string;
  caller_id: string;
  receiver_id: string;
  call_type: CallType;
  status: 'initiated' | 'ringing' | 'answered' | 'missed' | 'declined' | 'ended';
  started_at: string;
  answered_at?: string;
  ended_at?: string;
  duration_seconds?: number;
  created_at: string;
}

/**
 * Format phone number for dialing
 * Handles various formats and adds country code if needed
 */
const formatPhoneNumber = (phoneNumber: string): string => {
  // Remove all non-numeric characters except +
  let cleaned = phoneNumber.replace(/[^0-9+]/g, '');
  
  // If number starts with 0, assume it's a local Zambian number
  // Replace leading 0 with +260
  if (cleaned.startsWith('0') && cleaned.length >= 10) {
    cleaned = '+260' + cleaned.substring(1);
  }
  
  // If number doesn't have country code, add Zambia's
  if (!cleaned.startsWith('+') && cleaned.length >= 9) {
    cleaned = '+260' + cleaned;
  }
  
  return cleaned;
};

/**
 * Format phone number for WhatsApp (without + prefix)
 */
const formatWhatsAppNumber = (phoneNumber: string): string => {
  const formatted = formatPhoneNumber(phoneNumber);
  return formatted.replace('+', '');
};

/**
 * Initiate a phone call using the device's native dialer
 */
export const initiatePhoneCall = async (phoneNumber: string): Promise<boolean> => {
  try {
    if (!phoneNumber || phoneNumber.trim() === '') {
      Alert.alert('Error', 'No phone number provided');
      return false;
    }

    const cleanNumber = formatPhoneNumber(phoneNumber);
    console.log('[CALL] Initiating voice call to:', cleanNumber);
    
    // Use tel: scheme - works on both iOS and Android
    const url = `tel:${cleanNumber}`;
    
    // On Android, canOpenURL may return false even if tel: works
    // So we try to open directly and catch errors
    try {
      await Linking.openURL(url);
      console.log('[CALL] Phone dialer opened successfully');
      return true;
    } catch (openError) {
      console.error('[CALL] Failed to open dialer:', openError);
      
      // Try alternative format
      const altUrl = Platform.OS === 'ios' ? `telprompt:${cleanNumber}` : `tel:${cleanNumber.replace('+', '')}`;
      try {
        await Linking.openURL(altUrl);
        return true;
      } catch (altError) {
        console.error('[CALL] Alternative format also failed:', altError);
        Alert.alert(
          'Cannot Make Call',
          `Unable to open phone dialer. You can manually call: ${cleanNumber}`,
          [{ text: 'OK' }]
        );
        return false;
      }
    }
  } catch (error) {
    console.error('[CALL] Error initiating phone call:', error);
    Alert.alert('Error', 'Failed to initiate call. Please try again.');
    return false;
  }
};

/**
 * Initiate a WhatsApp call (voice or video)
 * Works like WhatsApp - opens WhatsApp directly to start a call
 */
export const initiateWhatsAppCall = async (
  phoneNumber: string,
  callType: CallType = 'voice'
): Promise<boolean> => {
  try {
    if (!phoneNumber || phoneNumber.trim() === '') {
      Alert.alert('Error', 'No phone number provided');
      return false;
    }

    const cleanNumber = formatWhatsAppNumber(phoneNumber);
    console.log('[CALL] Initiating WhatsApp call to:', cleanNumber, 'type:', callType);
    
    // Method 1: Try direct WhatsApp API URL (wa.me with video/voice parameter)
    // This opens WhatsApp chat where user can tap call button
    const waUrl = `https://wa.me/${cleanNumber}`;
    
    // Method 2: Try WhatsApp deep link for direct call (may not work on all devices)
    const whatsappCallUrl = `whatsapp://call?phone=${cleanNumber}`;
    
    // Method 3: WhatsApp send URL (most reliable - opens chat)
    const whatsappSendUrl = `whatsapp://send?phone=${cleanNumber}`;

    // Try the direct call URL first (works on some devices)
    try {
      const canOpenCall = await Linking.canOpenURL(whatsappCallUrl);
      if (canOpenCall) {
        await Linking.openURL(whatsappCallUrl);
        console.log('[CALL] WhatsApp call URL opened successfully');
        return true;
      }
    } catch (e) {
      console.log('[CALL] WhatsApp call URL not supported, trying alternatives');
    }

    // Try WhatsApp send URL (opens chat where user can start call)
    try {
      const canOpenSend = await Linking.canOpenURL(whatsappSendUrl);
      if (canOpenSend) {
        // Show instruction to user
        Alert.alert(
          callType === 'video' ? '📹 Video Call' : '📞 Voice Call',
          `Opening WhatsApp chat. Tap the ${callType === 'video' ? 'video camera 📹' : 'phone 📞'} icon at the top right to start your ${callType} call.`,
          [
            { text: 'Cancel', style: 'cancel' },
            { 
              text: 'Open WhatsApp', 
              onPress: async () => {
                try {
                  await Linking.openURL(whatsappSendUrl);
                } catch (e) {
                  console.error('[CALL] Failed to open WhatsApp:', e);
                }
              }
            }
          ]
        );
        return true;
      }
    } catch (e) {
      console.log('[CALL] WhatsApp send URL not supported');
    }

    // Final fallback: Try web WhatsApp URL
    try {
      await Linking.openURL(waUrl);
      Alert.alert(
        'WhatsApp',
        `Opening WhatsApp. Tap the ${callType === 'video' ? 'video' : 'call'} icon to start your call.`
      );
      return true;
    } catch (e) {
      Alert.alert(
        'WhatsApp Not Installed',
        'Please install WhatsApp to make video/voice calls through the app.',
        [{ text: 'OK' }]
      );
      return false;
    }
  } catch (error) {
    console.error('[CALL] Error initiating WhatsApp call:', error);
    Alert.alert('Error', 'Failed to open WhatsApp. Please try again.');
    return false;
  }
};

/**
 * Log a call attempt in the database
 */
export const logCallAttempt = async (
  chatId: string | null,
  callerId: string,
  receiverId: string,
  callType: CallType,
  status: CallLog['status'] = 'initiated'
): Promise<CallLog | null> => {
  // Skip logging if no chat ID (e.g., calling from listing detail)
  if (!chatId) {
    console.log('[CALL] No chat ID, skipping call log');
    return null;
  }

  try {
    const { data, error } = await supabase
      .from('call_logs')
      .insert({
        chat_id: chatId,
        caller_id: callerId,
        receiver_id: receiverId,
        call_type: callType,
        status,
        started_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      // Table might not exist yet, just log and continue
      console.warn('[CALL] Call logging not available:', error.message);
      return null;
    }
    return data;
  } catch (error) {
    console.warn('[CALL] Error logging call:', error);
    return null;
  }
};

/**
 * Send call notification to receiver
 * IMPORTANT: Must include call_id, channel_id, and caller_id for the receiver to detect and answer the call
 */
export const sendCallNotification = async (
  receiverId: string,
  callerName: string,
  callType: CallType,
  callId: string,
  callerId: string,
  chatId?: string
): Promise<boolean> => {
  try {
    const icon = callType === 'video' ? '📹' : '📞';
    const typeText = callType === 'video' ? 'Video' : 'Voice';
    
    console.log('[CALL] Sending call notification:', { receiverId, callId, callerId, callType });
    
    return await sendPushNotification(
      receiverId,
      `${icon} Incoming ${typeText} Call`,
      `${callerName} is calling you`,
      { 
        type: 'incoming_call',  // Changed from 'call' to 'incoming_call' for consistency
        call_type: callType,
        call_id: callId,
        channel_id: callId,
        caller_id: callerId,
        caller_name: callerName,
        chat_id: chatId || null,
      }
    );
  } catch (error) {
    console.warn('[CALL] Failed to send call notification:', error);
    return false;
  }
};

/**
 * Get call history for a chat
 */
export const getChatCallHistory = async (chatId: string): Promise<CallLog[]> => {
  try {
    const { data, error } = await supabase
      .from('call_logs')
      .select('*')
      .eq('chat_id', chatId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      console.warn('[CALL] Call history not available:', error.message);
      return [];
    }
    return data || [];
  } catch (error) {
    console.warn('[CALL] Error fetching call history:', error);
    return [];
  }
};

/**
 * Show call options dialog - WhatsApp style
 */
export const showCallOptions = (
  otherUserName: string,
  otherUserPhone: string | undefined,
  onVoiceCall: () => void,
  onVideoCall: () => void
): void => {
  if (!otherUserPhone) {
    Alert.alert(
      'No Phone Number',
      `${otherUserName} hasn't added their phone number yet. You can ask them in the chat.`,
      [{ text: 'OK' }]
    );
    return;
  }

  Alert.alert(
    `Call ${otherUserName}`,
    'How would you like to call?',
    [
      { text: 'Cancel', style: 'cancel' },
      { 
        text: '📞 Voice Call', 
        onPress: onVoiceCall 
      },
      { 
        text: '📹 WhatsApp Video', 
        onPress: onVideoCall 
      },
    ]
  );
};

/**
 * Handle initiating a call from chat
 * Uses ZegoCloud for real audio/video streaming
 */
export const handleChatCall = async (
  chatId: string | null,
  callerId: string,
  callerName: string,
  receiverId: string,
  receiverName: string,
  receiverPhone: string | undefined,
  callType: CallType,
  navigation?: any
): Promise<boolean> => {
  console.log('[CALL] handleChatCall called:', { chatId, callerId, receiverId, callType });

  // Generate call ID first - needed for both database and notification
  const callId = `call_${callerId}_${receiverId}_${Date.now()}`;

  // Log the call attempt (non-blocking)
  logCallAttempt(chatId, callerId, receiverId, callType).catch(() => {});

  // If navigation is provided, use ZegoCloud for real audio/video
  if (navigation) {
    // Create call session in database FIRST - so receiver can detect via realtime
    try {
      const { error } = await supabase.from('call_sessions').insert({
        id: callId,
        caller_id: callerId,
        caller_name: callerName,
        receiver_id: receiverId,
        receiver_name: receiverName,
        call_type: callType,
        status: 'ringing',
        channel_id: callId,
        chat_id: chatId || null,
        started_at: new Date().toISOString(),
      });
      
      if (error) {
        console.warn('[CALL] Failed to create call session:', error);
        // Continue anyway - we'll still try push notification
      } else {
        console.log('[CALL] Call session created successfully:', callId);
      }
    } catch (error) {
      console.warn('[CALL] Failed to create call session:', error);
    }
    
    // Send notification to receiver AFTER creating session - include all necessary data
    sendCallNotification(
      receiverId, 
      callerName, 
      callType, 
      callId,
      callerId,
      chatId || undefined
    ).then(sent => {
      console.log('[CALL] Push notification sent:', sent);
    }).catch(err => {
      console.warn('[CALL] Push notification error:', err);
    });
    
    // Navigate to ZegoCall screen for real audio/video
    navigation.navigate('ZegoCall', {
      callId,
      channelId: callId,
      chatId,
      userId: callerId,
      userName: callerName,
      receiverId,
      receiverName,
      receiverPhone,
      isVideoCall: callType === 'video',
      isCaller: true,
    });
    return true;
  }

  // Fallback to WhatsApp if no navigation (shouldn't happen)
  if (receiverPhone && receiverPhone.trim() !== '') {
    return await initiateWhatsAppCall(receiverPhone, callType);
  }

  return false;
};

/**
 * Handle initiating a regular phone call (native dialer)
 * Use this when you specifically want the phone dialer
 */
export const handlePhoneCall = async (
  phoneNumber: string | undefined,
  contactName: string
): Promise<boolean> => {
  if (!phoneNumber || phoneNumber.trim() === '') {
    Alert.alert(
      'No Phone Number',
      `${contactName} hasn't added their phone number.`,
      [{ text: 'OK' }]
    );
    return false;
  }

  return await initiatePhoneCall(phoneNumber);
};
