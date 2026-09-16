import React from 'react';
import { TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, typography, spacing, borderRadius, shadows } from '../theme';
import { AnimatedLoader } from './AnimatedLoader';
import { useTheme } from '../context/ThemeContext';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'dark' | 'white';
  size?: 'small' | 'medium' | 'large';
  loading?: boolean;
  disabled?: boolean;
  style?: any;
  textStyle?: any;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
  rounded?: boolean;
  gradientColors?: readonly [string, string] | readonly [string, string, string] | readonly [string, string, string, string];
  gradientStart?: { x: number; y: number };
  gradientEnd?: { x: number; y: number };
}

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'medium',
  loading = false,
  disabled = false,
  style,
  textStyle,
  icon,
  iconPosition = 'left',
  fullWidth = false,
  rounded = false,
  gradientColors,
  gradientStart = { x: 0, y: 0 },
  gradientEnd = { x: 1, y: 1 },
}) => {
  const { theme, isDarkMode } = useTheme();
  const themedSecondary = isDarkMode
    ? { backgroundColor: theme.highlightColor }
    : undefined;
  const themedOutline = isDarkMode
    ? { borderColor: theme.linkColor }
    : undefined;
  const themedText =
    isDarkMode && ['secondary', 'outline', 'ghost'].includes(variant)
      ? { color: theme.linkColor }
      : undefined;

  const buttonStyles = [
    styles.button,
    styles[size],
    gradientColors ? styles.gradientButtonBase : styles[variant],
    variant === 'secondary' && themedSecondary,
    variant === 'outline' && themedOutline,
    disabled && styles.disabled,
    fullWidth && styles.fullWidth,
    rounded && styles.rounded,
    variant === 'primary' && !gradientColors && shadows.md,
    style,
  ];

  const textStyles = [
    styles.text,
    styles[`${size}Text`],
    gradientColors ? styles.gradientText : styles[`${variant}Text`],
    themedText,
    textStyle,
  ];

  const renderContent = () => (
    <View style={[styles.buttonContent, icon && styles.buttonContentWithIcon]}>
      {icon && iconPosition === 'left' && <View style={styles.iconLeft}>{icon}</View>}
      {loading ? (
        <AnimatedLoader
          size={24}
          variant="inline"
          message=""
          icon={variant === 'outline' || variant === 'ghost' ? 'sparkles-outline' : 'flash-outline'}
        />
      ) : (
        <Text style={textStyles}>{title}</Text>
      )}
      {icon && iconPosition === 'right' && <View style={styles.iconRight}>{icon}</View>}
    </View>
  );

  return (
    <TouchableOpacity
      style={buttonStyles}
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
    >
      {gradientColors && (
        <LinearGradient
          colors={[...gradientColors]}
          start={gradientStart}
          end={gradientEnd}
          style={styles.gradientBackground}
        />
      )}
      {renderContent()}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
  },
  rounded: {
    borderRadius: borderRadius.full,
  },
  fullWidth: {
    width: '100%',
  },
  gradientButtonBase: {
    backgroundColor: 'transparent',
  },
  primary: {
    backgroundColor: colors.primary,
  },
  secondary: {
    backgroundColor: colors.primaryMuted,
  },
  outline: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  dark: {
    backgroundColor: colors.black,
  },
  white: {
    backgroundColor: colors.white,
  },
  small: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 36,
  },
  medium: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: 48,
  },
  large: {
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.xl,
    minHeight: 56,
  },
  disabled: {
    opacity: 0.5,
  },
  buttonContent: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonContentWithIcon: {
    gap: spacing.sm,
  },
  iconLeft: {
    marginRight: spacing.xs,
  },
  iconRight: {
    marginLeft: spacing.xs,
  },
  gradientBackground: {
    ...StyleSheet.absoluteFillObject,
  },
  text: {
    flexShrink: 1,
    textAlign: 'center',
    fontWeight: typography.semibold,
    letterSpacing: 0.3,
  },
  gradientText: {
    color: colors.white,
  },
  primaryText: {
    color: colors.white,
  },
  secondaryText: {
    color: colors.primary,
  },
  outlineText: {
    color: colors.primary,
  },
  ghostText: {
    color: colors.primary,
  },
  darkText: {
    color: colors.white,
  },
  whiteText: {
    color: colors.black,
  },
  smallText: {
    fontSize: typography.sm,
  },
  mediumText: {
    fontSize: typography.base,
  },
  largeText: {
    fontSize: typography.lg,
  },
});
