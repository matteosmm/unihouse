import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  Dimensions,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from '../../context/ThemeContext';
import { LoadingState, EmptyState } from '../../components/LoadingState';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabase';
import { MarketplaceItem, User } from '../../types';
import { StarRating } from '../../components/StarRating';
import { RemoteImage } from '../../components/RemoteImage';
import { colors, typography, spacing } from '../../theme';
import { AdBanner } from '../../components/AdBanner';
import { useFocusEffect } from '@react-navigation/native';

const { width } = Dimensions.get('window');



export const MarketplaceDetailScreen = ({ route, navigation }: any) => {
  const { itemId } = route.params;
  const { theme, isDarkMode } = useTheme();
  const { user } = useAuth();
  const [item, setItem] = useState<MarketplaceItem | null>(null);
  const [seller, setSeller] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  const [sellerReviews, setSellerReviews] = useState<any[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  const fetchItemDetails = useCallback(async () => {
    try {
      setReviewsLoading(true);
      // Fetch marketplace item
      const { data: itemData, error: itemError } = await supabase
        .from('marketplace_items')
        .select('*')
        .eq('id', itemId)
        .single();

      if (itemError) throw itemError;
      setItem(itemData);

      // Fetch seller details
      const { data: sellerData, error: sellerError } = await supabase
        .from('users')
        .select('*')
        .eq('id', itemData.seller_id)
        .single();

      if (sellerError) throw sellerError;
      setSeller(sellerData);

      // Fetch a few recent reviews for this seller
      const { data: reviewsData, error: reviewsError } = await supabase
        .from('seller_ratings')
        .select(
          `*,
           buyer:buyer_id (full_name, avatar_url)
          `
        )
        .eq('seller_id', sellerData.id)
        .order('created_at', { ascending: false })
        .limit(3);

      if (!reviewsError && reviewsData) {
        setSellerReviews(reviewsData);
      }
    } catch (error: any) {
      console.error('Error fetching item details:', error);
      Alert.alert('Error', 'Failed to load item details');
    } finally {
      setLoading(false);
      setReviewsLoading(false);
    }
  }, [itemId]);

  useEffect(() => {
    fetchItemDetails();
  }, [fetchItemDetails]);

  useFocusEffect(
    useCallback(() => {
      fetchItemDetails();
    }, [fetchItemDetails])
  );

  const handleStartChat = async () => {
    if (!user || !item) return;

    if (user.id === item.seller_id) {
      Alert.alert('Notice', 'You cannot chat with yourself');
      return;
    }

    try {
      // Check if chat already exists
      const { data: existingChat, error: checkError } = await supabase
        .from('chats')
        .select('*')
        .eq('marketplace_item_id', item.id)
        .eq('buyer_id', user.id)
        .maybeSingle();

      if (checkError) {
        throw checkError;
      }

      if (existingChat) {
        // Navigate to existing chat
        navigation.navigate('Chat', { chatId: existingChat.id });
        return;
      }

      // Create new chat
      const { data: newChat, error: createError } = await supabase
        .from('chats')
        .insert({
          marketplace_item_id: item.id,
          buyer_id: user.id,
          seller_id: item.seller_id,
        })
        .select()
        .single();

      if (createError) throw createError;

      // Navigate to new chat
      navigation.navigate('Chat', { chatId: newChat.id });
    } catch (error: any) {
      console.error('Error starting chat:', error);
      Alert.alert('Error', 'Failed to start chat');
    }
  };

  const handleMarkAsSold = async () => {
    if (!item) return;

    Alert.alert(
      'Mark as Sold',
      'Are you sure you want to mark this item as sold?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark as Sold',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('marketplace_items')
                .update({ sold: true })
                .eq('id', item.id);

              if (error) throw error;

              Alert.alert('Success', 'Item marked as sold');
              navigation.goBack();
            } catch (error: any) {
              Alert.alert('Error', 'Failed to mark item as sold');
            }
          },
        },
      ]
    );
  };

  if (loading) {
    // Was the bare word "Loading..." on an otherwise blank screen. The
    // skeleton lays out the hero image, title and price where they will
    // actually appear, so the page assembles rather than pops into place.
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        <LoadingState shape="detail" />
      </View>
    );
  }

  // Loaded, but there is no such item. Previously this rendered the same
  // "Loading..." forever - a deleted or sold-out item left the user waiting
  // for something that was never going to arrive.
  if (!item) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        <EmptyState
          icon="cart-outline"
          title="Item not available"
          body="This item has been removed or is no longer for sale."
        />
      </View>
    );
  }

  const isOwner = user?.id === item.seller_id;
  const isAdmin = user?.role === 'admin';

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      
      {/* Image Carousel */}
      <View style={styles.imageSection}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => {
            const index = Math.round(e.nativeEvent.contentOffset.x / width);
            setCurrentImageIndex(index);
          }}
        >
          {item.images.map((image, index) => (
            <RemoteImage
              key={index}
              uri={image}
              bucket="marketplace"
              style={styles.image}
              resizeMode="cover"
              fallbackIcon="cube-outline"
            />
          ))}
        </ScrollView>

        {/* Image Indicator */}
        <View style={styles.imageIndicator}>
          {item.images.map((_, index) => (
            <View
              key={index}
              style={[
                styles.indicator,
                currentImageIndex === index && styles.activeIndicator,
              ]}
            />
          ))}
        </View>

        {/* Back Button */}
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={24} color={colors.white} />
        </TouchableOpacity>

        {/* Sold Badge */}
        {item.sold && (
          <View style={styles.soldBadge}>
            <Text style={styles.soldText}>SOLD</Text>
          </View>
        )}
      </View>

      <ScrollView style={styles.content}>
        {/* Price and Title */}
        <View style={styles.header}>
          <View>
            <Text style={[styles.price, { color: colors.primary }]}>K{item.price}</Text>
            <Text style={[styles.title, { color: theme.text }]}>{item.title}</Text>
          </View>
          <View style={[styles.conditionBadge, { backgroundColor: theme.surface }]}>
            <Text style={[styles.conditionText, { color: theme.text }]}>{item.condition}</Text>
          </View>
        </View>

        {/* Category */}
        <View style={styles.infoRow}>
          <Ionicons name="pricetag-outline" size={20} color={theme.textSecondary} />
          <Text style={[styles.infoText, { color: theme.textSecondary }]}>
            {item.category.charAt(0).toUpperCase() + item.category.slice(1)}
          </Text>
        </View>

        {/* Description */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Description</Text>
          <Text style={[styles.description, { color: theme.textSecondary }]}>
            {item.description}
          </Text>
        </View>

        {/* Seller Information */}
        {seller && (
          <View style={[styles.section, styles.sellerSection, { backgroundColor: theme.card }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Seller Information</Text>
            <TouchableOpacity
              style={styles.sellerInfo}
              activeOpacity={0.8}
              onPress={() =>
                navigation.navigate('RatingsAndReviews', {
                  sellerId: seller.id,
                  sellerName: seller.full_name,
                })
              }
            >
              <View style={styles.sellerAvatar}>
                <Ionicons name="person" size={32} color={colors.primary} />
              </View>
              <View style={styles.sellerDetails}>
                <Text style={[styles.sellerName, { color: theme.text }]}>{seller.full_name}</Text>
                <View style={styles.ratingRow}>
                  <StarRating 
                    rating={seller.average_rating || 0} 
                    readonly 
                    size={16}
                    showCount
                    count={seller.total_ratings || 0}
                  />
                </View>
                <Text style={[styles.sellerUniversity, { color: theme.textSecondary }]}>
                  {seller.university}
                </Text>
                {seller.phone && (
                  <Text style={[styles.sellerPhone, { color: theme.textSecondary }]}>
                    {seller.phone}
                  </Text>
                )}
                {isOwner && (
                  <Text style={styles.ownerBadge}>This is your listing</Text>
                )}
              </View>
            </TouchableOpacity>
            {!isOwner && item.sold && (
              <TouchableOpacity
                style={styles.rateButton}
                onPress={() => navigation.navigate('RateSeller', {
                  sellerId: seller.id,
                  sellerName: seller.full_name,
                  marketplaceItemId: item.id,
                })}
              >
                <Ionicons name="star" size={20} color={colors.warning} />
                <Text style={styles.rateButtonText}>Rate this Seller</Text>
              </TouchableOpacity>
            )}
            {sellerReviews.length > 0 && (
              <View style={styles.reviewsPreview}>
                {sellerReviews.map((review: any) => (
                  <View key={review.id} style={[styles.reviewPreviewCard, { backgroundColor: theme.surface }]}>
                    <View style={styles.reviewPreviewHeader}>
                      <Text style={[styles.reviewPreviewName, { color: theme.text }]}>
                        {review.buyer?.full_name || 'Anonymous buyer'}
                      </Text>
                      <StarRating rating={review.rating} size={14} readonly />
                    </View>
                    {review.comment ? (
                      <Text
                        style={[styles.reviewPreviewComment, { color: theme.textSecondary }]}
                        numberOfLines={3}
                      >
                        {review.comment}
                      </Text>
                    ) : null}
                  </View>
                ))}
                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate('RatingsAndReviews', {
                      sellerId: seller.id,
                      sellerName: seller.full_name,
                    })
                  }
                >
                  <Text style={[styles.viewAllReviewsText, { color: colors.primary }]}>View all reviews</Text>
                </TouchableOpacity>
              </View>
            )}
            {reviewsLoading && sellerReviews.length === 0 && (
              <Text style={[styles.reviewsLoadingText, { color: theme.textSecondary }]}>
                Loading reviews...
              </Text>
            )}
            {!reviewsLoading && sellerReviews.length === 0 && (
              <Text style={[styles.reviewsEmptyText, { color: theme.textSecondary }]}>
                No reviews yet. Be the first to rate this seller.
              </Text>
            )}
          </View>
        )}

        {/* Above the 100px spacer that clears the fixed action footer, so the
            banner is never adjacent to Buy/Message. */}
        <View style={styles.adBannerContainer}>
          <AdBanner showLabel={false} />
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Action Buttons */}
      {!item.sold && (
        <View style={[styles.footer, { backgroundColor: theme.card }]}>
          {isOwner ? (
            <TouchableOpacity
              style={[styles.actionButton, styles.soldButton]}
              onPress={handleMarkAsSold}
            >
              <Ionicons name="checkmark-circle" size={24} color={colors.white} />
              <Text style={styles.actionButtonText}>Mark as Sold</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.actionButton, styles.chatButton]}
              onPress={handleStartChat}
            >
              <Ionicons name="chatbubble" size={24} color={colors.white} />
              <Text style={styles.actionButtonText}>Chat with Seller</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  adBannerContainer: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: typography.lg,
  },
  imageSection: {
    height: 300,
    position: 'relative',
  },
  image: {
    width: width,
    height: 300,
  },
  imageIndicator: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  indicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
  },
  activeIndicator: {
    backgroundColor: colors.white,
    width: 24,
  },
  backButton: {
    position: 'absolute',
    top: 48,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  soldBadge: {
    position: 'absolute',
    top: 48,
    right: 16,
    backgroundColor: colors.error,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 20,
  },
  soldText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.bold,
  },
  content: {
    flex: 1,
    padding: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.lg,
  },
  price: {
    fontSize: typography['3xl'],
    fontWeight: typography.bold,
    marginBottom: spacing.xs,
  },
  title: {
    fontSize: typography.xl,
    fontWeight: typography.semibold,
  },
  conditionBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 16,
  },
  conditionText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    textTransform: 'capitalize',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  infoText: {
    fontSize: typography.base,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    marginBottom: spacing.md,
  },
  description: {
    fontSize: typography.base,
    lineHeight: 24,
  },
  sellerSection: {
    padding: spacing.lg,
    borderRadius: 12,
  },
  sellerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  sellerAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.backgroundGray,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sellerDetails: {
    flex: 1,
  },
  sellerName: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    marginBottom: spacing.xs,
  },
  ratingRow: {
    marginBottom: spacing.xs,
  },
  sellerUniversity: {
    fontSize: typography.sm,
    marginBottom: spacing.xs,
  },
  sellerPhone: {
    fontSize: typography.sm,
  },
  ownerBadge: {
    marginTop: spacing.xs,
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.success,
  },
  reviewsPreview: {
    marginTop: spacing.lg,
    gap: spacing.sm,
  },
  reviewPreviewCard: {
    backgroundColor: colors.backgroundGray,
    borderRadius: 8,
    padding: spacing.sm,
  },
  reviewPreviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  reviewPreviewName: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  reviewPreviewComment: {
    fontSize: typography.sm,
    lineHeight: 18,
  },
  viewAllReviewsText: {
    marginTop: spacing.sm,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  reviewsLoadingText: {
    marginTop: spacing.sm,
    fontSize: typography.sm,
  },
  reviewsEmptyText: {
    marginTop: spacing.sm,
    fontSize: typography.sm,
  },
  rateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.warning + '20',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.warning,
  },
  rateButtonText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.warning,
  },
  footer: {
    padding: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: 12,
  },
  chatButton: {
    backgroundColor: colors.primary,
  },
  soldButton: {
    backgroundColor: colors.success,
  },
  actionButtonText: {
    color: colors.white,
    fontSize: typography.lg,
    fontWeight: typography.semibold,
  },
});
