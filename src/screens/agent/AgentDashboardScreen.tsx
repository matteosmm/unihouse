import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  ImageBackground,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AdBanner } from '../../components/AdBanner';
import { AssistantFloatingButton } from '../../components/AssistantFloatingButton';
import { supabase } from '../../config/supabase';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useFabOffset, useTabBarClearance } from '../../hooks/useTabBarClearance';
import { colors, spacing, typography } from '../../theme';

interface BookingSummary {
  id: string;
  student_name: string;
  status: string;
  created_at: string;
}

interface AgentStats {
  totalListings: number;
  activeListings: number;
  pendingBookings: number;
  confirmedBookings: number;
  totalEarnings: number;
  unreadMessages: number;
}

const AGENT_IMAGES = {
  hero: require('../../../assets/admin-dashboard/control-center-hero.jpg'),
  listings: require('../../../assets/admin-dashboard/listings.jpg'),
  bookings: require('../../../assets/admin-dashboard/bookings.jpg'),
  students: require('../../../assets/admin-dashboard/students.jpg'),
  marketplace: require('../../../assets/admin-dashboard/marketplace.jpg'),
  messages: require('../../../assets/admin-dashboard/messages.jpg'),
} as const;

const EMPTY_STATS: AgentStats = {
  totalListings: 0,
  activeListings: 0,
  pendingBookings: 0,
  confirmedBookings: 0,
  totalEarnings: 0,
  unreadMessages: 0,
};

