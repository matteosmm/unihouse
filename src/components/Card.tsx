import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, typography, spacing, borderRadius, shadows } from '../theme';
import { Listing, MarketplaceItem } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { isListingFavorited, toggleFavorite } from '../services/favoritesService';

const { width } = Dimensions.get('window');
const CARD_WIDTH = width - spacing.xl * 2;

interface ListingCardProps {
  listing: Listing;
  onPress: () => void;
  compact?: boolean;
  showFavorite?: boolean;
  onFavoriteChange?: (isFavorited: boolean) => void;
}

export const ListingCard: React.FC<ListingCardProps> = ({ 
  listing, 
  onPress, 
  compact = false,
  showFavorite = true,
  onFavoriteChange,
}) => {
  const { theme } = useTheme();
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
    width: CARD_WIDTH,
    backgroundColor: colors.white,
    borderRadius: borderRadius['2xl'],
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  cardCompact: {
    width: width * 0.72,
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
  imageOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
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
