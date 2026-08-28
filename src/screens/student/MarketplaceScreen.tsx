import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { SCREEN_AD_RULES } from '../../config/admob';
import { supabase } from '../../config/supabase';
import { getMarketplaceAccess } from '../../services/marketplaceSubscriptionService';
import { MarketplaceItem } from '../../types';
import { AdBanner } from '../../components/AdBanner';
import { RemoteImage, firstImage } from '../../components/RemoteImage';
import { LoadingState } from '../../components/LoadingState';
import { NativeFeedAd } from '../../components/NativeFeedAd';
import { maybeShowInterstitialAtTransition } from '../../services/interstitialAdService';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { sanitizeSearchTerm } from '../../utils/security';
import { useTabBarClearance } from '../../hooks/useTabBarClearance';

type MarketplaceFeedItem = MarketplaceItem | { __nativeAdId: string };
type CategoryId = MarketplaceItem['category'] | null;

const CATEGORIES: Array<{
  id: CategoryId;
  name: string;
  icon: keyof typeof Ionicons.glyphMap;
}> = [
  { id: null, name: 'All', icon: 'storefront-outline' },
  { id: 'electronics', name: 'Electronics', icon: 'phone-portrait-outline' },
  { id: 'books', name: 'Books', icon: 'book-outline' },
  { id: 'furniture', name: 'Furniture', icon: 'bed-outline' },
  { id: 'clothing', name: 'Clothing', icon: 'shirt-outline' },
  { id: 'other', name: 'Other', icon: 'grid-outline' },
];

