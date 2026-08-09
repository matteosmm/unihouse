import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Keyboard,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MapboxWebMap } from './MapboxWebMap';
import { colors, spacing, typography } from '../theme';
import { PlaceResult, reverseGeocode, searchPlaces } from '../services/geocodingService';
import { captureCurrentLocation, hasValidCoords } from '../services/locationService';

export interface PickedLocation {
  latitude: number;
  longitude: number;
  /** Reverse-geocoded street address. Null when Mapbox had nothing for the spot. */
  address: string | null;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onConfirm: (location: PickedLocation) => void;
  /** Existing pin, so reopening the picker resumes where it left off. */
  initial?: { latitude: number | null; longitude: number | null } | null;
  title?: string;
}

/**
 * Pin a boarding house, with search and address confirmation.
 *
 * The accuracy problem this solves: a coordinate that came from panning a map
 * by hand, with nothing to check it against. Two things fix that - typing a
 * place name instead of scrolling to it, and reverse-geocoding the result so
 * the person pinning sees the address they just chose. A wrong pin is obvious
 * when it says the wrong street.
 *
 * The address is advisory. Coordinates are what gets stored and routed on; the
 * address is stored alongside them for display and for exactly this
 * sanity-check.
 */
export const LocationPickerModal: React.FC<Props> = ({
  visible,
  onClose,
  onConfirm,
  initial,
  title = 'Pin the boarding house',
}) => {
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(
    hasValidCoords(initial?.latitude, initial?.longitude)
      ? { latitude: initial!.latitude as number, longitude: initial!.longitude as number }
      : null
  );
  const [address, setAddress] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);

  // Captured once per opening. Feeding live coordinates back as `center` would
  // rebuild the map's HTML on every tap.
  const [initialCenter, setInitialCenter] = useState<{
    latitude: number;
    longitude: number;
  } | null>(coords);

  // Camera moves that must NOT reload the map: search results and GPS. A tap on
  // the map is excluded - the pin is already where the finger went, and flying
  // to it would fight the user.
  const [focus, setFocus] = useState<{
    latitude: number;
    longitude: number;
    zoom?: number;
  } | null>(null);

  // One in-flight request per job. Without this, typing quickly leaves several
  // searches racing and the slowest response wins - results that do not match
  // what is in the box.
  const searchAbort = useRef<AbortController | null>(null);
  const reverseAbort = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      searchAbort.current?.abort();
      reverseAbort.current?.abort();
    },
    []
  );

  // Reopening with a different listing should not show the last one's pin.
  useEffect(() => {
    if (!visible) return;
    setQuery('');
    setResults([]);
    setFocus(null);
    if (hasValidCoords(initial?.latitude, initial?.longitude)) {
      const next = {
        latitude: initial!.latitude as number,
        longitude: initial!.longitude as number,
      };
      setCoords(next);
      setInitialCenter(next);
      void resolveAddress(next.latitude, next.longitude);
    } else {
      setCoords(null);
      setInitialCenter(null);
      setAddress(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const resolveAddress = useCallback(async (latitude: number, longitude: number) => {
    reverseAbort.current?.abort();
    const controller = new AbortController();
    reverseAbort.current = controller;

    setResolving(true);
    setAddress(null);
    try {
      const place = await reverseGeocode(latitude, longitude, controller.signal);
      if (!controller.signal.aborted) setAddress(place?.address ?? null);
    } finally {
      if (!controller.signal.aborted) setResolving(false);
    }
  }, []);

  // Debounced so a five-letter word is one request, not five.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setResults([]);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      searchAbort.current?.abort();
      const controller = new AbortController();
      searchAbort.current = controller;

      setSearching(true);
      try {
        const found = await searchPlaces(q, coords, controller.signal);
        if (!controller.signal.aborted) setResults(found);
      } catch {
        if (!controller.signal.aborted) setResults([]);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 350);

    return () => clearTimeout(timer);
    // `coords` only biases results; re-running on every pin move would fire a
    // search per tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const pickFromMap = (c: { latitude: number; longitude: number }) => {
    setCoords(c);
    void resolveAddress(c.latitude, c.longitude);
  };

  const pickFromSearch = (place: PlaceResult) => {
    Keyboard.dismiss();
    setCoords({ latitude: place.latitude, longitude: place.longitude });
    setFocus({ latitude: place.latitude, longitude: place.longitude, zoom: 17 });
    // Already geocoded - no need to ask again for the same point.
    setAddress(place.address || place.name);
    setResults([]);
    setQuery(place.name);
  };

  const useMyLocation = async () => {
    setLocating(true);
    try {
      const loc = await captureCurrentLocation();
      if (loc) {
        setCoords({ latitude: loc.latitude, longitude: loc.longitude });
        setFocus({ latitude: loc.latitude, longitude: loc.longitude, zoom: 18 });
        void resolveAddress(loc.latitude, loc.longitude);
      }
    } finally {
      setLocating(false);
    }
  };

  const confirm = () => {
    if (!coords) return;
    onConfirm({ ...coords, address });
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} hitSlop={10}>
            <Ionicons name="close" size={26} color={colors.black} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {title}
          </Text>
          <TouchableOpacity onPress={confirm} disabled={!coords} hitSlop={10}>
            <Text style={[styles.done, !coords && styles.doneDisabled]}>Done</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={18} color={colors.gray} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
              placeholder="Search a place, street or area"
              placeholderTextColor={colors.gray}
              autoCorrect={false}
              returnKeyType="search"
            />
            {searching ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : query.length > 0 ? (
              <TouchableOpacity onPress={() => setQuery('')} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={colors.gray} />
              </TouchableOpacity>
            ) : null}
          </View>

          <TouchableOpacity style={styles.gpsBtn} onPress={useMyLocation} disabled={locating}>
            {locating ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <Ionicons name="locate" size={18} color={colors.white} />
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.mapWrap}>
          {/* `center` is the INITIAL camera only and must not track `coords`:
              it is baked into the WebView's HTML, so changing it would reload
              the map on every tap. Later moves go through `focus`. */}
          <MapboxWebMap
            mode="pick"
            center={initialCenter ?? undefined}
            zoom={initialCenter ? 17 : 13}
            allowSatellite
            allow3D
            onPick={pickFromMap}
            focus={focus}
            style={styles.map}
          />

          {/* Results float over the map so the map never changes size while
              typing - a resize mid-search makes the pin jump. */}
          {results.length > 0 && (
            <View style={styles.results}>
              <FlatList
                data={results}
                keyExtractor={(item) => item.id}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => (
                  <TouchableOpacity style={styles.result} onPress={() => pickFromSearch(item)}>
                    <Ionicons name="location-outline" size={18} color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.resultName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.resultAddress} numberOfLines={1}>
                        {item.address}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}
              />
            </View>
          )}
        </View>

        <View style={styles.footer}>
          {coords ? (
            <>
              <View style={styles.addressRow}>
                <Ionicons name="pin" size={16} color={colors.primary} />
                {resolving ? (
                  <Text style={styles.addressPending}>Looking up the addressâ€¦</Text>
                ) : (
                  <Text style={styles.address} numberOfLines={2}>
                    {address ?? 'No street address here â€” check the pin is on the right building.'}
                  </Text>
                )}
              </View>
              <Text style={styles.coords}>
                {coords.latitude.toFixed(6)}, {coords.longitude.toFixed(6)}
              </Text>
            </>
          ) : (
            <Text style={styles.addressPending}>
              Search for the area, or tap the map to drop a pin.
            </Text>
          )}

          <TouchableOpacity
            style={[styles.confirmBtn, !coords && styles.confirmBtnDisabled]}
            onPress={confirm}
            disabled={!coords}
          >
            <Text style={styles.confirmText}>Use this location</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.black,
  },
  done: { fontSize: typography.base, fontWeight: typography.bold, color: colors.primary },
  doneDisabled: { color: colors.gray },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.backgroundGray,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    height: 46,
  },
  searchInput: { flex: 1, fontSize: typography.base, color: colors.black },
  gpsBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },

  mapWrap: { flex: 1 },
  map: { flex: 1 },
  results: {
    position: 'absolute',
    top: 0,
    left: spacing.lg,
    right: spacing.lg,
    maxHeight: 260,
    backgroundColor: colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.lightGray,
    overflow: 'hidden',
    ...Platform.select({
      android: { elevation: 6 },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.16,
        shadowRadius: 12,
      },
    }),
  },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  resultName: { fontSize: typography.base, fontWeight: typography.semibold, color: colors.black },
  resultAddress: { fontSize: typography.xs, color: colors.darkGray, marginTop: 1 },

  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
    gap: spacing.sm,
  },
  addressRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  address: { flex: 1, fontSize: typography.sm, color: colors.black, lineHeight: 19 },
  addressPending: { fontSize: typography.sm, color: colors.gray },
  coords: { fontSize: typography.xs, color: colors.gray, marginLeft: 24 },
  confirmBtn: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  confirmBtnDisabled: { opacity: 0.45 },
  confirmText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
});

export default LocationPickerModal;
