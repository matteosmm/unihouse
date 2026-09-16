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
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, gradients, spacing, typography } from '../../theme';
import {
  formatTransportPrice,
  getTransportTrip,
  providerTypeLabel,
  TransportTrip,
} from '../../services/transportService';
import { TransportHeader, TransportStatusBadge } from './TransportComponents';
import { useCurrentTime } from '../../hooks/useCurrentTime';
import { hasTransportDeparted } from '../../utils/transportSchedule';

export const TransportTripDetailScreen = ({ navigation, route }: any) => {
  const { tripId } = route.params;
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [trip, setTrip] = useState<TransportTrip | null>(null);
  const [loading, setLoading] = useState(true);
  const now = useCurrentTime();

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

  if (loading || !trip) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <TransportHeader title="Bus details" onBack={() => navigation.goBack()} />
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      </SafeAreaView>
    );
  }

  const departure = new Date(trip.departure_at);
  const arrival = trip.arrival_at ? new Date(trip.arrival_at) : null;
  const departed = hasTransportDeparted(trip.departure_at, now);
  const canBook = !departed && trip.status === 'open' && trip.seats_available > 0 && trip.provider_id !== user?.id;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader title="Bus details" onBack={() => navigation.goBack()} right={<TransportStatusBadge status={trip.status} />} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <LinearGradient colors={gradients.primary} style={styles.routeCard}>
          <View style={styles.routeCardTop}>
            <View style={styles.routeProviderIcon}><Ionicons name="bus" size={18} color={colors.primary} /></View>
            <Text style={styles.routeProviderName}>{trip.provider?.display_name ?? 'Verified provider'}</Text>
            <View style={styles.routeVerified}><Ionicons name="shield-checkmark" size={14} color="#A7F3D0" /><Text style={styles.routeVerifiedText}>VERIFIED</Text></View>
          </View>
          <View style={styles.routeRow}>
            <View style={styles.routeRail}>
              <View style={styles.routeDot} />
              <View style={styles.routeLine} />
              <Ionicons name="location" size={20} color="#FBBF24" />
            </View>
            <View style={styles.routeText}>
              <Text style={styles.routeLabel}>DEPARTURE LOCATION</Text>
              <Text style={styles.place}>{trip.origin}</Text>
              <Text style={[styles.routeLabel, styles.destinationLabel]}>DESTINATION</Text>
              <Text style={styles.place}>{trip.destination}</Text>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.grid}>
          <Info icon="calendar" label="Travel date" value={departure.toLocaleDateString()} />
          <Info icon="time" label="Departure" value={departure.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} />
          <Info icon="time-outline" label="Arrival" value={arrival ? arrival.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Not set'} />
          <Info icon="people" label="Available seats" value={`${trip.seats_available} of ${trip.seats_total}`} />
        </View>

        <Section title="Boarding point">
          <Text style={[styles.bodyText, { color: theme.text }]}>{trip.pickup_area}</Text>
        </Section>

        <Section title="Bus and operator">
          <View style={styles.providerRow}>
            <View style={styles.providerIcon}><Ionicons name="shield-checkmark" size={24} color={colors.white} /></View>
            <View style={styles.providerCopy}>
              <Text style={[styles.providerName, { color: theme.text }]}>{trip.provider?.display_name ?? 'Verified provider'}</Text>
              <Text style={[styles.providerType, { color: theme.textSecondary }]}>
                {trip.provider ? providerTypeLabel(trip.provider.provider_type) : 'Transport provider'} · Verified by UniHouse
              </Text>
            </View>
          </View>
          {trip.vehicle && (
            <View style={[styles.vehicleBox, { backgroundColor: colors.primaryMuted }]}>
              <Ionicons name="bus-outline" size={20} color={colors.primary} />
              <Text style={styles.vehicleText}>
                {trip.vehicle.color} {trip.vehicle.make} {trip.vehicle.model} · {trip.vehicle.registration_number}
              </Text>
            </View>
          )}
        </Section>

        {trip.notes ? <Section title="Trip notes"><Text style={[styles.bodyText, { color: theme.text }]}>{trip.notes}</Text></Section> : null}

        <View style={[styles.priceCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.priceIcon}><Ionicons name="ticket-outline" size={22} color={colors.primary} /></View>
          <View style={styles.priceCopy}>
            <Text style={[styles.priceLabel, { color: theme.textSecondary }]}>Ticket price</Text>
            <Text style={[styles.price, { color: theme.linkColor }]}>{formatTransportPrice(trip.price_per_seat)}</Text>
          </View>
          <Text style={[styles.perSeat, { color: theme.textSecondary }]}>per seat</Text>
        </View>

        {departed && <Text style={[styles.ownTrip, { color: theme.textSecondary }]}>Booking closed: this trip's scheduled departure time has passed.</Text>}
        {canBook && (
          <TouchableOpacity style={styles.primaryBtn} onPress={() => {
            if (hasTransportDeparted(trip.departure_at)) {
              Alert.alert('Booking closed', 'This trip has reached its scheduled departure time.');
              return;
            }
            navigation.navigate('TransportSeatSelection', { tripId: trip.id });
          }}>
            <LinearGradient colors={gradients.sunrise} style={styles.primaryBtnGradient}>
              <Text style={styles.primaryBtnText}>Choose your seat</Text>
              <View style={styles.primaryBtnArrow}><Ionicons name="arrow-forward" size={18} color={colors.primary} /></View>
            </LinearGradient>
          </TouchableOpacity>
        )}

        {trip.provider_id === user?.id && (
          <Text style={[styles.ownTrip, { color: theme.textSecondary }]}>This bus is published from your provider dashboard.</Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const Info = ({ icon, label, value }: { icon: any; label: string; value: string }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.infoIcon}><Ionicons name={icon} size={18} color={theme.linkColor} /></View>
      <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: theme.text }]}>{value}</Text>
    </View>
  );
};

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.section, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'], gap: spacing.md },
  loader: { marginTop: spacing['3xl'] },
  routeCard: { overflow: 'hidden', borderRadius: borderRadius['2xl'], padding: spacing.lg, borderCurve: 'continuous', boxShadow: '0 16px 38px rgba(15,42,36,0.18)' },
  routeCardTop: { flexDirection: 'row', alignItems: 'center', paddingBottom: spacing.lg },
  routeProviderIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  routeProviderName: { flex: 1, color: colors.white, fontSize: typography.sm, fontWeight: typography.bold, marginLeft: spacing.sm },
  routeVerified: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  routeVerifiedText: { color: '#A7F3D0', fontSize: 9, fontWeight: typography.bold, letterSpacing: 0.6 },
  routeRow: { flexDirection: 'row' },
  routeRail: { width: 28, alignItems: 'center' },
  routeDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#A7F3D0' },
  routeLine: { width: 2, height: 50, backgroundColor: 'rgba(255,255,255,0.25)', marginVertical: 3 },
  routeText: { flex: 1, paddingLeft: spacing.sm },
  routeLabel: { color: 'rgba(255,255,255,0.58)', fontSize: 10, fontWeight: typography.bold, letterSpacing: 1 },
  destinationLabel: { marginTop: spacing.lg },
  place: { color: colors.white, fontSize: typography.lg, fontWeight: typography.bold, marginTop: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  infoCard: { width: '48%', flexGrow: 1, minHeight: 122, borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, borderCurve: 'continuous' },
  infoIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryMuted },
  infoLabel: { fontSize: typography.xs, marginTop: spacing.sm },
  infoValue: { fontSize: typography.base, fontWeight: typography.bold, marginTop: 2, fontVariant: ['tabular-nums'] },
  section: { borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.lg, borderCurve: 'continuous' },
  sectionTitle: { fontSize: typography.base, fontWeight: typography.bold, marginBottom: spacing.sm },
  bodyText: { fontSize: typography.sm, lineHeight: 21 },
  providerRow: { flexDirection: 'row', alignItems: 'center' },
  providerIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.success },
  providerCopy: { flex: 1, marginLeft: spacing.sm },
  providerName: { fontSize: typography.base, fontWeight: typography.bold },
  providerType: { fontSize: typography.xs, marginTop: 2 },
  vehicleBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: borderRadius.sm, padding: spacing.sm, marginTop: spacing.md },
  vehicleText: { flex: 1, color: colors.primaryDark, fontSize: typography.sm, fontWeight: typography.semibold },
  priceCard: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.lg, borderCurve: 'continuous' },
  priceIcon: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryMuted },
  priceCopy: { flex: 1, marginLeft: spacing.md },
  priceLabel: { fontSize: typography.xs },
  price: { color: colors.primary, fontSize: 26, fontWeight: typography.bold, marginTop: 2 },
  perSeat: { fontSize: typography.sm },
  primaryBtn: { minHeight: 56, overflow: 'hidden', borderRadius: borderRadius.lg, backgroundColor: colors.primary, boxShadow: '0 10px 24px rgba(26,60,52,0.22)' },
  primaryBtnGradient: { width: '100%', minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
  primaryBtnText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  primaryBtnArrow: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  ownTrip: { textAlign: 'center', fontSize: typography.sm },
});
