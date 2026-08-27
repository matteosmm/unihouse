import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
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
  cancelTransportTrip,
  getBookingsForProvider,
  getProviderTransportTrips,
  getTransportProvider,
  TransportBooking,
  TransportProvider,
  TransportTrip,
  updateTransportBookingStatus,
} from '../../services/transportService';
import { TransportEmpty, TransportHeader, TransportStatusBadge, TransportTripCard } from './TransportComponents';

export const TransportProviderDashboardScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [provider, setProvider] = useState<TransportProvider | null>(null);
  const [trips, setTrips] = useState<TransportTrip[]>([]);
  const [bookings, setBookings] = useState<TransportBooking[]>([]);
  const [tab, setTab] = useState<'trips' | 'requests'>('trips');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const nextProvider = await getTransportProvider(user.id);
      setProvider(nextProvider);
      if (nextProvider?.status === 'verified') {
        const [nextTrips, nextBookings] = await Promise.all([
          getProviderTransportTrips(user.id),
          getBookingsForProvider(user.id),
        ]);
        setTrips(nextTrips);
        setBookings(nextBookings);
      }
    } catch (error) {
      console.error('Could not load transport provider dashboard:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const pendingCount = useMemo(() => bookings.filter((booking) => booking.status === 'pending').length, [bookings]);
  const confirmedSeats = useMemo(() => bookings.filter((booking) => booking.status === 'confirmed').reduce((sum, booking) => sum + booking.seats_requested, 0), [bookings]);

  const respond = async (booking: TransportBooking, status: 'confirmed' | 'declined') => {
    try {
      await updateTransportBookingStatus(booking, status);
      await load();
    } catch (error: any) {
      Alert.alert('Could not update request', error?.message ?? 'Please try again.');
    }
  };

  const cancelTrip = (trip: TransportTrip) => {
    Alert.alert('Cancel this trip?', 'Students with bookings will see that the trip was cancelled.', [
      { text: 'Keep trip', style: 'cancel' },
      { text: 'Cancel trip', style: 'destructive', onPress: async () => {
        try { await cancelTransportTrip(trip.id); await load(); }
        catch (error: any) { Alert.alert('Could not cancel trip', error?.message ?? 'Please try again.'); }
      } },
    ]);
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <TransportHeader title="Transport provider" onBack={() => navigation.goBack()} />
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      </SafeAreaView>
    );
  }

  if (!provider || provider.status !== 'verified') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <TransportHeader title="Transport provider" onBack={() => navigation.goBack()} />
        <View style={styles.gate}>
          <TransportEmpty icon="shield-outline" title="Verification required" body="Submit your provider and vehicle details, then wait for staff approval before publishing trips." />
          <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.replace('TransportProviderApplication')}>
            <Text style={styles.primaryBtnText}>{provider ? 'View application' : 'Apply to become a provider'}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader
        title="Transport provider"
        onBack={() => navigation.goBack()}
        right={<TouchableOpacity onPress={() => navigation.navigate('TransportCreateTrip')}><Ionicons name="add-circle" size={28} color={colors.primary} /></TouchableOpacity>}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
      >
        <LinearGradient colors={gradients.primary} style={styles.hero}>
          <View>
            <Text style={styles.heroEyebrow}>VERIFIED PROVIDER</Text>
            <Text style={styles.heroTitle}>{provider.display_name}</Text>
          </View>
          <Ionicons name="shield-checkmark" size={38} color="#A7F3D0" />
        </LinearGradient>

        <View style={styles.stats}>
          <Stat label="Trips" value={trips.length} />
          <Stat label="Pending" value={pendingCount} />
          <Stat label="Confirmed seats" value={confirmedSeats} />
        </View>

        <TouchableOpacity style={styles.createBtn} onPress={() => navigation.navigate('TransportCreateTrip')}>
          <Ionicons name="add" size={22} color={colors.white} />
          <Text style={styles.createBtnText}>Publish a trip</Text>
        </TouchableOpacity>

        <View style={[styles.tabs, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {(['trips', 'requests'] as const).map((value) => (
            <TouchableOpacity key={value} style={[styles.tab, tab === value && styles.tabActive]} onPress={() => setTab(value)}>
              <Text style={[styles.tabText, { color: tab === value ? colors.white : theme.textSecondary }]}>{value === 'trips' ? 'My trips' : `Requests (${pendingCount})`}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {tab === 'trips' ? (
          trips.length ? trips.map((trip) => (
            <View key={trip.id}>
              <TransportTripCard trip={trip} onPress={() => navigation.navigate('TransportTripDetail', { tripId: trip.id })} />
              {trip.status !== 'cancelled' && trip.status !== 'completed' && (
                <TouchableOpacity style={styles.cancelTripBtn} onPress={() => cancelTrip(trip)}><Text style={styles.cancelTripText}>Cancel trip</Text></TouchableOpacity>
              )}
            </View>
          )) : <TransportEmpty icon="map-outline" title="No published trips" body="Publish your first route and students will be able to request seats." />
        ) : (
          bookings.length ? bookings.map((booking) => <BookingRequest key={booking.id} booking={booking} onRespond={respond} />) : <TransportEmpty icon="people-outline" title="No seat requests" body="Requests from students will appear here." />
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const Stat = ({ label, value }: { label: string; value: number }) => {
  const { theme } = useTheme();
  return <View style={[styles.stat, { backgroundColor: theme.card, borderColor: theme.border }]}><Text style={[styles.statValue, { color: theme.text }]}>{value}</Text><Text style={[styles.statLabel, { color: theme.textSecondary }]}>{label}</Text></View>;
};

const BookingRequest = ({ booking, onRespond }: { booking: TransportBooking; onRespond: (booking: TransportBooking, status: 'confirmed' | 'declined') => void }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.requestCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.requestTop}>
        <View style={styles.studentIcon}><Ionicons name="person" size={20} color={colors.white} /></View>
        <View style={styles.requestCopy}>
          <Text style={[styles.studentName, { color: theme.text }]}>{booking.student?.full_name ?? 'Student'}</Text>
          <Text style={[styles.requestRoute, { color: theme.textSecondary }]}>{booking.trip?.origin} → {booking.trip?.destination} · {booking.seats_requested} seat(s)</Text>
        </View>
        <TransportStatusBadge status={booking.status} />
      </View>
      {booking.pickup_note ? <Text style={[styles.pickupNote, { color: theme.textSecondary }]}>“{booking.pickup_note}”</Text> : null}
      {booking.status === 'confirmed' && booking.student?.phone ? <Text style={[styles.phone, { color: colors.primary }]}>Contact: {booking.student.phone}</Text> : null}
      {booking.status === 'pending' && (
        <View style={styles.requestActions}>
          <TouchableOpacity style={[styles.responseBtn, styles.declineBtn]} onPress={() => onRespond(booking, 'declined')}><Text style={styles.declineText}>Decline</Text></TouchableOpacity>
          <TouchableOpacity style={[styles.responseBtn, styles.acceptBtn]} onPress={() => onRespond(booking, 'confirmed')}><Text style={styles.acceptText}>Confirm seats</Text></TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: spacing['3xl'] },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  hero: { borderRadius: borderRadius.xl, padding: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroEyebrow: { color: '#A7F3D0', fontSize: typography.xs, fontWeight: typography.bold, letterSpacing: 1 },
  heroTitle: { color: colors.white, fontSize: typography.xl, fontWeight: typography.bold, marginTop: spacing.xs },
  stats: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  stat: { flex: 1, borderWidth: 1, borderRadius: borderRadius.md, padding: spacing.md, alignItems: 'center' },
  statValue: { fontSize: typography.xl, fontWeight: typography.bold },
  statLabel: { fontSize: 10, textAlign: 'center', marginTop: 2 },
  createBtn: { flexDirection: 'row', gap: spacing.sm, minHeight: 50, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, marginTop: spacing.md },
  createBtnText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  tabs: { flexDirection: 'row', borderWidth: 1, borderRadius: borderRadius.full, padding: 4, marginVertical: spacing.lg },
  tab: { flex: 1, paddingVertical: spacing.sm, borderRadius: borderRadius.full, alignItems: 'center' },
  tabActive: { backgroundColor: colors.primary },
  tabText: { fontSize: typography.sm, fontWeight: typography.semibold },
  cancelTripBtn: { alignSelf: 'flex-end', marginTop: -8, marginBottom: spacing.md, padding: spacing.sm },
  cancelTripText: { color: colors.error, fontSize: typography.sm, fontWeight: typography.semibold },
  gate: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  primaryBtn: { minHeight: 50, paddingHorizontal: spacing.lg, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  primaryBtnText: { color: colors.white, fontWeight: typography.bold },
  requestCard: { borderWidth: 1, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.md },
  requestTop: { flexDirection: 'row', alignItems: 'center' },
  studentIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secondary },
  requestCopy: { flex: 1, marginHorizontal: spacing.sm },
  studentName: { fontSize: typography.base, fontWeight: typography.bold },
  requestRoute: { fontSize: typography.xs, marginTop: 2 },
  pickupNote: { fontSize: typography.sm, fontStyle: 'italic', marginTop: spacing.md },
  phone: { fontSize: typography.sm, fontWeight: typography.semibold, marginTop: spacing.sm },
  requestActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  responseBtn: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm, borderRadius: borderRadius.md },
  declineBtn: { borderWidth: 1, borderColor: colors.error },
  declineText: { color: colors.error, fontWeight: typography.semibold },
  acceptBtn: { backgroundColor: colors.primary },
  acceptText: { color: colors.white, fontWeight: typography.semibold },
});
