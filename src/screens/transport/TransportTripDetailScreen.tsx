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
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, shadows, spacing, typography } from '../../theme';
import {
  formatTransportPrice,
  getTransportTrip,
  providerTypeLabel,
  requestTransportBooking,
  TransportTrip,
} from '../../services/transportService';
import { TransportField, TransportHeader, TransportStatusBadge } from './TransportComponents';

export const TransportTripDetailScreen = ({ navigation, route }: any) => {
  const { tripId } = route.params;
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [trip, setTrip] = useState<TransportTrip | null>(null);
  const [seats, setSeats] = useState(1);
  const [pickupNote, setPickupNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      setTrip(await getTransportTrip(tripId));
    } catch (error: any) {
      Alert.alert('Could not load trip', error?.message ?? 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const requestSeat = async () => {
    if (!user || !trip) return;
    if (seats > trip.seats_available) {
      Alert.alert('Not enough seats', `Only ${trip.seats_available} seat(s) are currently available.`);
      return;
    }

    setSubmitting(true);
    try {
      await requestTransportBooking({ trip, studentId: user.id, seatsRequested: seats, pickupNote });
      Alert.alert('Request sent', 'The provider will confirm or decline your request.', [
        { text: 'View my rides', onPress: () => navigation.replace('TransportBookings') },
      ]);
    } catch (error: any) {
      const duplicate = error?.code === '23505';
      Alert.alert(
        duplicate ? 'Already requested' : 'Could not request ride',
        duplicate ? 'You already have an active request for this trip.' : error?.message ?? 'Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !trip) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        <TransportHeader title="Trip details" onBack={() => navigation.goBack()} />
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      </SafeAreaView>
    );
  }

  const departure = new Date(trip.departure_at);
  const canRequest = trip.status === 'open' && trip.seats_available > 0 && trip.provider_id !== user?.id;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader title="Trip details" onBack={() => navigation.goBack()} right={<TransportStatusBadge status={trip.status} />} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.routeCard, { backgroundColor: theme.card, borderColor: theme.border }, shadows.sm]}>
          <View style={styles.routeRow}>
            <View style={styles.routeRail}>
              <View style={styles.routeDot} />
              <View style={styles.routeLine} />
              <Ionicons name="location" size={20} color={colors.error} />
            </View>
            <View style={styles.routeText}>
              <Text style={[styles.routeLabel, { color: theme.textSecondary }]}>FROM</Text>
              <Text style={[styles.place, { color: theme.text }]}>{trip.origin}</Text>
              <Text style={[styles.routeLabel, styles.destinationLabel, { color: theme.textSecondary }]}>TO</Text>
              <Text style={[styles.place, { color: theme.text }]}>{trip.destination}</Text>
            </View>
          </View>
        </View>

        <View style={styles.grid}>
          <Info icon="calendar" label="Departure" value={departure.toLocaleDateString()} />
          <Info icon="time" label="Time" value={departure.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} />
          <Info icon="people" label="Seats left" value={`${trip.seats_available} of ${trip.seats_total}`} />
          <Info icon="cash" label="Per seat" value={formatTransportPrice(trip.price_per_seat)} />
        </View>

        <Section title="Pickup area">
          <Text style={[styles.bodyText, { color: theme.text }]}>{trip.pickup_area}</Text>
        </Section>

        <Section title="Provider and vehicle">
          <View style={styles.providerRow}>
            <View style={styles.providerIcon}><Ionicons name="shield-checkmark" size={24} color={colors.white} /></View>
            <View style={styles.providerCopy}>
              <Text style={[styles.providerName, { color: theme.text }]}>{trip.provider?.display_name ?? 'Verified provider'}</Text>
              <Text style={[styles.providerType, { color: theme.textSecondary }]}>
                {trip.provider ? providerTypeLabel(trip.provider.provider_type) : 'Transport provider'} · Verified
              </Text>
            </View>
          </View>
          {trip.vehicle && (
            <Text style={[styles.vehicleText, { color: theme.textSecondary }]}>
              {trip.vehicle.color} {trip.vehicle.make} {trip.vehicle.model} · {trip.vehicle.registration_number}
            </Text>
          )}
        </Section>

        {trip.notes ? <Section title="Trip notes"><Text style={[styles.bodyText, { color: theme.text }]}>{trip.notes}</Text></Section> : null}

        {canRequest && (
          <View style={[styles.bookingCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.bookingTitle, { color: theme.text }]}>Request seats</Text>
            <View style={styles.counterRow}>
              <TouchableOpacity style={styles.counterBtn} onPress={() => setSeats((value) => Math.max(1, value - 1))}>
                <Ionicons name="remove" size={20} color={colors.primary} />
              </TouchableOpacity>
              <Text style={[styles.counterValue, { color: theme.text }]}>{seats}</Text>
              <TouchableOpacity style={styles.counterBtn} onPress={() => setSeats((value) => Math.min(4, trip.seats_available, value + 1))}>
                <Ionicons name="add" size={20} color={colors.primary} />
              </TouchableOpacity>
            </View>
            <TransportField
              label="Pickup note (optional)"
              value={pickupNote}
              onChangeText={setPickupNote}
              placeholder="Landmark or instructions for the provider"
              multiline
              maxLength={500}
            />
            <TouchableOpacity style={[styles.primaryBtn, submitting && styles.disabled]} onPress={requestSeat} disabled={submitting}>
              {submitting ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryBtnText}>Send request · {formatTransportPrice(Number(trip.price_per_seat) * seats)}</Text>}
            </TouchableOpacity>
            <Text style={[styles.safetyNote, { color: theme.textSecondary }]}>No payment is collected in the app yet. Agree on payment with the provider after confirmation.</Text>
          </View>
        )}

        {trip.provider_id === user?.id && <Text style={[styles.ownTrip, { color: theme.textSecondary }]}>This is your published trip.</Text>}
      </ScrollView>
    </SafeAreaView>
  );
};

