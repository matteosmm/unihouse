import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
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
import { borderRadius, colors, spacing, typography } from '../../theme';
import {
  formatTransportPrice,
  getMyTransportBookings,
  TransportBooking,
  updateTransportBookingStatus,
} from '../../services/transportService';
import { TransportEmpty, TransportHeader, TransportStatusBadge } from './TransportComponents';

export const TransportBookingsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [bookings, setBookings] = useState<TransportBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setBookings(await getMyTransportBookings(user.id));
    } catch (error) {
      console.error('Could not load transport bookings:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const cancel = (booking: TransportBooking) => {
    Alert.alert('Cancel this request?', 'A confirmed seat will be released to another student.', [
      { text: 'Keep ride', style: 'cancel' },
      {
        text: 'Cancel request',
        style: 'destructive',
        onPress: async () => {
          try {
            await updateTransportBookingStatus(booking, 'cancelled');
            await load();
          } catch (error: any) {
            Alert.alert('Could not cancel', error?.message ?? 'Please try again.');
          }
        },
      },
    ]);
  };

  const renderBooking = ({ item }: { item: TransportBooking }) => {
    const trip = item.trip;
    if (!trip) return null;
    const departure = new Date(trip.departure_at);
    const canCancel = item.status === 'pending' || item.status === 'confirmed';

    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
        onPress={() => navigation.navigate('TransportTripDetail', { tripId: trip.id })}
        activeOpacity={0.88}
      >
        <View style={styles.cardTop}>
          <View style={styles.busIcon}><Ionicons name="bus" size={22} color={colors.white} /></View>
          <View style={styles.cardCopy}>
            <Text style={[styles.route, { color: theme.text }]} numberOfLines={1}>{trip.origin} → {trip.destination}</Text>
            <Text style={[styles.provider, { color: theme.textSecondary }]}>{trip.provider?.display_name ?? 'Transport provider'}</Text>
          </View>
          <TransportStatusBadge status={item.status} />
        </View>

        <View style={styles.details}>
          <Detail icon="calendar-outline" text={`${departure.toLocaleDateString()} · ${departure.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`} />
          <Detail icon="people-outline" text={`${item.seats_requested} seat${item.seats_requested === 1 ? '' : 's'}`} />
          <Detail icon="cash-outline" text={formatTransportPrice(Number(trip.price_per_seat) * item.seats_requested)} />
        </View>

        {item.status === 'confirmed' && trip.vehicle && (
          <View style={[styles.confirmedBox, { backgroundColor: colors.accentSoft }]}>
            <Ionicons name="shield-checkmark" size={18} color={colors.primary} />
            <Text style={styles.confirmedText}>{trip.vehicle.color} {trip.vehicle.make} {trip.vehicle.model} · {trip.vehicle.registration_number}</Text>
          </View>
        )}

        {canCancel && (
          <TouchableOpacity style={styles.cancelBtn} onPress={() => cancel(item)}>
            <Text style={styles.cancelText}>Cancel request</Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader title="My rides" onBack={() => navigation.goBack()} />
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <FlatList
          data={bookings}
          renderItem={renderBooking}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
          ListEmptyComponent={<TransportEmpty icon="ticket-outline" title="No ride requests yet" body="Browse scheduled transport and request a seat when you find the right trip." />}
        />
      )}
    </SafeAreaView>
  );
};

const Detail = ({ icon, text }: { icon: any; text: string }) => {
  const { theme } = useTheme();
  return <View style={styles.detail}><Ionicons name={icon} size={16} color={colors.primary} /><Text style={[styles.detailText, { color: theme.textSecondary }]}>{text}</Text></View>;
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: spacing['3xl'] },
  list: { padding: spacing.lg, flexGrow: 1 },
  card: { borderWidth: 1, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.md },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  busIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  cardCopy: { flex: 1, marginHorizontal: spacing.sm },
  route: { fontSize: typography.base, fontWeight: typography.bold },
  provider: { fontSize: typography.xs, marginTop: 2 },
  details: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.md },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  detailText: { fontSize: typography.xs },
  confirmedBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: borderRadius.sm, marginTop: spacing.md },
  confirmedText: { flex: 1, color: colors.primaryDark, fontSize: typography.xs, fontWeight: typography.semibold },
  cancelBtn: { alignSelf: 'flex-start', marginTop: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.error },
  cancelText: { color: colors.error, fontSize: typography.sm, fontWeight: typography.semibold },
});
