import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Linking,
  Image,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { AdBanner } from '../../components/AdBanner';
import { supabase } from '../../config/supabase';
import { Listing, OccupancyStatus } from '../../types';
import { colors, gradients, spacing, typography } from '../../theme';
import { AgentScreenLayout } from '../../components/agent/AgentScreenLayout';
import { sendPushNotification } from '../../services/pushNotificationService';
import { notifyStudentsOfNewListing } from '../../services/socialFeaturesService';
import { hasValidCoords } from '../../services/locationService';

const STATUS_META: Record<OccupancyStatus, { label: string; color: string; icon: any }> = {
  available: { label: 'Available', color: colors.success, icon: 'checkmark-circle' },
  booked: { label: 'Booked', color: colors.warning, icon: 'time' },
  occupied: { label: 'Occupied', color: colors.error, icon: 'people' },
};

const isOverdue = (occupied_until?: string | null) => {
  if (!occupied_until) return false;
  const d = new Date(occupied_until);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d < today;
};

export const AgentManageUploadsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchListings = useCallback(async () => {
    if (!user?.id) return;
    try {
      const { data, error } = await supabase
        .from('listings')
        .select('*')
        .eq('owner_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setListings(data ?? []);
    } catch (error) {
      console.error('Error fetching uploads:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      fetchListings();
    }, [fetchListings])
  );

  const statusOf = (l: Listing): OccupancyStatus =>
    (l.occupancy_status as OccupancyStatus) || (l.available ? 'available' : 'occupied');

  const setStatus = async (
    listing: Listing,
    status: OccupancyStatus,
    occupied_until: string | null
  ) => {
    setBusyId(listing.id);
    try {
      const { error } = await supabase
        .from('listings')
        .update({
          occupancy_status: status,
          available: status === 'available',
          occupied_until,
          booked_at: status === 'available' ? null : new Date().toISOString(),
        })
        .eq('id', listing.id)
        .eq('owner_id', user?.id);
      if (error) throw error;

      if (status === 'available') {
        // Reappears in student listings — let students know it's open again.
        // Not awaited: the status change is already saved, and the broadcast
        // fans out across every student.
        void notifyStudentsOfNewListing(
          {
            listing_id: listing.id,
            title: listing.title,
            location: listing.location,
            type: listing.type,
            price: listing.price,
          },
          user!.id
        ).catch((e) => console.warn('notify students failed', e));
      } else if (user?.id) {
        // Confirmation popup to the agent that the house is now off the market.
        void sendPushNotification(
          user.id,
          'Boarding house updated',
          `${listing.title} is now marked ${status}.`,
          { type: 'listing', listing_id: listing.id }
        );
      }

      await fetchListings();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Could not update status.');
    } finally {
      setBusyId(null);
    }
  };

  const markBooked = (listing: Listing) => {
    const monthsFromNow = (n: number) => {
      const d = new Date();
      d.setMonth(d.getMonth() + n);
      return d.toISOString().slice(0, 10);
    };
    Alert.alert(
      'Mark as booked',
      `Hide "${listing.title}" from students until the tenants leave. Set an occupancy deadline:`,
      [
        { text: '1 month', onPress: () => setStatus(listing, 'booked', monthsFromNow(1)) },
        { text: '4 months (semester)', onPress: () => setStatus(listing, 'booked', monthsFromNow(4)) },
        { text: 'No deadline', onPress: () => setStatus(listing, 'occupied', null) },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const refreshToAvailable = (listing: Listing) => {
    Alert.alert(
      'Make available',
      `Put "${listing.title}" back in the student listings? Students will be notified it's open.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Make available', onPress: () => setStatus(listing, 'available', null) },
      ]
    );
  };

  const callLandlord = (listing: Listing) => {
    if (!listing.landlord_phone) {
      Alert.alert('No landlord line', 'No landlord phone number was saved for this boarding house.');
      return;
    }
    Linking.openURL(`tel:${listing.landlord_phone}`).catch(() =>
      Alert.alert('Error', 'Could not open the dialer.')
    );
  };

  const renderItem = ({ item }: { item: Listing }) => {
    const status = statusOf(item);
    const meta = STATUS_META[status];
    const overdue = status !== 'available' && isOverdue(item.occupied_until);

    return (
      <View style={[styles.card, overdue && styles.cardOverdue]}>
        <View style={styles.cardTop}>
          <Image
            source={{ uri: item.images?.[0] }}
            style={styles.thumb}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
            <Text style={styles.location} numberOfLines={1}>{item.location}</Text>
            <View style={[styles.statusChip, { backgroundColor: meta.color + '22' }]}>
              <Ionicons name={meta.icon} size={13} color={meta.color} />
              <Text style={[styles.statusChipText, { color: meta.color }]}>{meta.label}</Text>
            </View>
            {item.occupied_until && status !== 'available' ? (
              <Text style={[styles.deadline, overdue && { color: colors.error }]}>
                {overdue ? '⚠ Deadline passed — refresh it' : `Free after ${item.occupied_until}`}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.actionsRow}>
          {status === 'available' ? (
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.warning }]}
              onPress={() => markBooked(item)}
              disabled={busyId === item.id}
            >
              <Ionicons name="lock-closed" size={16} color={colors.white} />
              <Text style={styles.actionText}>Mark booked</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.success }]}
              onPress={() => refreshToAvailable(item)}
              disabled={busyId === item.id}
            >
              {busyId === item.id ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Ionicons name="refresh" size={16} color={colors.white} />
              )}
              <Text style={styles.actionText}>Refresh</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: colors.primaryDark }]}
            onPress={() => callLandlord(item)}
          >
            <Ionicons name="call" size={16} color={colors.white} />
            <Text style={styles.actionText}>Landlord</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.actionBtn,
              { backgroundColor: hasValidCoords(item.latitude, item.longitude) ? colors.secondary : colors.lightGray },
            ]}
            onPress={() =>
              hasValidCoords(item.latitude, item.longitude)
                ? navigation.navigate('BoardingHouseMap', { listingId: item.id })
                : Alert.alert('No location', 'No map location was saved for this boarding house.')
            }
          >
            <Ionicons name="map" size={16} color={colors.white} />
            <Text style={styles.actionText}>Map</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  const overdueCount = listings.filter(
    (l) => statusOf(l) !== 'available' && isOverdue(l.occupied_until)
  ).length;

  return (
    <AgentScreenLayout backgroundColor={colors.surface}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerTopRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={22} color={colors.white} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => navigation.navigate('BoardingHouseMap', {})}
            style={styles.iconButton}
          >
            <Ionicons name="map" size={20} color={colors.white} />
          </TouchableOpacity>
        </View>
        <Text style={styles.headerTitle}>Manage Uploads</Text>
        <Text style={styles.headerSubtitle}>
          Refresh booked houses back into the listings when tenants leave.
        </Text>
      </LinearGradient>

      {overdueCount > 0 && (
        <View style={styles.overdueBanner}>
          <Ionicons name="alert-circle" size={18} color={colors.error} />
          <Text style={styles.overdueText}>
            {overdueCount} house{overdueCount > 1 ? 's have' : ' has'} passed the occupancy deadline —
            tap Refresh to re-list.
          </Text>
        </View>
      )}

      {loading && !refreshing ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchListings();
              }}
            />
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="home-outline" size={60} color={colors.lightGray} />
              <Text style={styles.emptyText}>No boarding houses yet</Text>
              <TouchableOpacity
                style={styles.addBtn}
                onPress={() => navigation.navigate('AgentAddListing')}
              >
                <Text style={styles.addBtnText}>Add a boarding house</Text>
              </TouchableOpacity>
            </View>
          }
          ListFooterComponent={
            <View style={styles.adSection}>
              <AdBanner showLabel={false} />
            </View>
          }
        />
      )}
    </AgentScreenLayout>
  );
};

const styles = StyleSheet.create({
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    marginBottom: spacing.md,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: typography['2xl'], fontWeight: typography.bold, color: colors.white },
  headerSubtitle: { fontSize: typography.sm, color: 'rgba(255,255,255,0.85)', marginTop: spacing.xs },
  overdueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.error + '15',
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.sm,
  },
  overdueText: { flex: 1, fontSize: typography.xs, color: colors.error, fontWeight: typography.semibold },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing['3xl'] },
  adSection: {
    paddingTop: spacing.xl,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: spacing.md,
    marginBottom: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  cardOverdue: { borderWidth: 1.5, borderColor: colors.error },
  cardTop: { flexDirection: 'row', gap: spacing.md },
  thumb: { width: 84, height: 84, borderRadius: 12, backgroundColor: colors.backgroundGray },
  title: { fontSize: typography.base, fontWeight: typography.bold, color: colors.black },
  location: { fontSize: typography.sm, color: colors.gray, marginTop: 2 },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: 999,
    marginTop: spacing.xs,
  },
  statusChipText: { fontSize: typography.xs, fontWeight: typography.semibold },
  deadline: { fontSize: typography.xs, color: colors.darkGray, marginTop: 4 },
  actionsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: spacing.sm,
    borderRadius: 10,
  },
  actionText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold },
  empty: { alignItems: 'center', paddingVertical: spacing['3xl'] },
  emptyText: { fontSize: typography.lg, fontWeight: typography.semibold, color: colors.darkGray, marginTop: spacing.md },
  addBtn: {
    marginTop: spacing.lg,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: 999,
  },
  addBtnText: { color: colors.white, fontWeight: typography.semibold },
});
