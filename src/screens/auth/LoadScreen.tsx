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
 * Two layers. Underneath, the tall-building photograph, which shows through
 * anywhere the artwork PNG is transparent. On top, the branded artwork drawn
 * with `cover` so it fills the screen edge to edge on every aspect ratio -
 * `contain` left visible bands above and below it on tall phones, which is
 * what "not fitting the screen" was. Cover crops the long edge instead, so
 * the artwork's own margins absorb the difference rather than the layout.
 *
 * The call to action is mounted from the first frame and only changes label.
 * Mounting it on a timer meant anything that delayed that timer left the
 * screen with no way forward, and a control that arrives late reads as one
 * that was never there.
 *
 * Every animation here uses only opacity and transform, so all of it runs on
 * the native driver and stays smooth while the JS thread is still busy
 * restoring the session.
 */

/** How long the loading sweep runs before the call to action is revealed. */
const LOADING_MS = 900;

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

      {/* Backdrop: the building fills the screen, scrimmed down so the brand
          art in front of it stays the thing you look at. */}
      <Animated.Image
        source={require('../../../assets/intro-background.jpg')}
        style={[styles.backdrop, { transform: [{ scale: artScale }] }]}
        resizeMode="cover"
        accessible={false}
      />
      <LinearGradient
        colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0.72)', 'rgba(0,0,0,0.9)']}
        style={StyleSheet.absoluteFill}
      />

      <Animated.Image
        source={require('../../../assets/load_screen.png')}
        style={[
          styles.art,
          { opacity: artOpacity, transform: [{ scale: artScale }] },
        ]}
        resizeMode="cover"
        accessibilityRole="image"
        accessibilityLabel="UniHouse - find, book, live"
      />

      {/* The artwork now fills the screen, so its lower half is busy. This
          scrim darkens the band the button sits in and nothing else. */}
      <LinearGradient
        colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.88)']}
        style={styles.footerScrim}
        pointerEvents="none"
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 28 }]}>
        {/* The button is mounted from the first frame and only changes label.
            It used to be mounted by `ready`, so anything that stalled the
            timer left the screen with no way forward at all - and a control
            that appears late reads as one that is not there. */}
        <Animated.View
          style={{
            transform: [{ translateY: ctaY }, { scale: ready ? pulseScale : 1 }],
          }}
        >
          <TouchableOpacity
            style={[styles.cta, !ready && styles.ctaWaiting]}
            onPress={proceed}
            disabled={!ready}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityState={{ disabled: !ready }}
            accessibilityLabel={ready ? 'Get started' : 'Getting things ready'}
          >
            <Text style={styles.ctaText}>{ready ? 'Get Started' : 'Getting ready'}</Text>
            <Animated.View style={{ opacity: ctaOpacity }}>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </Animated.View>
          </TouchableOpacity>
        </Animated.View>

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
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  art: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  footerScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '38%',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    gap: 20,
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
  // Solid, not translucent. The bottom of the artwork is pale concrete, so a
  // white-on-glass button disappeared into it - the filled brand colour reads
  // against every part of the image behind it.
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 17,
    paddingHorizontal: 52,
    borderRadius: 999,
    backgroundColor: '#1A3C34',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.85)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  // Dimmed rather than hidden while the session restores, so the control sits
  // in the same place before and after - nothing appears or shifts.
  ctaWaiting: {
    backgroundColor: 'rgba(26,60,52,0.72)',
    borderColor: 'rgba(255,255,255,0.45)',
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
});

export default LoadScreen;
