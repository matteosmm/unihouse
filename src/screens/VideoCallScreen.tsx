/**
 * Video Call Screen - Built-in Voice/Video Calling
 * 
 * This screen provides in-app calling functionality with:
 * - Voice and video call support
 * - Real-time call status via Supabase
 * - Push notifications to receiver
 * - Call controls (mute, camera, speaker)
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Vibration,
  AppState,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { Audio } from 'expo-av';
import { useTheme } from '../context/ThemeContext';
import { colors, typography, spacing } from '../theme';
import { supabase } from '../config/supabase';
import { sendPushNotification } from '../services/pushNotificationService';

interface VideoCallScreenProps {
  route: any;
  navigation: any;
}

type CallState = 'connecting' | 'ringing' | 'connected' | 'ended' | 'declined' | 'no_answer';

export const VideoCallScreen = ({ route, navigation }: VideoCallScreenProps) => {
  const {
    callId,
    channelId,
    chatId,
    userId,
    userName,
    receiverId,
    receiverName,
    receiverPhone,
    isVideoCall,
    isCaller,
  } = route.params || {};

  const { theme } = useTheme();
  const [callState, setCallState] = useState<CallState>('connecting');
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(!isVideoCall);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [remoteConnected, setRemoteConnected] = useState(false);
  
  // Refs
  const callStateRef = useRef<CallState>('connecting');
  const soundRef = useRef<Audio.Sound | null>(null);
  const callTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const subscriptionRef = useRef<any>(null);
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Keep ref in sync with state
  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  // Pulse animation for ringing
  useEffect(() => {
    if (callState === 'ringing') {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.2,
            duration: 800,
            easing: Easing.ease,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            easing: Easing.ease,
            useNativeDriver: true,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    }
  }, [callState, pulseAnim]);

  // Initialize call
  useEffect(() => {
    initializeCall();
    setupCallSubscription();

    return () => {
      cleanup();
    };
  }, []);

  // Call duration timer
  useEffect(() => {
    if (callState === 'connected') {
      callTimerRef.current = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (callTimerRef.current) {
        clearInterval(callTimerRef.current);
      }
    };
  }, [callState]);

  // Handle app state changes
  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [callState]);

  const handleAppStateChange = useCallback((nextAppState: 'active' | 'background' | 'inactive' | 'unknown' | 'extension') => {
    if (nextAppState === 'background' && callStateRef.current === 'connected') {
      console.log('[CALL] App went to background, call continues');
    }
  }, []);

  const initializeCall = async () => {
    try {
      // Request audio permissions
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        console.warn('[CALL] Audio permission not granted');
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        shouldDuckAndroid: true,
      });

      if (isCaller) {
        // Create call record in database
        await createCallRecord();
        
        // Send push notification to receiver
        await sendCallNotification();
        
        // Start ringing
        setCallState('ringing');
        await playRingtone();
        
        // Set timeout for no answer (30 seconds)
        ringTimeoutRef.current = setTimeout(() => {
          if (callStateRef.current === 'ringing') {
            handleNoAnswer();
          }
        }, 30000);
      } else {
        // Receiver joining - connect immediately
        setCallState('connected');
        setRemoteConnected(true);
        Vibration.cancel();
        
        // Notify caller that we answered
        await broadcastStatus('answered');
      }
    } catch (error) {
      console.error('[CALL] Error initializing call:', error);
    }
  };

  const setupCallSubscription = () => {
    if (!callId) return;

    // Subscribe to call status changes via Supabase Realtime
    const channel = supabase.channel(`call:${callId}`);
    
    channel
      .on('broadcast', { event: 'call_status' }, (payload) => {
        console.log('[CALL] Received status update:', payload);
        const { status, from } = payload.payload || {};
        
        if (from !== userId) {
          if (status === 'answered') {
            setCallState('connected');
            setRemoteConnected(true);
            stopRingtone();
            if (ringTimeoutRef.current) {
              clearTimeout(ringTimeoutRef.current);
            }
          } else if (status === 'declined') {
            setCallState('declined');
            stopRingtone();
            setTimeout(() => navigation.goBack(), 2000);
          } else if (status === 'ended') {
            setCallState('ended');
            stopRingtone();
            setTimeout(() => navigation.goBack(), 1000);
          }
        }
      })
      .subscribe((status) => {
        console.log('[CALL] Channel subscription status:', status);
      });

    subscriptionRef.current = channel;
  };

  const createCallRecord = async () => {
    if (!callId) return;
    
    try {
      // Use RPC function for better reliability
      const { error: rpcError } = await supabase.rpc('create_call', {
        p_call_id: callId,
        p_caller_id: userId,
        p_caller_name: userName,
        p_receiver_id: receiverId,
        p_receiver_name: receiverName,
        p_call_type: isVideoCall ? 'video' : 'voice',
        p_channel_id: channelId,
        p_chat_id: chatId || null,
      });

      if (rpcError) {
        // Fallback to direct insert
        await supabase.from('call_sessions').insert({
          id: callId,
          caller_id: userId,
          caller_name: userName,
          receiver_id: receiverId,
          receiver_name: receiverName,
          call_type: isVideoCall ? 'video' : 'voice',
          status: 'ringing',
          channel_id: channelId,
          chat_id: chatId || null,
          started_at: new Date().toISOString(),
        });
      }
      console.log('[CALL] Call record created');
    } catch (error) {
      console.warn('[CALL] Failed to create call record:', error);
    }
  };

  const sendCallNotification = async () => {
    if (!receiverId) return;
    
    const icon = isVideoCall ? '📹' : '📞';
    const typeText = isVideoCall ? 'Video' : 'Voice';
    
    try {
      await sendPushNotification(
        receiverId,
        `${icon} Incoming ${typeText} Call`,
        `${userName} is calling you`,
        {
          type: 'incoming_call',
          call_id: callId,
          channel_id: channelId,
          caller_id: userId,
          caller_name: userName,
          receiver_id: receiverId,
          call_type: isVideoCall ? 'video' : 'voice',
          action: 'ring',
        }
      );
    } catch (error) {
      console.warn('[CALL] Failed to send call notification:', error);
    }
  };

  const playRingtone = async () => {
    try {
      // Vibrate pattern for ringing
      Vibration.vibrate([0, 500, 500, 500], true);
    } catch (error) {
      console.warn('[CALL] Failed to play ringtone:', error);
    }
  };

  const stopRingtone = async () => {
    Vibration.cancel();
    if (soundRef.current) {
      try {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
      } catch (e) {
        // Ignore errors when stopping
      }
      soundRef.current = null;
    }
  };

  const handleNoAnswer = async () => {
    setCallState('no_answer');
    await stopRingtone();
    await updateCallStatus('missed');
    setTimeout(() => navigation.goBack(), 2000);
  };

  const updateCallStatus = async (status: string) => {
    if (!callId) return;
    
    try {
      // Use RPC functions for specific actions
      if (status === 'ended') {
        await supabase.rpc('end_call', { p_call_id: callId, p_user_id: userId });
      } else if (status === 'declined') {
        await supabase.rpc('decline_call', { p_call_id: callId, p_user_id: userId });
      } else if (status === 'connected') {
        await supabase.rpc('answer_call', { p_call_id: callId, p_user_id: userId });
      } else {
        // Fallback to direct update
        await supabase
          .from('call_sessions')
          .update({
            status,
            ended_at: status === 'missed' ? new Date().toISOString() : undefined,
            duration_seconds: callDuration,
          })
          .eq('id', callId);
      }
      console.log('[CALL] Call status updated:', status);
    } catch (error) {
      console.warn('[CALL] Failed to update call status:', error);
    }
  };

  const broadcastStatus = async (status: string) => {
    if (!callId) return;
    
    try {
      const channel = supabase.channel(`call:${callId}`);
      await channel.send({
        type: 'broadcast',
        event: 'call_status',
        payload: { status, from: userId },
      });
    } catch (error) {
      console.warn('[CALL] Failed to broadcast status:', error);
    }
  };

  const handleEndCall = async () => {
    await stopRingtone();
    await broadcastStatus('ended');
    await updateCallStatus('ended');
    setCallState('ended');
    navigation.goBack();
  };

  const handleDeclineCall = async () => {
    await stopRingtone();
    await broadcastStatus('declined');
    await updateCallStatus('declined');
    setCallState('declined');
    navigation.goBack();
  };

  const handleAnswerCall = async () => {
    await stopRingtone();
    setCallState('connected');
    setRemoteConnected(true);
    await broadcastStatus('answered');
    await updateCallStatus('connected');
  };

  const handleToggleMute = () => {
    setIsMuted(!isMuted);
  };

  const handleToggleCamera = () => {
    setIsCameraOff(!isCameraOff);
  };

  const handleToggleSpeaker = async () => {
    const newSpeakerState = !isSpeakerOn;
    setIsSpeakerOn(newSpeakerState);
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: !newSpeakerState,
      });
    } catch (error) {
      console.warn('[CALL] Failed to toggle speaker:', error);
    }
  };

  const cleanup = async () => {
    await stopRingtone();
    if (callTimerRef.current) {
      clearInterval(callTimerRef.current);
    }
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
    }
    if (subscriptionRef.current) {
      try {
        await supabase.removeChannel(subscriptionRef.current);
      } catch (e) {
        // Ignore cleanup errors
      }
    }
  };

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusText = (): string => {
    switch (callState) {
      case 'connecting':
        return 'Connecting...';
      case 'ringing':
        return isCaller ? 'Ringing...' : 'Incoming call...';
      case 'connected':
        return formatDuration(callDuration);
      case 'ended':
        return 'Call ended';
      case 'declined':
        return 'Call declined';
      case 'no_answer':
        return 'No answer';
      default:
        return '';
    }
  };

  const getStatusColor = (): string => {
    switch (callState) {
      case 'connected':
        return colors.success;
      case 'declined':
      case 'no_answer':
        return colors.error;
      default:
        return 'rgba(255,255,255,0.7)';
    }
  };

  const displayName = isCaller ? receiverName : userName;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />

      {/* Background */}
      <View style={styles.background} />

      {/* Remote user display */}
      <View style={styles.remoteContainer}>
        <View style={styles.avatarContainer}>
          <Animated.View 
            style={[
              styles.pulseRing,
              callState === 'ringing' && {
                transform: [{ scale: pulseAnim }],
                opacity: pulseAnim.interpolate({
                  inputRange: [1, 1.2],
                  outputRange: [0.6, 0],
                }),
              },
            ]}
          />
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {displayName?.charAt(0)?.toUpperCase() || '?'}
            </Text>
          </View>
        </View>
      </View>

      {/* Call info */}
      <View style={styles.callInfo}>
        <Text style={styles.callerName}>{displayName || 'Unknown'}</Text>
        <Text style={[styles.callStatus, { color: getStatusColor() }]}>
          {getStatusText()}
        </Text>
        <View style={styles.callTypeContainer}>
          <Ionicons
            name={isVideoCall ? 'videocam' : 'call'}
            size={16}
            color="rgba(255,255,255,0.82)"
          />
          <Text style={styles.callType}>
            {isVideoCall ? 'Video Call' : 'Voice Call'}
          </Text>
        </View>
      </View>

      {/* Local video preview (for video calls) */}
      {isVideoCall && callState === 'connected' && (
        <View style={styles.localVideoContainer}>
          <View style={styles.localVideo}>
            {isCameraOff ? (
              <Ionicons name="videocam-off" size={24} color={colors.white} />
            ) : (
              <Text style={styles.localVideoText}>You</Text>
            )}
          </View>
        </View>
      )}

      {/* Controls */}
      <View style={styles.controlsContainer}>
        {/* Connected call controls */}
        {callState === 'connected' && (
          <View style={styles.controlsRow}>
            <TouchableOpacity
              style={[styles.controlButton, isMuted && styles.controlButtonActive]}
              onPress={handleToggleMute}
            >
              <Ionicons
                name={isMuted ? 'mic-off' : 'mic'}
                size={28}
                color={colors.white}
              />
              <Text style={styles.controlLabel}>
                {isMuted ? 'Unmute' : 'Mute'}
              </Text>
            </TouchableOpacity>

            {isVideoCall && (
              <TouchableOpacity
                style={[styles.controlButton, isCameraOff && styles.controlButtonActive]}
                onPress={handleToggleCamera}
              >
                <Ionicons
                  name={isCameraOff ? 'videocam-off' : 'videocam'}
                  size={28}
                  color={colors.white}
                />
                <Text style={styles.controlLabel}>
                  {isCameraOff ? 'Camera On' : 'Camera Off'}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.controlButton, !isSpeakerOn && styles.controlButtonActive]}
              onPress={handleToggleSpeaker}
            >
              <Ionicons
                name={isSpeakerOn ? 'volume-high' : 'volume-mute'}
                size={28}
                color={colors.white}
              />
              <Text style={styles.controlLabel}>
                {isSpeakerOn ? 'Speaker' : 'Earpiece'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Incoming call controls (for receiver) */}
        {!isCaller && callState === 'ringing' && (
          <View style={styles.incomingCallControls}>
            <TouchableOpacity style={styles.declineButton} onPress={handleDeclineCall}>
              <Ionicons name="close" size={32} color={colors.white} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.answerButton} onPress={handleAnswerCall}>
              <Ionicons name="call" size={32} color={colors.white} />
            </TouchableOpacity>
          </View>
        )}

        {/* End call button (for caller or connected call) */}
        {(isCaller || callState === 'connected') && (
          <TouchableOpacity style={styles.endCallButton} onPress={handleEndCall}>
            <Ionicons name="call" size={32} color={colors.white} style={styles.endCallIcon} />
          </TouchableOpacity>
        )}

        {callState === 'ringing' && isCaller && (
          <Text style={styles.ringingHint}>
            Waiting for {receiverName} to answer...
          </Text>
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  background: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#1a1a2e',
  },
  remoteContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  avatarText: {
    fontSize: 48,
    fontWeight: 'bold',
    color: colors.white,
  },
  pulseRing: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.primary,
  },
  callInfo: {
    position: 'absolute',
    top: 80,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  callerName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.white,
    marginBottom: 8,
  },
  callStatus: {
    fontSize: 18,
    marginBottom: 8,
  },
  callTypeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  callType: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.82)',
  },
  localVideoContainer: {
    position: 'absolute',
    top: 100,
    right: 20,
  },
  localVideo: {
    width: 100,
    height: 140,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  localVideoText: {
    color: colors.white,
    fontSize: 14,
  },
  controlsContainer: {
    paddingBottom: 50,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 24,
    marginBottom: 32,
  },
  controlButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  controlButtonActive: {
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  controlLabel: {
    color: colors.white,
    fontSize: 11,
    marginTop: 4,
  },
  incomingCallControls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 60,
    marginBottom: 32,
  },
  declineButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  answerButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endCallButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endCallIcon: {
    transform: [{ rotate: '135deg' }],
  },
  ringingHint: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 14,
    marginTop: 20,
    textAlign: 'center',
  },
});

export default VideoCallScreen;
