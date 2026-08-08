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
import { supabase } from '../../config/supabase';
import { useTheme } from '../../context/ThemeContext';
import { Booking } from '../../types';
import { colors, typography, spacing } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { LoadingState } from '../../components/LoadingState';

export const ManageBookingsScreen = ({ navigation }: any) => {
  const { theme, isDarkMode } = useTheme();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchBookings();
    
    // Set up real-time subscription
    const subscription = supabase
      .channel('bookings_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'bookings',
        },
        (payload) => {
          console.log('Booking change detected:', payload);
          fetchBookings();
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const fetchBookings = async () => {
    try {
      const { data, error } = await supabase
        .from('bookings')
        .select(`
          *,
          listing:listings(title, location, price, images),
          student:users!student_id(full_name, email, phone)
        `)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setBookings(data || []);
    } catch (error) {
      console.error('Error fetching bookings:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const updateBookingStatus = async (bookingId: string, status: string) => {
    try {
      const updateData: any = { status };
      if (status === 'confirmed') {
        updateData.confirmed_at = new Date().toISOString();
      } else if (status === 'cancelled') {
        updateData.cancelled_at = new Date().toISOString();
      }

      const { error } = await supabase
        .from('bookings')
        .update(updateData)
        .eq('id', bookingId);

      if (error) throw error;
      
      Alert.alert('Success', `Booking ${status} successfully`);
      fetchBookings();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'confirmed':
        return colors.success;
      case 'pending':
        return colors.warning;
      case 'cancelled':
        return colors.error;
      case 'completed':
        return colors.primary;
      default:
        return colors.gray;
    }
  };

  const renderBooking = ({ item }: { item: Booking }) => (
    <View style={[styles.bookingCard, { backgroundColor: theme.card }]}>
      <View style={styles.bookingHeader}>
        <View style={styles.flex1}>
          <Text style={[styles.listingTitle, { color: theme.text }]} numberOfLines={1}>
            {item.listing?.title || 'Unknown Listing'}
          </Text>
          <Text style={[styles.studentName, { color: theme.textSecondary }]}>{item.student?.full_name || 'Unknown Student'}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(item.status) }]}>
          <Text style={styles.statusText}>{item.status.toUpperCase()}</Text>
        </View>
      </View>

      <View style={styles.bookingDetails}>
        <View style={styles.detailRow}>
          <Ionicons name="calendar" size={16} color={theme.textSecondary} />
          <Text style={[styles.detailText, { color: theme.textSecondary }]}>
            Reporting on {new Date(item.start_date).toLocaleDateString()}
          </Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="cash" size={16} color={theme.textSecondary} />
          <Text style={[styles.detailText, { color: theme.textSecondary }]}>K{item.total_price}</Text>
        </View>
        <View style={styles.detailRow}>
          <Ionicons name="wallet" size={16} color={item.payment_status === 'paid' ? colors.success : colors.warning} />
          <Text style={[styles.detailText, { color: item.payment_status === 'paid' ? colors.success : colors.warning }]}>
            Reservation Fee: K{item.reservation_fee} - {item.payment_status?.toUpperCase() || 'UNPAID'}
          </Text>
        </View>
        {item.payment_method && (
          <View style={styles.detailRow}>
            <Ionicons name="phone-portrait" size={16} color={theme.textSecondary} />
            <Text style={[styles.detailText, { color: theme.textSecondary }]}>
              {item.payment_method === 'mtn_money' ? 'MTN Money' : 'Airtel Money'}
            </Text>
          </View>
        )}
        <View style={styles.detailRow}>
          <Ionicons name="location" size={16} color={theme.textSecondary} />
          <Text style={[styles.detailText, { color: theme.textSecondary }]}>{item.listing?.location || 'N/A'}</Text>
        </View>
        {item.student?.phone && (
          <View style={styles.detailRow}>
            <Ionicons name="call" size={16} color={theme.textSecondary} />
            <Text style={[styles.detailText, { color: theme.textSecondary }]}>{item.student.phone}</Text>
          </View>
        )}
        {item.notes && (
          <View style={[styles.notesContainer, { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray }]}>
            <Text style={[styles.notesLabel, { color: theme.textSecondary }]}>Notes:</Text>
            <Text style={[styles.notesText, { color: theme.textSecondary }]}>{item.notes}</Text>
          </View>
        )}
      </View>

      {item.status === 'pending' && (
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.confirmButton]}
            onPress={() => updateBookingStatus(item.id, 'confirmed')}
          >
            <Ionicons name="checkmark-circle" size={18} color={colors.white} />
            <Text style={styles.actionButtonText}>Confirm</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, styles.cancelButton]}
            onPress={() => updateBookingStatus(item.id, 'cancelled')}
          >
            <Ionicons name="close-circle" size={18} color={colors.white} />
            <Text style={styles.actionButtonText}>Decline</Text>
          </TouchableOpacity>
        </View>
      )}

      {item.status === 'confirmed' && (
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.completeButton]}
            onPress={() => updateBookingStatus(item.id, 'completed')}
          >
            <Ionicons name="checkmark-done" size={18} color={colors.white} />
            <Text style={styles.actionButtonText}>Mark Complete</Text>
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
        <Text style={[styles.headerTitle, { color: theme.text }]}>Manage Bookings</Text>
        <View style={{ width: 24 }} />
      </View>

      <FlatList
        data={bookings}
        renderItem={renderBooking}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            fetchBookings();
          }} />
        }
        ListEmptyComponent={
          loading ? (
            <LoadingState shape="list" count={6} style={styles.loadingSkeleton} />
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={64} color={theme.textTertiary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No bookings found</Text>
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
  listContent: {
    padding: spacing.lg,
  },
  bookingCard: {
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
  bookingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  flex1: {
    flex: 1,
  },
  listingTitle: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  studentName: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: typography.xs,
    fontWeight: typography.bold,
    color: colors.white,
  },
  bookingDetails: {
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  detailText: {
    fontSize: typography.sm,
    color: colors.darkGray,
  },
  notesContainer: {
    marginTop: spacing.xs,
    padding: spacing.sm,
    backgroundColor: colors.backgroundGray,
    borderRadius: 8,
  },
  notesLabel: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.gray,
    marginBottom: spacing.xs,
  },
  notesText: {
    fontSize: typography.sm,
    color: colors.darkGray,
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
  confirmButton: {
    backgroundColor: colors.success,
  },
  cancelButton: {
    backgroundColor: colors.error,
  },
  completeButton: {
    backgroundColor: colors.primary,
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



