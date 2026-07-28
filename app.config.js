const appJson = require('./app.json');

const config = appJson.expo;
const buildProfile = process.env.EAS_BUILD_PROFILE || '';
const isProductionBuild = buildProfile === 'production';
const buildPlatform = process.env.EAS_BUILD_PLATFORM || '';

const androidAppId = process.env.ADMOB_ANDROID_APP_ID;
const iosAppId = process.env.ADMOB_IOS_APP_ID;

if (isProductionBuild) {
  if (buildPlatform === 'android' && !androidAppId) {
    throw new Error(
      'Missing ADMOB_ANDROID_APP_ID for Android production build.'
    );
  }

  if (buildPlatform === 'ios' && !iosAppId) {
    throw new Error(
      'Missing ADMOB_IOS_APP_ID for iOS production build.'
    );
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
  ...(androidAppId ? { androidAppId } : {}),
  ...(iosAppId ? { iosAppId } : {}),
};

if (admobPluginIndex >= 0) {
  plugins[admobPluginIndex] = ['react-native-google-mobile-ads', admobPluginConfig];
} else {
  plugins.push(['react-native-google-mobile-ads', admobPluginConfig]);
}

module.exports = {
  expo: {
    ...config,
    plugins,
  },
};
