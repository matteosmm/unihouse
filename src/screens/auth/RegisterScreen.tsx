import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  TouchableOpacity,
  ImageBackground,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Picker } from '@react-native-picker/picker';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { useAuth } from '../../context/AuthContext';
import { colors, typography, spacing } from '../../theme';
import { UserRole } from '../../types';

export const RegisterScreen = ({ navigation }: any) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [university, setUniversity] = useState<'CBU' | 'Northrise'>('CBU');
  const [accountType, setAccountType] = useState<UserRole>('student');
  const [loading, setLoading] = useState(false);
  const { signUp } = useAuth();

  const handleRegister = async () => {
    if (!fullName || !email || !password || !confirmPassword) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    if (password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters');
      return;
    }

    if (accountType === 'agent') {
      Alert.alert(
        'Agent Verification Required',
        'To prevent scams, agents must first submit their student portal credentials (student number and portal password) and mobile line for manual verification by UniHouse admins. After your verification is complete, we strongly recommend that you change your student portal password.',
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Continue',
            onPress: () => {
              navigation.navigate('AgentVerification', {
                fullName,
                email,
                password,
                university,
              });
            },
          },
        ]
      );
      return;
    }

    setLoading(true);

    try {
      const role: UserRole = 'student';

      await signUp(email, password, fullName, university, role, null, null);

      // Show email confirmation popup
      Alert.alert(
        '\ud83d\udce7 Check Your Email!',
        `We've sent a confirmation email to:\n\n${email}\n\nPlease check your Gmail inbox and click the confirmation link to activate your account.\n\nAfter confirming, you can sign in!`,
        [
          {
            text: 'OK, Got It!',
            onPress: () => navigation.navigate('Login'),
          },
        ],
        { cancelable: false }
      );
    } catch (error: any) {
      Alert.alert('Registration Failed', error.message || 'Could not create account');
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
              <Text style={styles.title}>Sign up</Text>
              <Text style={styles.subtitle}>
                Already have an account?{' '}
                <Text style={styles.linkAccent} onPress={() => navigation.navigate('Login')}>
                  Log in
                </Text>
              </Text>
            </View>

            <BlurView intensity={110} tint="dark" style={styles.glassCard}>
              <Input
                placeholder="Name and Surname"
                value={fullName}
                onChangeText={setFullName}
                icon="person-outline"
                variant="frosted"
              />

              <Input
                placeholder="Email Address"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                icon="mail-outline"
                variant="frosted"
              />

              <View style={styles.frostedField}>
                <Ionicons name="briefcase-outline" size={18} color="rgba(255,255,255,0.8)" />
                <Picker
                  selectedValue={accountType}
                  onValueChange={(value) => setAccountType(value as UserRole)}
                  style={styles.picker}
                  dropdownIconColor="rgba(255,255,255,0.85)"
                >
                  <Picker.Item label="Student" value="student" color="#000000" />
                  <Picker.Item label="(Student) Agent" value="agent" color="#000000" />
                </Picker>
              </View>

              <View style={styles.frostedField}>
                <Ionicons name="school-outline" size={18} color="rgba(255,255,255,0.8)" />
                <Picker
                  selectedValue={university}
                  onValueChange={(value) => setUniversity(value as 'CBU' | 'Northrise')}
                  style={styles.picker}
                  dropdownIconColor="rgba(255,255,255,0.85)"
                >
                  <Picker.Item label="Copperbelt University (CBU)" value="CBU" color="#000000" />
                  <Picker.Item label="Northrise University" value="Northrise" color="#000000" />
                </Picker>
              </View>

              <Input
                placeholder="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                icon="lock-closed-outline"
                variant="frosted"
              />

              <Input
                placeholder="Confirm Password"
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                icon="lock-closed-outline"
                variant="frosted"
              />

              <Button
                title="Register"
                onPress={handleRegister}
                loading={loading}
                gradientColors={['#A855F7', '#7C3AED']}
                style={styles.primaryButton}
              />

              <View style={styles.secondaryActions}>
                <Text style={styles.secondaryText}>Already have an account?</Text>
                <TouchableOpacity onPress={() => navigation.navigate('Login')} activeOpacity={0.85}>
                  <Text style={styles.linkAccent}>Sign In</Text>
                </TouchableOpacity>
              </View>
            </BlurView>

            <Text style={styles.helperText}>By registering you agree to our Terms, Privacy Policy, and community guidelines.</Text>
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
    gap: spacing.xs,
  },
  title: {
    fontSize: typography['4xl'],
    fontWeight: typography.bold,
    color: colors.white,
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: typography.base,
    color: 'rgba(255,255,255,0.8)',
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: spacing.lg,
  },
  glassCard: {
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
    borderRadius: 40,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    shadowColor: '#120028',
    shadowOpacity: 0.4,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 16 },
    overflow: 'hidden',
    gap: spacing.md,
  },
  photoSection: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  photoButton: {
    alignSelf: 'center',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoButtonText: {
    fontSize: typography.xs,
    color: 'rgba(255,255,255,0.85)',
  },
  photoPreview: {
    width: '100%',
    height: '100%',
  },
  photoOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removePhotoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  removePhotoText: {
    fontSize: typography.xs,
    color: 'rgba(255,255,255,0.8)',
  },
  frostedField: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    backgroundColor: 'rgba(255,255,255,0.14)',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  picker: {
    flex: 1,
    color: '#ffffff',
    height: 48,
    marginLeft: spacing.md,
  },
  primaryButton: {
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  secondaryActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  secondaryText: {
    fontSize: typography.sm,
    color: 'rgba(255,255,255,0.7)',
  },
  linkText: {
    fontSize: typography.sm,
    color: '#D8B4FE',
    fontWeight: typography.semibold,
  },
  linkAccent: {
    color: '#FACA15',
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  helperText: {
    fontSize: typography.xs,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    paddingHorizontal: spacing['2xl'],
  },
});
