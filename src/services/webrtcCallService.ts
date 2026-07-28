/**
 * WebRTC Call Service
 * 
 * Handles real-time audio/video communication using WebRTC
 * This uses Supabase Realtime for signaling (exchanging SDP offers/answers and ICE candidates)
 * 
 * For production, consider using:
 * - ZegoCloud (easiest): npm install @zegocloud/zego-uikit-prebuilt-call-rn
 * - Agora: npm install react-native-agora
 * - Daily.co: npm install @daily-co/react-native-daily-js
 * 
 * This implementation provides basic WebRTC audio calling using Supabase as signaling server.
 */

import { supabase } from '../config/supabase';
import { Platform } from 'react-native';

// WebRTC configuration with public STUN/TURN servers
const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    // Free TURN server (for NAT traversal) - replace with your own for production
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ],
  iceCandidatePoolSize: 10,
};

// Call state
interface CallState {
  peerConnection: RTCPeerConnection | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  callId: string | null;
  isCaller: boolean;
  channel: any;
}

let callState: CallState = {
  peerConnection: null,
  localStream: null,
  remoteStream: null,
  callId: null,
  isCaller: false,
  channel: null,
};

// Callbacks
let onRemoteStreamCallback: ((stream: MediaStream) => void) | null = null;
let onCallEndedCallback: (() => void) | null = null;
let onConnectionStateCallback: ((state: string) => void) | null = null;

/**
 * Initialize WebRTC for a call
 */
export const initializeWebRTC = async (
  callId: string,
  isCaller: boolean,
  isVideo: boolean = false,
  callbacks: {
    onRemoteStream?: (stream: MediaStream) => void;
    onCallEnded?: () => void;
    onConnectionState?: (state: string) => void;
  } = {}
): Promise<boolean> => {
  try {
    console.log('[WEBRTC] Initializing WebRTC, callId:', callId, 'isCaller:', isCaller);
    
    // Store callbacks
    onRemoteStreamCallback = callbacks.onRemoteStream || null;
    onCallEndedCallback = callbacks.onCallEnded || null;
    onConnectionStateCallback = callbacks.onConnectionState || null;

    // Clean up any existing connection
    await cleanupWebRTC();

    callState.callId = callId;
    callState.isCaller = isCaller;

    // Create peer connection
    callState.peerConnection = new RTCPeerConnection(RTC_CONFIG);
    
    // Set up event handlers
    setupPeerConnectionHandlers();

    // Get local media stream (audio only for voice calls, audio+video for video calls)
    try {
      const constraints: MediaStreamConstraints = {
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: isVideo ? {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        } : false,
      };

      callState.localStream = await navigator.mediaDevices.getUserMedia(constraints);
      console.log('[WEBRTC] Got local stream with', callState.localStream.getTracks().length, 'tracks');

      // Add tracks to peer connection
      callState.localStream.getTracks().forEach(track => {
        if (callState.peerConnection && callState.localStream) {
          callState.peerConnection.addTrack(track, callState.localStream);
          console.log('[WEBRTC] Added track:', track.kind);
        }
      });
    } catch (mediaError) {
      console.error('[WEBRTC] Failed to get media:', mediaError);
      // Continue without local media for testing
    }

    // Set up signaling channel
    await setupSignalingChannel(callId);

    // If caller, create and send offer
    if (isCaller) {
      await createAndSendOffer();
    }

    return true;
  } catch (error) {
    console.error('[WEBRTC] Initialization error:', error);
    return false;
  }
};

/**
 * Set up peer connection event handlers
 */
const setupPeerConnectionHandlers = () => {
  if (!callState.peerConnection) return;

  // Handle ICE candidates
  callState.peerConnection.onicecandidate = (event) => {
    if (event.candidate) {
      console.log('[WEBRTC] New ICE candidate');
      sendSignalingMessage({
        type: 'ice-candidate',
        candidate: event.candidate.toJSON(),
      });
    }
  };

  // Handle connection state changes
  callState.peerConnection.onconnectionstatechange = () => {
    const state = callState.peerConnection?.connectionState || 'unknown';
    console.log('[WEBRTC] Connection state:', state);
    
    if (onConnectionStateCallback) {
      onConnectionStateCallback(state);
    }

    if (state === 'disconnected' || state === 'failed' || state === 'closed') {
      if (onCallEndedCallback) {
        onCallEndedCallback();
      }
    }
  };

  // Handle ICE connection state
  callState.peerConnection.oniceconnectionstatechange = () => {
    console.log('[WEBRTC] ICE connection state:', callState.peerConnection?.iceConnectionState);
  };

  // Handle remote tracks
  callState.peerConnection.ontrack = (event) => {
    console.log('[WEBRTC] Received remote track:', event.track.kind);
    
    if (event.streams && event.streams[0]) {
      callState.remoteStream = event.streams[0];
      
      if (onRemoteStreamCallback) {
        onRemoteStreamCallback(event.streams[0]);
      }
    }
  };
};

/**
 * Set up Supabase Realtime channel for signaling
 */