const formatPrice = (price: number) => {
  const value = Number(price) || 0;
  return `K${value.toLocaleString(undefined, {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatCondition = (condition?: string | null) => {
  if (!condition) return 'Used';
  return condition
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

const formatRelativeTime = (createdAt: string) => {
  const age = Math.max(0, Date.now() - new Date(createdAt).getTime());
  const minutes = Math.floor(age / 60000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;

  const weeks = Math.floor(days / 7);
  return weeks < 5 ? `${weeks}w` : new Date(createdAt).toLocaleDateString();
};

export const MarketplaceScreen = ({ navigation }: any) => {
  const tabBarClearance = useTabBarClearance();
  const { width: screenWidth } = useWindowDimensions();
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const latestRequest = useRef(0);

  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<CategoryId>(null);
  const [canUpload, setCanUpload] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const horizontalPadding = 12;
  const gridGap = 10;
  const cardWidth = Math.max(150, (screenWidth - horizontalPadding * 2 - gridGap) / 2);

  const openMarketplaceDetail = async (itemId: string) => {
    await maybeShowInterstitialAtTransition('marketplace');
    navigation.navigate('MarketplaceDetail', { itemId });
  };

  const openSellFlow = () => {
    navigation.navigate(canUpload ? 'AddMarketplaceItem' : 'RequestMarketplaceAccess');
  };

  const feedItems = useMemo<MarketplaceFeedItem[]>(() => {
    const nativeRules = SCREEN_AD_RULES.marketplace.native;

    if (viewMode === 'grid' || !nativeRules.enabled) {
      return items;
    }

    const feed: MarketplaceFeedItem[] = [];
    let nativeInserted = 0;

    items.forEach((item, index) => {
      feed.push(item);

      if (
        (index + 1) % nativeRules.interval === 0 &&
        nativeInserted < nativeRules.maxPerScreen
      ) {
        nativeInserted += 1;
        feed.push({ __nativeAdId: `marketplace-native-${index}` });
      }
    });

    return feed;
  }, [items, viewMode]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchQuery(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const checkUploadPermission = useCallback(async () => {
    if (!user?.id) return;

    try {
      const access = await getMarketplaceAccess(user.id);
      setCanUpload(access.canUpload);
    } catch (error) {
      console.error('Error checking marketplace permission:', error);
    }
  }, [user?.id]);

  const fetchItems = useCallback(
    async (preserveContent = false) => {
      const requestId = ++latestRequest.current;

      if (!preserveContent) setLoading(true);
      setErrorMessage(null);

      try {
        let query = supabase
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
          .eq('sold', false)
          .eq('pending_approval', false)
          .order('created_at', { ascending: false })
          .limit(100);

        if (filter) query = query.eq('category', filter);

        const sanitizedSearch = sanitizeSearchTerm(debouncedSearchQuery).replace(/[(),]/g, ' ');
        if (sanitizedSearch) {
          query = query.or(
            `title.ilike.%${sanitizedSearch}%,description.ilike.%${sanitizedSearch}%`
          );
        }

        const { data, error } = await query;
        if (error) throw error;

        if (requestId === latestRequest.current) {
          setItems((data || []) as MarketplaceItem[]);
        }
      } catch (error) {
        console.error('Error fetching marketplace items:', error);
        if (requestId === latestRequest.current) {
          setErrorMessage('Marketplace could not refresh. Check your connection and try again.');
        }
      } finally {
        if (requestId === latestRequest.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [debouncedSearchQuery, filter]
  );

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  useEffect(() => {
    void checkUploadPermission();
  }, [checkUploadPermission]);

  const onRefresh = () => {
    setRefreshing(true);
    void Promise.all([fetchItems(true), checkUploadPermission()]);
  };

  const renderProductCard = ({ item }: { item: MarketplaceItem }) => {
    const imageUri = firstImage(item.images, 'marketplace');
    const location = item.location || item.seller?.university || 'Campus marketplace';
    const imageCount = item.images?.length || 0;
    const isNew = Date.now() - new Date(item.created_at).getTime() <= 3 * 24 * 60 * 60 * 1000;

    return (
      <TouchableOpacity
        style={[styles.productCard, { width: cardWidth }]}
        onPress={() => openMarketplaceDetail(item.id)}
        activeOpacity={0.88}
      >
        <View
          style={[
            styles.productImageContainer,
            { backgroundColor: isDarkMode ? theme.card : '#EDF1F0' },
          ]}
        >
          <RemoteImage
            uri={imageUri}
            style={styles.productImage}
            resizeMode="cover"
            fallbackIcon="cube-outline"
          />

          {isNew && (
            <View style={styles.newBadge}>
              <Text style={styles.newBadgeText}>JUST LISTED</Text>
            </View>
          )}

          {imageCount > 1 && (
            <View style={styles.imageCountBadge}>
              <Ionicons name="images" size={12} color={colors.white} />
              <Text style={styles.imageCountText}>{imageCount}</Text>
            </View>
          )}
        </View>

        <View style={styles.productInfo}>
          <Text selectable style={[styles.productPrice, { color: theme.text }]}>
            {formatPrice(item.price)}
          </Text>
          <Text
            selectable
            style={[styles.productTitle, { color: theme.text }]}
            numberOfLines={2}
          >
            {item.title}
          </Text>
          <Text style={[styles.productMeta, { color: theme.textSecondary }]} numberOfLines={1}>
            {location} · {formatRelativeTime(item.created_at)}
          </Text>
          <Text style={[styles.productCondition, { color: theme.textSecondary }]} numberOfLines={1}>
            {formatCondition(item.condition)}
            {item.negotiable ? ' · Negotiable' : ''}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const renderProductListCard = ({ item }: { item: MarketplaceItem }) => {
    const imageUri = firstImage(item.images, 'marketplace');
    const location = item.location || item.seller?.university || 'Campus marketplace';

    return (
      <TouchableOpacity
        style={[styles.productCardList, { borderBottomColor: theme.divider }]}
        onPress={() => openMarketplaceDetail(item.id)}
        activeOpacity={0.88}
      >
        <RemoteImage
          uri={imageUri}
          style={styles.productImageList}
          resizeMode="cover"
          fallbackIcon="cube-outline"
        />
        <View style={styles.productInfoList}>
          <Text selectable style={[styles.listPrice, { color: theme.text }]}>
            {formatPrice(item.price)}
          </Text>
          <Text selectable style={[styles.listTitle, { color: theme.text }]} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={[styles.listMeta, { color: theme.textSecondary }]} numberOfLines={1}>
            {location} · {formatRelativeTime(item.created_at)}
          </Text>
          <View style={styles.listBadgeRow}>
            <View style={[styles.softBadge, { backgroundColor: theme.highlightColor }]}>
              <Text style={[styles.softBadgeText, { color: theme.linkColor }]}>
                {formatCondition(item.condition)}
              </Text>
            </View>
            {item.delivery_available && (
              <View style={[styles.softBadge, { backgroundColor: theme.highlightColor }]}>
                <Text style={[styles.softBadgeText, { color: theme.linkColor }]}>Delivery</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <FlatList
        ListHeaderComponent={
          <>
            <View
              style={[
                styles.topSection,
                {
                  paddingTop: insets.top + spacing.sm,
                  backgroundColor: theme.background,
                  borderBottomColor: theme.divider,
                },
              ]}
            >
        <View style={styles.titleRow}>
          <View style={styles.titleCopy}>
            <Text selectable style={[styles.pageTitle, { color: theme.text }]}>Marketplace</Text>
            <View style={styles.locationRow}>
              <Ionicons name="location" size={14} color={colors.primary} />
              <Text style={[styles.locationText, { color: theme.textSecondary }]} numberOfLines={1}>
                {user?.university ? `Near ${user.university}` : 'Student marketplace'}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            accessibilityLabel={viewMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
            style={[styles.headerIconButton, { backgroundColor: theme.buttonBackground }]}
            onPress={() => setViewMode((current) => (current === 'grid' ? 'list' : 'grid'))}
          >
            <Ionicons
              name={viewMode === 'grid' ? 'list-outline' : 'grid-outline'}
              size={22}
              color={theme.iconColor}
            />
          </TouchableOpacity>
        </View>

        <View style={styles.searchSection}>
          <View style={[styles.searchBar, { backgroundColor: theme.inputBackground }]}>
            <Ionicons name="search" size={20} color={theme.iconColorSecondary} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="Search Marketplace"
              placeholderTextColor={theme.placeholderText}
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                accessibilityLabel="Clear marketplace search"
                onPress={() => setSearchQuery('')}
                style={styles.clearSearchButton}
              >
                <Ionicons name="close-circle" size={20} color={theme.iconColorSecondary} />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            style={[styles.filterButton, { backgroundColor: theme.buttonBackground }]}
            onPress={() => navigation.navigate('Search')}
          >
            <Ionicons name="options" size={21} color={theme.iconColor} />
          </TouchableOpacity>
        </View>

        <View style={styles.quickActions}>
          <TouchableOpacity
            style={[styles.quickActionButton, { backgroundColor: colors.primary }]}
            onPress={openSellFlow}
          >
            <Ionicons name="add-circle" size={20} color={colors.white} />
            <Text style={styles.quickActionPrimaryText}>Sell</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.quickActionButton, { backgroundColor: theme.buttonBackground }]}
            onPress={() => navigation.navigate('Chats')}
          >
            <Ionicons name="chatbubbles" size={20} color={theme.iconColor} />
            <Text style={[styles.quickActionText, { color: theme.text }]}>Inbox</Text>
          </TouchableOpacity>
        </View>

        <FlatList
          horizontal
          data={CATEGORIES}
          renderItem={({ item }) => {
            const isActive = filter === item.id;
            return (
              <TouchableOpacity
                style={[
                  styles.categoryPill,
                  {
                    backgroundColor: isActive ? colors.primaryMuted : theme.buttonBackground,
                    borderColor: isActive ? colors.primary : 'transparent',
                  },
                ]}
                onPress={() => setFilter(item.id)}
              >
                <Ionicons
                  name={item.icon}
                  size={17}
                  color={isActive ? colors.primary : theme.iconColorSecondary}
                />
                <Text
                  style={[
                    styles.categoryPillText,
                    { color: isActive ? colors.primary : theme.text },
                  ]}
                >
                  {item.name}
                </Text>
              </TouchableOpacity>
            );
          }}
          keyExtractor={(item) => item.id || 'all'}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryList}
          keyboardShouldPersistTaps="handled"
        />

        {!canUpload && (
          <TouchableOpacity
            style={[styles.requestAccessBanner, { backgroundColor: theme.highlightColor }]}
            onPress={() => navigation.navigate('RequestMarketplaceAccess')}
          >
            <View style={styles.accessIcon}>
              <Ionicons name="storefront" size={18} color={colors.primary} />
            </View>
            <View style={styles.accessCopy}>
              <Text style={[styles.accessTitle, { color: theme.text }]}>Start selling on UniHouse</Text>
              <Text style={[styles.accessSubtitle, { color: theme.textSecondary }]}>Post student essentials for K5 a week</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.iconColorSecondary} />
          </TouchableOpacity>
        )}

        <View style={styles.resultsHeader}>
          <Text selectable style={[styles.resultsTitle, { color: theme.text }]}>Today's picks</Text>
          <Text style={[styles.resultsCount, { color: theme.textSecondary }]}>
            {loading ? 'Loading' : `${items.length} item${items.length === 1 ? '' : 's'}`}
          </Text>
        </View>
            </View>

            {errorMessage && (
              <TouchableOpacity
                style={[
                  styles.errorBanner,
                  { backgroundColor: isDarkMode ? '#3A171B' : '#FEF2F2' },
                ]}
                onPress={() => void fetchItems()}
              >
                <Ionicons name="cloud-offline-outline" size={20} color={colors.error} />
                <Text style={[styles.errorText, { color: theme.text }]}>{errorMessage}</Text>
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            )}
          </>
        }
        data={feedItems}
        renderItem={({ item }) => {
          if ('__nativeAdId' in item) {
            return (
              <View style={styles.nativeAdContainer}>
                <NativeFeedAd />
              </View>
            );
          }

          return viewMode === 'grid'
            ? renderProductCard({ item })
            : renderProductListCard({ item });
        }}
        keyExtractor={(item) => ('__nativeAdId' in item ? item.__nativeAdId : item.id)}
        key={viewMode}
        numColumns={viewMode === 'grid' ? 2 : 1}
        columnWrapperStyle={viewMode === 'grid' ? styles.productRow : undefined}
        contentContainerStyle={[
          styles.productList,
          viewMode === 'grid' ? styles.productGrid : styles.productListMode,
          { paddingBottom: tabBarClearance },
        ]}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
        ListEmptyComponent={
          loading ? (
            <LoadingState shape={viewMode === 'grid' ? 'grid' : 'list'} count={6} />
          ) : (
            <View style={styles.emptyState}>
              <View style={[styles.emptyIcon, { backgroundColor: theme.buttonBackground }]}>
                <Ionicons name="search-outline" size={34} color={theme.iconColorSecondary} />
              </View>
              <Text selectable style={[styles.emptyText, { color: theme.text }]}>No matching items</Text>
              <Text style={[styles.emptySubtext, { color: theme.textSecondary }]}>Try another search or category, or pull down to refresh.</Text>
              {(filter || searchQuery) && (
                <TouchableOpacity
                  style={[styles.resetButton, { backgroundColor: colors.primaryMuted }]}
                  onPress={() => {
                    setFilter(null);
                    setSearchQuery('');
                  }}
                >
                  <Text style={styles.resetButtonText}>Show all items</Text>
                </TouchableOpacity>
              )}
            </View>
          )
        }
        ListFooterComponent={
          items.length > 0 ? (
            <View style={styles.adBannerContainer}>
              <AdBanner showLabel={false} />
            </View>
          ) : null
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  topSection: { borderBottomWidth: StyleSheet.hairlineWidth },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  titleCopy: { flex: 1 },
  pageTitle: {
    fontSize: typography['3xl'],
    fontWeight: typography.bold,
    letterSpacing: -0.7,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: 2,
  },
  locationText: { flex: 1, fontSize: typography.sm },
  headerIconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  searchBar: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.base,
    paddingVertical: spacing.sm,
  },
  clearSearchButton: { padding: spacing.xs },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  quickActionButton: {
    flex: 1,
    minHeight: 40,
    borderRadius: borderRadius.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  quickActionPrimaryText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.bold,
  },
  quickActionText: { fontSize: typography.sm, fontWeight: typography.bold },
  categoryList: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  categoryPill: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    gap: 6,
  },
  categoryPillText: { fontSize: typography.sm, fontWeight: typography.semibold },
  requestAccessBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    padding: spacing.sm,
    borderRadius: borderRadius.md,
  },
  accessIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  accessCopy: { flex: 1 },
  accessTitle: { fontSize: typography.sm, fontWeight: typography.bold },
  accessSubtitle: { fontSize: typography.xs, marginTop: 1 },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  resultsTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  resultsCount: { fontSize: typography.sm, fontVariant: ['tabular-nums'] },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  errorText: { flex: 1, fontSize: typography.sm },
  retryText: { color: colors.error, fontSize: typography.sm, fontWeight: typography.bold },
  productList: { flexGrow: 1 },
  productGrid: { paddingTop: 10 },
  productListMode: {},
  productRow: { justifyContent: 'space-between', gap: 10, paddingHorizontal: 12 },
  productCard: { paddingBottom: spacing.md },
  productImageContainer: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    position: 'relative',
  },
  productImage: { width: '100%', height: '100%' },
  newBadge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
  },
  newBadgeText: {
    fontSize: 9,
    fontWeight: typography.bold,
    color: colors.primary,
    letterSpacing: 0.4,
  },
  imageCountBadge: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
    backgroundColor: 'rgba(0,0,0,0.62)',
  },
  imageCountText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: typography.bold,
    fontVariant: ['tabular-nums'],
  },
  productInfo: { paddingHorizontal: 2, paddingTop: 7, gap: 2 },
  productPrice: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    fontVariant: ['tabular-nums'],
  },
  productTitle: {
    minHeight: 36,
    fontSize: typography.sm,
    lineHeight: 18,
    fontWeight: typography.medium,
  },
  productMeta: { fontSize: typography.xs },
  productCondition: { fontSize: 11 },
  productCardList: {
    flexDirection: 'row',
    marginHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.md,
  },
  productImageList: { width: 128, height: 128, borderRadius: borderRadius.md },
  productInfoList: { flex: 1, paddingVertical: 2 },
  listPrice: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    fontVariant: ['tabular-nums'],
    marginBottom: 2,
  },
  listTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    lineHeight: 21,
  },
  listMeta: { fontSize: typography.sm, marginTop: spacing.xs },
  listBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  softBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.full,
  },
  softBadgeText: { fontSize: typography.xs, fontWeight: typography.semibold },
  nativeAdContainer: { marginHorizontal: spacing.md, marginBottom: spacing.md },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
    paddingHorizontal: spacing.xl,
  },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyText: { fontSize: typography.lg, fontWeight: typography.bold },
  emptySubtext: {
    fontSize: typography.sm,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: spacing.xs,
  },
  resetButton: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
  },
  resetButtonText: {
    color: colors.primary,
    fontSize: typography.sm,
    fontWeight: typography.bold,
  },
  adBannerContainer: {
    marginTop: spacing.md,
    marginHorizontal: spacing.xs,
    marginBottom: spacing['3xl'],
  },
});
