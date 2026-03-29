import { Platform } from 'react-native';

export type AdUnitKey = 'banner' | 'interstitial' | 'native';
export type AdScreenKey = 'listings' | 'marketplace' | 'search';

type InterstitialScreenRule = {
  minTransitionsBeforeShow: number;
  cooldownMs: number;
  maxPerSession: number;
};

type NativeScreenRule = {
  enabled: boolean;
  interval: number;
  maxPerScreen: number;
};

type ScreenAdRule = {
  interstitial: InterstitialScreenRule;
  native: NativeScreenRule;
};

const productionAdUnits = {
  banner: 'ca-app-pub-1966499657455781/3855787082',
  interstitial: 'ca-app-pub-1966499657455781/3173260804',
  native: 'ca-app-pub-1966499657455781/4799267896',
};

const fallbackTestIds = {
  banner: Platform.select({
    android: 'ca-app-pub-3940256099942544/6300978111',
    ios: 'ca-app-pub-3940256099942544/2934735716',
    default: 'ca-app-pub-3940256099942544/6300978111',
  }) as string,
  interstitial: Platform.select({
    android: 'ca-app-pub-3940256099942544/1033173712',
    ios: 'ca-app-pub-3940256099942544/4411468910',
    default: 'ca-app-pub-3940256099942544/1033173712',
  }) as string,
  native: Platform.select({
    android: 'ca-app-pub-3940256099942544/2247696110',
    ios: 'ca-app-pub-3940256099942544/3986624511',
    default: 'ca-app-pub-3940256099942544/2247696110',
  }) as string,
};

const developmentAdUnits = {
  banner: fallbackTestIds.banner,
  interstitial: fallbackTestIds.interstitial,
  native: fallbackTestIds.native,
};

export const ADMOB_AD_UNITS = __DEV__ ? developmentAdUnits : productionAdUnits;

export const getAdUnitId = (adUnit: AdUnitKey): string => ADMOB_AD_UNITS[adUnit];

export const GLOBAL_INTERSTITIAL_COOLDOWN_MS = 90 * 1000;

export const SCREEN_AD_RULES: Record<AdScreenKey, ScreenAdRule> = {
  listings: {
    interstitial: {
      minTransitionsBeforeShow: 4,
      cooldownMs: 3 * 60 * 1000,
      maxPerSession: 3,
    },
    native: {
      enabled: true,
      interval: 5,
      maxPerScreen: 3,
    },
  },
  marketplace: {
    interstitial: {
      minTransitionsBeforeShow: 5,
      cooldownMs: 4 * 60 * 1000,
      maxPerSession: 2,
    },
    native: {
      enabled: true,
      interval: 6,
      maxPerScreen: 2,
    },
  },
  search: {
    interstitial: {
      minTransitionsBeforeShow: 6,
      cooldownMs: 5 * 60 * 1000,
      maxPerSession: 2,
    },
    native: {
      enabled: true,
      interval: 6,
      maxPerScreen: 2,
    },
  },
};
