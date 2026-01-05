import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { MarketplaceCard } from '../../components/Card';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { MarketplaceItem } from '../../types';
import { colors, typography, spacing, gradients, borderRadius } from '../../theme';

export const MarketplaceScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<string | null>(null);
  const [canUpload, setCanUpload] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');

  useEffect(() => {
    fetchItems();
    checkUploadPermission();
  }, [filter, searchQuery]);

  const checkUploadPermission = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('can_upload_marketplace')
        .eq('id', user?.id)
        .single();

      if (error) throw error;
      setCanUpload(data?.can_upload_marketplace || false);
    } catch (error) {
      console.error('Error checking permission:', error);
    }
  };

  const fetchItems = async () => {
    try {
      let query = supabase
        .from('marketplace_items')
        .select('*')
        .eq('sold', false)
        .eq('pending_approval', false)
        .order('created_at', { ascending: false });

      if (filter) {
        query = query.eq('category', filter);
      }

      if (searchQuery.trim()) {
        query = query.ilike('title', `%${searchQuery.trim()}%`);
      }

      const { data, error } = await query;

      if (error) throw error;
      setItems(data || []);
    } catch (error) {
      console.error('Error fetching marketplace items:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchItems();
  };

  const categories = [
    { id: null, name: 'All', icon: 'grid' },
    { id: 'electronics', name: 'Electronics', icon: 'laptop' },
    { id: 'books', name: 'Books', icon: 'book' },
    { id: 'furniture', name: 'Furniture', icon: 'bed' },
    { id: 'clothing', name: 'Clothing', icon: 'shirt' },
    { id: 'other', name: 'Other', icon: 'ellipsis-horizontal' },
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Marketplace</Text>
        <TouchableOpacity 
          onPress={() => {
            if (canUpload) {
              navigation.navigate('AddMarketplaceItem');
            } else {
              navigation.navigate('RequestMarketplaceAccess');
            }
          }}
        >
          <Ionicons name="add-circle" size={24} color={canUpload ? colors.primary : colors.gray} />
        </TouchableOpacity>
      </View>

      <View style={[styles.searchContainer, { backgroundColor: theme.surface }]}>
        <View style={[styles.searchBar, { backgroundColor: theme.inputBackground }]}>
          <Ionicons name="search" size={20} color={theme.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search items..."
            placeholderTextColor={theme.placeholderText}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {!canUpload && (
        <TouchableOpacity 
          style={styles.requestAccessBanner}
          onPress={() => navigation.navigate('RequestMarketplaceAccess')}
        >
          <LinearGradient colors={gradients.secondary} style={styles.bannerGradient}>
            <Ionicons name="lock-closed" size={20} color={colors.white} />
            <Text style={styles.bannerText}>Request Access to Upload Items</Text>
            <Ionicons name="arrow-forward" size={20} color={colors.white} />
          </LinearGradient>
        </TouchableOpacity>
      )}

      <View style={[styles.categoriesContainer, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <View style={styles.categoriesHeader}>
          <FlatList
            horizontal
            data={categories}
            renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.categoryChip,
                filter === item.id && styles.categoryChipActive,
                filter !== item.id && { backgroundColor: theme.inputBackground },
              ]}
              onPress={() => setFilter(item.id)}
            >
              <Ionicons
                name={item.icon as any}
                size={16}
                color={filter === item.id ? colors.white : theme.textSecondary}
              />
              <Text
                style={[
                  styles.categoryText,
                  filter === item.id && styles.categoryTextActive,
                  filter !== item.id && { color: theme.textSecondary },
                ]}
              >
                {item.name}
              </Text>
            </TouchableOpacity>
          )}
          keyExtractor={(item) => item.id || 'all'}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesList}
        />
        
        {/* View Mode Toggle */}
        <TouchableOpacity
          style={[styles.viewToggleButton, { backgroundColor: theme.inputBackground }]}
          onPress={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
        >
          <Ionicons
            name={viewMode === 'grid' ? 'list' : 'grid'}
            size={20}
            color={colors.primary}
          />
        </TouchableOpacity>
        </View>
      </View>

      <FlatList
        data={items}
        renderItem={({ item }) => (
          <MarketplaceCard
            item={item}
            onPress={() => navigation.navigate('MarketplaceDetail', { itemId: item.id })}
            isListView={viewMode === 'list'}
          />
        )}
        keyExtractor={(item) => item.id}
        key={viewMode} // Force re-render when view mode changes
        numColumns={viewMode === 'grid' ? 2 : 1}
        contentContainerStyle={styles.listContent}
        columnWrapperStyle={viewMode === 'grid' ? styles.columnWrapper : undefined}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyState}>
              <Ionicons name="cart-outline" size={64} color={theme.textSecondary} />
              <Text style={[styles.emptyText, { color: theme.text }]}>No items available</Text>
              <Text style={[styles.emptySubtext, { color: theme.textSecondary }]}>Check back later for new listings</Text>
            </View>
          ) : null
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.md,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
  },
  backButton: {
    padding: spacing.xs,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
  },
  searchContainer: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.xl,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.base,
    paddingVertical: spacing.xs,
  },
  categoriesContainer: {
    backgroundColor: colors.white,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  categoriesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  categoriesList: {
    paddingHorizontal: spacing.lg,
    flexGrow: 0,
  },
  viewToggleButton: {
    padding: spacing.sm,
    borderRadius: 8,
    backgroundColor: colors.backgroundGray,
    marginRight: spacing.lg,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 20,
    backgroundColor: colors.backgroundGray,
    marginRight: spacing.sm,
  },
  categoryChipActive: {
    backgroundColor: colors.secondary,
  },
  categoryText: {
    fontSize: typography.sm,
    fontWeight: typography.medium,
    color: colors.darkGray,
    marginLeft: spacing.xs,
  },
  categoryTextActive: {
    color: colors.white,
  },
  listContent: {
    padding: spacing.lg,
  },
  columnWrapper: {
    justifyContent: 'space-between',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
    width: '100%',
  },
  emptyText: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.darkGray,
    marginTop: spacing.md,
  },
  emptySubtext: {
    fontSize: typography.sm,
    color: colors.gray,
    marginTop: spacing.xs,
  },
  requestAccessBanner: {
    marginHorizontal: spacing.lg,
    marginVertical: spacing.md,
    borderRadius: 12,
    overflow: 'hidden',
  },
  bannerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    gap: spacing.sm,
  },
  bannerText: {
    flex: 1,
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.white,
  },
});
