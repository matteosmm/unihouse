import React, { useState } from 'react';
import { View, TextInput, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { colors, typography, spacing, borderRadius } from '../theme';

interface InputProps {
  label?: string;
  error?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  secureTextEntry?: boolean;
  variant?: 'default' | 'frosted';
  placeholder?: string;
  value?: string;
  onChangeText?: (text: string) => void;
  multiline?: boolean;
  numberOfLines?: number;
  placeholderTextColor?: string;
  keyboardType?: 'default' | 'email-address' | 'numeric' | 'phone-pad' | 'decimal-pad' | 'number-pad';
  style?: any;
  [key: string]: any;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  icon,
  secureTextEntry,
  style,
  variant = 'default',
  placeholderTextColor,
  ...props
}) => {
  const [isSecure, setIsSecure] = useState(secureTextEntry);
  const { theme } = useTheme();

  const containerStyles = [
    styles.inputContainer,
    variant === 'frosted' && styles.frostedInputContainer,
    variant === 'default' && {
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBackground,
    },
    error && (variant === 'frosted' ? styles.frostedInputError : styles.inputError),
  ];

  const iconColor =
    variant === 'frosted' ? 'rgba(255, 255, 255, 0.85)' : (theme.iconColorSecondary ?? theme.textSecondary);
  const computedPlaceholderColor =
    placeholderTextColor ?? (variant === 'frosted' ? 'rgba(255, 255, 255, 0.6)' : theme.placeholderText);

  const inputStyles = [
    styles.input,
    variant === 'frosted' && styles.frostedInput,
    variant === 'default' && { color: theme.text },
    style,
  ];

  return (
    <View style={styles.container}>
      {label && (
        <Text
          style={[
            styles.label,
            variant === 'frosted' ? styles.frostedLabel : { color: theme.text },
          ]}
        >
          {label}
        </Text>
      )}
      <View style={containerStyles}>
        {icon && (
          <Ionicons
            name={icon}
            size={20}
            color={iconColor}
            style={styles.icon}
          />
        )}
        <TextInput
          style={inputStyles}
          placeholderTextColor={computedPlaceholderColor}
          secureTextEntry={isSecure}
          {...props}
        />
        {secureTextEntry && (
          <TouchableOpacity style={styles.eyeButton} accessibilityLabel={isSecure ? 'Show password' : 'Hide password'} onPress={() => setIsSecure(!isSecure)}>
            <Ionicons
              name={isSecure ? 'eye-off' : 'eye'}
              size={20}
              color={iconColor}
            />
          </TouchableOpacity>
        )}
      </View>
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: spacing.md,
  },
  label: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderGray,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.white,
  },
  frostedInputContainer: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.lg,
    shadowColor: '#000000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  inputError: {
    borderColor: colors.error,
  },
  frostedInputError: {
    borderColor: 'rgba(248, 113, 113, 0.6)',
  },
  icon: {
    marginRight: spacing.sm,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    paddingVertical: spacing.md,
    fontSize: typography.base,
    color: colors.black,
  },
  eyeButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frostedInput: {
    color: colors.white,
    paddingVertical: spacing.md,
  },
  frostedLabel: {
    color: 'rgba(255, 255, 255, 0.75)',
  },
  errorText: {
    fontSize: typography.xs,
    color: colors.error,
    marginTop: spacing.xs,
  },
});
