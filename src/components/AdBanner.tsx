import React, { useState } from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { getAdUnitId } from '../config/admob';
import { isExpoGo } from '../utils/expoEnv';
import { AdErrorBoundary } from './AdErrorBoundary';
import { colors, spacing, typography, borderRadius } from '../theme';

/**
 * Resolve the ads SDK ONCE, at module load, inside a try/catch.
 *
 * This used to be require()d inside render with no guard. When the native
 * module is unavailable — a build without the AdMob plugin, a failed link,
 * Expo Go — that require throws mid-render, which unmounts the whole screen
 * rather than just the advert. It presented as the home screen crashing
 * while scrolling.
 */
let BannerAd: React.ComponentType<any> | null = null;
let bannerSize: string | null = null;

try {
  const adsModule = require('react-native-google-mobile-ads');
  BannerAd = adsModule?.BannerAd ?? null;
  bannerSize = adsModule?.BannerAdSize?.ANCHORED_ADAPTIVE_BANNER ?? null;
} catch (error) {
  console.warn('[AdMob] Ads SDK unavailable; banners disabled.', error);
}

type AdBannerProps = {
  showLabel?: boolean;
};

export const AdBanner: React.FC<AdBannerProps> = ({ showLabel = true }) => {
  const [failedToLoad, setFailedToLoad] = useState(false);

  // Render nothing unless everything needed is genuinely present.
  if (failedToLoad || isExpoGo() || !BannerAd || !bannerSize) {
    return null;
  }

  const unitId = getAdUnitId('banner');
  if (!unitId) return null;

  const Banner = BannerAd;

  return (
    <AdErrorBoundary>
      <View style={styles.container}>
        {showLabel ? <Text style={styles.label}>Sponsored</Text> : null}
        <Banner
          unitId={unitId}
          size={bannerSize}
          onAdFailedToLoad={(error: any) => {
            console.warn('[AdMob] Banner failed to load:', error?.message);
            setFailedToLoad(true);
          }}
        />
      </View>
    </AdErrorBoundary>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    alignItems: 'center',
  },
  label: {
    alignSelf: 'flex-start',
    marginBottom: spacing.xs,
    marginLeft: spacing.sm,
    fontSize: typography.xs,
    color: colors.gray,
    fontWeight: typography.medium,
  },
});
