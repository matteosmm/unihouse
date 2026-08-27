import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { AdBanner } from '../../components/AdBanner';
import { supabase } from '../../config/supabase';
import { LoadingState } from '../../components/LoadingState';
import { colors, typography, spacing, gradients } from '../../theme';

interface Booking {
  id: string;
  listing_id: string;
  start_date: string;
  end_date: string;
  status: string;
  total_price: number;
  reservation_fee: number | null;
  payment_status: string;
  created_at: string;
  listings: {
    // id and owner_id are needed to start a reservation from an unpaid
    // booking; the reservation flow creates a row against the listing.
    id: string;
    owner_id: string;
    title: string;
    location: string;
    images: string[];
    price: number;
  };
}

interface PaymentRecord {
  id: string;
  amount: number;
  payment_type: string;
  payment_phone: string;
  status: string;
  created_at: string;
}

export const MyBookingsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [paymentRecords, setPaymentRecords] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'bookings' | 'payments'>('bookings');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      // Fetch bookings
      const { data: bookingsData, error: bookingsError } = await supabase
        .from('bookings')
        .select(`
          *,
          listings (
            id,
            owner_id,
            title,
            location,
            images,
            price
          )
        `)
        .eq('student_id', user?.id)
        .order('created_at', { ascending: false });

      if (bookingsError) throw bookingsError;
      const nextBookings = bookingsData || [];
      setBookings(nextBookings);

      // Fetch payment records
      const { data: paymentsData, error: paymentsError } = await supabase
        .from('payment_records')
        .select('*')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false });

      if (paymentsError) throw paymentsError;
      setPaymentRecords(paymentsData || []);
    } catch (error) {
      console.error('Error fetching data:', error);
      Alert.alert('Error', 'Failed to load data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'confirmed':
      case 'approved':
      case 'paid':
        return colors.success;
      case 'pending':
      case 'unpaid':
        return colors.warning;
      case 'cancelled':
      case 'rejected':
        return colors.error;
      default:
        return colors.gray;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'confirmed':
      case 'approved':
        return 'checkmark-circle';
      case 'pending':
        return 'time';
      case 'cancelled':
      case 'rejected':
        return 'close-circle';
      default:
        return 'information-circle';
    }
  };

  const renderBookingCard = (booking: Booking) => {
    const isPaid = booking.payment_status === 'paid';
    const amountToShow =
      !isPaid && booking.reservation_fee != null
        ? Number(booking.reservation_fee)
        : booking.total_price;
    const amountLabel = isPaid ? 'Total Amount' : 'Amount Due';

    // Unpaid bookings go through the Bila reservation flow now. Both older
    // gateways are gone: the mobile-money method picker and the manual
    // proof-upload. The student picks a reporting date, then pays the fee by
    // mobile money and the location unlocks automatically.
    const openPayment = () =>
      navigation.navigate('ReserveListing', {
        listing: { ...booking.listings, id: booking.listings?.id ?? booking.listing_id },
      });

    return (
      <TouchableOpacity
        key={booking.id}
        style={styles.card}
        onPress={() => {
          if (booking.payment_status !== 'paid') openPayment();
        }}
      >
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {booking.listings.title}
          </Text>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(booking.status) }]}>
            <Ionicons name={getStatusIcon(booking.status) as any} size={14} color={colors.white} />
            <Text style={styles.statusText}>{booking.status}</Text>
          </View>
        </View>

        <View style={styles.cardContent}>
          <View style={styles.infoRow}>
            <Ionicons name="location" size={16} color={colors.gray} />
            <Text style={styles.infoText}>{booking.listings.location}</Text>
          </View>

          <View style={styles.infoRow}>
            <Ionicons name="calendar" size={16} color={colors.gray} />
            <Text style={styles.infoText}>
              Reporting on {new Date(booking.start_date).toLocaleDateString()}
            </Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.priceRow}>
            <View>
              <Text style={styles.priceLabel}>{amountLabel}</Text>
              <Text style={styles.priceValue}>K{amountToShow.toFixed(2)}</Text>
            </View>
            <View style={[styles.paymentBadge, { backgroundColor: getStatusColor(booking.payment_status) }]}>
              <Text style={styles.paymentText}>{booking.payment_status}</Text>
            </View>
          </View>

          {booking.payment_status !== 'paid' && (
            <TouchableOpacity style={styles.payButton} onPress={openPayment}>
              <LinearGradient colors={gradients.primary} style={styles.payButtonGradient}>
                <Text style={styles.payButtonText}>Reserve &amp; pay by mobile money</Text>
                <Ionicons name="arrow-forward" size={20} color={colors.white} />
              </LinearGradient>
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderPaymentCard = (payment: PaymentRecord) => (
    <View key={payment.id} style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.paymentTypeContainer}>
          <Ionicons 
            name={payment.payment_type === 'booking' ? 'home' : 'megaphone'} 
            size={20} 
            color={colors.primary} 
          />
          <Text style={styles.paymentType}>{payment.payment_type}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(payment.status) }]}>
          <Ionicons name={getStatusIcon(payment.status) as any} size={14} color={colors.white} />
          <Text style={styles.statusText}>{payment.status}</Text>
        </View>
      </View>

      <View style={styles.cardContent}>
        <View style={styles.paymentDetails}>
          <View style={styles.paymentDetailRow}>
            <Text style={styles.paymentDetailLabel}>Amount:</Text>
            <Text style={styles.paymentDetailValue}>K{payment.amount.toFixed(2)}</Text>
          </View>
          <View style={styles.paymentDetailRow}>
            <Text style={styles.paymentDetailLabel}>Phone:</Text>
            <Text style={styles.paymentDetailValue}>{payment.payment_phone}</Text>
          </View>
          <View style={styles.paymentDetailRow}>
            <Text style={styles.paymentDetailLabel}>Date:</Text>
            <Text style={styles.paymentDetailValue}>
              {new Date(payment.created_at).toLocaleDateString()}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>My Bookings & Payments</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'bookings' && styles.activeTab]}
            onPress={() => setActiveTab('bookings')}
          >
            <Text style={[styles.tabText, activeTab === 'bookings' && styles.activeTabText]}>
              Bookings
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'payments' && styles.activeTab]}
            onPress={() => setActiveTab('payments')}
          >
            <Text style={[styles.tabText, activeTab === 'payments' && styles.activeTabText]}>
              Payments
            </Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* The first fetch drew nothing at all here - an empty screen the user
            could not tell from "you have no bookings". */}
        {loading ? (
          <LoadingState shape="list" count={4} style={styles.loadingSkeleton} />
        ) : activeTab === 'bookings' ? (
          <>
            {bookings.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="calendar-outline" size={64} color={colors.lightGray} />
                <Text style={styles.emptyText}>No bookings yet</Text>
                <Text style={styles.emptySubtext}>Start exploring accommodations</Text>
                <TouchableOpacity
                  style={styles.exploreButton}
                  onPress={() => navigation.navigate('Listings')}
                >
                  <Text style={styles.exploreButtonText}>Explore Listings</Text>
                </TouchableOpacity>
              </View>
            ) : (
              bookings.map(renderBookingCard)
            )}
          </>
        ) : (
          <>
            {paymentRecords.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="card-outline" size={64} color={colors.lightGray} />
                <Text style={styles.emptyText}>No payment records</Text>
                <Text style={styles.emptySubtext}>Your payment history will appear here</Text>
              </View>
            ) : (
              paymentRecords.map(renderPaymentCard)
            )}

            <View style={styles.adSection}>
              <AdBanner showLabel={false} />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  loadingSkeleton: { flex: 1, padding: spacing.lg },
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 12,
    padding: 4,
  },
  tab: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: 8,
  },
  activeTab: {
    backgroundColor: colors.white,
  },
  tabText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  activeTabText: {
    color: colors.primary,
  },
  content: {
    flex: 1,
    padding: spacing.lg,
  },
  adSection: {
    marginTop: spacing.xl,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    marginBottom: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  cardTitle: {
    flex: 1,
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
    marginRight: spacing.sm,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 12,
    gap: 4,
  },
  statusText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.white,
    textTransform: 'capitalize',
  },
  cardContent: {
    padding: spacing.md,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    gap: spacing.xs,
  },
  infoText: {
    fontSize: typography.sm,
    color: colors.darkGray,
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderGray,
    marginVertical: spacing.md,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  priceLabel: {
    fontSize: typography.sm,
    color: colors.gray,
    marginBottom: spacing.xs,
  },
  priceValue: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.black,
  },
  paymentBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 8,
  },
  paymentText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.white,
    textTransform: 'capitalize',
  },
  payButton: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  payButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  payButtonText: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.white,
  },
  paymentTypeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  paymentType: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    textTransform: 'capitalize',
  },
  paymentDetails: {
    gap: spacing.sm,
  },
  paymentDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paymentDetailLabel: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  paymentDetailValue: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
    paddingHorizontal: spacing.xl,
  },
  emptyText: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.darkGray,
    marginTop: spacing.lg,
  },
  emptySubtext: {
    fontSize: typography.base,
    color: colors.gray,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  exploreButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: 12,
    marginTop: spacing.lg,
  },
  exploreButtonText: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.white,
  },
});
