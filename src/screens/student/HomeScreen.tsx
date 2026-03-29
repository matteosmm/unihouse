import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  RefreshControl,
  Image,
  Linking,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ListingCard } from '../../components/Card';
import { UpdateBanner } from '../../components/UpdateBanner';
import { AdBanner } from '../../components/AdBanner';
import { useAuth } from '../../context/AuthContext';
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

export const HomeScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const [listings, setListings] = useState<Listing[]>([]);
  const [popularListings, setPopularListings] = useState<Listing[]>([]);
  const [notices, setNotices] = useState<AdminNotice[]>([]);
  const [homeAds, setHomeAds] = useState<HomeAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [hoveredListingId, setHoveredListingId] = useState<string | null>(null);

  useEffect(() => {
    fetchListings();
    fetchPopularListings();
    fetchNotices();
    fetchHomeAds();
    fetchUnreadCount();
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

  const fetchUnreadCount = async () => {
    if (!user?.id) return;
    try {
      const { count, error } = await supabase
        .from('notifications')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('read', false);
      if (error) throw error;
      setUnreadCount(count || 0);
    } catch (error) {
      console.error('Error fetching unread count:', error);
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
    fetchUnreadCount();
  };

  const categories = [
    { id: 'all', name: 'All', icon: 'apps' },
    { id: 'house', name: 'House', icon: 'business' },
    { id: 'apartment', name: 'Apartment', icon: 'building' },
    { id: 'room', name: 'Room', icon: 'bed' },
  ];

  const renderHomeListingCard = (
    item: Listing,
    badgeIcon: 'star' | 'flame',
    badgeText: string
  ) => {
    const isHovered = hoveredListingId === item.id;

    return (
      <Pressable
        key={`${badgeText.toLowerCase()}-${item.id}`}
        style={[
          styles.listingCardHorizontal,
          { backgroundColor: isDarkMode ? theme.card : colors.white },
          isHovered && styles.listingCardHover,
        ]}
        onPress={() => navigation.navigate('ListingDetail', { listing: item })}
        onHoverIn={() => setHoveredListingId(item.id)}
        onHoverOut={() => setHoveredListingId((current) => (current === item.id ? null : current))}
        onPressIn={() => setHoveredListingId(item.id)}
        onPressOut={() => setHoveredListingId((current) => (current === item.id ? null : current))}
      >
        <View style={styles.cardImageContainerHorizontal}>
          <Image
            source={{ uri: item.images?.[0] || 'https://via.placeholder.com/400x250' }}
            style={styles.cardImage}
            resizeMode="cover"
          />

          <LinearGradient
            colors={isHovered ? ['transparent', 'rgba(0,0,0,0.66)'] : ['transparent', 'rgba(0,0,0,0.1)']}
            style={styles.cardImageGradient}
          />

          <View style={styles.typeBadgeNew}>
            <View style={styles.typeBadgeDot} />
            <Text style={styles.typeBadgeText}>Active</Text>
          </View>

          <View style={styles.cardActionsRail}>
            <View style={styles.cardActionBubble}>
              <Ionicons name="link-outline" size={16} color={colors.white} />
            </View>
            <View style={styles.cardActionBubble}>
              <Ionicons name="heart-outline" size={16} color={colors.white} />
            </View>
          </View>

          {isHovered && (
            <View style={styles.hoverOverlayContent}>
              <View style={styles.hoverTitleRow}>
                <Text style={styles.hoverTitle} numberOfLines={1}>{item.title}</Text>
                <Text style={styles.hoverPrice}>K{item.price?.toLocaleString() || '0'}</Text>
              </View>

              <Text style={styles.hoverLocation} numberOfLines={1}>{item.location}</Text>

              <View style={styles.hoverFeaturesRow}>
                <View style={styles.hoverFeatureItem}>
                  <Ionicons name="bed-outline" size={14} color="rgba(255,255,255,0.9)" />
                  <Text style={styles.hoverFeatureText}>{item.bedrooms || 0}</Text>
                </View>
                <View style={styles.hoverFeatureItem}>
                  <Ionicons name="water-outline" size={14} color="rgba(255,255,255,0.9)" />
                  <Text style={styles.hoverFeatureText}>{item.bathrooms || 0}</Text>
                </View>
                <View style={styles.hoverFeatureItem}>
                  <Ionicons name="resize-outline" size={14} color="rgba(255,255,255,0.9)" />
                  <Text style={styles.hoverFeatureText}>{item.total_rooms || 1}</Text>
                </View>
              </View>

              <View style={styles.hoverMetricsRow}>
                <View style={styles.hoverMetricCell}>
                  <Text style={styles.hoverMetricLabel}>Token price</Text>
                  <Text style={styles.hoverMetricValue}>K{item.price ? Math.max(50, Math.round(item.price * 0.12)) : 50}</Text>
                </View>
                <View style={styles.hoverMetricDivider} />
                <View style={styles.hoverMetricCell}>
                  <Text style={styles.hoverMetricLabel}>Projected IRR</Text>
                  <Text style={styles.hoverMetricValue}>18.9%</Text>
                </View>
                <View style={styles.hoverMetricDivider} />
                <View style={styles.hoverMetricCell}>
                  <Text style={styles.hoverMetricLabel}>Projected APR</Text>
                  <Text style={styles.hoverMetricValue}>15.2%</Text>
                </View>
              </View>
            </View>
          )}
        </View>

        {!isHovered && (
          <View style={styles.cardContentNew}>
            <View style={styles.cardTitleRow}>
              <Text style={[styles.cardTitle, { color: theme.text }]} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.cardPrice}>
                K{item.price?.toLocaleString() || '0'}
              </Text>
            </View>

            <Text style={[styles.cardLocation, { color: theme.textSecondary }]} numberOfLines={1}>
              {item.location}
            </Text>

            <View style={styles.featuresRow}>
              <View style={[styles.featureChip, { backgroundColor: isDarkMode ? theme.background : '#F5F5F5' }]}>
                <Ionicons name="bed-outline" size={14} color={theme.textSecondary} />
                <Text style={[styles.featureText, { color: theme.textSecondary }]}>{item.bedrooms || 0}</Text>
              </View>
              <View style={[styles.featureChip, { backgroundColor: isDarkMode ? theme.background : '#F5F5F5' }]}>
                <Ionicons name="water-outline" size={14} color={theme.textSecondary} />
                <Text style={[styles.featureText, { color: theme.textSecondary }]}>{item.bathrooms || 0}</Text>
              </View>
              <View style={[styles.featureChip, { backgroundColor: isDarkMode ? theme.background : '#F5F5F5' }]}>
                <Ionicons name="home-outline" size={14} color={theme.textSecondary} />
                <Text style={[styles.featureText, { color: theme.textSecondary }]}>{item.total_rooms || 1}</Text>
              </View>
            </View>

            <View style={[styles.metricStrip, { backgroundColor: isDarkMode ? theme.background : '#F7F8FB' }]}>
              <View style={styles.metricStripCell}>
                <Text style={[styles.metricStripLabel, { color: theme.textSecondary }]}>Token price</Text>
                <Text style={[styles.metricStripValue, { color: theme.text }]}>K{item.price ? Math.max(50, Math.round(item.price * 0.12)) : 50}</Text>
              </View>
              <View style={[styles.metricStripCell, styles.metricStripCellCenter]}>
                <Text style={[styles.metricStripLabel, { color: theme.textSecondary }]}>Projected IRR</Text>
                <Text style={[styles.metricStripValue, { color: theme.text }]}>18.9%</Text>
              </View>
              <View style={styles.metricStripCell}>
                <Text style={[styles.metricStripLabel, { color: theme.textSecondary }]}>Projected APR</Text>
                <Text style={[styles.metricStripValue, { color: theme.text }]}>15.2%</Text>
              </View>
            </View>

            <View style={styles.cardBadgeBottom}>
              <Ionicons name={badgeIcon} size={12} color="#FFB800" />
              <Text style={styles.cardBadgeBottomText}>{badgeText}</Text>
            </View>
          </View>
        )}
      </Pressable>
    );
  };

  const [selectedCategory, setSelectedCategory] = useState('all');

  return (
    <View style={[styles.container, { backgroundColor: isDarkMode ? theme.background : '#F5F5F5' }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <UpdateBanner />
      
      {/* Header Section */}
      <View style={[styles.headerContainer, { backgroundColor: isDarkMode ? theme.background : '#F5F5F5' }]}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            {/* Profile and Greeting */}
            <TouchableOpacity 
              style={styles.profileSection}
              onPress={() => navigation.navigate('Profile')}
              activeOpacity={0.8}
            >
              {user?.avatar_url ? (
                <Image source={{ uri: user.avatar_url }} style={styles.profileAvatar} />
              ) : (
                <View style={[styles.profileAvatarPlaceholder, { backgroundColor: colors.primaryMuted }]}>
                  <Text style={styles.profileInitials}>
                    {user?.full_name?.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || 'U'}
                  </Text>
                </View>
              )}
              <View style={styles.greetingContainer}>
                <Text style={[styles.greetingText, { color: theme.text }]}>
                  Hi, {user?.full_name?.split(' ')[0] || 'Student'}
                </Text>
                <TouchableOpacity style={styles.locationButton}>
                  <Text style={[styles.locationText, { color: theme.textSecondary }]}>
                    Zambia
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={theme.textSecondary} />
                </TouchableOpacity>
              </View>
            </TouchableOpacity>

            {/* Notification Bell */}
            <TouchableOpacity
              style={[styles.notificationBtn, { backgroundColor: isDarkMode ? theme.card : colors.white }]}
              onPress={() => navigation.navigate('Notifications')}
            >
              <Ionicons name="notifications-outline" size={22} color={theme.text} />
              {unreadCount > 0 && (
                <View style={styles.notificationBadge}>
                  <Text style={styles.notificationBadgeText}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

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
        contentContainerStyle={styles.contentContainer}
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
                  <View style={[styles.skeleton, { height: 140, backgroundColor: isDarkMode ? theme.background : '#E5E7EB' }]} />
                  <View style={styles.cardContentNew}>
                    <View style={[styles.skeleton, { height: 16, width: '70%', backgroundColor: isDarkMode ? theme.background : '#E5E7EB' }]} />
                    <View style={[styles.skeleton, { height: 12, width: '50%', marginTop: 8, backgroundColor: isDarkMode ? theme.background : '#E5E7EB' }]} />
                  </View>
                </View>
              ))}
            </ScrollView>
          ) : (
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false} 
              contentContainerStyle={styles.listingsScrollContainer}
            >
              {popularListings.map((item) => renderHomeListingCard(item, 'flame', 'Popular'))}
            </ScrollView>
          )}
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
                  <View style={[styles.skeleton, { height: 140, backgroundColor: isDarkMode ? theme.background : '#E5E7EB' }]} />
                  <View style={styles.cardContentNew}>
                    <View style={[styles.skeleton, { height: 16, width: '70%', backgroundColor: isDarkMode ? theme.background : '#E5E7EB' }]} />
                    <View style={[styles.skeleton, { height: 12, width: '50%', marginTop: 8, backgroundColor: isDarkMode ? theme.background : '#E5E7EB' }]} />
                  </View>
                </View>
              ))}
            </ScrollView>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.listingsScrollContainer}
            >
              {listings.map((item) => renderHomeListingCard(item, 'star', 'Featured'))}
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
                  {notice.image_url && <Image source={{ uri: notice.image_url }} style={styles.noticeImage} />}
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
                  <Image source={{ uri: ad.media_url }} style={styles.adImage} />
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
                <Text style={styles.becomeAgentTitle}>Become an Agent</Text>
                <Text style={styles.becomeAgentSubtitle}>List properties & earn • FREE</Text>
              </View>
              <Ionicons name="chevron-forward" size={24} color={colors.white} />
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <View style={styles.bottomSpacer} />
      </ScrollView>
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
    marginBottom: spacing.lg 
  },
  profileSection: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    gap: spacing.md 
  },
  profileAvatar: { 
    width: 50, 
    height: 50, 
    borderRadius: 25, 
    borderWidth: 2, 
    borderColor: colors.white 
  },
  profileAvatarPlaceholder: { 
    width: 50, 
    height: 50, 
    borderRadius: 25, 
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
    borderRadius: borderRadius['2xl'], 
    paddingVertical: spacing.sm, 
    paddingLeft: spacing.md, 
    paddingRight: spacing.xs, 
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
  contentContainer: { paddingTop: spacing.lg, paddingBottom: 100 },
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
  listingCardHover: {
    borderColor: 'rgba(255,255,255,0.35)',
    transform: [{ translateY: -2 }],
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
    height: '100%' 
  },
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
    padding: spacing.md,
    paddingBottom: spacing.lg,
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
  hoverOverlayContent: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
  },
  hoverTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  hoverTitle: {
    flex: 1,
    color: colors.white,
    fontSize: typography.xl,
    fontWeight: typography.bold,
  },
  hoverPrice: {
    color: colors.white,
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
  },
  hoverLocation: {
    marginTop: spacing.xs,
    color: 'rgba(255,255,255,0.9)',
    fontSize: typography.base,
  },
  hoverFeaturesRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  hoverFeatureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  hoverFeatureText: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.medium,
  },
  hoverMetricsRow: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  hoverMetricCell: {
    flex: 1,
    paddingHorizontal: spacing.xs,
  },
  hoverMetricDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  hoverMetricLabel: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: typography.xs,
    marginBottom: 2,
  },
  hoverMetricValue: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.bold,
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
    flex: 1,
    maxWidth: '55%',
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
    marginBottom: spacing.sm 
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