const setupSignalingChannel = async (callId: string) => {
  console.log('[WEBRTC] Setting up signaling channel for:', callId);
  
  const channel = supabase.channel(`webrtc:${callId}`);
  
  channel
    .on('broadcast', { event: 'signaling' }, async (payload) => {
      console.log('[WEBRTC] Received signaling message:', payload.payload?.type);
      await handleSignalingMessage(payload.payload);
    })
    .subscribe((status) => {
      console.log('[WEBRTC] Signaling channel status:', status);
    });

  callState.channel = channel;
};

/**
 * Send signaling message via Supabase Realtime
 */
const sendSignalingMessage = async (message: any) => {
  if (!callState.channel || !callState.callId) return;

  try {
    await callState.channel.send({
      type: 'broadcast',
      event: 'signaling',
      payload: message,
    });
  } catch (error) {
    console.error('[WEBRTC] Failed to send signaling message:', error);
  }
};

/**
 * Handle incoming signaling messages
 */
const handleSignalingMessage = async (message: any) => {
  if (!callState.peerConnection || !message) return;

  try {
    switch (message.type) {
      case 'offer':
        console.log('[WEBRTC] Received offer');
        await callState.peerConnection.setRemoteDescription(
          new RTCSessionDescription(message.sdp)
        );
        
        // Create and send answer
        const answer = await callState.peerConnection.createAnswer();
        await callState.peerConnection.setLocalDescription(answer);
        
        sendSignalingMessage({
          type: 'answer',
          sdp: answer,
        });
        break;

      case 'answer':
        console.log('[WEBRTC] Received answer');
        await callState.peerConnection.setRemoteDescription(
          new RTCSessionDescription(message.sdp)
        );
        break;

      case 'ice-candidate':
        console.log('[WEBRTC] Received ICE candidate');
        if (message.candidate) {
          await callState.peerConnection.addIceCandidate(
            new RTCIceCandidate(message.candidate)
          );
        }
        break;

      case 'hangup':
        console.log('[WEBRTC] Received hangup');
        if (onCallEndedCallback) {
          onCallEndedCallback();
        }
        await cleanupWebRTC();
        break;
    }
  } catch (error) {
    console.error('[WEBRTC] Error handling signaling message:', error);
  }
};

/**
 * Create and send SDP offer (caller only)
 */
const createAndSendOffer = async () => {
  if (!callState.peerConnection) return;

  try {
    console.log('[WEBRTC] Creating offer...');
    
    const offer = await callState.peerConnection.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: true,
    });
    
    await callState.peerConnection.setLocalDescription(offer);
    
    console.log('[WEBRTC] Sending offer...');
    sendSignalingMessage({
      type: 'offer',
      sdp: offer,
    });
  } catch (error) {
    console.error('[WEBRTC] Error creating offer:', error);
  }
};

/**
 * Toggle mute
 */
export const toggleMute = (muted: boolean): boolean => {
  if (callState.localStream) {
    callState.localStream.getAudioTracks().forEach(track => {
      track.enabled = !muted;
    });
    console.log('[WEBRTC] Mute:', muted);
    return true;
  }
  return false;
};

/**
 * Toggle camera (for video calls)
 */
export const toggleCamera = (off: boolean): boolean => {
  if (callState.localStream) {
    callState.localStream.getVideoTracks().forEach(track => {
      track.enabled = !off;
    });
    console.log('[WEBRTC] Camera off:', off);
    return true;
  }
  return false;
};

/**
 * Toggle speaker (handled at OS level, this is a placeholder)
 */
export const toggleSpeaker = async (speakerOn: boolean): Promise<boolean> => {
  // Speaker control is typically handled by the Audio API
  // This would need native module integration for full control
  console.log('[WEBRTC] Speaker:', speakerOn);
  return true;
};

/**
 * End the call
 */
export const endWebRTCCall = async () => {
  console.log('[WEBRTC] Ending call...');
  
  // Send hangup signal
  sendSignalingMessage({ type: 'hangup' });
  
  // Clean up
  await cleanupWebRTC();
};

/**
 * Clean up WebRTC resources
 */
export const cleanupWebRTC = async () => {
  console.log('[WEBRTC] Cleaning up...');

  // Stop local tracks
  if (callState.localStream) {
    callState.localStream.getTracks().forEach(track => {
      track.stop();
    });
    callState.localStream = null;
  }

  // Close peer connection
  if (callState.peerConnection) {
    callState.peerConnection.close();
    callState.peerConnection = null;
  }

  // Remove signaling channel
  if (callState.channel) {
    await supabase.removeChannel(callState.channel).catch(() => {});
    callState.channel = null;
  }

  // Reset state
  callState.remoteStream = null;
  callState.callId = null;
  callState.isCaller = false;

  // Clear callbacks
  onRemoteStreamCallback = null;
  onCallEndedCallback = null;
  onConnectionStateCallback = null;
};

/**
 * Get local stream
 */
export const getLocalStream = (): MediaStream | null => {
  return callState.localStream;
};

/**
 * Get remote stream
 */
export const getRemoteStream = (): MediaStream | null => {
  return callState.remoteStream;
};

/**
 * Check if WebRTC is supported
 */
export const isWebRTCSupported = (): boolean => {
  return typeof RTCPeerConnection !== 'undefined';
};

export default {
  initializeWebRTC,
  toggleMute,
  toggleCamera,
  toggleSpeaker,
  endWebRTCCall,
  cleanupWebRTC,
  getLocalStream,
  getRemoteStream,
  isWebRTCSupported,
};
