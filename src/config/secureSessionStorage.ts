import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

/**
 * Where the Supabase session lives.
 *
 * WHY NOT AsyncStorage
 *   AsyncStorage on Android is an unencrypted SQLite file in the app sandbox.
 *   The sandbox keeps other apps out, but it does not survive a rooted handset,
 *   an emulator, or `adb backup` on a device where backup is permitted - and
 *   what is sitting in there is a refresh token, which is a bearer credential
 *   for the account until it is revoked. On a payments app that is the whole
 *   account: reservations, payment history, the ability to spend.
 *
 *   expo-secure-store keeps values in the Android Keystore (and the iOS
 *   keychain), so the ciphertext in the backup is useless without hardware
 *   that stays on the device.
 *
 * WHY THE CHUNKING
 *   SecureStore refuses values larger than 2048 bytes. A Supabase session -
 *   access token, refresh token, and the serialised user - is regularly bigger
 *   than that, and the write fails with a warning rather than an exception, so
 *   the failure shows up later as a mysterious logout. Values are split across
 *   numbered chunks with a small manifest under the base key.
 *
 * WEB
 *   SecureStore is native-only. On web the app already runs in the browser's
 *   origin-isolated storage, so AsyncStorage (localStorage) is the only option
 *   and is used unchanged.
 */

const CHUNK_SIZE = 1800; // headroom under the 2048-byte limit
const isWeb = Platform.OS === 'web';

const manifestKey = (key: string) => `${key}.manifest`;
const chunkKey = (key: string, i: number) => `${key}.${i}`;

/** SecureStore rejects keys outside [A-Za-z0-9._-]; Supabase keys are URL-ish. */
const safeKey = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');

async function getItem(key: string): Promise<string | null> {
  if (isWeb) return AsyncStorage.getItem(key);

  const base = safeKey(key);

  const manifest = await SecureStore.getItemAsync(manifestKey(base));
  if (manifest) {
    const count = Number.parseInt(manifest, 10);
    if (!Number.isFinite(count) || count <= 0) return null;

    const parts: string[] = [];
    for (let i = 0; i < count; i++) {
      const part = await SecureStore.getItemAsync(chunkKey(base, i));
      // A missing chunk means a half-written session. Treat it as absent
      // rather than handing Supabase a truncated JSON blob to choke on.
      if (part == null) return null;
      parts.push(part);
    }
    return parts.join('');
  }

  // One-time migration: sessions written by an earlier build are still in
  // AsyncStorage. Move them across rather than signing everyone out on update.
  const legacy = await AsyncStorage.getItem(key);
  if (legacy != null) {
    await setItem(key, legacy);
    await AsyncStorage.removeItem(key);
    return legacy;
  }

  return null;
}

async function setItem(key: string, value: string): Promise<void> {
  if (isWeb) return AsyncStorage.setItem(key, value);

  const base = safeKey(key);

  // Clear first, so shrinking from 3 chunks to 2 cannot leave a stale third
  // that a later read would append.
  await removeItem(key);

  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += CHUNK_SIZE) {
    chunks.push(value.slice(i, i + CHUNK_SIZE));
  }

  for (let i = 0; i < chunks.length; i++) {
    await SecureStore.setItemAsync(chunkKey(base, i), chunks[i]);
  }
  await SecureStore.setItemAsync(manifestKey(base), String(chunks.length));
}

async function removeItem(key: string): Promise<void> {
  if (isWeb) return AsyncStorage.removeItem(key);

  const base = safeKey(key);

  const manifest = await SecureStore.getItemAsync(manifestKey(base));
  const count = manifest ? Number.parseInt(manifest, 10) : 0;

  if (Number.isFinite(count) && count > 0) {
    for (let i = 0; i < count; i++) {
      await SecureStore.deleteItemAsync(chunkKey(base, i));
    }
  }
  await SecureStore.deleteItemAsync(manifestKey(base));
}

/**
 * Matches the storage interface supabase-js expects. Every method swallows its
 * own failures: a Keystore hiccup must degrade to "no session" (a re-login),
 * never an unhandled rejection during app start.
 */
export const secureSessionStorage = {
  getItem: async (key: string): Promise<string | null> => {
    try {
      return await getItem(key);
    } catch (error) {
      console.warn('[auth] secure session read failed', error);
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    try {
      await setItem(key, value);
    } catch (error) {
      console.warn('[auth] secure session write failed', error);
    }
  },
  removeItem: async (key: string): Promise<void> => {
    try {
      await removeItem(key);
    } catch (error) {
      console.warn('[auth] secure session delete failed', error);
    }
  },
};
