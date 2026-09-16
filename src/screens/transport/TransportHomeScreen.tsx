import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  RefreshControl,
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
  formatTransportPrice,
  getActiveTransportRouteFares,
  getAvailableTransportTrips,
  getVerifiedTransportProviders,
  providerTypeLabel,
  TransportProvider,
  TransportRouteFare,
  TransportTrip,
} from '../../services/transportService';
import { TransportEmpty, TransportField, TransportTripCard } from './TransportComponents';
import { useCurrentTime } from '../../hooks/useCurrentTime';
import { hasTransportDeparted } from '../../utils/transportSchedule';

const dateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const TransportHomeScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [loadedTrips, setTrips] = useState<TransportTrip[]>([]);
  const now = useCurrentTime();
  const trips = loadedTrips.filter(trip => !hasTransportDeparted(trip.departure_at, now));
  const [providers, setProviders] = useState<TransportProvider[]>([]);
  const [fares, setFares] = useState<TransportRouteFare[]>([]);
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [travelDate, setTravelDate] = useState(new Date());
  const [hasSelectedTravelDate, setHasSelectedTravelDate] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const scrollRef = useRef<any>(null);
  const resultsOffset = useRef(0);

  const navigateToStudentScreen = useCallback((screen: string, params?: Record<string, unknown>) => {
    const studentStack = navigation.getParent?.();
    (studentStack ?? navigation).navigate(screen, params);
  }, [navigation]);

  const scrollToResults = useCallback(() => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(0, resultsOffset.current - spacing.md),
        animated: true,
      });
    });
  }, []);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [nextTrips, nextProviders, nextFares] = await Promise.all([
        getAvailableTransportTrips(),
        getVerifiedTransportProviders(),
        getActiveTransportRouteFares(),
      ]);
      setTrips(nextTrips);
      setProviders(nextProviders);
      setFares(nextFares);
    } catch (error) {
      console.error('Could not load transport:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const searchBuses = async () => {
    setSearching(true);
    setHasSearched(true);
    try {
      const nextTrips = await getAvailableTransportTrips({
        origin,
        destination,
        travelDate: hasSelectedTravelDate ? dateKey(travelDate) : undefined,
      });
      setTrips(nextTrips);
      scrollToResults();
    } catch (error: any) {
      console.error('Could not search buses:', error);
      Alert.alert('Search unavailable', error?.message || 'Could not search for buses. Please try again.');
    } finally {
      setSearching(false);
    }
  };

  const searchFareRoute = async (fare: TransportRouteFare) => {
    setOrigin(fare.pickup_location);
    setDestination(fare.destination);
    setSearching(true);
    setHasSearched(true);
    try {
      const nextTrips = await getAvailableTransportTrips({
        origin: fare.pickup_location,
        destination: fare.destination,
        travelDate: hasSelectedTravelDate ? dateKey(travelDate) : undefined,
      });
      setTrips(nextTrips);
      scrollToResults();
    } catch (error: any) {
      console.error('Could not search route fare:', error);
      Alert.alert('Search unavailable', error?.message || 'Could not search this route. Please try again.');
    } finally {
      setSearching(false);
    }
  };

  const swapRoute = () => {
    setOrigin(destination);
    setDestination(origin);
  };

  const onDateChange = (_event: DateTimePickerEvent, nextDate?: Date) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (nextDate) {
      setTravelDate(nextDate);
      setHasSelectedTravelDate(true);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style="light" />
      <ScrollView
        ref={scrollRef}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); void load(); }}
            tintColor={colors.primary}
          />
        }
      >
        <LinearGradient colors={gradients.primary} style={styles.hero}>
          <View style={styles.heroGlowLarge} />
          <View style={styles.heroGlowSmall} />
          <View style={styles.heroTop}>
            <View style={styles.heroIconBtn}>
              <Ionicons name="navigate" size={21} color={colors.white} />
            </View>
            <View style={styles.heroBrand}>
              <Ionicons name="bus" size={16} color="#A7F3D0" />
              <Text style={styles.heroBrandText}>UniHouse Ride</Text>
            </View>
            <TouchableOpacity style={styles.heroIconBtn} onPress={() => navigateToStudentScreen('TransportBookings')} accessibilityLabel="Open my tickets">
              <Ionicons name="ticket-outline" size={21} color={colors.white} />
            </TouchableOpacity>
          </View>
          <Text style={styles.eyebrow}>SAFE CAMPUS TRAVEL</Text>
          <Text style={styles.heroTitle}>Where are you{`\n`}going?</Text>
          <Text style={styles.heroSubtitle}>Compare verified operators, departure times, prices and live seats before you book.</Text>

          <View style={[styles.searchCard, { backgroundColor: isDarkMode ? theme.card : colors.white }]}>
            <TransportField
              label="From"
              value={origin}
              onChangeText={setOrigin}
              placeholder="e.g. CBU main campus"
              leftIcon="radio-button-on-outline"
            />
            <TouchableOpacity style={styles.swapButton} onPress={swapRoute} accessibilityLabel="Swap route">
              <Ionicons name="swap-vertical" size={18} color={colors.primary} />
            </TouchableOpacity>
            <TransportField
              label="To"
              value={destination}
              onChangeText={setDestination}
              placeholder="e.g. Lusaka"
              leftIcon="location-outline"
            />
            <TouchableOpacity
              style={[styles.dateButton, { borderColor: theme.border }]}
              onPress={() => setShowDatePicker(true)}
            >
              <Ionicons name="calendar-outline" size={20} color={colors.primary} />
              <View>
                <Text style={[styles.dateLabel, { color: theme.textSecondary }]}>Travel date</Text>
                <Text style={[styles.dateValue, { color: theme.text }]}>
                  {hasSelectedTravelDate
                    ? travelDate.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
                    : 'Any upcoming date'}
                </Text>
              </View>
            </TouchableOpacity>
            {showDatePicker && (
              <DateTimePicker
                value={travelDate}
                mode="date"
                minimumDate={new Date()}
                onChange={onDateChange}
              />
            )}
            {hasSelectedTravelDate && (
              <TouchableOpacity
                style={styles.clearDateButton}
                onPress={() => setHasSelectedTravelDate(false)}
                accessibilityLabel="Clear travel date"
              >
                <Ionicons name="close-circle-outline" size={16} color={theme.linkColor} />
                <Text style={[styles.clearDateText, { color: theme.linkColor }]}>Show any upcoming date</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={styles.searchButton} onPress={searchBuses} disabled={searching}>
              {searching ? <ActivityIndicator color={colors.white} /> : (
                <>
                  <Ionicons name="search" size={19} color={colors.white} />
                  <Text style={styles.searchButtonText}>Search buses</Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          <View style={styles.trustRow}>
            <TrustItem icon="shield-checkmark-outline" label="Verified" />
            <View style={styles.trustDivider} />
            <TrustItem icon="lock-closed-outline" label="Secure pay" />
            <View style={styles.trustDivider} />
            <TrustItem icon="flash-outline" label="Live seats" />
          </View>
        </LinearGradient>

        <View style={styles.quickActions}>
          <TouchableOpacity
            style={[styles.actionCard, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => navigateToStudentScreen('TransportBookings')}
          >
            <View style={[styles.actionIcon, { backgroundColor: colors.accentSoft }]}>
              <Ionicons name="ticket" size={22} color={colors.primary} />
            </View>
            <View style={styles.actionCopy}>
              <Text style={[styles.actionTitle, { color: theme.text }]}>My trips</Text>
              <Text style={[styles.actionSubtitle, { color: theme.textSecondary }]}>Bookings & tickets</Text>
            </View>
            <View style={[styles.actionArrow, { backgroundColor: theme.highlightColor }]}>
              <Ionicons name="arrow-forward" size={15} color={colors.primary} />
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => navigateToStudentScreen('UniHouseAssistant')}
          >
            <View style={[styles.actionIcon, styles.supportActionIcon]}>
              <Ionicons name="sparkles-outline" size={21} color="#6D28D9" />
            </View>
            <View style={styles.actionCopy}>
              <Text style={[styles.actionTitle, { color: theme.text }]}>Travel help</Text>
              <Text style={[styles.actionSubtitle, { color: theme.textSecondary }]}>Ask UniHouse AI</Text>
            </View>
            <View style={[styles.actionArrow, { backgroundColor: '#F5F3FF' }]}>
              <Ionicons name="arrow-forward" size={15} color="#6D28D9" />
            </View>
          </TouchableOpacity>
        </View>

        {fares.length > 0 && (
          <View style={styles.fareSection}>
            <View style={styles.providerSectionHeading}>
              <View>
                <Text style={[styles.sectionEyebrow, { color: theme.linkColor }]}>POPULAR ROUTES</Text>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Plan by price</Text>
                <Text style={[styles.fareIntro, { color: theme.textSecondary }]}>Tap a route to see matching upcoming buses</Text>
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fareRow}>
              {fares.slice(0, 10).map((fare) => (
                <TouchableOpacity
                  key={fare.id}
                  style={[styles.fareCard, { backgroundColor: theme.card, borderColor: theme.border }]}
                  onPress={() => void searchFareRoute(fare)}
                  activeOpacity={0.85}
                >
                  <View style={styles.fareTop}>
                    <View style={styles.fareIcon}><Ionicons name="bus-outline" size={19} color={colors.primary} /></View>
                    <Ionicons name="arrow-forward" size={16} color={theme.textSecondary} />
                  </View>
                  <Text style={[styles.farePickup, { color: theme.text }]} numberOfLines={1}>{fare.pickup_location}</Text>
                  <Text style={[styles.fareDestination, { color: theme.textSecondary }]} numberOfLines={1}>to {fare.destination}</Text>
                  <View style={styles.farePriceRow}>
                    <Text style={[styles.fareFrom, { color: theme.textSecondary }]}>From</Text>
                    <Text style={[styles.farePrice, { color: theme.linkColor }]}>{formatTransportPrice(fare.price_per_seat)}</Text>
                  </View>
                  <Text style={[styles.fareProvider, { color: theme.textSecondary }]} numberOfLines={1}>{fare.provider?.display_name ?? 'Verified operator'}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {providers.length > 0 && (
          <View style={styles.providerSection}>
            <View style={styles.providerSectionHeading}>
              <View>
                <Text style={[styles.sectionEyebrow, { color: colors.success }]}>TRUSTED OPERATORS</Text>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>Verified providers</Text>
              </View>
              <View style={[styles.verifiedCount, { backgroundColor: theme.highlightColor }]}>
                <Text style={[styles.verifiedCountText, { color: theme.linkColor }]}>{providers.length}</Text>
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.providerRow}>
              {providers.map((provider) => (
                <View key={provider.user_id} style={[styles.providerCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                  <View style={styles.providerCardTop}>
                    <View style={styles.providerAvatar}><Ionicons name="bus" size={21} color={colors.white} /></View>
                    <View style={styles.shieldBadge}><Ionicons name="shield-checkmark" size={14} color={colors.success} /></View>
                  </View>
                  <Text style={[styles.providerName, { color: theme.text }]} numberOfLines={1}>{provider.display_name}</Text>
                  <Text style={[styles.providerType, { color: theme.textSecondary }]}>{providerTypeLabel(provider.provider_type)}</Text>
                  <View style={styles.verifiedRow}>
                    <Ionicons name="shield-checkmark" size={14} color={colors.success} />
                    <Text style={styles.verifiedText}>Verified</Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        <View
          style={styles.listSection}
          onLayout={(event) => { resultsOffset.current = event.nativeEvent.layout.y; }}
        >
          <View style={styles.sectionHeading}>
            <View>
              <Text style={[styles.sectionEyebrow, { color: colors.primary }]}>READY WHEN YOU ARE</Text>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                {hasSearched ? 'Available buses' : 'Upcoming buses'}
              </Text>
              <Text style={[styles.resultCount, { color: theme.textSecondary }]}>
                {trips.length} {trips.length === 1 ? 'bus' : 'buses'} found
              </Text>
            </View>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
          ) : trips.length ? (
            trips.map((trip) => (
              <TransportTripCard
                key={trip.id}
                trip={trip}
                onPress={() => navigateToStudentScreen('TransportTripDetail', { tripId: trip.id })}
              />
            ))
          ) : (
            <TransportEmpty
              icon="bus-outline"
              title="No buses match this search"
              body="Try another route or date. New schedules appear as providers publish them."
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const TrustItem = ({ icon, label }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string }) => (
  <View style={styles.trustItem}>
    <Ionicons name={icon} size={15} color="#A7F3D0" />
    <Text style={styles.trustText}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: { overflow: 'hidden', paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.lg, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, borderCurve: 'continuous' },
  heroGlowLarge: { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: 'rgba(16,185,129,0.14)', right: -90, top: -80 },
  heroGlowSmall: { position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(255,255,255,0.06)', left: -50, top: 120 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.xl },
  heroIconBtn: { width: 42, height: 42, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.13)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.16)' },
  heroBrand: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.sm, paddingVertical: 6, borderRadius: borderRadius.full, backgroundColor: 'rgba(0,0,0,0.12)' },
  heroBrandText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold },
  eyebrow: { color: '#A7F3D0', fontSize: typography.xs, fontWeight: typography.bold, letterSpacing: 1.3 },
  heroTitle: { color: colors.white, fontSize: 34, lineHeight: 38, fontWeight: typography.bold, letterSpacing: -0.8, marginTop: spacing.sm },
  heroSubtitle: { maxWidth: 340, color: 'rgba(255,255,255,0.76)', fontSize: typography.sm, lineHeight: 21, marginTop: spacing.sm },
  searchCard: { borderRadius: borderRadius['2xl'], padding: spacing.md, marginTop: spacing.lg, borderCurve: 'continuous', boxShadow: '0 18px 45px rgba(6, 24, 19, 0.24)' },
  swapButton: { position: 'absolute', right: spacing.lg, top: 58, zIndex: 2, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryMuted },
  dateButton: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: borderRadius.lg, paddingHorizontal: spacing.md, marginBottom: spacing.md },
  dateLabel: { fontSize: 11 },
  dateValue: { fontSize: typography.sm, fontWeight: typography.semibold, marginTop: 2 },
  clearDateButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: -spacing.xs, marginBottom: spacing.md, paddingVertical: spacing.xs },
  clearDateText: { color: colors.primary, fontSize: typography.xs, fontWeight: typography.semibold },
  searchButton: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderRadius: borderRadius.lg, backgroundColor: colors.primary, boxShadow: '0 8px 18px rgba(26, 60, 52, 0.22)' },
  searchButtonText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  trustRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingTop: spacing.md },
  trustItem: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: spacing.sm },
  trustText: { color: 'rgba(255,255,255,0.78)', fontSize: 10, fontWeight: typography.semibold },
  trustDivider: { width: 1, height: 13, backgroundColor: 'rgba(255,255,255,0.2)' },
  quickActions: { flexDirection: 'row', padding: spacing.lg, gap: spacing.sm },
  actionCard: { flex: 1, minHeight: 126, alignItems: 'flex-start', borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, borderCurve: 'continuous', boxShadow: '0 6px 22px rgba(15,42,36,0.06)' },
  actionIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  supportActionIcon: { backgroundColor: '#EDE9FE' },
  fareSection: { paddingBottom: spacing.xl },
  fareIntro: { fontSize: typography.xs, marginTop: 3 },
  fareRow: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  fareCard: { width: 188, minHeight: 168, borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, borderCurve: 'continuous', boxShadow: '0 7px 22px rgba(15,42,36,0.06)' },
  fareTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fareIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  farePickup: { fontSize: typography.sm, fontWeight: typography.bold, marginTop: spacing.sm },
  fareDestination: { fontSize: typography.xs, marginTop: 2 },
  farePriceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: spacing.md },
  fareFrom: { fontSize: 10 },
  farePrice: { color: colors.primary, fontSize: typography.lg, fontWeight: typography.bold, fontVariant: ['tabular-nums'] },
  fareProvider: { fontSize: 10, marginTop: 2 },
  actionCopy: { flex: 1, paddingTop: spacing.sm },
  actionTitle: { fontSize: typography.sm, fontWeight: typography.bold },
  actionSubtitle: { fontSize: typography.xs, lineHeight: 17, marginTop: 2 },
  actionArrow: { position: 'absolute', right: spacing.sm, top: spacing.sm, width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  providerSection: { paddingBottom: spacing.lg },
  providerSectionHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  providerRow: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  providerCard: { width: 156, borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, borderCurve: 'continuous' },
  providerCardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  providerAvatar: { width: 44, height: 44, borderRadius: 15, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  shieldBadge: { width: 27, height: 27, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSoft },
  providerName: { fontSize: typography.sm, fontWeight: typography.bold, marginTop: spacing.sm },
  providerType: { fontSize: typography.xs, marginTop: 2 },
  verifiedRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: spacing.sm },
  verifiedText: { color: colors.success, fontSize: 11, fontWeight: typography.semibold },
  verifiedCount: { minWidth: 34, height: 34, paddingHorizontal: spacing.sm, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  verifiedCountText: { color: colors.primary, fontSize: typography.sm, fontWeight: typography.bold, fontVariant: ['tabular-nums'] },
  listSection: { paddingHorizontal: spacing.lg, paddingBottom: 130 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  sectionEyebrow: { fontSize: 10, fontWeight: typography.bold, letterSpacing: 1 },
  sectionTitle: { fontSize: typography.xl, fontWeight: typography.bold, marginTop: 3, letterSpacing: -0.3 },
  resultCount: { fontSize: typography.sm, marginTop: 2 },
  loader: { marginVertical: spacing['2xl'] },
});
