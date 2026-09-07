import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { AdBanner } from '../../components/AdBanner';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { colors, typography, spacing } from '../../theme';
import { getOpenComplaintCount } from '../../services/complaintService';

interface MinisterStats {
  listings: number;
  agents: number;
  openComplaints: number;
  pendingVerifications: number;
}

export const MinisterDashboardScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [stats, setStats] = useState<MinisterStats>({
    listings: 0,
    agents: 0,
    openComplaints: 0,
    pendingVerifications: 0,
  });
  const [refreshing, setRefreshing] = useState(false);

  const fetchStats = useCallback(async () => {
    try {
      const [{ count: listings }, { count: agents }, openComplaints, { count: pending }] =
        await Promise.all([
          supabase.from('listings').select('*', { count: 'exact', head: true }),
          supabase.from('users').select('*', { count: 'exact', head: true }).eq('role', 'agent'),
          getOpenComplaintCount(),
          supabase
            .from('agent_verification_requests')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'pending'),
        ]);

      setStats({
        listings: listings ?? 0,
        agents: agents ?? 0,
        openComplaints,
        pendingVerifications: pending ?? 0,
      });
    } catch (error) {
      console.error('Error fetching minister stats:', error);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchStats();
    }, [fetchStats])
  );

  // Recommend the minister set a profile photo (students see it in their
  // welcome). Prompt once per login while no avatar is set.
  const promptedRef = useRef(false);
  useEffect(() => {
    if (promptedRef.current) return;
    if (user && user.role === 'minister' && !user.avatar_url) {
      promptedRef.current = true;
      Alert.alert(
        'Add your profile photo',
        'Students you assist will see your photo when they are welcomed. Add a clear profile picture so they recognise you.',
        [
          { text: 'Later', style: 'cancel' },
          { text: 'Add photo', onPress: () => navigation.navigate('EditProfile') },
        ]
      );
    }
  }, [user?.id, user?.avatar_url]);

  const statCards = [
    { label: 'Listings', value: stats.listings, icon: 'home' as const, colors: ['#0F766E', '#0EA5E9'] },
    { label: 'BH Assistance', value: stats.agents, icon: 'people' as const, colors: ['#6366F1', '#8B5CF6'] },
    { label: 'Open Complaints', value: stats.openComplaints, icon: 'alert-circle' as const, colors: ['#EA580C', '#F97316'] },
    { label: 'To Verify', value: stats.pendingVerifications, icon: 'shield-checkmark' as const, colors: ['#059669', '#22C55E'] },
  ];

  const actions = [
    { title: 'Add BH Assistance', subtitle: 'Register a verified BH Assistance', icon: 'person-add' as const, route: 'AddAgent', color: '#0EA5E9' },
    { title: 'Manage BH Assistance', subtitle: 'BH Assistance, details & uploads', icon: 'people' as const, route: 'ManageAgents', color: '#8B5CF6' },
    { title: 'Verify BH Assistance', subtitle: 'Review sign-up requests', icon: 'shield-checkmark' as const, route: 'ManageAgentVerifications', color: '#22C55E' },
    { title: 'Manage Listings', subtitle: 'All property listings', icon: 'home' as const, route: 'ManageListings', color: '#0F766E' },
    { title: 'Complaints', subtitle: 'Respond to students', icon: 'chatbox-ellipses' as const, route: 'ManageComplaints', color: '#F97316' },
    { title: 'Transport Providers', subtitle: 'Review drivers and vehicles', icon: 'bus' as const, route: 'ManageTransportProviders', color: '#0F766E' },
    { title: 'Payment Receipts', subtitle: 'View, save or print PDFs', icon: 'receipt' as const, route: 'StaffReceipts', color: '#059669' },
    { title: 'Post a Notice', subtitle: 'Announce to your campus', icon: 'megaphone' as const, route: 'MinisterNotice', color: '#DB2777' },
    { title: 'Submit Home Ad', subtitle: 'Send media for admin review', icon: 'megaphone' as const, route: 'UploadAd', color: '#3B82F6' },
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchStats();
            }}
          />
        }
      >
        <LinearGradient
          colors={isDarkMode ? ['#030712', '#111827', '#1f2937'] : ['#0B3B35', '#1A3C34', '#2D5A4E']}
          style={styles.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <View style={styles.heroRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>Minister Portal</Text>
              <Text style={styles.heroSub}>Welcome, {user?.full_name}</Text>
            </View>
            <TouchableOpacity onPress={() => navigation.navigate('Profile')}>
              <View style={styles.heroAvatar}>
                <Ionicons name="person" size={22} color={colors.white} />
              </View>
            </TouchableOpacity>
          </View>
          <View style={styles.heroPill}>
            <Ionicons name="ribbon" size={14} color={colors.white} />
            <Text style={styles.heroPillText}>Off-campus / Union Leadership</Text>
          </View>
        </LinearGradient>

        <View style={styles.statsGrid}>
          {statCards.map((s) => (
            <LinearGradient key={s.label} colors={s.colors as [string, string]} style={styles.statCard}>
              <View style={styles.statIcon}>
                <Ionicons name={s.icon} size={18} color={colors.white} />
              </View>
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </LinearGradient>
          ))}
        </View>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>Quick Actions</Text>
        <View style={styles.actionsGrid}>
          {actions.map((a) => (
            <TouchableOpacity
              key={a.title}
              style={[styles.actionCard, { backgroundColor: theme.card }]}
              onPress={() => navigation.navigate(a.route)}
              activeOpacity={0.85}
            >
              <View style={[styles.actionIcon, { backgroundColor: a.color }]}>
                <Ionicons name={a.icon} size={20} color={colors.white} />
              </View>
              <Text style={[styles.actionTitle, { color: theme.text }]}>{a.title}</Text>
              <Text style={[styles.actionSub, { color: theme.textSecondary }]}>{a.subtitle}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.adSection}>
          <AdBanner showLabel={false} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: spacing['3xl'] },
  hero: {
    margin: spacing.md,
    borderRadius: 24,
    padding: spacing.lg,
    overflow: 'hidden',
  },
  heroRow: { flexDirection: 'row', alignItems: 'center' },
  heroTitle: { fontSize: typography['2xl'], fontWeight: typography.bold, color: colors.white },
  heroSub: { fontSize: typography.sm, color: 'rgba(255,255,255,0.86)', marginTop: 4 },
  heroAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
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
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  heroPillText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  statCard: {
    width: '48%',
    borderRadius: 18,
    padding: spacing.md,
    minHeight: 104,
    justifyContent: 'space-between',
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: { fontSize: typography.xl, fontWeight: typography.bold, color: colors.white, marginTop: spacing.sm },
  statLabel: { fontSize: typography.xs, color: 'rgba(255,255,255,0.9)', marginTop: 2 },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  adSection: {
    marginTop: spacing.xl,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.xl,
  },
  actionCard: {
    width: '48%',
    borderRadius: 18,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.14)',
    minHeight: 118,
  },
  actionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: { fontSize: typography.base, fontWeight: typography.bold, marginTop: spacing.sm },
  actionSub: { fontSize: typography.xs, marginTop: 2 },
});
