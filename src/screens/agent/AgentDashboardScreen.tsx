import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabase';
import { colors, typography, spacing, gradients, shadows } from '../../theme';
import { useTheme } from '../../context/ThemeContext';
import { AdBanner } from '../../components/AdBanner';
import { Skeleton } from '../../components/Skeleton';
import { useTabBarClearance } from '../../hooks/useTabBarClearance';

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

// The dark premium header gradient was dropped when the portal moved to a
// light theme; premium is now signalled by the gold pill and card accents.
const PREMIUM_STAT_GRADIENTS = [
  ['#F59E0B', '#D97706'] as const,
  ['#FBBF24', '#F59E0B'] as const,
  ['#F97316', '#EA580C'] as const,
  ['#22D3EE', '#0EA5E9'] as const,
  ['#FACC15', '#EAB308'] as const,
  ['#C084FC', '#A855F7'] as const,
] as const;
const PREMIUM_QUICK_ACTION_GRADIENTS = [
  ['#F59E0B', '#D97706'] as const,
  ['#FBBF24', '#F59E0B'] as const,
  ['#22D3EE', '#0EA5E9'] as const,
  ['#34D399', '#059669'] as const,
  ['#C084FC', '#A855F7'] as const,
  ['#F97316', '#EA580C'] as const,
  ['#FACC15', '#F59E0B'] as const,
] as const;
const PREMIUM_ACCENT = '#FACC15';

const DEFAULT_QUICK_ACTION_GRADIENTS = [
  gradients.sunrise,
  gradients.primary,
  gradients.sunset,
  gradients.emerald,
  gradients.secondary,
  gradients.sunrise,
  gradients.midnight,
] as const;

