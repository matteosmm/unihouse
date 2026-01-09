import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Alert,
  ImageBackground,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { useRoute } from '@react-navigation/native';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { useAuth } from '../../context/AuthContext';
import { colors, typography, spacing } from '../../theme';

interface AgentVerificationParams {
  fullName: string;
  email: string;
  password: string;
  university: 'CBU' | 'Northrise';
}

// Validate Zambian phone number format
// Valid formats: +260XXXXXXXXX, 260XXXXXXXXX, 0XXXXXXXXX (9 digits after prefix)
const validateZambianPhone = (phone: string): boolean => {
  // Remove spaces and dashes
  const cleaned = phone.replace(/[\s-]/g, '');
  
  // Match +260 followed by 9 digits, or 260 followed by 9 digits, or 0 followed by 9 digits
  const zambianPhoneRegex = /^(\+?260|0)[79][0-9]{8}$/;
  return zambianPhoneRegex.test(cleaned);
};

// Format phone number to standard Zambian format (+260XXXXXXXXX)
const formatZambianPhone = (phone: string): string => {
  const cleaned = phone.replace(/[\s-]/g, '');
  
  if (cleaned.startsWith('+260')) {
    return cleaned;
  } else if (cleaned.startsWith('260')) {
    return '+' + cleaned;
  } else if (cleaned.startsWith('0')) {
    return '+260' + cleaned.slice(1);
  }
  return cleaned;
};

export const AgentVerificationFormScreen = ({ navigation }: any) => {
  const route = useRoute();
  const params = (route.params || {}) as AgentVerificationParams;
  const { fullName, email, password, university } = params;
  const { signUp } = useAuth();

  const [studentNumber, setStudentNumber] = useState('');
  const [portalPassword, setPortalPassword] = useState('');
  const [mobileLine, setMobileLine] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!fullName || !email || !password || !university) {
      Alert.alert('Error', 'Missing registration details. Please start again.');
      navigation.goBack();
      return;
    }

    if (!studentNumber || !portalPassword || !mobileLine) {
      Alert.alert('Error', 'Please fill in all verification fields');
      return;
    }

    // Validate Zambian phone number format
    if (!validateZambianPhone(mobileLine)) {
      Alert.alert(
        'Invalid Phone Number',
        'Please enter a valid Zambian phone number.\n\nValid formats:\n• +260971234567\n• 0971234567\n\nMust start with 09 or 07 (MTN, Airtel, Zamtel)'
      );
      return;
    }

    const formattedPhone = formatZambianPhone(mobileLine);
    setLoading(true);

    try {
      await signUp(email, password, fullName, university, 'agent', null, {
        studentNumber,
        portalPassword,
        mobileLine: formattedPhone,
      });

      Alert.alert(
        'Verification Submitted',
        "We've created your agent account and sent your details for verification.\n\nAn admin will review your student portal credentials and mobile line within 24 hours to prevent scams. After verification, we strongly recommend that you change your student portal password.",
        [
          {
            text: 'OK, Check Email',
            onPress: () => navigation.navigate('Login'),
          },
        ],
        { cancelable: false }
      );
    } catch (error: any) {
      Alert.alert('Registration Failed', error.message || 'Could not create agent account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style="light" />
      <ImageBackground
        source={require('../../../assets/intro-background.jpg')}
        style={styles.background}
        resizeMode="cover"
      >
        <LinearGradient
          colors={["rgba(6, 15, 26, 0.45)", "rgba(6, 15, 26, 0.9)"]}
          style={styles.overlay}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.header}>
              <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                <Ionicons name="arrow-back" size={24} color={colors.white} />
              </TouchableOpacity>
              <Text style={styles.title}>Agent Verification</Text>
              <Text style={styles.subtitle}>
                To protect students from scams, agents must verify their student portal
                credentials and mobile line.
              </Text>
            </View>

            <BlurView intensity={110} tint="dark" style={styles.glassCard}>
              <View style={styles.infoBadge}>
                <Ionicons name="shield-checkmark" size={18} color={colors.white} />
                <Text style={styles.infoBadgeText}>
                  Your details are only used for verification. After approval, we
                  recommend that you change your portal password.
                </Text>
              </View>

              <Input
                placeholder="Student Number (Portal Username)"
                value={studentNumber}
                onChangeText={setStudentNumber}
                icon="school-outline"
                variant="frosted"
              />

              <Input
                placeholder="Portal Password"
                value={portalPassword}
                onChangeText={setPortalPassword}
                secureTextEntry
                icon="lock-closed-outline"
                variant="frosted"
              />

              <Input
                placeholder="Mobile Line (e.g. 0971234567)"
                value={mobileLine}
                onChangeText={setMobileLine}
                keyboardType="phone-pad"
                icon="call-outline"
                variant="frosted"
              />

              <Button
                title="Submit for Verification"
                onPress={handleSubmit}
                loading={loading}
                gradientColors={['#22C55E', '#16A34A']}
                style={styles.primaryButton}
              />

              <Text style={styles.helperText}>
                Verification may take up to 24 hours. You will receive a
                notification once an admin approves your agent account.
              </Text>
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
  },
  background: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  overlay: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing['3xl'],
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: spacing['2xl'],
  },
  header: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  backButton: {
    position: 'absolute',
    left: 0,
    top: 0,
    padding: spacing.sm,
  },
  title: {
    fontSize: typography['3xl'],
    fontWeight: typography.bold,
    color: colors.white,
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: typography.sm,
    color: 'rgba(255,255,255,0.8)',
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: spacing.lg,
  },
  glassCard: {
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
    borderRadius: 32,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(15,23,42,0.75)',
    shadowColor: '#120028',
    shadowOpacity: 0.4,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 16 },
    overflow: 'hidden',
    gap: spacing.md,
  },
  infoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: 999,
    backgroundColor: 'rgba(34,197,94,0.18)',
  },
  infoBadgeText: {
    flex: 1,
    fontSize: typography.xs,
    color: 'rgba(255,255,255,0.9)',
  },
  primaryButton: {
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  helperText: {
    fontSize: typography.xs,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
});
