import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { HomeAd } from '../../types';
import { colors, spacing, typography, gradients } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { approveHomeAd, rejectHomeAd } from '../../services/homeAdService';

interface HomeAdWithUser extends Omit<HomeAd, 'user'> {
  user?: {
    full_name?: string | null;
    email?: string | null;
    phone?: string | null;
    university?: string | null;
  } | null;
}

const FILTERS: { id: 'pending' | 'approved' | 'rejected' | 'all'; label: string }[] = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All' },
];

export const ManageHomeAdsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [ads, setAds] = useState<HomeAdWithUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'pending' | 'approved' | 'rejected' | 'all'>('pending');
  const [actionId, setActionId] = useState<string | null>(null);

  const loadAds = useCallback(async () => {
    try {
      if (!refreshing) {
        setLoading(true);
      }

      let query = supabase
        .from('home_ads')
        .select(
          `*,
          user:users!home_ads_user_id_fkey (full_name, email, phone, university)
        `
        )
        .order('created_at', { ascending: false });

      if (filter !== 'all') {
        query = query.eq('status', filter);
      }

      const { data, error } = await query;
      if (error) throw error;

      setAds((data as HomeAdWithUser[]) || []);
    } catch (error) {
      console.error('Error loading home ads:', error);
      Alert.alert('Error', 'Failed to load home advertisements');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter, refreshing]);

  useEffect(() => {
    void loadAds();
  }, [loadAds]);

  const onRefresh = () => {
    setRefreshing(true);
    void loadAds();
  };

  const handleApprove = async (ad: HomeAdWithUser) => {
    if (!user?.id) {
      Alert.alert('Error', 'You must be logged in as admin to approve ads');
      return;
    }

    Alert.alert('Approve Ad', 'Are you sure you want to approve this advertisement?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Approve',
        style: 'default',
        onPress: async () => {
          try {
            setActionId(ad.id);
            const success = await approveHomeAd(ad.id, user.id);
            if (!success) {
              Alert.alert('Error', 'Failed to approve advertisement');
              return;
            }
            Alert.alert('Success', 'Advertisement approved');
            void loadAds();
          } catch (error) {
            console.error('Error approving ad:', error);
            Alert.alert('Error', 'Failed to approve advertisement');
          } finally {
            setActionId(null);
          }
        },
      },
    ]);
  };

  const handleReject = async (ad: HomeAdWithUser) => {
    if (!user?.id) {
      Alert.alert('Error', 'You must be logged in as admin to reject ads');
      return;
    }

    Alert.alert(
      'Reject Ad',
      'Are you sure you want to reject this advertisement? This will hide it from students.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: async () => {
            try {
              setActionId(ad.id);
              const success = await rejectHomeAd(ad.id, user.id, 'Rejected by admin');
              if (!success) {
                Alert.alert('Error', 'Failed to reject advertisement');
                return;
              }
              Alert.alert('Success', 'Advertisement rejected');
              void loadAds();
            } catch (error) {
              console.error('Error rejecting ad:', error);
              Alert.alert('Error', 'Failed to reject advertisement');
            } finally {
              setActionId(null);
            }
          },
        },
      ],
    );
  };

  const handleDelete = async (ad: HomeAdWithUser) => {
    Alert.alert(
      'Delete Ad',
      'Are you sure you want to permanently delete this advertisement?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setActionId(ad.id);
              const { error } = await supabase.from('home_ads').delete().eq('id', ad.id);
              if (error) throw error;
              Alert.alert('Success', 'Advertisement deleted');
              void loadAds();
            } catch (error) {
              console.error('Error deleting ad:', error);
              Alert.alert('Error', 'Failed to delete advertisement');
            } finally {
              setActionId(null);
            }
          },
        },
      ],
    );
  };

  const renderAd = ({ item }: { item: HomeAdWithUser }) => {
    const isPending = item.status === 'pending';
    const isApproved = item.status === 'approved';
    const statusColor = isPending
      ? colors.warning
      : isApproved
      ? colors.emerald
      : colors.error;

    return (
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, { color: theme.text }]} numberOfLines={2}>
            {item.title}
          </Text>
          <View style={[styles.statusBadge, { backgroundColor: statusColor }] }>
            <Text style={styles.statusBadgeText}>{item.status.toUpperCase()}</Text>
          </View>
        </View>

          <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]} numberOfLines={2}>
          {item.description || 'No description provided.'}
        </Text>

        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Ionicons name="person" size={16} color={colors.darkGray} />
            <Text style={[styles.metaText, { color: theme.textSecondary }]} numberOfLines={1}>
              {item.user?.full_name || 'Unknown user'}
            </Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="eye" size={16} color={colors.darkGray} />
            <Text style={[styles.metaText, { color: theme.textSecondary }]}>{item.views} views</Text>
          </View>
          <View style={styles.metaItem}>
            <Ionicons name="hand-left" size={16} color={colors.darkGray} />
            <Text style={[styles.metaText, { color: theme.textSecondary }]}>{item.clicks} clicks</Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Ionicons name="time" size={16} color={colors.darkGray} />
            <Text style={[styles.metaText, { color: theme.textSecondary }]}>
              Created {new Date(item.created_at).toLocaleDateString()}
            </Text>
          </View>
          {item.expires_at ? (
            <View style={styles.metaItem}>
              <Ionicons name="hourglass" size={16} color={colors.darkGray} />
              <Text style={[styles.metaText, { color: theme.textSecondary }]}>
                Expires {new Date(item.expires_at).toLocaleDateString()}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.actionsRow}>
          {isPending && (
            <TouchableOpacity
              style={[styles.actionButton, styles.approveButton]}
              onPress={() => handleApprove(item)}
              disabled={actionId === item.id}
            >
              <Ionicons name="checkmark-circle" size={18} color={colors.white} />
              <Text style={styles.actionText}>Approve</Text>
            </TouchableOpacity>
          )}

          {isPending && (
            <TouchableOpacity
              style={[styles.actionButton, styles.rejectButton]}
              onPress={() => handleReject(item)}
              disabled={actionId === item.id}
            >
              <Ionicons name="close-circle" size={18} color={colors.white} />
              <Text style={styles.actionText}>Reject</Text>
            </TouchableOpacity>
          )}

          {!isPending && (
            <TouchableOpacity
              style={[styles.actionButton, styles.deleteButton]}
              onPress={() => handleDelete(item)}
              disabled={actionId === item.id}
            >
              <Ionicons name="trash" size={18} color={colors.white} />
              <Text style={styles.actionText}>Delete</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const listEmpty = !loading ? (
    <View style={styles.emptyState}>
      <Ionicons name="megaphone-outline" size={40} color={theme.textTertiary} />
      <Text style={[styles.emptyTitle, { color: theme.text }]}>No advertisements found</Text>
      <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
        There are no home advertisements matching this filter.
      </Text>
    </View>
  ) : null;

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <View style={styles.headerTextWrapper}>
            <Text style={styles.headerTitle}>Manage Home Ads</Text>
            <Text style={styles.headerSubtitle}>Review and moderate home screen advertisements</Text>
          </View>
          <View style={{ width: 24 }} />
        </View>
      </LinearGradient>

      <View style={styles.content}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTERS.map((f) => {
            const isActive = filter === f.id;
            return (
              <TouchableOpacity
                key={f.id}
                style={[styles.filterChip, isActive && styles.filterChipActive]}
                onPress={() => setFilter(f.id)}
              >
                <Text style={[styles.filterText, isActive && styles.filterTextActive]}>
                  {f.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <FlatList
            data={ads}
            keyExtractor={(item) => item.id}
            renderItem={renderAd}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={listEmpty}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
          />
        )}
      </View>
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    marginRight: spacing.md,
  },
  headerTextWrapper: {
    flex: 1,
  },
  headerTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.white,
  },
  headerSubtitle: {
    marginTop: spacing.xs,
    fontSize: typography.sm,
    color: 'rgba(255,255,255,0.9)',
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  filterRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderGray,
    backgroundColor: colors.white,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  filterText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.darkGray,
  },
  filterTextActive: {
    color: colors.white,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    shadowColor: colors.black,
    shadowOpacity: 0.08,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  cardTitle: {
    flex: 1,
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.primaryDark,
    marginRight: spacing.sm,
  },
  cardSubtitle: {
    fontSize: typography.sm,
    color: colors.darkGray,
    marginBottom: spacing.sm,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontSize: typography.xs,
    fontWeight: typography.bold,
    color: colors.white,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  metaText: {
    fontSize: typography.xs,
    color: colors.darkGray,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
  },
  approveButton: {
    backgroundColor: colors.emerald,
  },
  rejectButton: {
    backgroundColor: colors.warning,
  },
  deleteButton: {
    backgroundColor: colors.error,
  },
  actionText: {
    marginLeft: spacing.xs,
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.primaryDark,
  },
  emptyText: {
    fontSize: typography.sm,
    color: colors.darkGray,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
});



