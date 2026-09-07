import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  TouchableOpacity,
  Animated,
  Easing,
  TextInput,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Picker } from '@react-native-picker/picker';
import { useAuth } from '../../context/AuthContext';
import { colors, typography, spacing } from '../../theme';
import { UserRole } from '../../types';
import {
  sanitizeEmail,
  sanitizeFullName,
  isValidEmail,
  isValidFullName,
  validatePassword,
  checkRateLimit,
} from '../../utils/security';

const UNIVERSITY_OPTIONS = [
  { label: 'Copperbelt University (CBU)', value: 'CBU' },
  { label: 'CBU School of Medicine', value: 'CBU-SOM' },
  { label: 'Northrise University', value: 'Northrise' },
  { label: 'Mukuba University', value: 'Mukuba' },
  { label: 'University of Zambia (UNZA)', value: 'UNZA' },
  { label: 'Zambian Open University (ZAOU)', value: 'ZAOU' },
  { label: 'Cavendish University Zambia', value: 'Cavendish' },
  { label: 'University of Lusaka (UNILUS)', value: 'UNILUS' },
  { label: 'Lusaka Apex Medical University', value: 'LAMU' },
  { label: 'ZCAS University', value: 'ZCAS' },
  { label: 'Chalimbana University', value: 'Chalimbana' },
  { label: 'Levy Mwanawasa Medical University', value: 'LMMU' },
  { label: 'DMI - St. Eugene University', value: 'DMI' },
  { label: 'Texila American University', value: 'Texila' },
  { label: 'Mulungushi University', value: 'Mulungushi' },
  { label: 'Victoria Falls University of Technology', value: 'VFUT' },
  { label: 'Kwame Nkrumah University', value: 'KNU' },
  { label: 'Mansa University', value: 'Mansa' },
  { label: 'Zambia Catholic University', value: 'ZCU' },
  { label: 'Information & Communications University', value: 'ICU' },
  { label: 'Zambia University College of Technology (ZUT)', value: 'ZUT' },
  { label: 'ZESCO Training Centre', value: 'ZESCO' },
  { label: 'Other University', value: 'Other' },
].sort((a, b) => a.label.localeCompare(b.label));

