import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ImageBackground,
  StatusBar,
  Animated,
  Easing,
  TouchableOpacity,
  Dimensions,
  Image,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useNavigation } from '@react-navigation/native';
import { colors, spacing, typography } from '../../theme';

const { height } = Dimensions.get('window');

/** Height of the curved white sheet that overlaps the hero image. */
const SHEET_HEIGHT = Math.max(320, height * 0.42);

export const IntroScreen = () => {
  const navigation = useNavigation() as any;

  // One driver per stage keeps the choreography readable: the sheet rises,
  // then the badge pops, then the copy and buttons fade up in sequence.
  const sheetY = useRef(new Animated.Value(SHEET_HEIGHT)).current;
  const badgeScale = useRef(new Animated.Value(0.4)).current;
  const badgeOpacity = useRef(new Animated.Value(0)).current;
  const copyY = useRef(new Animated.Value(24)).current;
  const copyOpacity = useRef(new Animated.Value(0)).current;
  const buttonsY = useRef(new Animated.Value(20)).current;
  const buttonsOpacity = useRef(new Animated.Value(0)).current;
  const heroScale = useRef(new Animated.Value(1.12)).current;

  useEffect(() => {
    Animated.sequence([
      // Slow Ken Burns push-in on the hero, running alongside the sheet.
      Animated.parallel([
        Animated.timing(heroScale, {
          toValue: 1,
          duration: 5000,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(sheetY, {
          toValue: 0,
          duration: 700,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    Animated.sequence([
      Animated.delay(420),
      Animated.parallel([
        Animated.spring(badgeScale, {
          toValue: 1,
          friction: 5,
          tension: 90,
          useNativeDriver: true,
        }),
        Animated.timing(badgeOpacity, {
          toValue: 1,
          duration: 320,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(copyY, {
          toValue: 0,
          duration: 460,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(copyOpacity, {
          toValue: 1,
          duration: 460,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(buttonsY, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(buttonsOpacity, {
          toValue: 1,
          duration: 420,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, []);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      {/* Hero */}
      <Animated.View style={[styles.heroWrap, { transform: [{ scale: heroScale }] }]}>
        <ImageBackground
          source={require('../../../assets/intro-background.jpg')}
          style={styles.hero}
          resizeMode="cover"
        >
          <LinearGradient
            colors={['rgba(0,0,0,0.35)', 'rgba(0,0,0,0.15)', 'rgba(0,0,0,0.35)']}
            style={StyleSheet.absoluteFill}
          />
        </ImageBackground>
      </Animated.View>

      {/* Curved sheet */}
      <Animated.View style={[styles.sheet, { transform: [{ translateY: sheetY }] }]}>
        {/* Logo badge straddling the curve */}
        <Animated.View
          style={[
            styles.badge,
            { opacity: badgeOpacity, transform: [{ scale: badgeScale }] },
          ]}
        >
          <View style={styles.badgeInner}>
            <Image
              source={require('../../../assets/icon.png')}
              style={styles.badgeLogo}
              resizeMode="cover"
            />
          </View>
          <Text style={styles.badgeName}>UNIHOUSE</Text>
          <Text style={styles.badgeTag}>Student Housing</Text>
        </Animated.View>

        <Animated.View
          style={{ opacity: copyOpacity, transform: [{ translateY: copyY }], alignItems: 'center' }}
        >
          <Text style={styles.title}>WELCOME</Text>
          <Text style={styles.subtitle}>Find your next space, feel at home</Text>
          <Text style={styles.subtitle}>Where comfort meets convenience</Text>
        </Animated.View>

        <Animated.View
          style={[
            styles.buttons,
            { opacity: buttonsOpacity, transform: [{ translateY: buttonsY }] },
          ]}
        >
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => navigation.navigate('Login')}
            activeOpacity={0.88}
            accessibilityRole="button"
          >
            <Text style={styles.primaryText}>Login</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => navigation.navigate('Register')}
            activeOpacity={0.88}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryText}>Sign Up</Text>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.primaryDark },
  heroWrap: { ...StyleSheet.absoluteFillObject },
  hero: { flex: 1 },

  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: SHEET_HEIGHT,
    backgroundColor: colors.white,
    borderTopLeftRadius: 150,
    borderTopRightRadius: 150,
    paddingTop: 96,
    paddingBottom: spacing['2xl'],
    paddingHorizontal: spacing['2xl'],
    alignItems: 'center',
  },

  badge: {
    position: 'absolute',
    top: -46,
    alignItems: 'center',
  },
  badgeInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: colors.white,
    // Clip the square app icon into the circular badge.
    overflow: 'hidden',
  },
  badgeLogo: {
    width: '100%',
    height: '100%',
  },
  badgeName: {
    marginTop: spacing.sm,
    fontSize: typography.lg,
    fontWeight: typography.bold,
    letterSpacing: 2,
    color: colors.black,
  },
  badgeTag: {
    fontSize: 11,
    letterSpacing: 1,
    color: colors.gray,
    marginTop: 2,
  },

  title: {
    fontSize: 32,
    fontWeight: typography.bold,
    letterSpacing: 3,
    color: colors.black,
    marginBottom: spacing.md,
  },
  subtitle: {
    fontSize: typography.sm,
    color: colors.secondaryText,
    textAlign: 'center',
    lineHeight: 21,
  },

  buttons: {
    width: '100%',
    marginTop: spacing.xl,
    gap: spacing.md,
  },
  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryText: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.bold,
  },
  secondaryBtn: {
    backgroundColor: colors.white,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.lightGray,
  },
  secondaryText: {
    color: colors.black,
    fontSize: typography.base,
    fontWeight: typography.bold,
  },
});
