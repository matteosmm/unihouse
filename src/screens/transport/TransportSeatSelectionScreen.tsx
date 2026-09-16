import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, gradients, spacing, typography } from '../../theme';
import {
  formatTransportPrice,
  getTransportBooking,
  getTransportSeatMap,
  getTransportTrip,
  holdTransportSeats,
  initiateTransportPayment,
  TransportBooking,
  TransportBookingSeat,
  TransportPaymentMethod,
  TransportTrip,
  verifyTransportPayment,
} from '../../services/transportService';
import { TransportField, TransportHeader } from './TransportComponents';
import { useCurrentTime } from '../../hooks/useCurrentTime';
import { hasTransportDeparted } from '../../utils/transportSchedule';

const METHODS: { value: TransportPaymentMethod; label: string; color: string }[] = [
  { value: 'airtel', label: 'Airtel Money', color: '#E21B2D' },
  { value: 'mtn', label: 'MTN MoMo', color: '#E3B505' },
  { value: 'zamtel', label: 'Zamtel Kwacha', color: '#0B8F55' },
];

export const TransportSeatSelectionScreen = ({ navigation, route }: any) => {
  const { tripId } = route.params;
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [trip, setTrip] = useState<TransportTrip | null>(null);
  const [seatMap, setSeatMap] = useState<TransportBookingSeat[]>([]);
  const [selectedSeats, setSelectedSeats] = useState<number[]>([]);
  const [passengerName, setPassengerName] = useState(user?.full_name ?? '');
  const [studentNumber, setStudentNumber] = useState('');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [paymentMethod, setPaymentMethod] = useState<TransportPaymentMethod>('airtel');
  const [booking, setBooking] = useState<TransportBooking | null>(null);
  const [sandbox, setSandbox] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const now = useCurrentTime();
  const departed = hasTransportDeparted(trip?.departure_at, now);

  const load = useCallback(async () => {
    try {
      const [nextTrip, nextSeats] = await Promise.all([
        getTransportTrip(tripId),
        getTransportSeatMap(tripId),
      ]);
      setTrip(nextTrip);
      setSeatMap(nextSeats);
      setSelectedSeats((current) => current.filter((seat) =>
        nextSeats.some((candidate) => candidate.seat_number === seat && candidate.status === 'available')
      ));
    } catch (error: any) {
      Alert.alert('Could not load seats', error?.message ?? 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  useEffect(() => {
    if (!booking?.hold_expires_at) return;
    const update = () => setRemainingSeconds(Math.max(
      0,
      Math.floor((new Date(booking.hold_expires_at as string).getTime() - Date.now()) / 1000)
    ));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [booking?.hold_expires_at]);

  const total = useMemo(
    () => Number(trip?.price_per_seat ?? 0) * selectedSeats.length,
    [selectedSeats.length, trip?.price_per_seat]
  );

  const toggleSeat = (seat: TransportBookingSeat) => {
    if (booking || hasTransportDeparted(trip?.departure_at) || seat.status !== 'available') return;
    setSelectedSeats((current) => {
      if (current.includes(seat.seat_number)) return current.filter((value) => value !== seat.seat_number);
      if (current.length >= 4) {
        Alert.alert('Seat limit', 'You can reserve up to 4 seats in one booking.');
        return current;
      }
      return [...current, seat.seat_number].sort((a, b) => a - b);
    });
  };

  const reserveAndPay = async () => {
    if (hasTransportDeparted(trip?.departure_at)) {
      Alert.alert('Booking closed', 'This trip has reached its scheduled departure time. Please choose an upcoming trip.');
      return;
    }
    if (!trip || !selectedSeats.length) {
      Alert.alert('Choose a seat', 'Select at least one available seat.');
      return;
    }
    if (!passengerName.trim() || !studentNumber.trim()) {
      Alert.alert('Passenger details required', 'Enter the passenger name and student ID.');
      return;
    }
    const normalizedPhone = phone.replace(/\s+/g, '');
    if (!/^\+?\d{9,13}$/.test(normalizedPhone)) {
      Alert.alert('Check phone number', 'Enter the mobile money number that will make the payment.');
      return;
    }

    setSubmitting(true);
    try {
      const heldBooking = await holdTransportSeats({
        tripId: trip.id,
        seatNumbers: selectedSeats,
        passengerName,
        studentNumber,
        paymentMethod,
      });
      setBooking(heldBooking);

      const result = await initiateTransportPayment({
        bookingId: heldBooking.id,
        msisdn: normalizedPhone,
        network: paymentMethod,
      });
      setSandbox(Boolean(result.sandbox));

      if (result.status === 'successful') {
        navigation.replace('TransportTicket', { bookingId: heldBooking.id });
        return;
      }

      Alert.alert(
        result.sandbox ? 'Payment test mode' : 'Approve payment',
        result.sandbox
          ? 'The payment service is in sandbox mode, so no real prompt will reach your phone.'
          : result.message ?? 'Approve the mobile money prompt, then check the payment status.'
      );
    } catch (error: any) {
      Alert.alert('Could not reserve seats', error?.message ?? 'Please try again.');
      if (!booking) await load();
    } finally {
      setSubmitting(false);
    }
  };

  const checkPayment = async () => {
    if (!booking) return;
    setSubmitting(true);
    try {
      const result = await verifyTransportPayment(booking.id);
      setSandbox(Boolean(result.sandbox));
      const current = await getTransportBooking(booking.id);
      setBooking(current);
      if (current.payment_status === 'paid' && current.status === 'confirmed') {
        navigation.replace('TransportTicket', { bookingId: booking.id });
      } else if (['refund_pending', 'refunded'].includes(current.payment_status)) {
        Alert.alert('Payment returned for refund', 'Payment arrived after this booking closed. No boarding ticket was issued. Check My bookings for refund status.');
      } else {
        Alert.alert('Payment still processing', 'Approve the prompt on your phone, then check again before the seat hold expires.');
      }
    } catch (error: any) {
      Alert.alert('Could not verify payment', error?.message ?? 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !trip) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <TransportHeader title="Choose seats" onBack={() => navigation.goBack()} />
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader title="Choose seats" onBack={() => navigation.goBack()} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <LinearGradient colors={gradients.primary} style={styles.routeSummary}>
          <View style={styles.routeSummaryTop}>
            <View style={styles.routeBusIcon}><Ionicons name="bus" size={20} color={colors.primary} /></View>
            <Text style={styles.routeProvider}>{trip.provider?.display_name ?? 'Verified provider'}</Text>
            <View style={styles.routeVerified}><Ionicons name="shield-checkmark" size={14} color="#A7F3D0" /><Text style={styles.routeVerifiedText}>Verified</Text></View>
          </View>
          <View style={styles.routePlaces}>
            <Text style={styles.routePlace} numberOfLines={1}>{trip.origin}</Text>
            <View style={styles.routeArrow}><View style={styles.routeLine} /><Ionicons name="arrow-forward" size={16} color="#A7F3D0" /></View>
            <Text style={[styles.routePlace, styles.routePlaceEnd]} numberOfLines={1}>{trip.destination}</Text>
          </View>
          <Text style={styles.routeMeta}>
            {new Date(trip.departure_at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · {new Date(trip.departure_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </LinearGradient>

        <View style={styles.stepper}>
          <Step icon="checkmark" label="Trip" state="done" />
          <View style={styles.stepLine} />
          <Step icon="grid-outline" label="Seats" state="active" />
          <View style={styles.stepLine} />
          <Step icon="card-outline" label="Payment" state="next" />
        </View>

        <View style={styles.headingRow}>
          <View>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Select your seat</Text>
            <Text style={[styles.help, { color: theme.textSecondary }]}>Front of bus</Text>
          </View>
          <View style={styles.legend}>
            <Legend color={colors.primaryMuted} label="Available" />
            <Legend color={colors.primary} label="Selected" />
            <Legend color={colors.error} label="Booked" />
          </View>
        </View>

        <View style={[styles.busShell, { backgroundColor: theme.card, borderColor: theme.border }]}> 
          <View style={styles.busTop}>
            <Ionicons name="bus-outline" size={18} color={colors.primary} />
            <Text style={[styles.busTopText, { color: theme.textSecondary }]}>FRONT OF BUS</Text>
          </View>
          <View style={styles.windshield} />
          <View style={styles.driverRow}>
            <Text style={[styles.driverLabel, { color: theme.textTertiary }]}>DRIVER</Text>
            <View style={styles.driver}><Ionicons name="radio-button-off-outline" size={22} color={theme.textSecondary} /></View>
          </View>
          <View style={styles.seatGrid}>
            {seatMap.map((seat, index) => {
              const selected = selectedSeats.includes(seat.seat_number);
              const unavailable = seat.status !== 'available';
              return (
                <React.Fragment key={seat.seat_number}>
                  <TouchableOpacity
                    style={[
                      styles.seat,
                      {
                        backgroundColor: selected ? colors.primary : unavailable ? colors.error : colors.primaryMuted,
                        borderColor: selected ? colors.primary : unavailable ? colors.error : colors.primary,
                      },
                    ]}
                    onPress={() => toggleSeat(seat)}
                    disabled={departed || unavailable || Boolean(booking)}
                    accessibilityLabel={`Seat ${seat.seat_number}, ${unavailable ? 'unavailable' : selected ? 'selected' : 'available'}`}
                  >
                    <Ionicons name="person" size={16} color={selected || unavailable ? colors.white : colors.primary} />
                    <Text style={[styles.seatNumber, { color: selected || unavailable ? colors.white : colors.primary }]}>
                      {seat.seat_number}
                    </Text>
                  </TouchableOpacity>
                  {index % 4 === 1 ? <View style={styles.aisle} /> : null}
                </React.Fragment>
              );
            })}
          </View>
        </View>

        <Text style={[styles.sectionTitle, { color: theme.text }]}>Passenger details</Text>
        <TransportField label="Student name" value={passengerName} onChangeText={setPassengerName} placeholder="Name shown on ticket" editable={!booking} />
        <TransportField label="Student ID" value={studentNumber} onChangeText={setStudentNumber} placeholder="University student number" editable={!booking} />

        <Text style={[styles.sectionTitle, { color: theme.text }]}>Payment method</Text>
        <View style={styles.methodRow}>
          {METHODS.map((method) => (
            <TouchableOpacity
              key={method.value}
              style={[
                styles.method,
                { backgroundColor: theme.card, borderColor: paymentMethod === method.value ? method.color : theme.border },
              ]}
              onPress={() => setPaymentMethod(method.value)}
              disabled={Boolean(booking)}
            >
              <View style={[styles.methodLogo, { backgroundColor: `${method.color}18` }]}>
                <Ionicons name="phone-portrait-outline" size={18} color={method.color} />
              </View>
              <Text style={[styles.methodLabel, { color: theme.text }]}>{method.label}</Text>
              {paymentMethod === method.value && <Ionicons name="checkmark-circle" size={18} color={method.color} />}
            </TouchableOpacity>
          ))}
        </View>
        <TransportField label="Mobile money number" value={phone} onChangeText={setPhone} placeholder="097 000 0000" keyboardType="phone-pad" editable={!booking} />

        {booking ? (
          <View style={[styles.holdCard, { backgroundColor: sandbox ? '#FEF3C7' : colors.primaryMuted }]}>
            <Ionicons name={sandbox ? 'warning-outline' : 'time-outline'} size={22} color={sandbox ? '#B45309' : colors.primary} />
            <View style={styles.holdCopy}>
              <Text style={[styles.holdTitle, { color: sandbox ? '#92400E' : colors.primaryDark }]}>
                {sandbox ? 'Payment service is in test mode' : 'Seats held for payment'}
              </Text>
              <Text style={[styles.holdBody, { color: sandbox ? '#92400E' : colors.primaryDark }]}>
                {remainingSeconds > 0
                  ? `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, '0')} remaining`
                  : 'This hold has expired'}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={[styles.totalCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View>
            <Text style={[styles.totalLabel, { color: theme.textSecondary }]}>Total · {selectedSeats.length} seat(s)</Text>
            <Text style={[styles.seatList, { color: theme.textSecondary }]}>
              {selectedSeats.length ? `Seats ${selectedSeats.join(', ')}` : 'No seats selected'}
            </Text>
          </View>
          <Text style={[styles.total, { color: theme.linkColor }]}>{formatTransportPrice(total)}</Text>
        </View>

        {departed && <Text style={[styles.secureNote, { color: theme.text }]}>Booking closed: the scheduled departure time has passed. You can still check an existing payment below.</Text>}
        <TouchableOpacity
          style={[styles.payButton, (submitting || (!booking && (departed || !selectedSeats.length))) && styles.disabled]}
          onPress={booking ? checkPayment : reserveAndPay}
          disabled={submitting || (!booking && (departed || !selectedSeats.length))}
        >
          <LinearGradient colors={gradients.sunrise} style={styles.payButtonGradient}>
            {submitting ? <ActivityIndicator color={colors.white} /> : (
              <>
                <Ionicons name={booking ? 'refresh' : 'lock-closed'} size={18} color={colors.white} />
                <Text style={styles.payButtonText}>{booking ? 'Check payment status' : `Reserve & pay ${formatTransportPrice(total)}`}</Text>
                <Ionicons name="arrow-forward" size={18} color={colors.white} />
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
        <Text style={[styles.secureNote, { color: theme.textSecondary }]}>
          Your seats are held for up to 10 minutes, or until scheduled departure, whichever comes first. The full fare belongs to the driver. Payment confirmation and transfer to the driver's wallet are tracked separately. UniHouse takes no transport share.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
};

const Legend = ({ color, label }: { color: string; label: string }) => {
  const { theme } = useTheme();
  return (
    <View style={styles.legendItem}><View style={[styles.legendDot, { backgroundColor: color }]} /><Text style={[styles.legendText, { color: theme.textSecondary }]}>{label}</Text></View>
  );
};

const Step = ({ icon, label, state }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; state: 'done' | 'active' | 'next' }) => {
  const { theme } = useTheme();
  return (
    <View style={styles.step}>
      <View style={[styles.stepIcon, state !== 'next' && styles.stepIconActive, state === 'done' && styles.stepIconDone]}>
        <Ionicons name={icon} size={14} color={state === 'next' ? theme.textSecondary : colors.white} />
      </View>
      <Text style={[styles.stepLabel, { color: state === 'next' ? theme.textSecondary : theme.linkColor }]}>{label}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: spacing['3xl'] },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'], gap: spacing.md },
  routeSummary: { overflow: 'hidden', borderRadius: borderRadius.xl, padding: spacing.lg, borderCurve: 'continuous', boxShadow: '0 12px 30px rgba(15,42,36,0.18)' },
  routeSummaryTop: { flexDirection: 'row', alignItems: 'center' },
  routeBusIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  routeProvider: { flex: 1, color: colors.white, fontSize: typography.sm, fontWeight: typography.bold, marginLeft: spacing.sm },
  routeVerified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  routeVerifiedText: { color: '#A7F3D0', fontSize: 10, fontWeight: typography.bold },
  routePlaces: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg },
  routePlace: { width: '35%', color: colors.white, fontSize: typography.lg, fontWeight: typography.bold },
  routePlaceEnd: { textAlign: 'right' },
  routeArrow: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm },
  routeLine: { flex: 1, height: 1, backgroundColor: 'rgba(167,243,208,0.45)' },
  routeMeta: { color: 'rgba(255,255,255,0.72)', fontSize: typography.xs, marginTop: spacing.sm },
  stepper: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', paddingVertical: spacing.sm },
  step: { alignItems: 'center', width: 58 },
  stepIcon: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E2E8F0' },
  stepIconActive: { backgroundColor: colors.primary },
  stepIconDone: { backgroundColor: colors.success },
  stepLabel: { color: colors.gray, fontSize: 10, fontWeight: typography.semibold, marginTop: 5 },
  stepLabelActive: { color: colors.primary },
  stepLine: { width: 36, height: 2, backgroundColor: '#D7E5E1', marginTop: 13 },
  headingRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'flex-end', justifyContent: 'space-between' },
  sectionTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  help: { fontSize: typography.xs, marginTop: 2 },
  legend: { gap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  legendText: { color: colors.gray, fontSize: 10 },
  busShell: { borderWidth: 1, borderRadius: 32, padding: spacing.lg, borderCurve: 'continuous', boxShadow: '0 8px 28px rgba(15,42,36,0.06)' },
  busTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  busTopText: { fontSize: 9, fontWeight: typography.bold, letterSpacing: 1.1 },
  windshield: { alignSelf: 'center', width: '68%', height: 7, borderRadius: borderRadius.full, backgroundColor: '#D8E8E3', marginTop: spacing.sm },
  driverRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: spacing.sm, paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.lightGray },
  driverLabel: { fontSize: 9, fontWeight: typography.bold, letterSpacing: 0.8 },
  driver: { width: 48, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.lightGray },
  seatGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingTop: spacing.lg, rowGap: spacing.sm },
  seat: { width: '21%', marginHorizontal: '1%', minHeight: 54, borderWidth: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderCurve: 'continuous' },
  aisle: { width: '8%' },
  seatNumber: { fontSize: 11, fontWeight: typography.bold, marginTop: 2, fontVariant: ['tabular-nums'] },
  methodRow: { gap: spacing.sm },
  method: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: borderRadius.lg, paddingHorizontal: spacing.sm },
  methodLogo: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  methodLabel: { flex: 1, fontSize: typography.sm, fontWeight: typography.semibold },
  holdCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: borderRadius.md, padding: spacing.md },
  holdCopy: { flex: 1 },
  holdTitle: { fontSize: typography.sm, fontWeight: typography.bold },
  holdBody: { fontSize: typography.xs, marginTop: 2, fontVariant: ['tabular-nums'] },
  totalCard: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.lg, borderCurve: 'continuous' },
  totalLabel: { fontSize: typography.sm },
  seatList: { fontSize: typography.xs, marginTop: 3 },
  total: { color: colors.primary, fontSize: typography['2xl'], fontWeight: typography.bold },
  payButton: { minHeight: 56, overflow: 'hidden', borderRadius: borderRadius.lg, backgroundColor: colors.primary, boxShadow: '0 10px 24px rgba(26,60,52,0.22)' },
  payButtonGradient: { width: '100%', minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  payButtonText: { flexShrink: 1, textAlign: 'center', paddingVertical: spacing.sm, color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  secureNote: { textAlign: 'center', fontSize: typography.xs, lineHeight: 18 },
  disabled: { opacity: 0.55 },
});
