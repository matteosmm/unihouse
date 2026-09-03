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

const isValidDialableNumber = (phoneNumber: string): boolean =>
  /^\+[1-9][0-9]{7,14}$/.test(phoneNumber);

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
    if (!isValidDialableNumber(cleanNumber)) {
      Alert.alert(
        'Invalid phone number',
        'Ask this user to add a complete phone number, including the country code.'
      );
      return false;
    }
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

    const dialableNumber = formatPhoneNumber(phoneNumber);
    if (!isValidDialableNumber(dialableNumber)) {
      Alert.alert(
        'Invalid phone number',
        'Ask this user to add a complete WhatsApp number, including the country code.'
      );
      return false;
    }

    const cleanNumber = formatWhatsAppNumber(phoneNumber);
    console.log('[CALL] Initiating WhatsApp call to:', cleanNumber, 'type:', callType);

    // WhatsApp does not publish a URL that other apps can use to place a
    // call automatically. The old whatsapp://call shortcut could open a
    // local ringing screen without reliably contacting the other person.
    // Open the verified conversation instead; the user starts the real call
    // with WhatsApp's own voice/video control.
    const whatsappChatUrl = `whatsapp://send?phone=${cleanNumber}`;
    const universalChatUrl = `https://wa.me/${cleanNumber}`;

    Alert.alert(
      callType === 'video' ? 'Start video call' : 'Start voice call',
      `UniHouse will open this person's WhatsApp chat. Tap the ${callType === 'video' ? 'video camera' : 'phone'} button there to place the call.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Open WhatsApp',
          onPress: async () => {
            try {
              await Linking.openURL(whatsappChatUrl);
            } catch (nativeError) {
              try {
                await Linking.openURL(universalChatUrl);
              } catch (webError) {
                console.error('[CALL] Failed to open WhatsApp:', nativeError, webError);
                Alert.alert(
                  'WhatsApp unavailable',
                  'Install or update WhatsApp, then try the video call again.'
                );
              }
            }
          },
        },
      ]
    );
    return true;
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
        text: 'Voice call',
        onPress: onVoiceCall 
      },
      {
        text: 'WhatsApp video',
        onPress: onVideoCall 
      },
    ]
  );
};

/**
 * Handle initiating a call from chat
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

  // Log the call attempt (non-blocking)
  logCallAttempt(chatId, callerId, receiverId, callType).catch(() => {});

  // Calls are placed through the handset dialler (voice) or WhatsApp
  // (video). The in-app call screens draw mute/camera controls but carry
  // no media transport - no WebRTC, no SDK - so a call routed through
  // them rings, shows "connected", and streams nothing. Handing off to an
  // app that actually carries audio is a call that connects; going
  // in-app is one that only looks like it does. Restoring in-app calling
  // means adding a media provider (Agora, Daily, LiveKit) and rewiring
  // these screens to it.
  if (!receiverPhone || receiverPhone.trim() === '') {
    Alert.alert(
      'No Phone Number',
      `${receiverName} hasn't published a contact number yet. You can ask for it in the chat.`,
      [{ text: 'OK' }]
    );
    return false;
  }

  if (callType === 'video') {
    return await initiateWhatsAppCall(receiverPhone, 'video');
  }

  return await initiatePhoneCall(receiverPhone);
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
