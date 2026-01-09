import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { Analytics } from '../../types';
import { colors, typography, spacing, gradients } from '../../theme';

const { width } = Dimensions.get('window');

interface Activity {
  id: string;
  action: string;
  user_name: string;
  created_at: string;
}

export const DashboardScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [recentActivity, setRecentActivity] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchAnalytics();
    fetchRecentActivity();
  }, []);

  const fetchAnalytics = async () => {
    try {
      // Fetch total listings
      const { count: listingsCount } = await supabase
        .from('listings')
        .select('*', { count: 'exact', head: true });

      // Fetch total bookings
      const { count: bookingsCount } = await supabase
        .from('bookings')
        .select('*', { count: 'exact', head: true });

      // Fetch total revenue from paid reservation fees
      const { data: bookingsData } = await supabase
        .from('bookings')
        .select('reservation_fee, payment_status')
        .eq('payment_status', 'paid');

      const totalRevenue = bookingsData?.reduce((sum, b) => sum + (b.reservation_fee || 0), 0) || 0;

      // Fetch active students
      const { count: studentsCount } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'student');

      // Fetch marketplace items
      const { count: marketplaceCount } = await supabase
        .from('marketplace_items')
        .select('*', { count: 'exact', head: true });

      // Fetch pending marketplace requests
      const { count: pendingRequestsCount } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'student')
        .eq('marketplace_permission_requested', true)
        .eq('can_upload_marketplace', false);

      // Fetch unread support messages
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
      // Fetch recent bookings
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
    fetchAnalytics();
    fetchRecentActivity();
  };

  const StatCard = ({ title, value, icon, gradient, onPress }: any) => (
    <TouchableOpacity style={styles.statCard} onPress={onPress} activeOpacity={0.8}>
      <LinearGradient colors={gradient} style={styles.statGradient}>
        <View style={styles.statIcon}>
          <Ionicons name={icon} size={24} color="#FFFFFF" />
        </View>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statTitle}>{title}</Text>
      </LinearGradient>
    </TouchableOpacity>
  );

  const QuickAction = ({ title, icon, onPress, color }: any) => (
    <TouchableOpacity style={[styles.quickAction, { backgroundColor: theme.card }]} onPress={onPress}>
      <View style={[styles.quickActionIcon, { backgroundColor: color }]}>
        <Ionicons name={icon} size={24} color="#FFFFFF" />
      </View>
      <Text style={[styles.quickActionText, { color: theme.text }]}>{title}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? "light" : "dark"} />
      <LinearGradient colors={isDarkMode ? ['#1A3C34', '#0F2A24'] : gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <View>
            <Text style={styles.greeting}>Admin Dashboard</Text>
            <Text style={styles.subGreeting}>Welcome back, {user?.full_name}</Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('Profile')}>
            <View style={styles.avatarPlaceholder}>
              <Ionicons name="person" size={24} color={colors.white} />
            </View>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.statsContainer}>
          <StatCard
            title="Total Listings"
            value={analytics?.total_listings || 0}
            icon="home"
            gradient={gradients.primary}
            onPress={() => navigation.navigate('ManageListings')}
          />
          <StatCard
            title="Total Bookings"
            value={analytics?.total_bookings || 0}
            icon="calendar"
            gradient={gradients.secondary}
            onPress={() => navigation.navigate('ManageBookings')}
          />
          <StatCard
            title="Total Revenue"
            value={`K${analytics?.total_revenue || 0}`}
            icon="cash"
            gradient={gradients.dark}
            onPress={() => {}}
          />
          <StatCard
            title="Active Students"
            value={analytics?.active_students || 0}
            icon="people"
            gradient={['#FF6B6B', '#FF8E53']}
            onPress={() => {}}
          />
          <StatCard
            title="Marketplace Items"
            value={analytics?.marketplace_items || 0}
            icon="cart"
            gradient={['#4ECDC4', '#44A08D']}
            onPress={() => navigation.navigate('ManageMarketplace')}
          />
          <StatCard
            title="Unread Messages"
            value={analytics?.unread_messages || 0}
            icon="chatbubbles"
            gradient={['#9B59B6', '#8E44AD']}
            onPress={() => navigation.navigate('AdminSupportDashboard')}
          />
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Quick Actions</Text>
          <View style={styles.quickActionsGrid}>
            <QuickAction
              title="Add Listing"
              icon="add-circle"
              color={colors.primary}
              onPress={() => navigation.navigate('AddListing')}
            />
            <QuickAction
              title="Add Marketplace Item"
              icon="cart"
              color={colors.secondary}
              onPress={() => navigation.navigate('AddMarketplaceItem')}
            />
            <QuickAction
              title="View Bookings"
              icon="calendar"
              color="#FF6B6B"
              onPress={() => navigation.navigate('ManageBookings')}
            />
            <QuickAction
              title="View Students"
              icon="people"
              color="#4ECDC4"
              onPress={() => navigation.navigate('ManageStudents')}
            />
            <QuickAction
              title="Support Chat"
              icon="chatbubbles"
              color="#9B59B6"
              onPress={() => navigation.navigate('AdminSupportDashboard')}
            />
            <QuickAction
              title="Manage Payments"
              icon="card"
              color="#E67E22"
              onPress={() => navigation.navigate('ManagePayments')}
            />
            <QuickAction
              title="Agent Verifications"
              icon="shield-checkmark"
              color="#10B981"
              onPress={() => navigation.navigate('ManageAgentVerifications')}
            />
            <QuickAction
              title="Upload Home Ad"
              icon="megaphone"
              color="#3F51B5"
              onPress={() => navigation.navigate('UploadAd')}
            />
            <QuickAction
              title="Manage Home Ads"
              icon="options"
              color="#2563EB"
              onPress={() => navigation.navigate('ManageHomeAds')}
            />
            <QuickAction
              title="Phone Book"
              icon="call"
              color="#FF9800"
              onPress={() => navigation.navigate('AdminPhoneBook')}
            />
            <QuickAction
              title="Test Notifications"
              icon="notifications"
              color="#607D8B"
              onPress={() => navigation.navigate('TestNotifications')}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Recent Activity</Text>
          {recentActivity.length > 0 ? (
            <View>
              {recentActivity.map((activity) => (
                <View key={activity.id} style={[styles.activityItem, { backgroundColor: theme.card }]}>
                  <View style={[styles.activityIcon, { backgroundColor: isDarkMode ? theme.highlightColor : colors.backgroundGray }]}>
                    <Ionicons name="calendar" size={20} color={colors.primary} />
                  </View>
                  <View style={styles.activityContent}>
                    <Text style={[styles.activityAction, { color: theme.text }]}>{activity.action}</Text>
                    <Text style={[styles.activityUser, { color: theme.textSecondary }]}>by {activity.user_name}</Text>
                    <Text style={[styles.activityTime, { color: theme.textTertiary }]}>
                      {new Date(activity.created_at).toLocaleDateString()} at {new Date(activity.created_at).toLocaleTimeString()}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <View style={[styles.activityCard, { backgroundColor: theme.card }]}>
              <Ionicons name="time-outline" size={48} color={theme.textTertiary} />
              <Text style={[styles.activityText, { color: theme.textSecondary }]}>No recent activity</Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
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
  subGreeting: {
    fontSize: typography.sm,
    color: colors.white,
    opacity: 0.9,
    marginTop: spacing.xs,
  },
  avatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
  statsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: spacing.md,
    marginTop: -spacing.xl,
  },
  statCard: {
    width: (width - spacing.xl) / 2,
    padding: spacing.xs,
  },
  statGradient: {
    borderRadius: 16,
    padding: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  statIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  statValue: {
    fontSize: typography['3xl'],
    fontWeight: typography.bold,
    color: colors.white,
    marginBottom: spacing.xs,
  },
  statTitle: {
    fontSize: typography.sm,
    color: colors.white,
    opacity: 0.9,
  },
  section: {
    padding: spacing.lg,
  },
  sectionTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.md,
  },
  quickActionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -spacing.xs,
  },
  quickAction: {
    width: (width - spacing.xl * 2) / 2,
    padding: spacing.xs,
  },
  quickActionIcon: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  quickActionText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.darkGray,
    textAlign: 'center',
  },
  activityCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityText: {
    fontSize: typography.base,
    color: colors.gray,
    marginTop: spacing.md,
  },
  activityItem: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  activityIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.backgroundGray,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  activityContent: {
    flex: 1,
  },
  activityAction: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  activityUser: {
    fontSize: typography.sm,
    color: colors.gray,
    marginBottom: spacing.xs,
  },
  activityTime: {
    fontSize: typography.xs,
    color: colors.lightGray,
  },
});
