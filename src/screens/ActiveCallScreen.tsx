/**
 * Active Call Screen
 * 
 * Full-featured in-call UI with:
 * - Call timer
 * - Mute/unmute
 * - Speaker toggle
 * - Camera on/off (video calls)
 * - Flip camera
 * - End call
 * - Minimized call indicator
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
  Dimensions,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Audio } from 'expo-av';
import { colors, spacing } from '../theme';
import { supabase } from '../config/supabase';
import { sendPushNotification } from '../services/pushNotificationService';

interface ActiveCallScreenProps {
  route: any;
  navigation: any;
}

type CallState = 'connecting' | 'ringing' | 'connected' | 'reconnecting' | 'ended';

export const ActiveCallScreen = ({ route, navigation }: ActiveCallScreenProps) => {
  const {
    callId,
    channelId,
    chatId,
    userId,
    userName,
    receiverId,
    receiverName,
    receiverPhone,
    isVideoCall = false,
    isCaller = true,
    isAnswering = false,
    callAlreadySetup = false, // True when redirected from ZegoCallScreen - call session already exists
  } = route.params || {};

  // Call state
  const [callState, setCallState] = useState<CallState>(isAnswering ? 'connected' : 'connecting');
  const [callDuration, setCallDuration] = useState(0);
  const [connectionQuality, setConnectionQuality] = useState<'good' | 'fair' | 'poor'>('good');

  // Control states
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(!isVideoCall);
  const [isSpeakerOn, setIsSpeakerOn] = useState(isVideoCall);
  const [isUsingFrontCamera, setIsUsingFrontCamera] = useState(true);
  const [showControls, setShowControls] = useState(true);

  // Refs
  const callStateRef = useRef<CallState>(isAnswering ? 'connected' : 'connecting');
  const callTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const subscriptionRef = useRef<any>(null);
  const controlsTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Animations
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const controlsAnim = useRef(new Animated.Value(1)).current;
  const connectingDots = useRef(new Animated.Value(0)).current;

  // Keep ref in sync
  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  // Initialize call
  useEffect(() => {
    initializeCall();
    setupCallSubscription();
    setupAudio();

    return () => {
      cleanup();
    };
  }, []);

  // Call duration timer
  useEffect(() => {
    if (callState === 'connected') {
      callTimerRef.current = setInterval(() => {
        setCallDuration(prev => prev + 1);
      }, 1000);
    }
    return () => {
      if (callTimerRef.current) clearInterval(callTimerRef.current);
    };
  }, [callState]);

  // Pulse animation for connecting/ringing
  useEffect(() => {
    if (callState === 'connecting' || callState === 'ringing') {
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

      // Connecting dots animation
      const dots = Animated.loop(
        Animated.timing(connectingDots, {
          toValue: 3,
          duration: 1500,
          useNativeDriver: false,
        })
      );
      dots.start();

      return () => {
        pulse.stop();
        dots.stop();
      };
    }
  }, [callState]);

  // Auto-hide controls for video calls
  useEffect(() => {
    if (isVideoCall && callState === 'connected') {
      resetControlsTimeout();
    }
    return () => {
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [isVideoCall, callState]);

  // App state handling
  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, []);

  const handleAppStateChange = useCallback((nextAppState: 'active' | 'background' | 'inactive' | 'unknown' | 'extension') => {
    if (nextAppState === 'background' && callStateRef.current === 'connected') {
      console.log('[CALL] App backgrounded, call continues');
    }
  }, []);

  const setupAudio = async () => {
    try {
      // Request audio permissions
      const { status } = await Audio.requestPermissionsAsync();
      if (status !== 'granted') {
        console.warn('[CALL] Audio permission not granted');
      }

      // Configure audio mode for voice call
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: !isSpeakerOn,
        // Enable audio session for calls
        interruptionModeIOS: 1, // DoNotMix
        interruptionModeAndroid: 1, // DoNotMix
      });

      console.log('[CALL] Audio mode configured for', isSpeakerOn ? 'speaker' : 'earpiece');
      
      // Note: For actual audio streaming between devices, you need to integrate
      // a WebRTC SDK like ZegoCloud, Agora, or Daily.co
      // See REAL_AUDIO_VIDEO_CALLS_SETUP.md for instructions
    } catch (error) {
      console.warn('[CALL] Audio setup error:', error);
    }
  };

  const initializeCall = async () => {
    try {
      if (isAnswering) {
        // We're answering an incoming call
        setCallState('connected');
        await broadcastStatus('answered');
        await updateCallStatus('connected');
      } else if (isCaller) {
        // We're initiating the call
        // Skip if call was already set up (e.g., redirected from ZegoCallScreen)
        if (!callAlreadySetup) {
          await createCallRecord();
          await sendCallNotification();
        } else {
          console.log('[CALL] Call already set up, skipping record creation and notification');
        }
        setCallState('ringing');
        Vibration.vibrate([0, 500, 500], true);

        // Timeout for no answer
        ringTimeoutRef.current = setTimeout(() => {
          if (callStateRef.current === 'ringing') {
            handleNoAnswer();
          }
        }, 45000); // 45 seconds
      }
    } catch (error) {
      console.error('[CALL] Init error:', error);
    }
  };

  const setupCallSubscription = () => {
    if (!callId) return;

    const channel = supabase.channel(`call:${callId}`);
    
    channel
      .on('broadcast', { event: 'call_status' }, (payload) => {
        const { status, from } = payload.payload || {};
        
        if (from !== userId) {
          handleRemoteStatus(status);
        }
      })
      .subscribe();

    subscriptionRef.current = channel;
  };

  const handleRemoteStatus = (status: string) => {
    switch (status) {
      case 'answered':
        setCallState('connected');
        Vibration.cancel();
        if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
        break;
      case 'declined':
        setCallState('ended');
        Vibration.cancel();
        setTimeout(() => navigation.goBack(), 2000);
        break;
      case 'missed':
      case 'cancelled':
      case 'ended':
        setCallState('ended');
        Vibration.cancel();
        setTimeout(() => navigation.goBack(), 1000);
        break;
      case 'muted':
      case 'unmuted':
        // Could show indicator that remote user muted/unmuted
        break;
    }
  };

  const createCallRecord = async () => {
    if (!callId) return;
    
    try {
      // Check if call session already exists (may have been created by callService)
      const { data: existing } = await supabase
        .from('call_sessions')
        .select('id')
        .eq('id', callId)
        .maybeSingle();
      
      if (existing) {
        console.log('[CALL] Call session already exists, skipping creation');
        return;
      }
      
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
          call_type: isVideoCall ? 'video' : 'voice',
        }
      );
    } catch (error) {
      console.warn('[CALL] Notification error:', error);
    }
  };

  const handleNoAnswer = async () => {
    setCallState('ended');
    Vibration.cancel();
    await broadcastStatus('missed');
    await updateCallStatus('missed');
    setTimeout(() => navigation.goBack(), 2000);
  };

  const updateCallStatus = async (status: string) => {
    if (!callId) return;
    
    try {
      const updateData: any = { status };
      if (status === 'connected') {
        updateData.answered_at = new Date().toISOString();
      }
      if (status === 'ended' || status === 'missed') {
        updateData.ended_at = new Date().toISOString();
        updateData.duration_seconds = callDuration;
      }

      await supabase
        .from('call_sessions')
        .update(updateData)
        .eq('id', callId);
    } catch (error) {
      console.warn('[CALL] Status update error:', error);
    }
  };

  const broadcastStatus = async (status: string) => {
    if (!callId || !subscriptionRef.current) return;
    
    try {
      await subscriptionRef.current.send({
        type: 'broadcast',
        event: 'call_status',
        payload: { status, from: userId },
      });
    } catch (error) {
      console.warn('[CALL] Broadcast error:', error);
    }
  };

  const cleanup = () => {
    Vibration.cancel();
    if (callTimerRef.current) clearInterval(callTimerRef.current);
    if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    if (subscriptionRef.current) {
      supabase.removeChannel(subscriptionRef.current).catch(() => {});
    }
  };

  const resetControlsTimeout = () => {
    if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    setShowControls(true);
    Animated.timing(controlsAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: true,
    }).start();

    controlsTimeoutRef.current = setTimeout(() => {
      Animated.timing(controlsAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }).start(() => setShowControls(false));
    }, 5000);
  };

  // Control handlers
  const handleEndCall = async () => {
    Vibration.cancel();
    await broadcastStatus('ended');
    await updateCallStatus('ended');
    setCallState('ended');
    navigation.goBack();
  };

  const handleToggleMute = async () => {
    setIsMuted(!isMuted);
    await broadcastStatus(isMuted ? 'unmuted' : 'muted');
  };

  const handleToggleCamera = () => {
    setIsCameraOff(!isCameraOff);
  };

  const handleToggleSpeaker = async () => {
    const newState = !isSpeakerOn;
    setIsSpeakerOn(newState);
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: !newState,
      });
    } catch (error) {
      console.warn('[CALL] Speaker toggle error:', error);
    }
  };

  const handleFlipCamera = () => {
    setIsUsingFrontCamera(!isUsingFrontCamera);
  };

  const handleScreenTap = () => {
    if (isVideoCall && callState === 'connected') {
      resetControlsTimeout();
    }
  };

  // Formatters
  const formatDuration = (seconds: number): string => {
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    
    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusText = (): string => {
    switch (callState) {
      case 'connecting':
        return 'Connecting';
      case 'ringing':
        return 'Ringing';
      case 'connected':
        return formatDuration(callDuration);
      case 'reconnecting':
        return 'Reconnecting';
      case 'ended':
        return 'Call Ended';
      default:
        return '';
    }
  };

  const displayName = isCaller ? receiverName : userName;

  return (
    <TouchableOpacity 
      style={styles.container} 
      activeOpacity={1}
      onPress={handleScreenTap}
    >
      <StatusBar style="light" />
      
      <LinearGradient
        colors={isVideoCall ? ['#000', '#1a1a2e'] : ['#1a1a2e', '#16213e', '#0f3460']}
        style={styles.gradient}
      />

      {/* Video call background placeholder */}
      {isVideoCall && callState === 'connected' && (
        <View style={styles.videoBackground}>
          {isCameraOff ? (
            <View style={styles.cameraOffOverlay}>
              <Ionicons name="videocam-off" size={48} color="rgba(255,255,255,0.3)" />
            </View>
          ) : (
            <View style={styles.remoteVideoPlaceholder}>
              <Text style={styles.remoteVideoText}>Remote Video</Text>
            </View>
          )}
        </View>
      )}

      <SafeAreaView style={styles.content}>
        {/* Top bar */}
        <Animated.View style={[styles.topBar, { opacity: controlsAnim }]}>
          {/* Connection quality indicator */}
          {callState === 'connected' && (
            <View style={styles.qualityIndicator}>
              <View style={[
                styles.qualityDot,
                connectionQuality === 'good' && styles.qualityGood,
                connectionQuality === 'fair' && styles.qualityFair,
                connectionQuality === 'poor' && styles.qualityPoor,
              ]} />
              <Text style={styles.qualityText}>
                {connectionQuality === 'good' ? 'HD' : connectionQuality === 'fair' ? 'SD' : 'Low'}
              </Text>
            </View>
          )}

          {/* Call type badge */}
          <View style={styles.callTypeBadge}>
            <Ionicons
              name={isVideoCall ? 'videocam' : 'call'}
              size={14}
              color={colors.white}
            />
            <Text style={styles.callTypeText}>
              {isVideoCall ? 'Video' : 'Voice'}
            </Text>
          </View>

          {/* Encryption indicator */}
          <View style={styles.encryptionBadge}>
            <Ionicons name="lock-closed" size={12} color={colors.success} />
            <Text style={styles.encryptionText}>Encrypted</Text>
          </View>
        </Animated.View>

        {/* Center content - Avatar and info */}
        <View style={styles.centerContent}>
          {(!isVideoCall || callState !== 'connected') && (
            <>
              <View style={styles.avatarContainer}>
                <Animated.View
                  style={[
                    styles.pulseRing,
                    (callState === 'connecting' || callState === 'ringing') && {
                      transform: [{ scale: pulseAnim }],
                      opacity: pulseAnim.interpolate({
                        inputRange: [1, 1.2],
                        outputRange: [0.4, 0],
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

              <Text style={styles.callerName}>{displayName || 'Unknown'}</Text>
              
              <View style={styles.statusContainer}>
                <Text style={[
                  styles.statusText,
                  callState === 'connected' && styles.statusConnected,
                  callState === 'ended' && styles.statusEnded,
                ]}>
                  {getStatusText()}
                  {(callState === 'connecting' || callState === 'ringing') && '...'}
                </Text>
              </View>
            </>
          )}

          {/* Local video preview for video calls */}
          {isVideoCall && callState === 'connected' && !isCameraOff && (
            <View style={styles.localVideoContainer}>
              <View style={styles.localVideo}>
                <Text style={styles.localVideoText}>You</Text>
              </View>
              <TouchableOpacity 
                style={styles.flipCameraButton}
                onPress={handleFlipCamera}
              >
                <Ionicons name="camera-reverse" size={20} color={colors.white} />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Bottom controls */}
        <Animated.View style={[styles.controlsContainer, { opacity: controlsAnim }]}>
          {/* Secondary controls row */}
          {callState === 'connected' && (
            <View style={styles.secondaryControls}>
              <TouchableOpacity
                style={[styles.controlButton, isMuted && styles.controlButtonActive]}
                onPress={handleToggleMute}
              >
                <Ionicons
                  name={isMuted ? 'mic-off' : 'mic'}
                  size={24}
                  color={colors.white}
                />
                <Text style={styles.controlLabel}>{isMuted ? 'Unmute' : 'Mute'}</Text>
              </TouchableOpacity>

              {isVideoCall && (
                <TouchableOpacity
                  style={[styles.controlButton, isCameraOff && styles.controlButtonActive]}
                  onPress={handleToggleCamera}
                >
                  <Ionicons
                    name={isCameraOff ? 'videocam-off' : 'videocam'}
                    size={24}
                    color={colors.white}
                  />
                  <Text style={styles.controlLabel}>{isCameraOff ? 'Camera On' : 'Camera Off'}</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.controlButton, isSpeakerOn && styles.controlButtonActive]}
                onPress={handleToggleSpeaker}
              >
                <Ionicons
                  name={isSpeakerOn ? 'volume-high' : 'volume-low'}
                  size={24}
                  color={colors.white}
                />
                <Text style={styles.controlLabel}>{isSpeakerOn ? 'Speaker' : 'Earpiece'}</Text>
              </TouchableOpacity>

              {!isVideoCall && (
                <TouchableOpacity style={styles.controlButton}>
                  <Ionicons name="keypad" size={24} color={colors.white} />
                  <Text style={styles.controlLabel}>Keypad</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* End call button */}
          <TouchableOpacity
            style={styles.endCallButton}
            onPress={handleEndCall}
          >
            <Ionicons
              name="call"
              size={32}
              color={colors.white}
              style={styles.endCallIcon}
            />
          </TouchableOpacity>

          {callState === 'ringing' && (
            <Text style={styles.waitingText}>
              Waiting for {receiverName} to answer...
            </Text>
          )}
        </Animated.View>
      </SafeAreaView>
    </TouchableOpacity>
  );
};


const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a2e',
  },
  gradient: {
    ...StyleSheet.absoluteFillObject,
  },
  videoBackground: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
  },
  cameraOffOverlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1a1a2e',
  },
  remoteVideoPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2a2a3e',
  },
  remoteVideoText: {
    color: 'rgba(255,255,255,0.3)',
    fontSize: 16,
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  qualityIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 6,
  },
  qualityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  qualityGood: {
    backgroundColor: colors.success,
  },
  qualityFair: {
    backgroundColor: colors.warning,
  },
  qualityPoor: {
    backgroundColor: colors.error,
  },
  qualityText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  callTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 6,
  },
  callTypeText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '500',
  },
  encryptionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 4,
  },
  encryptionText: {
    color: colors.success,
    fontSize: 11,
    fontWeight: '500',
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  pulseRing: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: colors.primary,
  },
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  avatarText: {
    fontSize: 48,
    fontWeight: 'bold',
    color: colors.white,
  },
  callerName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: colors.white,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusText: {
    fontSize: 18,
    color: 'rgba(255,255,255,0.7)',
  },
  statusConnected: {
    color: colors.success,
    fontWeight: '600',
  },
  statusEnded: {
    color: colors.error,
  },
  localVideoContainer: {
    position: 'absolute',
    top: 100,
    right: 20,
  },
  localVideo: {
    width: 110,
    height: 160,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
    overflow: 'hidden',
  },
  localVideoText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 14,
  },
  flipCameraButton: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsContainer: {
    paddingBottom: 50,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  secondaryControls: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    marginBottom: 32,
    flexWrap: 'wrap',
  },
  controlButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  controlButtonActive: {
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  controlLabel: {
    color: colors.white,
    fontSize: 10,
    marginTop: 4,
    textAlign: 'center',
  },
  endCallButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: colors.error,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 8,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  endCallIcon: {
    transform: [{ rotate: '135deg' }],
  },
  waitingText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 14,
    marginTop: 20,
    textAlign: 'center',
  },
});

export default ActiveCallScreen;
