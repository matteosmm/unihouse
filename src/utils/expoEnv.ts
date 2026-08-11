import Constants from 'expo-constants';

/**
 * Reliable "am I running inside Expo Go?" check.
 *
 * IMPORTANT: `Constants.appOwnership === 'expo'` is NOT reliable on SDK 53+ —
 * it returns null in current Expo Go builds, which caused native-only APIs
 * (expo-notifications remote push, AdMob, etc.) to run in Expo Go and crash the
 * app to a red "[runtime not ready]" screen.
 *
 * `Constants.executionEnvironment === 'storeClient'` is the supported way to
 * detect Expo Go. We keep the legacy check as a fallback.
 */
export const isExpoGo = (): boolean => {
  try {
    const anyConstants = Constants as any;
    return (
      anyConstants.executionEnvironment === 'storeClient' ||
      anyConstants.appOwnership === 'expo'
    );
  } catch {
    return false;
  }
};
