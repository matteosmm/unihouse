import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Image,
  Linking,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { ListingCard } from '../../components/Card';
import { UpdateBanner } from '../../components/UpdateBanner';
import { AdBanner } from '../../components/AdBanner';
import { RemoteImage, firstImage } from '../../components/RemoteImage';
import { MinisterWelcomeModal } from '../../components/MinisterWelcomeModal';
import { Skeleton } from '../../components/Skeleton';
import { AssistantFloatingButton } from '../../components/AssistantFloatingButton';
import { useFabOffset, useTabBarClearance } from '../../hooks/useTabBarClearance';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { Listing } from '../../types';
import { colors, typography, spacing, borderRadius, gradients, shadows } from '../../theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface AdminNotice {
  id: string;
  admin_id: string;
  admin_name: string;
  title: string;
  content: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  image_url: string | null;
  link_url: string | null;
  views_count: number;
  expires_at: string;
  created_at: string;
}

interface HomeAd {
  id: string;
  title: string;
  description: string | null;
  media_url: string;
  media_type: 'image' | 'video';
  link_url: string | null;
  views: number;
  clicks: number;
  status: string;
  created_at: string;
}

/**
 * A single horizontal listing card.
 *
 * Hoisted out of HomeScreen and memoised. It used to be a function declared
 * inside the component, so every render rebuilt all twenty cards - twenty
 * remote images, eighty absolutely-positioned overlay pills and their shadows.
 * The screen re-renders on any notification arriving, on a tab focus, on a
 * category tap; on a mid-range phone that is what the scrolling lag was, and
 * repeatedly re-decoding the same images is what eventually exhausted memory.
 *
 * `onPress` is passed pre-bound from a useCallback so the memo actually holds.
 */
const HomeListingCard = React.memo(
  ({
    item,
    badgeIcon,
    badgeText,
    cardBackground,
    textColor,
    subTextColor,
    onPress,
  }: {
    item: Listing;
    badgeIcon: 'star' | 'flame';
    badgeText: string;
    cardBackground: string;
    textColor: string;
    subTextColor: string;
    onPress: (listing: Listing) => void;
  }) => {
    const availableRooms = Math.max(0, item.available_rooms ?? 0);
    const totalRooms = Math.max(1, item.total_rooms ?? 1);
    const propertyType = item.type ? item.type.replace(/_/g, ' ') : 'property';
    const proximity = item.university_proximity || 'Campus area';

    return (
      <TouchableOpacity
        style={[styles.listingCardHorizontal, { backgroundColor: cardBackground }]}
        onPress={() => onPress(item)}
        activeOpacity={0.9}
      >
        <View style={styles.cardImageContainerHorizontal}>
          {/* RemoteImage carries the Android downsampling that used to be
              spelled out here, and additionally handles an empty images array,
              a bare storage path, and a request that simply fails. */}
          <RemoteImage
            uri={firstImage(item.images)}
            style={styles.cardImage}
            resizeMode="cover"
            fallbackIcon="home-outline"
          />

          {/* Availability tick, top-left */}
          {item.available && (
            <View style={styles.cardVerified}>
              <Ionicons name="checkmark" size={12} color={colors.white} />
            </View>
          )}

          {/* Price pill, top-right */}
          <View style={styles.cardPricePill}>
            <Text style={styles.cardPricePillText} numberOfLines={1}>
              K{item.price?.toLocaleString() || '0'}
              <Text style={styles.cardPricePillUnit}> / Month</Text>
            </Text>
          </View>

          {/* Highlight pill, bottom-left */}
          <View style={styles.cardRatingPill}>
            <Ionicons name={badgeIcon} size={11} color="#F59E0B" />
            <Text style={styles.cardRatingPillText}>{badgeText}</Text>
          </View>

          {/* Rooms free, bottom-right */}
          <View style={styles.cardRoomsPill}>
            <Ionicons name="bed" size={11} color={colors.primary} />
            <Text style={styles.cardRoomsPillText}>
              {availableRooms}/{totalRooms}
            </Text>
          </View>
        </View>

        <View style={styles.cardContentNew}>
          <Text style={[styles.cardTitle, { color: textColor }]} numberOfLines={1}>
            {item.title}
          </Text>

          <View style={styles.cardLocationRow}>
            <Ionicons name="location-outline" size={13} color={colors.gray} />
            <Text style={[styles.cardLocation, { color: subTextColor }]} numberOfLines={1}>
              {item.location}
            </Text>
          </View>

          <Text style={[styles.cardMetaLine, { color: subTextColor }]} numberOfLines={1}>
            {propertyType} Â· near {proximity}
          </Text>
        </View>
      </TouchableOpacity>
    );
  }
);
HomeListingCard.displayName = 'HomeListingCard';

