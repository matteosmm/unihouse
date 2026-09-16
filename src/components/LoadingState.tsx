import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Modal } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { colors, spacing, typography } from '../theme';
import {
  SkeletonChat,
  SkeletonDetail,
  SkeletonGrid,
  SkeletonList,
  SkeletonStats,
} from './Skeleton';

export type LoadingShape = 'list' | 'grid' | 'detail' | 'stats' | 'chat' | 'spinner';

interface LoadingStateProps {
  /** Which placeholder to draw. Pick the one that matches the real content. */
  shape?: LoadingShape;
  /** How many placeholder rows/cards. Ignored by 'detail' and 'spinner'. */
  count?: number;
  /** Only shown by the 'spinner' shape - a skeleton says "loading" already. */
  message?: string;
  style?: any;
}

/**
 * What a screen renders while its first fetch is in flight.
 *
 * Prefer a skeleton over a spinner wherever the shape of the result is known.
 * A skeleton holds the layout still, so content appears in place instead of
 * shoving the screen around when it lands, and it makes the wait feel shorter
 * because there is something to read the structure of. A spinner is the
 * fallback for content with no predictable shape.
 *
 * This is deliberately only for the FIRST load. Refreshes belong on the
 * RefreshControl and follow-up pages belong at the foot of the list - replacing
 * content the user is already reading with a placeholder is worse than a brief
 * stale view.
 */
export const LoadingState: React.FC<LoadingStateProps> = ({
  shape = 'list',
  count,
  message,
  style,
}) => {
  const { theme } = useTheme();

  if (shape === 'spinner') {
    return (
      <View style={[styles.centred, style]}>
        <ActivityIndicator size="large" color={colors.primary} />
        {message ? (
          <Text style={[styles.message, { color: theme.textSecondary }]}>{message}</Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={[styles.fill, style]} accessibilityLabel="Loading">
      {shape === 'grid' && <SkeletonGrid count={count ?? 6} />}
      {shape === 'list' && <SkeletonList count={count ?? 6} />}
      {shape === 'stats' && <SkeletonStats count={count ?? 4} />}
      {shape === 'chat' && <SkeletonChat count={count ?? 6} />}
      {shape === 'detail' && <SkeletonDetail />}
    </View>
  );
};

interface EmptyStateProps {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  body?: string;
  style?: any;
}

/**
 * The other half of a loading state.
 *
 * A screen that finishes loading with nothing to show must say so. Without
 * this an empty list is indistinguishable from one that is still loading or
 * one that failed, and the user waits for something that is never coming.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon = 'file-tray-outline',
  title,
  body,
  style,
}) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.centred, style]}>
      <Ionicons name={icon} size={54} color={theme.textSecondary} />
      <Text style={[styles.emptyTitle, { color: theme.text }]}>{title}</Text>
      {body ? (
        <Text style={[styles.message, { color: theme.textSecondary }]}>{body}</Text>
      ) : null}
    </View>
  );
};

/**
 * A blocking overlay for an action the user started and must not interrupt -
 * uploading images, submitting a payment.
 *
 * Uses a Modal so it covers the whole screen including any header, and so
 * touches genuinely cannot reach what is underneath. An absolutely positioned
 * View would still let a stray tap through on some layouts.
 */
export const BlockingLoader: React.FC<{ visible: boolean; message?: string }> = ({
  visible,
  message,
}) => {
  const { theme } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.blocking}>
        <View style={[styles.blockingCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <ActivityIndicator size="large" color={theme.linkColor} />
          {message ? <Text style={[styles.blockingText, { color: theme.text }]}>{message}</Text> : null}
        </View>
      </View>
    </Modal>
  );
};

/** Footer for a list that is fetching its next page. */
export const LoadingMore: React.FC<{ visible: boolean }> = ({ visible }) =>
  visible ? (
    <View style={styles.more}>
      <ActivityIndicator size="small" color={colors.primary} />
    </View>
  ) : null;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centred: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  message: {
    fontSize: typography.sm,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
  },
  emptyTitle: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    textAlign: 'center',
  },
  blocking: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  blockingCard: {
    minWidth: 160,
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.xl,
  },
  blockingText: {
    fontSize: typography.sm,
    color: colors.darkGray,
    textAlign: 'center',
  },
  more: { paddingVertical: spacing.lg, alignItems: 'center' },
});

export default LoadingState;
