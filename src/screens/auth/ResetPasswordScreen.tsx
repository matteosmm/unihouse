import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../config/supabase';
import { colors, spacing, typography } from '../../theme';
import { validatePassword } from '../../utils/security';

/**
 * Set a new password after following a recovery link.
 *
 * This is deliberately NOT ChangePasswordScreen. That screen proves identity by
 * signing in with the CURRENT password first, which is exactly the thing a user
 * arriving here does not have. The proof of identity here is the recovery token
 * from the email, which the deep link handler has already exchanged for a
 * session before this screen mounts - so updateUser is authorised on its own.
 */
type ResetPasswordScreenProps = {
  navigation?: any;
  /**
   * Set by RootNavigator when this screen is shown for a recovery link. The
   * recovery token is a real session, so the app would otherwise drop the user
   * straight onto the home screen; RootNavigator holds them here until this
   * fires.
   */
  onDone?: () => void;
};

export const ResetPasswordScreen = ({ navigation, onDone }: ResetPasswordScreenProps) => {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (password !== confirm) {
      Alert.alert('Passwords do not match', 'Please type the same password in both boxes.');
      return;
    }

    const { isValid, errors } = validatePassword(password);
    if (!isValid) {
      Alert.alert('Choose a stronger password', errors.join('\n'));
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      // Sign out so the recovery session cannot be reused, and so the user
      // proves the new password works straight away.
      await supabase.auth.signOut();

      Alert.alert(
        'Password updated',
        'Your password has been changed. Sign in with your new password.',
        [
          {
            text: 'Sign In',
            onPress: () => {
              // Releases the recovery hold first, so signing out lands on the
              // normal auth stack rather than back on this screen.
              onDone?.();
              navigation?.navigate?.('Login');
            },
          },
        ]
      );
    } catch (err: any) {
      // The usual cause is an expired link: the recovery session is gone, so
      // updateUser has no user to act on.
      const message =
        err?.message?.includes('session') || err?.message?.includes('JWT')
          ? 'This reset link has expired. Request a new one and try again.'
          : err?.message || 'Could not update your password. Please try again.';
      Alert.alert('Reset failed', message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <Text style={styles.title}>Set a new password</Text>
            <Text style={styles.subtitle}>
              Choose a password you haven't used before. You'll sign in with it straight after.
            </Text>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>New password</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="lock-closed-outline" size={20} color={colors.gray} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="At least 8 characters"
                  placeholderTextColor={colors.gray}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!show}
                  autoCapitalize="none"
                />
                <TouchableOpacity onPress={() => setShow((v) => !v)}>
                  <Ionicons
                    name={show ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={colors.gray}
                  />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Confirm new password</Text>
              <View style={styles.inputContainer}>
                <Ionicons name="lock-closed-outline" size={20} color={colors.gray} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Type it again"
                  placeholderTextColor={colors.gray}
                  value={confirm}
                  onChangeText={setConfirm}
                  secureTextEntry={!show}
                  autoCapitalize="none"
                />
              </View>
            </View>

            <TouchableOpacity
              style={[styles.submitButton, loading && styles.submitButtonDisabled]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.8}
            >
              <Text style={styles.submitButtonText}>
                {loading ? 'Updating...' : 'Update Password'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => {
                onDone?.();
                navigation?.navigate?.('Login');
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.secondaryButtonText}>Back to Sign In</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F7FA' },
  keyboardView: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing['2xl'],
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 24,
    padding: spacing.xl,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 8,
  },
  title: {
    fontSize: typography.xl,
    fontWeight: '700',
    color: colors.black,
    marginBottom: spacing.xs,
  },
  subtitle: {
    fontSize: typography.sm,
    color: colors.darkGray,
    lineHeight: 20,
    marginBottom: spacing.xl,
  },
  inputGroup: { marginBottom: spacing.lg },
  inputLabel: {
    fontSize: typography.sm,
    fontWeight: '500',
    color: colors.darkGray,
    marginBottom: spacing.xs,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F7FA',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.lightGray,
    paddingHorizontal: spacing.md,
  },
  inputIcon: { marginRight: spacing.sm },
  input: {
    flex: 1,
    height: 50,
    fontSize: typography.base,
    color: colors.black,
  },
  submitButton: {
    backgroundColor: colors.primary,
    borderRadius: 28,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  submitButtonDisabled: { opacity: 0.7 },
  submitButtonText: {
    fontSize: typography.base,
    fontWeight: '600',
    color: colors.white,
  },
  secondaryButton: { alignItems: 'center', paddingVertical: spacing.sm },
  secondaryButtonText: {
    fontSize: typography.sm,
    fontWeight: '600',
    color: colors.primary,
  },
});
