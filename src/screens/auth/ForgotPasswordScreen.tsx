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
  ImageBackground,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { supabase } from '../../config/supabase';
import { colors, spacing, typography } from '../../theme';

export const ForgotPasswordScreen = ({ navigation }: any) => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const accentColor = '#FACA15';

  const handleReset = async () => {
    if (!email.trim()) {
      Alert.alert('Missing email', 'Please enter the email associated with your account.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: undefined,
      });

      if (error) {
        throw error;
      }

      Alert.alert(
        'Check your email',
        'We\'ve sent you a password reset link. Follow the instructions in the email to update your password.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (err: any) {
      console.error('Error requesting password reset:', err);
      Alert.alert('Reset failed', err?.message || 'Unable to send reset instructions. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="light" />
      <ImageBackground
        source={require('../../../assets/intro-background.jpg')}
        style={styles.background}
        resizeMode="cover"
      >
        <LinearGradient colors={["rgba(6, 15, 26, 0.45)", "rgba(6, 15, 26, 0.9)"]} style={styles.overlay}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.header}>
              <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
                <Ionicons name="arrow-back" size={22} color={colors.white} />
              </TouchableOpacity>
              <Text style={styles.headerTitle}>Forgot Password</Text>
              <Text style={styles.headerSubtitle}>
                Enter the email you used to sign up and we'll send reset instructions.
              </Text>
            </View>

            <BlurView intensity={110} tint="dark" style={styles.glassCard}>
              <Input
                placeholder="name@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                value={email}
                onChangeText={setEmail}
                icon="mail-outline"
                variant="frosted"
              />

              <Button
                title="Send Reset Link"
                onPress={handleReset}
                loading={loading}
                gradientColors={['#A855F7', '#7C3AED']}
                style={styles.primaryButton}
              />

              <TouchableOpacity style={styles.backToLogin} onPress={() => navigation.goBack()}>
                <Ionicons name="log-in-outline" size={18} color={accentColor} />
                <Text style={styles.backToLoginText}>Back to Sign In</Text>
              </TouchableOpacity>
            </BlurView>
          </ScrollView>
        </LinearGradient>
      </ImageBackground>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  background: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing['3xl'],
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: spacing['2xl'],
  },
  header: {
    gap: spacing.sm,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  headerTitle: {
    fontSize: typography['3xl'],
    fontWeight: typography.bold,
    color: colors.white,
  },
  headerSubtitle: {
    fontSize: typography.sm,
    color: 'rgba(255,255,255,0.8)',
    lineHeight: 20,
  },
  glassCard: {
    padding: spacing.lg,
    borderRadius: 36,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    shadowColor: '#120028',
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    overflow: 'hidden',
    gap: spacing.lg,
  },
  primaryButton: {
    borderRadius: 999,
    overflow: 'hidden',
  },
  backToLogin: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  backToLoginText: {
    color: '#FACA15',
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
});
