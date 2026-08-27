import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../config/supabase';
import { colors, spacing, typography, gradients } from '../theme';
import { StarRating } from '../components/StarRating';
import { AdBanner } from '../components/AdBanner';

interface SellerRating {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  buyer?: {
    full_name?: string | null;
    avatar_url?: string | null;
  } | null;
}

export const UserReviewsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const [reviews, setReviews] = useState<SellerRating[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadReviews = useCallback(async () => {
    if (!user?.id) return;

    try {
      if (!refreshing) {
        setLoading(true);
      }

      const { data, error } = await supabase
        .from('seller_ratings')
        .select(
          `*,
          buyer:buyer_id (full_name, avatar_url)
        `
        )
        .eq('seller_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setReviews(data || []);
    } catch (err) {
      console.error('Failed to load reviews', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshing, user?.id]);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  const recentSummary = useMemo(() => {
    if (!reviews.length) return null;
    const total = reviews.reduce((sum, review) => sum + (review.rating ?? 0), 0);
    const avg = reviews.length ? total / reviews.length : 0;
    const latest = reviews[0];
    return { avg, latestDate: latest.created_at };
  }, [reviews]);

  const renderReview = ({ item }: { item: SellerRating }) => {
    const buyerInitial = item.buyer?.full_name?.[0]?.toUpperCase() ?? '?';
    return (
      <View style={styles.reviewCard}>
        <View style={styles.reviewHeader}>
          {item.buyer?.avatar_url ? (
            <Image source={{ uri: item.buyer.avatar_url }} style={styles.buyerAvatar} />
          ) : (
            <View style={styles.buyerInitialWrapper}>
              <Text style={styles.buyerInitial}>{buyerInitial}</Text>
            </View>
          )}
          <View style={styles.reviewMeta}>
            <Text style={styles.buyerName}>{item.buyer?.full_name || 'Anonymous buyer'}</Text>
            <Text style={styles.reviewDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
          </View>
          <StarRating rating={item.rating} size={18} readonly />
        </View>
        {item.comment ? <Text style={styles.reviewComment}>{item.comment}</Text> : null}
      </View>
    );
  };

  const emptyState = (
    <View style={styles.emptyState}>
      <View style={styles.emptyIconWrapper}>
        <Ionicons name="star-outline" size={32} color={colors.primary} />
      </View>
      <Text style={styles.emptyTitle}>No reviews yet</Text>
      <Text style={styles.emptyDescription}>
        Your ratings will appear here once buyers start leaving feedback.
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Your Reviews</Text>
          <View style={{ width: 24 }} />
        </View>
        {recentSummary ? (
          <View style={styles.headerSummary}>
            <View>
              <Text style={styles.summaryLabel}>Average rating</Text>
              <Text style={styles.summaryValue}>{recentSummary.avg.toFixed(1)}</Text>
            </View>
            <View>
              <Text style={styles.summaryLabel}>Total reviews</Text>
              <Text style={styles.summaryValue}>{reviews.length}</Text>
            </View>
          </View>
        ) : null}
      </LinearGradient>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={reviews}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={renderReview}
          ListEmptyComponent={emptyState}
          ListFooterComponent={
            reviews.length ? (
              <View style={styles.adBannerContainer}>
                <AdBanner showLabel={false} />
              </View>
            ) : null
          }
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
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  adBannerContainer: {
    marginTop: spacing.lg,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
  },
  headerSummary: {
    marginTop: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: typography.sm,
  },
  summaryValue: {
    color: colors.white,
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.md,
  },
  reviewCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  reviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  buyerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  buyerInitialWrapper: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyerInitial: {
    color: colors.white,
    fontWeight: typography.bold,
    fontSize: typography.lg,
  },
  reviewMeta: {
    flex: 1,
  },
  buyerName: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.primaryDark,
  },
  reviewDate: {
    fontSize: typography.sm,
    color: colors.darkGray,
  },
  reviewComment: {
    marginTop: spacing.sm,
    color: colors.gray,
    lineHeight: 20,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingVertical: spacing['2xl'],
  },
  emptyIconWrapper: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.primaryDark,
  },
  emptyDescription: {
    fontSize: typography.sm,
    color: colors.darkGray,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
});
