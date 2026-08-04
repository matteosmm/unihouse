import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Constants from 'expo-constants';
import { getAdUnitId } from '../config/admob';
import { AdErrorBoundary } from './AdErrorBoundary';
import { borderRadius, colors, spacing, typography } from '../theme';

/**
 * Resolve the ads SDK once, guarded. Requiring it during render meant a
 * missing native module threw mid-render and unmounted the surrounding
 * screen instead of just dropping the advert.
 */
let NativeAdView: any = null;
let NativeAsset: any = null;
let NativeAssetType: any = null;
let NativeMediaView: any = null;

try {
  const adsModule = require('react-native-google-mobile-ads');
  NativeAdView = adsModule?.NativeAdView ?? null;
  NativeAsset = adsModule?.NativeAsset ?? null;
  NativeAssetType = adsModule?.NativeAssetType ?? null;
  NativeMediaView = adsModule?.NativeMediaView ?? null;
} catch (error) {
  console.warn('[AdMob] Ads SDK unavailable; native ads disabled.', error);
}

type NativeFeedAdProps = {
  showLabel?: boolean;
};

export const NativeFeedAd: React.FC<NativeFeedAdProps> = ({ showLabel = true }) => {
  const [nativeAd, setNativeAd] = useState<any>(null);
  const [failedToLoad, setFailedToLoad] = useState(false);
  const isExpoGo =
    (Constants as any).executionEnvironment === 'storeClient' ||
    Constants.appOwnership === 'expo';

  useEffect(() => {
    let isMounted = true;

    const loadNativeAd = async () => {
      if (isExpoGo) {
        return;
      }

      try {
        const adsModule = require('react-native-google-mobile-ads') as any;
        if (!adsModule?.NativeAd) {
          setFailedToLoad(true);
          return;
        }

        const ad = await adsModule.NativeAd.createForAdRequest(getAdUnitId('native'), {
          requestNonPersonalizedAdsOnly: true,
          keywords: ['student', 'rental', 'marketplace'],
        });

        if (isMounted) {
          setNativeAd(ad);
        }
      } catch (error) {
        console.warn('[AdMob] Native ad failed to load:', error);
        if (isMounted) {
          setFailedToLoad(true);
        }
      }
    };

    loadNativeAd();

    return () => {
      isMounted = false;
    };
  }, [isExpoGo]);

  if (isExpoGo || failedToLoad || !nativeAd) {
    return null;
  }

  // Resolved at module load (see the top of this file) so a missing native
  // module cannot throw mid-render and unmount the surrounding screen.
  if (!NativeAdView || !NativeAsset || !NativeAssetType || !NativeMediaView) {
    return null;
  }

  return (
    <AdErrorBoundary>
    <View style={styles.container}>
      {showLabel ? <Text style={styles.label}>Sponsored</Text> : null}
      <NativeAdView nativeAd={nativeAd} style={styles.nativeCard}>
        <NativeMediaView style={styles.media} />

        <View style={styles.content}>
          <NativeAsset assetType={NativeAssetType.HEADLINE}>
            <Text style={styles.headline} numberOfLines={2}>
              {nativeAd.headline}
            </Text>
          </NativeAsset>

          {nativeAd.body ? (
            <NativeAsset assetType={NativeAssetType.BODY}>
              <Text style={styles.body} numberOfLines={2}>
                {nativeAd.body}
              </Text>
            </NativeAsset>
          ) : null}

          {nativeAd.callToAction ? (
            <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
              <View style={styles.ctaButton}>
                <Text style={styles.ctaText}>{nativeAd.callToAction}</Text>
              </View>
            </NativeAsset>
          ) : null}
        </View>
      </NativeAdView>
    </View>
    </AdErrorBoundary>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: borderRadius.xl,
    backgroundColor: colors.white,
    padding: spacing.sm,
  },
  label: {
    alignSelf: 'flex-start',
    marginLeft: spacing.xs,
    marginBottom: spacing.xs,
    color: colors.gray,
    fontSize: typography.xs,
    fontWeight: typography.medium,
  },
  nativeCard: {
    borderRadius: borderRadius.lg,
    overflow: 'hidden',
    backgroundColor: '#F7F8FA',
  },
  media: {
    width: '100%',
    height: 180,
    backgroundColor: '#E5E7EB',
  },
  content: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  headline: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.black,
  },
  body: {
    fontSize: typography.sm,
    color: colors.gray,
    lineHeight: 18,
  },
  ctaButton: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primary,
    borderRadius: borderRadius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  ctaText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
});
