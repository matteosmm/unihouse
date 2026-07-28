/**
 * In-App Notification Toast
 * 
 * Shows a popup toast when notifications arrive while the app is in foreground.
 * This works even in Expo Go where push notifications don't show popups.
 */

import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Dimensions,
  Vibration,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '../theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface ToastNotification {
  id: string;
  title: string;
  body: string;
  type?: string;
  data?: any;
}

interface InAppNotificationToastProps {
  notification: ToastNotification | null;
  onDismiss: () => void;
  onPress?: (notification: ToastNotification) => void;
}

export const InAppNotificationToast = ({
  notification,
  onDismiss,
  onPress,
}: InAppNotificationToastProps) => {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(-150)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (notification) {
      setVisible(true);
      // Vibrate briefly
      Vibration.vibrate(100);
      
      // Animate in
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          useNativeDriver: true,
          tension: 50,
          friction: 8,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();

      // Auto dismiss after 4 seconds
      const timer = setTimeout(() => {
        dismissToast();
      }, 4000);

      return () => clearTimeout(timer);
    }
  }, [notification]);

  const dismissToast = () => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -150,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setVisible(false);
      onDismiss();
    });
  };

  const handlePress = () => {
    if (notification && onPress) {
      onPress(notification);
    }
    dismissToast();
  };

  const getIcon = () => {
    const type = notification?.type || notification?.data?.type;
    switch (type) {
      case 'message':
      case 'chat':
        return 'chatbubble';
      case 'incoming_call':
      case 'call':
        return 'call';
      case 'booking':
        return 'calendar';
      case 'payment':
      case 'approval':
        return 'card';
      case 'listing':
        return 'home';
      case 'marketplace':
        return 'cart';
      default:
        return 'notifications';
    }
  };

  const getIconColor = () => {
    const type = notification?.type || notification?.data?.type;
    switch (type) {
      case 'incoming_call':
      case 'call':
        return colors.success;
      case 'approval':
        return colors.success;
      case 'rejection':
        return colors.error;
      default:
        return colors.primary;
    }
  };

  if (!visible || !notification) return null;

  return (
    <Animated.View
      style={[
        styles.container,
        {
          top: insets.top + 10,
          transform: [{ translateY }],
          opacity,
        },
      ]}
    >
      <TouchableOpacity
        style={styles.toast}
        onPress={handlePress}
        activeOpacity={0.9}
      >
        <View style={[styles.iconContainer, { backgroundColor: getIconColor() }]}>
          <Ionicons name={getIcon() as any} size={20} color={colors.white} />
        </View>
        
        <View style={styles.content}>
          <Text style={styles.title} numberOfLines={1}>
            {notification.title}
          </Text>
          <Text style={styles.body} numberOfLines={2}>
            {notification.body}
          </Text>
        </View>

        <TouchableOpacity style={styles.closeButton} onPress={dismissToast}>
          <Ionicons name="close" size={18} color={colors.gray} />
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    zIndex: 9999,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 1,
    borderColor: colors.borderGray,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  content: {
    flex: 1,
  },
  title: {
    fontSize: typography.base,
    fontWeight: '600',
    color: colors.black,
    marginBottom: 2,
  },
  body: {
    fontSize: typography.sm,
    color: colors.gray,
    lineHeight: 18,
  },
  closeButton: {
    padding: spacing.xs,
    marginLeft: spacing.sm,
  },
});

export default InAppNotificationToast;
