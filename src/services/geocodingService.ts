import { MAPBOX_PUBLIC_TOKEN, DEFAULT_MAP_CENTER } from '../config/mapbox';

/**
 * Mapbox Geocoding.
 *
 * Two jobs, both about getting a listing's location right:
 *
 *   searchPlaces  - type a place name, get coordinates. Most bad pins come from
 *                   panning a map by hand; typing is simply more accurate.
 *   reverseGeocode - turn a dropped pin into a street address, so an agent who
 *                   pinned the wrong building sees it immediately and a student
 *                   sees "Plot 4123, Chelstone" rather than a bare dot.
 *
 * Uses the same public pk token as the map. Mapbox's free tier allows 100,000
 * geocoding requests a month; this costs roughly one request per listing
 * created plus a handful per search, which is nowhere near it.
 */

const BASE = 'https://api.mapbox.com/search/geocode/v6';

/** Bias everything to Zambia - a bare "Chelstone" matches in several countries. */
const COUNTRY = 'zm';

export interface PlaceResult {
  id: string;
  /** Short name, e.g. "Chelstone". */
  name: string;
  /** Full address line, e.g. "Chelstone, Lusaka, Zambia". */
  address: string;
  latitude: number;
  longitude: number;
  /** Mapbox feature type: address, street, neighborhood, place... */
  kind: string;
}

const buildAddress = (props: any): string => {
  // full_address is the most complete string Mapbox returns, but it is not
  // always present - fall back through the other forms rather than showing
  // "undefined" to an agent.
  return (
    props?.full_address ||
    props?.place_formatted ||
    props?.name_preferred ||
    props?.name ||
    ''
  );
};

const toPlace = (feature: any): PlaceResult | null => {
  const coords = feature?.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;

  const props = feature.properties ?? {};

  return {
    id: String(props.mapbox_id ?? feature.id ?? `${coords[0]},${coords[1]}`),
    name: props.name ?? buildAddress(props),
    address: buildAddress(props),
    longitude: Number(coords[0]),
    latitude: Number(coords[1]),
    kind: props.feature_type ?? 'place',
  };
};

/**
 * Search for a place by name.
 *
 * `proximity` biases results towards a point - pass the map's current centre so
 * searching "Riverside" from Ndola returns the Ndola one first.
 */
export const searchPlaces = async (
  query: string,
  proximity?: { latitude: number; longitude: number } | null,
  signal?: AbortSignal
): Promise<PlaceResult[]> => {
  const q = query.trim();
  if (q.length < 3) return [];

  const near = proximity ?? DEFAULT_MAP_CENTER;

  const url =
    `${BASE}/forward?q=${encodeURIComponent(q)}` +
    `&country=${COUNTRY}` +
    `&proximity=${near.longitude},${near.latitude}` +
    `&limit=6` +
    `&access_token=${MAPBOX_PUBLIC_TOKEN}`;

  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Search failed (HTTP ${res.status})`);

  const body = await res.json();
  return (body?.features ?? []).map(toPlace).filter(Boolean) as PlaceResult[];
};

/**
 * Turn coordinates into an address.
 *
 * Returns null rather than throwing: a pin with no resolvable address is still
 * a usable pin, and failing the whole pin-drop over a geocode would be worse
 * than showing coordinates alone.
 */
export const reverseGeocode = async (
  latitude: number,
  longitude: number,
  signal?: AbortSignal
): Promise<PlaceResult | null> => {
  try {
    const url =
      `${BASE}/reverse?longitude=${longitude}&latitude=${latitude}` +
      `&limit=1` +
      `&access_token=${MAPBOX_PUBLIC_TOKEN}`;

    const res = await fetch(url, { signal });
    if (!res.ok) return null;

    const body = await res.json();
    const feature = body?.features?.[0];
    if (!feature) return null;

    return toPlace(feature);
  } catch {
    return null;
  }
};
