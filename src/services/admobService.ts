import Constants from 'expo-constants';

let initialized = false;

const isExpoGo =
  (Constants as any).executionEnvironment === 'storeClient' ||
  Constants.appOwnership === 'expo';

export const initializeGoogleMobileAds = async (): Promise<boolean> => {
  if (isExpoGo) {
    console.log('[AdMob] Expo Go detected. Skipping AdMob initialization.');
    return false;
  }

  if (initialized) {
    return true;
  }

  try {
    const adsModule = require('react-native-google-mobile-ads');
    const mobileAds = adsModule.default as () => {
      setRequestConfiguration: (config: Record<string, unknown>) => Promise<void>;
      initialize: () => Promise<void>;
    };
    const AdsConsent = adsModule.AdsConsent as {
      gatherConsent: (options?: Record<string, unknown>) => Promise<void>;
      getConsentInfo: () => Promise<{ canRequestAds: boolean }>;
    };
    const MaxAdContentRating = adsModule.MaxAdContentRating as { T: string };

    await AdsConsent.gatherConsent({
      tagForUnderAgeOfConsent: false,
    });

    const consentInfo = await AdsConsent.getConsentInfo();
    if (!consentInfo.canRequestAds) {
      console.log('[AdMob] Consent not granted yet. Ads initialization skipped.');
      return false;
    }

    await mobileAds().setRequestConfiguration({
      maxAdContentRating: MaxAdContentRating.T,
      tagForChildDirectedTreatment: false,
      tagForUnderAgeOfConsent: false,
    });

    await mobileAds().initialize();
    initialized = true;
    console.log('[AdMob] Google Mobile Ads initialized');
    return true;
  } catch (error) {
    console.error('[AdMob] Failed to initialize Google Mobile Ads:', error);
    return false;
  }
};

export const isGoogleMobileAdsInitialized = (): boolean => initialized;
