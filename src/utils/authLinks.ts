import { Linking } from 'react-native';

/**
 * Deep links used by the Supabase auth emails.
 *
 * The scheme is declared in app.json ("scheme": "unihouse"). Expo Go serves a
 * different scheme, so recovery can only be exercised in a real build - a dev
 * client or the preview APK - not in Expo Go.
 */
export const APP_SCHEME = 'unihouse';
export const RESET_PASSWORD_REDIRECT = `${APP_SCHEME}://reset-password`;

export type RecoveryTokens = {
  access_token: string;
  refresh_token: string;
};

export type RecoveryLinkResult = {
  /** Authorization code returned by Supabase when the client uses PKCE. */
  code: string | null;
  /** Legacy implicit-flow tokens retained for older links/builds. */
  tokens: RecoveryTokens | null;
  error: string | null;
};

/**
 * Pull the recovery proof out of a link Supabase sent us.
 *
 * Supabase verifies the emailed token on its own domain and then redirects to
 * `redirectTo`. PKCE sends a short-lived authorization code that the app must
 * exchange; older implicit-flow links carry session tokens directly.
 *
 *   PKCE      unihouse://reset-password?code=...
 *   implicit  unihouse://reset-password#access_token=...&refresh_token=...&type=recovery
 *   errors    unihouse://reset-password#error=...&error_description=...
 *
 * Both query and fragment parameters are accepted during the rollout so links
 * requested by older app builds continue to work.
 */
export const parseRecoveryLink = (
  url: string
): RecoveryLinkResult => {
  if (!url) return { code: null, tokens: null, error: null };

  const hashIndex = url.indexOf('#');
  const queryIndex = url.indexOf('?');

  const collect = (segment: string): URLSearchParams => new URLSearchParams(segment);

  const fromHash = hashIndex >= 0 ? collect(url.slice(hashIndex + 1)) : new URLSearchParams();
  const fromQuery =
    queryIndex >= 0
      ? collect(url.slice(queryIndex + 1, hashIndex >= 0 ? hashIndex : undefined))
      : new URLSearchParams();

  const read = (key: string) => fromHash.get(key) ?? fromQuery.get(key);

  const errorDescription = read('error_description') ?? read('error');
  if (errorDescription) {
    // Expired links are the common case here and the message Supabase returns
    // ("Email link is invalid or has expired") is already user-readable.
    return { code: null, tokens: null, error: errorDescription.replace(/\+/g, ' ') };
  }

  const code = read('code');
  if (code) return { code, tokens: null, error: null };

  const access_token = read('access_token');
  const refresh_token = read('refresh_token');

  if (!access_token || !refresh_token) return { code: null, tokens: null, error: null };

  return { code: null, tokens: { access_token, refresh_token }, error: null };
};

/** True when the link is the password recovery one rather than any other. */
export const isRecoveryLink = (url: string): boolean =>
  url.includes('reset-password') || url.includes('type=recovery');

/**
 * The link that opened the app, if it was a cold start. Returns null when the
 * app was already running - that case arrives through the 'url' event instead.
 */
export const getInitialLink = async (): Promise<string | null> => {
  try {
    return await Linking.getInitialURL();
  } catch {
    return null;
  }
};
