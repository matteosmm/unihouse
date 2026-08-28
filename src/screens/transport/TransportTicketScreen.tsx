import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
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
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, gradients, spacing, typography } from '../../theme';
import {
  formatTransportNgwee,
  getTransportBooking,
  TransportBooking,
} from '../../services/transportService';
import { TransportHeader } from './TransportComponents';

export const TransportTicketScreen = ({ navigation, route }: any) => {
  const { bookingId } = route.params;
  const { theme, isDarkMode } = useTheme();
  const [booking, setBooking] = useState<TransportBooking | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setBooking(await getTransportBooking(bookingId));
    } catch (error: any) {
      Alert.alert('Could not load ticket', error?.message ?? 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading || !booking?.trip) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <TransportHeader title="Digital ticket" onBack={() => navigation.goBack()} />
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      </SafeAreaView>
    );
  }

  const trip = booking.trip;
  const departure = new Date(trip.departure_at);
  const arrival = trip.arrival_at ? new Date(trip.arrival_at) : null;
  const seatNumbers = (booking.seats ?? []).map((seat) => seat.seat_number).sort((a, b) => a - b);
  const isValid = booking.status === 'confirmed' && booking.payment_status === 'paid';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader title="Digital ticket" onBack={() => navigation.goBack()} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
        <View style={[styles.ticket, { backgroundColor: theme.card, borderColor: theme.border }]}> 
          <LinearGradient colors={gradients.primary} style={styles.ticketHeader}>
            <View style={styles.headerGlow} />
            <View style={styles.brandLockup}>
              <View style={styles.brandIcon}><Ionicons name="bus" size={22} color={colors.primary} /></View>
              <View>
                <Text style={styles.brand}>UNIHOUSE RIDE</Text>
                <Text style={styles.ticketTitle}>Boarding pass</Text>
              </View>
            </View>
            <View style={styles.paidBadge}>
              <View style={styles.paidDot} />
              <Text style={styles.paidBadgeText}>{isValid ? 'PAID' : 'PENDING'}</Text>
            </View>
          </LinearGradient>

          <View style={styles.routeBlock}>
            <View style={styles.routePlace}>
              <Text style={[styles.routeLabel, { color: theme.textSecondary }]}>FROM</Text>
              <Text style={[styles.routeCode, { color: theme.text }]}>{trip.origin}</Text>
              <Text style={[styles.routeTime, { color: theme.textSecondary }]}>
                {departure.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </Text>
            </View>
            <View style={styles.routeArrow}>
              <View style={styles.dash} />
              <Ionicons name="bus-outline" size={20} color={colors.primary} />
              <View style={styles.dash} />
            </View>
            <View style={[styles.routePlace, styles.routePlaceRight]}>
              <Text style={[styles.routeLabel, { color: theme.textSecondary }]}>TO</Text>
              <Text style={[styles.routeCode, { color: theme.text }]}>{trip.destination}</Text>
              <Text style={[styles.routeTime, { color: theme.textSecondary }]}>
                {arrival ? arrival.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
              </Text>
            </View>
          </View>

          <View style={[styles.divider, { borderColor: theme.border }]}>
            <View style={[styles.notch, styles.notchLeft, { backgroundColor: theme.background }]} />
            <View style={[styles.notch, styles.notchRight, { backgroundColor: theme.background }]} />
          </View>

          <View style={styles.detailsGrid}>
            <TicketDetail label="Passenger" value={booking.passenger_name ?? 'Student'} />
            <TicketDetail label="Student ID" value={booking.student_number ?? '—'} />
            <TicketDetail label="Travel date" value={departure.toLocaleDateString()} />
            <TicketDetail label="Seat number" value={seatNumbers.length ? seatNumbers.join(', ') : '—'} />
            <TicketDetail label="Bus / operator" value={trip.provider?.display_name ?? 'Verified provider'} />
            <TicketDetail label="Vehicle" value={trip.vehicle?.registration_number ?? '—'} />
            <TicketDetail label="Boarding point" value={trip.pickup_area} wide />
            <TicketDetail label="Paid" value={formatTransportNgwee(booking.amount_ngwee)} />
          </View>

          <View style={[styles.ticketNumberBox, { backgroundColor: colors.primaryMuted }]}> 
            <Text style={styles.ticketNumberLabel}>TICKET NUMBER</Text>
            <Text selectable style={styles.ticketNumber}>{booking.ticket_number ?? 'PAYMENT PENDING'}</Text>
            <View style={styles.barcode}>
              {[3, 1, 2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 2, 4, 1, 3, 2, 4].map((width, index) => (
                <View key={index} style={[styles.bar, { width }]} />
              ))}
            </View>
            <Text style={styles.scanHint}>Present this ticket when boarding</Text>
          </View>
        </View>

        <View style={[styles.validityCard, { backgroundColor: booking.boarded_at ? '#ECFDF5' : theme.card, borderColor: booking.boarded_at ? colors.success : theme.border }]}>
          <Ionicons
            name={booking.boarded_at ? 'checkmark-circle' : isValid ? 'shield-checkmark' : 'time-outline'}
            size={28}
            color={booking.boarded_at ? colors.success : isValid ? colors.primary : colors.warning}
          />
          <View style={styles.validityCopy}>
            <Text style={[styles.validityTitle, { color: theme.text }]}>
              {booking.boarded_at ? 'Boarding confirmed' : isValid ? 'Valid ticket' : 'Payment pending'}
            </Text>
            <Text style={[styles.validityBody, { color: theme.textSecondary }]}>
              {booking.boarded_at
                ? `Provider confirmed this passenger at ${new Date(booking.boarded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`
                : isValid
                  ? 'Show this screen to the transport provider when boarding. They will confirm you against their passenger list.'
                  : 'This is not valid for boarding until payment is verified.'}
            </Text>
          </View>
        </View>

        <TouchableOpacity style={styles.bookingsButton} onPress={() => navigation.navigate('TransportBookings')}>
          <Ionicons name="albums-outline" size={19} color={colors.primary} />
          <Text style={styles.bookingsButtonText}>View all bookings</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

const TicketDetail = ({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.detail, wide && styles.detailWide, { backgroundColor: theme.highlightColor }]}> 
      <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>{label}</Text>
      <Text selectable style={[styles.detailValue, { color: theme.text }]}>{value}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: spacing['3xl'] },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'], gap: spacing.md },
  ticket: { borderWidth: 1, borderRadius: borderRadius['2xl'], overflow: 'hidden', borderCurve: 'continuous', boxShadow: '0 18px 42px rgba(15,42,36,0.13)' },
  ticketHeader: { overflow: 'hidden', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.lg },
  headerGlow: { position: 'absolute', width: 150, height: 150, borderRadius: 75, right: -45, top: -70, backgroundColor: 'rgba(16,185,129,0.18)' },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  brand: { color: '#A7F3D0', fontSize: 10, fontWeight: typography.bold, letterSpacing: 1.2 },
  ticketTitle: { color: colors.white, fontSize: typography.lg, fontWeight: typography.bold, marginTop: 2 },
  paidBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing.sm, paddingVertical: 6, borderRadius: borderRadius.full, backgroundColor: 'rgba(255,255,255,0.12)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  paidDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#A7F3D0' },
  paidBadgeText: { color: colors.white, fontSize: 9, fontWeight: typography.bold, letterSpacing: 0.7 },
  routeBlock: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg },
  routePlace: { flex: 1 },
  routePlaceRight: { alignItems: 'flex-end' },
  routeLabel: { fontSize: 9, fontWeight: typography.bold, letterSpacing: 1 },
  routeCode: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: 4 },
  routeTime: { fontSize: typography.sm, marginTop: 3, fontVariant: ['tabular-nums'] },
  routeArrow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing.sm },
  dash: { flex: 1, height: 1, backgroundColor: colors.lightGray },
  divider: { borderTopWidth: 1, borderStyle: 'dashed' },
  notch: { position: 'absolute', top: -12, width: 24, height: 24, borderRadius: 12 },
  notchLeft: { left: -12 },
  notchRight: { right: -12 },
  detailsGrid: { flexDirection: 'row', flexWrap: 'wrap', padding: spacing.lg, gap: spacing.sm },
  detail: { width: '46%', flexGrow: 1, minHeight: 64, borderRadius: 14, padding: spacing.sm, justifyContent: 'center' },
  detailWide: { width: '100%' },
  detailLabel: { fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.6 },
  detailValue: { fontSize: typography.sm, fontWeight: typography.semibold, marginTop: 3 },
  ticketNumberBox: { alignItems: 'center', padding: spacing.lg },
  ticketNumberLabel: { color: colors.primaryDark, fontSize: 10, fontWeight: typography.bold, letterSpacing: 1 },
  ticketNumber: { color: colors.primaryDark, fontSize: typography.xl, fontWeight: typography.bold, letterSpacing: 1.5, marginTop: 4, fontVariant: ['tabular-nums'] },
  barcode: { height: 38, flexDirection: 'row', alignItems: 'stretch', gap: 3, marginTop: spacing.md },
  bar: { backgroundColor: colors.primaryDark },
  scanHint: { color: colors.primary, fontSize: 10, fontWeight: typography.semibold, marginTop: spacing.sm },
  validityCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.lg, borderCurve: 'continuous' },
  validityCopy: { flex: 1 },
  validityTitle: { fontSize: typography.base, fontWeight: typography.bold },
  validityBody: { fontSize: typography.sm, lineHeight: 20, marginTop: 3 },
  bookingsButton: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.primary, borderRadius: borderRadius.lg },
  bookingsButtonText: { color: colors.primary, fontSize: typography.sm, fontWeight: typography.bold },
});