export const AgentDashboardScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme } = useTheme();
  // The floating tab bar is absolutely positioned and ~65px + the bottom
  // inset tall, so a fixed 48px of padding left the last card under it.
  const tabBarClearance = useTabBarClearance();
  const [stats, setStats] = useState<AgentStats>({
    totalListings: 0,
    activeListings: 0,
    pendingBookings: 0,
    confirmedBookings: 0,
    totalEarnings: 0,
    unreadMessages: 0,
  });
  const [recentBookings, setRecentBookings] = useState<BookingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboardData = useCallback(async () => {
    if (!user?.id) {
      setStats({
        totalListings: 0,
        activeListings: 0,
        pendingBookings: 0,
        confirmedBookings: 0,
        totalEarnings: 0,
        unreadMessages: 0,
      });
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

      if (!unreadError && typeof unreadCount === 'number') {
        unreadMessages = unreadCount;
      }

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
  }, [fetchDashboardData]);

  const onRefresh = () => {
    setRefreshing(true);
    void fetchDashboardData();
  };

  type GradientStops =
    | readonly [string, string]
    | readonly [string, string, string]
    | readonly [string, string, string, string];
  type MutableGradientStops = [string, string] | [string, string, string] | [string, string, string, string];

  const toLinearGradientColors = (stops: GradientStops): MutableGradientStops =>
    [...stops] as MutableGradientStops;

  const StatCard = ({
    title,
    value,
    icon,
    gradient,
    isPremium = false,
  }: {
    title: string;
    value: string | number;
    icon: any;
    gradient: GradientStops;
    isPremium?: boolean;
  }) => (
    <View style={[styles.statCard, isPremium && styles.premiumStatCard]}>
      <LinearGradient
        colors={toLinearGradientColors(gradient)}
        style={[styles.statGradient, isPremium && styles.premiumStatGradient]}
      >
        <View style={[styles.statIcon, isPremium && styles.premiumStatIcon]}>
          <Ionicons name={icon} size={24} color={isPremium ? PREMIUM_ACCENT : colors.white} />
        </View>
        {/* Earnings can run to "K1,234,567.00" in a half-width card. Shrinking
            it to fit keeps every card one line tall; wrapping made the grid
            ragged and pushed the label out of the card. */}
        <Text
          style={[styles.statValue, isPremium && styles.premiumStatValue]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {value}
        </Text>
        <Text
          style={[styles.statTitle, isPremium && styles.premiumStatTitle]}
          numberOfLines={1}
        >
          {title}
        </Text>
      </LinearGradient>
    </View>
  );

  const QuickAction = ({
    title,
    icon,
    onPress,
    color,
    gradient,
    disabled = false,
    isPremium = false,
  }: {
    title: string;
    icon: any;
    onPress: () => void;
    color: string;
    gradient?: GradientStops;
    disabled?: boolean;
    isPremium?: boolean;
  }) => {
    // White card with a colour-chip icon, mirroring the Minister portal.
    // `gradient` is still accepted so no call site had to change; it is only
    // used to tint the icon chip when an explicit colour was not supplied.
    const chipColor = disabled
      ? colors.lightGray
      : color || (gradient ? gradient[0] : colors.primary);

    return (
      <TouchableOpacity
        style={[
          styles.actionCard,
          { backgroundColor: theme.card, borderColor: theme.border },
          disabled && styles.actionCardDisabled,
          isPremium && styles.actionCardPremium,
        ]}
        onPress={onPress}
        disabled={disabled}
        activeOpacity={0.85}
      >
        <View style={[styles.actionIcon, { backgroundColor: chipColor }]}>
          <Ionicons name={icon} size={20} color={disabled ? colors.secondaryText : colors.white} />
        </View>
        <Text
          style={[styles.actionTitle, { color: disabled ? colors.secondaryText : theme.text }]}
          numberOfLines={2}
        >
          {title}
        </Text>
      </TouchableOpacity>
    );
  };

  const subscriptionStatus = user?.agent_subscription_status ?? 'inactive';
  const renewAtIso = user?.agent_subscription_renew_at ?? null;
  const renewAt = useMemo(() => (renewAtIso ? new Date(renewAtIso) : null), [renewAtIso]);

  const daysBetween = (futureDate: Date | null) => {
    if (!futureDate) return null;
    const now = new Date();
    const diffMs = futureDate.getTime() - now.getTime();
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  };

  const renewalDaysLeft = daysBetween(renewAt);

  const isRestricted = subscriptionStatus === 'past_due' || subscriptionStatus === 'inactive';
  const hasPremiumAccess = subscriptionStatus === 'active' || subscriptionStatus === 'trial';
  const renewalDateText = renewAt
    ? renewAt.toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : null;
  const totalEarningsDisplay = `K${stats.totalEarnings.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  const banner = (() => {
    switch (subscriptionStatus) {
      case 'trial':
        return null; // Hide trial banner, keep counting in background
      case 'past_due':
        return {
          backgroundColor: theme.badgeBackground,
          textColor: theme.badgeText,
          icon: 'alert',
          message: 'Your subscription is past due. Settle payment to reactivate your agent tools.',
        };
      case 'inactive':
        return {
          backgroundColor: theme.card,
          textColor: theme.text,
          icon: 'information-circle',
          message: 'Activate an agent plan to unlock listings, marketplace, and bookings tools.',
        };
      case 'active':
      default:
        if (renewalDaysLeft && renewalDaysLeft <= 3) {
          return {
            backgroundColor: '#FEF3C7',
            textColor: '#92400E',
            icon: 'warning',
            message: 'Renewal is due soon. Submit proof of payment to avoid interruption.',
          };
        }
        return null;
    }
  })();

  const premiumRenewalCard = hasPremiumAccess && renewalDateText ? (
    <View style={styles.premiumRenewalCard}>
      <View style={styles.premiumRenewalRow}>
        <Ionicons name="sparkles" size={18} color={PREMIUM_ACCENT} />
        <Text style={styles.premiumRenewalTitle}>Premium Subscription Active</Text>
      </View>
      <Text style={styles.premiumRenewalText}>Your subscription will renew on</Text>
      <Text style={styles.premiumRenewalDate}>{renewalDateText}</Text>
      <TouchableOpacity
        style={styles.premiumRenewalAction}
        onPress={() => navigation.navigate('AgentBilling')}
        activeOpacity={0.85}
      >
        <Text style={styles.premiumRenewalActionText}>Manage</Text>
        <Ionicons name="arrow-forward" size={16} color={PREMIUM_ACCENT} />
      </TouchableOpacity>
    </View>
  ) : null;

  return (
    <SafeAreaView
      style={[styles.container, hasPremiumAccess && styles.premiumContainer]}
      edges={['top', 'bottom']}
    >
      <StatusBar style="dark" />
      {/* White hero card — same structure as the Minister portal, light theme */}
      <View style={[styles.hero, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.heroRow}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.heroTitle, { color: theme.text }]}>BH Assistance Portal</Text>
            <Text style={[styles.heroSub, { color: theme.textSecondary }]} numberOfLines={1}>
              Welcome, {user?.full_name || 'BH Assistance'}
            </Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.iconCircle, { backgroundColor: theme.background }]}
              onPress={() => navigation.navigate('Notifications')}
              accessibilityLabel="Notifications"
            >
              <Ionicons name="notifications-outline" size={20} color={theme.text} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate('AgentProfile')}
              accessibilityLabel="Profile"
            >
              <View style={styles.heroAvatar}>
                <Ionicons name="person" size={20} color={colors.white} />
              </View>
            </TouchableOpacity>
          </View>
        </View>

        <View
          style={[
            styles.heroPill,
            hasPremiumAccess ? styles.heroPillPremium : styles.heroPillStandard,
          ]}
        >
          <Ionicons
            name={hasPremiumAccess ? 'star' : 'business-outline'}
            size={13}
            color={hasPremiumAccess ? '#92400E' : colors.primary}
          />
          <Text
            style={[
              styles.heroPillText,
              { color: hasPremiumAccess ? '#92400E' : colors.primary },
            ]}
          >
            {hasPremiumAccess ? 'Premium · Boarding House Management' : 'Boarding House Management'}
          </Text>
        </View>
      </View>

      {loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          <View style={styles.skelRow}>
            <Skeleton height={92} radius={20} style={{ flex: 1 }} />
            <Skeleton height={92} radius={20} style={{ flex: 1 }} />
          </View>
          <View style={styles.skelRow}>
            <Skeleton height={92} radius={20} style={{ flex: 1 }} />
            <Skeleton height={92} radius={20} style={{ flex: 1 }} />
          </View>
          <Skeleton height={120} radius={20} style={{ marginTop: 4 }} />
        </View>
      ) : (
        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={[
            styles.scrollContent,
            hasPremiumAccess && styles.premiumScrollContent,
            { paddingBottom: tabBarClearance },
          ]}
        >
          {premiumRenewalCard}
          {banner && (
            <View
              style={[styles.statusBanner, { backgroundColor: banner.backgroundColor }]}
            >
              <View style={styles.statusBannerHeader}>
                <View style={styles.statusBannerIcon}>
                  <Ionicons
                    name={banner.icon as any}
                    size={20}
                    color={banner.textColor}
                  />
                </View>
                <TouchableOpacity
                  onPress={() => navigation.navigate('AgentBilling')}
                  style={styles.statusBannerLink}
                >
                  <Text style={[styles.statusBannerLinkText, { color: banner.textColor }]}>Manage Billing</Text>
                  <Ionicons name="arrow-forward" size={16} color={banner.textColor} />
                </TouchableOpacity>
              </View>
              <Text style={[styles.statusBannerText, { color: banner.textColor }]}>
                {banner.message}
              </Text>
            </View>
          )}

          <View style={[styles.statsContainer, hasPremiumAccess && styles.premiumStatsContainer]}>
            <StatCard
              title="Total Listings"
              value={stats.totalListings}
              icon="home"
              gradient={hasPremiumAccess ? PREMIUM_STAT_GRADIENTS[0] : gradients.primary}
              isPremium={hasPremiumAccess}
            />
            <StatCard
              title="Active Listings"
              value={stats.activeListings}
              icon="checkmark-circle"
              gradient={hasPremiumAccess ? PREMIUM_STAT_GRADIENTS[1] : gradients.secondary}
              isPremium={hasPremiumAccess}
            />
            <StatCard
              title="Pending Bookings"
              value={stats.pendingBookings}
              icon="time"
              gradient={hasPremiumAccess ? PREMIUM_STAT_GRADIENTS[2] : (['#FF9A9E', '#FAD0C4'] as const)}
              isPremium={hasPremiumAccess}
            />
            <StatCard
              title="Confirmed Bookings"
              value={stats.confirmedBookings}
              icon="calendar"
              gradient={hasPremiumAccess ? PREMIUM_STAT_GRADIENTS[3] : (['#43CEA2', '#185A9D'] as const)}
              isPremium={hasPremiumAccess}
            />
            <StatCard
              title="Total Earnings"
              value={totalEarningsDisplay}
              icon="cash"
              gradient={hasPremiumAccess ? PREMIUM_STAT_GRADIENTS[4] : gradients.dark}
              isPremium={hasPremiumAccess}
            />
            <StatCard
              title="Unread Messages"
              value={stats.unreadMessages}
              icon="chatbubbles"
              gradient={hasPremiumAccess ? PREMIUM_STAT_GRADIENTS[5] : (['#9B59B6', '#8E44AD'] as const)}
              isPremium={hasPremiumAccess}
            />
          </View>

          <View style={[styles.section, hasPremiumAccess && styles.premiumSection]}>
            <Text style={[styles.sectionTitle, hasPremiumAccess && styles.premiumSectionTitle]}>Quick Actions</Text>
            <View style={styles.quickActionsGrid}>
              {/* Not gated by isRestricted: money already earned must stay
                  visible even when uploads are suspended. */}
              <QuickAction
                title="Earnings"
                icon="wallet"
                color={colors.accent}
                onPress={() => navigation.navigate('AgentEarnings')}
                isPremium={hasPremiumAccess}
              />
              <QuickAction
                title="Reviews"
                icon="star"
                color={colors.warning}
                onPress={() => navigation.navigate('AgentReviews')}
                isPremium={hasPremiumAccess}
              />
              <QuickAction
                title="Add Listing"
                icon="add-circle"
                color={colors.primary}
                gradient={hasPremiumAccess ? PREMIUM_QUICK_ACTION_GRADIENTS[0] : gradients.sunrise}
                onPress={() => navigation.navigate('AgentAddListing')}
                disabled={isRestricted}
                isPremium={hasPremiumAccess}
              />
              <QuickAction
                title="Manage Listings"
                icon="home"
                color={colors.secondary}
                gradient={hasPremiumAccess ? PREMIUM_QUICK_ACTION_GRADIENTS[1] : gradients.primary}
                onPress={() => navigation.navigate('AgentManageListings')}
                disabled={isRestricted}
                isPremium={hasPremiumAccess}
              />
              <QuickAction
                title="Marketplace"
                icon="cart"
                color={colors.accent}
                gradient={hasPremiumAccess ? PREMIUM_QUICK_ACTION_GRADIENTS[2] : gradients.sunset}
                onPress={() => navigation.navigate('AgentMarketplace')}
                disabled={isRestricted}
                isPremium={hasPremiumAccess}
              />
              <QuickAction
                title="Bookings"
                icon="calendar"
                color={colors.emerald}
                gradient={hasPremiumAccess ? PREMIUM_QUICK_ACTION_GRADIENTS[3] : gradients.emerald}
                onPress={() => navigation.navigate('AgentManageBookings')}
                disabled={isRestricted}
                isPremium={hasPremiumAccess}
              />
              <QuickAction
                title="Support Chat"
                icon="chatbubbles"
                color={colors.lavender}
                gradient={hasPremiumAccess ? PREMIUM_QUICK_ACTION_GRADIENTS[4] : gradients.secondary}
                onPress={() => navigation.navigate('AgentSupportChat')}
                isPremium={hasPremiumAccess}
              />
              <QuickAction
                title="Notifications"
                icon="notifications"
                color={colors.warning}
                gradient={hasPremiumAccess ? PREMIUM_QUICK_ACTION_GRADIENTS[5] : gradients.sunrise}
                onPress={() => navigation.navigate('Notifications')}
                isPremium={hasPremiumAccess}
              />
              <QuickAction
                title="Adverts"
                icon="megaphone"
                color={colors.primary}
                gradient={hasPremiumAccess ? PREMIUM_QUICK_ACTION_GRADIENTS[6] : gradients.primary}
                onPress={() => navigation.navigate('AgentAdvertisements')}
                disabled={isRestricted}
                isPremium={hasPremiumAccess}
              />
              <QuickAction
                title="Billing"
                icon="card"
                color={colors.primaryDark}
                gradient={hasPremiumAccess ? PREMIUM_QUICK_ACTION_GRADIENTS[6] : gradients.midnight}
                onPress={() => navigation.navigate('AgentBilling')}
                isPremium={hasPremiumAccess}
              />
            </View>
          </View>

          <View style={[styles.section, hasPremiumAccess && styles.premiumSection]}>
            <Text style={[styles.sectionTitle, hasPremiumAccess && styles.premiumSectionTitle]}>Recent Booking Activity</Text>
            {recentBookings.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="time-outline" size={48} color={colors.lightGray} />
                <Text style={styles.emptyText}>No recent bookings yet</Text>
                <Text style={styles.emptySubtext}>New leads will appear here once students book your listings.</Text>
              </View>
            ) : (
              recentBookings.map((booking) => (
                <View key={booking.id} style={styles.activityCard}>
                  <View style={styles.activityIcon}>
                    <Ionicons name="calendar" size={20} color={colors.primary} />
                  </View>
                  <View style={styles.activityContent}>
                    <Text style={styles.activityTitle}>{booking.student_name}</Text>
                    <Text style={styles.activitySubtitle}>Status: {booking.status}</Text>
                    <Text style={styles.activityTime}>
                      {new Date(booking.created_at).toLocaleDateString()} at{' '}
                      {new Date(booking.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>

          <View style={styles.adBannerContainer}>
            <AdBanner showLabel={false} />
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  // --- White hero card (Minister portal structure, light theme) ---------
  hero: {
    margin: spacing.md,
    borderRadius: 24,
    padding: spacing.lg,
    borderWidth: 1,
    ...shadows.sm,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center' },
  heroTitle: { fontSize: typography['2xl'], fontWeight: typography.bold },
  heroSub: { fontSize: typography.sm, marginTop: 4 },
  heroAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
    marginTop: spacing.md,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  heroPillStandard: { backgroundColor: colors.primaryMuted },
  heroPillPremium: { backgroundColor: '#FEF3C7' },
  heroPillText: { fontSize: typography.xs, fontWeight: typography.semibold },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // --- White quick-action cards -----------------------------------------
  actionCard: {
    width: '48%',
    borderRadius: 18,
    padding: spacing.md,
    borderWidth: 1,
    minHeight: 110,
    justifyContent: 'space-between',
  },
  actionCardDisabled: { opacity: 0.55 },
  actionCardPremium: { borderColor: PREMIUM_ACCENT, borderWidth: 1.5 },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    marginTop: spacing.sm,
  },
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  premiumContainer: {
    // Premium used to flip the whole dashboard to near-black (#020617).
    // The portal is a light theme now, so premium stays light and is
    // signalled by the gold pill and card accents instead.
    backgroundColor: colors.backgroundGray,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  premiumHeader: {
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.15)',
    marginHorizontal: spacing.xs,
    paddingBottom: spacing['2xl'],
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greeting: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.white,
  },
  premiumGreeting: {
    color: PREMIUM_ACCENT,
    letterSpacing: 0.3,
  },
  subGreeting: {
    fontSize: typography.sm,
    color: 'rgba(255, 255, 255, 0.9)',
    marginTop: spacing.xs,
  },
  premiumSubGreeting: {
    color: 'rgba(248, 250, 252, 0.85)',
  },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingContainer: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  skelRow: { flexDirection: 'row', gap: spacing.md },
  content: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: spacing['2xl'],
  },
  premiumScrollContent: {
    paddingBottom: spacing['3xl'],
  },
  adBannerContainer: {
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.md,
    // The old value pulled the grid up under a full-bleed gradient header.
    // The hero is now an inset card, so overlapping it would clip the pill.
    marginTop: 0,
  },
  premiumStatsContainer: {
    paddingHorizontal: spacing.lg,
  },
  statCard: {
    width: '50%',
    padding: spacing.xs,
  },
  premiumStatCard: {
    shadowColor: PREMIUM_ACCENT + '44',
  },
  statGradient: {
    borderRadius: 16,
    padding: spacing.lg,
    // Fixes the grid to a uniform card height so the two columns line up
    // whatever the length of the value or label.
    minHeight: 150,
    justifyContent: 'flex-start',
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  premiumStatGradient: {
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.2)',
    shadowColor: PREMIUM_ACCENT + '55',
  },
  statIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  premiumStatIcon: {
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.3)',
  },
  statValue: {
    fontSize: typography['3xl'],
    fontWeight: typography.bold,
    color: colors.white,
    marginBottom: spacing.xs,
  },
  premiumStatValue: {
    color: '#FEFCE8',
  },
  statTitle: {
    fontSize: typography.sm,
    color: colors.white,
    opacity: 0.9,
  },
  premiumStatTitle: {
    color: 'rgba(226, 232, 240, 0.85)',
  },
  section: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  premiumSection: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.12)',
    marginHorizontal: spacing.md,
    marginBottom: spacing.lg,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  sectionTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.md,
  },
  premiumSectionTitle: {
    color: PREMIUM_ACCENT,
    letterSpacing: 0.5,
  },
  quickActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  quickActionWrapper: {
    width: '48%',
  },
  premiumQuickActionWrapper: {
    shadowColor: PREMIUM_ACCENT + '33',
  },
  quickActionWrapperDisabled: {
    opacity: 0.75,
  },
  quickAction: {
    borderRadius: 16,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 3,
  },
  premiumQuickAction: {
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.18)',
  },
  quickActionDisabled: {
    shadowOpacity: 0,
  },
  quickActionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  quickActionIconDisabled: {
    backgroundColor: colors.primaryMuted,
  },
  premiumQuickActionIcon: {
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.25)',
  },
  quickActionText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.white,
    textAlign: 'center',
  },
  quickActionTextDisabled: {
    color: colors.secondaryText,
  },
  premiumQuickActionText: {
    color: '#FEFCE8',
  },
  statusBanner: {
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  statusBannerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  statusBannerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBannerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  statusBannerLinkText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  statusBannerText: {
    fontSize: typography.base,
    lineHeight: 20,
  },
  premiumRenewalCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(250, 204, 21, 0.2)',
    padding: spacing.lg,
    marginHorizontal: spacing.md,
    marginBottom: spacing.lg,
    shadowColor: PREMIUM_ACCENT + '33',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  premiumRenewalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  premiumRenewalTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: PREMIUM_ACCENT,
  },
  premiumRenewalText: {
    fontSize: typography.sm,
    color: 'rgba(226, 232, 240, 0.85)',
    marginBottom: spacing.xs,
  },
  premiumRenewalDate: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: '#FEFCE8',
    marginBottom: spacing.md,
  },
  premiumRenewalAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
  },
  premiumRenewalActionText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: PREMIUM_ACCENT,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
    backgroundColor: colors.white,
    borderRadius: 16,
    elevation: 2,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  emptyText: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.gray,
    marginTop: spacing.md,
  },
  emptySubtext: {
    fontSize: typography.sm,
    color: colors.lightGray,
    marginTop: spacing.xs,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },
  activityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.md,
    elevation: 1,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  activityIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary + '22',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  activityContent: {
    flex: 1,
  },
  activityTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
  },
  activitySubtitle: {
    fontSize: typography.sm,
    color: colors.gray,
    marginTop: spacing.xs,
  },
  activityTime: {
    fontSize: typography.xs,
    color: colors.lightGray,
    marginTop: spacing.xs,
  },
});
