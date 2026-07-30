import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../context/ThemeContext';

interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  radius?: number;
  /** Matches the repo convention of permissive style props. */
  style?: any;
}

/**
 * Shimmer placeholder used while content loads.
 *
 * A gradient sweeps across the block using a transform, which the native
 * driver can handle, so the animation stays on the UI thread and does not
 * stutter while the screen is fetching data.
 */
export const Skeleton: React.FC<SkeletonProps> = ({
  width = '100%',
  height = 16,
  radius = 8,
  style,
}) => {
  const { isDarkMode, theme } = useTheme();
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 1200,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [shimmer]);

  const translateX = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-260, 260],
  });

  const base = isDarkMode ? theme.card : '#E9ECEF';
  const highlight = isDarkMode ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.85)';

  return (
    <View
      style={[
        { width, height, borderRadius: radius, backgroundColor: base, overflow: 'hidden' },
        style,
      ]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX }] }]}>
        <LinearGradient
          colors={['transparent', highlight, 'transparent']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
};

/** Placeholder shaped like a listing card in the discover grid. */
export const SkeletonListingCard: React.FC<{ style?: any }> = ({ style }) => {
  const { isDarkMode, theme } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: isDarkMode ? theme.card : '#FFFFFF' },
        style,
      ]}
    >
      <Skeleton height={132} radius={18} />
      <View style={styles.cardBody}>
        <Skeleton width="80%" height={13} radius={6} />
        <Skeleton width="55%" height={11} radius={6} style={{ marginTop: 7 }} />
      </View>
    </View>
  );
};

/** A two-column grid of card placeholders. */
export const SkeletonGrid: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <View style={styles.grid}>
    {Array.from({ length: count }).map((_, i) => (
      <SkeletonListingCard key={i} style={styles.gridItem} />
    ))}
  </View>
);

const styles = StyleSheet.create({
  card: { borderRadius: 22, padding: 8 },
  cardBody: { paddingHorizontal: 4, paddingTop: 10, paddingBottom: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  gridItem: { width: '48%', marginBottom: 14 },
});
