/**
 * Web stub for `react-native-google-mobile-ads`.
 *
 * The real package is native-only: its component specs import
 * `react-native/Libraries/Utilities/codegenNativeComponent`, which the web
 * bundler rejects outright ("Importing react-native internals is not supported
 * on web"). Every call site already require()s the package lazily and copes
 * with it being absent, but Metro resolves the literal module specifier at
 * build time regardless of the guards wrapped around it, so the web bundle has
 * to be pointed somewhere else entirely. See metro.config.js for the redirect.
 *
 * Exporting nothing usable is the point: `adsModule?.BannerAd ?? null` and
 * friends then take the "SDK unavailable" path they already have for Expo Go,
 * and adverts are simply absent on web.
 */

module.exports = {
  __isWebStub: true,
  default: null,
  AdEventType: null,
  AdsConsent: null,
  BannerAd: null,
  BannerAdSize: null,
  InterstitialAd: null,
  MaxAdContentRating: null,
  NativeAd: null,
  NativeAdView: null,
  NativeAsset: null,
  NativeAssetType: null,
  NativeMediaView: null,
  RewardedAd: null,
  TestIds: null,
};
