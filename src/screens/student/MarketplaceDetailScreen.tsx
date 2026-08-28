import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Share,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { LoadingState, EmptyState } from '../../components/LoadingState';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabase';
import { MarketplaceItem, User } from '../../types';
import { StarRating } from '../../components/StarRating';
import { RemoteImage } from '../../components/RemoteImage';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { AdBanner } from '../../components/AdBanner';

const formatPrice = (price: number) => {
  const value = Number(price) || 0;
  return `K${value.toLocaleString(undefined, {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatLabel = (value?: string | null) => {
  if (!value) return 'Not specified';
  return value
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

const formatListedDate = (createdAt: string) => {
  const age = Math.max(0, Date.now() - new Date(createdAt).getTime());
  const minutes = Math.floor(age / 60000);

  if (minutes < 1) return 'Listed just now';
  if (minutes < 60) return `Listed ${minutes} minute${minutes === 1 ? '' : 's'} ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Listed ${hours} hour${hours === 1 ? '' : 's'} ago`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `Listed ${days} day${days === 1 ? '' : 's'} ago`;

  return `Listed on ${new Date(createdAt).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })}`;
};

const formatMemberSince = (createdAt?: string | null) => {
  if (!createdAt) return null;
  return `Member since ${new Date(createdAt).getFullYear()}`;
};

export const MarketplaceDetailScreen = ({ route, navigation }: any) => {
  const { itemId } = route.params;
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { theme, isDarkMode } = useTheme();
  const { user } = useAuth();

  const [item, setItem] = useState<MarketplaceItem | null>(null);
  const [seller, setSeller] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [sellerReviews, setSellerReviews] = useState<any[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [startingChat, setStartingChat] = useState(false);

  const heroHeight = Math.min(width * 0.94, 430);

  const fetchItemDetails = useCallback(async () => {
    try {
      setReviewsLoading(true);

      const { data: itemData, error: itemError } = await supabase
        .from('marketplace_items')
        .select(
          `
            *,
            seller:users!marketplace_items_seller_id_fkey (
              id,
              full_name,
              university,
              avatar_url,
              average_rating,
              total_ratings,
              created_at
            )
          `
        )
        .eq('id', itemId)
        .single();

      if (itemError) throw itemError;

      const marketplaceItem = itemData as MarketplaceItem;
      const marketplaceSeller = (marketplaceItem.seller || null) as User | null;

      setItem(marketplaceItem);
      setSeller(marketplaceSeller);

      const { data: reviewsData, error: reviewsError } = await supabase
        .from('seller_ratings')
        .select(
          `
            *,
            buyer:buyer_id (full_name, avatar_url)
          `
        )
        .eq('seller_id', marketplaceItem.seller_id)
        .order('created_at', { ascending: false })
        .limit(3);

      if (reviewsError) {
        console.error('Error loading seller reviews:', reviewsError);
      } else {
        setSellerReviews(reviewsData || []);
      }
    } catch (error) {
      console.error('Error fetching marketplace item:', error);
      setItem(null);
    } finally {
      setLoading(false);
      setReviewsLoading(false);
    }
  }, [itemId]);

  useFocusEffect(
    useCallback(() => {
      void fetchItemDetails();
    }, [fetchItemDetails])
  );

  const handleStartChat = async () => {
    if (!user || !item || startingChat) return;

    if (user.id === item.seller_id) {
      Alert.alert('Your listing', 'Buyers will contact you through their UniHouse inbox.');
      return;
    }

    setStartingChat(true);

    try {
      const { data: existingChat, error: checkError } = await supabase
        .from('chats')
        .select('id')
        .eq('marketplace_item_id', item.id)
        .eq('buyer_id', user.id)
        .maybeSingle();

      if (checkError) throw checkError;

      if (existingChat) {
        navigation.navigate('Chat', { chatId: existingChat.id });
        return;
      }

      const { data: newChat, error: createError } = await supabase
        .from('chats')
        .insert({
          marketplace_item_id: item.id,
          buyer_id: user.id,
          seller_id: item.seller_id,
        })
        .select('id')
        .single();

      if (createError) throw createError;

      navigation.navigate('Chat', { chatId: newChat.id });
    } catch (error) {
      console.error('Error starting marketplace chat:', error);
      Alert.alert('Could not open chat', 'Please check your connection and try again.');
    } finally {
      setStartingChat(false);
    }
  };

  const handleShare = async () => {
    if (!item) return;

    const location = item.location || seller?.university || 'the UniHouse student marketplace';
    try {
      await Share.share({
        title: item.title,
        message: `${item.title} — ${formatPrice(item.price)}\nAvailable around ${location}. Find it on UniHouse Marketplace.`,
      });
    } catch (error) {
      console.error('Error sharing marketplace item:', error);
    }
  };

  const handleMarkAsSold = () => {
    if (!item) return;

    Alert.alert(
      'Mark as sold?',
      'This removes the item from the active marketplace feed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Mark as Sold',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('marketplace_items')
                .update({ sold: true, sold_at: new Date().toISOString() })
                .eq('id', item.id)
                .eq('seller_id', user?.id);

              if (error) throw error;

              Alert.alert('Item sold', 'The listing is no longer shown to buyers.');
              navigation.goBack();
            } catch (error) {
              console.error('Error marking marketplace item as sold:', error);
              Alert.alert('Could not update item', 'Please try again.');
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        <LoadingState shape="detail" />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        <TouchableOpacity
          style={[styles.emptyBackButton, { top: insets.top + spacing.sm }]}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="chevron-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <EmptyState
          icon="storefront-outline"
          title="Item not available"
          body="This listing has been removed or is no longer available."
        />
      </View>
    );
  }

  const isOwner = user?.id === item.seller_id;
  const images: Array<string | null> = item.images?.length ? item.images : [null];
  const location = item.location || seller?.university || 'Campus marketplace';
  const memberSince = formatMemberSince(seller?.created_at);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: item.sold ? insets.bottom + spacing.xl : 118 + insets.bottom }}
      >
        <View style={[styles.imageSection, { height: heroHeight }]}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(event) => {
              const index = Math.round(event.nativeEvent.contentOffset.x / width);
              setCurrentImageIndex(index);
            }}
          >
            {images.map((image, index) => (
              <RemoteImage
                key={`${image || 'placeholder'}-${index}`}
                uri={image}
                bucket="marketplace"
                style={{ width, height: heroHeight }}
                resizeMode="cover"
                fallbackIcon="cube-outline"
              />
            ))}
          </ScrollView>

          <View style={[styles.topActions, { top: insets.top + spacing.sm }]}>
            <TouchableOpacity
              accessibilityLabel="Go back"
              style={styles.roundActionButton}
              onPress={() => navigation.goBack()}
            >
              <Ionicons name="chevron-back" size={24} color={colors.black} />
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityLabel="Share listing"
              style={styles.roundActionButton}
              onPress={handleShare}
            >
              <Ionicons name="share-social-outline" size={22} color={colors.black} />
            </TouchableOpacity>
          </View>

          <View style={styles.imageCounter}>
            <Ionicons name="images-outline" size={13} color={colors.white} />
            <Text style={styles.imageCounterText}>{currentImageIndex + 1} / {images.length}</Text>
          </View>

          {item.sold && (
            <View style={styles.soldBadge}>
              <Text style={styles.soldText}>SOLD</Text>
            </View>
          )}
        </View>

        <View style={[styles.primarySection, { backgroundColor: theme.card }]}>
          <Text selectable style={[styles.price, { color: theme.text }]}>
            {formatPrice(item.price)}
          </Text>
          <Text selectable style={[styles.title, { color: theme.text }]}>{item.title}</Text>
          <View style={styles.listingMetaRow}>
            <Ionicons name="location-outline" size={16} color={theme.iconColorSecondary} />
            <Text style={[styles.listingMeta, { color: theme.textSecondary }]} numberOfLines={2}>
              {location} · {formatListedDate(item.created_at)}
            </Text>
          </View>

          <View style={styles.badgeRow}>
            <View style={[styles.detailBadge, { backgroundColor: theme.highlightColor }]}>
              <Ionicons name="sparkles-outline" size={15} color={theme.linkColor} />
              <Text style={[styles.detailBadgeText, { color: theme.linkColor }]}>
                {formatLabel(item.condition)}
              </Text>
            </View>
            {item.negotiable && (
              <View style={[styles.detailBadge, { backgroundColor: theme.highlightColor }]}>
                <Ionicons name="chatbox-ellipses-outline" size={15} color={theme.linkColor} />
                <Text style={[styles.detailBadgeText, { color: theme.linkColor }]}>Negotiable</Text>
              </View>
            )}
            {item.delivery_available && (
              <View style={[styles.detailBadge, { backgroundColor: theme.highlightColor }]}>
                <Ionicons name="bicycle-outline" size={15} color={theme.linkColor} />
                <Text style={[styles.detailBadgeText, { color: theme.linkColor }]}>Delivery</Text>
              </View>
            )}
          </View>

          {isOwner && (
            <View style={[styles.ownerStats, { backgroundColor: theme.surface }]}>
              <View style={styles.ownerStat}>
                <Ionicons name="eye-outline" size={18} color={theme.iconColorSecondary} />
                <Text style={[styles.ownerStatText, { color: theme.textSecondary }]}>
                  {item.views_count || 0} views
                </Text>
              </View>
              <View style={styles.ownerStat}>
                <Ionicons name="heart-outline" size={18} color={theme.iconColorSecondary} />
                <Text style={[styles.ownerStatText, { color: theme.textSecondary }]}>
                  {item.favorites_count || 0} saves
                </Text>
              </View>
            </View>
          )}
        </View>

        <View style={[styles.section, { backgroundColor: theme.card, borderTopColor: theme.divider }]}>
          <Text selectable style={[styles.sectionTitle, { color: theme.text }]}>Details</Text>
          <View style={styles.detailGrid}>
            <View style={[styles.detailTile, { backgroundColor: theme.surface }]}>
              <Ionicons name="pricetag-outline" size={20} color={colors.primary} />
              <Text style={[styles.detailTileLabel, { color: theme.textSecondary }]}>Category</Text>
              <Text selectable style={[styles.detailTileValue, { color: theme.text }]}>
                {formatLabel(item.category)}
              </Text>
            </View>
            <View style={[styles.detailTile, { backgroundColor: theme.surface }]}>
              <Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} />
              <Text style={[styles.detailTileLabel, { color: theme.textSecondary }]}>Condition</Text>
              <Text selectable style={[styles.detailTileValue, { color: theme.text }]}>
                {formatLabel(item.condition)}
              </Text>
            </View>
          </View>
        </View>

        <View style={[styles.section, { backgroundColor: theme.card, borderTopColor: theme.divider }]}>
          <Text selectable style={[styles.sectionTitle, { color: theme.text }]}>Description</Text>
          <Text selectable style={[styles.description, { color: theme.textSecondary }]}>
            {item.description?.trim() || 'The seller has not added a description yet.'}
          </Text>
        </View>

        {seller && (
          <View style={[styles.section, { backgroundColor: theme.card, borderTopColor: theme.divider }]}>
            <Text selectable style={[styles.sectionTitle, { color: theme.text }]}>Seller information</Text>
            <TouchableOpacity
              style={styles.sellerInfo}
              activeOpacity={0.82}
              onPress={() =>
                navigation.navigate('RatingsAndReviews', {
                  sellerId: seller.id,
                  sellerName: seller.full_name,
                })
              }
            >
              <RemoteImage
                uri={seller.avatar_url}
                bucket="avatars"
                style={styles.sellerAvatar}
                resizeMode="cover"
                fallbackIcon="person"
                showSpinner={false}
              />
              <View style={styles.sellerDetails}>
                <View style={styles.sellerNameRow}>
                  <Text selectable style={[styles.sellerName, { color: theme.text }]} numberOfLines={1}>
                    {seller.full_name}
                  </Text>
                  {isOwner && (
                    <View style={styles.ownerBadge}>
                      <Text style={styles.ownerBadgeText}>You</Text>
                    </View>
                  )}
                </View>
                <StarRating
                  rating={seller.average_rating || 0}
                  readonly
                  size={15}
                  showCount
                  count={seller.total_ratings || 0}
                />
                <Text style={[styles.sellerMeta, { color: theme.textSecondary }]} numberOfLines={1}>
                  {[seller.university, memberSince].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={theme.iconColorSecondary} />
            </TouchableOpacity>

            {sellerReviews.length > 0 && (
              <View style={styles.reviewsPreview}>
                {sellerReviews.map((review: any) => (
                  <View key={review.id} style={[styles.reviewPreviewCard, { backgroundColor: theme.surface }]}>
                    <View style={styles.reviewPreviewHeader}>
                      <Text style={[styles.reviewPreviewName, { color: theme.text }]}>
                        {review.buyer?.full_name || 'UniHouse buyer'}
                      </Text>
                      <StarRating rating={review.rating} size={13} readonly />
                    </View>
                    {review.comment ? (
                      <Text
                        selectable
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
                  <Text style={[styles.viewAllReviewsText, { color: theme.linkColor }]}>View all seller reviews</Text>
                </TouchableOpacity>
              </View>
            )}

            {reviewsLoading && sellerReviews.length === 0 && (
              <Text style={[styles.reviewStatusText, { color: theme.textSecondary }]}>Loading reviews…</Text>
            )}

            {!reviewsLoading && sellerReviews.length === 0 && (
              <Text style={[styles.reviewStatusText, { color: theme.textSecondary }]}>No seller reviews yet.</Text>
            )}

            {!isOwner && item.sold && (
              <TouchableOpacity
                style={styles.rateButton}
                onPress={() =>
                  navigation.navigate('RateSeller', {
                    sellerId: seller.id,
                    sellerName: seller.full_name,
                    marketplaceItemId: item.id,
                  })
                }
              >
                <Ionicons name="star" size={19} color={colors.warning} />
                <Text style={styles.rateButtonText}>Rate this seller</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <View style={[styles.safetyCard, { backgroundColor: isDarkMode ? '#17241F' : '#F0F7F5' }]}>
          <View style={styles.safetyHeader}>
            <Ionicons name="shield-checkmark" size={22} color={colors.primary} />
            <Text selectable style={[styles.safetyTitle, { color: theme.text }]}>Meet safely</Text>
          </View>
          <Text style={[styles.safetyText, { color: theme.textSecondary }]}>Meet in a public place, inspect the item before paying, and keep the conversation inside UniHouse.</Text>
        </View>

        <View style={styles.adBannerContainer}>
          <AdBanner showLabel={false} />
        </View>
      </ScrollView>

      {!item.sold && (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: theme.card,
              borderTopColor: theme.divider,
              paddingBottom: Math.max(insets.bottom, spacing.sm),
            },
          ]}
        >
          {isOwner ? (
            <TouchableOpacity style={styles.soldButton} onPress={handleMarkAsSold}>
              <Ionicons name="checkmark-circle" size={22} color={colors.white} />
              <Text style={styles.actionButtonText}>Mark as sold</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.chatButton, startingChat && styles.disabledButton]}
              onPress={handleStartChat}
              disabled={startingChat}
            >
              {startingChat ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Ionicons name="chatbubble" size={21} color={colors.white} />
              )}
              <Text style={styles.actionButtonText}>
                {startingChat ? 'Opening chat…' : 'Message seller'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  emptyBackButton: {
    position: 'absolute',
    left: spacing.md,
    zIndex: 5,
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageSection: { position: 'relative', backgroundColor: '#E7EBEA' },
  topActions: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  roundActionButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageCounter: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(0,0,0,0.64)',
  },
  imageCounterText: {
    color: colors.white,
    fontSize: typography.xs,
    fontWeight: typography.bold,
    fontVariant: ['tabular-nums'],
  },
  soldBadge: {
    position: 'absolute',
    left: spacing.md,
    bottom: spacing.md,
    backgroundColor: colors.error,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: borderRadius.full,
  },
  soldText: {
    color: colors.white,
    fontSize: typography.xs,
    fontWeight: typography.bold,
    letterSpacing: 0.8,
  },
  primarySection: { padding: spacing.md },
  price: {
    fontSize: typography['3xl'],
    fontWeight: typography.bold,
    letterSpacing: -0.5,
    fontVariant: ['tabular-nums'],
  },
  title: {
    fontSize: typography.xl,
    fontWeight: typography.semibold,
    lineHeight: 27,
    marginTop: 3,
  },
  listingMetaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
    marginTop: spacing.sm,
  },
  listingMeta: { flex: 1, fontSize: typography.sm, lineHeight: 19 },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  detailBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: borderRadius.full,
  },
  detailBadgeText: { fontSize: typography.xs, fontWeight: typography.semibold },
  ownerStats: {
    flexDirection: 'row',
    marginTop: spacing.md,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
    gap: spacing.lg,
  },
  ownerStat: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ownerStatText: { fontSize: typography.sm, fontVariant: ['tabular-nums'] },
  section: {
    borderTopWidth: 8,
    padding: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    marginBottom: spacing.md,
  },
  detailGrid: { flexDirection: 'row', gap: spacing.sm },
  detailTile: {
    flex: 1,
    minHeight: 104,
    borderRadius: borderRadius.md,
    padding: spacing.md,
  },
  detailTileLabel: { fontSize: typography.xs, marginTop: spacing.sm },
  detailTileValue: { fontSize: typography.sm, fontWeight: typography.bold, marginTop: 2 },
  description: { fontSize: typography.base, lineHeight: 24 },
  sellerInfo: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  sellerAvatar: { width: 58, height: 58, borderRadius: 29 },
  sellerDetails: { flex: 1 },
  sellerNameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sellerName: { flexShrink: 1, fontSize: typography.base, fontWeight: typography.bold },
  ownerBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: borderRadius.full,
    backgroundColor: colors.accentSoft,
  },
  ownerBadgeText: { color: colors.primary, fontSize: 10, fontWeight: typography.bold },
  sellerMeta: { fontSize: typography.xs, marginTop: 5 },
  reviewsPreview: { marginTop: spacing.md, gap: spacing.sm },
  reviewPreviewCard: { borderRadius: borderRadius.md, padding: spacing.md },
  reviewPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  reviewPreviewName: { flex: 1, fontSize: typography.sm, fontWeight: typography.semibold },
  reviewPreviewComment: { fontSize: typography.sm, lineHeight: 19, marginTop: spacing.xs },
  viewAllReviewsText: { fontSize: typography.sm, fontWeight: typography.bold, marginTop: spacing.xs },
  reviewStatusText: { fontSize: typography.sm, marginTop: spacing.md },
  rateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: `${colors.warning}14`,
  },
  rateButtonText: { color: colors.warning, fontSize: typography.sm, fontWeight: typography.bold },
  safetyCard: {
    margin: spacing.md,
    padding: spacing.md,
    borderRadius: borderRadius.md,
  },
  safetyHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  safetyTitle: { fontSize: typography.base, fontWeight: typography.bold },
  safetyText: { fontSize: typography.sm, lineHeight: 20, marginTop: spacing.sm },
  adBannerContainer: { marginHorizontal: spacing.md, marginBottom: spacing.lg },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  chatButton: {
    minHeight: 50,
    borderRadius: borderRadius.md,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  soldButton: {
    minHeight: 50,
    borderRadius: borderRadius.md,
    backgroundColor: colors.success,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  disabledButton: { opacity: 0.68 },
  actionButtonText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
});
