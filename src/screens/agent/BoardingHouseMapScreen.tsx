import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabase';
import { colors, spacing, typography } from '../../theme';
import { MapboxWebMap, MapMarker, RouteInfo, RouteProfile } from '../../components/MapboxWebMap';
import { hasValidCoords, captureCurrentLocation, Coordinates } from '../../services/locationService';

/** Module-level so the reference is stable and never re-renders the map. */
const MAP_LEGEND = [
  { color: '#10B981', label: 'Available' },
  { color: '#F59E0B', label: 'Booked / occupied' },
  { color: '#2563EB', label: 'You' },
];

const PROFILES: { key: RouteProfile; label: string; icon: any }[] = [
  { key: 'driving', label: 'Drive', icon: 'car-outline' },
  { key: 'walking', label: 'Walk', icon: 'walk-outline' },
  { key: 'cycling', label: 'Cycle', icon: 'bicycle-outline' },
];

const formatDistance = (metres: number) =>
  metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : `${Math.round(metres)} m`;

const formatDuration = (seconds: number) => {
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  return `${hrs} h ${mins % 60} min`;
};

export const BoardingHouseMapScreen = ({ route, navigation }: any) => {
  const focusListingId: string | undefined = route?.params?.listingId;
  const { user } = useAuth();
  const [markers, setMarkers] = useState<MapMarker[]>([]);
  const [center, setCenter] = useState<{ latitude: number; longitude: number } | undefined>();
  const [loading, setLoading] = useState(true);
  const [origin, setOrigin] = useState<Coordinates | null>(null);
  const [locating, setLocating] = useState(true);
  const [profile, setProfile] = useState<RouteProfile>('driving');
  const [routeInfo, setRouteInfo] = useState<RouteInfo | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [unpinned, setUnpinned] = useState(0);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      let query = supabase
        .from('listings')
        .select(
          'id, title, latitude, longitude, occupancy_status, available, price, location, type, available_rooms, total_rooms, occupied_until'
        )
        .eq('owner_id', user.id);
      if (focusListingId) query = query.eq('id', focusListingId);

      const { data, error } = await query;
      if (error) throw error;

      const rows = data ?? [];
      const pinned = rows.filter((l: any) => hasValidCoords(l.latitude, l.longitude));
      // Houses saved before pinning was required have no coordinates and
      // cannot appear on a map â€” say so rather than letting them vanish.
      setUnpinned(rows.length - pinned.length);

      const pts: MapMarker[] = pinned
        .map((l: any) => {
          const status = l.occupancy_status || (l.available ? 'available' : 'occupied');
          const overdue =
            status !== 'available' &&
            l.occupied_until &&
            new Date(l.occupied_until) < new Date(new Date().toDateString());

          return {
            id: l.id,
            latitude: l.latitude,
            longitude: l.longitude,
            title: l.title,
            status,
            price: l.price != null ? `K${Number(l.price).toLocaleString()} / month` : undefined,
            rooms:
              l.available_rooms != null && l.total_rooms != null
                ? `${l.available_rooms} of ${l.total_rooms} rooms free`
                : l.available_rooms != null
                ? `${l.available_rooms} room(s) free`
                : undefined,
            address: [l.pinned_address || l.location, l.type ? String(l.type).replace('_', ' ') : null]
              .filter(Boolean)
              .join(' Â· ') || undefined,
            note: overdue
              ? 'Occupancy deadline passed â€” refresh it'
              : l.occupied_until && status !== 'available'
              ? `Free after ${new Date(l.occupied_until).toLocaleDateString()}`
              : undefined,
            color: status === 'available' ? '#10B981' : '#F59E0B',
          };
        });

      setMarkers(pts);
      if (pts.length > 0) setCenter({ latitude: pts[0].latitude, longitude: pts[0].longitude });
    } catch (error) {
      console.error('Error loading map listings:', error);
    } finally {
      setLoading(false);
    }
  }, [user?.id, focusListingId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  // Capture the agent's position once so routing has a start point.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const coords = await captureCurrentLocation();
      if (cancelled) return;
      if (coords) {
        setOrigin({ latitude: coords.latitude, longitude: coords.longitude });
      }
      setLocating(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const retryLocation = async () => {
    setLocating(true);
    setRouteError(null);
    const coords = await captureCurrentLocation();
    if (coords) {
      setOrigin({ latitude: coords.latitude, longitude: coords.longitude });
    } else {
      setRouteError('Location permission is needed to show directions.');
    }
    setLocating(false);
  };

  const handleRoute = (info: RouteInfo) => {
    setRouteError(null);
    setRouteInfo(info);
  };

  const handleRouteError = (message: string) => {
    setRouteInfo(null);
    setRouteError(message);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.black} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {focusListingId ? 'Boarding House Location' : 'My Boarding Houses'}
        </Text>
        <View style={{ width: 24 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : markers.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="map-outline" size={64} color={colors.lightGray} />
          <Text style={styles.emptyText}>No saved locations</Text>
          <Text style={styles.emptySub}>
            {unpinned > 0
              ? `${unpinned} boarding house(s) have no location pinned yet, so they cannot be shown on the map. Edit one and pin it to get directions.`
              : 'Pin a boarding house location when adding it to see it here.'}
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.profileRow}>
            {PROFILES.map((p) => {
              const active = p.key === profile;
              return (
                <TouchableOpacity
                  key={p.key}
                  style={[styles.profileChip, active && styles.profileChipActive]}
                  onPress={() => setProfile(p.key)}
                >
                  <Ionicons
                    name={p.icon}
                    size={15}
                    color={active ? colors.white : colors.darkGray}
                  />
                  <Text style={[styles.profileText, active && styles.profileTextActive]}>
                    {p.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <MapboxWebMap
            mode="view"
            center={center}
            markers={markers}
            zoom={13}
            routing
            origin={origin}
            routeProfile={profile}
            onRoute={handleRoute}
            onRouteError={handleRouteError}
            allow3D
            allowSatellite
            legend={MAP_LEGEND}
            style={{ flex: 1 }}
          />

          <View style={styles.footer}>
            {locating ? (
              <View style={styles.footerRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.footerHint}>Finding your locationâ€¦</Text>
              </View>
            ) : !origin ? (
              <TouchableOpacity style={styles.footerRow} onPress={retryLocation}>
                <Ionicons name="location-outline" size={18} color={colors.primary} />
                <Text style={styles.footerLink}>
                  Enable location to get directions
                </Text>
              </TouchableOpacity>
            ) : routeError ? (
              <View style={styles.footerRow}>
                <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />
                <Text style={styles.footerError}>{routeError}</Text>
              </View>
            ) : routeInfo ? (
              <View style={styles.routeBox}>
                <Text style={styles.routeTitle} numberOfLines={1}>
                  {routeInfo.title || 'Selected boarding house'}
                </Text>
                <View style={styles.footerRow}>
                  <Ionicons name="navigate-outline" size={16} color={colors.primary} />
                  <Text style={styles.routeStat}>{formatDistance(routeInfo.distance)}</Text>
                  <Ionicons name="time-outline" size={16} color={colors.primary} />
                  <Text style={styles.routeStat}>{formatDuration(routeInfo.duration)}</Text>
                </View>
              </View>
            ) : (
              <View style={styles.footerRow}>
                <Ionicons name="information-circle-outline" size={18} color={colors.gray} />
                <Text style={styles.footerHint}>
                  {unpinned > 0
                    ? `Tap a pin for details, then "Directions". ${unpinned} house(s) still need a pin.`
                    : 'Tap a pin for details, then "Directions". Use 3D / Satellite to explore.'}
                </Text>
              </View>
            )}
          </View>
        </>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  headerTitle: { fontSize: typography.lg, fontWeight: typography.bold, color: colors.black },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  emptyText: { fontSize: typography.lg, fontWeight: typography.semibold, color: colors.darkGray, marginTop: spacing.md },
  emptySub: { fontSize: typography.sm, color: colors.gray, textAlign: 'center', marginTop: spacing.xs },
  profileRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  profileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: colors.primaryMuted,
  },
  profileChipActive: { backgroundColor: colors.primary },
  profileText: { fontSize: typography.xs, fontWeight: typography.semibold, color: colors.darkGray },
  profileTextActive: { color: colors.white },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.white,
  },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footerHint: { fontSize: typography.sm, color: colors.gray, flex: 1 },
  footerLink: { fontSize: typography.sm, color: colors.primary, fontWeight: typography.semibold },
  footerError: { fontSize: typography.sm, color: '#DC2626', flex: 1 },
  routeBox: { gap: 4 },
  routeTitle: { fontSize: typography.base, fontWeight: typography.bold, color: colors.black },
  routeStat: { fontSize: typography.sm, color: colors.darkGray, fontWeight: typography.semibold, marginRight: spacing.md },
});
