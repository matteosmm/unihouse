import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  Image,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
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
import { colors, typography, spacing, gradients, borderRadius, shadows } from '../../theme';
import { sanitizeSearchTerm, sanitizeId, escapeHtml } from '../../utils/security';
import { useTabBarClearance, useFabOffset } from '../../hooks/useTabBarClearance';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = (SCREEN_WIDTH - spacing.lg * 2 - spacing.md) / 2;
type MarketplaceFeedItem = MarketplaceItem | { __nativeAdId: string };

export const MarketplaceScreen = ({ navigation }: any) => {
  const tabBarClearance = useTabBarClearance();
  // A flat bottom of 24 put the add button underneath the floating tab bar.
  // This clears the bar and the device's gesture inset on every screen size.
  const fabBottom = useFabOffset();
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<string | null>(null);
  const [canUpload, setCanUpload] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  // Single card background color
  const cardBackground = colors.primaryMuted;

  const openMarketplaceDetail = async (itemId: string) => {
    await maybeShowInterstitialAtTransition('marketplace');
    navigation.navigate('MarketplaceDetail', { itemId });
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
    fetchItems();
    checkUploadPermission();
  }, [filter, searchQuery]);

  const checkUploadPermission = async () => {
    if (!user?.id) return;
    try {
      // Goes through the subscription service rather than reading the flag
      // directly: it sweeps lapsed weekly subscriptions first, so someone whose
      // K5 ran out loses the upload button here rather than finding out when
      // the insert is rejected.
      const access = await getMarketplaceAccess(user.id);
      setCanUpload(access.canUpload);
    } catch (error) {
      console.error('Error checking permission:', error);
    }
  };

  const fetchItems = async () => {
    try {
      let query = supabase
        .from('marketplace_items')
        .select('*')
        .eq('sold', false)
        .eq('pending_approval', false)
        .order('created_at', { ascending: false })
        .limit(100); // Limit results to prevent abuse

      // Validate category filter against allowed values
      const validCategories = ['electronics', 'books', 'furniture', 'clothing', 'headphones', 'other'];
      if (filter && validCategories.includes(filter)) {
        query = query.eq('category', filter);
      }

      // Sanitize search query to prevent injection
      const sanitizedSearch = sanitizeSearchTerm(searchQuery);
      if (sanitizedSearch) {
        query = query.ilike('title', `%${sanitizedSearch}%`);
      }

      const { data, error } = await query;

      if (error) throw error;
      setItems(data || []);
    } catch (error) {
      console.error('Error fetching marketplace items:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchItems();
  };

  const categories = [
    { id: null, name: 'All', icon: 'apps' },
    { id: 'electronics', name: 'Electronics', icon: 'phone-portrait' },
    { id: 'books', name: 'Books', icon: 'book' },
    { id: 'furniture', name: 'Furniture', icon: 'bed' },
    { id: 'clothing', name: 'Clothing', icon: 'shirt' },
    { id: 'headphones', name: 'Headphones', icon: 'headset' },
    { id: 'other', name: 'Other', icon: 'ellipsis-horizontal' },
  ];

  // Check if item is new (created within last 7 days)
  const isNewItem = (createdAt: string) => {
    const itemDate = new Date(createdAt);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - itemDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays <= 7;
  };

  // Render product card for GRID view
  const renderProductCard = ({ item, index }: { item: MarketplaceItem; index: number }) => {
    const isNew = isNewItem(item.created_at);
    // Resolved once; RemoteImage draws its own placeholder when it is null,
    // so there is no third-party round trip for the no-image case.
    const imageUri = firstImage(item.images, 'marketplace');

    return (
      <TouchableOpacity
        style={[styles.productCard, { backgroundColor: theme.card }]}
        onPress={() => openMarketplaceDetail(item.id)}
        activeOpacity={0.9}
      >
        {/* Image Container with colored background */}
        <View style={[styles.productImageContainer, { backgroundColor: cardBackground }]}>
          {isNew && (
            <View style={styles.newBadge}>
              <Text style={styles.newBadgeText}>NEW</Text>
            </View>
          )}
          <RemoteImage
            uri={imageUri}
            style={styles.productImage}
            resizeMode="cover"
            fallbackIcon="cube-outline"
          />
          {item.sold && (
            <View style={styles.soldOverlay}>
              <Text style={styles.soldText}>SOLD</Text>
            </View>
          )}
        </View>

        {/* Product Info */}
        <View style={styles.productInfo}>
          <Text style={[styles.productTitle, { color: theme.text }]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={[styles.productDescription, { color: theme.textSecondary }]} numberOfLines={1}>
            {item.description || 'No description'}
          </Text>
          <Text style={styles.productPrice}>K{item.price.toLocaleString()}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  // Render product card for LIST view
  const renderProductListCard = ({ item, index }: { item: MarketplaceItem; index: number }) => {
    const isNew = isNewItem(item.created_at);
    // Resolved once; RemoteImage draws its own placeholder when it is null,
    // so there is no third-party round trip for the no-image case.
    const imageUri = firstImage(item.images, 'marketplace');

    return (
      <TouchableOpacity
        style={[styles.productCardList, { backgroundColor: theme.card }]}
        onPress={() => openMarketplaceDetail(item.id)}
        activeOpacity={0.9}
      >
        {/* Image Container with colored background */}
        <View style={[styles.productImageContainerList, { backgroundColor: cardBackground }]}>
          {isNew && (
            <View style={styles.newBadge}>
              <Text style={styles.newBadgeText}>NEW</Text>
            </View>
          )}
          <RemoteImage
            uri={imageUri}
            style={styles.productImageList}
            resizeMode="cover"
            fallbackIcon="cube-outline"
          />
          {item.sold && (
            <View style={styles.soldOverlay}>
              <Text style={styles.soldText}>SOLD</Text>
            </View>
          )}
        </View>

        {/* Product Info */}
        <View style={styles.productInfoList}>
          <Text style={[styles.productTitle, { color: theme.text }]} numberOfLines={1}>
            {item.title}
          </Text>
          <Text style={[styles.productDescriptionList, { color: theme.textSecondary }]} numberOfLines={2}>
            {item.description || 'No description'}
          </Text>
          <View style={styles.productBottomRow}>
            <Text style={styles.productPrice}>K{item.price.toLocaleString()}</Text>
            <View style={[styles.conditionBadge, { backgroundColor: colors.primaryMuted }]}>
              <Text style={[styles.conditionText, { color: colors.primary }]}>{item.condition}</Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: isDarkMode ? theme.background : '#FFFFFF' }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      
      {/* Search Bar */}
      <View style={[styles.searchSection, { paddingTop: insets.top + spacing.md }]}>
        <View style={[styles.searchBar, { backgroundColor: isDarkMode ? theme.card : colors.primaryMuted }]}>
          <Ionicons name="search" size={20} color={isDarkMode ? theme.textSecondary : colors.primary} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search ....."
            placeholderTextColor={isDarkMode ? theme.placeholderText : colors.gray}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>
        <TouchableOpacity 
          style={[styles.filterButton, { backgroundColor: isDarkMode ? theme.card : colors.primaryMuted }]}
          onPress={() => navigation.navigate('Search')}
        >
          <Ionicons name="options-outline" size={20} color={isDarkMode ? theme.text : colors.primary} />
        </TouchableOpacity>
      </View>

      {/* Categories Header */}
      <View style={styles.categoriesHeader}>
        <Text style={[styles.categoriesTitle, { color: theme.text }]}>Categories</Text>
        <TouchableOpacity onPress={() => {}}>
          <Text style={styles.viewAllText}>View All</Text>
        </TouchableOpacity>
      </View>

      {/* Category Pills */}
      <View style={styles.categoryRow}>
        <FlatList
          horizontal
          data={categories}
          renderItem={({ item }) => {
            const isActive = filter === item.id;
            return (
              <TouchableOpacity
                style={[
                  styles.categoryPill,
                  {
                    backgroundColor: isActive 
                      ? colors.primary 
                      : (isDarkMode ? theme.card : '#F5F5F5'),
                  },
                ]}
                onPress={() => setFilter(item.id)}
              >
                <Text
                  style={[
                    styles.categoryPillText,
                    {
                      color: isActive ? colors.white : theme.text,
                      fontWeight: isActive ? '600' : '500',
                    },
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
        />
        
        {/* Grid Toggle */}
        <TouchableOpacity
          style={[styles.gridToggle, { backgroundColor: isDarkMode ? theme.card : '#F5F5F5' }]}
          onPress={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
        >
          <Ionicons
            name={viewMode === 'grid' ? 'grid-outline' : 'list-outline'}
            size={18}
            color={theme.textSecondary}
          />
        </TouchableOpacity>
      </View>

      {!canUpload && (
        <TouchableOpacity 
          style={styles.requestAccessBanner}
          onPress={() => navigation.navigate('RequestMarketplaceAccess')}
        >
          <LinearGradient colors={gradients.secondary} style={styles.bannerGradient}>
            <Ionicons name="lock-closed" size={18} color={colors.white} />
            <Text style={styles.bannerText}>Sell your items — K5 a week</Text>
            <Ionicons name="arrow-forward" size={18} color={colors.white} />
          </LinearGradient>
        </TouchableOpacity>
      )}

      {/* Product Grid/List */}
      <FlatList
        data={feedItems}
        renderItem={({ item, index }) => {
          if ('__nativeAdId' in item) {
            return (
              <View style={styles.nativeAdContainer}>
                <NativeFeedAd showLabel={false} />
              </View>
            );
          }

          return viewMode === 'grid'
            ? renderProductCard({ item, index })
            : renderProductListCard({ item, index });
        }}
        keyExtractor={(item) => ('__nativeAdId' in item ? item.__nativeAdId : item.id)}
        key={viewMode} // Force re-render when view mode changes
        numColumns={viewMode === 'grid' ? 2 : 1}
        columnWrapperStyle={viewMode === 'grid' ? styles.productRow : undefined}
        contentContainerStyle={[styles.productList, { paddingBottom: tabBarClearance }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
        ListEmptyComponent={
          // Placeholders while the first fetch runs, then the empty message.
          // Returning null during loading left a blank screen that was
          // indistinguishable from "nothing here" - the user could not tell
          // whether to wait or to leave.
          loading ? (
            <LoadingState shape={viewMode === 'grid' ? 'grid' : 'list'} count={6} />
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="cart-outline" size={64} color={theme.textSecondary} />
              <Text style={[styles.emptyText, { color: theme.text }]}>No items available</Text>
              <Text style={[styles.emptySubtext, { color: theme.textSecondary }]}>
                Check back later for new listings
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          <View style={styles.adBannerContainer}>
            <AdBanner showLabel={false} />
          </View>
        }
      />

      {/* Floating Add Button */}
      <TouchableOpacity
        style={[styles.floatingAddButton, { bottom: fabBottom }]}
        onPress={() => {
          if (canUpload) {
            navigation.navigate('AddMarketplaceItem');
          } else {
            navigation.navigate('RequestMarketplaceAccess');
          }
        }}
      >
        <LinearGradient colors={gradients.primary} style={styles.floatingAddGradient}>
          <Ionicons name="add" size={28} color={colors.white} />
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  adBannerContainer: {
    marginHorizontal: spacing.md,
    marginBottom: spacing['3xl'],
  },
  nativeAdContainer: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  // Search Section
  searchSection: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.xl,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.base,
    paddingVertical: spacing.xs,
  },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Categories Section
  categoriesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
  categoriesTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
  },
  viewAllText: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  categoryList: {
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
  },
  categoryPill: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.full,
    marginRight: spacing.sm,
  },
  categoryPillActive: {
    backgroundColor: colors.primary,
  },
  categoryPillText: {
    fontSize: typography.sm,
    fontWeight: typography.medium,
  },
  categoryPillTextActive: {
    color: colors.white,
    fontWeight: typography.semibold,
  },
  gridToggle: {
    width: 36,
    height: 36,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.lg,
  },
  // Product Grid
  productList: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 100,
  },
  productRow: {
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  productCard: {
    width: CARD_WIDTH,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    backgroundColor: colors.white,
    ...shadows.card,
  },
  productImageContainer: {
    width: '100%',
    height: 140,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  newBadge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
    zIndex: 10,
  },
  newBadgeText: {
    fontSize: 10,
    fontWeight: typography.bold,
    color: colors.primary,
    letterSpacing: 0.5,
  },
  soldOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  soldText: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.white,
    letterSpacing: 2,
  },
  productInfo: {
    padding: spacing.md,
  },
  productTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: 2,
  },
  productDescription: {
    fontSize: typography.sm,
    color: colors.gray,
    marginBottom: spacing.xs,
  },
  productPrice: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.black,
  },
  // List View Styles
  productCardList: {
    width: '100%',
    flexDirection: 'row',
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    backgroundColor: colors.white,
    marginBottom: spacing.md,
    ...shadows.card,
  },
  productImageContainerList: {
    width: 120,
    height: 120,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productImageList: {
    width: '100%',
    height: '100%',
  },
  productInfoList: {
    flex: 1,
    padding: spacing.md,
    justifyContent: 'space-between',
  },
  productDescriptionList: {
    fontSize: typography.sm,
    color: colors.gray,
    marginBottom: spacing.sm,
    lineHeight: 18,
  },
  productBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  conditionBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
  },
  conditionText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    textTransform: 'capitalize',
  },
  // Empty State
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
    width: '100%',
  },
  emptyText: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.darkGray,
    marginTop: spacing.md,
  },
  emptySubtext: {
    fontSize: typography.sm,
    color: colors.gray,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  // Request Access Banner
  requestAccessBanner: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
  },
  bannerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  bannerText: {
    flex: 1,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  // Floating Add Button
  floatingAddButton: {
    position: 'absolute',
    // The bottom offset comes from useFabOffset at render time.
    right: 24,
    borderRadius: 28,
    overflow: 'hidden',
    ...shadows.lg,
  },
  floatingAddGradient: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
