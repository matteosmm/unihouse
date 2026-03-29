import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, Pressable, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, typography, spacing, borderRadius, shadows } from '../theme';
import { Listing, MarketplaceItem } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { isListingFavorited, toggleFavorite } from '../services/favoritesService';

const { width } = Dimensions.get('window');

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
  const { user } = useAuth();
  const [isFavorited, setIsFavorited] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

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

  if (immersive) {
    const tokenPrice = listing.price ? Math.max(50, Math.round(listing.price * 0.12)) : 50;

    return (
      <Pressable
        style={[
          styles.card,
          styles.immersiveCard,
          { backgroundColor: theme.card },
          shadows.card,
          compact && styles.cardCompact,
          isHovered && styles.immersiveCardHover,
        ]}
        onPress={onPress}
        onHoverIn={() => setIsHovered(true)}
        onHoverOut={() => setIsHovered(false)}
        onPressIn={() => setIsHovered(true)}
        onPressOut={() => setIsHovered(false)}
      >
        <View style={styles.imageContainer}>
          <Image
            source={{ uri: listing.images[0] || 'https://via.placeholder.com/400x250' }}
            style={[styles.image, styles.immersiveImage, compact && styles.imageCompact]}
            resizeMode="cover"
          />

          <LinearGradient
            colors={isHovered ? ['transparent', 'rgba(0,0,0,0.68)'] : ['transparent', 'rgba(0,0,0,0.12)']}
            style={styles.immersiveImageOverlay}
          />

          <View style={styles.immersiveStatusBadge}>
            <View style={styles.immersiveStatusDot} />
            <Text style={styles.immersiveStatusText}>Active</Text>
          </View>

          <View style={styles.immersiveActionRail}>
            <View style={styles.immersiveActionBubble}>
              <Ionicons name="link-outline" size={16} color={colors.white} />
            </View>

            {showFavorite && user ? (
              <TouchableOpacity
                style={styles.immersiveActionBubble}
                onPress={handleFavoritePress}
                activeOpacity={0.8}
                disabled={isToggling}
              >
                <Ionicons
                  name={isFavorited ? 'heart' : 'heart-outline'}
                  size={16}
                  color={colors.white}
                />
              </TouchableOpacity>
            ) : (
              <View style={styles.immersiveActionBubble}>
                <Ionicons name="heart-outline" size={16} color={colors.white} />
              </View>
            )}
          </View>

          {isHovered && (
            <View style={styles.immersiveOverlayContent}>
              <View style={styles.immersiveTitleRow}>
                <Text style={styles.immersiveTitle} numberOfLines={1}>{listing.title}</Text>
                <Text style={styles.immersivePrice}>K{listing.price.toLocaleString()}</Text>
              </View>

              <Text style={styles.immersiveLocation} numberOfLines={1}>{listing.location}</Text>

              <View style={styles.immersiveFeaturesRow}>
                <View style={styles.immersiveFeatureItem}>
                  <Ionicons name="bed-outline" size={14} color="rgba(255,255,255,0.9)" />
                  <Text style={styles.immersiveFeatureText}>{listing.bedrooms}</Text>
                </View>
                <View style={styles.immersiveFeatureItem}>
                  <Ionicons name="water-outline" size={14} color="rgba(255,255,255,0.9)" />
                  <Text style={styles.immersiveFeatureText}>{listing.bathrooms}</Text>
                </View>
                <View style={styles.immersiveFeatureItem}>
                  <Ionicons name="resize-outline" size={14} color="rgba(255,255,255,0.9)" />
                  <Text style={styles.immersiveFeatureText}>{listing.total_rooms}</Text>
                </View>
              </View>

              <View style={styles.immersiveMetricsRow}>
                <View style={styles.immersiveMetricCell}>
                  <Text style={styles.immersiveMetricLabel}>Token price</Text>
                  <Text style={styles.immersiveMetricValue}>K{tokenPrice}</Text>
                </View>
                <View style={styles.immersiveMetricDivider} />
                <View style={styles.immersiveMetricCell}>
                  <Text style={styles.immersiveMetricLabel}>Projected IRR</Text>
                  <Text style={styles.immersiveMetricValue}>18.9%</Text>
                </View>
                <View style={styles.immersiveMetricDivider} />
                <View style={styles.immersiveMetricCell}>
                  <Text style={styles.immersiveMetricLabel}>Projected APR</Text>
                  <Text style={styles.immersiveMetricValue}>15.2%</Text>
                </View>
              </View>
            </View>
          )}
        </View>

        {!isHovered && (
          <View style={[styles.content, compact && styles.contentCompact]}>
            <View style={styles.immersiveTitleRowBase}>
              <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>{listing.title}</Text>
              <Text style={styles.price}>K{listing.price.toLocaleString()}</Text>
            </View>

            <Text style={[styles.location, { color: theme.textSecondary }]} numberOfLines={1}>{listing.location}</Text>

            <View style={styles.detailsRow}>
              <View style={styles.detailChip}>
                <Ionicons name="bed-outline" size={14} color={colors.primary} />
                <Text style={[styles.detailText, { color: theme.text }]}>{listing.bedrooms}</Text>
              </View>
              <View style={styles.detailChip}>
                <Ionicons name="water-outline" size={14} color={colors.primary} />
                <Text style={[styles.detailText, { color: theme.text }]}>{listing.bathrooms}</Text>
              </View>
              <View style={styles.detailChip}>
                <Ionicons name="resize-outline" size={14} color={colors.primary} />
                <Text style={[styles.detailText, { color: theme.text }]}>{listing.total_rooms}</Text>
              </View>
            </View>

            <View style={[styles.immersiveMetricStrip, { backgroundColor: theme.inputBackground || colors.primarySoft }]}>
              <View style={styles.immersiveMetricStripCell}>
                <Text style={[styles.immersiveMetricStripLabel, { color: theme.textSecondary }]}>Token price</Text>
                <Text style={[styles.immersiveMetricStripValue, { color: theme.text }]}>K{tokenPrice}</Text>
              </View>
              <View style={styles.immersiveMetricStripDivider} />
              <View style={styles.immersiveMetricStripCell}>
                <Text style={[styles.immersiveMetricStripLabel, { color: theme.textSecondary }]}>Projected IRR</Text>
                <Text style={[styles.immersiveMetricStripValue, { color: theme.text }]}>18.9%</Text>
              </View>
              <View style={styles.immersiveMetricStripDivider} />
              <View style={styles.immersiveMetricStripCell}>
                <Text style={[styles.immersiveMetricStripLabel, { color: theme.textSecondary }]}>Projected APR</Text>
                <Text style={[styles.immersiveMetricStripValue, { color: theme.text }]}>15.2%</Text>
              </View>
            </View>
          </View>
        )}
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
      ]} 
      onPress={onPress} 
      activeOpacity={0.9}
    >
      <View style={styles.imageContainer}>
        <Image
          source={{ uri: listing.images[0] || 'https://via.placeholder.com/400x250' }}
          style={[styles.image, compact && styles.imageCompact]}
          resizeMode="cover"
        />
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.3)']}
          style={styles.imageOverlay}
        />
        {/* Favorite button */}
        {showFavorite && user && (
          <TouchableOpacity 
            style={styles.favoriteButton} 
            onPress={handleFavoritePress}
            activeOpacity={0.8}
            disabled={isToggling}
          >
            <View style={[
              styles.favoriteButtonInner,
              isFavorited && { backgroundColor: colors.error }
            ]}>
              <Ionicons 
                name={isFavorited ? "heart" : "heart-outline"} 
                size={18} 
                color={colors.white} 
              />
            </View>
          </TouchableOpacity>
        )}
        {/* Property type badge */}
        <View style={styles.typeBadge}>
          <Text style={styles.typeBadgeText}>
            {listing.type.replace(/_/g, ' ')}
          </Text>
        </View>
      </View>
      
      <View style={[styles.content, compact && styles.contentCompact]}>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {listing.title}
        </Text>
        
        <View style={styles.locationRow}>
          <Ionicons name="location" size={14} color={colors.primary} />
          <Text style={[styles.location, { color: theme.textSecondary }]} numberOfLines={1}>
            {listing.location}
          </Text>
        </View>

        <View style={styles.detailsRow}>
          <View style={styles.detailChip}>
            <Ionicons name="bed-outline" size={14} color={colors.primary} />
            <Text style={[styles.detailText, { color: theme.text }]}>{listing.bedrooms}</Text>
          </View>
          <View style={styles.detailChip}>
            <Ionicons name="water-outline" size={14} color={colors.primary} />
            <Text style={[styles.detailText, { color: theme.text }]}>{listing.bathrooms}</Text>
          </View>
          <View style={styles.priceContainer}>
            <Text style={styles.price}>K{listing.price.toLocaleString()}</Text>
            <Text style={[styles.priceLabel, { color: theme.textSecondary }]}>/month</Text>
          </View>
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
  const [imageError, setImageError] = useState(false);

  const imageUri = imageError 
    ? 'https://via.placeholder.com/200x150/E2E8F0/64748B?text=No+Image' 
    : (item.images[0] || 'https://via.placeholder.com/200x150/E2E8F0/64748B?text=No+Image');
  
  if (isListView) {
    return (
      <TouchableOpacity 
        style={[styles.marketCardList, { backgroundColor: theme.card }, shadows.card]} 
        onPress={onPress} 
        activeOpacity={0.9}
      >
        <View style={styles.marketImageContainerList}>
          <Image
            source={{ uri: imageUri }}
            style={styles.marketImageList}
            resizeMode="cover"
            onError={() => setImageError(true)}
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
            <Text style={styles.marketPrice}>K{item.price.toLocaleString()}</Text>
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
      style={[styles.marketCard, { backgroundColor: theme.card }, shadows.card]} 
      onPress={onPress} 
      activeOpacity={0.9}
    >
      <View style={styles.marketImageContainer}>
        <Image
          source={{ uri: imageUri }}
          style={styles.marketImage}
          resizeMode="cover"
          onError={() => setImageError(true)}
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
        <Text style={styles.marketPrice}>K{item.price.toLocaleString()}</Text>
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
    borderRadius: borderRadius['2xl'],
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  cardCompact: {
    width: width * 0.72,
  },
  immersiveCard: {
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.2)',
  },
  immersiveCardHover: {
    transform: [{ translateY: -2 }],
    borderColor: 'rgba(255,255,255,0.35)',
  },
  imageContainer: {
    position: 'relative',
  },
  image: {
    width: '100%',
    height: 180,
    borderTopLeftRadius: borderRadius['2xl'],
    borderTopRightRadius: borderRadius['2xl'],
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
    top: spacing.md,
    right: spacing.md,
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
    padding: spacing.lg,
  },
  contentCompact: {
    padding: spacing.md,
  },
  title: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.xs,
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
  immersiveOverlayContent: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
  },
  immersiveTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  immersiveTitle: {
    flex: 1,
    color: colors.white,
    fontSize: typography.xl,
    fontWeight: typography.bold,
  },
  immersivePrice: {
    color: colors.white,
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
  },
  immersiveLocation: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: typography.base,
    marginTop: spacing.xs,
  },
  immersiveFeaturesRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  immersiveFeatureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  immersiveFeatureText: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.medium,
  },
  immersiveMetricsRow: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: borderRadius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  immersiveMetricCell: {
    flex: 1,
    paddingHorizontal: spacing.xs,
  },
  immersiveMetricDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  immersiveMetricLabel: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: typography.xs,
    marginBottom: 2,
  },
  immersiveMetricValue: {
    color: colors.white,
    fontSize: typography.base,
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
    width: (width - spacing.xl * 2 - spacing.md) / 2,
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
