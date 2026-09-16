import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { ListingCard } from '../../components/Card';
import { RemoteImage } from '../../components/RemoteImage';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, shadows, spacing, typography } from '../../theme';
import {
  getPublicAssistant,
  PublicAssistant,
} from '../../services/assistantDirectoryService';
import { Listing } from '../../types';
import { maybeShowInterstitialAtTransition } from '../../services/interstitialAdService';

export const BHAssistantProfileScreen = ({ navigation, route }: any) => {
  const assistantId = route.params?.assistantId as string;
  const initialAssistant = route.params?.assistant as PublicAssistant | undefined;
  const { theme, isDarkMode } = useTheme();
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(width - spacing.md * 2, 728);
  const [assistant, setAssistant] = useState<PublicAssistant | null>(initialAssistant ?? null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const result = await getPublicAssistant(assistantId);
      setAssistant(result.assistant);
      setListings(result.listings);
    } catch (loadError) {
      console.error('Could not load the BH Assistant profile:', loadError);
      setError('This profile could not be loaded right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [assistantId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openListing = async (listing: Listing) => {
    await maybeShowInterstitialAtTransition('listings');
    navigation.navigate('ListingDetail', { listing });
  };

  const profileHeader = assistant ? (
    <>
      <LinearGradient colors={['#0B261F', '#286153']} style={styles.hero}>
        <TouchableOpacity
          onPress={() => assistant.avatar_url && setPhotoOpen(true)}
          disabled={!assistant.avatar_url}
          activeOpacity={0.86}
          accessibilityRole="imagebutton"
          accessibilityLabel={assistant.avatar_url ? `Open ${assistant.full_name}'s profile photo` : 'No profile photo'}
        >
          <View style={styles.avatarRing}>
            <RemoteImage
              uri={assistant.avatar_url}
              bucket="avatars"
              style={styles.avatar}
              fallbackIcon="person"
              showSpinner={false}
            />
          </View>
          {assistant.avatar_url ? (
            <View style={styles.expandBadge}>
              <Ionicons name="expand-outline" size={14} color={colors.white} />
            </View>
          ) : null}
        </TouchableOpacity>
        <Text style={styles.name}>{assistant.full_name || 'BH Assistant'}</Text>
        <View style={styles.roleRow}>
          <Ionicons name="checkmark-circle" size={17} color="#6EE7B7" />
          <Text style={styles.roleText}>BH Assistance · {assistant.university || 'University not specified'}</Text>
        </View>
        <Text style={styles.identificationHint}>Use the profile photo to identify your accommodation contact.</Text>
      </LinearGradient>

      <View style={[styles.statsPanel, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.statBlock}>
          <Text style={[styles.statValue, { color: theme.text }]}>{assistant.listing_count}</Text>
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Active listings</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
        <View style={styles.statBlock}>
          <View style={styles.ratingValueRow}>
            <Text style={[styles.statValue, { color: theme.text }]}>{(assistant.average_rating ?? 0).toFixed(1)}</Text>
            <Ionicons name="star" size={17} color={colors.warning} />
          </View>
          <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
            {assistant.total_ratings ?? 0} reviews
          </Text>
        </View>
      </View>

      <View style={styles.listingsHeading}>
        <View>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Properties by this assistant</Text>
          <Text style={[styles.sectionSubtitle, { color: theme.textSecondary }]}>Only currently available listings are shown</Text>
        </View>
      </View>
    </>
  ) : null;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.page, { width: contentWidth }]}>
        <View style={styles.header}>
          <TouchableOpacity
            style={[styles.headerButton, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => navigation.goBack()}
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Assistant profile</Text>
          <View style={styles.headerButtonPlaceholder} />
        </View>

        {loading && !assistant ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : error && !assistant ? (
          <View style={styles.centerState}>
            <Ionicons name="alert-circle-outline" size={44} color={colors.primary} />
            <Text style={[styles.errorTitle, { color: theme.text }]}>Profile unavailable</Text>
            <Text style={[styles.errorText, { color: theme.textSecondary }]}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={() => void load()}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={listings}
            renderItem={({ item }) => (
              <View style={styles.listingCard}>
                <ListingCard listing={item} immersive onPress={() => void openListing(item)} />
              </View>
            )}
            keyExtractor={(item) => item.id}
            ListHeaderComponent={profileHeader}
            ListEmptyComponent={
              <View style={[styles.emptyListings, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Ionicons name="home-outline" size={34} color={colors.primary} />
                <Text style={[styles.emptyTitle, { color: theme.text }]}>No active listings</Text>
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>This assistant does not have an available property right now.</Text>
              </View>
            }
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  void load();
                }}
                colors={[colors.primary]}
              />
            }
            ListFooterComponent={<View style={styles.footerSpace} />}
          />
        )}
      </View>

      <Modal visible={photoOpen} transparent animationType="fade" onRequestClose={() => setPhotoOpen(false)}>
        <View style={styles.photoOverlay}>
          <TouchableOpacity
            style={styles.photoClose}
            onPress={() => setPhotoOpen(false)}
            accessibilityLabel="Close profile photo"
          >
            <Ionicons name="close" size={28} color={colors.white} />
          </TouchableOpacity>
          <RemoteImage
            uri={assistant?.avatar_url}
            bucket="avatars"
            style={styles.fullPhoto}
            fallbackIcon="person"
          />
          <Text style={styles.photoName}>{assistant?.full_name}</Text>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  page: { flex: 1, alignSelf: 'center' },
  header: { minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm },
  headerButton: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  headerButtonPlaceholder: { width: 42 },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  listContent: { paddingBottom: spacing.lg },
  hero: { alignItems: 'center', borderRadius: borderRadius['2xl'], paddingHorizontal: spacing.lg, paddingVertical: spacing.lg },
  avatarRing: { width: 114, height: 114, borderRadius: 57, padding: 4, backgroundColor: 'rgba(255,255,255,0.92)' },
  avatar: { width: 106, height: 106, borderRadius: 53 },
  expandBadge: { position: 'absolute', right: 0, bottom: 4, width: 29, height: 29, borderRadius: 15, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.white },
  name: { color: colors.white, fontSize: typography['2xl'], fontWeight: typography.bold, marginTop: spacing.md, textAlign: 'center' },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.xs },
  roleText: { color: 'rgba(255,255,255,0.88)', fontSize: typography.sm, textAlign: 'center' },
  identificationHint: { color: 'rgba(255,255,255,0.65)', fontSize: typography.xs, lineHeight: 17, textAlign: 'center', marginTop: spacing.sm },
  statsPanel: { marginTop: spacing.md, borderRadius: borderRadius.xl, borderWidth: 1, flexDirection: 'row', paddingVertical: spacing.md },
  statBlock: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: typography.xl, fontWeight: typography.bold },
  statLabel: { fontSize: typography.xs, marginTop: 2 },
  statDivider: { width: 1, marginVertical: 2 },
  ratingValueRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  listingsHeading: { marginTop: spacing.lg, marginBottom: spacing.sm },
  sectionTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  sectionSubtitle: { fontSize: typography.xs, marginTop: 3 },
  listingCard: { marginBottom: spacing.md },
  emptyListings: { marginTop: spacing.sm, borderRadius: borderRadius.xl, borderWidth: 1, alignItems: 'center', padding: spacing.xl },
  emptyTitle: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: spacing.sm },
  emptyText: { fontSize: typography.sm, lineHeight: 20, textAlign: 'center', marginTop: spacing.xs },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl },
  errorTitle: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: spacing.sm },
  errorText: { fontSize: typography.sm, lineHeight: 20, marginTop: spacing.xs, textAlign: 'center' },
  retryButton: { marginTop: spacing.md, backgroundColor: colors.primary, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: borderRadius.full },
  retryText: { color: colors.white, fontWeight: typography.semibold },
  footerSpace: { height: 30 },
  photoOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  photoClose: { position: 'absolute', top: 52, right: spacing.lg, width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  fullPhoto: { width: '100%', maxWidth: 520, aspectRatio: 1, borderRadius: borderRadius['2xl'], backgroundColor: '#132B25' },
  photoName: { color: colors.white, fontSize: typography.lg, fontWeight: typography.semibold, marginTop: spacing.md },
});

