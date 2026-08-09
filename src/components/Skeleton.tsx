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

/**
 * A row: square thumbnail, two lines of text, a trailing value.
 *
 * Covers most of the app's lists - bookings, chats, manage-listings,
 * marketplace in list mode, payments. Kept deliberately generic rather than
 * one placeholder per screen: the point is to hold the layout still, and a
 * near-enough shape does that as well as an exact one.
 */
export const SkeletonRow: React.FC<{ avatar?: boolean; lines?: number; style?: any }> = ({
  avatar = true,
  lines = 2,
  style,
}) => {
  const { isDarkMode, theme } = useTheme();
  return (
    <View
      style={[
        styles.row,
        { backgroundColor: isDarkMode ? theme.card : '#FFFFFF' },
        style,
      ]}
    >
      {avatar && <Skeleton width={52} height={52} radius={14} />}
      <View style={styles.rowBody}>
        <Skeleton width="70%" height={13} radius={6} />
        {Array.from({ length: Math.max(lines - 1, 0) }).map((_, i) => (
          <Skeleton
            key={i}
            width={i === 0 ? '45%' : '58%'}
            height={10}
            radius={5}
            style={{ marginTop: 8 }}
          />
        ))}
      </View>
      <Skeleton width={44} height={12} radius={6} />
    </View>
  );
};

/** A stack of rows. */
export const SkeletonList: React.FC<{
  count?: number;
  avatar?: boolean;
  lines?: number;
}> = ({ count = 6, avatar = true, lines = 2 }) => (
  <View style={styles.list}>
    {Array.from({ length: count }).map((_, i) => (
      <SkeletonRow key={i} avatar={avatar} lines={lines} style={styles.listItem} />
    ))}
  </View>
);

/** Hero image, title block and a paragraph - listing and item detail screens. */
export const SkeletonDetail: React.FC = () => (
  <View style={styles.detail}>
    <Skeleton height={240} radius={0} />
    <View style={styles.detailBody}>
      <Skeleton width="65%" height={20} radius={8} />
      <Skeleton width="40%" height={14} radius={6} style={{ marginTop: 12 }} />
      <Skeleton width="30%" height={24} radius={8} style={{ marginTop: 20 }} />
      <View style={styles.detailChips}>
        <Skeleton width={84} height={32} radius={999} />
        <Skeleton width={84} height={32} radius={999} />
        <Skeleton width={84} height={32} radius={999} />
      </View>
      <Skeleton width="100%" height={11} radius={5} style={{ marginTop: 22 }} />
      <Skeleton width="94%" height={11} radius={5} style={{ marginTop: 9 }} />
      <Skeleton width="86%" height={11} radius={5} style={{ marginTop: 9 }} />
    </View>
  </View>
);

/** A row of dashboard stat tiles. */
export const SkeletonStats: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <View style={styles.stats}>
    {Array.from({ length: count }).map((_, i) => (
      <Skeleton key={i} width="48%" height={92} radius={18} style={{ marginBottom: 12 }} />
    ))}
  </View>
);

/**
 * Chat bubbles, alternating sides.
 *
 * Anchored to the bottom the way a real thread is, so the placeholder does not
 * jump to the top and then snap down when the messages land.
 */
export const SkeletonChat: React.FC<{ count?: number }> = ({ count = 6 }) => (
  <View style={styles.chat}>
    {Array.from({ length: count }).map((_, i) => {
      const mine = i % 3 === 1;
      return (
        <View key={i} style={[styles.bubbleRow, mine && styles.bubbleRowMine]}>
          <Skeleton
            width={`${52 + ((i * 13) % 28)}%`}
            height={i % 4 === 0 ? 56 : 38}
            radius={18}
          />
        </View>
      );
    })}
  </View>
);

const styles = StyleSheet.create({
  card: { borderRadius: 22, padding: 8 },
  cardBody: { paddingHorizontal: 4, paddingTop: 10, paddingBottom: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  gridItem: { width: '48%', marginBottom: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    padding: 12,
  },
  rowBody: { flex: 1 },
  list: { paddingHorizontal: 0 },
  listItem: { marginBottom: 12 },
  detail: { flex: 1 },
  detailBody: { padding: 20 },
  detailChips: { flexDirection: 'row', gap: 10, marginTop: 18 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  chat: { flex: 1, justifyContent: 'flex-end', padding: 16, gap: 12 },
  bubbleRow: { alignItems: 'flex-start' },
  bubbleRowMine: { alignItems: 'flex-end' },
});
