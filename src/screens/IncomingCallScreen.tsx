/**
 * Incoming Call Screen
 * 
 * Full-screen incoming call UI with answer/decline options
 * Similar to native phone call experience
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Vibration,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../theme';
import { supabase } from '../config/supabase';
import { useAuth } from '../context/AuthContext';
import { dismissIncomingCall } from '../services/incomingCallService';

interface IncomingCallScreenProps {
  route: any;
  navigation: any;
}

export const IncomingCallScreen = ({ route, navigation }: IncomingCallScreenProps) => {
  const {
    callId,
    channelId,
    callerId,
    callerName,
    callType = 'voice',
    chatId,
  } = route.params || {};

  const { user } = useAuth();
  const [isProcessing, setIsProcessing] = useState(false);
  const callChannelRef = useRef<any>(null);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Animations
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Start vibration pattern
    Vibration.vibrate([0, 1000, 500, 1000], true);

    // Pulse animation for avatar
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.3,
          duration: 1000,
          easing: Easing.ease,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          easing: Easing.ease,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();

    // Slide up animation for buttons
    Animated.timing(slideAnim, {
      toValue: 1,
      duration: 500,
      delay: 200,
      easing: Easing.out(Easing.back(1.5)),
      useNativeDriver: true,
    }).start();

    // Fade in animation
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();

    // Subscribe to call status changes
    const channel = supabase.channel(`call:${callId}`);
    channel
      .on('broadcast', { event: 'call_status' }, (payload) => {
        const { status } = payload.payload || {};
        if (status === 'ended' || status === 'cancelled' || status === 'declined' || status === 'missed') {
          Vibration.cancel();
          dismissIncomingCall();
          navigation.goBack();
        }
      })
      .subscribe();

    callChannelRef.current = channel;

    const scheduleMissedTimeout = async () => {
      const maxRingDurationMs = 45 * 1000;
      let remainingMs = maxRingDurationMs;

      try {
        const { data } = await supabase
          .from('call_sessions')
          .select('started_at,status')
          .eq('id', callId)
          .maybeSingle();

        if (data?.status && data.status !== 'ringing') {
          Vibration.cancel();
          dismissIncomingCall();
          navigation.goBack();
          return;
        }

        if (data?.started_at) {
          const elapsedMs = Date.now() - new Date(data.started_at).getTime();
          remainingMs = Math.max(0, maxRingDurationMs - elapsedMs);
        }
      } catch (error) {
        console.warn('[CALL] Timeout pre-check error:', error);
      }

      if (remainingMs === 0) {
        await broadcastStatus('missed');
        await updateCallStatus('missed');
        Vibration.cancel();
        dismissIncomingCall();
        navigation.goBack();
        return;
      }

      ringTimeoutRef.current = setTimeout(async () => {
        await broadcastStatus('missed');
        await updateCallStatus('missed');
        Vibration.cancel();
        dismissIncomingCall();
        navigation.goBack();
      }, remainingMs);
    };

    scheduleMissedTimeout();

    return () => {
      Vibration.cancel();
      pulse.stop();
      if (ringTimeoutRef.current) {
        clearTimeout(ringTimeoutRef.current);
      }
      dismissIncomingCall();
      callChannelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [callId]);

  const broadcastStatus = async (status: string) => {
    if (!callId || !callChannelRef.current) return;
    try {
      await callChannelRef.current.send({
        type: 'broadcast',
        event: 'call_status',
        payload: { status, from: user?.id },
      });
    } catch (error) {
      console.warn('[CALL] Broadcast error:', error);
    }
  };

  const updateCallStatus = async (status: string) => {
    if (!callId) return;
    try {
      await supabase
        .from('call_sessions')
        .update({
          status,
          ended_at: status === 'declined' || status === 'missed' ? new Date().toISOString() : undefined,
        })
        .eq('id', callId);
    } catch (error) {
      console.warn('[CALL] Status update error:', error);
    }
  };

  const handleAnswer = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
    Vibration.cancel();
    dismissIncomingCall();
    
    await broadcastStatus('answered');
    await updateCallStatus('connected');
    
    // Navigate to ZegoCall screen for real audio/video
    navigation.replace('ZegoCall', {
      callId,
      channelId: channelId || callId,
      chatId,
      userId: user?.id,
      userName: user?.full_name || 'You',
      receiverId: callerId,
      receiverName: callerName,
      isVideoCall: callType === 'video',
      isCaller: false,
      isAnswering: true,
    });
  };

  const handleDecline = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    if (ringTimeoutRef.current) clearTimeout(ringTimeoutRef.current);
    Vibration.cancel();
    dismissIncomingCall();
    
    await broadcastStatus('declined');
    await updateCallStatus('declined');
    navigation.goBack();
  };

  const isVideoCall = callType === 'video';

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      
      <LinearGradient
        colors={['#1a1a2e', '#16213e', '#0f3460']}
        style={styles.gradient}
      />

      {/* Animated background circles */}
      <View style={styles.backgroundCircles}>
        <Animated.View
          style={[
            styles.circle,
            styles.circle1,
            {
              transform: [{ scale: pulseAnim }],
              opacity: pulseAnim.interpolate({
                inputRange: [1, 1.3],
                outputRange: [0.3, 0],
              }),
            },
          ]}
        />
        <Animated.View
          style={[
            styles.circle,
            styles.circle2,
            {
              transform: [
                {
                  scale: pulseAnim.interpolate({
                    inputRange: [1, 1.3],
                    outputRange: [1.1, 1.5],
                  }),
                },
              ],
              opacity: pulseAnim.interpolate({
                inputRange: [1, 1.3],
                outputRange: [0.2, 0],
              }),
            },
          ]}
        />
      </View>

      <SafeAreaView style={styles.content}>
        {/* Call type indicator */}
        <Animated.View style={[styles.callTypeContainer, { opacity: fadeAnim }]}>
          <Ionicons
            name={isVideoCall ? 'videocam' : 'call'}
            size={20}
            color={colors.white}
          />
          <Text style={styles.callTypeText}>
            Incoming {isVideoCall ? 'Video' : 'Voice'} Call
          </Text>
        </Animated.View>

        {/* Caller info */}
        <Animated.View style={[styles.callerInfo, { opacity: fadeAnim }]}>
          <View style={styles.avatarContainer}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {callerName?.charAt(0)?.toUpperCase() || '?'}
              </Text>
            </View>
          </View>
          <Text style={styles.callerName}>{callerName || 'Unknown'}</Text>
          <Text style={styles.callingText}>is calling you...</Text>
        </Animated.View>

        {/* Action buttons */}
        <Animated.View
          style={[
            styles.actionsContainer,
            {
              transform: [
                {
                  translateY: slideAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [100, 0],
                  }),
                },
              ],
              opacity: slideAnim,
            },
          ]}
        >
          <View style={styles.actionWrapper}>
            <TouchableOpacity
              style={[styles.actionButton, styles.declineButton]}
              onPress={handleDecline}
              activeOpacity={0.8}
              disabled={isProcessing}
            >
              <Ionicons name="close" size={36} color={colors.white} />
            </TouchableOpacity>
            <Text style={styles.actionLabel}>Decline</Text>
          </View>

          <View style={styles.actionWrapper}>
            <TouchableOpacity
              style={[styles.actionButton, styles.answerButton]}
              onPress={handleAnswer}
              activeOpacity={0.8}
              disabled={isProcessing}
            >
              <Ionicons
                name={isVideoCall ? 'videocam' : 'call'}
                size={36}
                color={colors.white}
              />
            </TouchableOpacity>
            <Text style={styles.actionLabel}>
              {isVideoCall ? 'Answer Video' : 'Answer'}
            </Text>
          </View>
        </Animated.View>

        <Animated.Text style={[styles.swipeHint, { opacity: fadeAnim }]}>
          Tap to answer or decline
        </Animated.Text>
      </SafeAreaView>
    </View>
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
  backgroundCircles: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  circle1: {
    width: 200,
    height: 200,
  },
  circle2: {
    width: 280,
    height: 280,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 60,
  },
  callTypeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 8,
  },
  callTypeText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '500',
  },
  callerInfo: {
    alignItems: 'center',
  },
  avatarContainer: {
    marginBottom: 24,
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
    fontSize: 32,
    fontWeight: 'bold',
    color: colors.white,
    marginBottom: 8,
  },
  callingText: {
    fontSize: 18,
    color: 'rgba(255,255,255,0.7)',
  },
  actionsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 80,
  },
  actionWrapper: {
    alignItems: 'center',
  },
  actionButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  declineButton: {
    backgroundColor: colors.error,
  },
  answerButton: {
    backgroundColor: colors.success,
  },
  actionLabel: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '500',
  },
  swipeHint: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 14,
  },
});

export default IncomingCallScreen;
