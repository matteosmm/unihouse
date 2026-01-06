import React, { useState, useEffect, useRef } from 'react';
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
  Animated,
  Easing,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { BlurView } from 'expo-blur';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { useAuth } from '../../context/AuthContext';
import { colors, typography, spacing } from '../../theme';

export const LoginScreen = ({ navigation }: any) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [agreeToTerms, setAgreeToTerms] = useState(false);
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const accentColor = '#FACA15';

  // Animation refs
  const slideAnim = useRef(new Animated.Value(100)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;

  useEffect(() => {
    // Load remember me preference AND terms agreement
    loadPreferences();

    // Trigger slide-in animation when screen mounts
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
        easing: Easing.out(Easing.cubic),
      }),
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
        easing: Easing.out(Easing.cubic),
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
        easing: Easing.out(Easing.cubic),
      }),
    ]).start();
  }, []);

  const loadPreferences = async () => {
    try {
      const rememberMePref = await AsyncStorage.getItem('remember_me');
      const termsAgreed = await AsyncStorage.getItem('terms_agreed');
      
      if (rememberMePref !== null) {
        setRememberMe(rememberMePref === 'true');
      }
      
      // Load terms agreement status
      if (termsAgreed !== null) {
        setAgreeToTerms(termsAgreed === 'true');
      }
    } catch (error) {
      console.error('Error loading preferences:', error);
    }
  };

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    if (!agreeToTerms) {
      Alert.alert('Terms Required', 'Please agree to the Terms & Conditions to continue');
      return;
    }

    setLoading(true);
    try {
      await signIn(email, password, rememberMe);
    } catch (error: any) {
      Alert.alert('Login Failed', error.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  const handleTermsChange = async (newValue: boolean) => {
    setAgreeToTerms(newValue);
    try {
      // Save terms agreement to AsyncStorage
      await AsyncStorage.setItem('terms_agreed', newValue.toString());
    } catch (error) {
      console.error('Error saving terms preference:', error);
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
            <Animated.View
              style={[
                styles.animatedContainer,
                {
                  opacity: fadeAnim,
                  transform: [
                    { translateY: slideAnim },
                    { scale: scaleAnim },
                  ],
                },
              ]}
            >
            <View style={styles.header}>
              <Text style={styles.title}>Log in</Text>
              <Text style={styles.subtitle}>
                No account?{' '}
                <Text style={[styles.linkText, styles.inlineAccent]} onPress={() => navigation.navigate('Register')}>
                  Sign up
                </Text>
              </Text>
            </View>

            <BlurView intensity={100} tint="dark" style={styles.glassCard}>
              <Input
                placeholder="Email Address"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                icon="mail-outline"
                variant="frosted"
              />

              <Input
                placeholder="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                icon="lock-closed-outline"
                variant="frosted"
              />

              <View style={styles.optionsRow}>
                <TouchableOpacity
                  style={styles.rememberMeContainer}
                  onPress={() => setRememberMe(!rememberMe)}
                  activeOpacity={0.85}
                >
                  <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>
                    {rememberMe && (
                      <Ionicons name="checkmark" size={14} color={colors.white} />
                    )}
                  </View>
                  <Text style={styles.rememberMeText}>Remember me</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={styles.forgotPasswordLink}
                onPress={() => navigation.navigate('ForgotPassword')}
                activeOpacity={0.85}
              >
                <Text style={[styles.linkText, { color: accentColor }]}>Forgot password?</Text>
              </TouchableOpacity>

              <Button
                title="Login"
                onPress={handleLogin}
                loading={loading}
                gradientColors={['#A855F7', '#7C3AED']}
                style={styles.primaryButton}
                disabled={!agreeToTerms || loading}
              />

              <View style={styles.termsContainer}>
                <TouchableOpacity
                  style={styles.termsCheckbox}
                  onPress={() => handleTermsChange(!agreeToTerms)}
                  activeOpacity={0.85}
                >
                  <View style={[styles.checkbox, agreeToTerms && styles.checkboxChecked]}>
                    {agreeToTerms && (
                      <Ionicons name="checkmark" size={14} color={colors.white} />
                    )}
                  </View>
                  <View style={styles.termsTextContainer}>
                    <Text style={styles.termsText}>I agree to the </Text>
                    <TouchableOpacity onPress={() => navigation.navigate('TermsConditions')} activeOpacity={0.85}>
                      <Text style={[styles.linkText, { color: accentColor }]}>Terms & Conditions</Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              </View>

              <View style={styles.secondaryActions}>
                <Text style={styles.secondaryText}>Need an account?</Text>
                <TouchableOpacity onPress={() => navigation.navigate('Register')} activeOpacity={0.85}>
                  <Text style={[styles.linkText, styles.inlineAccent]}>Register</Text>
                </TouchableOpacity>
              </View>
            </BlurView>

            <View style={styles.disclaimerBox}>
              <Ionicons name="shield-checkmark" size={16} color={colors.white} style={styles.disclaimerIcon} />
              <Text style={styles.disclaimerText}>Admin-verifed payments. Secure student housing for Zambian students.</Text>
            </View>
            </Animated.View>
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
  animatedContainer: {
    gap: spacing['2xl'],
  },
  header: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    fontSize: typography['4xl'],
    fontWeight: typography.bold,
    color: colors.white,
    letterSpacing: 0.5,
  },
  subtitle: {
    fontSize: typography.base,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  glassCard: {
    marginHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    borderRadius: 40,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(255,255,255,0.08)',
    shadowColor: '#120028',
    shadowOpacity: 0.45,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 18 },
    overflow: 'hidden',
    gap: spacing.md,
  },
  avatarBadge: {
    alignSelf: 'center',
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
    gap: spacing.md,
  },
  rememberMeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.xs,
  },
  checkboxChecked: {
    backgroundColor: 'rgba(76, 225, 165, 0.35)',
    borderColor: '#10B981',
  },
  rememberMeText: {
    fontSize: typography.sm,
    color: 'rgba(255,255,255,0.8)',
  },
  forgotPasswordLink: {
    alignSelf: 'flex-end',
    marginTop: spacing.xs,
  },
  linkText: {
    fontSize: typography.sm,
    color: '#D8B4FE',
    fontWeight: typography.semibold,
  },
  inlineAccent: {
    color: '#FACA15',
  },
  primaryButton: {
    borderRadius: 999,
    overflow: 'hidden',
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
  disclaimerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
    marginHorizontal: spacing['3xl'],
  },
  disclaimerIcon: {
    opacity: 0.85,
  },
  disclaimerText: {
    fontSize: typography.xs,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    flex: 1,
  },
  termsContainer: {
    marginTop: spacing.md,
    marginHorizontal: spacing.lg,
  },
  termsCheckbox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  termsTextContainer: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: spacing.xs,
  },
  termsText: {
    fontSize: typography.sm,
    color: 'rgba(255,255,255,0.8)',
  },
});