export const RegisterScreen = ({ navigation }: any) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [university, setUniversity] = useState<string>('CBU');
  const [accountType, setAccountType] = useState<UserRole>('student');
  const [agreeToTerms, setAgreeToTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const { signUp } = useAuth();

  // Animation refs
  const slideAnim = useRef(new Animated.Value(50)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
        easing: Easing.out(Easing.cubic),
      }),
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handleRegister = async () => {
    // Rate limiting - prevent registration abuse
    const rateLimit = checkRateLimit('register_attempt', 3, 300000); // 3 attempts per 5 minutes
    if (!rateLimit.allowed) {
      Alert.alert(
        'Too Many Attempts',
        `Please wait ${Math.ceil(rateLimit.resetIn / 60000)} minutes before trying again.`
      );
      return;
    }

    if (!fullName || !email || !password || !confirmPassword) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    // Sanitize inputs
    const sanitizedEmail = sanitizeEmail(email);
    const sanitizedFullName = sanitizeFullName(fullName);

    // Validate email
    if (!isValidEmail(sanitizedEmail)) {
      Alert.alert('Error', 'Please enter a valid email address');
      return;
    }

    // Validate full name
    if (!isValidFullName(sanitizedFullName)) {
      Alert.alert('Error', 'Please enter a valid name (2-100 characters, letters only)');
      return;
    }

    if (!agreeToTerms) {
      Alert.alert('Terms Required', 'Please agree to the Terms of Service to continue');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    // Enhanced password validation
    const passwordValidation = validatePassword(password);
    if (!passwordValidation.isValid) {
      Alert.alert('Weak Password', passwordValidation.errors.join('\n'));
      return;
    }

    if (accountType === 'agent') {
      Alert.alert(
        'BH Assistance Verification Required',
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
                fullName: sanitizedFullName,
                email: sanitizedEmail,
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
      const role: UserRole = accountType;

      await signUp(sanitizedEmail, password, sanitizedFullName, university, role, null, null);

      Alert.alert(
        '📧 Check Your Email!',
        `We've sent a confirmation email to:\n\n${sanitizedEmail}\n\nPlease check your Gmail inbox and click the confirmation link to activate your account.\n\nAfter confirming, you can sign in!`,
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

  const handleSocialSignUp = (provider: string) => {
    Alert.alert('Coming Soon', `${provider} sign up will be available soon!`);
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
          <Animated.View
            style={[
              styles.content,
              {
                opacity: fadeAnim,
                transform: [{ translateY: slideAnim }],
              },
            ]}
          >
            {/* Back Button */}
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="chevron-back" size={24} color={colors.darkGray} />
            </TouchableOpacity>

            {/* Logo/Brand */}
            <View style={styles.brandContainer}>
              <Image
                source={require('../../../assets/icon.png')}
                style={styles.logo}
                resizeMode="contain"
              />
              <Text style={styles.brandText}>UniHouse</Text>
            </View>

            {/* Card */}
            <View style={styles.card}>
              <Text style={styles.title}>Create an Account?</Text>

              {/* Name Input */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Name</Text>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.input}
                    placeholder="Full Name"
                    placeholderTextColor={colors.gray}
                    value={fullName}
                    onChangeText={setFullName}
                    autoComplete="name"
                  />
                </View>
              </View>

              {/* Email Input */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Email</Text>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.input}
                    placeholder="example75@gmail.com"
                    placeholderTextColor={colors.gray}
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                  />
                </View>
              </View>

              {/* Account Type Picker */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Account Type</Text>
                <View style={styles.pickerContainer}>
                  <Ionicons name="briefcase-outline" size={18} color={colors.darkGray} style={styles.pickerIcon} />
                  <Picker
                    selectedValue={accountType}
                    onValueChange={(value) => setAccountType(value as UserRole)}
                    style={styles.picker}
                    mode="dropdown"
                  >
                    <Picker.Item label="Student" value="student" color={colors.primary} style={styles.pickerItem} />
                    <Picker.Item label="(Student) BH Assistance" value="agent" color={colors.primary} style={styles.pickerItem} />
                    <Picker.Item label="Transport Provider" value="transport_provider" color={colors.primary} style={styles.pickerItem} />
                  </Picker>
                </View>
                {accountType === 'transport_provider' && (
                  <View style={styles.providerAccountNotice}>
                    <View style={styles.providerNoticeIcon}><Ionicons name="bus" size={18} color={colors.primary} /></View>
                    <View style={styles.providerNoticeCopy}>
                      <Text style={styles.providerNoticeTitle}>Provider onboarding starts here</Text>
                      <Text style={styles.providerNoticeBody}>After email confirmation, add your operator, licence and vehicle details for verification. Student accounts cannot apply later.</Text>
                    </View>
                  </View>
                )}
              </View>

              {/* University Picker */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>University</Text>
                <View style={styles.pickerContainer}>
                  <Ionicons name="school-outline" size={18} color={colors.darkGray} style={styles.pickerIcon} />
                  <Picker
                    selectedValue={university}
                    onValueChange={(value) => setUniversity(value as string)}
                    style={styles.picker}
                    mode="dropdown"
                  >
                    {UNIVERSITY_OPTIONS.map((option) => (
                      <Picker.Item
                        key={option.value}
                        label={option.label}
                        value={option.value}
                        color={colors.primary}
                        style={styles.pickerItem}
                      />
                    ))}
                  </Picker>
                </View>
              </View>

              {/* Password Input */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Password</Text>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.input}
                    placeholder="••••••••"
                    placeholderTextColor={colors.gray}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    autoComplete="password-new"
                  />
                  <TouchableOpacity
                    style={styles.eyeButton}
                    onPress={() => setShowPassword(!showPassword)}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                      size={20}
                      color={colors.gray}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Confirm Password Input */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Confirm Password</Text>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.input}
                    placeholder="••••••••"
                    placeholderTextColor={colors.gray}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry={!showConfirmPassword}
                    autoComplete="password-new"
                  />
                  <TouchableOpacity
                    style={styles.eyeButton}
                    onPress={() => setShowConfirmPassword(!showConfirmPassword)}
                  >
                    <Ionicons
                      name={showConfirmPassword ? 'eye-outline' : 'eye-off-outline'}
                      size={20}
                      color={colors.gray}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Terms Checkbox */}
              <TouchableOpacity
                style={styles.termsContainer}
                onPress={() => setAgreeToTerms(!agreeToTerms)}
              >
                <View style={[styles.checkbox, agreeToTerms && styles.checkboxChecked]}>
                  {agreeToTerms && (
                    <Ionicons name="checkmark" size={12} color={colors.white} />
                  )}
                </View>
                <Text style={styles.termsText}>
                  I agree to the{' '}
                  <Text
                    style={styles.termsLink}
                    onPress={() => navigation.navigate('TermsConditions')}
                  >
                    Terms of Service
                  </Text>
                </Text>
              </TouchableOpacity>

              {/* Create Account Button */}
              <TouchableOpacity
                style={[
                  styles.createButton,
                  (!agreeToTerms || loading) && styles.createButtonDisabled,
                ]}
                onPress={handleRegister}
                disabled={!agreeToTerms || loading}
                activeOpacity={0.8}
              >
                <Text style={styles.createButtonText}>
                  {loading ? 'Creating account...' : 'Create account'}
                </Text>
              </TouchableOpacity>

              {/* Social Sign Up Divider */}
              <View style={styles.dividerContainer}>
                <View style={styles.divider} />
                <Text style={styles.dividerText}>Or Sign in with</Text>
                <View style={styles.divider} />
              </View>

              {/* Social Sign Up Buttons */}
              <View style={styles.socialContainer}>
                <TouchableOpacity
                  style={styles.socialButton}
                  onPress={() => handleSocialSignUp('Facebook')}
                >
                  <Ionicons name="logo-facebook" size={24} color="#1877F2" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.socialButton}
                  onPress={() => handleSocialSignUp('Google')}
                >
                  <Ionicons name="logo-google" size={24} color="#DB4437" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.socialButton}
                  onPress={() => handleSocialSignUp('Apple')}
                >
                  <Ionicons name="logo-apple" size={24} color={colors.black} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Login Link */}
            <View style={styles.loginContainer}>
              <Text style={styles.loginText}>Already have an account? </Text>
              <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                <Text style={styles.loginLink}>Sign in</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F7FA',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.lg,
  },
  content: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  backButton: {
    position: 'absolute',
    top: spacing.sm,
    left: 0,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    zIndex: 1,
  },
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    marginTop: spacing.xl,
    gap: spacing.sm,
  },
  logo: {
    width: 48,
    height: 48,
    borderRadius: 12,
  },
  brandText: {
    flexShrink: 1,
    fontSize: 32,
    fontWeight: '700',
    color: colors.primary,
    letterSpacing: 0.5,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 24,
    padding: spacing.lg,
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
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  inputGroup: {
    marginBottom: spacing.md,
  },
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
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    paddingVertical: spacing.sm,
    fontSize: typography.base,
    color: colors.black,
  },
  eyeButton: {
    padding: spacing.xs,
  },
  pickerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F5F7FA',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.lightGray,
    paddingLeft: spacing.md,
  },
  pickerIcon: {
    marginRight: spacing.xs,
  },
  providerAccountNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  providerNoticeIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D1FAE5',
  },
  providerNoticeCopy: { flex: 1 },
  providerNoticeTitle: { color: colors.primary, fontSize: typography.sm, fontWeight: '700' },
  providerNoticeBody: { color: colors.darkGray, fontSize: 11, lineHeight: 16, marginTop: 2 },
  picker: {
    flex: 1,
    height: 50,
    color: colors.primary,
    backgroundColor: 'transparent',
  },
  pickerItem: {
    backgroundColor: colors.white,
    color: colors.primary,
    fontSize: 16,
  },
  termsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
    marginTop: spacing.sm,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.gray,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  checkboxChecked: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  termsText: {
    fontSize: typography.sm,
    color: colors.darkGray,
    flex: 1,
  },
  termsLink: {
    color: colors.primary,
    fontWeight: '600',
  },
  createButton: {
    backgroundColor: colors.primary,
    borderRadius: 28,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  createButtonDisabled: {
    opacity: 0.5,
  },
  createButtonText: {
    fontSize: typography.base,
    fontWeight: '600',
    color: colors.white,
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  divider: {
    flex: 1,
    height: 1,
    backgroundColor: colors.lightGray,
  },
  dividerText: {
    fontSize: typography.sm,
    color: colors.gray,
    paddingHorizontal: spacing.md,
  },
  socialContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.lg,
  },
  socialButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#F5F7FA',
    borderWidth: 1,
    borderColor: colors.lightGray,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: spacing.xl,
  },
  loginText: {
    fontSize: typography.sm,
    color: colors.darkGray,
  },
  loginLink: {
    fontSize: typography.sm,
    color: colors.primary,
    fontWeight: '600',
  },
});
