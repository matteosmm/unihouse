import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import { ListingCard } from '../../components/Card';
import { AdBanner } from '../../components/AdBanner';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { getUserFavorites, removeFavorite, Favorite } from '../../services/favoritesService';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { useTabBarClearance } from '../../hooks/useTabBarClearance';

export const FavoritesScreen = ({ navigation }: any) => {
  const tabBarClearance = useTabBarClearance();
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchFavorites = async () => {
    if (!user?.id) return;
    try {
      const data = await getUserFavorites(user.id);
      setFavorites(data);
    } catch (error) {
      console.error('Error fetching favorites:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchFavorites();
    }, [user?.id])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchFavorites();
  };

  const handleRemoveFavorite = async (listingId: string) => {
    if (!user?.id) return;

    Alert.alert(
      'Remove Favorite',
      'Are you sure you want to remove this from your favorites?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            const success = await removeFavorite(user.id, listingId);
            if (success) {
              setFavorites((prev) => prev.filter((f) => f.listing_id !== listingId));
            } else {
              Alert.alert('Error', 'Failed to remove favorite');
            }
          },
        },
      ]
    );
  };

  const renderItem = ({ item }: { item: Favorite }) => {
    if (!item.listing) return null;

    return (
      <View style={styles.cardContainer}>
        <ListingCard
          listing={item.listing}
          onPress={() => navigation.navigate('ListingDetail', { listing: item.listing })}
        />
        <TouchableOpacity
          style={[styles.removeButton, { backgroundColor: colors.error }]}
          onPress={() => handleRemoveFavorite(item.listing_id)}
          activeOpacity={0.8}
        >
          <Ionicons name="heart-dislike" size={20} color={colors.white} />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.background, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>My Favorites</Text>
        <View style={styles.headerRight}>
          <View style={[styles.countBadge, { backgroundColor: colors.primaryMuted }]}>
            <Ionicons name="heart" size={14} color={colors.primary} />
            <Text style={[styles.countText, { color: colors.primary }]}>{favorites.length}</Text>
          </View>
        </View>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading favorites...</Text>
        </View>
      ) : (
        <FlatList
          data={favorites}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.listContent, { paddingBottom: tabBarClearance }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <View style={[styles.emptyIconContainer, { backgroundColor: colors.primaryMuted }]}>
                <Ionicons name="heart-outline" size={64} color={colors.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>No favorites yet</Text>
              <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                Start exploring listings and tap the heart icon to save your favorites
              </Text>
              <TouchableOpacity
                style={[styles.exploreButton, { backgroundColor: colors.primary }]}
                onPress={() => navigation.navigate('Listings')}
                activeOpacity={0.9}
              >
                <Text style={styles.exploreButtonText}>Explore Listings</Text>
              </TouchableOpacity>
            </View>
          }
          ListFooterComponent={
            <View style={styles.adBannerContainer}>
              <AdBanner showLabel={false} />
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 50,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
  },
  backButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  headerRight: { width: 40, alignItems: 'flex-end' },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    gap: spacing.xs,
  },
  countText: { fontSize: typography.sm, fontWeight: typography.semibold },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { marginTop: spacing.md, fontSize: typography.base },
  listContent: { padding: spacing.lg },
  adBannerContainer: { marginTop: spacing.sm },
  cardContainer: { position: 'relative', marginBottom: spacing.md },
  removeButton: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
    paddingHorizontal: spacing.xl,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  emptyTitle: { fontSize: typography.xl, fontWeight: typography.bold, marginBottom: spacing.sm },
  emptySubtitle: { fontSize: typography.base, textAlign: 'center', lineHeight: 22, marginBottom: spacing.xl },
  exploreButton: { paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: borderRadius.full },
  exploreButtonText: { color: colors.white, fontSize: typography.base, fontWeight: typography.semibold },
});
