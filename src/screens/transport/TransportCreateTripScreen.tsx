import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, gradients, spacing, typography } from '../../theme';
import {
  createTransportTrip,
  formatTransportPrice,
  getProviderTransportRouteFares,
  getTransportProvider,
  TransportRouteFare,
  TransportVehicle,
} from '../../services/transportService';
import { TransportField, TransportHeader } from './TransportComponents';

const initialDeparture = () => {
  const value = new Date();
  value.setDate(value.getDate() + 1);
  value.setHours(8, 0, 0, 0);
  return value;
};

const initialArrival = () => {
  const value = initialDeparture();
  value.setHours(value.getHours() + 2);
  return value;
};

export const TransportCreateTripScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [vehicles, setVehicles] = useState<TransportVehicle[]>([]);
  const [fares, setFares] = useState<TransportRouteFare[]>([]);
  const [selectedFareId, setSelectedFareId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [pickupArea, setPickupArea] = useState('');
  const [price, setPrice] = useState('');
  const [seats, setSeats] = useState('1');
  const [notes, setNotes] = useState('');
  const [departure, setDeparture] = useState(initialDeparture);
  const [arrival, setArrival] = useState(initialArrival);
  const [picker, setPicker] = useState<{ target: 'departure' | 'arrival'; mode: 'date' | 'time' } | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [payoutReady, setPayoutReady] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [provider, providerFares] = await Promise.all([
        getTransportProvider(user.id),
        getProviderTransportRouteFares(user.id),
      ]);
      const activeVehicles = provider?.vehicles?.filter((vehicle) => vehicle.is_active) ?? [];
      setPayoutReady(Boolean(
        provider?.payment_phone && provider?.payout_operator && provider?.payout_name && provider?.payout_verified_at
      ));
      setVehicles(activeVehicles);
      setFares(providerFares.filter((fare) => fare.is_active));
      setVehicleId((current) => current || activeVehicles[0]?.id || '');
    } catch (error) {
      console.error('Could not load transport vehicles:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const chooseFare = (fare: TransportRouteFare) => {
    setSelectedFareId(fare.id);
    setOrigin(fare.pickup_location);
    setPickupArea(fare.pickup_location);
    setDestination(fare.destination);
    setPrice(String(fare.price_per_seat));
  };

  const onDateChange = (_event: DateTimePickerEvent, value?: Date) => {
    if (Platform.OS === 'android') setPicker(null);
    if (!value || !picker) return;
    if (picker.target === 'departure') setDeparture(value);
    else setArrival(value);
  };

  const submit = async () => {
    if (!user) return;
    if (!payoutReady) {
      Alert.alert('Driver payment account required', 'Return to the provider dashboard and verify the mobile money account that will receive student fares.');
      return;
    }
    const priceValue = Number(price);
    const seatCount = Number(seats);
    const selectedVehicle = vehicles.find((vehicle) => vehicle.id === vehicleId);

    if (!selectedVehicle || !origin.trim() || !destination.trim() || !pickupArea.trim() || !price.trim()) {
      Alert.alert('Missing information', 'Select a vehicle and complete the route, pickup and price fields.');
      return;
    }
    if (departure.getTime() <= Date.now()) {
      Alert.alert('Invalid departure', 'Choose a future departure date and time.');
      return;
    }
    if (arrival.getTime() <= departure.getTime()) {
      Alert.alert('Invalid arrival', 'Arrival time must be after the departure time.');
      return;
    }
    if (!Number.isFinite(priceValue) || priceValue < 0) {
      Alert.alert('Invalid price', 'Enter a valid price per seat in Kwacha.');
      return;
    }
    if (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > selectedVehicle.capacity) {
      Alert.alert('Invalid seats', `This vehicle can offer between 1 and ${selectedVehicle.capacity} passenger seats.`);
      return;
    }

    setSubmitting(true);
    try {
      const trip = await createTransportTrip({
        providerId: user.id,
        vehicleId,
        origin,
        destination,
        pickupArea,
        departureAt: departure.toISOString(),
        arrivalAt: arrival.toISOString(),
        pricePerSeat: priceValue,
        seatsTotal: seatCount,
        notes,
      });
      Alert.alert('Bus schedule published', 'Students can now find this bus, select a seat and pay for a ticket.', [
        { text: 'View trip', onPress: () => navigation.replace('TransportTripDetail', { tripId: trip.id }) },
      ]);
    } catch (error: any) {
      Alert.alert('Could not publish trip', error?.message ?? 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader title="Publish a trip" onBack={() => navigation.goBack()} />
      {loading ? <ActivityIndicator size="large" color={colors.primary} style={styles.loader} /> : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <LinearGradient colors={gradients.primary} style={styles.introCard}>
            <View style={styles.introGlow} />
            <View style={styles.introIcon}><Ionicons name="map" size={23} color={colors.primary} /></View>
            <View style={styles.introCopy}>
              <Text style={styles.introEyebrow}>NEW SCHEDULE</Text>
              <Text style={styles.introTitle}>Put your next route on the map</Text>
              <Text style={styles.introBody}>Students will see live times, seats and pricing as soon as you publish.</Text>
            </View>
          </LinearGradient>
          {!payoutReady ? (
            <View style={styles.payoutWarning}>
              <Ionicons name="warning-outline" size={21} color="#B45309" />
              <Text style={styles.payoutWarningText}>A verified driver payout account is required before this trip can be published.</Text>
            </View>
          ) : null}
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Vehicle</Text>
          {vehicles.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.vehicleRow}>
              {vehicles.map((vehicle) => (
                <TouchableOpacity
                  key={vehicle.id}
                  style={[styles.vehicleChip, { backgroundColor: vehicleId === vehicle.id ? colors.primary : theme.card, borderColor: vehicleId === vehicle.id ? colors.primary : theme.border }]}
                  onPress={() => setVehicleId(vehicle.id)}
                >
                  <Ionicons name="car-sport" size={20} color={vehicleId === vehicle.id ? colors.white : colors.primary} />
                  <Text style={[styles.vehicleName, { color: vehicleId === vehicle.id ? colors.white : theme.text }]}>{vehicle.make} {vehicle.model}</Text>
                  <Text style={[styles.vehiclePlate, { color: vehicleId === vehicle.id ? 'rgba(255,255,255,0.75)' : theme.textSecondary }]}>{vehicle.registration_number}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : <Text style={[styles.help, { color: colors.error }]}>No active vehicle is registered on your provider profile.</Text>}

          <View style={styles.routeHeading}>
            <View>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Choose a published fare</Text>
              <Text style={[styles.help, { color: theme.textSecondary }]}>Reuse a route and price, then add this trip's time and seats.</Text>
            </View>
              <TouchableOpacity onPress={() => navigation.navigate('TransportProviderDashboard', { screen: 'TransportFareList' })}>
              <Text style={[styles.manageFaresText, { color: theme.linkColor }]}>Manage fares</Text>
            </TouchableOpacity>
          </View>
          {fares.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fareRow}>
              {fares.map((fare) => {
                const selected = selectedFareId === fare.id;
                return (
                  <TouchableOpacity
                    key={fare.id}
                    style={[styles.fareChip, { backgroundColor: selected ? colors.primary : theme.card, borderColor: selected ? colors.primary : theme.border }]}
                    onPress={() => chooseFare(fare)}
                  >
                    <View style={styles.fareChipTop}>
                      <Ionicons name="git-commit-outline" size={18} color={selected ? '#A7F3D0' : colors.primary} />
                      <Text style={[styles.fareChipPrice, { color: selected ? colors.white : colors.primary }]}>{formatTransportPrice(fare.price_per_seat)}</Text>
                    </View>
                    <Text style={[styles.fareChipRoute, { color: selected ? colors.white : theme.text }]} numberOfLines={1}>{fare.pickup_location}</Text>
                    <Text style={[styles.fareChipDestination, { color: selected ? 'rgba(255,255,255,0.7)' : theme.textSecondary }]} numberOfLines={1}>to {fare.destination}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : (
            <TouchableOpacity style={[styles.emptyFare, { backgroundColor: theme.card, borderColor: theme.border }]} onPress={() => navigation.navigate('TransportProviderDashboard', { screen: 'TransportFareList' })}>
              <View style={styles.emptyFareIcon}><Ionicons name="pricetags-outline" size={21} color={colors.primary} /></View>
              <View style={styles.emptyFareCopy}>
                <Text style={[styles.emptyFareTitle, { color: theme.text }]}>Create your route price list</Text>
                <Text style={[styles.emptyFareBody, { color: theme.textSecondary }]}>Students can compare your pickup-to-destination fares before booking.</Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color={colors.primary} />
            </TouchableOpacity>
          )}

          <Text style={[styles.sectionTitle, { color: theme.text }]}>Route</Text>
          <TransportField label="Origin" value={origin} onChangeText={setOrigin} placeholder="e.g. CBU main campus" />
          <TransportField label="Destination" value={destination} onChangeText={setDestination} placeholder="e.g. Kitwe town centre" />
          <TransportField label="Pickup area" value={pickupArea} onChangeText={setPickupArea} placeholder="A clear public meeting point" />

          <Text style={[styles.sectionTitle, { color: theme.text }]}>Schedule</Text>
          <Text style={[styles.scheduleLabel, { color: theme.textSecondary }]}>Departure date and time</Text>
          <View style={styles.dateRow}>
            <TouchableOpacity style={[styles.dateBtn, { backgroundColor: theme.card, borderColor: theme.border }]} onPress={() => setPicker({ target: 'departure', mode: 'date' })}>
              <Ionicons name="calendar" size={20} color={colors.primary} />
              <Text style={[styles.dateText, { color: theme.text }]}>{departure.toLocaleDateString()}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.dateBtn, { backgroundColor: theme.card, borderColor: theme.border }]} onPress={() => setPicker({ target: 'departure', mode: 'time' })}>
              <Ionicons name="time" size={20} color={colors.primary} />
              <Text style={[styles.dateText, { color: theme.text }]}>{departure.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.scheduleLabel, { color: theme.textSecondary }]}>Expected arrival date and time</Text>
          <View style={styles.dateRow}>
            <TouchableOpacity style={[styles.dateBtn, { backgroundColor: theme.card, borderColor: theme.border }]} onPress={() => setPicker({ target: 'arrival', mode: 'date' })}>
              <Ionicons name="calendar-outline" size={20} color={colors.primary} />
              <Text style={[styles.dateText, { color: theme.text }]}>{arrival.toLocaleDateString()}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.dateBtn, { backgroundColor: theme.card, borderColor: theme.border }]} onPress={() => setPicker({ target: 'arrival', mode: 'time' })}>
              <Ionicons name="time-outline" size={20} color={colors.primary} />
              <Text style={[styles.dateText, { color: theme.text }]}>{arrival.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
            </TouchableOpacity>
          </View>
          {picker && <DateTimePicker value={picker.target === 'departure' ? departure : arrival} mode={picker.mode} minimumDate={new Date()} onChange={onDateChange} />}

          <View style={styles.row}>
            <View style={styles.half}><TransportField label="Price per seat (K)" value={price} onChangeText={setPrice} placeholder="50" keyboardType="decimal-pad" /></View>
            <View style={styles.half}><TransportField label="Seats offered" value={seats} onChangeText={setSeats} placeholder="3" keyboardType="number-pad" /></View>
          </View>
          <TransportField label="Trip notes (optional)" value={notes} onChangeText={setNotes} placeholder="Luggage limits or other useful details" multiline maxLength={1000} />

          <TouchableOpacity style={[styles.publishBtn, (!vehicles.length || !payoutReady || submitting) && styles.disabled]} onPress={submit} disabled={!vehicles.length || !payoutReady || submitting}>
            <LinearGradient colors={gradients.sunrise} style={styles.publishGradient}>
              {submitting ? <ActivityIndicator color={colors.white} /> : (
                <>
                  <Ionicons name="rocket-outline" size={19} color={colors.white} />
                  <Text style={styles.publishText}>Publish bus schedule</Text>
                  <Ionicons name="arrow-forward" size={18} color={colors.white} />
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: spacing['3xl'] },
  form: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  introCard: { overflow: 'hidden', flexDirection: 'row', alignItems: 'center', borderRadius: borderRadius.xl, padding: spacing.lg, marginBottom: spacing.lg, borderCurve: 'continuous' },
  introGlow: { position: 'absolute', width: 130, height: 130, borderRadius: 65, right: -45, top: -65, backgroundColor: 'rgba(16,185,129,0.2)' },
  introIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  introCopy: { flex: 1, marginLeft: spacing.md },
  introEyebrow: { color: '#A7F3D0', fontSize: 9, fontWeight: typography.bold, letterSpacing: 1 },
  introTitle: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold, marginTop: 3 },
  introBody: { color: 'rgba(255,255,255,0.68)', fontSize: 10, lineHeight: 15, marginTop: 3 },
  payoutWarning: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: borderRadius.lg, backgroundColor: '#FEF3C7', marginBottom: spacing.md },
  payoutWarningText: { flex: 1, color: '#92400E', fontSize: typography.xs, lineHeight: 18, fontWeight: typography.semibold },
  sectionTitle: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: spacing.sm, marginBottom: spacing.md, letterSpacing: -0.2 },
  vehicleRow: { gap: spacing.sm, paddingBottom: spacing.sm },
  vehicleChip: { minWidth: 158, borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, borderCurve: 'continuous' },
  vehicleName: { fontSize: typography.sm, fontWeight: typography.bold, marginTop: spacing.sm },
  vehiclePlate: { fontSize: typography.xs, marginTop: 2 },
  help: { fontSize: typography.sm, marginBottom: spacing.md },
  routeHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  manageFaresText: { color: colors.primary, fontSize: typography.xs, fontWeight: typography.bold },
  fareRow: { gap: spacing.sm, paddingBottom: spacing.md },
  fareChip: { width: 174, borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, borderCurve: 'continuous' },
  fareChipTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fareChipPrice: { fontSize: typography.sm, fontWeight: typography.bold },
  fareChipRoute: { fontSize: typography.sm, fontWeight: typography.bold, marginTop: spacing.sm },
  fareChipDestination: { fontSize: typography.xs, marginTop: 2 },
  emptyFare: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, marginBottom: spacing.md, borderCurve: 'continuous' },
  emptyFareIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  emptyFareCopy: { flex: 1 },
  emptyFareTitle: { fontSize: typography.sm, fontWeight: typography.bold },
  emptyFareBody: { fontSize: 10, lineHeight: 15, marginTop: 2 },
  scheduleLabel: { fontSize: typography.xs, fontWeight: typography.semibold, marginBottom: spacing.xs },
  dateRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  dateBtn: { flex: 1, minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: borderRadius.lg },
  dateText: { fontSize: typography.sm, fontWeight: typography.semibold },
  row: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  publishBtn: { minHeight: 56, overflow: 'hidden', borderRadius: borderRadius.lg, backgroundColor: colors.primary, marginTop: spacing.sm, boxShadow: '0 10px 24px rgba(26,60,52,0.22)' },
  publishGradient: { width: '100%', minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  publishText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  disabled: { opacity: 0.55 },
});
