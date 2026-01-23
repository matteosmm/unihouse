/**
 * ZegoCallScreen - Real Audio/Video Calls with ZegoCloud
 * 
 * Uses ZegoCloud Express SDK for actual audio/video streaming.
 * Falls back to ActiveCallScreen UI if SDK not available.
 */

import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
  PermissionsAndroid,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../theme';
import { ZEGO_CONFIG } from '../services/videoCallService';
import { supabase } from '../config/supabase';

// Try to import ZegoExpressEngine
let ZegoExpressEngine: any = null;
let ZegoScenario: any = null;
let zegoAvailable = false;

try {
  const zegoModule = require('zego-express-engine-reactnative');
  ZegoExpressEngine = zegoModule.default;
  ZegoScenario = zegoModule.ZegoScenario;
  zegoAvailable = true;
  console.log('[ZEGO] Express SDK loaded successfully');
} catch (e) {
  console.log('[ZEGO] Express SDK not available - native build required');
  zegoAvailable = false;
}

interface ZegoCallScreenProps {
  route: any;
  navigation: any;
}

export const ZegoCallScreen = ({ route, navigation }: ZegoCallScreenProps) => {
  const {
    callId,
    channelId,
    userId,
    userName,
    receiverId,
    receiverName,
    isVideoCall = false,
    isCaller = true,
    isAnswering = false,
  } = route.params || {};

  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(isVideoCall);
  const [callDuration, setCallDuration] = useState(0);
  const [connectionStatus, setConnectionStatus] = useState('Connecting...');
  
  const engineRef = useRef<any>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Request permissions
  const requestPermissions = async () => {
    if (Platform.OS === 'android') {
      try {
        const grants = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          PermissionsAndroid.PERMISSIONS.CAMERA,
        ]);
        
        const audioGranted = grants[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === 'granted';
        const cameraGranted = grants[PermissionsAndroid.PERMISSIONS.CAMERA] === 'granted';
        
        if (!audioGranted) {
          Alert.alert('Permission Required', 'Microphone permission is required for calls');
          return false;
        }
        return true;
      } catch (err) {
        console.warn('[ZEGO] Permission error:', err);
        return false;
      }
    }
    return true;
  };

  // Initialize ZegoCloud
  const initializeZego = async () => {
    // Check if ZegoCloud SDK is available (requires native build)
    if (!zegoAvailable || !ZegoExpressEngine) {
      console.log('[ZEGO] SDK not available, redirecting to ActiveCallScreen');
      // Immediately redirect to ActiveCallScreen which has the call UI
      // Pass callAlreadySetup flag so ActiveCallScreen doesn't duplicate session/notification
      navigation.replace('ActiveCall', { 
        ...route.params,
        callAlreadySetup: isCaller, // If caller, call session was already created in callService
      });
      return;
    }

    const hasPermissions = await requestPermissions();
    if (!hasPermissions) {
      navigation.goBack();
      return;
    }

    try {
      setConnectionStatus('Initializing...');
      
      // Create engine instance
      const profile = {
        appID: ZEGO_CONFIG.appID,
        appSign: ZEGO_CONFIG.appSign,
        scenario: ZegoScenario?.Communication || 0,
      };
      
      engineRef.current = await ZegoExpressEngine.createEngineWithProfile(profile);
      
      // Set up event handlers
      engineRef.current.on('roomStateUpdate', (roomID: string, state: number, errorCode: number) => {
        console.log('[ZEGO] Room state:', state, 'error:', errorCode);
        if (state === 2) { // Connected
          setIsConnected(true);
          setConnectionStatus('Connected');
          startCallTimer();
        } else if (state === 0) { // Disconnected
          setConnectionStatus('Disconnected');
        }
      });

      engineRef.current.on('roomUserUpdate', (roomID: string, updateType: number, userList: any[]) => {
        console.log('[ZEGO] User update:', updateType, userList);
        if (updateType === 1 && userList.length > 0) {
          // User joined
          setConnectionStatus('Connected');
        }
      });

      engineRef.current.on('roomStreamUpdate', (roomID: string, updateType: number, streamList: any[]) => {
        console.log('[ZEGO] Stream update:', updateType, streamList);
        // Handle remote stream
        if (updateType === 0 && streamList.length > 0) {
          // Start playing remote stream
          streamList.forEach((stream: any) => {
            engineRef.current?.startPlayingStream(stream.streamID);
          });
        }
      });

      // Generate room ID from call ID
      const roomID = (callId || channelId || `room_${Date.now()}`).replace(/[^a-zA-Z0-9]/g, '').substring(0, 64);
      const zegoUserID = (userId || `user_${Date.now()}`).replace(/[^a-zA-Z0-9]/g, '').substring(0, 64);
      const zegoUserName = userName || 'User';

      console.log('[ZEGO] Joining room:', roomID, 'as user:', zegoUserID);
      setConnectionStatus('Joining room...');

      // Login to room
      await engineRef.current.loginRoom(roomID, {
        userID: zegoUserID,
        userName: zegoUserName,
      });

      // Start publishing local stream
      const streamID = `${roomID}_${zegoUserID}_stream`;
      await engineRef.current.startPublishingStream(streamID);
      
      // Enable audio
      await engineRef.current.muteMicrophone(false);
      await engineRef.current.enableSpeaker(isSpeakerOn);

      if (isVideoCall) {
        await engineRef.current.enableCamera(true);
      }

      setConnectionStatus('Waiting for other party...');
      
    } catch (error) {
      console.error('[ZEGO] Init error:', error);
      setConnectionStatus('Connection failed');
      // Fallback to ActiveCallScreen
      setTimeout(() => {
        navigation.replace('ActiveCall', route.params);
      }, 2000);
    }
  };

  // Start call timer
  const startCallTimer = () => {
    timerRef.current = setInterval(() => {
      setCallDuration(prev => prev + 1);
    }, 1000);
  };

  // Format duration
  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Toggle mute
  const toggleMute = async () => {
    if (engineRef.current) {
      const newMuted = !isMuted;
      await engineRef.current.muteMicrophone(newMuted);
      setIsMuted(newMuted);
    }
  };

  // Toggle speaker
  const toggleSpeaker = async () => {
    if (engineRef.current) {
      const newSpeaker = !isSpeakerOn;
      await engineRef.current.enableSpeaker(newSpeaker);
      setIsSpeakerOn(newSpeaker);
    }
  };

  // End call
  const endCall = async () => {
    try {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }

      if (engineRef.current) {
        await engineRef.current.stopPublishingStream();
        await engineRef.current.logoutRoom();
        await ZegoExpressEngine.destroyEngine();
        engineRef.current = null;
      }

      // Update call status in database
      if (callId) {
        await supabase
          .from('call_sessions')
          .update({
            status: 'ended',
            ended_at: new Date().toISOString(),
            duration_seconds: callDuration,
          })
          .eq('id', callId);

        // Broadcast call ended
        const channel = supabase.channel(`call:${callId}`);
        await channel.send({
          type: 'broadcast',
          event: 'call_status',
          payload: { status: 'ended', from: userId },
        });
      }
    } catch (error) {
      console.warn('[ZEGO] End call error:', error);
    }

    navigation.goBack();
  };

  // Initialize on mount
  useEffect(() => {
    initializeZego();

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
      if (engineRef.current) {
        engineRef.current.stopPublishingStream().catch(() => {});
        engineRef.current.logoutRoom().catch(() => {});
        ZegoExpressEngine?.destroyEngine().catch(() => {});
      }
    };
  }, []);

  const displayName = isCaller ? receiverName : userName;

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      
      <LinearGradient
        colors={['#1a1a2e', '#16213e', '#0f3460']}
        style={styles.gradient}
      />

      <SafeAreaView style={styles.content}>
        {/* Top bar */}
        <View style={styles.topBar}>
          <View style={styles.callTypeBadge}>
            <Ionicons
              name={isVideoCall ? 'videocam' : 'call'}
              size={14}
              color={colors.white}
            />
            <Text style={styles.callTypeText}>
              {isVideoCall ? 'Video' : 'Voice'} Call
            </Text>
          </View>
          
          <View style={styles.encryptionBadge}>
            <Ionicons name="lock-closed" size={12} color={colors.success} />
            <Text style={styles.encryptionText}>Encrypted</Text>
          </View>
        </View>

        {/* Center content */}
        <View style={styles.centerContent}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {displayName?.charAt(0)?.toUpperCase() || '?'}
            </Text>
          </View>
          
          <Text style={styles.callerName}>{displayName || 'Unknown'}</Text>
          
          <Text style={[
            styles.statusText,
            isConnected && styles.statusConnected,
          ]}>
            {isConnected ? formatDuration(callDuration) : connectionStatus}
          </Text>
        </View>

        {/* Controls */}
        <View style={styles.controlsContainer}>
          <View style={styles.controlsRow}>
            <TouchableOpacity
              style={[styles.controlButton, isMuted && styles.controlButtonActive]}
              onPress={toggleMute}
            >
              <Ionicons
                name={isMuted ? 'mic-off' : 'mic'}
                size={24}
                color={colors.white}
              />
              <Text style={styles.controlLabel}>{isMuted ? 'Unmute' : 'Mute'}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.controlButton, isSpeakerOn && styles.controlButtonActive]}
              onPress={toggleSpeaker}
            >
              <Ionicons
                name={isSpeakerOn ? 'volume-high' : 'volume-low'}
                size={24}
                color={colors.white}
              />
              <Text style={styles.controlLabel}>{isSpeakerOn ? 'Speaker' : 'Earpiece'}</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity style={styles.endCallButton} onPress={endCall}>
            <Ionicons
              name="call"
              size={32}
              color={colors.white}
              style={styles.endCallIcon}
            />
          </TouchableOpacity>
        </View>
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
  content: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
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
  avatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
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
    marginBottom: 8,
  },
  statusText: {
    fontSize: 18,
    color: 'rgba(255,255,255,0.7)',
  },
  statusConnected: {
    color: colors.success,
    fontWeight: '600',
  },
  controlsContainer: {
    paddingBottom: 50,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 40,
    marginBottom: 32,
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
  },
  endCallButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endCallIcon: {
    transform: [{ rotate: '135deg' }],
  },
});

export default ZegoCallScreen;
