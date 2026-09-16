/**
 * Call Overlay Component
 * 
 * Shows a floating indicator when there's an active call
 * Allows users to return to the call screen
 */

import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  useWindowDimensions,
  PanResponder,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';

interface CallOverlayProps {
  isVisible: boolean;
  callType: 'voice' | 'video';
  callerName: string;
  duration: number;
  onPress: () => void;
  onEndCall: () => void;
}

export const CallOverlay = ({
  isVisible,
  callType,
  callerName,
  duration,
  onPress,
  onEndCall,
}: CallOverlayProps) => {
  const { width } = useWindowDimensions();
  const screenWidth = useRef(width);
  screenWidth.current = width;
  const translateY = useRef(new Animated.Value(-100)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.8)).current;

  // Pan responder for dragging
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (_, gestureState) => {
        translateX.setValue(gestureState.dx);
      },
      onPanResponderRelease: (_, gestureState) => {
        // Snap to edges
        const snapToRight = gestureState.moveX > screenWidth.current / 2;
        Animated.spring(translateX, {
          toValue: snapToRight ? Math.max(0, screenWidth.current - 180) : 0,
          useNativeDriver: true,
          friction: 7,
        }).start();
      },
    })
  ).current;

  useEffect(() => {
    if (isVisible) {
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          useNativeDriver: true,
          friction: 8,
        }),
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: true,
          friction: 8,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: -100,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 0.8,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [isVisible]);

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (!isVisible) return null;

  return (
    <Animated.View
      style={[
        styles.container,
        {
          transform: [
            { translateY },
            { translateX },
            { scale },
          ],
        },
      ]}
      {...panResponder.panHandlers}
    >
      <TouchableOpacity
        style={styles.content}
        onPress={onPress}
        activeOpacity={0.9}
      >
        {/* Pulsing indicator */}
        <View style={styles.pulseContainer}>
          <View style={styles.pulse} />
          <View style={styles.iconContainer}>
            <Ionicons
              name={callType === 'video' ? 'videocam' : 'call'}
              size={16}
              color={colors.white}
            />
          </View>
        </View>

        {/* Call info */}
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {callerName}
          </Text>
          <Text style={styles.duration}>{formatDuration(duration)}</Text>
        </View>

        {/* End call button */}
        <TouchableOpacity
          style={styles.endButton}
          onPress={onEndCall}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="call" size={16} color={colors.white} style={styles.endIcon} />
        </TouchableOpacity>
      </TouchableOpacity>

      {/* Tap to return hint */}
      <Text style={styles.hint}>Tap to return to call</Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 50,
    left: 16,
    zIndex: 9999,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.success,
    borderRadius: 24,
    paddingVertical: 8,
    paddingHorizontal: 12,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  pulseContainer: {
    position: 'relative',
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulse: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  iconContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    minWidth: 80,
  },
  name: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '600',
  },
  duration: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 11,
  },
  endButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  endIcon: {
    transform: [{ rotate: '135deg' }],
  },
  hint: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 4,
  },
});

export default CallOverlay;
