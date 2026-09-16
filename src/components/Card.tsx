import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, Pressable, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { RemoteImage, firstImage } from './RemoteImage';
import { colors, typography, spacing, borderRadius, shadows } from '../theme';
import { Listing, MarketplaceItem } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { isListingFavorited, toggleFavorite } from '../services/favoritesService';

export interface SpacesLabel {
  label: string;
  color: string;
  background: string;
  icon: keyof typeof Ionicons.glyphMap;
}

/**
 * How many spaces are left, in words.
 *
 * Exported because the same sentence has to appear on the card, in the map
 * popup and on the assistance's own listing rows - three places that had three
 * different phrasings for the same number, so a house could read "2/4 free" in
 * one place and "2 free" in another and look like different listings.
 *
 * Colour carries the urgency: green while there is room, amber on the last
 * one, red once it is full. `available` overrides the count, because an
 * assistance who marks a house unavailable means it, whatever the counter says.
 */
export const spacesLabel = (listing: Listing): SpacesLabel => {
  const free = Math.max(0, listing.available_rooms ?? 0);
  const total = Math.max(free, listing.total_rooms ?? free);
  const closed = listing.available === false || free === 0;

  if (closed) {
    return {
      label: 'No spaces left',
      color: '#B91C1C',
      background: 'rgba(254,226,226,0.95)',
      icon: 'close-circle',
    };
  }

  if (free === 1) {
    return {
      label: 'Last space',
      color: '#B45309',
      background: 'rgba(254,243,199,0.95)',
      icon: 'alert-circle',
    };
  }

  return {
    label: total > free ? `${free} of ${total} spaces` : `${free} spaces`,
    color: '#166534',
    background: 'rgba(220,252,231,0.95)',
    icon: 'bed',
  };
};

interface ListingCardProps {
  listing: Listing;
  onPress: () => void;
  compact?: boolean;
  immersive?: boolean;
  showFavorite?: boolean;
  onFavoriteChange?: (isFavorited: boolean) => void;
}

