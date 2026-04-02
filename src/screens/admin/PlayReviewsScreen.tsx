import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from '../../context/ThemeContext';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import {
  fetchGooglePlayReviews,
  PlayReview,
  replyToGooglePlayReview,
} from '../../services/googlePlayReviewsService';
import { colors, spacing, typography } from '../../theme';

export const PlayReviewsScreen = ({ navigation }: any) => {
  const { theme, isDarkMode } = useTheme();
  const [reviews, setReviews] = useState<PlayReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [submittingReplyId, setSubmittingReplyId] = useState<string | null>(null);

  useEffect(() => {
    void loadReviews(true);
  }, []);

  const loadReviews = async (reset: boolean) => {
    try {
      if (reset) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

      const result = await fetchGooglePlayReviews(reset ? null : nextPageToken, 20);

      setReviews((prev) => (reset ? result.reviews : [...prev, ...result.reviews]));
      setNextPageToken(result.nextPageToken);
    } catch (error: any) {
      Alert.alert('Error', error?.message || 'Failed to load Play reviews');
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    setNextPageToken(null);
    void loadReviews(true);
  };

  const submitReply = async (reviewId: string) => {
    const draft = (replyDrafts[reviewId] || '').trim();

    if (!draft) {
      Alert.alert('Reply Required', 'Please enter a reply before submitting.');
      return;
    }

    try {
      setSubmittingReplyId(reviewId);
      await replyToGooglePlayReview(reviewId, draft);
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: '' }));

      Alert.alert('Success', 'Reply sent to Google Play review.');
      void loadReviews(true);
    } catch (error: any) {
      Alert.alert('Reply Failed', error?.message || 'Unable to submit reply right now.');
    } finally {
      setSubmittingReplyId(null);
    }
  };

  const stars = (rating: number) => {
    const rounded = Math.max(0, Math.min(5, Math.round(rating)));
    return Array.from({ length: 5 }, (_, index) => index < rounded);
  };

  const listHeader = useMemo(
    () => (
      <View style={[styles.summaryCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Text style={[styles.summaryTitle, { color: theme.text }]}>Google Play Reviews</Text>
        <Text style={[styles.summarySubtitle, { color: theme.textSecondary }]}>
          Read student feedback and reply directly from the admin panel.
        </Text>
      </View>
    ),
    [theme.card, theme.border, theme.text, theme.textSecondary]
  );

  const renderReview = ({ item }: { item: PlayReview }) => {
    const draft = replyDrafts[item.reviewId] || '';
    const sending = submittingReplyId === item.reviewId;

    return (
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.authorName, { color: theme.text }]}>{item.authorName || 'Anonymous User'}</Text>
            <Text style={[styles.metaText, { color: theme.textSecondary }]}>
              {item.updatedAt ? new Date(item.updatedAt).toLocaleString() : 'Date unavailable'}
            </Text>
          </View>
          <View style={styles.starRow}>
            {stars(item.starRating).map((filled, idx) => (
              <Ionicons
                key={`${item.reviewId}-${idx}`}
                name={filled ? 'star' : 'star-outline'}
                size={16}
                color={filled ? '#F59E0B' : theme.textTertiary}
              />
            ))}
          </View>
        </View>

        <Text style={[styles.reviewText, { color: theme.text }]}>
          {item.comment?.trim() ? item.comment : 'No written comment provided.'}
        </Text>

        {item.developerReply?.text ? (
          <View style={[styles.replyContainer, { backgroundColor: isDarkMode ? '#1F2937' : '#F3F4F6' }]}>
            <Text style={[styles.replyLabel, { color: theme.textSecondary }]}>Developer reply</Text>
            <Text style={[styles.replyText, { color: theme.text }]}>{item.developerReply.text}</Text>
            {item.developerReply.updatedAt ? (
              <Text style={[styles.replyTime, { color: theme.textTertiary }]}>
                Updated {new Date(item.developerReply.updatedAt).toLocaleString()}
              </Text>
            ) : null}
          </View>
        ) : null}

        <View style={styles.replyEditor}>
          <TextInput
            style={[
              styles.replyInput,
              {
                color: theme.text,
                borderColor: theme.border,
                backgroundColor: isDarkMode ? '#111827' : '#FFFFFF',
              },
            ]}
            placeholder="Write a response to this review"
            placeholderTextColor={theme.textTertiary}
            value={draft}
            onChangeText={(text) => setReplyDrafts((prev) => ({ ...prev, [item.reviewId]: text }))}
            multiline
          />
          <TouchableOpacity
            style={[styles.replyButton, { backgroundColor: colors.primary, opacity: sending ? 0.7 : 1 }]}
            onPress={() => submitReply(item.reviewId)}
            disabled={sending}
          >
            {sending ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <>
                <Ionicons name="send" size={16} color={colors.white} />
                <Text style={styles.replyButtonText}>Send Reply</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Play Reviews</Text>
        <TouchableOpacity onPress={onRefresh}>
          <Ionicons name="refresh" size={22} color={theme.text} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading reviews...</Text>
        </View>
      ) : (
        <FlatList
          data={reviews}
          keyExtractor={(item) => item.reviewId}
          renderItem={renderReview}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            <View style={[styles.emptyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Ionicons name="chatbubbles-outline" size={40} color={theme.textTertiary} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>No reviews found</Text>
              <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                Once Google Play reviews are available, they will appear here.
              </Text>
            </View>
          }
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListFooterComponent={
            nextPageToken ? (
              <TouchableOpacity
                style={[styles.loadMoreButton, { backgroundColor: theme.card, borderColor: theme.border }]}
                onPress={() => void loadReviews(false)}
                disabled={loadingMore}
              >
                {loadingMore ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <>
                    <Ionicons name="chevron-down" size={18} color={theme.text} />
                    <Text style={[styles.loadMoreText, { color: theme.text }]}>Load more reviews</Text>
                  </>
                )}
              </TouchableOpacity>
            ) : (
              <View style={styles.footerSpacer} />
            )
          }
        />
      )}
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    fontSize: typography.sm,
  },
  listContent: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing['2xl'],
  },
  summaryCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  summaryTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    marginBottom: spacing.xs,
  },
  summarySubtitle: {
    fontSize: typography.sm,
    lineHeight: 20,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  authorName: {
    fontSize: typography.base,
    fontWeight: typography.bold,
  },
  metaText: {
    fontSize: typography.xs,
    marginTop: 2,
  },
  starRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  reviewText: {
    fontSize: typography.sm,
    lineHeight: 20,
  },
  replyContainer: {
    borderRadius: 10,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  replyLabel: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  replyText: {
    fontSize: typography.sm,
    lineHeight: 20,
  },
  replyTime: {
    fontSize: typography.xs,
  },
  replyEditor: {
    gap: spacing.sm,
  },
  replyInput: {
    minHeight: 84,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    textAlignVertical: 'top',
    fontSize: typography.sm,
  },
  replyButton: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  replyButtonText: {
    color: colors.white,
    fontWeight: typography.semibold,
    fontSize: typography.sm,
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: typography.base,
    fontWeight: typography.bold,
  },
  emptySubtitle: {
    fontSize: typography.sm,
    textAlign: 'center',
    lineHeight: 20,
  },
  loadMoreButton: {
    marginTop: spacing.sm,
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.xs,
  },
  loadMoreText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  footerSpacer: {
    height: spacing.lg,
  },
});