export const HomeScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const { theme, isDarkMode } = useTheme();
  const tabBarClearance = useTabBarClearance();
  const assistantBottom = useFabOffset(0);
  const [listings, setListings] = useState<Listing[]>([]);
  const [popularListings, setPopularListings] = useState<Listing[]>([]);
  const [notices, setNotices] = useState<AdminNotice[]>([]);
  const [homeAds, setHomeAds] = useState<HomeAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchListings();
    fetchPopularListings();
    fetchNotices();
    fetchHomeAds();
  }, []);

  const fetchListings = async () => {
    try {
      setError(null);
      const { data, error } = await supabase
        .from('listings')
        .select('*')
        .eq('available', true)
        .order('created_at', { ascending: false })
        .limit(10);
      if (error) throw error;
      setListings(data || []);
    } catch (error) {
      console.error('Error fetching listings:', error);
      setError('Failed to load listings. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchPopularListings = async () => {
    try {
      const { data, error } = await supabase
        .from('listings')
        .select('*')
        .eq('available', true)
        .order('total_rooms', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) throw error;
      setPopularListings(data || []);
    } catch (error) {
      console.error('Error fetching popular listings:', error);
      setPopularListings([]);
    }
  };

  const fetchNotices = async () => {
    try {
      const { data, error } = await supabase.rpc('get_active_notices');
      if (error) throw error;
      setNotices(data || []);
    } catch (error) {
      console.error('Error fetching notices:', error);
    }
  };

  const fetchHomeAds = async () => {
    try {
      const { data, error } = await supabase
        .from('home_ads')
        .select('*')
        .eq('status', 'approved')
        .gte('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(5);
      if (error) throw error;
      setHomeAds(data || []);
    } catch (error) {
      console.error('Error fetching home ads:', error);
    }
  };

  const handleNoticePress = async (notice: AdminNotice) => {
    try {
      await supabase.rpc('increment_notice_views', { notice_id: notice.id });
    } catch {}
    if (notice.link_url) Linking.openURL(notice.link_url);
  };

  const handleAdPress = async (ad: HomeAd) => {
    try {
      await supabase.rpc('increment_ad_clicks', { ad_id: ad.id });
    } catch {}
    navigation.navigate('AdvertisementDetail', { advertisement: ad });
  };

  const onRefresh = () => {
    setRefreshing(true);
    setError(null);
    fetchListings();
    fetchPopularListings();
    fetchNotices();
    fetchHomeAds();
  };

  const categories = [
    { id: 'all', name: 'All', icon: 'apps' },
    { id: 'house', name: 'House', icon: 'business' },
    { id: 'apartment', name: 'Apartment', icon: 'building' },
    { id: 'room', name: 'Room', icon: 'bed' },
  ];

  // Stable across renders, so HomeListingCard's memo is not defeated by a
  // fresh onPress on every pass.
  const openListing = useCallback(
    (listing: Listing) => navigation.navigate('ListingDetail', { listing }),
    [navigation]
  );

  const cardBackground = isDarkMode ? theme.card : colors.white;

  const renderHomeListingCard = (
    item: Listing,
    badgeIcon: 'star' | 'flame',
    badgeText: string
  ) => (
    <HomeListingCard
      key={`${badgeText.toLowerCase()}-${item.id}`}
      item={item}
      badgeIcon={badgeIcon}
      badgeText={badgeText}
      cardBackground={cardBackground}
      textColor={theme.text}
      subTextColor={theme.textSecondary}
      onPress={openListing}
    />
  );

  const [selectedCategory, setSelectedCategory] = useState('all');

  return (
    <View style={[styles.container, { backgroundColor: isDarkMode ? theme.background : '#F5F5F5' }]}>
      <MinisterWelcomeModal navigation={navigation} />
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <UpdateBanner />
      
      {/* Header Section */}
      <View style={[styles.headerContainer, { backgroundColor: isDarkMode ? theme.background : '#F5F5F5' }]}>
        <View style={styles.header}>
          {/* Top row: location chip + actions */}
          <View style={styles.headerTop}>
            <TouchableOpacity style={[styles.locationChip, { backgroundColor: isDarkMode ? theme.card : colors.white }]} activeOpacity={0.85}>
              <Ionicons name="location-outline" size={15} color={colors.primary} />
              <Text style={[styles.locationChipText, { color: theme.text }]} numberOfLines={1}>Zambia</Text>
              <Ionicons name="chevron-down" size={13} color={theme.textSecondary} />
            </TouchableOpacity>

            <View style={styles.headerIcons}>
              <TouchableOpacity
                style={[styles.iconCircle, { backgroundColor: isDarkMode ? theme.card : colors.white }]}
                onPress={() => navigation.navigate('Notifications')}
                accessibilityLabel="Notifications"
              >
                <Ionicons name="notifications-outline" size={20} color={theme.text} />
                {unreadCount > 0 && (
                  <View style={styles.notificationBadge}>
                    <Text style={styles.notificationBadgeText}>
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>

              <TouchableOpacity onPress={() => navigation.navigate('Profile')} activeOpacity={0.85} accessibilityLabel="Profile">
                {user?.avatar_url ? (
                  <Image source={{ uri: user.avatar_url }} style={styles.profileAvatar} />
                ) : (
                  <View style={[styles.profileAvatarPlaceholder, { backgroundColor: colors.primaryMuted }]}>
                    <Text style={styles.profileInitials}>
                      {user?.full_name?.split(' ').filter(Boolean).slice(0, 2).map((pt) => pt[0]?.toUpperCase()).join('') || 'U'}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Headline */}
          <Text style={[styles.discoverLine, { color: theme.textSecondary }]}>Discover</Text>
          <Text style={[styles.discoverTitle, { color: theme.text }]}>Your New Home</Text>

          {/* Search Bar */}
          <TouchableOpacity
            style={[styles.searchBar, { backgroundColor: isDarkMode ? theme.card : colors.white }]}
            onPress={() => navigation.navigate('Search')}
            activeOpacity={0.9}
          >
            <Ionicons name="search-outline" size={20} color={theme.textSecondary} />
            <Text style={[styles.searchText, { color: theme.placeholderText }]}>Search destination</Text>
            <TouchableOpacity 
              style={[styles.filterBtn, { backgroundColor: isDarkMode ? theme.background : '#F5F5F5' }]}
              onPress={() => navigation.navigate('Search')}
            >
              <Ionicons name="options-outline" size={18} color={theme.text} />
            </TouchableOpacity>
          </TouchableOpacity>

          {/* Category Tabs */}
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false} 
            contentContainerStyle={styles.categoryTabsContainer}
            style={styles.categoryTabs}
          >
            {categories.map((category) => (
              <TouchableOpacity
                key={category.id}
                style={[
                  styles.categoryTab,
                  selectedCategory === category.id 
                    ? styles.categoryTabActive 
                    : { backgroundColor: isDarkMode ? theme.card : colors.white }
                ]}
                onPress={() => {
                  setSelectedCategory(category.id);
                  if (category.id !== 'all') {
                    navigation.navigate('Listings', { type: category.id });
                  }
                }}
                activeOpacity={0.8}
              >
                <Text style={[
                  styles.categoryTabText,
                  selectedCategory === category.id 
                    ? styles.categoryTabTextActive 
                    : { color: theme.text }
                ]}>
                  {category.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: tabBarClearance + 72 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
      >
        {error && (
          <View style={[styles.errorContainer, { backgroundColor: '#FEE2E2', borderColor: '#FCA5A5' }]}>
            <View style={styles.errorContent}>
              <Ionicons name="alert-circle" size={24} color="#DC2626" />
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <Text style={[styles.errorTitle, { color: '#991B1B' }]}>Oops! Something went wrong</Text>
                <Text style={[styles.errorMessage, { color: '#7F1D1D' }]}>{error}</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.retryButton} onPress={onRefresh}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Popular Listings Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Popular Listings</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Listings')}>
              <Text style={styles.viewAll}>View All</Text>
            </TouchableOpacity>
          </View>
          
          {popularListings.length === 0 && !loading ? (
            <View style={[styles.emptyState, { backgroundColor: isDarkMode ? theme.card : colors.white }]}>
              <View style={styles.emptyIconContainer}>
                <Ionicons name="trending-up" size={48} color={colors.primary} />
              </View>
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No popular listings yet</Text>
              <Text style={[styles.emptySubtext, { color: theme.textSecondary }]}>Check back soon for trending properties</Text>
            </View>
          ) : loading ? (
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false} 
              contentContainerStyle={styles.listingsScrollContainer}
            >
              {[1, 2, 3].map((i) => (
                <View key={i} style={[styles.listingCardHorizontal, { backgroundColor: isDarkMode ? theme.card : colors.white }]}>
                  <Skeleton height={140} radius={16} />
                  <View style={styles.cardContentNew}>
                    <Skeleton height={16} width="70%" radius={6} />
                    <Skeleton height={12} width="50%" radius={6} style={{ marginTop: 8 }} />
                  </View>
                </View>
              ))}
            </ScrollView>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              removeClippedSubviews
              contentContainerStyle={styles.listingsScrollContainer}
            >
              {popularListings.map((item) => renderHomeListingCard(item, 'flame', 'Popular'))}
            </ScrollView>
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.quickActionsRow}>
            <TouchableOpacity style={[styles.quickActionCard, shadows.md]} onPress={() => navigation.navigate('Marketplace')} activeOpacity={0.9}>
              <LinearGradient colors={gradients.primary} style={styles.quickActionGradient}>
                <View style={styles.quickActionIcon}><Ionicons name="cart" size={28} color={colors.white} /></View>
                <Text style={styles.quickActionTitle}>Marketplace</Text>
                <Text style={styles.quickActionSubtitle}>Buy & Sell</Text>
              </LinearGradient>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.quickActionCard, shadows.md]} onPress={() => navigation.navigate('MyBookings')} activeOpacity={0.9}>
              <LinearGradient colors={gradients.dark} style={styles.quickActionGradient}>
                <View style={styles.quickActionIcon}><Ionicons name="calendar" size={28} color={colors.white} /></View>
                <Text style={styles.quickActionTitle}>My Bookings</Text>
                <Text style={styles.quickActionSubtitle}>Payments</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
          <TouchableOpacity
            style={[styles.transportCta, shadows.md]}
            onPress={() => navigation.navigate('Transport')}
            activeOpacity={0.9}
          >
            <LinearGradient colors={['#0F766E', '#0EA5E9']} style={styles.transportCtaGradient}>
              <View style={styles.transportCtaIcon}>
                <Ionicons name="bus" size={27} color={colors.white} />
              </View>
              <View style={styles.transportCtaCopy}>
                <Text style={styles.transportCtaTitle}>Student Transport</Text>
                <Text style={styles.transportCtaSubtitle}>Search verified buses, choose a seat and book</Text>
              </View>
              <Ionicons name="chevron-forward" size={24} color={colors.white} />
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Featured Listings Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Featured Listings</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Listings')}>
              <Text style={styles.viewAll}>View All</Text>
            </TouchableOpacity>
          </View>

          {listings.length === 0 && !loading ? (
            <View style={[styles.emptyState, { backgroundColor: isDarkMode ? theme.card : colors.white }]}>
              <View style={styles.emptyIconContainer}>
                <Ionicons name="home-outline" size={48} color={colors.primary} />
              </View>
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No listings available</Text>
              <Text style={[styles.emptySubtext, { color: theme.textSecondary }]}>Check back soon for more properties</Text>
            </View>
          ) : loading ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.listingsScrollContainer}
            >
              {[1, 2, 3].map((i) => (
                <View key={`featured-skeleton-${i}`} style={[styles.listingCardHorizontal, { backgroundColor: isDarkMode ? theme.card : colors.white }]}>
                  <Skeleton height={140} radius={16} />
                  <View style={styles.cardContentNew}>
                    <Skeleton height={16} width="70%" radius={6} />
                    <Skeleton height={12} width="50%" radius={6} style={{ marginTop: 8 }} />
                  </View>
                </View>
              ))}
            </ScrollView>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              removeClippedSubviews
              contentContainerStyle={styles.listingsScrollContainer}
            >
              {listings.map((item) => renderHomeListingCard(item, 'star', 'Featured'))}
            </ScrollView>
          )}
        </View>

        {notices.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="megaphone" size={18} color={colors.primary} />
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Notices</Text>
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.noticesScroll}>
              {notices.map((notice) => (
                <TouchableOpacity key={notice.id} style={[styles.noticeCard, { backgroundColor: isDarkMode ? theme.card : colors.white }, shadows.card]} onPress={() => handleNoticePress(notice)} activeOpacity={0.9}>
                  {notice.image_url && (
                    <RemoteImage
                      uri={notice.image_url}
                      bucket="notices"
                      style={styles.noticeImage}
                      resizeMode="cover"
                      showSpinner={false}
                    />
                  )}
                  <View style={styles.noticeContent}>
                    <Text style={[styles.noticeTitle, { color: theme.text }]} numberOfLines={2}>{notice.title}</Text>
                    <Text style={[styles.noticeText, { color: theme.textSecondary }]} numberOfLines={2}>{notice.content}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {homeAds.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Featured Ads</Text>
            </View>
            {homeAds.length === 0 ? (
              <View style={[styles.emptyAdsState, { backgroundColor: isDarkMode ? theme.card : '#F3F4F6' }]}>
                <Ionicons name="image-outline" size={36} color={theme.textSecondary} />
                <Text style={[styles.emptyAdsText, { color: theme.textSecondary }]}>No featured ads available</Text>
              </View>
            ) : (
              homeAds.map((ad) => (
                <TouchableOpacity key={ad.id} style={[styles.adCard, shadows.lg]} onPress={() => handleAdPress(ad)} activeOpacity={0.95}>
                  <RemoteImage
                    uri={ad.media_url}
                    bucket="advertisements"
                    style={styles.adImage}
                    resizeMode="cover"
                  />
                  <LinearGradient colors={['transparent', 'rgba(0,0,0,0.7)']} style={styles.adOverlay}>
                    <Text style={styles.adTitle} numberOfLines={2}>{ad.title}</Text>
                    {ad.description && <Text style={styles.adDescription} numberOfLines={1}>{ad.description}</Text>}
                  </LinearGradient>
                </TouchableOpacity>
              ))
            )}
          </View>
        )}

        <View style={styles.adBannerSection}>
          <AdBanner />
        </View>

        <View style={styles.section}>
          <TouchableOpacity style={[styles.advertiseCta, { backgroundColor: colors.primaryMuted }, shadows.sm]} onPress={() => navigation.navigate('ApplyAdvertising')} activeOpacity={0.9}>
            <View style={[styles.advertiseIcon, { backgroundColor: colors.white }]}>
              <Ionicons name="megaphone" size={28} color={colors.primary} />
            </View>
            <View style={styles.advertiseText}>
              <Text style={[styles.advertiseTitle, { color: colors.primary }]}>Advertise Your Business</Text>
              <Text style={[styles.advertiseSubtitle, { color: colors.darkGray }]}>Reach thousands of students â€¢ FREE</Text>
            </View>
            <Ionicons name="chevron-forward" size={24} color={colors.primary} />
          </TouchableOpacity>

          <TouchableOpacity style={[styles.becomeAgentCta, shadows.md]} onPress={() => navigation.navigate('AgentVerification')} activeOpacity={0.9}>
            <LinearGradient colors={['#6366F1', '#8B5CF6']} style={styles.becomeAgentGradient}>
              <View style={styles.becomeAgentIcon}>
                <Ionicons name="briefcase" size={28} color={colors.white} />
              </View>
              <View style={styles.becomeAgentText}>
                <Text style={styles.becomeAgentTitle}>Become a BH Assistance</Text>
                <Text style={styles.becomeAgentSubtitle}>List properties & earn â€¢ FREE</Text>
              </View>
              <Ionicons name="chevron-forward" size={24} color={colors.white} />
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <View style={styles.bottomSpacer} />
      </ScrollView>
      <AssistantFloatingButton
        bottom={assistantBottom}
        onPress={() => navigation.navigate('UniHouseAssistant')}
      />
    </View>
  );
};


const styles = StyleSheet.create({
  container: { flex: 1 },
  headerContainer: { paddingTop: 50, paddingBottom: spacing.md },
  header: { paddingHorizontal: spacing.lg },
  headerTop: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    marginBottom: spacing.md 
  },
  locationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    maxWidth: '60%',
    ...shadows.sm,
  },
  locationChipText: { fontSize: typography.xs, fontWeight: typography.semibold },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  discoverLine: {
    fontSize: 26,
    fontWeight: typography.semibold,
    lineHeight: 31,
  },
  discoverTitle: {
    fontSize: 26,
    fontWeight: typography.bold,
    lineHeight: 31,
    marginBottom: spacing.md,
  },
  profileSection: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: spacing.md 
  },
  profileAvatar: { 
    width: 42, 
    height: 42, 
    borderRadius: 21, 
    borderWidth: 2, 
    borderColor: colors.white 
  },
  profileAvatarPlaceholder: { 
    width: 42, 
    height: 42, 
    borderRadius: 21, 
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  profileInitials: { 
    fontSize: typography.lg, 
    fontWeight: typography.bold, 
    color: colors.primary 
  },
  greetingContainer: { gap: 2 },
  greetingText: { 
    fontSize: typography.lg, 
    fontWeight: typography.semibold 
  },
  locationButton: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 4 
  },
  locationText: { 
    fontSize: typography.sm 
  },
  headerIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  notificationBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm
  },
  notificationBadge: { 
    position: 'absolute', 
    top: -2, 
    right: -2, 
    backgroundColor: colors.error, 
    borderRadius: 10, 
    minWidth: 18, 
    height: 18, 
    alignItems: 'center', 
    justifyContent: 'center', 
    paddingHorizontal: 4, 
    borderWidth: 2, 
    borderColor: colors.white 
  },
  notificationBadgeText: { 
    color: colors.white, 
    fontSize: 10, 
    fontWeight: 'bold' 
  },
  searchBar: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    borderRadius: 999, 
    paddingVertical: 9, 
    paddingLeft: spacing.md, 
    paddingRight: 6, 
    gap: spacing.sm, 
    ...shadows.sm 
  },
  searchText: { 
    flex: 1, 
    fontSize: typography.base 
  },
  filterBtn: { 
    width: 40, 
    height: 40, 
    borderRadius: 20, 
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  categoryTabs: { 
    marginTop: spacing.lg 
  },
  categoryTabsContainer: { 
    gap: spacing.sm 
  },
  categoryTab: { 
    paddingHorizontal: spacing.lg, 
    paddingVertical: spacing.sm, 
    borderRadius: borderRadius['2xl'], 
    ...shadows.sm 
  },
  categoryTabActive: { 
    backgroundColor: '#1A3C34' 
  },
  categoryTabText: { 
    fontSize: typography.sm, 
    fontWeight: typography.medium 
  },
  categoryTabTextActive: { 
    color: colors.white 
  },
  content: { flex: 1 },
  contentContainer: { paddingTop: spacing.lg },
  section: { marginBottom: spacing.xl },
  adBannerSection: {
    marginBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  sectionHeader: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'center', 
    paddingHorizontal: spacing.lg, 
    marginBottom: spacing.md 
  },
  sectionTitle: { 
    fontSize: typography.xl, 
    fontWeight: typography.bold 
  },
  viewAll: { 
    fontSize: typography.sm, 
    fontWeight: typography.medium, 
    color: colors.darkGray 
  },
  listingsContainer: { 
    paddingHorizontal: spacing.lg, 
    gap: spacing.lg 
  },
  listingsScrollContainer: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  listingCardNew: { 
    borderRadius: borderRadius.xl, 
    overflow: 'hidden', 
    ...shadows.md 
  },
  listingCardHorizontal: {
    width: 320,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.18)',
    ...shadows.md,
  },
  cardImageContainer: { 
    position: 'relative', 
    height: 180 
  },
  cardImageContainerHorizontal: {
    position: 'relative',
    height: 200,
  },
  cardImageGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  cardImage: {
    width: '100%',
    height: '100%',
    borderRadius: 18,
  },
  // --- Findora-style card overlays --------------------------------------
  cardVerified: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardPricePill: {
    position: 'absolute',
    top: 8,
    right: 8,
    maxWidth: '64%',
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  cardPricePillText: { fontSize: 11, fontWeight: typography.bold, color: colors.black },
  cardPricePillUnit: { fontSize: 9, fontWeight: typography.semibold, color: colors.secondaryText },
  cardRatingPill: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  cardRatingPillText: { fontSize: 10, fontWeight: typography.bold, color: colors.black },
  cardRoomsPill: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  cardRoomsPillText: { fontSize: 10, fontWeight: typography.bold, color: colors.black },
  cardLocationRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginBottom: 2 },
  cardMetaLine: { fontSize: typography.xs, textTransform: 'capitalize' },
  typeBadgeNew: { 
    position: 'absolute', 
    top: spacing.md, 
    left: spacing.md, 
    backgroundColor: colors.white, 
    paddingHorizontal: spacing.md, 
    paddingVertical: spacing.xs, 
    borderRadius: borderRadius.lg, 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 6 
  },
  cardActionsRail: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    gap: spacing.sm,
  },
  cardActionBubble: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  typeBadgeDot: { 
    width: 6, 
    height: 6, 
    borderRadius: 3, 
    backgroundColor: '#10B981' 
  },
  typeBadgeText: { 
    fontSize: typography.sm, 
    fontWeight: typography.medium, 
    color: colors.black 
  },
  ratingBadge: { 
    position: 'absolute', 
    top: spacing.md, 
    right: spacing.md, 
    backgroundColor: 'rgba(0,0,0,0.6)', 
    paddingHorizontal: spacing.sm, 
    paddingVertical: spacing.xs, 
    borderRadius: borderRadius.lg, 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 4 
  },
  ratingText: { 
    fontSize: typography.sm, 
    fontWeight: typography.semibold, 
    color: colors.white 
  },
  cardContentNew: {
    paddingHorizontal: 6,
    paddingTop: 10,
    paddingBottom: 6,
  },
  metricStrip: {
    marginTop: spacing.md,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricStripCell: {
    flex: 1,
    paddingHorizontal: spacing.xs,
  },
  metricStripCellCenter: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  metricStripLabel: {
    fontSize: typography.xs,
    marginBottom: 2,
  },
  metricStripValue: {
    fontSize: typography.sm,
    fontWeight: typography.bold,
  },
  cardBadgeBottom: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardBadgeBottomText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: '#B45309',
  },
  cardTitleRow: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    alignItems: 'flex-start', 
    marginBottom: 6,
    gap: spacing.md,
  },
  cardTitle: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    marginBottom: 3,
  },
  cardPrice: { 
    fontSize: typography.base, 
    fontWeight: typography.bold, 
    color: '#10B981',
    flexShrink: 0,
    minWidth: 80,
    textAlign: 'right',
  },
  cardLocation: {
    fontSize: typography.sm,
    flex: 1,
  },
  featuresRow: { 
    flexDirection: 'row', 
    flexWrap: 'wrap',
    gap: spacing.xs 
  },
  featureChip: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: 3, 
    paddingHorizontal: spacing.sm, 
    paddingVertical: 4, 
    borderRadius: borderRadius.md 
  },
  featureText: { 
    fontSize: 11 
  },
  quickActionsRow: { 
    flexDirection: 'row', 
    paddingHorizontal: spacing.lg, 
    gap: spacing.md 
  },
  quickActionCard: { 
    flex: 1, 
    borderRadius: borderRadius.xl, 
    overflow: 'hidden' 
  },
  quickActionGradient: { 
    padding: spacing.lg, 
    alignItems: 'center' 
  },
  quickActionIcon: { 
    width: 56, 
    height: 56, 
    borderRadius: 28, 
    backgroundColor: 'rgba(255,255,255,0.2)', 
    alignItems: 'center', 
    justifyContent: 'center', 
    marginBottom: spacing.sm 
  },
  quickActionTitle: { 
    fontSize: typography.lg, 
    fontWeight: typography.bold, 
    color: colors.white 
  },
  quickActionSubtitle: { 
    fontSize: typography.sm, 
    color: colors.white, 
    opacity: 0.8 
  },
  transportCta: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
  },
  transportCtaGradient: {
    minHeight: 86,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  transportCtaIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  transportCtaCopy: { flex: 1, marginHorizontal: spacing.md },
  transportCtaTitle: { color: colors.white, fontSize: typography.lg, fontWeight: typography.bold },
  transportCtaSubtitle: { color: 'rgba(255,255,255,0.8)', fontSize: typography.xs, marginTop: 2 },
  noticesScroll: { 
    paddingHorizontal: spacing.lg, 
    gap: spacing.md 
  },
  noticeCard: { 
    width: 260, 
    borderRadius: borderRadius.xl, 
    overflow: 'hidden' 
  },
  noticeImage: { 
    width: '100%', 
    height: 100 
  },
  noticeContent: { 
    padding: spacing.md 
  },
  noticeTitle: { 
    fontSize: typography.base, 
    fontWeight: typography.bold, 
    marginBottom: spacing.xs 
  },
  noticeText: { 
    fontSize: typography.sm, 
    lineHeight: 18 
  },
  adCard: { 
    marginHorizontal: spacing.lg, 
    marginBottom: spacing.md, 
    borderRadius: borderRadius.xl, 
    overflow: 'hidden', 
    height: 180 
  },
  adImage: { 
    width: '100%', 
    height: '100%' 
  },
  adOverlay: { 
    position: 'absolute', 
    bottom: 0, 
    left: 0, 
    right: 0, 
    padding: spacing.lg 
  },
  adTitle: { 
    fontSize: typography.lg, 
    fontWeight: typography.bold, 
    color: colors.white, 
    marginBottom: spacing.xs 
  },
  adDescription: { 
    fontSize: typography.sm, 
    color: colors.white, 
    opacity: 0.9 
  },
  advertiseCta: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    marginHorizontal: spacing.lg, 
    padding: spacing.lg, 
    borderRadius: borderRadius.xl, 
    gap: spacing.md 
  },
  advertiseIcon: { 
    width: 56, 
    height: 56, 
    borderRadius: 28, 
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  advertiseText: { flex: 1 },
  advertiseTitle: { 
    fontSize: typography.base, 
    fontWeight: typography.bold, 
    marginBottom: spacing.xs 
  },
  advertiseSubtitle: { 
    fontSize: typography.sm 
  },
  becomeAgentCta: { 
    marginHorizontal: spacing.lg, 
    marginTop: spacing.md, 
    borderRadius: borderRadius.xl, 
    overflow: 'hidden' 
  },
  becomeAgentGradient: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    padding: spacing.lg, 
    gap: spacing.md 
  },
  becomeAgentIcon: { 
    width: 56, 
    height: 56, 
    borderRadius: 28, 
    backgroundColor: 'rgba(255,255,255,0.2)', 
    alignItems: 'center', 
    justifyContent: 'center' 
  },
  becomeAgentText: { flex: 1 },
  becomeAgentTitle: { 
    fontSize: typography.base, 
    fontWeight: typography.bold, 
    color: colors.white, 
    marginBottom: spacing.xs 
  },
  becomeAgentSubtitle: { 
    fontSize: typography.sm, 
    color: colors.white, 
    opacity: 0.9 
  },
  bottomSpacer: { height: 100 },
  // Error handling styles
  errorContainer: { 
    marginHorizontal: spacing.lg, 
    marginBottom: spacing.lg, 
    borderRadius: borderRadius.lg, 
    borderWidth: 1, 
    padding: spacing.lg, 
    marginTop: spacing.md 
  },
  errorContent: { 
    flexDirection: 'row', 
    alignItems: 'flex-start', 
    marginBottom: spacing.md 
  },
  errorTitle: { 
    fontSize: typography.base, 
    fontWeight: typography.bold, 
    marginBottom: spacing.xs 
  },
  errorMessage: { 
    fontSize: typography.sm 
  },
  retryButton: { 
    backgroundColor: colors.primary, 
    paddingVertical: spacing.md, 
    paddingHorizontal: spacing.lg, 
    borderRadius: borderRadius.lg, 
    alignItems: 'center' 
  },
  retryText: { 
    color: colors.white, 
    fontSize: typography.sm, 
    fontWeight: typography.bold 
  },
  // Skeleton loading styles
  skeleton: { 
    borderRadius: borderRadius.md, 
    marginBottom: spacing.sm 
  },
  // Empty state styles
  emptyState: { 
    alignItems: 'center', 
    justifyContent: 'center', 
    paddingVertical: spacing['2xl'], 
    marginHorizontal: spacing.lg, 
    borderRadius: borderRadius.xl 
  },
  emptyIconContainer: { 
    alignItems: 'center', 
    marginBottom: spacing.md 
  },
  emptyText: { 
    fontSize: typography.base, 
    marginTop: spacing.md 
  },
  emptySubtext: { 
    fontSize: typography.sm, 
    marginTop: spacing.xs, 
    textAlign: 'center' 
  },
  emptyAdsState: { 
    paddingVertical: spacing['2xl'], 
    paddingHorizontal: spacing.lg, 
    borderRadius: borderRadius.lg, 
    alignItems: 'center', 
    marginHorizontal: spacing.lg, 
    marginBottom: spacing.lg 
  },
  emptyAdsText: { 
    fontSize: typography.sm, 
    marginTop: spacing.md 
  },
  sectionTitleRow: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: spacing.sm 
  },
});
