const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

/**
 * Native-only packages, redirected to a stub when bundling for web.
 *
 * Guarding the call sites is not enough on its own: Metro builds its dependency
 * graph from the literal module specifier, so a `require('...')` sitting inside
 * a try/catch or behind a platform check is still resolved and bundled. For a
 * package that imports react-native internals, that fails the web build outright
 * rather than at runtime.
 */
const WEB_STUBS = {
  '@react-native-firebase/messaging': path.resolve(
    __dirname,
    'src/stubs/firebaseMessagingStub.js'
  ),
  'react-native-google-mobile-ads': path.resolve(
    __dirname,
    'src/stubs/googleMobileAdsStub.js'
  ),
};

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && WEB_STUBS[moduleName]) {
    return { type: 'sourceFile', filePath: WEB_STUBS[moduleName] };
  }

  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
