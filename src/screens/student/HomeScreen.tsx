import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Image,
  ImageBackground,
  Linking,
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
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

const HOME_SHORTCUTS = [
  { label: 'Find a room', icon: 'business-outline', route: 'Listings', tint: '#E8F0EE', color: '#1A3C34' },
  { label: 'Book a ride', icon: 'bus-outline', route: 'Transport', tint: '#FFF3D6', color: '#B45309' },
  { label: 'Marketplace', icon: 'bag-handle-outline', route: 'Marketplace', tint: '#E9EEFF', color: '#3156C8' },
  { label: 'My bookings', icon: 'ticket-outline', route: 'MyBookings', tint: '#F2EAFE', color: '#7C3AED' },
] as const;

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
    const proximity = item.university_proximity === 'Both'
      ? 'CBU & Northrise'
      : item.university_proximity || 'Campus';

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
            {propertyType} · {proximity}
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
    { id: 'all', name: 'All', icon: 'apps-outline' },
    { id: 'house', name: 'House', icon: 'home-outline' },
    { id: 'apartment', name: 'Apartment', icon: 'business-outline' },
    { id: 'room', name: 'Room', icon: 'bed-outline' },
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
      
      {/* Compact app header */}
      <View style={[styles.headerContainer, { backgroundColor: isDarkMode ? theme.background : '#F5F5F5' }]}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.greetingBlock}>
              <Text style={[styles.greetingEyebrow, { color: theme.textSecondary }]}>WELCOME BACK</Text>
              <Text style={[styles.greetingName, { color: theme.text }]} numberOfLines={1}>
                Hello, {user?.full_name?.split(' ')[0] || 'Student'}
              </Text>
              <View style={styles.campusLine}>
                <Ionicons name="location" size={13} color={colors.accent} />
                <Text style={[styles.campusText, { color: theme.textSecondary }]} numberOfLines={1}>{user?.university || 'Your campus'}, Zambia</Text>
              </View>
            </View>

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
        </View>
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: tabBarClearance + 72 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
      >
        <View style={styles.heroSection}>
          <ImageBackground
            source={require('../../../assets/photos/student-housing-hero.jpg')}
            style={styles.heroImage}
            imageStyle={styles.heroImageRadius}
            resizeMode="cover"
          >
            <LinearGradient colors={['rgba(15,42,36,0.08)', 'rgba(15,42,36,0.92)']} style={styles.heroOverlay}>
              <View style={styles.heroBadge}>
                <Ionicons name="shield-checkmark" size={13} color="#D1FAE5" />
                <Text style={styles.heroBadgeText}>VERIFIED STUDENT LIVING</Text>
              </View>
              <View style={styles.heroCopy}>
                <Text style={styles.heroTitle}>A better campus life starts here.</Text>
                <Text style={styles.heroSubtitle}>Homes, transport and student essentials in one trusted place.</Text>
                <TouchableOpacity style={styles.heroButton} onPress={() => navigation.navigate('Listings')} activeOpacity={0.88}>
                  <Text style={styles.heroButtonText}>Explore homes</Text>
                  <Ionicons name="arrow-forward" size={17} color={colors.primary} />
                </TouchableOpacity>
              </View>
            </LinearGradient>
          </ImageBackground>

          <TouchableOpacity
            style={[styles.heroSearch, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => navigation.navigate('Search')}
            activeOpacity={0.9}
          >
            <View style={styles.heroSearchIcon}><Ionicons name="search" size={19} color={colors.white} /></View>
            <View style={styles.heroSearchCopy}>
              <Text style={[styles.heroSearchLabel, { color: theme.text }]}>Where do you want to live?</Text>
              <Text style={[styles.heroSearchHint, { color: theme.textSecondary }]}>Search areas, boarding houses or campus</Text>
            </View>
            <Ionicons name="options-outline" size={20} color={theme.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={[styles.shortcutsCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {HOME_SHORTCUTS.map((shortcut) => (
            <TouchableOpacity
              key={shortcut.label}
              style={styles.shortcut}
              onPress={() => navigation.navigate(shortcut.route)}
              activeOpacity={0.75}
            >
              <View style={[styles.shortcutIcon, { backgroundColor: shortcut.tint }]}>
                <Ionicons name={shortcut.icon} size={21} color={shortcut.color} />
              </View>
              <Text style={[styles.shortcutLabel, { color: theme.text }]} numberOfLines={2}>{shortcut.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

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
                  : { backgroundColor: isDarkMode ? theme.card : colors.white, borderColor: theme.border }
              ]}
              onPress={() => {
                setSelectedCategory(category.id);
                if (category.id !== 'all') navigation.navigate('Listings', { type: category.id });
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name={category.icon as any}
                size={15}
                color={selectedCategory === category.id ? colors.white : theme.textSecondary}
              />
              <Text style={[
                styles.categoryTabText,
                selectedCategory === category.id ? styles.categoryTabTextActive : { color: theme.text }
              ]}>{category.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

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
            <View>
              <Text style={styles.sectionEyebrow}>TRENDING CAMPUS HOMES</Text>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Popular homes</Text>
            </View>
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

        {/* Featured Listings Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={styles.sectionEyebrow}>HANDPICKED FOR YOU</Text>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Fresh listings</Text>
            </View>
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
              <Text style={[styles.advertiseSubtitle, { color: colors.darkGray }]}>Reach thousands of students • FREE</Text>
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
                <Text style={styles.becomeAgentSubtitle}>List properties & earn • FREE</Text>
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
  headerContainer: { paddingTop: 48, paddingBottom: spacing.xs },
  header: { paddingHorizontal: spacing.lg },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greetingBlock: { flex: 1, paddingRight: spacing.md },
  greetingEyebrow: { fontSize: 9, fontWeight: typography.bold, letterSpacing: 1.4 },
  greetingName: { fontSize: 22, lineHeight: 27, fontWeight: typography.bold, marginTop: 2 },
  campusLine: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  campusText: { flex: 1, fontSize: typography.xs },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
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
  headerIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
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
  heroSection: { marginHorizontal: spacing.lg, paddingBottom: 33 },
  heroImage: { height: 245, justifyContent: 'flex-end' },
  heroImageRadius: { borderRadius: borderRadius['2xl'] },
  heroOverlay: { flex: 1, justifyContent: 'space-between', padding: spacing.lg, borderRadius: borderRadius['2xl'], borderCurve: 'continuous' },
  heroBadge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 6, borderRadius: borderRadius.full, backgroundColor: 'rgba(15,42,36,0.58)', borderWidth: 1, borderColor: 'rgba(209,250,229,0.28)' },
  heroBadgeText: { color: '#D1FAE5', fontSize: 8, fontWeight: typography.bold, letterSpacing: 1 },
  heroCopy: { maxWidth: '91%', paddingBottom: spacing.md },
  heroTitle: { color: colors.white, fontSize: 27, lineHeight: 31, fontWeight: typography.bold, letterSpacing: -0.5 },
  heroSubtitle: { color: 'rgba(255,255,255,0.82)', fontSize: typography.sm, lineHeight: 19, marginTop: spacing.xs, maxWidth: '92%' },
  heroButton: { alignSelf: 'flex-start', minHeight: 41, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, paddingHorizontal: spacing.md, borderRadius: borderRadius.full, backgroundColor: colors.white },
  heroButtonText: { color: colors.primary, fontSize: typography.sm, fontWeight: typography.bold },
  heroSearch: { position: 'absolute', left: spacing.md, right: spacing.md, bottom: 4, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: 10, borderWidth: 1, borderRadius: borderRadius.xl, borderCurve: 'continuous', boxShadow: '0 12px 30px rgba(15,42,36,0.18)' },
  heroSearchIcon: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  heroSearchCopy: { flex: 1 },
  heroSearchLabel: { fontSize: typography.sm, fontWeight: typography.bold },
  heroSearchHint: { fontSize: 10, marginTop: 2 },
  shortcutsCard: { flexDirection: 'row', marginHorizontal: spacing.lg, marginTop: spacing.sm, paddingVertical: spacing.md, paddingHorizontal: spacing.xs, borderWidth: 1, borderRadius: borderRadius.xl, borderCurve: 'continuous', boxShadow: '0 8px 24px rgba(15,42,36,0.06)' },
  shortcut: { flex: 1, alignItems: 'center', paddingHorizontal: 2 },
  shortcutIcon: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 7, borderCurve: 'continuous' },
  shortcutLabel: { minHeight: 26, fontSize: 10, lineHeight: 13, fontWeight: typography.semibold, textAlign: 'center' },
  categoryTabs: {
    marginTop: spacing.lg,
    marginBottom: spacing.xl,
  },
  categoryTabsContainer: {
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  categoryTab: {
    minHeight: 39,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: borderRadius.full,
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
  contentContainer: { paddingTop: spacing.md },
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
  sectionEyebrow: { color: colors.accent, fontSize: 8, fontWeight: typography.bold, letterSpacing: 1.2, marginBottom: 2 },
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
    width: 286,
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
    height: 174,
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
