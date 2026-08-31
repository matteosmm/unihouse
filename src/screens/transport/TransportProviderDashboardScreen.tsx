import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { supabase } from '../../config/supabase';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { AssistantFloatingButton } from '../../components/AssistantFloatingButton';
import { borderRadius, colors, gradients, spacing, typography } from '../../theme';
import {
  cancelTransportTrip,
  confirmTransportBoarding,
  formatTransportNgwee,
  getBookingsForProvider,
  getProviderTransportTrips,
  getTransportProvider,
  TransportBooking,
  TransportProvider,
  TransportTrip,
} from '../../services/transportService';
import { TransportEmpty, TransportHeader, TransportStatusBadge, TransportTripCard } from './TransportComponents';

type ProviderTab = 'schedules' | 'manifest';

export const TransportProviderDashboardScreen = ({ navigation }: any) => {
  const { user, signOut } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [provider, setProvider] = useState<TransportProvider | null>(null);
  const [trips, setTrips] = useState<TransportTrip[]>([]);
  const [bookings, setBookings] = useState<TransportBooking[]>([]);
  const [tab, setTab] = useState<ProviderTab>('schedules');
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

  useEffect(() => {
    if (!user?.id || provider?.status !== 'verified') return;

    const channel = supabase
      .channel(`transport-provider-bookings-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transport_bookings' },
        () => { void load(); }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load, provider?.status, user?.id]);

  const paidBookings = useMemo(
    () => bookings.filter((booking) => booking.status === 'confirmed' && booking.payment_status === 'paid'),
    [bookings]
  );
  const upcomingTrips = useMemo(
    () => trips.filter((trip) => !['cancelled', 'completed'].includes(trip.status) && new Date(trip.departure_at).getTime() > Date.now()),
    [trips]
  );
  const boardedCount = useMemo(() => paidBookings.filter((booking) => booking.boarded_at).length, [paidBookings]);

  const cancelTrip = (trip: TransportTrip) => {
    Alert.alert('Cancel this schedule?', 'Passenger bookings will be cancelled and their seats released.', [
      { text: 'Keep schedule', style: 'cancel' },
      {
        text: 'Cancel schedule',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelTransportTrip(trip.id);
            await load();
          } catch (error: any) {
            Alert.alert('Could not cancel schedule', error?.message ?? 'Please try again.');
          }
        },
      },
    ]);
  };

  const confirmBoarding = async (booking: TransportBooking) => {
    try {
      await confirmTransportBoarding(booking.id);
      await load();
    } catch (error: any) {
      Alert.alert('Could not confirm passenger', error?.message ?? 'Please try again.');
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <TransportHeader title="Provider dashboard" onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined} />
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      </SafeAreaView>
    );
  }

  if (!provider || provider.status !== 'verified') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <TransportHeader
          title="Provider account"
          onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
          right={
            <View style={styles.headerActions}>
              {user?.role === 'transport_provider' && <TouchableOpacity onPress={signOut}><Ionicons name="log-out-outline" size={24} color={colors.error} /></TouchableOpacity>}
            </View>
          }
        />
        <View style={styles.gate}>
          <TransportEmpty
            icon="shield-outline"
            title={provider ? `Application ${provider.status}` : 'Complete provider registration'}
            body="Register your operator and vehicle details. UniHouse verifies the account before its buses appear to students."
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.navigate('TransportProviderApplication')}>
            <Text style={styles.primaryBtnText}>{provider ? 'View application' : 'Register provider account'}</Text>
          </TouchableOpacity>
        </View>
        <AssistantFloatingButton onPress={() => navigation.navigate('UniHouseAssistant')} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader
        title="Provider dashboard"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        right={
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={() => navigation.navigate('TransportCreateTrip')}><Ionicons name="add-circle" size={28} color={colors.primary} /></TouchableOpacity>
            {user?.role === 'transport_provider' && <TouchableOpacity onPress={signOut}><Ionicons name="log-out-outline" size={24} color={colors.error} /></TouchableOpacity>}
          </View>
        }
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
      >
        <LinearGradient colors={gradients.primary} style={styles.hero}>
          <View style={styles.heroGlow} />
          <View style={styles.heroIdentity}>
            <View style={styles.providerLogo}><Ionicons name="bus" size={25} color={colors.primary} /></View>
            <View style={styles.heroCopy}>
              <View style={styles.verifiedProviderLabel}>
                <Ionicons name="shield-checkmark" size={13} color="#A7F3D0" />
                <Text style={styles.heroEyebrow}>VERIFIED PROVIDER</Text>
              </View>
              <Text style={styles.heroTitle}>{provider.display_name}</Text>
              <Text style={styles.heroMeta}>{provider.vehicles?.length ?? 0} registered vehicle(s)</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.heroAdd} onPress={() => navigation.navigate('TransportCreateTrip')}>
            <Ionicons name="add" size={20} color={colors.white} />
          </TouchableOpacity>
        </LinearGradient>

        <View style={styles.stats}>
          <Stat icon="calendar-clear-outline" label="Upcoming" value={upcomingTrips.length} tint="#E0F2FE" iconColor="#0369A1" />
          <Stat icon="people-outline" label="Passengers" value={paidBookings.length} tint="#FEF3C7" iconColor="#B45309" />
          <Stat icon="checkmark-done-outline" label="Boarded" value={boardedCount} tint="#DCFCE7" iconColor="#15803D" />
        </View>

        <View style={styles.manageRow}>
          <TouchableOpacity style={styles.createBtn} onPress={() => navigation.navigate('TransportCreateTrip')}>
            <LinearGradient colors={gradients.sunrise} style={styles.createBtnGradient}>
              <View style={styles.createBtnIcon}><Ionicons name="add" size={20} color={colors.primary} /></View>
              <View style={styles.manageCopy}>
                <Text style={styles.manageEyebrow}>SCHEDULES</Text>
                <Text style={styles.createBtnText}>Publish trip</Text>
              </View>
              <Ionicons name="arrow-forward" size={18} color={colors.white} />
            </LinearGradient>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.faresBtn, { backgroundColor: theme.card, borderColor: theme.border }]} onPress={() => navigation.navigate('TransportFareList')}>
            <View style={styles.faresIcon}><Ionicons name="pricetags-outline" size={20} color={colors.primary} /></View>
            <View style={styles.manageCopy}>
              <Text style={[styles.faresEyebrow, { color: theme.textSecondary }]}>PRICING</Text>
              <Text style={[styles.faresText, { color: theme.text }]}>Route fares</Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={theme.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={[styles.tabs, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {(['schedules', 'manifest'] as ProviderTab[]).map((value) => (
            <TouchableOpacity key={value} style={[styles.tab, tab === value && styles.tabActive]} onPress={() => setTab(value)}>
              <Text style={[styles.tabText, { color: tab === value ? colors.white : theme.textSecondary }]}>
                {value === 'schedules' ? 'Bus schedules' : `Passenger list (${paidBookings.length})`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {tab === 'schedules' ? (
          trips.length ? trips.map((trip) => (
            <View key={trip.id}>
              <TransportTripCard trip={trip} onPress={() => navigation.navigate('TransportTripDetail', { tripId: trip.id })} />
              {!['cancelled', 'completed'].includes(trip.status) && (
                <TouchableOpacity style={styles.cancelTripBtn} onPress={() => cancelTrip(trip)}>
                  <Text style={styles.cancelTripText}>Cancel schedule</Text>
                </TouchableOpacity>
              )}
            </View>
          )) : <TransportEmpty icon="map-outline" title="No bus schedules" body="Publish a route, travel date, departure and arrival time for students to discover." />
        ) : (
          paidBookings.length
            ? paidBookings.map((booking) => (
                <ManifestRow key={booking.id} booking={booking} onConfirm={confirmBoarding} />
              ))
            : <TransportEmpty icon="people-outline" title="No paid passengers" body="Paid students appear here automatically with their ticket and seat number." />
        )}
      </ScrollView>
      <AssistantFloatingButton onPress={() => navigation.navigate('UniHouseAssistant')} />
    </SafeAreaView>
  );
};

const Stat = ({ icon, label, value, tint, iconColor }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; value: number; tint: string; iconColor: string }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={[styles.statIcon, { backgroundColor: tint }]}><Ionicons name={icon} size={17} color={iconColor} /></View>
      <Text style={[styles.statValue, { color: theme.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{label}</Text>
    </View>
  );
};

const ManifestRow = ({ booking, onConfirm }: { booking: TransportBooking; onConfirm: (booking: TransportBooking) => void }) => {
  const { theme } = useTheme();
  const seatNumbers = (booking.seats ?? []).map((seat) => seat.seat_number).sort((a, b) => a - b);
  const departure = booking.trip ? new Date(booking.trip.departure_at) : null;
  return (
    <View style={[styles.manifestCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.manifestTop}>
        <View style={styles.studentIcon}><Text style={styles.studentInitial}>{(booking.passenger_name ?? booking.student?.full_name ?? 'S').charAt(0).toUpperCase()}</Text></View>
        <View style={styles.manifestCopy}>
          <Text style={[styles.studentName, { color: theme.text }]}>{booking.passenger_name ?? booking.student?.full_name ?? 'Student'}</Text>
          <Text style={[styles.manifestMeta, { color: theme.textSecondary }]}>
            Student ID: {booking.student_number ?? '—'} · Seat {seatNumbers.join(', ') || '—'}
          </Text>
        </View>
        <TransportStatusBadge status={booking.status} />
      </View>
      <View style={styles.manifestDetails}>
        <Text style={[styles.manifestRoute, { color: theme.text }]}>{booking.trip?.origin} → {booking.trip?.destination}</Text>
        <Text style={[styles.manifestMeta, { color: theme.textSecondary }]}>
          {departure ? `${departure.toLocaleDateString()} · ${departure.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Schedule unavailable'}
        </Text>
        <Text selectable style={[styles.manifestMeta, { color: theme.textSecondary }]}>Ticket: {booking.ticket_number}</Text>
        <Text style={styles.paidText}>Paid {formatTransportNgwee(booking.amount_ngwee)}</Text>
      </View>
      {booking.boarded_at ? (
        <View style={styles.boardedBox}>
          <Ionicons name="checkmark-circle" size={19} color={colors.success} />
          <Text style={styles.boardedText}>On passenger list · boarded {new Date(booking.boarded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
        </View>
      ) : (
        <TouchableOpacity style={styles.confirmBtn} onPress={() => onConfirm(booking)}>
          <Ionicons name="checkmark-circle-outline" size={19} color={colors.white} />
          <Text style={styles.confirmBtnText}>Confirm passenger on list</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: spacing['3xl'] },
  content: { padding: spacing.lg, paddingBottom: 120 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hero: { overflow: 'hidden', borderRadius: borderRadius['2xl'], padding: spacing.lg, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderCurve: 'continuous', boxShadow: '0 16px 36px rgba(15,42,36,0.18)' },
  heroGlow: { position: 'absolute', width: 150, height: 150, borderRadius: 75, right: -45, top: -65, backgroundColor: 'rgba(16,185,129,0.2)' },
  heroIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  providerLogo: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  heroCopy: { flex: 1, marginLeft: spacing.md },
  verifiedProviderLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroEyebrow: { color: '#A7F3D0', fontSize: typography.xs, fontWeight: typography.bold, letterSpacing: 1 },
  heroTitle: { color: colors.white, fontSize: typography.xl, fontWeight: typography.bold, marginTop: spacing.xs },
  heroMeta: { color: 'rgba(255,255,255,0.72)', fontSize: typography.xs, marginTop: 4 },
  heroAdd: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.13)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  stats: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  stat: { flex: 1, minHeight: 116, borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.sm, alignItems: 'center', justifyContent: 'center', borderCurve: 'continuous' },
  statIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 5 },
  statValue: { fontSize: typography.xl, fontWeight: typography.bold, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 10, textAlign: 'center', marginTop: 2 },
  manageRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  createBtn: { flex: 1, minHeight: 70, overflow: 'hidden', borderRadius: borderRadius.lg, backgroundColor: colors.primary, boxShadow: '0 10px 24px rgba(26,60,52,0.2)' },
  createBtnGradient: { width: '100%', minHeight: 70, flexDirection: 'row', gap: spacing.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  createBtnIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  manageCopy: { flex: 1 },
  manageEyebrow: { color: 'rgba(255,255,255,0.65)', fontSize: 8, fontWeight: typography.bold, letterSpacing: 0.8 },
  createBtnText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold, marginTop: 2 },
  faresBtn: { flex: 1, minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: borderRadius.lg, paddingHorizontal: spacing.sm, borderCurve: 'continuous' },
  faresIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  faresEyebrow: { fontSize: 8, fontWeight: typography.bold, letterSpacing: 0.8 },
  faresText: { fontSize: typography.sm, fontWeight: typography.bold, marginTop: 2 },
  tabs: { flexDirection: 'row', borderWidth: 1, borderRadius: borderRadius.lg, padding: 4, marginVertical: spacing.lg },
  tab: { flex: 1, minHeight: 40, justifyContent: 'center', paddingVertical: spacing.sm, borderRadius: 13, alignItems: 'center' },
  tabActive: { backgroundColor: colors.primary, boxShadow: '0 4px 10px rgba(26,60,52,0.16)' },
  tabText: { fontSize: typography.sm, fontWeight: typography.semibold },
  cancelTripBtn: { alignSelf: 'flex-end', marginTop: -8, marginBottom: spacing.md, padding: spacing.sm },
  cancelTripText: { color: colors.error, fontSize: typography.sm, fontWeight: typography.semibold },
  gate: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  primaryBtn: { minHeight: 50, paddingHorizontal: spacing.lg, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  primaryBtnText: { color: colors.white, fontWeight: typography.bold },
  manifestCard: { borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, marginBottom: spacing.md, borderCurve: 'continuous', boxShadow: '0 6px 20px rgba(15,42,36,0.05)' },
  manifestTop: { flexDirection: 'row', alignItems: 'center' },
  studentIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secondary },
  studentInitial: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  manifestCopy: { flex: 1, marginHorizontal: spacing.sm },
  studentName: { fontSize: typography.base, fontWeight: typography.bold },
  manifestMeta: { fontSize: typography.xs, marginTop: 3 },
  manifestDetails: { paddingVertical: spacing.md, gap: 2 },
  manifestRoute: { fontSize: typography.sm, fontWeight: typography.semibold },
  paidText: { color: colors.success, fontSize: typography.sm, fontWeight: typography.bold, marginTop: spacing.xs },
  confirmBtn: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.primary, borderRadius: borderRadius.lg },
  confirmBtnText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  boardedBox: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: '#ECFDF5', borderRadius: borderRadius.md },
  boardedText: { color: '#047857', fontSize: typography.xs, fontWeight: typography.semibold },
});