export const AgentDashboardScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const { width } = useWindowDimensions();
  const tabBarClearance = useTabBarClearance();
  const assistantBottom = useFabOffset(1);

  const background = isDarkMode ? theme.background : '#061712';
  const surface = isDarkMode ? theme.card : '#0D2822';
  const text = '#F8FAFC';
  const muted = '#A9BDB6';
  const tertiary = '#789088';
  const isCompact = width < 380;
  const sectionPadding = isCompact ? spacing.md : spacing.lg;
  const gridPadding = isCompact ? spacing.sm : spacing.md;
  const gridGap = isCompact ? spacing.xs : spacing.sm;
  const cardWidth = (width - gridPadding * 2 - gridGap) / 2;
  const primaryCardWidth = isCompact ? 208 : 236;

  const heroOpacity = useState(new Animated.Value(0))[0];
  const heroTranslateY = useState(new Animated.Value(18))[0];
  const metricsOpacity = useState(new Animated.Value(0))[0];
  const metricsTranslateY = useState(new Animated.Value(18))[0];
  const actionsOpacity = useState(new Animated.Value(0))[0];
  const actionsTranslateY = useState(new Animated.Value(18))[0];
  const activityOpacity = useState(new Animated.Value(0))[0];
  const activityTranslateY = useState(new Animated.Value(18))[0];

  const [stats, setStats] = useState<AgentStats>(EMPTY_STATS);
  const [recentBookings, setRecentBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboardData = useCallback(async () => {
    if (!user?.id) {
      setStats(EMPTY_STATS);
      setRecentBookings([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      setLoading(true);
      const { data: listingsData, error: listingsError } = await supabase
        .from('listings')
        .select('id, available')
        .eq('owner_id', user.id);
      if (listingsError) throw listingsError;

      const listingIds = listingsData?.map((listing) => listing.id) ?? [];
      const activeListings = listingsData?.filter((listing) => listing.available)?.length ?? 0;
      let bookingsData: any[] = [];

      if (listingIds.length > 0) {
        const { data: bookingsRows, error: bookingsError } = await supabase
          .from('bookings')
          .select('id, status, reservation_fee, created_at, student:users!student_id(full_name)')
          .in('listing_id', listingIds)
          .order('created_at', { ascending: false });
        if (bookingsError) throw bookingsError;
        bookingsData = bookingsRows ?? [];
      }

      const pendingBookings = bookingsData.filter((booking) => booking.status === 'pending').length;
      const confirmedBookings = bookingsData.filter((booking) => booking.status === 'confirmed').length;
      const totalEarnings = bookingsData.reduce(
        (sum, booking) => sum + (booking.reservation_fee ?? 0),
        0
      );

      let unreadMessages = 0;
      const { count: unreadCount, error: unreadError } = await supabase
        .from('admin_messages')
        .select('*', { count: 'exact', head: true })
        .eq('receiver_id', user.id)
        .eq('read', false);
      if (!unreadError && typeof unreadCount === 'number') unreadMessages = unreadCount;

      setStats({
        totalListings: listingIds.length,
        activeListings,
        pendingBookings,
        confirmedBookings,
        totalEarnings,
        unreadMessages,
      });
      setRecentBookings(
        bookingsData.slice(0, 5).map((booking) => ({
          id: booking.id,
          student_name: booking.student?.full_name || 'Student',
          status: booking.status,
          created_at: booking.created_at,
        }))
      );
    } catch (error) {
      console.error('Error fetching agent dashboard data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void fetchDashboardData();
    const animate = (opacity: any, translateY: any, duration: number) =>
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);

    Animated.stagger(90, [
      animate(heroOpacity, heroTranslateY, 420),
      animate(metricsOpacity, metricsTranslateY, 380),
      animate(actionsOpacity, actionsTranslateY, 380),
      animate(activityOpacity, activityTranslateY, 380),
    ]).start();
  }, [
    actionsOpacity,
    actionsTranslateY,
    activityOpacity,
    activityTranslateY,
    fetchDashboardData,
    heroOpacity,
    heroTranslateY,
    metricsOpacity,
    metricsTranslateY,
  ]);

  const onRefresh = () => {
    setRefreshing(true);
    void fetchDashboardData();
  };

  const subscriptionStatus = user?.agent_subscription_status ?? 'inactive';
  const isRestricted = subscriptionStatus === 'past_due' || subscriptionStatus === 'inactive';
  const earnings = `K${stats.totalEarnings.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  const metrics = useMemo(
    () => [
      { key: 'total', title: 'Total Listings', value: stats.totalListings, icon: 'home' as const, image: AGENT_IMAGES.listings, color: '#0EA5E9', route: 'AgentManageListings' },
      { key: 'active', title: 'Active Listings', value: stats.activeListings, icon: 'checkmark-circle' as const, image: AGENT_IMAGES.hero, color: '#22C55E', route: 'AgentManageListings' },
      { key: 'pending', title: 'Pending Bookings', value: stats.pendingBookings, icon: 'time' as const, image: AGENT_IMAGES.bookings, color: '#F59E0B', route: 'AgentManageBookings' },
      { key: 'confirmed', title: 'Confirmed Bookings', value: stats.confirmedBookings, icon: 'calendar' as const, image: AGENT_IMAGES.students, color: '#14B8A6', route: 'AgentManageBookings' },
      { key: 'earnings', title: 'Total Earnings', value: earnings, icon: 'cash' as const, image: AGENT_IMAGES.marketplace, color: '#10B981', route: 'AgentEarnings' },
      { key: 'messages', title: 'Unread Messages', value: stats.unreadMessages, icon: 'chatbubbles' as const, image: AGENT_IMAGES.messages, color: '#6D5DFB', route: 'AgentSupportChat' },
    ],
    [earnings, stats]
  );

  const primaryActions = useMemo(
    () => [
      { key: 'add', title: 'Add Listing', subtitle: 'Create a new property post', icon: 'add-circle' as const, image: AGENT_IMAGES.listings, route: 'AgentAddListing', disabled: isRestricted },
      { key: 'bookings', title: 'Manage Bookings', subtitle: 'Review student requests', icon: 'calendar' as const, image: AGENT_IMAGES.bookings, route: 'AgentManageBookings', disabled: isRestricted },
      { key: 'earnings', title: 'View Earnings', subtitle: 'Track payments received', icon: 'wallet' as const, image: AGENT_IMAGES.marketplace, route: 'AgentEarnings', disabled: false },
      { key: 'support', title: 'Support Inbox', subtitle: 'Talk to the UniHouse team', icon: 'chatbubbles' as const, image: AGENT_IMAGES.messages, route: 'AgentSupportChat', disabled: false },
    ],
    [isRestricted]
  );

  const tools = useMemo(
    () => [
      { key: 'listings', title: 'Manage Listings', icon: 'home' as const, color: '#0EA5E9', route: 'AgentManageListings', disabled: isRestricted },
      { key: 'marketplace', title: 'Marketplace', icon: 'cart' as const, color: '#10B981', route: 'AgentMarketplace', disabled: isRestricted },
      { key: 'reviews', title: 'Reviews', icon: 'star' as const, color: '#F59E0B', route: 'AgentReviews', disabled: false },
      { key: 'adverts', title: 'Adverts', icon: 'megaphone' as const, color: '#3B82F6', route: 'AgentAdvertisements', disabled: isRestricted },
      { key: 'notifications', title: 'Notifications', icon: 'notifications' as const, color: '#8B5CF6', route: 'Notifications', disabled: false },
      { key: 'map', title: 'Boarding House Map', icon: 'map' as const, color: '#3D6B5F', route: 'BoardingHouseMap', disabled: false },
    ],
    [isRestricted]
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: background }]} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.white} />}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: tabBarClearance + 72 }]}
      >
        <Animated.View style={{ opacity: heroOpacity, transform: [{ translateY: heroTranslateY }] }}>
          <ImageBackground
            source={AGENT_IMAGES.hero}
            style={[styles.hero, { marginHorizontal: isCompact ? spacing.sm : spacing.md, borderRadius: isCompact ? 22 : 28 }]}
            imageStyle={[styles.heroImage, { borderRadius: isCompact ? 22 : 28 }]}
          >
            <LinearGradient
              colors={['rgba(3, 28, 23, 0.70)', 'rgba(7, 71, 57, 0.78)', 'rgba(5, 42, 35, 0.94)']}
              style={[styles.heroOverlay, { paddingHorizontal: sectionPadding }]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <View style={styles.heroHeaderRow}>
                <View style={styles.brandRow}>
                  <Image source={require('../../../assets/icon.png')} style={styles.brandLogo} />
                  <View>
                    <Text style={styles.brandName}>UNIHOUSE</Text>
                    <Text style={styles.brandTagline}>BH Assistance workspace</Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => navigation.navigate('AgentProfile')} accessibilityLabel="Open profile">
                  <View style={[styles.avatar, isCompact && styles.avatarCompact]}>
                    <Ionicons name="person" size={isCompact ? 20 : 22} color={colors.white} />
                  </View>
                </TouchableOpacity>
              </View>

              <View style={styles.heroTitleBlock}>
                <Text style={[styles.greeting, isCompact && styles.greetingCompact]}>BH Assistance Portal</Text>
                <Text style={[styles.subGreeting, isCompact && styles.subGreetingCompact]} numberOfLines={1}>
                  Welcome back, {user?.full_name || 'BH Assistance'}
                </Text>
              </View>

              <View style={styles.heroMetaRow}>
                <View style={styles.metaPill}>
                  <Ionicons name="calendar" size={14} color={colors.white} />
                  <Text style={styles.metaPillText}>{stats.pendingBookings} pending bookings</Text>
                </View>
                <View style={styles.metaPill}>
                  <Ionicons name="mail-unread" size={14} color={colors.white} />
                  <Text style={styles.metaPillText}>{stats.unreadMessages} unread</Text>
                </View>
              </View>

              <TouchableOpacity style={styles.heroAction} onPress={() => navigation.navigate('AgentEarnings')} activeOpacity={0.84}>
                <View style={styles.heroActionIcon}>
                  <Ionicons name="wallet" size={19} color={colors.primary} />
                </View>
                <View style={styles.heroActionCopy}>
                  <Text style={styles.heroActionTitle}>Earnings</Text>
                  <Text style={styles.heroActionSubtitle}>{earnings} earned from bookings</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.white} />
              </TouchableOpacity>
            </LinearGradient>
          </ImageBackground>
        </Animated.View>

        <Animated.View style={{ opacity: metricsOpacity, transform: [{ translateY: metricsTranslateY }] }}>
          <SectionHeader title="Performance Snapshot" caption="Live totals" color={text} muted={muted} padding={sectionPadding} />
          <View style={[styles.grid, { paddingHorizontal: gridPadding, gap: gridGap }]}>
            {metrics.map((item) => (
              <TouchableOpacity key={item.key} style={[styles.statCard, { width: cardWidth }]} onPress={() => navigation.navigate(item.route)} activeOpacity={0.9}>
                <ImageBackground source={item.image} style={styles.statImage} imageStyle={styles.statImageRadius}>
                  <LinearGradient colors={['rgba(3, 28, 23, 0.18)', 'rgba(3, 28, 23, 0.92)']} style={styles.statGradient}>
                    <View style={[styles.statIcon, { backgroundColor: item.color }]}>
                      <Ionicons name={item.icon} size={18} color={colors.white} />
                    </View>
                    <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.62}>{item.value}</Text>
                    <Text style={styles.statTitle} numberOfLines={1}>{item.title}</Text>
                  </LinearGradient>
                </ImageBackground>
              </TouchableOpacity>
            ))}
          </View>
        </Animated.View>

        <Animated.View style={{ opacity: actionsOpacity, transform: [{ translateY: actionsTranslateY }] }}>
          <SectionHeader title="Primary Actions" caption="Most used tools" color={text} muted={muted} padding={sectionPadding} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.actionRail, { paddingHorizontal: sectionPadding }]}>
            {primaryActions.map((action) => (
              <TouchableOpacity
                key={action.key}
                style={[styles.primaryCard, { width: primaryCardWidth }, action.disabled && styles.disabled]}
                onPress={() => navigation.navigate(action.route)}
                disabled={action.disabled}
                activeOpacity={0.9}
              >
                <ImageBackground source={action.image} style={styles.primaryImage} imageStyle={styles.primaryImageRadius}>
                  <LinearGradient colors={['rgba(3, 28, 23, 0.22)', 'rgba(3, 28, 23, 0.94)']} style={styles.primaryGradient}>
                    <View style={styles.primaryIcon}>
                      <Ionicons name={action.icon} size={22} color={colors.white} />
                    </View>
                    <Text style={styles.primaryTitle}>{action.title}</Text>
                    <Text style={styles.primarySubtitle} numberOfLines={1}>{action.subtitle}</Text>
                  </LinearGradient>
                </ImageBackground>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <SectionHeader title="Operations Tools" caption="Everything else" color={text} muted={muted} padding={sectionPadding} />
          <View style={[styles.grid, { paddingHorizontal: gridPadding, gap: gridGap }]}>
            {tools.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={[styles.toolCard, { backgroundColor: surface, width: cardWidth }, item.disabled && styles.disabled]}
                onPress={() => navigation.navigate(item.route)}
                disabled={item.disabled}
                activeOpacity={0.85}
              >
                <View style={[styles.toolIcon, { backgroundColor: item.color }]}>
                  <Ionicons name={item.icon} size={18} color={colors.white} />
                </View>
                <Text style={[styles.toolText, { color: text }]} numberOfLines={2}>{item.title}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Animated.View>

        <Animated.View style={{ opacity: activityOpacity, transform: [{ translateY: activityTranslateY }] }}>
          <SectionHeader title="Recent Booking Activity" caption="Latest events" color={text} muted={muted} padding={sectionPadding} />
          <View style={[styles.activitySection, { paddingHorizontal: sectionPadding }]}>
            {loading ? (
              <View style={[styles.loadingCard, { backgroundColor: surface }]}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.loadingText, { color: muted }]}>Refreshing dashboard data...</Text>
              </View>
            ) : recentBookings.length > 0 ? (
              recentBookings.map((booking, index) => (
                <View key={booking.id} style={[styles.activityItem, { backgroundColor: surface }]}>
                  <View style={styles.timeline}>
                    <View style={[styles.activityDot, { backgroundColor: colors.primary }]} />
                    {index < recentBookings.length - 1 ? <View style={styles.activityLine} /> : null}
                  </View>
                  <View style={styles.activityCopy}>
                    <Text style={[styles.activityTitle, { color: text }]}>{booking.student_name}</Text>
                    <Text style={[styles.activityStatus, { color: muted }]}>Booking status: {booking.status}</Text>
                    <Text style={[styles.activityTime, { color: tertiary }]}>
                      {new Date(booking.created_at).toLocaleDateString()} at{' '}
                      {new Date(booking.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                </View>
              ))
            ) : (
              <View style={[styles.emptyCard, { backgroundColor: surface }]}>
                <Ionicons name="time-outline" size={46} color={tertiary} />
                <Text style={[styles.emptyTitle, { color: text }]}>No recent bookings</Text>
                <Text style={[styles.emptyText, { color: muted }]}>New student booking requests will appear here automatically.</Text>
              </View>
            )}
          </View>
        </Animated.View>

        <View style={styles.adSection}><AdBanner showLabel={false} /></View>
      </ScrollView>
      <AssistantFloatingButton bottom={assistantBottom} onPress={() => navigation.navigate('UniHouseAssistant')} />
    </SafeAreaView>
  );
};

const SectionHeader = ({ title, caption, color, muted, padding }: any) => (
  <View style={[styles.sectionHeader, { paddingHorizontal: padding }]}>
    <Text style={[styles.sectionTitle, { color }]}>{title}</Text>
    <Text style={[styles.sectionCaption, { color: muted }]}>{caption}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1 },
  contentContainer: { paddingBottom: spacing['2xl'] },
  hero: { marginTop: spacing.sm, borderRadius: 28, overflow: 'hidden' },
  heroImage: { resizeMode: 'cover' },
  heroOverlay: { minHeight: 292, paddingTop: spacing.md, paddingBottom: spacing.lg },
  heroHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandLogo: { width: 42, height: 42, borderRadius: 12 },
  brandName: { color: colors.white, fontSize: typography.lg, fontWeight: typography.bold, letterSpacing: 0.4 },
  brandTagline: { color: 'rgba(255,255,255,0.76)', fontSize: 10, marginTop: 1 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  avatarCompact: { width: 40, height: 40, borderRadius: 20 },
  heroTitleBlock: { marginTop: spacing.lg },
  greeting: { fontSize: typography['2xl'], fontWeight: typography.bold, color: colors.white },
  greetingCompact: { fontSize: typography.xl },
  subGreeting: { fontSize: typography.sm, color: 'rgba(255,255,255,0.86)', marginTop: spacing.xs },
  subGreetingCompact: { fontSize: typography.xs },
  heroMetaRow: { marginTop: spacing.md, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metaPill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: 999, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)' },
  metaPillText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold },
  heroAction: { minHeight: 56, marginTop: spacing.md, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, borderRadius: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  heroActionIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  heroActionCopy: { flex: 1, marginHorizontal: spacing.sm },
  heroActionTitle: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  heroActionSubtitle: { color: 'rgba(255,255,255,0.76)', fontSize: 11, marginTop: 2 },
  sectionHeader: { marginTop: spacing.lg, marginBottom: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  sectionCaption: { fontSize: typography.xs, fontWeight: typography.medium, textTransform: 'uppercase', letterSpacing: 0.8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  statCard: { minHeight: 148, borderRadius: 20, overflow: 'hidden' },
  statImage: { flex: 1, minHeight: 148 },
  statImageRadius: { borderRadius: 20 },
  statGradient: { borderRadius: 20, paddingHorizontal: spacing.md, paddingVertical: spacing.md, minHeight: 148, justifyContent: 'space-between' },
  statIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: typography['2xl'], fontWeight: typography.bold, color: colors.white, marginTop: spacing.md, fontVariant: ['tabular-nums'] },
  statTitle: { fontSize: typography.xs, color: 'rgba(255,255,255,0.9)', fontWeight: typography.medium, marginTop: spacing.xs },
  actionRail: { gap: spacing.md },
  primaryCard: { minHeight: 164, borderRadius: 22, overflow: 'hidden' },
  primaryImage: { flex: 1, minHeight: 164 },
  primaryImageRadius: { borderRadius: 22 },
  primaryGradient: { borderRadius: 22, padding: spacing.lg, minHeight: 164, justifyContent: 'space-between' },
  primaryIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  primaryTitle: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold, marginTop: spacing.lg },
  primarySubtitle: { color: 'rgba(255,255,255,0.86)', fontSize: typography.sm, marginTop: spacing.xs },
  toolCard: { borderRadius: 18, paddingVertical: spacing.md, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: 'rgba(148,163,184,0.14)' },
  toolIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  toolText: { flex: 1, fontSize: typography.sm, fontWeight: typography.semibold },
  disabled: { opacity: 0.5 },
  activitySection: { gap: spacing.sm },
  loadingCard: { borderRadius: 18, padding: spacing.lg, alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: 'rgba(148,163,184,0.12)' },
  loadingText: { fontSize: typography.sm },
  activityItem: { flexDirection: 'row', borderRadius: 18, padding: spacing.md, borderWidth: 1, borderColor: 'rgba(148,163,184,0.12)' },
  timeline: { width: 18, alignItems: 'center', marginRight: spacing.sm },
  activityDot: { width: 10, height: 10, borderRadius: 5, marginTop: 4 },
  activityLine: { width: 2, flex: 1, marginTop: spacing.xs, borderRadius: 2, backgroundColor: 'rgba(148,163,184,0.28)' },
  activityCopy: { flex: 1 },
  activityTitle: { fontSize: typography.base, fontWeight: typography.semibold },
  activityStatus: { marginTop: spacing.xs, fontSize: typography.sm },
  activityTime: { marginTop: spacing.xs, fontSize: typography.xs },
  emptyCard: { borderRadius: 18, padding: spacing.xl, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(148,163,184,0.12)' },
  emptyTitle: { fontSize: typography.base, fontWeight: typography.bold, marginTop: spacing.md },
  emptyText: { fontSize: typography.sm, textAlign: 'center', marginTop: spacing.xs },
  adSection: { marginTop: spacing.xl, paddingHorizontal: spacing.lg },
});
