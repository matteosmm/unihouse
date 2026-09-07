import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Animated,
  Easing,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { AdBanner } from '../../components/AdBanner';
import { AssistantFloatingButton } from '../../components/AssistantFloatingButton';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { Analytics } from '../../types';
import { colors, typography, spacing, gradients } from '../../theme';
import { useFabOffset, useTabBarClearance } from '../../hooks/useTabBarClearance';

interface Activity {
  id: string;
  action: string;
  user_name: string;
  created_at: string;
}

export const DashboardScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const { width } = useWindowDimensions();
  const assistantBottom = useFabOffset(0);
  const tabBarClearance = useTabBarClearance();

  const isCompact = width < 380;
  const horizontalSectionPadding = isCompact ? spacing.md : spacing.lg;
  const gridHorizontalPadding = isCompact ? spacing.sm : spacing.md;
  const gridGap = isCompact ? spacing.xs : spacing.sm;
  const cardWidth = (width - gridHorizontalPadding * 2 - gridGap) / 2;
  const primaryCardWidth = isCompact ? 208 : 236;

  const heroOpacity = useState(new Animated.Value(0))[0];
  const heroTranslateY = useState(new Animated.Value(18))[0];
  const metricsOpacity = useState(new Animated.Value(0))[0];
  const metricsTranslateY = useState(new Animated.Value(18))[0];
  const actionsOpacity = useState(new Animated.Value(0))[0];
  const actionsTranslateY = useState(new Animated.Value(18))[0];
  const activityOpacity = useState(new Animated.Value(0))[0];
  const activityTranslateY = useState(new Animated.Value(18))[0];

  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [recentActivity, setRecentActivity] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void fetchAnalytics();
    void fetchRecentActivity();

    Animated.stagger(90, [
      Animated.parallel([
        Animated.timing(heroOpacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(heroTranslateY, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(metricsOpacity, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(metricsTranslateY, {
          toValue: 0,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(actionsOpacity, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(actionsTranslateY, {
          toValue: 0,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(activityOpacity, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(activityTranslateY, {
          toValue: 0,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, []);

  const fetchAnalytics = async () => {
    try {
      const { count: listingsCount } = await supabase
        .from('listings')
        .select('*', { count: 'exact', head: true });

      const { count: bookingsCount } = await supabase
        .from('bookings')
        .select('*', { count: 'exact', head: true });

      const { data: bookingsData } = await supabase
        .from('bookings')
        .select('reservation_fee, payment_status')
        .eq('payment_status', 'paid');

      const totalRevenue = bookingsData?.reduce((sum, booking) => sum + (booking.reservation_fee || 0), 0) || 0;

      const { count: studentsCount } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'student');

      const { count: marketplaceCount } = await supabase
        .from('marketplace_items')
        .select('*', { count: 'exact', head: true });

      const { count: pendingRequestsCount } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'student')
        .eq('marketplace_permission_requested', true)
        .eq('can_upload_marketplace', false);

      const { count: unreadMessagesCount } = await supabase
        .from('admin_messages')
        .select('*', { count: 'exact', head: true })
        .eq('receiver_id', user?.id)
        .eq('read', false);

      setAnalytics({
        total_listings: listingsCount || 0,
        total_bookings: bookingsCount || 0,
        total_revenue: totalRevenue,
        active_students: studentsCount || 0,
        marketplace_items: marketplaceCount || 0,
        pending_requests: pendingRequestsCount || 0,
        unread_messages: unreadMessagesCount || 0,
        monthly_bookings: [],
        university_distribution: [],
      });
    } catch (error) {
      console.error('Error fetching analytics:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchRecentActivity = async () => {
    try {
      const { data: bookings } = await supabase
        .from('bookings')
        .select(`
          id,
          created_at,
          student:users!student_id(full_name)
        `)
        .order('created_at', { ascending: false })
        .limit(5);

      const activities: Activity[] = [];

      if (bookings) {
        bookings.forEach((booking: any) => {
          activities.push({
            id: booking.id,
            action: 'New booking request',
            user_name: booking.student?.full_name || 'Unknown',
            created_at: booking.created_at,
          });
        });
      }

      setRecentActivity(activities);
    } catch (error) {
      console.error('Error fetching recent activity:', error);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    void fetchAnalytics();
    void fetchRecentActivity();
  };

  const stats = useMemo(
    () => [
      {
        key: 'listings',
        title: 'Total Listings',
        value: analytics?.total_listings || 0,
        icon: 'home' as const,
        gradient: gradients.primary as [string, string],
        onPress: () => navigation.navigate('ManageListings'),
      },
      {
        key: 'bookings',
        title: 'Total Bookings',
        value: analytics?.total_bookings || 0,
        icon: 'calendar' as const,
        gradient: gradients.secondary as [string, string],
        onPress: () => navigation.navigate('ManageBookings'),
      },
      {
        key: 'revenue',
        title: 'Revenue',
        value: `K${analytics?.total_revenue || 0}`,
        icon: 'cash' as const,
        gradient: gradients.dark as [string, string],
        onPress: () => {},
      },
      {
        key: 'students',
        title: 'Students',
        value: analytics?.active_students || 0,
        icon: 'people' as const,
        gradient: ['#0EA5E9', '#22D3EE'] as [string, string],
        onPress: () => {},
      },
      {
        key: 'marketplace',
        title: 'Marketplace',
        value: analytics?.marketplace_items || 0,
        icon: 'cart' as const,
        gradient: ['#14B8A6', '#2DD4BF'] as [string, string],
        onPress: () => navigation.navigate('ManageMarketplace'),
      },
      {
        key: 'messages',
        title: 'Unread Messages',
        value: analytics?.unread_messages || 0,
        icon: 'chatbubbles' as const,
        gradient: ['#6366F1', '#8B5CF6'] as [string, string],
        onPress: () => navigation.navigate('AdminSupportDashboard'),
      },
    ],
    [analytics, navigation]
  );

  const primaryActions = useMemo(
    () => [
      {
        key: 'add-listing',
        title: 'Add Listing',
        subtitle: 'Create a new property post',
        icon: 'add-circle' as const,
        gradient: ['#0F766E', '#0EA5E9'] as [string, string],
        onPress: () => navigation.navigate('AddListing'),
      },
      {
        key: 'bookings',
        title: 'View Bookings',
        subtitle: 'Approve or decline requests',
        icon: 'calendar' as const,
        gradient: ['#EA580C', '#F97316'] as [string, string],
        onPress: () => navigation.navigate('ManageBookings'),
      },
      {
        key: 'support',
        title: 'Support Inbox',
        subtitle: 'Reply to incoming tickets',
        icon: 'chatbubbles' as const,
        gradient: ['#4F46E5', '#7C3AED'] as [string, string],
        onPress: () => navigation.navigate('AdminSupportDashboard'),
      },
      {
        key: 'verifications',
        title: 'BH Verifications',
        subtitle: 'Review onboarding requests',
        icon: 'shield-checkmark' as const,
        gradient: ['#059669', '#22C55E'] as [string, string],
        onPress: () => navigation.navigate('ManageAgentVerifications'),
      },
    ],
    [navigation]
  );

  const toolsActions = useMemo(
    () => [
      {
        key: 'analytics',
        title: 'Analytics',
        icon: 'analytics' as const,
        color: '#0EA5E9',
        onPress: () => navigation.navigate('AdminAnalytics'),
      },
      {
        key: 'marketplace-add',
        title: 'Add Marketplace Item',
        icon: 'cart' as const,
        color: '#0EA5E9',
        onPress: () => navigation.navigate('AddMarketplaceItem'),
      },
      {
        key: 'students',
        title: 'View Students',
        icon: 'people' as const,
        color: '#22C55E',
        onPress: () => navigation.navigate('ManageStudents'),
      },
      {
        key: 'add-agent',
        title: 'Add BH Assistance',
        icon: 'person-add' as const,
        color: '#0EA5E9',
        onPress: () => navigation.navigate('AddAgent'),
      },
      {
        key: 'add-minister',
        title: 'Add Union Leader',
        icon: 'ribbon' as const,
        color: '#D97706',
        onPress: () => navigation.navigate('AddMinister'),
      },
      {
        key: 'manage-ministers',
        title: 'Manage Union Leaders',
        icon: 'ribbon-outline' as const,
        color: '#B45309',
        onPress: () => navigation.navigate('ManageUnionLeaders'),
      },
      {
        key: 'manage-agents',
        title: 'Manage BH Assistance',
        icon: 'people-circle' as const,
        color: '#8B5CF6',
        onPress: () => navigation.navigate('ManageAgents'),
      },
      {
        key: 'listings-map',
        title: 'Boarding House Map',
        icon: 'map' as const,
        color: '#3D6B5F',
        onPress: () => navigation.navigate('AdminListingsMap'),
      },
      {
        key: 'unanswered',
        title: 'Awaiting a Reply',
        icon: 'alarm' as const,
        color: '#DC2626',
        onPress: () => navigation.navigate('AdminUnanswered'),
      },
      {
        key: 'complaints',
        title: 'Complaints',
        icon: 'chatbox-ellipses' as const,
        color: '#F97316',
        onPress: () => navigation.navigate('ManageComplaints'),
      },
      {
        key: 'transport-providers',
        title: 'Transport Providers',
        icon: 'bus' as const,
        color: '#0F766E',
        onPress: () => navigation.navigate('ManageTransportProviders'),
      },
      {
        key: 'payments',
        title: 'Manage Payments',
        icon: 'card' as const,
        color: '#F97316',
        onPress: () => navigation.navigate('ManagePayments'),
      },
      {
        key: 'receipts',
        title: 'Payment Receipts',
        icon: 'receipt' as const,
        color: '#059669',
        onPress: () => navigation.navigate('StaffReceipts'),
      },
      {
        key: 'upload-ad',
        title: 'Upload Home Ad',
        icon: 'megaphone' as const,
        color: '#3B82F6',
        onPress: () => navigation.navigate('UploadAd'),
      },
      {
        key: 'manage-ads',
        title: 'Manage Home Ads',
        icon: 'options' as const,
        color: '#2563EB',
        onPress: () => navigation.navigate('ManageHomeAds'),
      },
      {
        key: 'phone-book',
        title: 'Phone Book',
        icon: 'call' as const,
        color: '#F59E0B',
        onPress: () => navigation.navigate('AdminPhoneBook'),
      },
      {
        key: 'notifications',
        title: 'Test Notifications',
        icon: 'notifications' as const,
        color: '#64748B',
        onPress: () => navigation.navigate('TestNotifications'),
      },
    ],
    [navigation]
  );

  const pendingRequests = analytics?.pending_requests || 0;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        contentContainerStyle={[styles.contentContainer, { paddingBottom: tabBarClearance + 72 }]}
      >
        <Animated.View
          style={{
            opacity: heroOpacity,
            transform: [{ translateY: heroTranslateY }],
          }}
        >
          <LinearGradient
            colors={isDarkMode ? ['#030712', '#111827', '#1f2937'] : ['#0B3B35', '#1A3C34', '#2D5A4E']}
            style={[
              styles.hero,
              {
                marginHorizontal: isCompact ? spacing.sm : spacing.md,
                borderRadius: isCompact ? 22 : 28,
                paddingHorizontal: horizontalSectionPadding,
              },
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <View style={styles.heroGlowOne} />
            <View style={styles.heroGlowTwo} />

            <View style={styles.heroHeaderRow}>
              <View>
                <Text style={[styles.greeting, isCompact && styles.greetingCompact]}>Control Center</Text>
                <Text style={[styles.subGreeting, isCompact && styles.subGreetingCompact]}>
                  Welcome back, {user?.full_name}
                </Text>
              </View>
              <TouchableOpacity onPress={() => navigation.navigate('Profile')}>
                <View style={[styles.avatarPlaceholder, isCompact && styles.avatarCompact]}>
                  <Ionicons name="person" size={isCompact ? 20 : 22} color={colors.white} />
                </View>
              </TouchableOpacity>
            </View>

            <View style={styles.heroMetaRow}>
              <View style={styles.metaPill}>
                <Ionicons name="mail-unread" size={14} color={colors.white} />
                <Text style={styles.metaPillText}>{analytics?.unread_messages || 0} unread</Text>
              </View>
              <View style={styles.metaPill}>
                <Ionicons name="shield-checkmark" size={14} color={colors.white} />
                <Text style={styles.metaPillText}>{pendingRequests} pending approvals</Text>
              </View>
            </View>
          </LinearGradient>
        </Animated.View>

        <Animated.View
          style={{
            opacity: metricsOpacity,
            transform: [{ translateY: metricsTranslateY }],
          }}
        >
          <View style={[styles.sectionHeaderRow, { paddingHorizontal: horizontalSectionPadding }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Performance Snapshot</Text>
          <Text style={[styles.sectionCaption, { color: theme.textSecondary }]}>Live totals</Text>
          </View>

          <View style={[styles.statsGrid, { paddingHorizontal: gridHorizontalPadding, gap: gridGap }]}>
            {stats.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={[styles.statCard, { width: cardWidth }]}
                onPress={item.onPress}
                activeOpacity={0.9}
              >
                <LinearGradient colors={item.gradient} style={styles.statGradient}>
                  <View style={styles.statIcon}>
                    <Ionicons name={item.icon} size={18} color={colors.white} />
                  </View>
                  <Text style={styles.statValue}>{item.value}</Text>
                  <Text style={styles.statTitle}>{item.title}</Text>
                </LinearGradient>
              </TouchableOpacity>
            ))}
          </View>
        </Animated.View>

        <Animated.View
          style={{
            opacity: actionsOpacity,
            transform: [{ translateY: actionsTranslateY }],
          }}
        >
          <View style={[styles.sectionHeaderRow, { paddingHorizontal: horizontalSectionPadding }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Primary Actions</Text>
            <Text style={[styles.sectionCaption, { color: theme.textSecondary }]}>Most used tools</Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.primaryActionRail, { paddingHorizontal: horizontalSectionPadding }]}
          >
            {primaryActions.map((action) => (
              <TouchableOpacity
                key={action.key}
                style={[styles.primaryActionCard, { width: primaryCardWidth }]}
                onPress={action.onPress}
                activeOpacity={0.9}
              >
                <LinearGradient
                  colors={action.gradient}
                  style={styles.primaryActionGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <View style={styles.primaryActionIconWrap}>
                    <Ionicons name={action.icon} size={22} color={colors.white} />
                  </View>
                  <Text style={styles.primaryActionTitle}>{action.title}</Text>
                  <Text style={styles.primaryActionSubtitle}>{action.subtitle}</Text>
                </LinearGradient>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={[styles.sectionHeaderRow, { paddingHorizontal: horizontalSectionPadding }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Operations Tools</Text>
            <Text style={[styles.sectionCaption, { color: theme.textSecondary }]}>Everything else</Text>
          </View>

          <View style={[styles.toolsGrid, { paddingHorizontal: gridHorizontalPadding, gap: gridGap }]}>
            {toolsActions.map((action) => (
              <TouchableOpacity
                key={action.key}
                style={[styles.toolCard, { backgroundColor: theme.card, width: cardWidth }]}
                onPress={action.onPress}
                activeOpacity={0.85}
              >
                <View style={[styles.toolIconWrap, { backgroundColor: action.color }]}>
                  <Ionicons name={action.icon} size={18} color={colors.white} />
                </View>
                <Text style={[styles.toolText, { color: theme.text }]}>{action.title}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Animated.View>

        <Animated.View
          style={{
            opacity: activityOpacity,
            transform: [{ translateY: activityTranslateY }],
          }}
        >
          <View style={[styles.sectionHeaderRow, { paddingHorizontal: horizontalSectionPadding }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Recent Activity</Text>
            <Text style={[styles.sectionCaption, { color: theme.textSecondary }]}>Latest booking events</Text>
          </View>

          <View style={[styles.activitySection, { paddingHorizontal: horizontalSectionPadding }]}>
          {loading ? (
            <View style={[styles.loadingCard, { backgroundColor: theme.card }]}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Refreshing dashboard data...</Text>
            </View>
          ) : recentActivity.length > 0 ? (
            recentActivity.map((activity, index) => (
              <View key={activity.id} style={[styles.activityItem, { backgroundColor: theme.card }]}>
                <View style={styles.activityTimeline}>
                  <View style={[styles.activityDot, { backgroundColor: colors.primary }]} />
                  {index < recentActivity.length - 1 ? (
                    <View
                      style={[
                        styles.activityLine,
                        { backgroundColor: isDarkMode ? 'rgba(148, 163, 184, 0.4)' : '#CBD5E1' },
                      ]}
                    />
                  ) : null}
                </View>
                <View style={styles.activityContent}>
                  <Text style={[styles.activityAction, { color: theme.text }]}>{activity.action}</Text>
                  <Text style={[styles.activityUser, { color: theme.textSecondary }]}>by {activity.user_name}</Text>
                  <Text style={[styles.activityTime, { color: theme.textTertiary }]}> 
                    {new Date(activity.created_at).toLocaleDateString()} at{' '}
                    {new Date(activity.created_at).toLocaleTimeString()}
                  </Text>
                </View>
              </View>
            ))
          ) : (
            <View style={[styles.emptyCard, { backgroundColor: theme.card }]}>
              <Ionicons name="time-outline" size={46} color={theme.textTertiary} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>No recent activity</Text>
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>New booking events will appear here automatically.</Text>
            </View>
          )}
          </View>
        </Animated.View>

        <View style={styles.adSection}>
          <AdBanner showLabel={false} />
        </View>
      </ScrollView>
      <AssistantFloatingButton
        bottom={assistantBottom}
        onPress={() => navigation.navigate('UniHouseAssistant')}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    paddingBottom: spacing['2xl'],
  },
  adSection: {
    marginTop: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  hero: {
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    borderRadius: 28,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xl,
    overflow: 'hidden',
  },
  heroGlowOne: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    top: -70,
    right: -45,
  },
  heroGlowTwo: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    bottom: -48,
    left: -25,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  greeting: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.white,
  },
  greetingCompact: {
    fontSize: typography.xl,
  },
  subGreeting: {
    fontSize: typography.sm,
    color: 'rgba(255,255,255,0.86)',
    marginTop: spacing.xs,
  },
  subGreetingCompact: {
    fontSize: typography.xs,
  },
  avatarPlaceholder: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  avatarCompact: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  heroMetaRow: {
    marginTop: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
  },
  metaPillText: {
    color: colors.white,
    fontSize: typography.xs,
    fontWeight: typography.semibold,
  },
  sectionHeaderRow: {
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
  },
  sectionCaption: {
    fontSize: typography.xs,
    fontWeight: typography.medium,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  statsGrid: {
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statCard: {
    minHeight: 110,
  },
  statGradient: {
    borderRadius: 20,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 110,
    justifyContent: 'space-between',
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
    marginTop: spacing.md,
  },
  statTitle: {
    fontSize: typography.xs,
    color: 'rgba(255,255,255,0.9)',
    fontWeight: typography.medium,
    marginTop: spacing.xs,
  },
  primaryActionRail: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  primaryActionCard: {
    width: 236,
  },
  primaryActionGradient: {
    borderRadius: 22,
    padding: spacing.lg,
    minHeight: 150,
    justifyContent: 'space-between',
  },
  primaryActionIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionTitle: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.bold,
    marginTop: spacing.lg,
  },
  primaryActionSubtitle: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: typography.sm,
    marginTop: spacing.xs,
  },
  toolsGrid: {
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  toolCard: {
    borderRadius: 18,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.14)',
  },
  toolIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolText: {
    flex: 1,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  activitySection: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  loadingCard: {
    borderRadius: 18,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.12)',
  },
  loadingText: {
    fontSize: typography.sm,
  },
  activityItem: {
    flexDirection: 'row',
    borderRadius: 18,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.12)',
  },
  activityTimeline: {
    width: 18,
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  activityDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 4,
  },
  activityLine: {
    width: 2,
    flex: 1,
    marginTop: spacing.xs,
    borderRadius: 2,
  },
  activityContent: {
    flex: 1,
  },
  activityAction: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  activityUser: {
    marginTop: spacing.xs,
    fontSize: typography.sm,
  },
  activityTime: {
    marginTop: spacing.xs,
    fontSize: typography.xs,
  },
  emptyCard: {
    borderRadius: 18,
    padding: spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.12)',
  },
  emptyTitle: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    marginTop: spacing.md,
  },
  emptyText: {
    fontSize: typography.sm,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
});
