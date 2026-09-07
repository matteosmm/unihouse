import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Keyboard,
  Modal,
  Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { ListingCard, MarketplaceCard } from '../../components/Card';
import { AdBanner } from '../../components/AdBanner';
import { NativeFeedAd } from '../../components/NativeFeedAd';
import { SCREEN_AD_RULES } from '../../config/admob';
import { Listing, MarketplaceItem } from '../../types';
import { useTheme } from '../../context/ThemeContext';
import { maybeShowInterstitialAtTransition } from '../../services/interstitialAdService';
import { colors, gradients, spacing, typography } from '../../theme';
import { AnimatedLoader } from '../../components/AnimatedLoader';
import {
  searchListings,
  searchMarketplaceItems,
  ListingSearchFilter,
  MarketplaceSearchFilter,
} from '../../services/searchService';

type CategoryOption = {
  id: string;
  label: string;
  icon: string;
  type: 'all' | 'listings' | 'marketplace';
  listingFilter?: ListingSearchFilter;
  marketplaceFilter?: MarketplaceSearchFilter;
};

const CATEGORY_OPTIONS: CategoryOption[] = [
  { id: 'all', label: 'All', icon: 'search', type: 'all' },
  { id: 'listings', label: 'Listings', icon: 'home-outline', type: 'listings' },
  { id: 'rooms', label: 'Rooms', icon: 'bed-outline', type: 'listings', listingFilter: 'rooms' },
  {
    id: 'apartments',
    label: 'Apartments',
    icon: 'business-outline',
    type: 'listings',
    listingFilter: 'apartments',
  },
  { id: 'houses', label: 'Houses', icon: 'home', type: 'listings', listingFilter: 'houses' },
  { id: 'marketplace', label: 'Marketplace', icon: 'cart-outline', type: 'marketplace' },
  {
    id: 'electronics',
    label: 'Electronics',
    icon: 'laptop-outline',
    type: 'marketplace',
    marketplaceFilter: 'electronics',
  },
  { id: 'books', label: 'Books', icon: 'book-outline', type: 'marketplace', marketplaceFilter: 'books' },
  {
    id: 'furniture',
    label: 'Furniture',
    icon: 'cube-outline',
    type: 'marketplace',
    marketplaceFilter: 'furniture',
  },
  {
    id: 'clothing',
    label: 'Clothing',
    icon: 'shirt-outline',
    type: 'marketplace',
    marketplaceFilter: 'clothing',
  },
  { id: 'food', label: 'Food', icon: 'fast-food-outline', type: 'marketplace', marketplaceFilter: 'food' },
  { id: 'other', label: 'Other', icon: 'apps-outline', type: 'marketplace', marketplaceFilter: 'other' },
];

const POPULAR_TAGS = ['CBU', 'Affordable', 'Furnished', 'WiFi', 'Parking'];
const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_DELAY = 400;

