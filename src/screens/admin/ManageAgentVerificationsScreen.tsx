import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { supabase } from '../../config/supabase';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { sendInstantNotification } from '../../services/realtimeNotificationService';
import { colors, typography, spacing } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';

interface AgentVerificationRequest {
  id: string;
  user_id: string;
  student_number: string;
  portal_password: string;
  mobile_line: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  reviewed_at?: string | null;
  users?: {
    full_name: string;
    email: string;
    university: string;
    phone?: string | null;
  } | null;
}

export const ManageAgentVerificationsScreen = ({ navigation }: any) => {
  const { user: currentUser } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [requests, setRequests] = useState<AgentVerificationRequest[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchRequests();
  }, [filter]);

  const fetchRequests = async () => {
    try {
      let query = supabase
        .from('agent_verification_requests')
        .select(
          `*,
           users:user_id!inner (
             full_name,
             email,
             university,
             phone
           )`
        )
        .order('created_at', { ascending: false });

      if (currentUser?.role === 'minister') {
        query = query.eq('users.university', 'CBU');
      }

      if (filter !== 'all') {
        query = query.eq('status', filter);
      }

      const { data, error } = await query;

      if (error) throw error;
      setRequests((data || []) as AgentVerificationRequest[]);
    } catch (error) {
      console.error('Error fetching agent verifications:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchRequests();
  };

  const approveRequest = async (request: AgentVerificationRequest) => {
    try {
      const { error } = await supabase
        .from('agent_verification_requests')
        .update({
          status: 'approved',
          reviewed_at: new Date().toISOString(),
          reviewed_by: currentUser?.id ?? null,
        })
        .eq('id', request.id);

      if (error) throw error;

      await sendInstantNotification(
        request.user_id,
        'system',
        'BH Assistance Verification Approved',
        'Your UniHouse agent account has been verified. You can now confidently use your agent tools.'
      );

      Alert.alert('Success', 'BH Assistance verification approved');
      fetchRequests();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to approve verification');
    }
  };

  const rejectRequest = (request: AgentVerificationRequest) => {
    Alert.alert(
      'Reject Verification',
      `Reject agent verification for ${request.users?.full_name || 'this user'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('agent_verification_requests')
                .update({
                  status: 'rejected',
                  reviewed_at: new Date().toISOString(),
                  reviewed_by: currentUser?.id ?? null,
                })
                .eq('id', request.id);

              if (error) throw error;

              await sendInstantNotification(
                request.user_id,
                'system',
                'BH Assistance Verification Rejected',
                'Your agent verification request was rejected. Please contact support or resubmit with correct details.'
              );

              Alert.alert('Updated', 'Verification marked as rejected');
              fetchRequests();
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to reject verification');
            }
          },
        },
      ]
    );
  };

  const renderRequest = ({ item }: { item: AgentVerificationRequest }) => {
    const statusLabel =
      item.status === 'approved' ? 'Approved' : item.status === 'rejected' ? 'Rejected' : 'Pending';

    const statusColor =
      item.status === 'approved'
        ? colors.success
        : item.status === 'rejected'
        ? colors.error
        : colors.warning;

    return (
      <View style={[styles.card, { backgroundColor: theme.card }]}>
        <View style={styles.cardHeader}>
          <View style={styles.userInfo}>
            <Text style={[styles.userName, { color: theme.text }]}>{item.users?.full_name || 'Unknown BH Assistance'}</Text>
            <Text style={[styles.userEmail, { color: theme.textSecondary }]}>{item.users?.email}</Text>
            <View style={styles.metaRow}>
              <View style={styles.metaItem}>
                <Ionicons name="school" size={14} color={theme.textSecondary} />
                <Text style={[styles.metaText, { color: theme.textSecondary }]}>{item.users?.university}</Text>
              </View>
              {item.users?.phone && (
                <View style={styles.metaItem}>
                  <Ionicons name="call" size={14} color={theme.textSecondary} />
                  <Text style={[styles.metaText, { color: theme.textSecondary }]}>{item.users.phone}</Text>
                </View>
              )}
            </View>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
            <Text style={styles.statusBadgeText}>{statusLabel}</Text>
          </View>
        </View>

        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Student Number</Text>
          <Text style={[styles.detailValue, { color: theme.text }]}>{item.student_number}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Portal Password</Text>
          <Text style={[styles.detailValue, { color: theme.text }]}>{item.portal_password}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Mobile Line</Text>
          <Text style={[styles.detailValue, { color: theme.text }]}>{item.mobile_line}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Requested</Text>
          <Text style={[styles.detailValue, { color: theme.text }]}>
            {new Date(item.created_at).toLocaleDateString()} at{' '}
            {new Date(item.created_at).toLocaleTimeString()}
          </Text>
        </View>

        {item.status === 'pending' && (
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.actionButton, styles.rejectButton]}
              onPress={() => rejectRequest(item)}
            >
              <Ionicons name="close" size={18} color={colors.white} />
              <Text style={styles.actionButtonText}>Reject</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionButton, styles.approveButton]}
              onPress={() => approveRequest(item)}
            >
              <Ionicons name="checkmark" size={18} color={colors.white} />
              <Text style={styles.actionButtonText}>Approve</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>BH Assistance Verifications</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={[styles.filterContainer, { backgroundColor: theme.card }]}>
        <TouchableOpacity
          style={[styles.filterButton, { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray }, filter === 'all' && styles.filterButtonActive]}
          onPress={() => setFilter('all')}
        >
          <Text style={[styles.filterText, { color: theme.textSecondary }, filter === 'all' && styles.filterTextActive]}>All</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterButton, { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray }, filter === 'pending' && styles.filterButtonActive]}
          onPress={() => setFilter('pending')}
        >
          <Text style={[styles.filterText, { color: theme.textSecondary }, filter === 'pending' && styles.filterTextActive]}>
            Pending
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterButton, { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray }, filter === 'approved' && styles.filterButtonActive]}
          onPress={() => setFilter('approved')}
        >
          <Text style={[styles.filterText, { color: theme.textSecondary }, filter === 'approved' && styles.filterTextActive]}>
            Approved
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterButton, { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray }, filter === 'rejected' && styles.filterButtonActive]}
          onPress={() => setFilter('rejected')}
        >
          <Text style={[styles.filterText, { color: theme.textSecondary }, filter === 'rejected' && styles.filterTextActive]}>
            Rejected
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={requests}
        keyExtractor={(item) => item.id}
        renderItem={renderRequest}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyState}>
              <Ionicons name="shield-checkmark" size={64} color={theme.textTertiary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No agent verification requests</Text>
            </View>
          ) : null
        }
      />
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.md,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
  },
  filterContainer: {
    flexDirection: 'row',
    padding: spacing.md,
    backgroundColor: colors.white,
    gap: spacing.sm,
  },
  filterButton: {
    flex: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: 8,
    backgroundColor: colors.backgroundGray,
    alignItems: 'center',
  },
  filterButtonActive: {
    backgroundColor: colors.primary,
  },
  filterText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.darkGray,
  },
  filterTextActive: {
    color: colors.white,
  },
  listContent: {
    padding: spacing.lg,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.md,
    elevation: 2,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  userInfo: {
    flex: 1,
    marginRight: spacing.sm,
  },
  userName: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  userEmail: {
    fontSize: typography.sm,
    color: colors.gray,
    marginBottom: spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  metaText: {
    fontSize: typography.xs,
    color: colors.gray,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  detailLabel: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  detailValue: {
    fontSize: typography.sm,
    color: colors.black,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    borderRadius: 8,
    gap: spacing.xs,
  },
  approveButton: {
    backgroundColor: colors.success,
  },
  rejectButton: {
    backgroundColor: colors.error,
  },
  actionButtonText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
  },
  emptyText: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.darkGray,
    marginTop: spacing.md,
  },
});



