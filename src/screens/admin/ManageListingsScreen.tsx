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
import { supabase } from '../../config/supabase';
import { useTheme } from '../../context/ThemeContext';
import { Listing } from '../../types';
import { RemoteImage, firstImage } from '../../components/RemoteImage';
import { colors, typography, spacing } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { SpacesEditorModal } from '../../components/SpacesEditorModal';
import { spacesLabel } from '../../components/Card';
import { LoadingState } from '../../components/LoadingState';

export const ManageListingsScreen = ({ navigation }: any) => {
  const { theme, isDarkMode } = useTheme();
  const [listings, setListings] = useState<Listing[]>([]);
  const [spacesFor, setSpacesForListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchListings();
  }, []);

  const fetchListings = async () => {
    try {
      const { data, error } = await supabase
        .from('listings')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setListings(data || []);
    } catch (error) {
      console.error('Error fetching listings:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const toggleAvailability = async (listing: Listing) => {
    try {
      const { error } = await supabase
        .from('listings')
        .update({ available: !listing.available })
        .eq('id', listing.id);

      if (error) throw error;
      fetchListings();
    } catch (error: any) {
      Alert.alert('Error', error.message);
    }
  };

  const deleteListing = async (id: string) => {
    Alert.alert(
      'Delete Listing',
      'Are you sure you want to delete this listing?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('listings')
                .delete()
                .eq('id', id);

              if (error) throw error;
              fetchListings();
            } catch (error: any) {
              Alert.alert('Error', error.message);
            }
          },
        },
      ]
    );
  };

  const renderListing = ({ item }: { item: Listing }) => (
    <View style={[styles.listingCard, { backgroundColor: theme.card }]}>
      <RemoteImage uri={firstImage(item.images)} style={styles.listingImage} fallbackIcon="home-outline" />
      <View style={styles.listingInfo}>
        <Text style={[styles.listingTitle, { color: theme.text }]} numberOfLines={1}>{item.title}</Text>
        <Text style={[styles.listingLocation, { color: theme.textSecondary }]}>{item.location}</Text>
        <Text style={[styles.listingPrice, { color: theme.linkColor }]}>K{item.price}/month</Text>
        <View style={styles.statusBadge}>
          <View style={[styles.statusDot, { backgroundColor: item.available ? colors.success : colors.error }]} />
          <Text style={[styles.statusText, { color: theme.textSecondary }]}>
            {spacesLabel(item).label}
          </Text>
        </View>
      </View>
      <View style={styles.actions}>
        {/* Admins can correct the count on ANY listing. Before this, a stale
            listing could only be fixed by the assistance who posted it,
            however long that took. */}
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: colors.primaryDark }]}
          onPress={() => setSpacesForListing(item)}
          accessibilityLabel="Update spaces left"
        >
          <Ionicons name="bed" size={18} color="#FFFFFF" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: item.available ? colors.warning : colors.success }]}
          onPress={() => toggleAvailability(item)}
        >
          <Ionicons name={item.available ? 'pause' : 'play'} size={18} color="#FFFFFF" />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: colors.error }]}
          onPress={() => deleteListing(item.id)}
        >
          <Ionicons name="trash" size={18} color="#FFFFFF" />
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
        <Text style={[styles.headerTitle, { color: theme.text }]}>Manage Listings</Text>
        <TouchableOpacity onPress={() => navigation.navigate('AddListing')}>
          <Ionicons name="add-circle" size={24} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={listings}
        renderItem={renderListing}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => {
            setRefreshing(true);
            fetchListings();
          }} />
        }
        ListEmptyComponent={
          loading ? (
            <LoadingState shape="list" count={6} style={styles.loadingSkeleton} />
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="home-outline" size={64} color={theme.textTertiary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No listings found</Text>
            </View>
          )
        }
      />
      <SpacesEditorModal
        visible={Boolean(spacesFor)}
        listing={spacesFor}
        onClose={() => setSpacesForListing(null)}
        onSaved={(free) =>
          setListings((prev) =>
            prev.map((l) =>
              l.id === spacesFor?.id ? { ...l, available_rooms: free, available: free > 0 } : l
            )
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
  listContent: {
    padding: spacing.lg,
  },
  listingCard: {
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
  listingImage: {
    width: 100,
    height: 100,
  },
  listingInfo: {
    flex: 1,
    padding: spacing.md,
  },
  listingTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  listingLocation: {
    fontSize: typography.sm,
    color: colors.gray,
    marginBottom: spacing.xs,
  },
  listingPrice: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: typography.xs,
    color: colors.darkGray,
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



