import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { MarketplaceItem } from '../../types';
import { RemoteImage, firstImage } from '../../components/RemoteImage';
import { colors, typography, spacing } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { LoadingState } from '../../components/LoadingState';

export const ManageMarketplaceScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'approved'>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchItems();
  }, [filter]);

  const fetchItems = async () => {
    try {
      let query = supabase
        .from('marketplace_items')
        .select('*')
        .order('created_at', { ascending: false });

      if (filter === 'pending') {
        query = query.eq('pending_approval', true);
      } else if (filter === 'approved') {
        query = query.eq('pending_approval', false);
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

  const approveItem = async (itemId: string) => {
    try {
      const { error } = await supabase
        .from('marketplace_items')
        .update({
          pending_approval: false,
          approved_by: user?.id,
          approved_at: new Date().toISOString(),
        })
        .eq('id', itemId);

      if (error) throw error;
      
      Alert.alert('Success', 'Item approved successfully');
      fetchItems();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    }
  };

  const deleteItem = async (itemId: string) => {
    Alert.alert(
      'Delete Item',
      'Are you sure you want to delete this item?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('marketplace_items')
                .delete()
                .eq('id', itemId);

              if (error) throw error;
              fetchItems();
            } catch (error: any) {
              Alert.alert('Error', error.message);
            }
          },
        },
      ]
    );
  };

  const renderItem = ({ item }: { item: MarketplaceItem }) => (
    <View style={[styles.itemCard, { backgroundColor: theme.card }]}>
      <RemoteImage uri={firstImage(item.images, 'marketplace')} style={styles.itemImage} fallbackIcon="cube-outline" />
      <View style={styles.itemInfo}>
        <Text style={[styles.itemTitle, { color: theme.text }]} numberOfLines={1}>{item.title}</Text>
        <Text style={[styles.itemCategory, { color: theme.textSecondary }]}>{item.category}</Text>
        <Text style={[styles.itemPrice, { color: theme.linkColor }]}>K{item.price}</Text>
        <View style={styles.statusRow}>
          {item.pending_approval && (
            <View style={[styles.badge, styles.pendingBadge]}>
              <Text style={styles.badgeText}>Pending Approval</Text>
            </View>
          )}
          {item.sold && (
            <View style={[styles.badge, styles.soldBadge]}>
              <Text style={styles.badgeText}>Sold</Text>
            </View>
          )}
        </View>
      </View>
      <View style={styles.actions}>
        {item.pending_approval && (
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: colors.success }]}
            onPress={() => approveItem(item.id)}
          >
            <Ionicons name="checkmark" size={18} color={colors.white} />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: colors.error }]}
          onPress={() => deleteItem(item.id)}
        >
          <Ionicons name="trash" size={18} color={colors.white} />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Manage Marketplace</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={[styles.filterContainer, { backgroundColor: theme.card }]}>
        <TouchableOpacity
          style={[styles.filterButton, { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray }, filter === 'all' && styles.filterButtonActive]}
          onPress={() => setFilter('all')}
        >
          <Text style={[styles.filterText, { color: theme.textSecondary }, filter === 'all' && styles.filterTextActive]}>
            All
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterButton, { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray }, filter === 'pending' && styles.filterButtonActive]}
          onPress={() => setFilter('pending')}
        >
          <Text style={[styles.filterText, { color: theme.textSecondary }, filter === 'pending' && styles.filterTextActive]}>
            Pending
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterButton, { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray }, filter === 'approved' && styles.filterButtonActive]}
          onPress={() => setFilter('approved')}
        >
          <Text style={[styles.filterText, { color: theme.textSecondary }, filter === 'approved' && styles.filterTextActive]}>
            Approved
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={items}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            fetchItems();
          }} />
        }
        ListEmptyComponent={
          loading ? (
            <LoadingState shape="list" count={6} style={styles.loadingSkeleton} />
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="cart-outline" size={64} color={theme.textTertiary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No items found</Text>
            </View>
          )
        }
      />
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  loadingSkeleton: { flex: 1, paddingTop: spacing.md },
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
    borderBottomColor: colors.borderGray,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
  },
  filterContainer: {
    flexDirection: 'row',
    padding: spacing.md,
    backgroundColor: colors.white,
    gap: spacing.sm,
  },
  filterButton: {
    flex: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: 8,
    backgroundColor: colors.backgroundGray,
    alignItems: 'center',
  },
  filterButtonActive: {
    backgroundColor: colors.primary,
  },
  filterText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.darkGray,
  },
  filterTextActive: {
    color: colors.white,
  },
  listContent: {
    padding: spacing.lg,
  },
  itemCard: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: 12,
    marginBottom: spacing.md,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  itemImage: {
    width: 100,
    height: 100,
  },
  itemInfo: {
    flex: 1,
    padding: spacing.md,
  },
  itemTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  itemCategory: {
    fontSize: typography.sm,
    color: colors.gray,
    marginBottom: spacing.xs,
    textTransform: 'capitalize',
  },
  itemPrice: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  statusRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 8,
  },
  pendingBadge: {
    backgroundColor: colors.warning,
  },
  soldBadge: {
    backgroundColor: colors.gray,
  },
  badgeText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  actions: {
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    gap: spacing.sm,
  },
  actionButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
  },
  emptyText: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.darkGray,
    marginTop: spacing.md,
  },
});