const Info = ({ icon, label, value }: { icon: any; label: string; value: string }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Ionicons name={icon} size={20} color={colors.primary} />
      <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: theme.text }]}>{value}</Text>
    </View>
  );
};

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => {
  const { theme } = useTheme();
  return <View style={[styles.section, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>{children}</View>;
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  loader: { marginTop: spacing['3xl'] },
  routeCard: { borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.lg },
  routeRow: { flexDirection: 'row' },
  routeRail: { width: 28, alignItems: 'center' },
  routeDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.success },
  routeLine: { width: 2, height: 50, backgroundColor: colors.lightGray, marginVertical: 3 },
  routeText: { flex: 1, paddingLeft: spacing.sm },
  routeLabel: { fontSize: 10, fontWeight: typography.bold, letterSpacing: 1 },
  destinationLabel: { marginTop: spacing.lg },
  place: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.md },
  infoCard: { width: '48%', flexGrow: 1, borderWidth: 1, borderRadius: borderRadius.md, padding: spacing.md },
  infoLabel: { fontSize: typography.xs, marginTop: spacing.sm },
  infoValue: { fontSize: typography.base, fontWeight: typography.bold, marginTop: 2 },
  section: { borderWidth: 1, borderRadius: borderRadius.lg, padding: spacing.md, marginTop: spacing.md },
  sectionTitle: { fontSize: typography.base, fontWeight: typography.bold, marginBottom: spacing.sm },
  bodyText: { fontSize: typography.sm, lineHeight: 21 },
  providerRow: { flexDirection: 'row', alignItems: 'center' },
  providerIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.success },
  providerCopy: { flex: 1, marginLeft: spacing.sm },
  providerName: { fontSize: typography.base, fontWeight: typography.bold },
  providerType: { fontSize: typography.xs, marginTop: 2 },
  vehicleText: { fontSize: typography.sm, marginTop: spacing.md },
  bookingCard: { borderWidth: 1, borderRadius: borderRadius.lg, padding: spacing.md, marginTop: spacing.lg },
  bookingTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  counterRow: { flexDirection: 'row', alignItems: 'center', marginVertical: spacing.md },
  counterBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryMuted },
  counterValue: { minWidth: 52, textAlign: 'center', fontSize: typography.xl, fontWeight: typography.bold },
  primaryBtn: { minHeight: 52, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  primaryBtnText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  disabled: { opacity: 0.6 },
  safetyNote: { fontSize: typography.xs, lineHeight: 17, textAlign: 'center', marginTop: spacing.sm },
  ownTrip: { textAlign: 'center', marginTop: spacing.lg, fontSize: typography.sm },
});