export const ListingCard: React.FC<ListingCardProps> = ({ 
  listing, 
  onPress, 
  compact = false,
  immersive = false,
  showFavorite = true,
  onFavoriteChange,
}) => {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const [isFavorited, setIsFavorited] = useState(false);
  const [isToggling, setIsToggling] = useState(false);

  useEffect(() => {
    if (user?.id && showFavorite) {
      checkFavoriteStatus();
    }
  }, [user?.id, listing.id]);

  const checkFavoriteStatus = async () => {
    if (!user?.id) return;
    const favorited = await isListingFavorited(user.id, listing.id);
    setIsFavorited(favorited);
  };

  const handleFavoritePress = async () => {
    if (!user?.id || isToggling) return;
    
    setIsToggling(true);
    const result = await toggleFavorite(user.id, listing.id);
    
    if (result.success) {
      setIsFavorited(result.isFavorited);
      onFavoriteChange?.(result.isFavorited);
    }
    setIsToggling(false);
  };

  // The single most decision-relevant fact on a card - whether there is
  // anywhere left - so it is stated in words and colour-coded rather than left
  // as a bare fraction the reader has to interpret.
  const spaces = spacesLabel(listing);

  if (immersive) {
    const availableRooms = Math.max(0, listing.available_rooms ?? 0);
    const totalRooms = Math.max(1, listing.total_rooms ?? 1);
    const propertyType = listing.type.replace(/_/g, ' ');
    const proximity = listing.university_proximity === 'Both'
      ? 'CBU & Northrise'
      : listing.university_proximity || 'Campus';

    return (
      <Pressable
        style={[
          styles.card,
          styles.immersiveCard,
          { backgroundColor: theme.card },
          shadows.card,
          compact && styles.cardCompact,
          compact && { width: Math.min(420, Math.max(240, width * 0.72)) },
        ]}
        onPress={onPress}
      >
        <View style={styles.imageContainer}>
          <RemoteImage
            uri={firstImage(listing.images)}
            style={[styles.image, styles.immersiveImage, compact && styles.imageCompact]}
            resizeMode="cover"
            fallbackIcon="home-outline"
          />

          {/* Availability tick, top-left */}
          {listing.available && (
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark" size={12} color={colors.white} />
            </View>
          )}

          {/* Price pill, top-right */}
          <View style={styles.pricePill}>
            <Text style={styles.pricePillText} numberOfLines={1}>
              K{listing.price.toLocaleString()}
              <Text style={styles.pricePillUnit}> / Month</Text>
            </Text>
          </View>

          {/* Spaces left, bottom-left */}
          <View style={[styles.roomsPill, { backgroundColor: spaces.background }]}>
            <Ionicons name={spaces.icon} size={11} color={spaces.color} />
            <Text style={[styles.roomsPillText, { color: spaces.color }]}>{spaces.label}</Text>
          </View>

          {/* Favourite, bottom-right */}
          {showFavorite && user && (
            <TouchableOpacity
              style={styles.favoriteButton}
              onPress={handleFavoritePress}
              activeOpacity={0.8}
              disabled={isToggling}
              accessibilityLabel={isFavorited ? 'Remove from favourites' : 'Add to favourites'}
            >
              <View style={[styles.favoriteButtonInner, isFavorited && { backgroundColor: colors.error }]}>
                <Ionicons
                  name={isFavorited ? 'heart' : 'heart-outline'}
                  size={16}
                  color={colors.white}
                />
              </View>
            </TouchableOpacity>
          )}
        </View>

        <View style={[styles.content, compact && styles.contentCompact]}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>{listing.title}</Text>

          <View style={styles.locationRow}>
            <Ionicons name="location-outline" size={13} color={colors.gray} />
            <Text style={[styles.location, { color: theme.textSecondary }]} numberOfLines={1}>
              {listing.location}
            </Text>
          </View>

          <Text style={[styles.immersiveMetaLine, { color: theme.textSecondary }]} numberOfLines={1}>
            {propertyType} · {proximity}
          </Text>
        </View>
      </Pressable>
    );
  }
  
  return (
    <TouchableOpacity 
      style={[
        styles.card, 
        { backgroundColor: theme.card },
        shadows.card,
        compact && styles.cardCompact,
        compact && { width: Math.min(420, Math.max(240, width * 0.72)) },
      ]} 
      onPress={onPress} 
      activeOpacity={0.9}
    >
      <View style={styles.imageContainer}>
        <RemoteImage
          uri={firstImage(listing.images)}
          style={[styles.image, compact && styles.imageCompact]}
          resizeMode="cover"
          fallbackIcon="home-outline"
        />

        {/* Availability tick, top-left */}
        {listing.available && (
          <View style={styles.verifiedBadge}>
            <Ionicons name="checkmark" size={12} color={colors.white} />
          </View>
        )}

        {/* Price pill, top-right */}
        <View style={styles.pricePill}>
          <Text style={styles.pricePillText} numberOfLines={1}>
            K{listing.price.toLocaleString()}
            <Text style={styles.pricePillUnit}> / Month</Text>
          </Text>
        </View>

        {/* Spaces left, bottom-left */}
        <View style={[styles.roomsPill, { backgroundColor: spaces.background }]}>
          <Ionicons name={spaces.icon} size={11} color={spaces.color} />
          <Text style={[styles.roomsPillText, { color: spaces.color }]}>{spaces.label}</Text>
        </View>

        {/* Favourite, bottom-right — clear of the price pill */}
        {showFavorite && user && (
          <TouchableOpacity
            style={styles.favoriteButton}
            onPress={handleFavoritePress}
            activeOpacity={0.8}
            disabled={isToggling}
            accessibilityLabel={isFavorited ? 'Remove from favourites' : 'Add to favourites'}
          >
            <View style={[styles.favoriteButtonInner, isFavorited && { backgroundColor: colors.error }]}>
              <Ionicons
                name={isFavorited ? 'heart' : 'heart-outline'}
                size={16}
                color={colors.white}
              />
            </View>
          </TouchableOpacity>
        )}
      </View>

      <View style={[styles.content, compact && styles.contentCompact]}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {listing.title}
        </Text>

        <View style={styles.locationRow}>
          <Ionicons name="location-outline" size={13} color={colors.gray} />
          <Text style={[styles.location, { color: theme.textSecondary }]} numberOfLines={1}>
            {listing.location}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

interface MarketplaceCardProps {
  item: MarketplaceItem;
  onPress: () => void;
  isListView?: boolean;
}

export const MarketplaceCard: React.FC<MarketplaceCardProps> = ({ item, onPress, isListView = false }) => {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  // RemoteImage owns the failure state and draws its own placeholder, so the
  // old imageError flag and the via.placeholder.com round trip both go.
  const imageUri = firstImage(item.images, 'marketplace');
  
  if (isListView) {
    return (
      <TouchableOpacity 
        style={[styles.marketCardList, { backgroundColor: theme.card }, shadows.card]} 
        onPress={onPress} 
        activeOpacity={0.9}
      >
        <View style={styles.marketImageContainerList}>
          <RemoteImage
            uri={imageUri}
            style={styles.marketImageList}
            resizeMode="cover"
            fallbackIcon="cube-outline"
          />
          {item.sold && (
            <View style={styles.soldOverlay}>
              <Text style={styles.soldText}>SOLD</Text>
            </View>
          )}
        </View>
        <View style={styles.marketContentList}>
          <Text style={[styles.marketTitleList, { color: theme.text }]} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={[styles.marketDescriptionList, { color: theme.textSecondary }]} numberOfLines={2}>
            {item.description}
          </Text>
          <View style={styles.marketBottomRow}>
            <Text style={[styles.marketPrice, { color: theme.linkColor }]}>K{item.price.toLocaleString()}</Text>
            <View style={[styles.conditionBadge, { backgroundColor: colors.primaryMuted }]}>
              <Text style={[styles.conditionText, { color: colors.primary }]}>{item.condition}</Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity 
      style={[styles.marketCard, { width: Math.max(140, (width - spacing.xl * 2 - spacing.md) / 2), backgroundColor: theme.card }, shadows.card]}
      onPress={onPress} 
      activeOpacity={0.9}
    >
      <View style={styles.marketImageContainer}>
        <RemoteImage
          uri={imageUri}
          style={styles.marketImage}
          resizeMode="cover"
          fallbackIcon="cube-outline"
        />
        {item.sold && (
          <View style={styles.soldOverlay}>
            <Text style={styles.soldText}>SOLD</Text>
          </View>
        )}
      </View>
      <View style={styles.marketContent}>
        <Text style={[styles.marketTitle, { color: theme.text }]} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={[styles.marketPrice, { color: theme.linkColor }]}>K{item.price.toLocaleString()}</Text>
        <View style={[styles.conditionBadge, { backgroundColor: colors.primaryMuted }]}>
          <Text style={[styles.conditionText, { color: colors.primary }]}>{item.condition}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: colors.white,
    borderRadius: 22,
    marginBottom: spacing.md,
    overflow: 'hidden',
    padding: 8,
  },
  // --- Findora-style overlays -------------------------------------------
  verifiedBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pricePill: {
    position: 'absolute',
    top: 8,
    right: 8,
    maxWidth: '62%',
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pricePillText: {
    fontSize: 11,
    fontWeight: typography.bold,
    color: colors.black,
  },
  pricePillUnit: {
    fontSize: 9,
    fontWeight: typography.semibold,
    color: colors.secondaryText,
  },
  roomsPill: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  roomsPillText: {
    fontSize: 10,
    fontWeight: typography.bold,
    color: colors.black,
  },
  immersiveMetaLine: {
    fontSize: typography.xs,
    textTransform: 'capitalize',
    marginTop: 2,
  },
  cardCompact: {
    flexShrink: 0,
  },
  immersiveCard: {
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.2)',
  },
  imageContainer: {
    position: 'relative',
  },
  image: {
    width: '100%',
    height: 180,
    // Fully rounded and inset from the card edge, matching the reference.
    borderRadius: 18,
  },
  imageCompact: {
    height: 140,
  },
  immersiveImage: {
    height: 220,
  },
  imageOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
  },
  immersiveImageOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  favoriteButton: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    zIndex: 10,
  },
  favoriteButtonInner: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeBadge: {
    position: 'absolute',
    bottom: spacing.md,
    left: spacing.md,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
  },
  typeBadgeText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.black,
    textTransform: 'capitalize',
  },
  immersiveStatusBadge: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  immersiveStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  immersiveStatusText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.black,
  },
  immersiveActionRail: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    gap: spacing.sm,
  },
  immersiveActionBubble: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  content: {
    paddingHorizontal: 6,
    paddingTop: 10,
    paddingBottom: 4,
  },
  contentCompact: {
    paddingHorizontal: 6,
    paddingTop: 8,
    paddingBottom: 2,
  },
  title: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: 3,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  location: {
    fontSize: typography.sm,
    color: colors.gray,
    flex: 1,
  },
  detailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  immersiveTitleRowBase: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  immersiveMetricStrip: {
    marginTop: spacing.md,
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
  },
  immersiveMetricStripCell: {
    flex: 1,
    paddingHorizontal: spacing.xs,
  },
  immersiveMetricStripDivider: {
    width: 1,
    backgroundColor: 'rgba(148,163,184,0.25)',
  },
  immersiveMetricStripLabel: {
    fontSize: typography.xs,
    marginBottom: 2,
  },
  immersiveMetricStripValue: {
    fontSize: typography.sm,
    fontWeight: typography.bold,
  },
  detailChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    gap: spacing.xs,
  },
  detailText: {
    fontSize: typography.sm,
    fontWeight: typography.medium,
    color: colors.black,
  },
  priceContainer: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  price: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.primary,
  },
  priceLabel: {
    fontSize: typography.xs,
    color: colors.gray,
    marginLeft: 2,
  },
  marketCard: {
    backgroundColor: colors.white,
    borderRadius: borderRadius.xl,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  marketCardList: {
    width: '100%',
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: borderRadius.xl,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  marketImageContainer: {
    position: 'relative',
  },
  marketImageContainerList: {
    position: 'relative',
    width: 120,
  },
  marketImage: {
    width: '100%',
    height: 140,
  },
  marketImageList: {
    width: 120,
    height: 120,
  },
  soldOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  soldText: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.white,
    letterSpacing: 2,
  },
  marketContent: {
    padding: spacing.md,
  },
  marketContentList: {
    flex: 1,
    padding: spacing.md,
    justifyContent: 'space-between',
  },
  marketTitle: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
    minHeight: 36,
  },
  marketTitleList: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  marketDescriptionList: {
    fontSize: typography.sm,
    color: colors.gray,
    marginBottom: spacing.sm,
    lineHeight: 18,
  },
  marketBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  marketPrice: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.primary,
    marginBottom: spacing.sm,
  },
  conditionBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
  },
  conditionText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    textTransform: 'capitalize',
  },
});
