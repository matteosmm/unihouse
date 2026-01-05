import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ImageBackground, StatusBar, Animated, Easing, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { Button } from '../../components/Button';
import { colors, spacing, typography, borderRadius, shadows } from '../../theme';

type AuthStackParamList = {
  Intro: undefined;
  Login: undefined;
  Register: undefined;
};

export const IntroScreen = () => {
  const navigation = useNavigation<StackNavigationProp<AuthStackParamList>>();
  const [showContent, setShowContent] = useState(false);

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const buttonFadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.9)).current;
  const badge1Anim = useRef(new Animated.Value(100)).current;
  const badge2Anim = useRef(new Animated.Value(100)).current;
  const badge3Anim = useRef(new Animated.Value(100)).current;
  const badge1FadeAnim = useRef(new Animated.Value(0)).current;
  const badge2FadeAnim = useRef(new Animated.Value(0)).current;
  const badge3FadeAnim = useRef(new Animated.Value(0)).current;
  const locationAnim = useRef(new Animated.Value(-50)).current;
  const locationFadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Delay then animate content in
    setTimeout(() => {
      setShowContent(true);
      
      // Location badge animation
      Animated.parallel([
        Animated.timing(locationAnim, {
          toValue: 0,
          duration: 600,
          useNativeDriver: true,
          easing: Easing.out(Easing.cubic),
        }),
        Animated.timing(locationFadeAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ]).start();

      // Main content animation with scale
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
          easing: Easing.out(Easing.cubic),
        }),
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 800,
          useNativeDriver: true,
          easing: Easing.out(Easing.cubic),
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
          easing: Easing.out(Easing.cubic),
        }),
      ]).start(() => {
        // Staggered badge animations
        Animated.stagger(150, [
          Animated.parallel([
            Animated.timing(badge1Anim, {
              toValue: 0,
              duration: 500,
              useNativeDriver: true,
              easing: Easing.out(Easing.cubic),
            }),
            Animated.timing(badge1FadeAnim, {
              toValue: 1,
              duration: 500,
              useNativeDriver: true,
            }),
          ]),
          Animated.parallel([
            Animated.timing(badge2Anim, {
              toValue: 0,
              duration: 500,
              useNativeDriver: true,
              easing: Easing.out(Easing.cubic),
            }),
            Animated.timing(badge2FadeAnim, {
              toValue: 1,
              duration: 500,
              useNativeDriver: true,
            }),
          ]),
          Animated.parallel([
            Animated.timing(badge3Anim, {
              toValue: 0,
              duration: 500,
              useNativeDriver: true,
              easing: Easing.out(Easing.cubic),
            }),
            Animated.timing(badge3FadeAnim, {
              toValue: 1,
              duration: 500,
              useNativeDriver: true,
            }),
          ]),
        ]).start(() => {
          // Show buttons after badges
          Animated.timing(buttonFadeAnim, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }).start();
        });
      });
    }, 500);
  }, []);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <ImageBackground
        source={require('../../../assets/intro-background.jpg')}
        style={styles.background}
        resizeMode="cover"
      >
        <LinearGradient
          colors={['rgba(0,0,0,0.1)', 'rgba(0,0,0,0.6)', 'rgba(0,0,0,0.85)']}
          locations={[0, 0.5, 1]}
          style={styles.overlay}
        >
          {/* Location badge */}
          <View style={styles.topSection}>
            <Animated.View
              style={[
                styles.locationBadge,
                {
                  opacity: locationFadeAnim,
                  transform: [{ translateY: locationAnim }],
                },
              ]}
            >
              <Text style={styles.locationText}>Zambia</Text>
            </Animated.View>
          </View>

          {/* Main content */}
          <View style={styles.content}>
            {showContent && (
              <>
                <Animated.View
                  style={[
                    styles.textContainer,
                    {
                      opacity: fadeAnim,
                      transform: [
                        { translateY: slideAnim },
                        { scale: scaleAnim },
                      ],
                    },
                  ]}
                >
                  <Text style={styles.title}>Welcome to</Text>
                  <Text style={styles.titleHighlight}>UniHouse</Text>
                  <Text style={styles.subtitle}>
                    Your trusted student housing platform connecting you with quality accommodations
                  </Text>
                </Animated.View>

                {/* Feature Badges */}
                <View style={styles.featuresContainer}>
                  <Animated.View
                    style={[
                      styles.featureBadge,
                      {
                        opacity: badge1FadeAnim,
                        transform: [{ translateY: badge1Anim }],
                      },
                    ]}
                  >
                    <Text style={styles.featureIcon}>✓</Text>
                    <Text style={styles.featureText}>Verified Listings</Text>
                  </Animated.View>

                  <Animated.View
                    style={[
                      styles.featureBadge,
                      {
                        opacity: badge2FadeAnim,
                        transform: [{ translateY: badge2Anim }],
                      },
                    ]}
                  >
                    <Text style={styles.featureIcon}>💰</Text>
                    <Text style={styles.featureText}>Affordable Prices</Text>
                  </Animated.View>

                  <Animated.View
                    style={[
                      styles.featureBadge,
                      {
                        opacity: badge3FadeAnim,
                        transform: [{ translateY: badge3Anim }],
                      },
                    ]}
                  >
                    <Text style={styles.featureIcon}>👥</Text>
                    <Text style={styles.featureText}>Student Community</Text>
                  </Animated.View>
                </View>
              </>
            )}

            <Animated.View style={[styles.buttonsContainer, { opacity: buttonFadeAnim }]}>
              <Button
                title="Get Started"
                onPress={() => navigation.navigate('Register')}
                variant="white"
                size="large"
                fullWidth
                rounded
              />
              
              <TouchableOpacity
                style={styles.loginButton}
                onPress={() => navigation.navigate('Login')}
                activeOpacity={0.8}
              >
                <Text style={styles.loginText}>Login</Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
        </LinearGradient>
      </ImageBackground>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.black,
  },
  background: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
    paddingTop: 60,
    paddingBottom: spacing['2xl'],
    paddingHorizontal: spacing.xl,
  },
  topSection: {
    alignItems: 'flex-start',
  },
  locationBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
  },
  locationText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  content: {
    gap: spacing.xl,
  },
  textContainer: {
    gap: spacing.sm,
  },
  title: {
    color: colors.white,
    fontSize: 40,
    fontWeight: typography.bold,
    lineHeight: 48,
  },
  titleHighlight: {
    color: colors.white,
    fontSize: 40,
    fontWeight: typography.bold,
    lineHeight: 48,
  },
  subtitle: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: typography.base,
    marginTop: spacing.sm,
    lineHeight: 24,
  },
  buttonsContainer: {
    gap: spacing.md,
  },

  loginButton: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  loginText: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  featuresContainer: {
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  featureBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.xl,
    gap: spacing.md,
  },
  featureIcon: {
    fontSize: 20,
  },
  featureText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
});