export const SearchScreen = () => {
  const navigation = useNavigation();
  const { theme } = useTheme();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('all');
  const [recentSearches, setRecentSearches] = useState<string[]>([
    'Studio apartment CBU',
    'Furnished room',
    'Textbooks',
    'Laptop',
  ]);
  const [listings, setListings] = useState<Listing[]>([]);
  const [marketplaceItems, setMarketplaceItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New state for price and location filters
  const [showFilters, setShowFilters] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [location, setLocation] = useState('');
  const [showFirstTimePopup, setShowFirstTimePopup] = useState(false);

  const selectedCategory = useMemo(
    () => CATEGORY_OPTIONS.find((option) => option.id === selectedCategoryId) || CATEGORY_OPTIONS[0],
    [selectedCategoryId]
  );

  const isQueryShort = useMemo(() => {
    const trimmed = searchQuery.trim();
    return trimmed.length > 0 && trimmed.length < MIN_QUERY_LENGTH;
  }, [searchQuery]);

  const updateRecentSearches = useCallback((term: string) => {
    setRecentSearches((prev) => {
      const deduped = prev.filter((item) => item.toLowerCase() !== term.toLowerCase());
      return [term, ...deduped].slice(0, 6);
    });
  }, []);

  useEffect(() => {
    const checkFirstTimeUser = async () => {
      try {
        const hasSeenPopup = await AsyncStorage.getItem('hasSeenSearchPopup');
        if (!hasSeenPopup) {
          setShowFirstTimePopup(true);
        }
      } catch (error) {
        console.error('Error checking first-time user:', error);
      }
    };

    checkFirstTimeUser();
  }, []);

  const performSearch = useCallback(
    async (term: string) => {
      const trimmed = term.trim();

      if (trimmed.length < MIN_QUERY_LENGTH && minPrice.trim() === '' && maxPrice.trim() === '' && location.trim() === '') {
        setListings([]);
        setMarketplaceItems([]);
        setHasSearched(false);
        setLoading(false);
        return;
      }

      const shouldSearchListings = selectedCategory.type === 'all' || selectedCategory.type === 'listings';
      const shouldSearchMarketplace = selectedCategory.type === 'all' || selectedCategory.type === 'marketplace';

      const listingFilter = selectedCategory.listingFilter ?? null;
      const marketplaceFilter = selectedCategory.marketplaceFilter ?? null;

      // Prepare price and location filters
      const priceFilter = {
        min: minPrice.trim() ? parseFloat(minPrice) : null,
        max: maxPrice.trim() ? parseFloat(maxPrice) : null,
      };
      const locationFilter = location.trim() || null;

      setLoading(true);
      setError(null);

      try {
        const [listingResults, marketplaceResults] = await Promise.all([
          shouldSearchListings ? searchListings(trimmed, listingFilter, priceFilter, locationFilter) : Promise.resolve([]),
          shouldSearchMarketplace ? searchMarketplaceItems(trimmed, marketplaceFilter, priceFilter) : Promise.resolve([]),
        ]);

        setListings(listingResults);
        setMarketplaceItems(marketplaceResults);
        setHasSearched(true);
        updateRecentSearches(trimmed);
      } catch (err) {
        console.error('Search error:', err);
        setError('There was an issue searching. Please try again.');
      } finally {
        setLoading(false);
      }
    },
    [selectedCategory, updateRecentSearches, minPrice, maxPrice, location]
  );

  useEffect(() => {
    const trimmed = searchQuery.trim();
    const hasFilters = minPrice.trim() !== '' || maxPrice.trim() !== '' || location.trim() !== '';

    if (trimmed.length === 0 && !hasFilters) {
      setListings([]);
      setMarketplaceItems([]);
      setHasSearched(false);
      setError(null);
      setLoading(false);
      return;
    }

    if (trimmed.length < MIN_QUERY_LENGTH && !hasFilters) {
      setHasSearched(false);
      return;
    }

    const handler = setTimeout(() => {
      performSearch(trimmed);
    }, DEBOUNCE_DELAY);

    return () => clearTimeout(handler);
  }, [searchQuery, selectedCategory, performSearch, minPrice, maxPrice, location]);

  const handleCategoryPress = (categoryId: string) => {
    setSelectedCategoryId(categoryId);
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setMinPrice('');
    setMaxPrice('');
    setLocation('');
    setListings([]);
    setMarketplaceItems([]);
    setHasSearched(false);
    setError(null);
  };

  const handleSearchSubmit = () => {
    if (searchQuery.trim().length >= MIN_QUERY_LENGTH ||
        minPrice.trim() !== '' || maxPrice.trim() !== '' || location.trim() !== '') {
      performSearch(searchQuery);
    }
  };

  const handleDismissFirstTimePopup = async () => {
    try {
      await AsyncStorage.setItem('hasSeenSearchPopup', 'true');
      setShowFirstTimePopup(false);
    } catch (error) {
      console.error('Error saving popup preference:', error);
      setShowFirstTimePopup(false);
    }
  };

  const handleApplyFilters = () => {
    setShowFilters(false);
    performSearch(searchQuery);
  };

  const handleClearFilters = () => {
    setMinPrice('');
    setMaxPrice('');
    setLocation('');
    setShowFilters(false);
  };

  const handleRecentPress = (term: string) => {
    setSearchQuery(term);
  };

  const handleTagPress = (term: string) => {
    setSearchQuery(term);
  };

  const openListingResult = async (listing: Listing) => {
    await maybeShowInterstitialAtTransition('search');
    navigation.navigate('ListingDetail', { listing });
  };

  const openMarketplaceResult = async (itemId: string) => {
    await maybeShowInterstitialAtTransition('search');
    navigation.navigate('MarketplaceDetail', { itemId });
  };

  const renderListingResults = () => {
    if (listings.length === 0) {
      return (
        <View style={styles.emptySubset}>
          <Ionicons name="home-outline" size={48} color={theme.textSecondary} />
          <Text style={[styles.emptySubsetTitle, { color: theme.text }]}>No listings found</Text>
          <Text style={[styles.emptySubsetSubtitle, { color: theme.textSecondary }]}>Try a different keyword or category.</Text>
        </View>
      );
    }

    const nativeRules = SCREEN_AD_RULES.search.native;
    const listingResults: React.ReactElement[] = [];
    let nativeInserted = 0;

    listings.forEach((listing, index) => {
      listingResults.push(
        <View key={listing.id} style={styles.resultCard}>
          <ListingCard listing={listing} onPress={() => openListingResult(listing)} />
        </View>
      );

      if (
        nativeRules.enabled &&
        (index + 1) % nativeRules.interval === 0 &&
        nativeInserted < nativeRules.maxPerScreen
      ) {
        nativeInserted += 1;
        listingResults.push(
          <View key={`search-listings-native-${index}`} style={styles.inlineNativeAd}>
            <NativeFeedAd />
          </View>
        );
      }
    });

    return listingResults;
  };

  const renderMarketplaceResults = () => {
    if (marketplaceItems.length === 0) {
      return (
        <View style={styles.emptySubset}>
          <Ionicons name="cart-outline" size={48} color={theme.textSecondary} />
          <Text style={[styles.emptySubsetTitle, { color: theme.text }]}>No marketplace items found</Text>
          <Text style={[styles.emptySubsetSubtitle, { color: theme.textSecondary }]}>Adjust your search or check another category.</Text>
        </View>
      );
    }

    const nativeRules = SCREEN_AD_RULES.search.native;
    const marketplaceResults: React.ReactElement[] = [];
    let nativeInserted = 0;

    marketplaceItems.forEach((item, index) => {
      marketplaceResults.push(
        <View key={item.id} style={styles.resultCard}>
          <MarketplaceCard item={item} onPress={() => openMarketplaceResult(item.id)} />
        </View>
      );

      if (
        nativeRules.enabled &&
        (index + 1) % nativeRules.interval === 0 &&
        nativeInserted < nativeRules.maxPerScreen
      ) {
        nativeInserted += 1;
        marketplaceResults.push(
          <View key={`search-market-native-${index}`} style={styles.inlineNativeAd}>
            <NativeFeedAd />
          </View>
        );
      }
    });

    return marketplaceResults;
  };

  const shouldShowListings = selectedCategory.type === 'all' || selectedCategory.type === 'listings';
  const shouldShowMarketplace = selectedCategory.type === 'all' || selectedCategory.type === 'marketplace';

  const noResults =
    hasSearched &&
    !loading &&
    ((shouldShowListings ? listings.length === 0 : true) &&
      (shouldShowMarketplace ? marketplaceItems.length === 0 : true));

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.card,
            borderBottomColor: theme.border,
          },
        ]}
      >
        <Text style={[styles.headerTitle, { color: theme.text }]}>Search</Text>
      </View>

      <View
        style={[
          styles.searchContainer,
          {
            backgroundColor: theme.surface,
            borderColor: theme.border,
          },
        ]}
      >
        <Ionicons name="search" size={20} color={theme.textSecondary} style={styles.searchIcon} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="Search listings, items, or rooms..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholderTextColor={theme.textSecondary}
          returnKeyType="search"
          onSubmitEditing={handleSearchSubmit}
        />
        {(searchQuery.length > 0 || minPrice || maxPrice || location) && (
          <TouchableOpacity onPress={handleClearSearch}>
            <Ionicons name="close-circle" size={20} color={theme.textSecondary} />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.filterButton}
          onPress={() => setShowFilters(true)}
        >
          <Ionicons
            name="filter"
            size={20}
            color={(minPrice || maxPrice || location) ? colors.primary : theme.textSecondary}
          />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Categories</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.categoriesContainer}>
              {CATEGORY_OPTIONS.map((category) => {
                const isActive = category.id === selectedCategoryId;
                return (
                  <TouchableOpacity
                    key={category.id}
                    style={[
                      styles.categoryChip,
                      {
                        backgroundColor: isActive ? colors.primary : theme.surface,
                        borderColor: isActive ? colors.primary : theme.border,
                      },
                    ]}
                    onPress={() => handleCategoryPress(category.id)}
                    activeOpacity={0.9}
                  >
                    <Ionicons
                      name={category.icon as any}
                      size={18}
                      color={isActive ? colors.white : theme.text}
                    />
                    <Text
                      style={[
                        styles.categoryLabel,
                        {
                          color: isActive ? colors.white : theme.text,
                        },
                      ]}
                    >
                      {category.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        </View>

        {loading && (
          <AnimatedLoader
            variant="inline"
            message="Searching..."
            size={42}
            icon="search"
            style={styles.loadingRow}
          />
        )}

        {error && (
          <View style={styles.errorBanner}>
            <Ionicons name="warning-outline" size={18} color={colors.error} />
            <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
          </View>
        )}

        {isQueryShort && (
          <View style={styles.infoBanner}>
            <Ionicons name="information-circle-outline" size={18} color={theme.textSecondary} />
            <Text style={[styles.infoText, { color: theme.textSecondary }]}>Type at least {MIN_QUERY_LENGTH} characters to search.</Text>
          </View>
        )}

        {!hasSearched && !isQueryShort && searchQuery.trim().length === 0 && (
          <>
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Recent Searches</Text>
              {recentSearches.map((term, index) => (
                <TouchableOpacity
                  key={`${term}-${index}`}
                  style={[styles.recentItem, { backgroundColor: theme.card, borderColor: theme.border }]}
                  onPress={() => handleRecentPress(term)}
                  activeOpacity={0.9}
                >
                  <Ionicons name="time-outline" size={20} color={theme.textSecondary} />
                  <Text style={[styles.recentText, { color: theme.text }]}>{term}</Text>
                  <Ionicons name="arrow-forward" size={16} color={theme.textSecondary} />
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Popular Searches</Text>
              <View style={styles.tagsContainer}>
                {POPULAR_TAGS.map((tag) => (
                  <TouchableOpacity
                    key={tag}
                    style={[styles.tag, { backgroundColor: theme.surface, borderColor: theme.border }]}
                    onPress={() => handleTagPress(tag)}
                    activeOpacity={0.9}
                  >
                    <Text style={[styles.tagText, { color: theme.textSecondary }]}>{tag}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </>
        )}

        {hasSearched && !isQueryShort && (
          <View style={styles.resultsWrapper}>
            {shouldShowListings && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { marginBottom: 0, color: theme.text }]}>Listings</Text>
                  <Text style={[styles.sectionMeta, { color: theme.textSecondary }]}>{listings.length} found</Text>
                </View>
                <View>{renderListingResults()}</View>
              </View>
            )}

            {shouldShowMarketplace && (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { marginBottom: 0, color: theme.text }]}>Marketplace Items</Text>
                  <Text style={[styles.sectionMeta, { color: theme.textSecondary }]}>{marketplaceItems.length} found</Text>
                </View>
                <View>{renderMarketplaceResults()}</View>
              </View>
            )}

            {noResults && (
              <View style={styles.emptyResults}>
                <Ionicons name="search-outline" size={64} color={theme.textSecondary} />
                <Text style={[styles.emptyResultsTitle, { color: theme.text }]}>No matches found</Text>
                <Text style={[styles.emptyResultsSubtitle, { color: theme.textSecondary }]}>Try changing your search term or filters.</Text>
              </View>
            )}
          </View>
        )}

        <View style={styles.adBannerContainer}>
          <AdBanner showLabel={false} />
        </View>
      </ScrollView>

      {/* Filter Modal */}
      <Modal visible={showFilters} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.background }]}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Search Filters</Text>
              <TouchableOpacity onPress={() => setShowFilters(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <View style={styles.filterSection}>
                <Text style={[styles.filterTitle, { color: theme.text }]}>Price Range (ZMW)</Text>
                <View style={styles.priceInputs}>
                  <TextInput
                    style={[styles.priceInput, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }]}
                    placeholder="Min price"
                    value={minPrice}
                    onChangeText={setMinPrice}
                    keyboardType="numeric"
                    placeholderTextColor={theme.textSecondary}
                  />
                  <Text style={[styles.priceSeparator, { color: theme.textSecondary }]}>-</Text>
                  <TextInput
                    style={[styles.priceInput, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }]}
                    placeholder="Max price"
                    value={maxPrice}
                    onChangeText={setMaxPrice}
                    keyboardType="numeric"
                    placeholderTextColor={theme.textSecondary}
                  />
                </View>
              </View>

              <View style={styles.filterSection}>
                <Text style={[styles.filterTitle, { color: theme.text }]}>Location</Text>
                <TextInput
                  style={[styles.locationInput, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }]}
                  placeholder="Enter location (e.g., CBU, Lusaka)"
                  value={location}
                  onChangeText={setLocation}
                  placeholderTextColor={theme.textSecondary}
                />
              </View>
            </ScrollView>

            <View style={[styles.modalActions, { borderTopColor: theme.border }]}>
              <TouchableOpacity
                style={[styles.clearFiltersButton, { backgroundColor: theme.surface }]}
                onPress={handleClearFilters}
              >
                <Text style={[styles.clearFiltersText, { color: theme.textSecondary }]}>Clear All</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.applyFiltersButton, { backgroundColor: colors.primary }]}
                onPress={handleApplyFilters}
              >
                <Text style={[styles.applyFiltersText, { color: colors.white }]}>Apply Filters</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* First Time Popup */}
      <Modal visible={showFirstTimePopup} animationType="fade" transparent>
        <View style={styles.popupOverlay}>
          <View style={[styles.popupContent, { backgroundColor: theme.background }]}>
            <View style={styles.popupIcon}>
              <Ionicons name="search" size={48} color={colors.primary} />
            </View>
            <Text style={[styles.popupTitle, { color: theme.text }]}>Welcome to Search!</Text>
            <Text style={[styles.popupMessage, { color: theme.textSecondary }]}>
              Use our advanced search features to find exactly what you're looking for. Filter by price range and location to narrow down your results.
            </Text>
            <TouchableOpacity
              style={[styles.popupButton, { backgroundColor: colors.primary }]}
              onPress={handleDismissFirstTimePopup}
            >
              <Text style={[styles.popupButtonText, { color: colors.white }]}>Got it!</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    height: 50,
    gap: spacing.sm,
  },
  searchIcon: {
    marginRight: spacing.xs,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.base,
  },
  filterButton: {
    paddingHorizontal: spacing.xs,
  },
  content: {
    flex: 1,
  },
  section: {
    marginBottom: spacing['2xl'],
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionMeta: {
    fontSize: typography.sm,
  },
  categoriesContainer: {
    flexDirection: 'row',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 999,
    borderWidth: 1,
    gap: spacing.xs,
  },
  categoryLabel: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  loadingText: {
    fontSize: typography.sm,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: 12,
    backgroundColor: 'rgba(220, 38, 38, 0.1)',
  },
  errorText: {
    fontSize: typography.sm,
    flex: 1,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: 12,
  },
  infoText: {
    fontSize: typography.sm,
    flex: 1,
  },
  recentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.xs,
    borderRadius: 12,
    borderWidth: 1,
  },
  recentText: {
    flex: 1,
    fontSize: typography.base,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  tag: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 20,
    borderWidth: 1,
  },
  tagText: {
    fontSize: typography.sm,
  },
  resultsWrapper: {
    gap: spacing['2xl'],
  },
  adBannerContainer: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.xl,
  },
  resultCard: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  inlineNativeAd: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  emptySubset: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  emptySubsetTitle: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
  },
  emptySubsetSubtitle: {
    fontSize: typography.sm,
    textAlign: 'center',
  },
  emptyResults: {
    alignItems: 'center',
    paddingVertical: spacing['2xl'],
    gap: spacing.sm,
  },
  emptyResultsTitle: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
  },
  emptyResultsSubtitle: {
    fontSize: typography.sm,
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '70%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
  },
  modalBody: {
    padding: spacing.lg,
  },
  filterSection: {
    marginBottom: spacing.lg,
  },
  filterTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    marginBottom: spacing.md,
  },
  priceInputs: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  priceInput: {
    flex: 1,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.base,
  },
  priceSeparator: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  locationInput: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.base,
  },
  modalActions: {
    flexDirection: 'row',
    borderTopWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  clearFiltersButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: 8,
  },
  clearFiltersText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  applyFiltersButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderRadius: 8,
  },
  applyFiltersText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  popupOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  popupContent: {
    borderRadius: 20,
    padding: spacing['2xl'],
    alignItems: 'center',
    maxWidth: 320,
    width: '100%',
  },
  popupIcon: {
    marginBottom: spacing.md,
  },
  popupTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  popupMessage: {
    fontSize: typography.sm,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.lg,
  },
  popupButton: {
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: 25,
    minWidth: 120,
    alignItems: 'center',
  },
  popupButtonText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
});
