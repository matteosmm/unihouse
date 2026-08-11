/**
 * Mapbox configuration.
 *
 * This is a PUBLIC access token (pk.*) and is safe to ship in the client — it
 * is used by Mapbox GL JS (rendered inside a WebView) to display maps and let
 * agents pin boarding-house locations. Do NOT put a secret (sk.*) token here.
 */
export const MAPBOX_PUBLIC_TOKEN =
  'pk.eyJ1IjoidW5paG91c2UxMDAiLCJhIjoiY21ubm42aDF3MDFhazJyc2MyMTc2ODgzbSJ9.d_Ps5vG7yO4K7NIuHc24WQ';

// Default map center (Ndola / Copperbelt, Zambia) used when a listing has no
// coordinates yet.
export const DEFAULT_MAP_CENTER = { latitude: -12.9587, longitude: 28.6366 };
