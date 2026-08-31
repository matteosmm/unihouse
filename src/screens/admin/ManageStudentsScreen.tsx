import React, { useState, useEffect } from 'react';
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
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { sendPushNotification, shouldAppSendPush } from '../../services/pushNotificationService';
import { User } from '../../types';
import { colors, typography, spacing } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { LoadingState } from '../../components/LoadingState';

export const ManageStudentsScreen = ({ navigation }: any) => {
  const { user: currentUser } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [students, setStudents] = useState<User[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved'>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchStudents();
  }, [filter]);

  const fetchStudents = async () => {
    try {
      let query = supabase
        .from('users')
        .select('*')
        .eq('role', 'student')
        .order('created_at', { ascending: false });

      if (filter === 'pending') {
        query = query.eq('marketplace_permission_requested', true).eq('can_upload_marketplace', false);
      } else if (filter === 'approved') {
        query = query.eq('can_upload_marketplace', true);
      }

      const { data, error } = await query;

      if (error) throw error;
      setStudents(data || []);
    } catch (error) {
      console.error('Error fetching students:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const approveMarketplaceAccess = async (studentId: string, studentName: string) => {
    try {
      const { error } = await supabase
        .from('users')
        .update({
          can_upload_marketplace: true,
          marketplace_approved_by: currentUser?.id,
          marketplace_approved_at: new Date().toISOString(),
        })
        .eq('id', studentId);

      if (error) throw error;

      // Send notification to student
      await supabase.from('notifications').insert({
        user_id: studentId,
        type: 'marketplace',
        title: 'Marketplace Access Approved!',
        message: 'You can now upload items to the marketplace.',
        read: false,
      });

      if (await shouldAppSendPush()) {
        await sendPushNotification(
          studentId,
          'Marketplace Access Approved!',
          'You can now upload items to the marketplace.',
          { type: 'marketplace' }
        );
      }

      Alert.alert('Success', `Marketplace access granted to ${studentName}`);
      fetchStudents();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    }
  };

  const revokeMarketplaceAccess = async (studentId: string, studentName: string) => {
    Alert.alert(
      'Revoke Access',
      `Are you sure you want to revoke marketplace access for ${studentName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('users')
                .update({
                  can_upload_marketplace: false,
                  marketplace_permission_requested: false,
                })
                .eq('id', studentId);

              if (error) throw error;
              
              Alert.alert('Success', 'Marketplace access revoked');
              fetchStudents();
            } catch (error: any) {
              Alert.alert('Error', error.message);
            }
          },
        },
      ]
    );
  };

  const deleteAccount = async (studentId: string, studentName: string) => {
    Alert.alert(
      'âš ï¸ Delete Account',
      `Are you sure you want to permanently delete ${studentName}'s account?\n\nThis will:\nâ€¢ Delete all their data\nâ€¢ Remove their bookings\nâ€¢ Delete their marketplace items\nâ€¢ Remove their chat messages\n\nThis action cannot be undone!`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Account',
          style: 'destructive',
          onPress: async () => {
            try {
              // Call the delete account RPC function
              const { error } = await supabase.rpc('admin_delete_user_account', {
                target_user_id: studentId,
                admin_user_id: currentUser?.id,
              });

              if (error) {
                // If RPC doesn't exist, try manual deletion
                if (error.message.includes('does not exist')) {
                  await manualDeleteAccount(studentId);
                } else {
                  throw error;
                }
              }
              
              Alert.alert('Success', `${studentName}'s account has been deleted`);
              fetchStudents();
            } catch (error: any) {
              console.error('Delete account error:', error);
              Alert.alert('Error', error.message || 'Failed to delete account');
            }
          },
        },
      ]
    );
  };

  const manualDeleteAccount = async (studentId: string) => {
    // Delete related data in order (respecting foreign keys)
    
    // 1. Delete notifications
    await supabase.from('notifications').delete().eq('user_id', studentId);
    
    // 2. Delete push tokens
    await supabase.from('user_push_tokens').delete().eq('user_id', studentId);
    
    // 3. Delete marketplace items
    await supabase.from('marketplace_items').delete().eq('seller_id', studentId);
    
    // 4. Delete chat messages
    await supabase.from('messages').delete().eq('sender_id', studentId);
    
    // 5. Delete chats where user is participant
    await supabase.from('chats').delete().or(`student_id.eq.${studentId},agent_id.eq.${studentId}`);
    
    // 6. Delete bookings
    await supabase.from('bookings').delete().eq('student_id', studentId);
    
    // 7. Delete favorites
    await supabase.from('favorites').delete().eq('user_id', studentId);
    
    // 8. Delete call sessions
    await supabase.from('call_sessions').delete().or(`caller_id.eq.${studentId},receiver_id.eq.${studentId}`);
    
    // 9. Finally delete the user
    const { error } = await supabase.from('users').delete().eq('id', studentId);
    
    if (error) throw error;
  };

  const renderStudent = ({ item }: { item: User }) => (
    <View style={[styles.studentCard, { backgroundColor: theme.card }]}>
      <View style={styles.studentInfo}>
        <View style={styles.avatarPlaceholder}>
          <Ionicons name="person" size={24} color="#FFFFFF" />
        </View>
        <View style={styles.studentDetails}>
          <Text style={[styles.studentName, { color: theme.text }]}>{item.full_name}</Text>
          <Text style={[styles.studentEmail, { color: theme.textSecondary }]}>{item.email}</Text>
          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Ionicons name="school" size={14} color={theme.textSecondary} />
              <Text style={[styles.metaText, { color: theme.textSecondary }]}>{item.university}</Text>
            </View>
            {item.phone && (
              <View style={styles.metaItem}>
                <Ionicons name="call" size={14} color={theme.textSecondary} />
                <Text style={[styles.metaText, { color: theme.textSecondary }]}>{item.phone}</Text>
              </View>
            )}
          </View>
          <View style={styles.statusRow}>
            {item.marketplace_permission_requested && !item.can_upload_marketplace && (
              <View style={[styles.badge, styles.pendingBadge]}>
                <Text style={styles.badgeText}>Pending Request</Text>
              </View>
            )}
            {item.can_upload_marketplace && (
              <View style={[styles.badge, styles.approvedBadge]}>
                <Text style={styles.badgeText}>Can Upload</Text>
              </View>
            )}
          </View>
        </View>
      </View>

      {item.marketplace_permission_requested && !item.can_upload_marketplace && (
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.approveButton]}
            onPress={() => approveMarketplaceAccess(item.id, item.full_name)}
          >
            <Ionicons name="checkmark" size={18} color={colors.white} />
            <Text style={styles.actionButtonText}>Approve</Text>
          </TouchableOpacity>
        </View>
      )}

      {item.can_upload_marketplace && (
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.revokeButton]}
            onPress={() => revokeMarketplaceAccess(item.id, item.full_name)}
          >
            <Ionicons name="close" size={18} color={colors.white} />
            <Text style={styles.actionButtonText}>Revoke</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.deleteButton]}
            onPress={() => deleteAccount(item.id, item.full_name)}
          >
            <Ionicons name="trash" size={18} color={colors.white} />
            <Text style={styles.actionButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      )}

      {!item.marketplace_permission_requested && !item.can_upload_marketplace && (
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.deleteButton]}
            onPress={() => deleteAccount(item.id, item.full_name)}
          >
            <Ionicons name="trash" size={18} color={colors.white} />
            <Text style={styles.actionButtonText}>Delete Account</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Manage Students</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={[styles.filterContainer, { backgroundColor: theme.card }]}>
        <TouchableOpacity
          style={[styles.filterButton, { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray }, filter === 'all' && styles.filterButtonActive]}
          onPress={() => setFilter('all')}
        >
          <Text style={[styles.filterText, { color: theme.textSecondary }, filter === 'all' && styles.filterTextActive]}>
            All ({students.length})
          </Text>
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
      </View>

      <FlatList
        data={students}
        renderItem={renderStudent}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            fetchStudents();
          }} />
        }
        ListEmptyComponent={
          loading ? (
            <LoadingState shape="list" count={6} style={styles.loadingSkeleton} />
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="people-outline" size={64} color={theme.textTertiary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No students found</Text>
            </View>
          )
        }
      />
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  loadingSkeleton: { flex: 1, paddingTop: spacing.md },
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
  studentCard: {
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
  studentInfo: {
    flexDirection: 'row',
    marginBottom: spacing.md,
  },
  avatarPlaceholder: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  studentDetails: {
    flex: 1,
  },
  studentName: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  studentEmail: {
    fontSize: typography.sm,
    color: colors.gray,
    marginBottom: spacing.xs,
  },
  metaRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.xs,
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
  statusRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 8,
  },
  pendingBadge: {
    backgroundColor: colors.warning,
  },
  approvedBadge: {
    backgroundColor: colors.success,
  },
  badgeText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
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
  revokeButton: {
    backgroundColor: colors.warning,
  },
  deleteButton: {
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



