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
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, spacing, typography } from '../../theme';
import {
  createTransportTrip,
  getTransportProvider,
  TransportVehicle,
} from '../../services/transportService';
import { TransportField, TransportHeader } from './TransportComponents';

const initialDeparture = () => {
  const value = new Date();
  value.setDate(value.getDate() + 1);
  value.setHours(8, 0, 0, 0);
  return value;
};

export const TransportCreateTripScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [vehicles, setVehicles] = useState<TransportVehicle[]>([]);
  const [vehicleId, setVehicleId] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [pickupArea, setPickupArea] = useState('');
  const [price, setPrice] = useState('');
  const [seats, setSeats] = useState('1');
  const [notes, setNotes] = useState('');
  const [departure, setDeparture] = useState(initialDeparture);
  const [pickerMode, setPickerMode] = useState<'date' | 'time' | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const provider = await getTransportProvider(user.id);
      const activeVehicles = provider?.vehicles?.filter((vehicle) => vehicle.is_active) ?? [];
      setVehicles(activeVehicles);
      setVehicleId((current) => current || activeVehicles[0]?.id || '');
    } catch (error) {
      console.error('Could not load transport vehicles:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const onDateChange = (_event: DateTimePickerEvent, value?: Date) => {
    if (Platform.OS === 'android') setPickerMode(null);
    if (value) setDeparture(value);
  };

  const submit = async () => {
    if (!user) return;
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
        pricePerSeat: priceValue,
        seatsTotal: seatCount,
        notes,
      });
      Alert.alert('Trip published', 'Students can now find this trip and request seats.', [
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
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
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

          <Text style={[styles.sectionTitle, { color: theme.text }]}>Route</Text>
          <TransportField label="Origin" value={origin} onChangeText={setOrigin} placeholder="e.g. CBU main campus" />
          <TransportField label="Destination" value={destination} onChangeText={setDestination} placeholder="e.g. Kitwe town centre" />
          <TransportField label="Pickup area" value={pickupArea} onChangeText={setPickupArea} placeholder="A clear public meeting point" />

          <Text style={[styles.sectionTitle, { color: theme.text }]}>Departure</Text>
          <View style={styles.dateRow}>
            <TouchableOpacity style={[styles.dateBtn, { backgroundColor: theme.card, borderColor: theme.border }]} onPress={() => setPickerMode('date')}>
              <Ionicons name="calendar" size={20} color={colors.primary} />
              <Text style={[styles.dateText, { color: theme.text }]}>{departure.toLocaleDateString()}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.dateBtn, { backgroundColor: theme.card, borderColor: theme.border }]} onPress={() => setPickerMode('time')}>
              <Ionicons name="time" size={20} color={colors.primary} />
              <Text style={[styles.dateText, { color: theme.text }]}>{departure.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
            </TouchableOpacity>
          </View>
          {pickerMode && <DateTimePicker value={departure} mode={pickerMode} minimumDate={new Date()} onChange={onDateChange} />}

          <View style={styles.row}>
            <View style={styles.half}><TransportField label="Price per seat (K)" value={price} onChangeText={setPrice} placeholder="50" keyboardType="decimal-pad" /></View>
            <View style={styles.half}><TransportField label="Seats offered" value={seats} onChangeText={setSeats} placeholder="3" keyboardType="number-pad" /></View>
          </View>
          <TransportField label="Trip notes (optional)" value={notes} onChangeText={setNotes} placeholder="Luggage limits or other useful details" multiline maxLength={1000} />

          <TouchableOpacity style={[styles.publishBtn, (!vehicles.length || submitting) && styles.disabled]} onPress={submit} disabled={!vehicles.length || submitting}>
            {submitting ? <ActivityIndicator color={colors.white} /> : <Text style={styles.publishText}>Publish trip</Text>}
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
  sectionTitle: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: spacing.sm, marginBottom: spacing.md },
  vehicleRow: { gap: spacing.sm, paddingBottom: spacing.sm },
  vehicleChip: { minWidth: 150, borderWidth: 1, borderRadius: borderRadius.md, padding: spacing.md },
  vehicleName: { fontSize: typography.sm, fontWeight: typography.bold, marginTop: spacing.sm },
  vehiclePlate: { fontSize: typography.xs, marginTop: 2 },
  help: { fontSize: typography.sm, marginBottom: spacing.md },
  dateRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  dateBtn: { flex: 1, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: borderRadius.md },
  dateText: { fontSize: typography.sm, fontWeight: typography.semibold },
  row: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  publishBtn: { minHeight: 52, borderRadius: borderRadius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  publishText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  disabled: { opacity: 0.55 },
});
