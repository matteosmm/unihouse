import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, gradients, spacing, typography } from '../../theme';
import {
  cancelTransportBooking,
  checkTransportSettlements,
  formatTransportNgwee,
  getMyTransportBookings,
  TransportBooking,
} from '../../services/transportService';
import { TransportEmpty, TransportHeader, TransportStatusBadge } from './TransportComponents';

type BookingTab = 'upcoming' | 'completed' | 'cancelled';

export const TransportBookingsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [bookings, setBookings] = useState<TransportBooking[]>([]);
  const [tab, setTab] = useState<BookingTab>('upcoming');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkingRefund, setCheckingRefund] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setBookings(await getMyTransportBookings(user.id));
    } catch (error) {
      console.error('Could not load transport bookings:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const visibleBookings = useMemo(() => bookings.filter((booking) => {
    const departed = booking.trip ? new Date(booking.trip.departure_at).getTime() < Date.now() : false;
    if (tab === 'cancelled') return ['cancelled', 'declined', 'expired'].includes(booking.status);
    if (tab === 'completed') return booking.status === 'completed' || departed || Boolean(booking.boarded_at);
    return !departed && !['cancelled', 'declined', 'expired', 'completed'].includes(booking.status);
  }), [bookings, tab]);

  const tabCounts = useMemo(() => {
    const counts: Record<BookingTab, number> = { upcoming: 0, completed: 0, cancelled: 0 };
    bookings.forEach((booking) => {
      const departed = booking.trip ? new Date(booking.trip.departure_at).getTime() < Date.now() : false;
      if (['cancelled', 'declined', 'expired'].includes(booking.status)) counts.cancelled += 1;
      else if (booking.status === 'completed' || departed || booking.boarded_at) counts.completed += 1;
      else counts.upcoming += 1;
    });
    return counts;
  }, [bookings]);

  const cancel = (booking: TransportBooking) => {
    const beforeCutoff = booking.trip && new Date(booking.trip.departure_at).getTime() - Date.now() >= 24 * 60 * 60 * 1000;
    const explanation = booking.payment_status === 'paid'
      ? beforeCutoff
        ? 'Your seat will be released and a full-fare refund requested to the original mobile money wallet. It remains pending until the transfer is confirmed. Payments already sent to the provider require support reconciliation.'
        : 'This is less than 24 hours before departure. Cancelling releases your seat but does not qualify for an automatic refund. Contact support before cancelling if you need assistance.'
      : 'Your seat will be released. If an in-progress payment completes after cancellation, a full-fare refund will be recorded.';
    Alert.alert('Cancel this booking?', explanation, [
      { text: 'Keep booking', style: 'cancel' },
      {
        text: 'Cancel booking',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelTransportBooking(booking.id);
            await load();
          } catch (error: any) {
            Alert.alert('Could not cancel', error?.message ?? 'Please try again.');
          }
        },
      },
    ]);
  };

  const openBooking = (booking: TransportBooking) => {
    if (['cancelled', 'expired', 'declined'].includes(booking.status)) return;
    if (booking.ticket_number && booking.payment_status === 'paid') {
      navigation.navigate('TransportTicket', { bookingId: booking.id });
    } else if (booking.trip) {
      navigation.navigate('TransportTripDetail', { tripId: booking.trip.id });
    }
  };

  const renderBooking = ({ item }: { item: TransportBooking }) => {
    const trip = item.trip;
    if (!trip) return null;
    const departure = new Date(trip.departure_at);
    const seatNumbers = (item.seats ?? []).map((seat) => seat.seat_number).sort((a, b) => a - b);
    const canCancel = ['held', 'payment_pending', 'pending', 'confirmed'].includes(item.status) && !item.boarded_at;

    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
        onPress={() => openBooking(item)}
        activeOpacity={0.88}
      >
        <View style={styles.cardTop}>
          <View style={styles.busIcon}><Ionicons name="bus" size={22} color={colors.white} /></View>
          <View style={styles.cardCopy}>
            <Text style={[styles.route, { color: theme.text }]} numberOfLines={1}>{trip.origin} → {trip.destination}</Text>
            <Text style={[styles.provider, { color: theme.textSecondary }]}>{trip.provider?.display_name ?? 'Transport provider'}</Text>
          </View>
          <TransportStatusBadge status={item.status} />
        </View>

        <View style={styles.details}>
          <Detail icon="calendar-outline" text={`${departure.toLocaleDateString()} · ${departure.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`} />
          <Detail icon="person-outline" text={seatNumbers.length ? `Seat ${seatNumbers.join(', ')}` : `${item.seats_requested} seat(s)`} />
          <Detail icon="cash-outline" text={formatTransportNgwee(item.amount_ngwee)} />
        </View>

        {item.payment_status === 'refund_pending' || item.payment_status === 'refunded' ? (
          <View style={[styles.ticketBox, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="wallet-outline" size={18} color={colors.primary} />
            <View style={styles.ticketCopy}>
              <Text style={styles.ticketTitle}>{item.payment_status === 'refunded' ? 'Refund sent' : 'Refund pending'}</Text>
              <Text style={styles.ticketNumber}>{item.payment_status === 'refunded'
                ? 'Returned to your original mobile money wallet.'
                : item.refunds?.some((refund) => ['failed', 'manual_review'].includes(refund.status))
                  ? 'Support review required. The refund has not been sent.'
                  : 'Recorded and awaiting transfer confirmation.'}</Text>
              {item.payment_status === 'refund_pending' && (
                <TouchableOpacity disabled={checkingRefund} style={{ paddingVertical: spacing.sm }} onPress={async () => {
                  setCheckingRefund(true);
                  try {
                    const result = await checkTransportSettlements();
                    Alert.alert('Refund status', result.message);
                    await load();
                  } catch (error: any) { Alert.alert('Could not check refund', error?.message ?? 'Please try again.'); }
                  finally { setCheckingRefund(false); }
                }}>
                  <Text style={styles.showTicket}>{checkingRefund ? 'Checking...' : 'Check refund'}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ) : null}
        {item.cancellation_reason === 'student_cancelled_late' && (
          <Text style={{ color: theme.textSecondary }}>Cancelled within 24 hours of departure. No automatic refund.</Text>
        )}
        {item.status === 'confirmed' && item.ticket_number && item.payment_status === 'paid' && (
          <View style={[styles.ticketBox, { backgroundColor: item.boarded_at ? '#ECFDF5' : colors.accentSoft }]}>
            <Ionicons name={item.boarded_at ? 'checkmark-circle' : 'ticket'} size={18} color={colors.primary} />
            <View style={styles.ticketCopy}>
              <Text style={styles.ticketTitle}>{item.boarded_at ? 'Boarding confirmed' : 'Digital ticket ready'}</Text>
              <Text style={styles.ticketNumber}>{item.ticket_number}</Text>
            </View>
            <Text style={styles.showTicket}>Show ticket</Text>
          </View>
        )}

        {canCancel && (
          <TouchableOpacity style={styles.cancelBtn} onPress={() => cancel(item)}>
            <Text style={styles.cancelText}>Cancel booking</Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader title="My bookings" onBack={() => navigation.goBack()} />
      <LinearGradient colors={gradients.primary} style={styles.summaryCard}>
        <View style={styles.summaryGlow} />
        <View style={styles.summaryIcon}><Ionicons name="ticket" size={24} color={colors.primary} /></View>
        <View style={styles.summaryCopy}>
          <Text style={styles.summaryEyebrow}>YOUR JOURNEYS</Text>
          <Text style={styles.summaryTitle}>{tabCounts.upcoming} upcoming {tabCounts.upcoming === 1 ? 'trip' : 'trips'}</Text>
          <Text style={styles.summaryBody}>Tickets, boarding details and travel history in one place.</Text>
        </View>
      </LinearGradient>
      <View style={[styles.tabs, { backgroundColor: theme.card, borderColor: theme.border }]}>
        {(['upcoming', 'completed', 'cancelled'] as BookingTab[]).map((value) => (
          <TouchableOpacity key={value} style={[styles.tab, tab === value && styles.activeTab]} onPress={() => setTab(value)}>
            <Text style={[styles.tabText, { color: tab === value ? colors.white : theme.textSecondary }]}>{value}</Text>
            <View style={[styles.tabCount, { backgroundColor: tab === value ? 'rgba(255,255,255,0.18)' : theme.highlightColor }]}>
              <Text style={[styles.tabCountText, { color: tab === value ? colors.white : colors.primary }]}>{tabCounts[value]}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </View>
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <FlatList
          data={visibleBookings}
          renderItem={renderBooking}
          keyExtractor={(item) => item.id}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
          ListEmptyComponent={<TransportEmpty icon="ticket-outline" title={`No ${tab} bookings`} body="Your transport bookings and tickets will appear here." />}
        />
      )}
    </SafeAreaView>
  );
};

const Detail = ({ icon, text }: { icon: any; text: string }) => {
  const { theme } = useTheme();
  return <View style={styles.detail}><Ionicons name={icon} size={16} color={colors.primary} /><Text style={[styles.detailText, { color: theme.textSecondary }]}>{text}</Text></View>;
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: spacing['3xl'] },
  summaryCard: { overflow: 'hidden', flexDirection: 'row', alignItems: 'center', borderRadius: borderRadius.xl, padding: spacing.lg, marginHorizontal: spacing.lg, marginTop: spacing.md, borderCurve: 'continuous' },
  summaryGlow: { position: 'absolute', width: 130, height: 130, borderRadius: 65, right: -35, top: -65, backgroundColor: 'rgba(16,185,129,0.2)' },
  summaryIcon: { width: 50, height: 50, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  summaryCopy: { flex: 1, marginLeft: spacing.md },
  summaryEyebrow: { color: '#A7F3D0', fontSize: 9, fontWeight: typography.bold, letterSpacing: 1 },
  summaryTitle: { color: colors.white, fontSize: typography.lg, fontWeight: typography.bold, marginTop: 3 },
  summaryBody: { color: 'rgba(255,255,255,0.68)', fontSize: 10, lineHeight: 15, marginTop: 3 },
  tabs: { flexDirection: 'row', borderWidth: 1, borderRadius: borderRadius.lg, padding: 4, marginHorizontal: spacing.lg, marginTop: spacing.md },
  tab: { flex: 1, minHeight: 42, flexDirection: 'row', gap: 4, justifyContent: 'center', alignItems: 'center', paddingVertical: spacing.sm, borderRadius: 13 },
  activeTab: { backgroundColor: colors.primary, boxShadow: '0 4px 12px rgba(26,60,52,0.16)' },
  tabText: { fontSize: typography.xs, fontWeight: typography.semibold, textTransform: 'capitalize' },
  tabCount: { minWidth: 20, height: 20, borderRadius: 7, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  tabCountText: { fontSize: 9, fontWeight: typography.bold, fontVariant: ['tabular-nums'] },
  list: { padding: spacing.lg, flexGrow: 1 },
  card: { borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.lg, marginBottom: spacing.md, borderCurve: 'continuous', boxShadow: '0 7px 24px rgba(15,42,36,0.06)' },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  busIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  cardCopy: { flex: 1, marginHorizontal: spacing.sm },
  route: { fontSize: typography.base, fontWeight: typography.bold },
  provider: { fontSize: typography.xs, marginTop: 2 },
  details: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lightGray },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  detailText: { fontSize: typography.xs },
  ticketBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: borderRadius.lg, marginTop: spacing.md },
  ticketCopy: { flex: 1 },
  ticketTitle: { color: colors.primaryDark, fontSize: typography.xs, fontWeight: typography.bold },
  ticketNumber: { color: colors.primaryDark, fontSize: 10, marginTop: 2, letterSpacing: 0.5 },
  showTicket: { color: colors.primary, fontSize: typography.xs, fontWeight: typography.bold },
  cancelBtn: { alignSelf: 'flex-start', marginTop: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.error },
  cancelText: { color: colors.error, fontSize: typography.sm, fontWeight: typography.semibold },
});
