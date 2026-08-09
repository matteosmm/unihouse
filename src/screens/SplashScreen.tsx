import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Image, Dimensions, Animated, Easing } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';

const { width, height } = Dimensions.get('window');
const LOGO_SIZE = width * 0.4;

// Housing-related floating icons (emoji-based for simplicity)
const FLOATING_ICONS = ['🏠', '🏢', '🔑', '🛋️', '🛏️', '📍', '⭐', '💼'];

interface SplashScreenProps {
  onFinish: () => void;
}

// Floating Icon Component
const FloatingIcon = ({ icon, delay, startX, startY }: { icon: string; delay: number; startX: number; startY: number }) => {
  const translateY = useRef(new Animated.Value(0)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.5)).current;

  useEffect(() => {
    const animationTimeout = setTimeout(() => {
      // Fade in
      Animated.timing(opacity, {
        toValue: 0.6,
        duration: 800,
        useNativeDriver: true,
      }).start();

      Animated.timing(scale, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }).start();

      // Floating animation
      Animated.loop(
        Animated.parallel([
          Animated.sequence([
            Animated.timing(translateY, {
              toValue: -20,
              duration: 2000 + Math.random() * 1000,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(translateY, {
              toValue: 20,
              duration: 2000 + Math.random() * 1000,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.timing(translateX, {
              toValue: 10,
              duration: 3000 + Math.random() * 1000,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(translateX, {
              toValue: -10,
              duration: 3000 + Math.random() * 1000,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
          ]),
        ])
      ).start();
    }, delay);

    return () => clearTimeout(animationTimeout);
  }, []);

  return (
    <Animated.View
      style={[
        styles.floatingIcon,
        {
          left: startX,
          top: startY,
          opacity,
          transform: [{ translateY }, { translateX }, { scale }],
        },
      ]}
    >
      <Text style={styles.iconEmoji}>{icon}</Text>
    </Animated.View>
  );
};

export const SplashScreen = ({ onFinish }: SplashScreenProps) => {
  // Animation values
  const logoScale = useRef(new Animated.Value(0)).current;
  const logoRotation = useRef(new Animated.Value(0)).current;
  const ringScale = useRef(new Animated.Value(0.8)).current;
  const ringOpacity = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const textSlide = useRef(new Animated.Value(30)).current;
  const fadeOut = useRef(new Animated.Value(1)).current;
  const glowOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Start animations sequence
    Animated.sequence([
      // Logo entrance with spring effect
      Animated.parallel([
        Animated.spring(logoScale, {
          toValue: 1,
          friction: 4,
          tension: 40,
          useNativeDriver: true,
        }),
        Animated.timing(logoRotation, {
          toValue: 1,
          duration: 800,
          easing: Easing.out(Easing.back(1.5)),
          useNativeDriver: true,
        }),
      ]),
      // Ring pulse and glow
      Animated.parallel([
        Animated.timing(ringOpacity, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true,
        }),
        Animated.timing(glowOpacity, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
      // Text slide up
      Animated.parallel([
        Animated.timing(textOpacity, {
          toValue: 1,
          duration: 500,
          useNativeDriver: true,
        }),
        Animated.spring(textSlide, {
          toValue: 0,
          friction: 8,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    // Continuous ring pulsing
    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(ringScale, {
          toValue: 1.15,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(ringScale, {
          toValue: 0.85,
          duration: 1200,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    pulseAnimation.start();

    // Fade out and finish after delay
    const timer = setTimeout(() => {
      Animated.timing(fadeOut, {
        toValue: 0,
        duration: 500,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start(() => {
        onFinish();
      });
    }, 3500);

    return () => {
      clearTimeout(timer);
      pulseAnimation.stop();
    };
  }, [onFinish]);

  const spinInterpolation = logoRotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['-10deg', '0deg'],
  });

  return (
    <Animated.View style={[styles.container, { opacity: fadeOut }]}>
      {/* The same building photograph the auth screens use, so the launch runs
          on one backdrop from here through the load screen to sign in.

          It is the bundled asset, not the remote Unsplash photo this screen
          originally had - that was a network fetch on the very first frame of
          app launch for an image that showed nothing at all offline. This one
          is in the binary and paints immediately. The scrim is heavy because
          the logo, floating icons and white type all have to stay readable
          over it. */}
      <View style={styles.backdrop}>
        <StatusBar style="light" />

        <Image
          source={require('../../assets/intro-background.jpg')}
          style={styles.backdropImage}
          resizeMode="cover"
        />
        <LinearGradient
          colors={['rgba(0,0,0,0.72)', 'rgba(0,0,0,0.82)', 'rgba(0,0,0,0.92)']}
          style={StyleSheet.absoluteFill}
        />

        {/* Floating housing icons */}
        <FloatingIcon icon="🏠" delay={200} startX={width * 0.1} startY={height * 0.12} />
        <FloatingIcon icon="🏢" delay={400} startX={width * 0.75} startY={height * 0.08} />
        <FloatingIcon icon="🔑" delay={100} startX={width * 0.85} startY={height * 0.25} />
        <FloatingIcon icon="🛋️" delay={600} startX={width * 0.05} startY={height * 0.35} />
        <FloatingIcon icon="🛏️" delay={300} startX={width * 0.8} startY={height * 0.55} />
        <FloatingIcon icon="📍" delay={500} startX={width * 0.1} startY={height * 0.65} />
        <FloatingIcon icon="⭐" delay={350} startX={width * 0.78} startY={height * 0.75} />
        <FloatingIcon icon="💼" delay={450} startX={width * 0.15} startY={height * 0.82} />

        {/* Decorative background circles */}
        <View style={styles.decorativeCircle1} />
        <View style={styles.decorativeCircle2} />
        <View style={styles.decorativeCircle3} />

        {/* Main content */}
        <View style={styles.content}>
          {/* Pulsing ring behind logo */}
          <Animated.View
            style={[
              styles.pulsingRing,
              {
                opacity: ringOpacity,
                transform: [{ scale: ringScale }],
              },
            ]}
          />

          {/* Glow effect */}
          <Animated.View
            style={[
              styles.glowEffect,
              { opacity: glowOpacity },
            ]}
          />

          {/* Logo Container */}
          <Animated.View
            style={[
              styles.logoContainer,
              {
                transform: [
                  { scale: logoScale },
                  { rotate: spinInterpolation },
                ],
              },
            ]}
          >
            <LinearGradient
              colors={['#FFFFFF', '#F0F0F0', '#E8E8E8']}
              style={styles.logoGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Image
                source={require('../../assets/splash-icon.png')}
                style={styles.logo}
                resizeMode="contain"
              />
            </LinearGradient>
          </Animated.View>

          {/* App name with animation */}
          <Animated.View
            style={[
              styles.titleContainer,
              {
                opacity: textOpacity,
                transform: [{ translateY: textSlide }],
              },
            ]}
          >
            <Text style={styles.appName}>UniHouse</Text>
            <Text style={styles.tagline}>Find Your Perfect Student Home</Text>
          </Animated.View>
        </View>

        {/* Bottom branding */}
        <Animated.View
          style={[
            styles.bottomContainer,
            {
              opacity: textOpacity,
              transform: [{ translateY: textSlide }],
            },
          ]}
        >
          <View style={styles.dividerContainer}>
            <View style={styles.dividerLine} />
            <Text style={styles.fromText}>FROM</Text>
            <View style={styles.dividerLine} />
          </View>
          <Text style={styles.companyText}>QUANTUM DIGITAL LABS × ZENEXA DIGITAL LABS</Text>
        </Animated.View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  backdrop: {
    flex: 1,
    backgroundColor: '#000000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backdropImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  floatingIcon: {
    position: 'absolute',
    zIndex: 1,
  },
  iconEmoji: {
    fontSize: 28,
    textShadowColor: 'rgba(0, 0, 0, 0.3)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 5,
  },
  decorativeCircle1: {
    position: 'absolute',
    width: width * 0.8,
    height: width * 0.8,
    borderRadius: width * 0.4,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    top: -width * 0.2,
    right: -width * 0.3,
  },
  decorativeCircle2: {
    position: 'absolute',
    width: width * 0.6,
    height: width * 0.6,
    borderRadius: width * 0.3,
    backgroundColor: 'rgba(255, 255, 255, 0.015)',
    bottom: height * 0.15,
    left: -width * 0.25,
  },
  decorativeCircle3: {
    position: 'absolute',
    width: width * 0.4,
    height: width * 0.4,
    borderRadius: width * 0.2,
    backgroundColor: 'rgba(79, 172, 254, 0.05)',
    top: height * 0.35,
    right: -width * 0.15,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulsingRing: {
    position: 'absolute',
    width: LOGO_SIZE + 40,
    height: LOGO_SIZE + 40,
    borderRadius: (LOGO_SIZE + 40) / 2,
    borderWidth: 2,
    borderColor: 'rgba(79, 172, 254, 0.4)',
  },
  glowEffect: {
    position: 'absolute',
    width: LOGO_SIZE + 80,
    height: LOGO_SIZE + 80,
    borderRadius: (LOGO_SIZE + 80) / 2,
    backgroundColor: 'rgba(79, 172, 254, 0.08)',
  },
  logoContainer: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    // Full circle rather than a rounded square. Half the box size is what
    // makes it round; anything less leaves visible corners.
    borderRadius: LOGO_SIZE / 2,
    overflow: 'hidden',
    // Shadow for iOS
    shadowColor: '#4facfe',
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowOpacity: 0.3,
    shadowRadius: 25,
    // Shadow for Android
    elevation: 20,
  },
  logoGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: LOGO_SIZE * 0.75,
    height: LOGO_SIZE * 0.75,
  },
  titleContainer: {
    marginTop: 40,
    alignItems: 'center',
  },
  appName: {
    fontSize: 36,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 2,
    textShadowColor: 'rgba(79, 172, 254, 0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  tagline: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.6)',
    marginTop: 8,
    letterSpacing: 1,
    fontWeight: '400',
  },
  bottomContainer: {
    paddingBottom: 50,
    alignItems: 'center',
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  dividerLine: {
    width: 30,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  fromText: {
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.4)',
    letterSpacing: 4,
    marginHorizontal: 12,
    fontWeight: '500',
  },
  companyText: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.7)',
    letterSpacing: 1.4,
    textAlign: 'center',
  },
});

export default SplashScreen;
