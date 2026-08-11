import Constants from 'expo-constants';
import { AdScreenKey, getAdUnitId, GLOBAL_INTERSTITIAL_COOLDOWN_MS, SCREEN_AD_RULES } from '../config/admob';

type ScreenStats = {
  transitionsSinceLastAd: number;
  lastShownAt: number;
  shownThisSession: number;
};

const isExpoGo =
  (Constants as any).executionEnvironment === 'storeClient' ||
  Constants.appOwnership === 'expo';

const screenStats: Record<AdScreenKey, ScreenStats> = {
  listings: { transitionsSinceLastAd: 0, lastShownAt: 0, shownThisSession: 0 },
  marketplace: { transitionsSinceLastAd: 0, lastShownAt: 0, shownThisSession: 0 },
  search: { transitionsSinceLastAd: 0, lastShownAt: 0, shownThisSession: 0 },
};

let globalLastShownAt = 0;
let initialized = false;
let isLoaded = false;
let isShowing = false;
let interstitial: any = null;
let unsubscribeInterstitialEvents: (() => void) | null = null;
let closeResolver: (() => void) | null = null;

const releaseCloseResolver = () => {
  if (closeResolver) {
    closeResolver();
    closeResolver = null;
  }
};

const ensureInterstitialInstance = (): void => {
  if (isExpoGo || interstitial) {
    return;
  }

  try {
    const adsModule = require('react-native-google-mobile-ads') as any;
    const InterstitialAd = adsModule.InterstitialAd;
    const AdEventType = adsModule.AdEventType;

    if (!InterstitialAd || !AdEventType) {
      return;
    }

    interstitial = InterstitialAd.createForAdRequest(getAdUnitId('interstitial'), {
      requestNonPersonalizedAdsOnly: true,
      keywords: ['student', 'rental', 'housing', 'marketplace'],
    });

    unsubscribeInterstitialEvents = interstitial.onAdEvent((type: string) => {
      if (type === AdEventType.LOADED) {
        isLoaded = true;
      }

      if (type === AdEventType.OPENED) {
        isShowing = true;
      }

      if (type === AdEventType.CLOSED) {
        isLoaded = false;
        isShowing = false;
        releaseCloseResolver();
        interstitial.load();
      }

      if (type === AdEventType.ERROR) {
        isLoaded = false;
        isShowing = false;
        releaseCloseResolver();
      }
    });
  } catch (error) {
    console.warn('[AdMob] Interstitial setup failed:', error);
  }
};

const canShowInterstitial = (screen: AdScreenKey): boolean => {
  if (!initialized || !isLoaded || isShowing) {
    return false;
  }

  const now = Date.now();
  const stats = screenStats[screen];
  const rules = SCREEN_AD_RULES[screen].interstitial;

  if (stats.shownThisSession >= rules.maxPerSession) {
    return false;
  }

  if (stats.transitionsSinceLastAd < rules.minTransitionsBeforeShow) {
    return false;
  }

  if (stats.lastShownAt > 0 && now - stats.lastShownAt < rules.cooldownMs) {
    return false;
  }

  if (globalLastShownAt > 0 && now - globalLastShownAt < GLOBAL_INTERSTITIAL_COOLDOWN_MS) {
    return false;
  }

  return true;
};

const markInterstitialShown = (screen: AdScreenKey): void => {
  const now = Date.now();
  const stats = screenStats[screen];

  stats.lastShownAt = now;
  stats.shownThisSession += 1;
  stats.transitionsSinceLastAd = 0;
  globalLastShownAt = now;
};

export const prepareInterstitialAds = (): void => {
  if (isExpoGo || initialized) {
    return;
  }

  ensureInterstitialInstance();

  if (!interstitial) {
    return;
  }

  initialized = true;
  interstitial.load();
};

export const maybeShowInterstitialAtTransition = async (screen: AdScreenKey): Promise<boolean> => {
  if (isExpoGo) {
    return false;
  }

  screenStats[screen].transitionsSinceLastAd += 1;

  if (!canShowInterstitial(screen) || !interstitial) {
    if (initialized && !isLoaded) {
      interstitial.load();
    }
    return false;
  }

  markInterstitialShown(screen);

  await new Promise<void>((resolve) => {
    closeResolver = resolve;

    const fallbackTimer = setTimeout(() => {
      if (closeResolver) {
        closeResolver = null;
        resolve();
      }
    }, 7000);

    const originalResolver = closeResolver;
    closeResolver = () => {
      clearTimeout(fallbackTimer);
      if (originalResolver) {
        originalResolver();
      }
    };

    try {
      interstitial.show();
    } catch (error) {
      console.warn('[AdMob] Failed to show interstitial:', error);
      clearTimeout(fallbackTimer);
      closeResolver = null;
      resolve();
    }
  });

  return true;
};

export const cleanupInterstitialAds = (): void => {
  if (unsubscribeInterstitialEvents) {
    unsubscribeInterstitialEvents();
    unsubscribeInterstitialEvents = null;
  }

  interstitial = null;
  isLoaded = false;
  isShowing = false;
  initialized = false;
  closeResolver = null;
};
