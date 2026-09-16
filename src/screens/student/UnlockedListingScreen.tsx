import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../config/supabase';
import { useTheme } from '../../context/ThemeContext';
import { LoadingState } from '../../components/LoadingState';
import { colors, spacing, typography } from '../../theme';
import { MapboxWebMap, MapMarker, RouteInfo, RouteProfile } from '../../components/MapboxWebMap';
import { captureCurrentLocation, Coordinates } from '../../services/locationService';
import {
  getUnlockedDetails,
  confirmCheckIn,
  getBalanceFee,
  markBalancePaidInPerson,
  formatKwacha,
  BalanceStatus,
  UnlockedDetails,
} from '../../services/reservationService';

/** Module-level: a fresh array here would reload the map on every render. */
const MAP_LEGEND = [
  { color: '#10B981', label: 'Boarding house' },
  { color: '#2563EB', label: 'You' },
];

const PROFILES: { key: RouteProfile; label: string; icon: any }[] = [
  { key: 'driving', label: 'Drive', icon: 'car-outline' },
  { key: 'walking', label: 'Walk', icon: 'walk-outline' },
  { key: 'cycling', label: 'Cycle', icon: 'bicycle-outline' },
];

const fmtDistance = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
const fmtDuration = (s: number) => {
  const mins = Math.round(s / 60);
  return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`;
};

export const UnlockedListingScreen = ({ route, navigation }: any) => {
  const { listing, reservation } = route.params;
  const { theme, isDarkMode } = useTheme();

  const [details, setDetails] = useState<UnlockedDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [origin, setOrigin] = useState<Coordinates | null>(null);
  const [balanceFee, setBalanceFee] = useState(24000);
  const [balanceStatus, setBalanceStatus] = useState<BalanceStatus>(
    (reservation?.balance_status as BalanceStatus) ?? 'unpaid'
  );
  const [profile, setProfile] = useState<RouteProfile>('driving');
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);

  const load = useCallback(async () => {
    try {
      // The gate lives in the database: this throws unless the reservation
      // is actually paid, so a spoofed navigation cannot reveal the pin.
      setDetails(await getUnlockedDetails(listing.id));
    } catch (e: any) {
      setError(e?.message ?? 'These details are not available yet.');
    } finally {
      setLoading(false);
    }
  }, [listing.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Re-read on focus, so returning from the payment screen shows the balance
  // as settled rather than still owed.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const sync = async () => {
        try {
          const [fee, { data }] = await Promise.all([
            getBalanceFee(),
            supabase
              .from('reservations')
              .select('balance_status')
              .eq('id', reservation.id)
              .maybeSingle(),
          ]);
          if (cancelled) return;
          setBalanceFee(fee);
          if (data?.balance_status) setBalanceStatus(data.balance_status as BalanceStatus);
        } catch {
          // Leave whatever we already had - a stale amount is better than none.
        }
      };
      void sync();
      return () => {
        cancelled = true;
      };
    }, [reservation.id])
  );

  useEffect(() => {
    let cancelled = false;
    captureCurrentLocation().then((c) => {
      if (!cancelled && c) setOrigin({ latitude: c.latitude, longitude: c.longitude });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const call = (number?: string | null) => {
    if (!number) return;
    Linking.openURL(`tel:${number}`).catch(() =>
      Alert.alert('Cannot call', `Dial ${number} manually.`)
    );
  };

  const balanceSettled = balanceStatus !== 'unpaid';

  const markPaidInPerson = () => {
    Alert.alert(
      `Paid ${formatKwacha(balanceFee)} in person?`,
      'This records that the money changed hands. The app cannot verify cash, ' +
        'so only confirm once you have actually handed it over — the BH ' +
        'Assistance is told immediately and can dispute it.',
      [
        { text: 'Not yet', style: 'cancel' },
        {
          text: 'Yes, I paid',
          onPress: async () => {
            try {
              await markBalancePaidInPerson(reservation.id);
              setBalanceStatus('paid_in_person');
            } catch (e: any) {
              Alert.alert('Could not record', e?.message ?? 'Please try again.');
            }
          },
        },
      ]
    );
  };

  const confirmEntry = () => {
    Alert.alert(
      'Confirm you have moved in',
      'The location and contact details stay available for the rest of today, then close. ' +
        'Only confirm once you are actually at the house.',
      [
        { text: 'Not yet', style: 'cancel' },
        {
          text: "I've moved in",
          onPress: async () => {
            try {
              await confirmCheckIn(reservation.id);
              await load();
              Alert.alert(
                'Confirmed',
                'Save any details you still need — they close at the end of today.'
              );
            } catch (e: any) {
              Alert.alert('Could not confirm', e?.message ?? 'Please try again.');
            }
          },
        },
      ]
    );
  };

  const markers: MapMarker[] = details
    ? [
        {
          id: listing.id,
          latitude: details.latitude,
          longitude: details.longitude,
          title: listing.title,
          // The geocoded address is the precise one; location is whatever the
        // uploader typed, so it is only the fallback.
        address: listing.pinned_address || listing.location,
          color: '#10B981',
        },
      ]
    : [];

  if (loading) {
    // Named, because this one is genuinely worth waiting for and the wait can
    // run to a couple of seconds - it is the moment the student finds out
    // where the house they just paid for actually is.
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <LoadingState shape="spinner" message="Unlocking the location…" />
      </SafeAreaView>
    );
  }

  if (error || !details) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
        <View style={styles.centred}>
          <Ionicons name="lock-closed-outline" size={56} color={colors.lightGray} />
          <Text style={[styles.errTitle, { color: theme.text }]}>Not unlocked yet</Text>
          <Text style={[styles.errBody, { color: theme.textSecondary }]}>{error}</Text>
          <TouchableOpacity style={styles.cta} onPress={() => navigation.goBack()}>
            <Text style={styles.ctaText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
          {listing.title}
        </Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.profileRow}>
        {PROFILES.map((p) => {
          const active = p.key === profile;
          return (
            <TouchableOpacity
              key={p.key}
              style={[styles.chip, active && { backgroundColor: colors.primary }]}
              onPress={() => setProfile(p.key)}
            >
              <Ionicons name={p.icon} size={15} color={active ? colors.white : theme.textSecondary} />
              <Text style={[styles.chipText, { color: active ? colors.white : theme.textSecondary }]}>
                {p.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <MapboxWebMap
        mode="view"
        center={{ latitude: details.latitude, longitude: details.longitude }}
        markers={markers}
        zoom={15}
        routing
        origin={origin}
        routeProfile={profile}
        onRoute={setRouteInfo}
        onRouteError={() => setRouteInfo(null)}
        allow3D
        allowSatellite
        legend={MAP_LEGEND}
        style={{ flex: 1 }}
      />

      <View style={[styles.panel, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        {routeInfo ? (
          <View style={styles.routeRow}>
            <Ionicons name="navigate" size={16} color={colors.primary} />
            <Text style={[styles.routeText, { color: theme.text }]}>
              {fmtDistance(routeInfo.distance)} · {fmtDuration(routeInfo.duration)}
            </Text>
          </View>
        ) : (
          <Text style={[styles.hint, { color: theme.textSecondary }]}>
            Tap the pin for directions from where you are.
          </Text>
        )}

        <View style={[styles.divider, { backgroundColor: theme.border }]} />

        <Text style={[styles.contactLabel, { color: theme.textSecondary }]}>BH Assistance</Text>
        <Text style={[styles.contactName, { color: theme.text }]}>{details.agent_name}</Text>

        {/* The K10 only reserved the listing. The rest is owed to the
            assistance directly, so it is stated here rather than left for the
            student to discover when they arrive. */}
        {balanceSettled ? (
          <View style={styles.balanceDone}>
            <Ionicons name="checkmark-circle" size={15} color={colors.success} />
            <Text style={styles.balanceDoneText}>
              {balanceStatus === 'paid_in_app'
                ? `${formatKwacha(balanceFee)} paid through the app`
                : `${formatKwacha(balanceFee)} recorded as paid in person`}
            </Text>
          </View>
        ) : (
          <View style={[styles.balanceCard, { borderColor: theme.border }]}>
            <View style={styles.balanceTop}>
              <Text style={[styles.balanceLabel, { color: theme.textSecondary }]}>
                Still owed to {details.agent_name?.split(' ')[0] ?? 'them'}
              </Text>
          <Text style={[styles.balanceAmount, { color: theme.linkColor }]}>{formatKwacha(balanceFee)}</Text>
            </View>

            <View style={styles.balanceActions}>
              <TouchableOpacity
                style={[styles.balanceBtn, styles.balanceBtnSolid]}
                onPress={() =>
                  navigation.navigate('ReservationPayment', {
                    listing,
                    reservation,
                    kind: 'balance',
                  })
                }
              >
                <Ionicons name="phone-portrait-outline" size={15} color={colors.white} />
                <Text style={[styles.balanceBtnText, { color: colors.white }]}>Pay in the app</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.balanceBtn, styles.balanceBtnGhost, { borderColor: theme.border }]}
                onPress={markPaidInPerson}
              >
                <Ionicons name="cash-outline" size={15} color={theme.text} />
                <Text style={[styles.balanceBtnText, { color: theme.text }]}>Paid in person</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {details.checked_in_at ? (
          <View style={styles.closingRow}>
            <Ionicons name="time-outline" size={14} color={colors.warning} />
            <Text style={styles.closingText}>
              Move-in confirmed. These details close at the end of today.
            </Text>
          </View>
        ) : (
          <TouchableOpacity style={styles.movedInBtn} onPress={confirmEntry} activeOpacity={0.85}>
            <Ionicons name="checkmark-circle-outline" size={15} color={colors.primary} />
            <Text style={[styles.movedInText, { color: theme.linkColor }]}>I&rsquo;ve moved in</Text>
          </TouchableOpacity>
        )}

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.action, { backgroundColor: colors.primary }]}
            onPress={() => call(details.agent_phone ?? details.landlord_phone)}
            disabled={!details.agent_phone && !details.landlord_phone}
          >
            <Ionicons name="call" size={17} color={colors.white} />
            <Text style={styles.actionText}>Call</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.action, { backgroundColor: colors.secondary }]}
            onPress={() =>
              navigation.navigate('Chat', { listingId: listing.id, sellerId: details.agent_id })
            }
          >
            <Ionicons name="chatbubble-ellipses" size={17} color={colors.white} />
            <Text style={styles.actionText}>Message</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.action, { backgroundColor: colors.warning }]}
            onPress={() => navigation.navigate('RateExperience', { listing, reservation })}
          >
            <Ionicons name="star" size={17} color={colors.white} />
            <Text style={styles.actionText}>Rate</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  balanceCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.md,
    marginTop: spacing.md,
    gap: spacing.md,
  },
  balanceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  balanceLabel: { fontSize: typography.xs, flex: 1 },
  balanceAmount: { fontSize: typography.xl, fontWeight: typography.bold, color: colors.primary },
  balanceActions: { flexDirection: 'row', gap: spacing.sm },
  balanceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
  },
  balanceBtnSolid: { backgroundColor: colors.primary },
  balanceBtnGhost: { borderWidth: 1 },
  balanceBtnText: { fontSize: typography.xs, fontWeight: typography.bold },
  balanceDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
  },
  balanceDoneText: { fontSize: typography.sm, color: colors.success, fontWeight: typography.semibold },
  container: { flex: 1 },
  centred: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    gap: spacing.sm,
  },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: typography.base, fontWeight: typography.bold },
  profileRow: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.primaryMuted,
  },
  chipText: { fontSize: typography.xs, fontWeight: typography.semibold },
  panel: { borderTopWidth: 1, padding: spacing.lg },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  routeText: { fontSize: typography.sm, fontWeight: typography.bold },
  hint: { fontSize: typography.sm },
  divider: { height: 1, marginVertical: spacing.md },
  closingRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 6 },
  closingText: { flex: 1, fontSize: typography.xs, color: colors.warning, fontWeight: typography.semibold },
  movedInBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
  movedInText: { fontSize: typography.sm, fontWeight: typography.bold, color: colors.primary },
  contactLabel: { fontSize: typography.xs, fontWeight: typography.semibold },
  contactName: { fontSize: typography.base, fontWeight: typography.bold, marginTop: 2 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    paddingVertical: 12,
  },
  actionText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  errTitle: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: spacing.md },
  errBody: { fontSize: typography.sm, textAlign: 'center', marginTop: 6, marginBottom: spacing.lg },
  cta: { backgroundColor: colors.primary, borderRadius: 999, paddingVertical: 14, paddingHorizontal: spacing.xl },
  ctaText: { color: colors.white, fontWeight: typography.bold },
});
