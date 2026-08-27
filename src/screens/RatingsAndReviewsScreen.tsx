import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../config/supabase';
import { colors, spacing, typography, gradients } from '../theme';
import { StarRating } from '../components/StarRating';
import { Input } from '../components/Input';
import { Button } from '../components/Button';

interface SellerRating {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  buyer?: {
    full_name?: string | null;
    avatar_url?: string | null;
  } | null;
  replies?: any[];
}

type RatingFilter = 'all' | 1 | 2 | 3 | 4 | 5;

const ratingBuckets: RatingFilter[] = ['all', 5, 4, 3, 2, 1];
const PAGE_SIZE = 20;

export const RatingsAndReviewsScreen = ({ navigation, route }: any) => {
  const { user } = useAuth();
  const sellerIdFromRoute = route?.params?.sellerId as string | undefined;
  const sellerNameFromRoute = route?.params?.sellerName as string | undefined;
  const targetSellerId = sellerIdFromRoute || user?.id || null;
  const [reviews, setReviews] = useState<SellerRating[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<RatingFilter>('all');
  const [replyTextByRating, setReplyTextByRating] = useState<Record<string, string>>({});
  const [replyLoadingId, setReplyLoadingId] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const loadReviews = useCallback(async () => {
    if (!targetSellerId) return;

    try {
      if (!refreshing) {
        setLoading(true);
      }

      const { data, error } = await supabase
        .from('seller_ratings')
        .select(
          `*,
          buyer:buyer_id (full_name, avatar_url),
          replies:seller_rating_replies (
            id,
            rating_id,
            commenter_id,
            comment,
            created_at,
            commenter:commenter_id (full_name, avatar_url, role)
          )
        `
        )
        .eq('seller_id', targetSellerId)
        .order('created_at', { ascending: false })
        .range(0, PAGE_SIZE - 1);

      if (error) throw error;
      const loaded = data || [];
      setReviews(loaded);
      setHasMore(loaded.length === PAGE_SIZE);
    } catch (err) {
      console.error('Failed to load reviews', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshing, targetSellerId]);

  const loadMoreReviews = useCallback(async () => {
    if (!targetSellerId || loadingMore || !hasMore) return;

    setLoadingMore(true);
    try {
      const from = reviews.length;
      const to = from + PAGE_SIZE - 1;

      const { data, error } = await supabase
        .from('seller_ratings')
        .select(
          `*,
          buyer:buyer_id (full_name, avatar_url),
          replies:seller_rating_replies (
            id,
            rating_id,
            commenter_id,
            comment,
            created_at,
            commenter:commenter_id (full_name, avatar_url, role)
          )
        `
        )
        .eq('seller_id', targetSellerId)
        .order('created_at', { ascending: false })
        .range(from, to);

      if (error) throw error;
      const loaded = data || [];
      setReviews((prev) => [...prev, ...loaded]);
      setHasMore(loaded.length === PAGE_SIZE);
    } catch (err) {
      console.error('Failed to load more reviews', err);
    } finally {
      setLoadingMore(false);
    }
  }, [targetSellerId, loadingMore, hasMore, reviews.length]);

  useFocusEffect(
    useCallback(() => {
      void loadReviews();
    }, [loadReviews])
  );

  const handleReplyChange = (ratingId: string, text: string) => {
    setReplyTextByRating((prev) => ({ ...prev, [ratingId]: text }));
  };

  const handleSubmitReply = async (ratingId: string) => {
    const text = replyTextByRating[ratingId]?.trim();
    if (!text || !user?.id) {
      return;
    }

    setReplyLoadingId(ratingId);
    try {
      const { data, error } = await supabase
        .from('seller_rating_replies')
        .insert({
          rating_id: ratingId,
          commenter_id: user.id,
          comment: text,
        })
        .select(
          `id,
           rating_id,
           commenter_id,
           comment,
           created_at,
           commenter:commenter_id (full_name, avatar_url, role)`
        )
        .single();

      if (error) throw error;

      setReviews((prev) =>
        prev.map((review) =>
          review.id === ratingId
            ? {
                ...review,
                replies: [...(review.replies || []), data],
              }
            : review
        )
      );
      setReplyTextByRating((prev) => ({ ...prev, [ratingId]: '' }));
    } catch (err) {
      console.error('Failed to post rating reply', err);
    } finally {
      setReplyLoadingId(null);
    }
  };

  const summary = useMemo(() => {
    if (!reviews.length) {
      return {
        average: 0,
        total: 0,
        distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } as Record<1 | 2 | 3 | 4 | 5, number>,
      };
    }

    const distribution = reviews.reduce(
      (acc, review) => {
        const bucket = (Math.round(review.rating) || 0) as 1 | 2 | 3 | 4 | 5;
        if (bucket >= 1 && bucket <= 5) {
          acc[bucket] += 1;
        }
        return acc;
      },
      { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    );

    const total = reviews.length;
    const average = reviews.reduce((sum, review) => sum + (review.rating ?? 0), 0) / total;
    return { average, total, distribution };
  }, [reviews]);

  const featuredReview = useMemo(() => {
    return reviews
      .filter((review) => review.comment)
      .sort((a, b) => b.rating - a.rating)
      .at(0);
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    if (selectedFilter === 'all') {
      return reviews;
    }
    return reviews.filter((review) => Math.round(review.rating) === selectedFilter);
  }, [reviews, selectedFilter]);

  const renderReview = ({ item }: { item: SellerRating }) => (
    <View style={styles.reviewCard}>
      <View style={styles.reviewHeader}>
        <View style={styles.avatarFallback}>
          <Text style={styles.avatarInitial}>
            {item.buyer?.full_name?.[0]?.toUpperCase?.() || '?'}
          </Text>
        </View>
        <View style={styles.reviewMeta}>
          <Text style={styles.buyerName}>{item.buyer?.full_name || 'Anonymous buyer'}</Text>
          <Text style={styles.reviewDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
        </View>
        <StarRating rating={item.rating} size={18} readonly />
      </View>
      {item.comment ? <Text style={styles.reviewComment}>{item.comment}</Text> : null}

      {item.replies && item.replies.length > 0 && (
        <View style={styles.repliesContainer}>
          {item.replies.map((reply: any) => (
            <View key={reply.id} style={styles.replyCard}>
              <View style={styles.replyHeader}>
                <View style={styles.replyAuthorRow}>
                  <Text style={styles.replyAuthor}>{reply.commenter?.full_name || 'User'}</Text>
                  {reply.commenter?.role === 'agent' && (
                    <View style={[styles.replyBadge, styles.replyBadgeAgent]}>
                      <Text style={styles.replyBadgeText}>BH Assistance</Text>
                    </View>
                  )}
                  {reply.commenter?.role === 'student' && (
                    <View style={[styles.replyBadge, styles.replyBadgeStudent]}>
                      <Text style={styles.replyBadgeText}>Student</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.replyDate}>
                  {new Date(reply.created_at).toLocaleDateString()}
                </Text>
              </View>
              <Text style={styles.replyText}>{reply.comment}</Text>
            </View>
          ))}
        </View>
      )}

      {user && (
        <View style={styles.replyInputRow}>
          <Input
            placeholder="Reply to this review..."
            value={replyTextByRating[item.id] ?? ''}
            onChangeText={(text) => handleReplyChange(item.id, text)}
            style={styles.replyInput}
          />
          <Button
            title="Send"
            onPress={() => handleSubmitReply(item.id)}
            size="small"
            loading={replyLoadingId === item.id}
            disabled={!replyTextByRating[item.id]?.trim()}
            style={styles.replyButton}
          />
        </View>
      )}
    </View>
  );

  const ratingProgress = (bucket: 1 | 2 | 3 | 4 | 5) => {
    if (!summary.total) return 0;
    return summary.distribution[bucket] / summary.total;
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerButton}>
          <Ionicons name="arrow-back" size={24} color={colors.black} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{sellerNameFromRoute || 'Ratings & Reviews'}</Text>
        <View style={styles.headerButton} />
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadReviews();
              }}
              colors={[colors.primary]}
            />
          }
        >
          <LinearGradient colors={gradients.lightBlue} style={styles.summaryCard}>
            <View style={styles.averageWrapper}>
              <Text style={styles.averageValue}>{summary.average.toFixed(1)}</Text>
              <StarRating rating={summary.average} size={22} readonly />
              <Text style={styles.averageSubtitle}>{summary.total} ratings</Text>
            </View>
            <View style={styles.distributionWrapper}>
              {[5, 4, 3, 2, 1].map((bucket) => (
                <View style={styles.distributionRow} key={bucket}>
                  <View style={styles.distributionLabel}>
                    <Text style={styles.distributionLabelText}>{bucket}</Text>
                    <Ionicons name="star" size={12} color={colors.warning} />
                  </View>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${ratingProgress(bucket as 1 | 2 | 3 | 4 | 5) * 100}%` },
                      ]}
                    />
                  </View>
                  <Text style={styles.progressCount}>{summary.distribution[bucket as 1 | 2 | 3 | 4 | 5]}</Text>
                </View>
              ))}
            </View>
          </LinearGradient>

          {featuredReview ? (
            <View style={styles.featuredCard}>
              <View style={styles.featuredHeader}>
                <Ionicons name="sparkles" size={20} color={colors.accent} />
                <Text style={styles.featuredLabel}>Highlighted Review</Text>
              </View>
              <Text style={styles.featuredName}>{featuredReview.buyer?.full_name || 'Anonymous buyer'}</Text>
              <View style={styles.featuredStars}>
                <StarRating rating={featuredReview.rating} size={18} readonly />
                <Text style={styles.featuredDate}>
                  {new Date(featuredReview.created_at).toLocaleDateString()}
                </Text>
              </View>
              <Text style={styles.featuredComment}>{featuredReview.comment}</Text>
            </View>
          ) : null}

          <View style={styles.filterRow}>
            {ratingBuckets.map((bucket) => {
              const isActive = selectedFilter === bucket;
              const label = bucket === 'all' ? 'All' : `${bucket}★`;
              return (
                <TouchableOpacity
                  key={bucket}
                  style={[styles.filterChip, isActive && styles.filterChipActive]}
                  onPress={() => setSelectedFilter(bucket)}
                >
                  <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {filteredReviews.length ? (
            <FlatList
              data={filteredReviews}
              keyExtractor={(item) => item.id}
              renderItem={renderReview}
              scrollEnabled={false}
              contentContainerStyle={styles.reviewList}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
            />
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="chatbubble-ellipses-outline" size={32} color={colors.gray} />
              <Text style={styles.emptyTitle}>No reviews yet</Text>
              <Text style={styles.emptyDescription}>
                Encourage buyers to share their experience to build trust in your profile.
              </Text>
            </View>
          )}
          {hasMore && (
            <View style={styles.loadMoreContainer}>
              <Button
                title={loadingMore ? 'Loading more...' : 'Load more reviews'}
                onPress={loadMoreReviews}
                loading={loadingMore}
                disabled={loadingMore}
                style={styles.loadMoreButton}
              />
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    paddingTop: spacing['2xl'],
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
  },
  headerButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: {
    margin: spacing.lg,
    borderRadius: spacing.lg,
    padding: spacing.lg,
    flexDirection: 'row',
    gap: spacing.lg,
  },
  averageWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  averageValue: {
    fontSize: 48,
    fontWeight: typography.bold,
    color: colors.primaryDark,
  },
  averageSubtitle: {
    marginTop: spacing.sm,
    fontSize: typography.sm,
    color: colors.secondaryText,
  },
  distributionWrapper: {
    flex: 1,
    justifyContent: 'space-between',
  },
  distributionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  distributionLabel: {
    width: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  distributionLabelText: {
    fontSize: typography.sm,
    color: colors.slate,
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: 999,
    backgroundColor: colors.primaryMuted,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: colors.primary,
  },
  progressCount: {
    width: 28,
    textAlign: 'right',
    fontSize: typography.sm,
    color: colors.slate,
  },
  featuredCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    backgroundColor: colors.white,
    borderRadius: spacing.lg,
    padding: spacing.lg,
    shadowColor: colors.black,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  featuredHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  featuredLabel: {
    fontSize: typography.sm,
    color: colors.secondaryText,
  },
  featuredName: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.black,
  },
  featuredStars: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.sm,
  },
  featuredDate: {
    fontSize: typography.sm,
    color: colors.secondaryText,
  },
  featuredComment: {
    fontSize: typography.base,
    color: colors.darkGray,
    lineHeight: 22,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  filterChip: {
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderWidth: 1,
    borderColor: colors.borderGray,
    backgroundColor: colors.white,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterChipText: {
    fontSize: typography.sm,
    color: colors.secondaryText,
  },
  filterChipTextActive: {
    color: colors.white,
    fontWeight: typography.semibold,
  },
  reviewList: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing['2xl'],
  },
  reviewCard: {
    backgroundColor: colors.white,
    borderRadius: spacing.lg,
    padding: spacing.lg,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarFallback: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: colors.primaryDark,
    fontSize: typography.lg,
    fontWeight: typography.semibold,
  },
  reviewMeta: {
    flex: 1,
  },
  buyerName: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
  },
  reviewDate: {
    fontSize: typography.sm,
    color: colors.secondaryText,
    marginTop: 2,
  },
  reviewComment: {
    marginTop: spacing.md,
    fontSize: typography.base,
    color: colors.darkGray,
    lineHeight: 22,
  },
  repliesContainer: {
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  replyCard: {
    backgroundColor: colors.backgroundGray,
    borderRadius: spacing.md,
    padding: spacing.sm,
  },
  replyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  replyAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  replyAuthor: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.slate,
  },
  replyBadge: {
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 2,
    borderRadius: 999,
  },
  replyBadgeAgent: {
    backgroundColor: colors.primaryMuted,
  },
  replyBadgeStudent: {
    backgroundColor: colors.accentSoft,
  },
  replyBadgeText: {
    fontSize: typography.xs,
    color: colors.slate,
    fontWeight: typography.semibold,
  },
  replyDate: {
    fontSize: typography.xs,
    color: colors.gray,
  },
  replyText: {
    fontSize: typography.sm,
    color: colors.darkGray,
  },
  replyInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    gap: spacing.sm,
  },
  replyInput: {
    flex: 1,
  },
  replyButton: {
    paddingHorizontal: spacing.md,
  },
  separator: {
    height: spacing.lg,
  },
  loadMoreContainer: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing['2xl'],
  },
  loadMoreButton: {
    marginTop: spacing.md,
  },
  emptyState: {
    alignItems: 'center',
    padding: spacing['2xl'],
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.slate,
  },
  emptyDescription: {
    fontSize: typography.sm,
    color: colors.secondaryText,
    textAlign: 'center',
    lineHeight: 20,
  },
});
