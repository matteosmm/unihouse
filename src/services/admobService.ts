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

    // On web this resolves to src/stubs/googleMobileAdsStub.js - the real SDK
    // is native-only. Bail cleanly rather than throwing off a null member.
    if (adsModule?.__isWebStub) {
      console.log('[AdMob] Ads SDK is native-only. Skipping initialization on web.');
      return false;
    }

    const mobileAds = adsModule.default as () => {
      setRequestConfiguration: (config: Record<string, unknown>) => Promise<void>;
      initialize: () => Promise<void>;
    };
    const AdsConsent = adsModule.AdsConsent as {
      gatherConsent: (options?: Record<string, unknown>) => Promise<void>;
      getConsentInfo: () => Promise<{ canRequestAds: boolean }>;
    };
    const MaxAdContentRating = adsModule.MaxAdContentRating as { T: string };

    // Consent gathering is best-effort.
    //
    // It only actually applies to EEA/UK users, but any failure here used to
    // abort the whole initialization: an AdMob account with no UMP form
    // configured throws "Publisher misconfiguration ... no form(s) configured
    // for the input app ID", which left interstitials silently disabled
    // app-wide while banners carried on working (they initialise the SDK
    // themselves). Ad requests already set requestNonPersonalizedAdsOnly, so
    // continuing without a consent form is safe.
    //
    // An explicit refusal is still honoured - only a broken or missing form
    // falls through.
    let canRequestAds = true;

    try {
      await AdsConsent.gatherConsent({
        tagForUnderAgeOfConsent: false,
      });

      const consentInfo = await AdsConsent.getConsentInfo();
      canRequestAds = consentInfo?.canRequestAds !== false;
    } catch (consentError) {
      console.warn(
        '[AdMob] Consent flow unavailable; continuing with non-personalised ads. ' +
          'Configure a UMP message in AdMob > Privacy & messaging to silence this.',
        consentError
      );
    }

    if (!canRequestAds) {
      console.log('[AdMob] Consent withheld by the user. Ads initialization skipped.');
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
