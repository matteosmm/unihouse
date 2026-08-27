/**
 * Dynamic Expo config.
 *
 * Everything static lives in app.json. This file exists only to inject the
 * AdMob app IDs from the environment, because they must not be committed.
 *
 * WHY THE FUNCTION FORM
 *
 * This used to `require('./app.json')` directly. That works, but it is not how
 * Expo expects the two files to be combined, and expo-doctor flags it: it has
 * no way to tell a dynamic config that ignores the static one from a dynamic
 * config that reads it behind its back, so it warns on both.
 *
 * The documented shape is a function receiving the already-resolved static
 * config. Same result, and the tooling can now see that app.json is being
 * honoured. Note the return value is the config object itself - the function
 * form receives and returns the INNER object, so it must not be wrapped in
 * another `expo` key.
 */
module.exports = ({ config }) => {
  const buildProfile = process.env.EAS_BUILD_PROFILE || '';
  const isProductionBuild = buildProfile === 'production';
  const buildPlatform = process.env.EAS_BUILD_PLATFORM || '';

  const androidAppId = process.env.ADMOB_ANDROID_APP_ID;
  const iosAppId = process.env.ADMOB_IOS_APP_ID;

  // Fail the build rather than ship a release that silently cannot serve ads.
  if (isProductionBuild) {
    if (buildPlatform === 'android' && !androidAppId) {
      throw new Error('Missing ADMOB_ANDROID_APP_ID for Android production build.');
    }

    if (buildPlatform === 'ios' && !iosAppId) {
      throw new Error('Missing ADMOB_IOS_APP_ID for iOS production build.');
    }

    if (!buildPlatform && !androidAppId && !iosAppId) {
      throw new Error(
        'Missing AdMob App IDs for production build. Set ADMOB_ANDROID_APP_ID (Android) and/or ADMOB_IOS_APP_ID (iOS).'
      );
    }
  }

  const plugins = [...(config.plugins || [])];
  const admobPluginIndex = plugins.findIndex((plugin) =>
    Array.isArray(plugin)
      ? plugin[0] === 'react-native-google-mobile-ads'
      : plugin === 'react-native-google-mobile-ads'
  );

  const admobPluginConfig = {
    delayAppMeasurementInit: true,
    optimizeInitialization: true,
    optimizeAdLoading: true,
    userTrackingUsageDescription:
      'This identifier will be used to deliver relevant ads to you.',
    // Omitted rather than set to undefined when absent, so a missing id is a
    // missing key and the plugin falls back to its own default.
    ...(androidAppId ? { androidAppId } : {}),
    ...(iosAppId ? { iosAppId } : {}),
  };

  // app.json lists the plugin as a bare string. Replace that entry in place so
  // its position in the plugin order is preserved - plugin order affects how
  // the native project is generated.
  if (admobPluginIndex >= 0) {
    plugins[admobPluginIndex] = ['react-native-google-mobile-ads', admobPluginConfig];
  } else {
    plugins.push(['react-native-google-mobile-ads', admobPluginConfig]);
  }

  return {
    ...config,
    plugins,
  };
};
