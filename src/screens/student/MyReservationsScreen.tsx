import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { RemoteImage, firstImage } from '../../components/RemoteImage';
import { colors, spacing, typography } from '../../theme';
import { Skeleton } from '../../components/Skeleton';
import { AdBanner } from '../../components/AdBanner';
import { getMyReservations, formatKwacha } from '../../services/reservationService';

const STATUS_TONE: Record<string, { bg: string; fg: string; label: string }> = {
  paid:             { bg: '#DCFCE7', fg: '#166534', label: 'Reserved' },
  awaiting_payment: { bg: '#FEF3C7', fg: '#B45309', label: 'Payment due' },
  cancelled:        { bg: '#FEE2E2', fg: '#B91C1C', label: 'Cancelled' },
  expired:          { bg: '#E5E7EB', fg: '#4B5563', label: 'Expired' },
  refunded:         { bg: '#DBEAFE', fg: '#1D4ED8', label: 'Refunded' },
};

const daysUntil = (iso: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(iso);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
};

const reportingLabel = (iso: string) => {
  const d = daysUntil(iso);
  if (d < 0) return `Reporting date passed (${new Date(iso).toLocaleDateString()})`;
  if (d === 0) return 'You report today';
  if (d === 1) return 'You report tomorrow';
  return `You report in ${d} days`;
};

export const MyReservationsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();

  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      setRows(await getMyReservations(user.id));
    } catch (e) {
      console.error('Error loading reservations:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  // Refetch on focus so a payment completed elsewhere shows up immediately.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const open = (item: any) => {
    const listing = item.listing;
    if (!listing) return;

    if (item.status === 'paid') {
      navigation.navigate('UnlockedListing', { listing, reservation: item });
    } else if (item.status === 'awaiting_payment') {
      navigation.navigate('ReservationPayment', { listing, reservation: item });
    }
  };

  const renderItem = ({ item }: { item: any }) => {
    const tone = STATUS_TONE[item.status] ?? STATUS_TONE.expired;
    const listing = item.listing ?? {};
    const actionable = item.status === 'paid' || item.status === 'awaiting_payment';

    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
        onPress={() => open(item)}
        activeOpacity={actionable ? 0.85 : 1}
        disabled={!actionable}
      >
        <RemoteImage
          uri={firstImage(listing.images)}
          fallbackIcon="home-outline"
          style={styles.thumb}
          showSpinner={false}
        />

        <View style={styles.info}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
            {listing.title ?? 'Boarding house'}
          </Text>
          <Text style={[styles.location, { color: theme.textSecondary }]} numberOfLines={1}>
            {listing.location ?? ''}
          </Text>

          <View style={[styles.badge, { backgroundColor: tone.bg }]}>
            <Text style={[styles.badgeText, { color: tone.fg }]}>{tone.label}</Text>
          </View>

          {item.status === 'paid' && (
            <Text
              style={[
                styles.reporting,
                { color: daysUntil(item.reporting_date) <= 1 ? colors.warning : theme.textSecondary },
              ]}
            >
              {reportingLabel(item.reporting_date)}
            </Text>
          )}

          {item.status === 'awaiting_payment' && (
            <Text style={[styles.reporting, { color: colors.warning }]}>
              {formatKwacha(item.fee_ngwee)} to unlock the location
            </Text>
          )}
        </View>

        {actionable && (
          <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>My Reservations</Text>
        <View style={{ width: 24 }} />
      </View>

      {loading ? (
        <View style={{ padding: spacing.lg }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={104} radius={18} style={{ marginBottom: 12 }} />
          ))}
        </View>
      ) : rows.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="bookmark-outline" size={60} color={colors.lightGray} />
          <Text style={[styles.emptyTitle, { color: theme.text }]}>No reservations yet</Text>
          <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
            Reserve a boarding house to unlock its exact location and the BH
            Assistance's contact details.
          </Text>
        </View>
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: spacing.lg }}
          ListFooterComponent={
            <View style={styles.adBannerContainer}>
              <AdBanner showLabel={false} />
            </View>
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
            />
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  adBannerContainer: { marginTop: spacing.lg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: 18,
    borderWidth: 1,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  thumb: { width: 78, height: 78, borderRadius: 14, backgroundColor: '#E9ECEF' },
  info: { flex: 1, minWidth: 0 },
  title: { fontSize: typography.base, fontWeight: typography.bold },
  location: { fontSize: typography.xs, marginTop: 2 },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    marginTop: 6,
  },
  badgeText: { fontSize: 10, fontWeight: typography.bold },
  reporting: { fontSize: typography.xs, fontWeight: typography.semibold, marginTop: 5 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  emptyTitle: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: spacing.md },
  emptyBody: { fontSize: typography.sm, textAlign: 'center', lineHeight: 20, marginTop: 6 },
});
