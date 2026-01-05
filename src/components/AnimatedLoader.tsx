import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing, StyleProp, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing, typography, gradients } from '../theme';
import { useTheme } from '../context/ThemeContext';

export type AnimatedLoaderVariant = 'standalone' | 'inline' | 'overlay';

interface AnimatedLoaderProps {
  message?: string;
  size?: number;
  variant?: AnimatedLoaderVariant;
  icon?: keyof typeof Ionicons.glyphMap | string;
  style?: StyleProp<ViewStyle>;
}

export const AnimatedLoader: React.FC<AnimatedLoaderProps> = ({
  message,
  size = 88,
  variant = 'standalone',
  icon = 'sparkles-outline',
  style,
}) => {
  const scale = useRef(new Animated.Value(1)).current;
  const rotate = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const { theme } = useTheme();

  useEffect(() => {
    const scaleAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, {
          toValue: 1.08,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 0.94,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    const rotateAnimation = Animated.loop(
      Animated.timing(rotate, {
        toValue: 1,
        duration: 2200,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    const glowAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 1000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    scaleAnimation.start();
    rotateAnimation.start();
    glowAnimation.start();

    return () => {
      scaleAnimation.stop();
      rotateAnimation.stop();
      glowAnimation.stop();
      scale.setValue(1);
      rotate.setValue(0);
      glow.setValue(0);
    };
  }, [glow, rotate, scale]);

  const spin = rotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const glowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [0.25, 0.8],
  });

  const circleSize = size;
  const ringSize = size * 1.35;
  const glowSize = size * 1.75;
  const iconSize = Math.max(22, Math.floor(size * 0.36));
  const containerStyles = [
    styles.container,
    variant === 'overlay' && styles.overlay,
    variant === 'inline' && styles.inline,
    style,
  ];

  return (
    <View style={containerStyles}>
      <View style={styles.loaderWrapper}>
        <Animated.View
          style={[
            styles.glow,
            {
              width: glowSize,
              height: glowSize,
              borderRadius: glowSize / 2,
              opacity: glowOpacity,
            },
          ]}
        />

        <Animated.View
          style={[
            styles.ring,
            {
              width: ringSize,
              height: ringSize,
              borderRadius: ringSize / 2,
              transform: [{ rotate: spin }],
            },
          ]}
        />

        <Animated.View
          style={[
            styles.gradientWrapper,
            {
              width: circleSize,
              height: circleSize,
              borderRadius: circleSize / 2,
              transform: [{ scale }],
            },
          ]}
        >
          <LinearGradient
            colors={[gradients.sunset[0], gradients.primary[0]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.gradient}
          >
            <View style={styles.iconBadge}>
              <LinearGradient
                colors={[colors.white, 'rgba(255,255,255,0.75)']}
                style={styles.iconBadgeGradient}
              />
            </View>
            <Ionicons name={icon as any} size={iconSize} color={colors.white} />
          </LinearGradient>
        </Animated.View>
      </View>

      {message ? (
        <Text
          style={[
            styles.message,
            { color: theme.textSecondary },
            variant === 'inline' && styles.inlineMessage,
          ]}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(18, 24, 40, 0.6)',
    zIndex: 10,
  },
  inline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  loaderWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    backgroundColor: 'rgba(66, 165, 245, 0.16)',
  },
  ring: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: 'rgba(66, 165, 245, 0.35)',
    borderStyle: 'solid',
  },
  gradientWrapper: {
    overflow: 'hidden',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.24,
    shadowRadius: 20,
    elevation: 6,
  },
  gradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadge: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    width: 18,
    height: 18,
    borderRadius: 9,
    overflow: 'hidden',
    opacity: 0.35,
  },
  iconBadgeGradient: {
    flex: 1,
  },
  message: {
    marginTop: spacing.md,
    fontSize: typography.sm,
    fontWeight: typography.medium,
    textAlign: 'center',
    maxWidth: 260,
  },
  inlineMessage: {
    marginTop: 0,
    marginLeft: spacing.md,
    textAlign: 'left',
  },
});

export default AnimatedLoader;
