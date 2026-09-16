import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../config/supabase';
import { useTheme } from '../../context/ThemeContext';
import { Listing, User } from '../../types';
import { RemoteImage } from '../../components/RemoteImage';
import { colors, gradients, spacing, typography } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';

interface RouteParams {
  listingId: string;
}

type ListingWithOwner = Listing & {
  owner?: User;
};

export const AdminListingDetailScreen = ({ navigation }: any) => {
  const insets = useSafeAreaInsets();
  const route = useRoute();
  const { listingId } = route.params as RouteParams;
  const { theme, isDarkMode } = useTheme();

  const [listing, setListing] = useState<ListingWithOwner | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    fetchListing();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listingId]);

  const fetchListing = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('listings')
        .select(`*, owner:users(id, full_name, email, phone, university)`)
        .eq('id', listingId)
        .single();

      if (error) throw error;
      setListing(data as ListingWithOwner);
    } catch (error) {
      console.error('Error fetching listing detail:', error);
      Alert.alert('Error', 'Failed to load listing details.');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const toggleAvailability = async () => {
    if (!listing) return;

    try {
      setUpdating(true);
      const { error } = await supabase
        .from('listings')
        .update({ available: !listing.available })
        .eq('id', listing.id);

      if (error) throw error;
      setListing((prev) => (prev ? { ...prev, available: !prev.available } : prev));
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Unable to update availability');
    } finally {
      setUpdating(false);
    }
  };

  const deleteListing = () => {
    if (!listing) return;

    Alert.alert(
      'Delete Listing',
      'Are you sure you want to delete this listing? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              setUpdating(true);
              const { error } = await supabase
                .from('listings')
                .delete()
                .eq('id', listing.id);

              if (error) throw error;
              Alert.alert('Deleted', 'Listing removed successfully.', [
                {
                  text: 'OK',
                  onPress: () => navigation.goBack(),
                },
              ]);
            } catch (error: any) {
              Alert.alert('Error', error.message || 'Failed to delete listing');
            } finally {
              setUpdating(false);
            }
          },
        },
      ],
    );
  };

  const statusBadgeStyle = useMemo(() => ({
    backgroundColor: listing?.available ? colors.success : colors.error,
  }), [listing?.available]);

  if (loading || !listing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading listing...</Text>
      </View>
    );
  }

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={[styles.header, { paddingTop: insets.top + spacing.lg }]}> 
        <View style={styles.headerBar}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {listing.title}
          </Text>
          <TouchableOpacity onPress={() => navigation.navigate('EditListing', { listingId: listing.id })}>
            <Ionicons name="create-outline" size={24} color={colors.white} />
          </TouchableOpacity>
        </View>
        <View style={styles.headerMeta}>
          <View style={[styles.statusChip, statusBadgeStyle]}>
            <Ionicons name={listing.available ? 'checkmark-circle' : 'pause-circle'} size={16} color={colors.white} />
            <Text style={styles.statusChipText}>{listing.available ? 'Available' : 'Unavailable'}</Text>
          </View>
          <Text style={styles.headerSubtitle}>{listing.location}</Text>
        </View>
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageCarousel}>
          {listing.images?.map((image, index) => (
            <RemoteImage
              key={`${image}-${index}`}
              uri={image}
              fallbackIcon="home-outline"
              style={styles.carouselImage}
            />
          ))}
        </ScrollView>

        <View style={[styles.sectionCard, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Overview</Text>
          <View style={styles.metaRow}>
            <InfoMetric icon="pricetag" label="Price" value={`K${listing.price.toLocaleString()}/month`} />
            <InfoMetric icon="home" label="Type" value={listing.type} />
            <InfoMetric icon="people" label="Rooms" value={`${listing.total_rooms} total`} />
          </View>
          <View style={styles.metaRow}>
            <InfoMetric icon="bed" label="Bedrooms" value={String(listing.bedrooms)} />
            <InfoMetric icon="water" label="Bathrooms" value={String(listing.bathrooms)} />
            <InfoMetric icon="location" label="University" value={listing.university_proximity} />
          </View>
        </View>

        <View style={[styles.sectionCard, { backgroundColor: theme.card }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Description</Text>
          <Text style={[styles.description, { color: theme.textSecondary }]}>{listing.description}</Text>
        </View>

        {listing.amenities?.length > 0 && (
          <View style={[styles.sectionCard, { backgroundColor: theme.card }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Amenities</Text>
            <View style={styles.chipGrid}>
              {listing.amenities.map((amenity) => (
                <View key={amenity} style={[styles.chip, { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray }]}>
                  <Text style={[styles.chipText, { color: theme.text }]}>{amenity}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {listing.phone_numbers?.length > 0 && (
          <View style={styles.sectionCard}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Contact Numbers</Text>
            <View style={styles.chipGrid}>
              {listing.phone_numbers.map((phone) => (
                <View key={phone} style={[styles.chip, styles.contactChip]}>
                  <Ionicons name="call" size={14} color={colors.primary} />
                  <Text style={[styles.chipText, styles.contactChipText]}>{phone}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {listing.owner && (
          <View style={styles.sectionCard}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Owner Details</Text>
            <View style={styles.ownerRow}>
              <View style={styles.ownerAvatar}>
                <Text style={styles.ownerInitial}>
                  {listing.owner.full_name?.charAt(0) || listing.owner.email?.charAt(0) || 'U'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                  <Text style={[styles.ownerName, { color: theme.text }]}>{listing.owner.full_name || 'Unknown'}</Text>
                  <Text style={[styles.ownerMeta, { color: theme.textSecondary }]}>{listing.owner.email}</Text>
                  {listing.owner.phone && <Text style={[styles.ownerMeta, { color: theme.textSecondary }]}>{listing.owner.phone}</Text>}
              </View>
            </View>
          </View>
        )}

        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.primaryButton, listing.available ? styles.pauseButton : styles.resumeButton]}
            onPress={toggleAvailability}
            disabled={updating}
          >
            {updating ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <>
                <Ionicons
                  name={listing.available ? 'pause' : 'play'}
                  size={20}
                  color={colors.white}
                />
                <Text style={styles.buttonLabel}>
                  {listing.available ? 'Pause Listing' : 'Mark Available'}
                </Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity style={[styles.secondaryButton]} onPress={deleteListing} disabled={updating}>
            <Ionicons name="trash" size={20} color={colors.error} />
            <Text style={[styles.buttonLabel, styles.destructiveText]}>Delete</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </AdminScreenLayout>
  );
};

const InfoMetric = ({ icon, label, value }: { icon: any; label: string; value: string }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.metricCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.metricIconWrap}>
        <Ionicons name={icon} size={18} color={theme.linkColor} />
      </View>
      <Text style={[styles.metricLabel, { color: theme.textSecondary }]}>{label}</Text>
      <Text style={[styles.metricValue, { color: theme.text }]}>{value}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.backgroundGray,
    gap: spacing.md,
  },
  loadingText: {
    color: colors.gray,
    fontSize: typography.base,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  headerTitle: {
    flex: 1,
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.white,
    textAlign: 'center',
  },
  headerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSubtitle: {
    color: colors.white,
    fontSize: typography.sm,
    opacity: 0.9,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 16,
  },
  statusChipText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing['3xl'],
  },
  imageCarousel: {
    marginBottom: spacing.lg,
  },
  carouselImage: {
    width: 260,
    height: 180,
    borderRadius: 16,
    marginRight: spacing.md,
    backgroundColor: colors.lightGray,
  },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    marginBottom: spacing.md,
    color: colors.black,
  },
  description: {
    fontSize: typography.base,
    color: colors.darkGray,
    lineHeight: 22,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metricCard: {
    flex: 1,
    minWidth: 110,
    backgroundColor: colors.backgroundGray,
    borderRadius: 12,
    padding: spacing.md,
    gap: spacing.xs,
  },
  metricIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricLabel: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  metricValue: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: 16,
    backgroundColor: colors.backgroundGray,
  },
  chipText: {
    fontSize: typography.sm,
    color: colors.darkGray,
  },
  contactChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: 'rgba(53, 108, 255, 0.1)',
  },
  contactChipText: {
    color: colors.primary,
    fontWeight: typography.semibold,
  },
  ownerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  ownerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ownerInitial: {
    color: colors.white,
    fontSize: typography.lg,
    fontWeight: typography.bold,
  },
  ownerName: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
  },
  ownerMeta: {
    fontSize: typography.sm,
    color: colors.gray,
    marginTop: 2,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    marginBottom: spacing['2xl'],
  },
  primaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: 12,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.error,
    backgroundColor: colors.white,
  },
  pauseButton: {
    backgroundColor: colors.warning,
  },
  resumeButton: {
    backgroundColor: colors.success,
  },
  buttonLabel: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  destructiveText: {
    color: colors.error,
  },
});



