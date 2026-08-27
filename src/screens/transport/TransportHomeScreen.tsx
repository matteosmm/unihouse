import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
import { borderRadius, colors, gradients, shadows, spacing, typography } from '../../theme';
import {
  getAvailableTransportTrips,
  getTransportProvider,
  TransportProvider,
  TransportTrip,
} from '../../services/transportService';
import { TransportEmpty, TransportTripCard } from './TransportComponents';

export const TransportHomeScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [trips, setTrips] = useState<TransportTrip[]>([]);
  const [provider, setProvider] = useState<TransportProvider | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [nextTrips, nextProvider] = await Promise.all([
        getAvailableTransportTrips(),
        getTransportProvider(user.id),
      ]);
      setTrips(nextTrips);
      setProvider(nextProvider);
    } catch (error) {
      console.error('Could not load transport:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const visibleTrips = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return trips;
    return trips.filter((trip) =>
      [trip.origin, trip.destination, trip.pickup_area, trip.provider?.display_name]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query))
    );
  }, [search, trips]);

  const providerAction = () => {
    if (provider?.status === 'verified') navigation.navigate('TransportProviderDashboard');
    else if (provider) navigation.navigate('TransportProviderApplication');
    else navigation.navigate('TransportProviderApplication');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style="light" />
      <ScrollView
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
          <View style={styles.heroTop}>
            <TouchableOpacity style={styles.heroIconBtn} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={22} color={colors.white} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.heroIconBtn} onPress={() => navigation.navigate('TransportBookings')}>
              <Ionicons name="ticket-outline" size={22} color={colors.white} />
            </TouchableOpacity>
          </View>
          <Text style={styles.eyebrow}>UNIHOUSE TRANSPORT</Text>
          <Text style={styles.heroTitle}>Find a safer ride around campus</Text>
          <Text style={styles.heroSubtitle}>Browse scheduled trips from providers reviewed by UniHouse staff.</Text>
          <View style={[styles.searchBox, { backgroundColor: isDarkMode ? theme.card : colors.white }]}>
            <Ionicons name="search" size={20} color={theme.textSecondary} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search origin or destination"
              placeholderTextColor={theme.textTertiary}
              style={[styles.searchInput, { color: theme.text }]}
            />
          </View>
        </LinearGradient>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionCard, { backgroundColor: theme.card, borderColor: theme.border }, shadows.sm]}
            onPress={() => navigation.navigate('TransportBookings')}
          >
            <View style={[styles.actionIcon, { backgroundColor: colors.accentSoft }]}>
              <Ionicons name="ticket" size={22} color={colors.primary} />
            </View>
            <View style={styles.actionCopy}>
              <Text style={[styles.actionTitle, { color: theme.text }]}>My rides</Text>
              <Text style={[styles.actionSubtitle, { color: theme.textSecondary }]}>Requests and confirmed trips</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={theme.textTertiary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionCard, { backgroundColor: theme.card, borderColor: theme.border }, shadows.sm]}
            onPress={providerAction}
          >
            <View style={[styles.actionIcon, { backgroundColor: '#FEF3C7' }]}>
              <Ionicons name="car-sport" size={22} color="#B45309" />
            </View>
            <View style={styles.actionCopy}>
              <Text style={[styles.actionTitle, { color: theme.text }]}>
                {provider?.status === 'verified' ? 'Manage transport' : 'Offer transport'}
              </Text>
              <Text style={[styles.actionSubtitle, { color: theme.textSecondary }]}>
                {provider ? `Application ${provider.status}` : 'Apply as a driver or operator'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={theme.textTertiary} />
          </TouchableOpacity>
        </View>

        <View style={styles.listSection}>
          <View style={styles.sectionHeading}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Upcoming trips</Text>
            <Text style={[styles.resultCount, { color: theme.textSecondary }]}>{visibleTrips.length} found</Text>
          </View>

          {loading ? (
            <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
          ) : visibleTrips.length ? (
            visibleTrips.map((trip) => (
              <TransportTripCard
                key={trip.id}
                trip={trip}
                onPress={() => navigation.navigate('TransportTripDetail', { tripId: trip.id })}
              />
            ))
          ) : (
            <TransportEmpty
              icon="bus-outline"
              title="No trips found"
              body="Try another place or pull down to refresh. Providers can publish new trips at any time."
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  hero: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.lg },
  heroIconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.16)' },
  eyebrow: { color: '#A7F3D0', fontSize: typography.xs, fontWeight: typography.bold, letterSpacing: 1.3 },
  heroTitle: { color: colors.white, fontSize: 28, lineHeight: 34, fontWeight: typography.bold, marginTop: spacing.sm, maxWidth: 330 },
  heroSubtitle: { color: 'rgba(255,255,255,0.8)', fontSize: typography.sm, lineHeight: 20, marginTop: spacing.sm, maxWidth: 350 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: borderRadius.lg, paddingHorizontal: spacing.md, marginTop: spacing.lg, ...shadows.md },
  searchInput: { flex: 1, minHeight: 50, fontSize: typography.base },
  actions: { padding: spacing.lg, gap: spacing.sm },
  actionCard: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: borderRadius.lg, padding: spacing.md },
  actionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  actionCopy: { flex: 1, marginHorizontal: spacing.sm },
  actionTitle: { fontSize: typography.base, fontWeight: typography.bold },
  actionSubtitle: { fontSize: typography.xs, marginTop: 2 },
  listSection: { paddingHorizontal: spacing.lg, paddingBottom: spacing['3xl'] },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  sectionTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  resultCount: { fontSize: typography.sm },
  loader: { marginVertical: spacing['2xl'] },
});
