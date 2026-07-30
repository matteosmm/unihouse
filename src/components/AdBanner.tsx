import React, { useState } from 'react';
import { View, StyleSheet, Text } from 'react-native';
import Constants from 'expo-constants';
import { getAdUnitId } from '../config/admob';
import { colors, spacing, typography, borderRadius } from '../theme';

type AdBannerProps = {
  showLabel?: boolean;
};

export const AdBanner: React.FC<AdBannerProps> = ({ showLabel = true }) => {
  const [failedToLoad, setFailedToLoad] = useState(false);
  const isExpoGo =
    (Constants as any).executionEnvironment === 'storeClient' ||
    Constants.appOwnership === 'expo';

  if (failedToLoad || isExpoGo) {
    return null;
  }

  const adsModule = require('react-native-google-mobile-ads') as {
    BannerAd: React.ComponentType<any>;
    BannerAdSize: { ANCHORED_ADAPTIVE_BANNER: string };
  };
  const BannerAd = adsModule.BannerAd;
  const bannerSize = adsModule.BannerAdSize.ANCHORED_ADAPTIVE_BANNER;

  return (
    <View style={styles.container}>
      {showLabel ? <Text style={styles.label}>Sponsored</Text> : null}
      <BannerAd
        unitId={getAdUnitId('banner')}
        size={bannerSize}
        onAdFailedToLoad={(error) => {
          console.warn('[AdMob] Banner failed to load:', error?.message);
          setFailedToLoad(true);
        }}
      />
    </View>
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
