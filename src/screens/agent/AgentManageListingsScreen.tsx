import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  Image,
  RefreshControl,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { AdBanner } from '../../components/AdBanner';
import { Skeleton } from '../../components/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabase';
import { Listing } from '../../types';
import { SpacesEditorModal } from '../../components/SpacesEditorModal';
import { RemoteImage, firstImage } from '../../components/RemoteImage';
import { colors, gradients, spacing, typography, shadows } from '../../theme';
import { AgentScreenLayout } from '../../components/agent/AgentScreenLayout';
import { useTabBarClearance } from '../../hooks/useTabBarClearance';

export const AgentManageListingsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  // Floating tab bar is ~65px + bottom inset tall; without this the last
  // row sits underneath it.
  const tabBarClearance = useTabBarClearance();
  const [listings, setListings] = useState<Listing[]>([]);
  const [spacesFor, setSpacesForListing] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const subscriptionStatus = user?.agent_subscription_status ?? 'inactive';
  const isRestricted = subscriptionStatus === 'past_due' || subscriptionStatus === 'inactive';

  const fetchListings = useCallback(async () => {
    if (!user?.id) {
      setListings([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('listings')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setListings(data ?? []);
    } catch (error) {
      console.error('Error fetching agent listings:', error);
      Alert.alert('Error', 'Failed to load your listings.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void fetchListings();
  }, [fetchListings]);

  const onRefresh = () => {
    setRefreshing(true);
    void fetchListings();
  };

  const toggleAvailability = async (listing: Listing) => {
    try {
      const { error } = await supabase
        .from('listings')
        .update({ available: !listing.available })
        .eq('id', listing.id)
        .eq('owner_id', user?.id);

      if (error) throw error;
      void fetchListings();
    } catch (error) {
      console.error('Error updating listing availability:', error);
      Alert.alert('Error', 'Could not update availability.');
    }
  };

  const deleteListing = async (listing: Listing) => {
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
                .eq('id', listing.id)
                .eq('owner_id', user?.id);

              if (error) throw error;
              void fetchListings();
            } catch (error) {
              console.error('Error deleting listing:', error);
              Alert.alert('Error', 'Could not delete listing.');
            }
          },
        },
      ]
    );
  };

  const callLandlord = (phone: string) => {
    Linking.openURL(`tel:${phone.replace(/\s/g, '')}`).catch(() =>
      Alert.alert('Cannot call', `Dial ${phone} manually.`)
    );
  };

  const renderListing = ({ item }: { item: Listing }) => (
    <View style={styles.card}>
      <RemoteImage uri={firstImage(item.images)} style={styles.image} fallbackIcon="home-outline" />
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={styles.location}>{item.location}</Text>
        <Text style={styles.price}>K{item.price}/month</Text>
        <View style={styles.statusRow}>
          <View
            style={[styles.statusDot, { backgroundColor: item.available ? colors.success : colors.error }]}
          />
          <Text style={styles.statusText}>{item.available ? 'Available' : 'Unavailable'}</Text>
        </View>
        <View style={styles.metaRow}>
          {item.type ? (
            <View style={styles.metaChip}>
              <Ionicons name="home-outline" size={14} color={colors.primaryDark} style={styles.metaChipIcon} />
              <Text style={styles.metaChipText}>{item.type.replace(/_/g, ' ')}</Text>
            </View>
          ) : null}
          {typeof item.bedrooms === 'number' ? (
            <View style={styles.metaChip}>
              <Ionicons name="bed-outline" size={14} color={colors.primaryDark} style={styles.metaChipIcon} />
              <Text style={styles.metaChipText}>{item.bedrooms} beds</Text>
            </View>
          ) : null}
          {typeof item.bathrooms === 'number' ? (
            <View style={styles.metaChip}>
              <Ionicons name="water-outline" size={14} color={colors.primaryDark} style={styles.metaChipIcon} />
              <Text style={styles.metaChipText}>{item.bathrooms} baths</Text>
            </View>
          ) : null}
        </View>

        {/* Landlord contact â€” so availability can be confirmed before a
            student is sent to the house. */}
        {item.landlord_phone ? (
          <TouchableOpacity
            style={styles.landlordRow}
            onPress={() => callLandlord(item.landlord_phone as string)}
            activeOpacity={0.7}
          >
            <Ionicons name="call" size={13} color={colors.primary} />
            <Text style={styles.landlordText}>{item.landlord_phone}</Text>
            <Text style={styles.landlordHint}>Tap to call</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.landlordRow}>
            <Ionicons name="alert-circle-outline" size={13} color={colors.warning} />
            <Text style={styles.landlordMissing}>No landlord number saved</Text>
          </View>
        )}
      </View>
      <View style={styles.actions}>
        {item.landlord_phone ? (
          <TouchableOpacity
            style={[styles.actionButton, { backgroundColor: colors.primary }]}
            onPress={() => callLandlord(item.landlord_phone as string)}
            accessibilityLabel="Call landlord"
          >
            <Ionicons name="call" size={18} color={colors.white} />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: item.available ? colors.warning : colors.success }]}
          onPress={() => toggleAvailability(item)}
        >
          <Ionicons name={item.available ? 'pause' : 'play'} size={18} color={colors.white} />
        </TouchableOpacity>
        {/* The count, not the on/off toggle beside it. This is the number
            students actually read on the card. */}
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: colors.primaryDark }]}
          onPress={() => setSpacesForListing(item)}
          accessibilityLabel="Update spaces left"
        >
          <Ionicons name="bed" size={18} color={colors.white} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: colors.secondary }]}
          onPress={() => navigation.navigate('AgentEditListing', { listingId: item.id })}
        >
          <Ionicons name="create" size={18} color={colors.white} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: colors.error }]}
          onPress={() => deleteListing(item)}
        >
          <Ionicons name="trash" size={18} color={colors.white} />
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <AgentScreenLayout backgroundColor={colors.surface}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={20} color={colors.black} />
          </TouchableOpacity>
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => navigation.navigate('BoardingHouseMap', {})}
              style={styles.iconButton}
              activeOpacity={0.85}
              accessibilityLabel="Map and directions"
            >
              <Ionicons name="map-outline" size={20} color={colors.black} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate('AgentManageUploads')}
              style={styles.iconButton}
              activeOpacity={0.85}
              accessibilityLabel="Manage uploads"
            >
              <Ionicons name="refresh-outline" size={20} color={colors.black} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate('AgentAddListing')}
              disabled={isRestricted}
              style={[styles.primaryButton, isRestricted && styles.primaryButtonDisabled]}
              activeOpacity={0.85}
            >
              <Ionicons name="add" size={18} color={colors.white} />
              <Text style={styles.primaryButtonText}>New</Text>
            </TouchableOpacity>
          </View>
        </View>
        <Text style={styles.headerEyebrow}>Manage your</Text>
        <Text style={styles.headerTitle}>Boarding Houses</Text>
      </View>

      {isRestricted ? (
        <View style={styles.restrictedWrapper}>
          <View style={styles.restrictedContainer}>
            <View style={styles.restrictedIconWrapper}>
              <Ionicons name="alert" size={28} color={colors.warning} />
            </View>
            <Text style={styles.restrictedTitle}>Subscription Required</Text>
            <Text style={styles.restrictedMessage}>
              Your agent subscription is {subscriptionStatus.replace('_', ' ')}. Settle billing to
              unlock listing tools and keep properties visible.
            </Text>
            <TouchableOpacity
              style={styles.billingButton}
              onPress={() => navigation.navigate('AgentEarnings')}
              activeOpacity={0.85}
            >
              <Text style={styles.billingButtonText}>Go to Billing</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.white} />
            </TouchableOpacity>
          </View>
          <View style={styles.adBannerContainer}>
            <AdBanner showLabel={false} />
          </View>
        </View>
      ) : loading && !refreshing ? (
        <View style={styles.loadingContainer}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={116} radius={20} style={{ marginBottom: 14 }} />
          ))}
        </View>
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          renderItem={renderListing}
          contentContainerStyle={[styles.listContent, { paddingBottom: tabBarClearance }]}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="home-outline" size={64} color={colors.lightGray} />
              <Text style={styles.emptyText}>No listings yet</Text>
              <Text style={styles.emptySubtext}>Create your first listing to get started.</Text>
            </View>
          }
          ListFooterComponent={
            <View style={styles.adBannerContainer}>
              <AdBanner showLabel={false} />
            </View>
          }
        />
      )}
      <SpacesEditorModal
        visible={Boolean(spacesFor)}
        listing={spacesFor}
        onClose={() => setSpacesForListing(null)}
        onSaved={(free) =>
          // Patch in place rather than refetching - the list is already on
          // screen and a full reload would scroll it back to the top.
          setListings((prev) =>
            prev.map((l) =>
              l.id === spacesFor?.id ? { ...l, available_rooms: free, available: free > 0 } : l
            )
          )
        }
      />
    </AgentScreenLayout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  headerEyebrow: {
    fontSize: 24,
    fontWeight: typography.semibold,
    color: colors.secondaryText,
    lineHeight: 29,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: typography.bold,
    color: colors.black,
    lineHeight: 31,
  },
  headerSubtitle: {
    fontSize: typography.sm,
    color: 'rgba(255,255,255,0.85)',
    marginTop: spacing.xs,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primaryDark,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 999,
  },
  primaryButtonDisabled: {
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  primaryButtonText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  loadingContainer: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  restrictedWrapper: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing['2xl'],
    gap: spacing.lg,
  },
  adBannerContainer: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: spacing.sm,
    marginBottom: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    gap: spacing.sm,
  },
  image: {
    width: 110,
    height: 110,
    borderRadius: 14,
  },
  info: {
    flex: 1,
    padding: spacing.md,
  },
  title: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  location: {
    fontSize: typography.sm,
    color: colors.gray,
    marginBottom: spacing.xs,
  },
  price: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: typography.xs,
    color: colors.darkGray,
    marginLeft: spacing.xs,
  },
  landlordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: spacing.sm,
  },
  landlordText: { fontSize: typography.xs, fontWeight: typography.bold, color: colors.primaryDark },
  landlordHint: { fontSize: 10, color: colors.gray, marginLeft: 'auto' },
  landlordMissing: { fontSize: typography.xs, color: colors.warning, fontWeight: typography.semibold },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    marginRight: spacing.xs,
    marginBottom: spacing.xs,
  },
  metaChipIcon: {
    marginRight: spacing.xs,
  },
  metaChipText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.primaryDark,
  },
  actions: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
  },
  actionButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.xs,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
    backgroundColor: colors.white,
    borderRadius: 18,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  emptyText: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.darkGray,
    marginTop: spacing.md,
  },
  emptySubtext: {
    fontSize: typography.sm,
    color: colors.lightGray,
    marginTop: spacing.xs,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
  },
  restrictedContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing['3xl'],
  },
  restrictedIconWrapper: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  restrictedTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.darkGray,
    marginTop: spacing.lg,
  },
  restrictedMessage: {
    fontSize: typography.base,
    color: colors.gray,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 20,
  },
  billingButton: {
    marginTop: spacing['2xl'],
    backgroundColor: colors.primaryDark,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  billingButtonText: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
});


