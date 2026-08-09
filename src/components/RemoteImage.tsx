import React, { useEffect, useState } from 'react';
import { View, Image, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SUPABASE_URL } from '../config/supabase';
import { colors } from '../theme';

interface RemoteImageProps {
  /** Whatever the row holds: a full URL, a bare storage path, null, or ''. */
  uri?: string | null;
  style?: any;
  resizeMode?: 'cover' | 'contain' | 'center' | 'stretch';
  /** Bucket to resolve a bare storage path against. */
  bucket?: string;
  /** Icon drawn when there is nothing to show. */
  fallbackIcon?: keyof typeof Ionicons.glyphMap;
  /** Hide the spinner where the image is tiny (avatars, thumbnails). */
  showSpinner?: boolean;
}

/**
 * A remote image that admits when it has failed.
 *
 * Every render site in this app used a bare `<Image source={{ uri }} />`. That
 * has three failure modes, all of which end as a permanently blank rectangle
 * with nothing to tell the user - or the developer - that anything went wrong:
 *
 *   1. `uri` is null, undefined or '' - a listing whose images column is empty,
 *      or an item whose upload half-failed. React Native renders nothing.
 *   2. The row holds a bare storage path rather than a full URL. Older uploads
 *      and anything inserted by hand look like `abc123.jpg`, which is not a
 *      loadable URL.
 *   3. The request fails. Mobile data drops a request constantly, and a plain
 *      Image never retries - one blip and that image is blank until the screen
 *      is remounted.
 *
 * This handles all three: it resolves bare paths to public URLs, retries once
 * before giving up, and draws a real placeholder instead of a hole.
 *
 * Also replaces the via.placeholder.com fallbacks, which were a third-party
 * network round trip standing in for a missing image - so the "no image" case
 * needed working internet to show that there was no image.
 */
export const RemoteImage: React.FC<RemoteImageProps> = ({
  uri,
  style,
  resizeMode = 'cover',
  bucket = 'listings',
  fallbackIcon = 'image-outline',
  showSpinner = true,
}) => {
  const resolved = resolveUri(uri, bucket);

  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(Boolean(resolved));
  // Bumping this appends a query parameter, which makes the image cache treat
  // it as a new request rather than serving the failure back instantly.
  const [attempt, setAttempt] = useState(0);

  // A recycled list row hands the same component a different uri. Without this
  // the previous row's failure sticks to the new image.
  useEffect(() => {
    setFailed(false);
    setAttempt(0);
    setLoading(Boolean(resolved));
  }, [resolved]);

  if (!resolved || failed) {
    return (
      <View style={[styles.placeholder, style]}>
        <Ionicons name={fallbackIcon} size={26} color={colors.lightGray} />
      </View>
    );
  }

  return (
    <View style={[styles.wrap, style]}>
      <Image
        source={{ uri: attempt > 0 ? `${resolved}${separator(resolved)}retry=${attempt}` : resolved }}
        style={StyleSheet.absoluteFill}
        resizeMode={resizeMode}
        // Android decodes remote images at full resolution by default. A card
        // is ~320pt wide; a 3000px photo behind one costs roughly 36MB of
        // bitmap, and a screen of them is an out-of-memory kill. "resize" makes
        // Fresco downsample at decode time. Set here rather than per call site
        // so no future image can be added without it.
        resizeMethod="resize"
        // The default cross-fade re-composites the whole row on every image
        // that lands, which is visible as stutter while a list is scrolling.
        fadeDuration={0}
        onLoadEnd={() => setLoading(false)}
        onError={() => {
          // One retry. Most failures on mobile data are transient, and a single
          // repeat costs little; repeating forever would hammer the network on
          // a genuinely dead URL.
          if (attempt === 0) {
            setAttempt(1);
            return;
          }
          setLoading(false);
          setFailed(true);
        }}
      />
      {loading && showSpinner && (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      )}
    </View>
  );
};

const separator = (url: string) => (url.includes('?') ? '&' : '?');

/**
 * Turn whatever is in the database into something loadable.
 *
 * Returns null for anything unusable, so the caller draws a placeholder rather
 * than handing React Native a URI it will silently fail on.
 */
export const resolveUri = (uri?: string | null, bucket = 'listings'): string | null => {
  if (!uri) return null;

  const trimmed = String(uri).trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;

  // Already loadable: remote, local file, or an inline data URI.
  if (/^(https?:|file:|data:|content:|asset:)/i.test(trimmed)) return trimmed;

  // A bare storage path. Build the public URL by hand rather than calling
  // supabase.storage.getPublicUrl, which is synchronous but needs the client -
  // this runs during render, on every row of a list.
  if (!SUPABASE_URL) return null;
  const path = trimmed.replace(/^\/+/, '');
  return `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${path}`;
};

/** First usable image in a row's array, or null. */
export const firstImage = (images?: string[] | null, bucket = 'listings'): string | null => {
  if (!Array.isArray(images)) return null;
  for (const candidate of images) {
    const resolvedCandidate = resolveUri(candidate, bucket);
    if (resolvedCandidate) return resolvedCandidate;
  }
  return null;
};

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', backgroundColor: '#EDF1F0' },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EDF1F0',
    overflow: 'hidden',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default RemoteImage;
