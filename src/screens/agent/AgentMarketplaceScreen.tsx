import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Image,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { supabase } from '../../config/supabase';
import { useAuth } from '../../context/AuthContext';
import { MarketplaceItem } from '../../types';
import { AdBanner } from '../../components/AdBanner';
import { colors, gradients, spacing, typography } from '../../theme';
import { AgentScreenLayout } from '../../components/agent/AgentScreenLayout';
import { useTabBarClearance, useFabOffset } from '../../hooks/useTabBarClearance';
import { canAgentUpload, getTrialStatusInfo } from '../../utils/agentUtils';

const FALLBACK_IMAGE = require('../../../assets/icon.png');

const categories: { id: MarketplaceItem['category'] | null; name: string; icon: any }[] = [
  { id: null, name: 'All', icon: 'grid' },
  { id: 'electronics', name: 'Electronics', icon: 'phone-portrait' },
  { id: 'books', name: 'Books', icon: 'book' },
  { id: 'furniture', name: 'Furniture', icon: 'bed' },
  { id: 'clothing', name: 'Clothing', icon: 'shirt' },
  { id: 'other', name: 'Other', icon: 'ellipsis-horizontal' },
];

export const AgentMarketplaceScreen = () => {
  const navigation = useNavigation();
  const { user } = useAuth();
  // Floating tab bar is ~65px + bottom inset tall; without this the last
  // row sits underneath it.
  const tabBarClearance = useTabBarClearance();
  // Sits above the map FAB that AgentTabs renders on every agent tab.
  const fabBottom = useFabOffset(1);
  const [items, setItems] = useState<MarketplaceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<MarketplaceItem['category'] | null>(null);
  const [viewMode, setViewMode] = useState<'my' | 'all'>('my');

  const canUpload = useMemo(() => canAgentUpload(user), [user]);
  const trialStatus = useMemo(() => getTrialStatusInfo(user), [user]);

  const fetchItems = useCallback(async () => {
    if (!user?.id) {
      setItems([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      if (!refreshing) {
        setLoading(true);
      }

      let query = supabase
        .from('marketplace_items')
        .select('*');

      if (viewMode === 'my') {
        query = query.eq('seller_id', user.id);
      } else {
        query = query
          .eq('sold', false)
          .eq('pending_approval', false);
      }

      query = query.order('created_at', { ascending: false });

      if (categoryFilter) {
        query = query.eq('category', categoryFilter);
      }

      const { data, error } = await query;
      if (error) throw error;
      setItems(data || []);
    } catch (error) {
      console.error('Failed to load agent marketplace items', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [categoryFilter, refreshing, user?.id, viewMode]);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void fetchItems();
  }, [fetchItems]);

  const handleAddItem = () => {
    if (!canUpload) {
      if (trialStatus.trialEnded) {
        Alert.alert(
          'Trial Ended',
          trialStatus.message,
          [
            {
              text: 'Cancel',
              style: 'cancel',
            },
            {
              text: 'Subscribe',
              onPress: () => navigation.navigate('AgentBilling'),
            },
          ]
        );
      } else {
        Alert.alert(
          'Upload Restricted',
          'Marketplace uploads are restricted for your account. Contact support for assistance.'
        );
      }
      return;
    }

    navigation.navigate('AgentAddMarketplaceItem');
  };

  const renderItem = ({ item }: { item: MarketplaceItem }) => {
    const conditionLabel = item.condition.replace('-', ' ');

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.9}
        onPress={() => navigation.navigate('AgentMarketplaceDetail', { itemId: item.id })}
      >
        <Image source={item.images?.[0] ? { uri: item.images[0] } : FALLBACK_IMAGE} style={styles.cardImage} />
        <View style={styles.cardInfo}>
          <View style={styles.cardTitleRow}>
            <Text style={styles.cardTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={styles.cardPrice}>K{item.price.toLocaleString()}</Text>
          </View>

          <View style={styles.cardMetaRow}>
            <View style={styles.metaChip}>
              <Ionicons name="pricetag" size={14} color={colors.primaryDark} />
              <Text style={styles.metaChipText}>{conditionLabel}</Text>
            </View>
            {item.pending_approval ? (
              <View style={[styles.statusChip, styles.pendingChip]}>
                <Ionicons name="time" size={14} color={colors.warning} />
                <Text style={[styles.statusChipText, { color: colors.warning }]}>Pending Approval</Text>
              </View>
            ) : (
              <View style={[styles.statusChip, styles.approvedChip]}>
                <Ionicons name="checkmark-circle" size={14} color={colors.emerald} />
                <Text style={[styles.statusChipText, { color: colors.emerald }]}>Approved</Text>
              </View>
            )}
            {item.sold && (
              <View style={[styles.statusChip, styles.soldChip]}>
                <Ionicons name="cart" size={14} color={colors.white} />
                <Text style={[styles.statusChipText, { color: colors.white }]}>Sold</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const listEmptyComponent = !loading ? (
    <View style={styles.emptyState}>
      <Ionicons name="cart-outline" size={56} color={colors.lightGray} />
      <Text style={styles.emptyTitle}>No marketplace items yet</Text>
      <Text style={styles.emptyMessage}>
        Tap the plus button to upload your first item and start reaching students.
      </Text>
    </View>
  ) : null;

  return (
    <AgentScreenLayout backgroundColor={colors.surface}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.headerTextGroup}>
            <Text style={styles.headerTitle}>Marketplace</Text>
            <Text style={styles.headerSubtitle}>Manage the items you sell to students</Text>
          </View>
          <View style={styles.headerIcon}>
            <Ionicons name="cart" size={22} color={colors.white} />
          </View>
        </View>
      </LinearGradient>

      <View style={styles.content}>
        <View style={styles.viewToggleRow}>
          <TouchableOpacity
            style={[styles.viewToggleChip, viewMode === 'my' && styles.viewToggleChipActive]}
            onPress={() => setViewMode('my')}
          >
            <Text
              style={[styles.viewToggleText, viewMode === 'my' && styles.viewToggleTextActive]}
            >
              My Items
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.viewToggleChip, viewMode === 'all' && styles.viewToggleChipActive]}
            onPress={() => setViewMode('all')}
          >
            <Text
              style={[styles.viewToggleText, viewMode === 'all' && styles.viewToggleTextActive]}
            >
              All Items
            </Text>
          </TouchableOpacity>
        </View>

        <FlatList
          data={categories}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.id || 'all'}
          contentContainerStyle={styles.categoryList}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[styles.categoryChip, categoryFilter === item.id && styles.categoryChipActive]}
              onPress={() => setCategoryFilter(categoryFilter === item.id ? null : item.id)}
            >
              <Ionicons
                name={item.icon}
                size={14}
                color={categoryFilter === item.id ? colors.white : colors.darkGray}
              />
              <Text
                style={[styles.categoryText, categoryFilter === item.id && styles.categoryTextActive]}
              >
                {item.name}
              </Text>
            </TouchableOpacity>
          )}
        />

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <FlatList
            data={items}
            keyExtractor={(item) => item.id}
            numColumns={1}
            renderItem={renderItem}
            contentContainerStyle={[styles.listContent, { paddingBottom: tabBarClearance }]}
            showsVerticalScrollIndicator={false}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
            ListEmptyComponent={listEmptyComponent}
            ListFooterComponent={
              <View style={styles.adBannerContainer}>
                <AdBanner showLabel={false} />
              </View>
            }
          />
        )}
      </View>

      <TouchableOpacity
        style={[styles.fab, { bottom: fabBottom }, !canUpload && styles.fabDisabled]}
        activeOpacity={0.85}
        onPress={handleAddItem}
      >
        <Ionicons name="add" size={28} color={colors.white} />
      </TouchableOpacity>
    </AgentScreenLayout>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTextGroup: {
    flex: 1,
    marginRight: spacing.md,
  },
  headerTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.white,
  },
  headerSubtitle: {
    marginTop: spacing.xs,
    color: 'rgba(255,255,255,0.85)',
    fontSize: typography.sm,
  },
  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    // A fixed circle must never be squashed into an oval by the text beside it.
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  viewToggleRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  viewToggleChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderGray,
    backgroundColor: colors.white,
  },
  viewToggleChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  viewToggleText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.darkGray,
  },
  viewToggleTextActive: {
    color: colors.white,
  },
  categoryList: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderGray,
  },
  categoryChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  categoryText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.darkGray,
  },
  categoryTextActive: {
    color: colors.white,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingBottom: spacing['3xl'],
    gap: spacing.lg,
  },
  adBannerContainer: {
    marginBottom: spacing.lg,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: colors.black,
    shadowOpacity: 0.1,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  cardImage: {
    width: '100%',
    height: 180,
  },
  cardInfo: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  cardTitle: {
    flex: 1,
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.primaryDark,
  },
  cardPrice: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.primary,
  },
  cardMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    backgroundColor: colors.primaryMuted,
  },
  metaChipText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.primaryDark,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
  },
  statusChipText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
  },
  pendingChip: {
    backgroundColor: 'rgba(255, 193, 7, 0.15)',
  },
  approvedChip: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  soldChip: {
    backgroundColor: colors.primary,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
    gap: spacing.sm,
  },
  emptyTitle: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.primaryDark,
  },
  emptyMessage: {
    fontSize: typography.sm,
    color: colors.darkGray,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  fabDisabled: {
    backgroundColor: colors.borderGray,
  },
});


