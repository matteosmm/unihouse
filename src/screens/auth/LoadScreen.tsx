import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  Animated,
  Easing,
  TouchableOpacity,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';

/**
 * Branded landing screen, shown once before the sign in / sign up chooser.
 *
 * The artwork is 16:9 but phones are taller, so it is drawn with `contain` on
 * black rather than `cover`: cropping would eat the tagline at the bottom and
 * the logo at the top, which is the whole point of the image. The black
 * letterbox is deliberate - it matches the native splash colour, so the launch
 * sequence reads as one continuous black backdrop rather than three screens.
 *
 * Every animation here uses only opacity and transform, so all of it runs on
 * the native driver and stays smooth while the JS thread is still busy
 * restoring the session.
 */

/** How long the loading sweep runs before the call to action is revealed. */
const LOADING_MS = 1800;

const TRACK_WIDTH = 150;
const SHEEN_WIDTH = 64;

export const LoadScreen = () => {
  const navigation = useNavigation() as any;
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);

  const artOpacity = useRef(new Animated.Value(0)).current;
  const artScale = useRef(new Animated.Value(1.06)).current;
  const loaderOpacity = useRef(new Animated.Value(0)).current;
  const sheenX = useRef(new Animated.Value(-SHEEN_WIDTH)).current;
  const ctaOpacity = useRef(new Animated.Value(0)).current;
  const ctaY = useRef(new Animated.Value(28)).current;
  const ctaPulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // The artwork settles in rather than snapping: a slow scale-down from
    // 1.06 reads as the image coming to rest.
    Animated.parallel([
      Animated.timing(artOpacity, {
        toValue: 1,
        duration: 900,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(artScale, {
        toValue: 1,
        duration: 1400,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(loaderOpacity, {
        toValue: 1,
        duration: 500,
        delay: 300,
        useNativeDriver: true,
      }),
    ]).start();

    // Indeterminate sweep. Translating a gradient inside a clipped track keeps
    // this to a single transform - animating width would drop it onto the JS
    // thread for no visual gain.
    const sweep = Animated.loop(
      Animated.timing(sheenX, {
        toValue: TRACK_WIDTH,
        duration: 1100,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    sweep.start();

    const revealTimer = setTimeout(() => {
      setReady(true);
      sweep.stop();

      Animated.parallel([
        Animated.timing(loaderOpacity, {
          toValue: 0,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.timing(ctaOpacity, {
          toValue: 1,
          duration: 420,
          useNativeDriver: true,
        }),
        Animated.spring(ctaY, {
          toValue: 0,
          friction: 7,
          tension: 60,
          useNativeDriver: true,
        }),
      ]).start(() => {
        // A slow breath on the button so it reads as tappable without
        // demanding attention.
        Animated.loop(
          Animated.sequence([
            Animated.timing(ctaPulse, {
              toValue: 1,
              duration: 1400,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(ctaPulse, {
              toValue: 0,
              duration: 1400,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
          ])
        ).start();
      });
    }, LOADING_MS);

    return () => {
      clearTimeout(revealTimer);
      sweep.stop();
    };
  }, [artOpacity, artScale, ctaOpacity, ctaPulse, ctaY, loaderOpacity, sheenX]);

  const proceed = () => {
    // replace, not navigate: nobody should be able to swipe back into a
    // loading screen.
    navigation.replace('Intro');
  };

  const pulseScale = ctaPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.035],
  });

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      <Animated.Image
        source={require('../../../assets/load_screen.png')}
        style={[
          styles.art,
          { opacity: artOpacity, transform: [{ scale: artScale }] },
        ]}
        resizeMode="contain"
        accessibilityRole="image"
        accessibilityLabel="UniHouse - find, book, live"
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 36 }]}>
        {!ready && (
          <Animated.View style={{ opacity: loaderOpacity, alignItems: 'center' }}>
            <View style={styles.track}>
              <Animated.View
                style={[styles.sheenWrap, { transform: [{ translateX: sheenX }] }]}
              >
                <LinearGradient
                  colors={[
                    'rgba(255,255,255,0)',
                    'rgba(255,255,255,0.85)',
                    'rgba(255,255,255,0)',
                  ]}
                  start={{ x: 0, y: 0.5 }}
                  end={{ x: 1, y: 0.5 }}
                  style={styles.sheen}
                />
              </Animated.View>
            </View>
            <Text style={styles.loadingText}>Getting things ready</Text>
          </Animated.View>
        )}

        {ready && (
          <Animated.View
            style={{
              opacity: ctaOpacity,
              transform: [{ translateY: ctaY }, { scale: pulseScale }],
            }}
          >
            <TouchableOpacity
              style={styles.cta}
              onPress={proceed}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Get started"
            >
              <Text style={styles.ctaText}>Get Started</Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </Animated.View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  art: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  track: {
    width: TRACK_WIDTH,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  sheenWrap: {
    width: SHEEN_WIDTH,
    height: '100%',
    marginLeft: -SHEEN_WIDTH,
  },
  sheen: {
    flex: 1,
  },
  loadingText: {
    marginTop: 14,
    fontSize: 12,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.65)',
    fontWeight: '600',
  },
  // Transparent by design: the artwork shows through, and the border plus a
  // faint white wash keep it legible over both the light and dark parts of it.
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
    paddingHorizontal: 44,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.6)',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
});

export default LoadScreen;
