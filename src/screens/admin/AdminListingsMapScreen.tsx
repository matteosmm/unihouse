import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { colors, spacing, typography } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { MapboxWebMap, MapMarker, RouteInfo, RouteProfile } from '../../components/MapboxWebMap';
import { hasValidCoords, captureCurrentLocation, Coordinates } from '../../services/locationService';
import { useAuth } from '../../context/AuthContext';
import { listAgents } from '../../services/agentAdminService';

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

/**
 * Admin view of every pinned boarding house across all agents.
 *
 * Same map capabilities as the agent screen (3D terrain + extruded
 * buildings, satellite basemap, tap-a-pin routing), but scoped to all
 * listings and with the owning agent shown in each popup.
 */
export const AdminListingsMapScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const isMinister = user?.role === 'minister';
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
    try {
      const allowedAgentIds = isMinister ? (await listAgents()).map((agent) => agent.id) : null;
      if (isMinister && allowedAgentIds?.length === 0) {
        setMarkers([]);
        setUnpinned(0);
        return;
      }

      let query = supabase
        .from('listings')
        .select(
          'id, title, latitude, longitude, occupancy_status, available, price, location, pinned_address, type, available_rooms, total_rooms, occupied_until, owner_id'
        );
      if (allowedAgentIds) query = query.in('owner_id', allowedAgentIds);
      const { data, error } = await query;
      if (error) throw error;

      const rows = data ?? [];

      // Resolve owner names in one query rather than per-listing.
      const ownerIds = Array.from(
        new Set(rows.map((l: any) => l.owner_id).filter(Boolean))
      );
      const ownerNames = new Map<string, string>();
      if (ownerIds.length > 0) {
        const { data: owners } = await supabase
          .from('users')
          .select('id, full_name')
          .in('id', ownerIds);
        (owners ?? []).forEach((o: any) => ownerNames.set(o.id, o.full_name));
      }

      const pinned = rows.filter((l: any) => hasValidCoords(l.latitude, l.longitude));
      setUnpinned(rows.length - pinned.length);

      const pts: MapMarker[] = pinned.map((l: any) => {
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
              : undefined,
          address:
            [l.pinned_address || l.location, l.type ? String(l.type).replace('_', ' ') : null]
              .filter(Boolean)
              .join(' · ') || undefined,
          note: overdue
            ? 'Occupancy deadline passed'
            : ownerNames.get(l.owner_id)
            ? `Agent: ${ownerNames.get(l.owner_id)}`
            : undefined,
          color: status === 'available' ? '#10B981' : '#F59E0B',
        };
      });

      setMarkers(pts);
      if (pts.length > 0) setCenter({ latitude: pts[0].latitude, longitude: pts[0].longitude });
    } catch (error) {
      console.error('Error loading listings for admin map:', error);
    } finally {
      setLoading(false);
    }
  }, [isMinister]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const coords = await captureCurrentLocation();
      if (cancelled) return;
      if (coords) setOrigin({ latitude: coords.latitude, longitude: coords.longitude });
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
    if (coords) setOrigin({ latitude: coords.latitude, longitude: coords.longitude });
    else setRouteError('Location permission is needed to show directions.');
    setLocating(false);
  };

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>
          {isMinister ? 'CBU Boarding House Map' : 'Boarding House Map'}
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
          <Text style={[styles.emptyText, { color: theme.text }]}>No pinned listings</Text>
          <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
            {isMinister
              ? 'CBU Assistant listings appear here once their location is pinned.'
              : 'Listings appear here once an agent pins their location.'}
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
                  <Ionicons name={p.icon} size={15} color={active ? colors.white : theme.textSecondary} />
                  <Text style={[styles.profileText, { color: active ? colors.white : theme.textSecondary }]}>
                    {p.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
            <View style={styles.countPill}>
              <Text style={styles.countText}>{markers.length} pinned</Text>
            </View>
          </View>

          <MapboxWebMap
            mode="view"
            center={center}
            markers={markers}
            zoom={12}
            routing
            origin={origin}
            routeProfile={profile}
            onRoute={(info) => {
              setRouteError(null);
              setRouteInfo(info);
            }}
            onRouteError={(message) => {
              setRouteInfo(null);
              setRouteError(message);
            }}
            allow3D
            allowSatellite
            legend={MAP_LEGEND}
            style={{ flex: 1 }}
          />

          <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
            {locating ? (
              <View style={styles.footerRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.footerHint, { color: theme.textSecondary }]}>
                  Finding your location…
                </Text>
              </View>
            ) : !origin ? (
              <TouchableOpacity style={styles.footerRow} onPress={retryLocation}>
                <Ionicons name="location-outline" size={18} color={theme.linkColor} />
                <Text style={[styles.footerLink, { color: theme.linkColor }]}>Enable location to get directions</Text>
              </TouchableOpacity>
            ) : routeError ? (
              <View style={styles.footerRow}>
                <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
                <Text style={[styles.footerError, { color: colors.error }]}>{routeError}</Text>
              </View>
            ) : routeInfo ? (
              <View style={styles.routeBox}>
                <Text style={[styles.routeTitle, { color: theme.text }]} numberOfLines={1}>
                  {routeInfo.title || 'Selected boarding house'}
                </Text>
                <View style={styles.footerRow}>
                  <Ionicons name="navigate-outline" size={16} color={colors.primary} />
                  <Text style={[styles.routeStat, { color: theme.textSecondary }]}>
                    {formatDistance(routeInfo.distance)}
                  </Text>
                  <Ionicons name="time-outline" size={16} color={colors.primary} />
                  <Text style={[styles.routeStat, { color: theme.textSecondary }]}>
                    {formatDuration(routeInfo.duration)}
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.footerRow}>
                <Ionicons name="information-circle-outline" size={18} color={colors.gray} />
                <Text style={[styles.footerHint, { color: theme.textSecondary }]}>
                  {unpinned > 0
                    ? `${unpinned} listing(s) have no pin. Tap a pin for details and directions.`
                    : 'Tap a pin for details, then "Directions".'}
                </Text>
              </View>
            )}
          </View>
        </>
      )}
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  emptyText: { fontSize: typography.lg, fontWeight: typography.semibold, marginTop: spacing.md },
  emptySub: { fontSize: typography.sm, textAlign: 'center', marginTop: spacing.xs },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
  profileText: { fontSize: typography.xs, fontWeight: typography.semibold },
  countPill: {
    marginLeft: 'auto',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: colors.accentSoft,
  },
  countText: { fontSize: typography.xs, fontWeight: typography.bold, color: '#166534' },
  footer: { borderTopWidth: 1, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  footerHint: { fontSize: typography.sm, flex: 1 },
  footerLink: { fontSize: typography.sm, color: colors.primary, fontWeight: typography.semibold },
  footerError: { fontSize: typography.sm, flex: 1 },
  routeBox: { gap: 4 },
  routeTitle: { fontSize: typography.base, fontWeight: typography.bold },
  routeStat: { fontSize: typography.sm, fontWeight: typography.semibold, marginRight: spacing.md },
});
