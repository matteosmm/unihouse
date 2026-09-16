import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ScrollView,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { ListingCard } from '../../components/Card';
import { AdBanner } from '../../components/AdBanner';
import { NativeFeedAd } from '../../components/NativeFeedAd';
import { useTheme } from '../../context/ThemeContext';
import { LoadingState } from '../../components/LoadingState';
import { SCREEN_AD_RULES } from '../../config/admob';
import { supabase } from '../../config/supabase';
import { maybeShowInterstitialAtTransition } from '../../services/interstitialAdService';
import { Listing } from '../../types';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';

type UniversityFilter = string;
type ListingFeedItem = { type: 'listing'; item: Listing } | { type: 'native'; id: string };

const UNIVERSITY_OPTIONS: { value: string; label: string }[] = [
  { value: 'CBU', label: 'CBU' },
  { value: 'CBU-SOM', label: 'CBU Med' },
  { value: 'Northrise', label: 'Northrise' },
  { value: 'Mukuba', label: 'Mukuba' },
  { value: 'UNZA', label: 'UNZA' },
  { value: 'ZAOU', label: 'ZAOU' },
  { value: 'Cavendish', label: 'Cavendish' },
  { value: 'UNILUS', label: 'UNILUS' },
  { value: 'LAMU', label: 'LAMU' },
  { value: 'ZCAS', label: 'ZCAS' },
  { value: 'Chalimbana', label: 'Chalimbana' },
  { value: 'LMMU', label: 'LMMU' },
  { value: 'DMI', label: 'DMI' },
  { value: 'Texila', label: 'Texila' },
  { value: 'Mulungushi', label: 'Mulungushi' },
  { value: 'VFUT', label: 'VFUT' },
  { value: 'KNU', label: 'KNU' },
  { value: 'Mansa', label: 'Mansa' },
  { value: 'ZCU', label: 'ZCU' },
  { value: 'ICU', label: 'ICU' },
  { value: 'ZUT', label: 'ZUT' },
  { value: 'ZESCO', label: 'ZESCO' },
  { value: 'Other', label: 'Other' },
];

export const ListingsScreen = ({ navigation, route }: any) => {
  const { theme, isDarkMode } = useTheme();
  const [allListings, setAllListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedBedrooms, setSelectedBedrooms] = useState<string>('Any');
  const [selectedBathrooms, setSelectedBathrooms] = useState<string>('Any');
  const [showFilters, setShowFilters] = useState(false);
  const initialUniversity = route?.params?.university as UniversityFilter | undefined;
  const [activeUniversity, setActiveUniversity] = useState<UniversityFilter | null>(initialUniversity ?? null);

  useEffect(() => {
    fetchListings();
  }, []);

  useEffect(() => {
    const nextUniversity = route?.params?.university as UniversityFilter | undefined;
    if (nextUniversity) setActiveUniversity(nextUniversity);
  }, [route?.params?.university]);

  const fetchListings = async () => {
    try {
      const { data, error } = await supabase
        .from('listings')
        .select('*')
        .eq('available', true)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setAllListings(data || []);
    } catch (error) {
      console.error('Error fetching listings:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchListings();
  };

  const filteredListings = useMemo(() => {
    let result = [...allListings];
    if (activeUniversity) {
      result = result.filter((l) => l.university_proximity === activeUniversity || l.university_proximity === 'Both');
    }
    if (selectedBedrooms !== 'Any') {
      const beds = selectedBedrooms === '4+' ? 4 : parseInt(selectedBedrooms);
      result = result.filter((l) => selectedBedrooms === '4+' ? l.bedrooms >= beds : l.bedrooms === beds);
    }
    if (selectedBathrooms !== 'Any') {
      const baths = selectedBathrooms === '4+' ? 4 : parseInt(selectedBathrooms);
      result = result.filter((l) => selectedBathrooms === '4+' ? l.bathrooms >= baths : l.bathrooms === baths);
    }
    return result;
  }, [allListings, activeUniversity, selectedBedrooms, selectedBathrooms]);

  const bedroomOptions = ['Any', '1', '2', '3', '4+'];
  const bathroomOptions = ['Any', '1', '2', '3', '4+'];

  const listingFeed = useMemo<ListingFeedItem[]>(() => {
    const feed: ListingFeedItem[] = [];
    const nativeRules = SCREEN_AD_RULES.listings.native;
    let nativeInserted = 0;

    filteredListings.forEach((listing, index) => {
      feed.push({ type: 'listing', item: listing });

      if (
        nativeRules.enabled &&
        (index + 1) % nativeRules.interval === 0 &&
        nativeInserted < nativeRules.maxPerScreen
      ) {
        nativeInserted += 1;
        feed.push({ type: 'native', id: `listings-native-${index}` });
      }
    });

    return feed;
  }, [filteredListings]);

  const openListingDetail = async (listing: Listing) => {
    await maybeShowInterstitialAtTransition('listings');
    navigation.navigate('ListingDetail', { listing });
  };

  const renderPillButton = (label: string, isActive: boolean, onPress: () => void, key?: string) => (
    <TouchableOpacity
      key={key || label}
      style={[styles.pillButton, isActive && styles.pillButtonActive, { backgroundColor: isActive ? colors.black : isDarkMode ? theme.card : colors.white }]}
      onPress={onPress}
      activeOpacity={0.8}
    >
      <Text style={[styles.pillButtonText, isActive && styles.pillButtonTextActive, { color: isActive ? colors.white : theme.text }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      
      {/* Header */}
      <View style={[styles.headerGradient, { backgroundColor: isDarkMode ? theme.background : '#F5F5F5' }]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Listings</Text>
          <TouchableOpacity onPress={() => setShowFilters(true)} style={[styles.filterIconButton, { backgroundColor: isDarkMode ? theme.card : colors.white }, shadows.sm]} accessibilityLabel="Filter listings">
            <Ionicons name="options-outline" size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[styles.assistantShortcut, { backgroundColor: isDarkMode ? theme.card : colors.primaryMuted, borderColor: theme.border }]}
          onPress={() => navigation.navigate('BHAssistants')}
          activeOpacity={0.82}
        >
          <View style={styles.assistantShortcutIcon}>
            <Ionicons name="person-circle-outline" size={23} color={colors.white} />
          </View>
          <View style={styles.assistantShortcutCopy}>
            <Text style={[styles.assistantShortcutTitle, { color: theme.text }]}>Find a BH Assistant</Text>
            <Text style={[styles.assistantShortcutSubtitle, { color: theme.textSecondary }]}>Search profiles and view their available properties</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.primary} />
        </TouchableOpacity>

        {/* University Filter Pills */}
        <View style={styles.universityFilterSection}>
          <Text style={[styles.filterSectionLabel, { color: theme.textSecondary }]}>Campus</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.universityPillsContainer}>
            <TouchableOpacity
              key="uni-all"
              style={[
                styles.universityPill,
                !activeUniversity && styles.universityPillActive,
                { backgroundColor: !activeUniversity ? colors.primary : isDarkMode ? theme.card : colors.white },
              ]}
              onPress={() => setActiveUniversity(null)}
              activeOpacity={0.8}
            >
              <Ionicons name="school" size={16} color={!activeUniversity ? colors.white : theme.text} />
              <Text style={[styles.universityPillText, { color: !activeUniversity ? colors.white : theme.text }]}>All</Text>
            </TouchableOpacity>
            {UNIVERSITY_OPTIONS.map((uni) => (
              <TouchableOpacity
                key={`uni-${uni.value}`}
                style={[
                  styles.universityPill,
                  activeUniversity === uni.value && styles.universityPillActive,
                  { backgroundColor: activeUniversity === uni.value ? colors.primary : isDarkMode ? theme.card : colors.white },
                ]}
                onPress={() => setActiveUniversity(uni.value)}
                activeOpacity={0.8}
              >
                <Ionicons name="location" size={16} color={activeUniversity === uni.value ? colors.white : theme.text} />
                <Text style={[styles.universityPillText, { color: activeUniversity === uni.value ? colors.white : theme.text }]}>{uni.label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </View>

      {/* Results */}
      {loading ? (
        // Card placeholders rather than a centred spinner: the results land in
        // the same shape, so nothing jumps when they arrive.
        <LoadingState shape="list" count={6} style={styles.loadingSkeleton} />
      ) : (
        <FlatList
          data={listingFeed}
          renderItem={({ item }) => {
            if (item.type === 'native') {
              return (
                <View style={styles.nativeAdItem}>
                  <NativeFeedAd />
                </View>
              );
            }

            return (
              <View style={styles.listingItem}>
                <ListingCard listing={item.item} immersive onPress={() => openListingDetail(item.item)} />
              </View>
            );
          }}
          keyExtractor={(item) => (item.type === 'native' ? item.id : item.item.id)}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
          ListHeaderComponent={
            <View style={styles.resultsHeader}>
              <Text style={[styles.resultsCount, { color: theme.text }]}>{filteredListings.length} properties found</Text>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="home-outline" size={64} color={colors.primary} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>No listings found</Text>
              <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>Try adjusting your filters</Text>
            </View>
          }
          ListFooterComponent={
            <View style={styles.listFooter}>
              <AdBanner showLabel={false} />
              <View style={styles.bottomSpacer} />
            </View>
          }
        />
      )}

      {/* Filter Modal */}
      <Modal visible={showFilters} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.background }]}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
              <TouchableOpacity onPress={() => setShowFilters(false)}>
                <Ionicons name="chevron-back" size={24} color={theme.text} />
              </TouchableOpacity>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Filters</Text>
              <View style={{ width: 24 }} />
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              <View style={styles.filterSection}>
                <Text style={[styles.filterLabel, { color: theme.text }]}>Bedrooms</Text>
                <View style={styles.pillRow}>
                  {bedroomOptions.map((opt) => renderPillButton(opt, selectedBedrooms === opt, () => setSelectedBedrooms(opt), `bed-${opt}`))}
                </View>
              </View>

              <View style={styles.filterSection}>
                <Text style={[styles.filterLabel, { color: theme.text }]}>Bathrooms</Text>
                <View style={styles.pillRow}>
                  {bathroomOptions.map((opt) => renderPillButton(opt, selectedBathrooms === opt, () => setSelectedBathrooms(opt), `bath-${opt}`))}
                </View>
              </View>

              <View style={styles.filterSection}>
                <Text style={[styles.filterLabel, { color: theme.text }]}>Campus</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.pillRow}>
                    {renderPillButton('Any', !activeUniversity, () => setActiveUniversity(null), 'campus-any')}
                    {UNIVERSITY_OPTIONS.map((uni) =>
                      renderPillButton(uni.label, activeUniversity === uni.value, () => setActiveUniversity(uni.value), `campus-${uni.value}`)
                    )}
                  </View>
                </ScrollView>
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: theme.border }]}>
              <TouchableOpacity
                style={[styles.showResultsButton, { backgroundColor: colors.primary }]}
                onPress={() => setShowFilters(false)}
                activeOpacity={0.9}
              >
                <Text style={styles.showResultsText}>Show {filteredListings.length} results</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};


const styles = StyleSheet.create({
  container: { flex: 1 },
  headerGradient: { paddingTop: 50, paddingBottom: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  backButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  filterIconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  assistantShortcut: { marginHorizontal: spacing.lg, marginBottom: spacing.md, minHeight: 66, borderRadius: borderRadius.lg, borderWidth: 1, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center' },
  assistantShortcutIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  assistantShortcutCopy: { flex: 1, paddingHorizontal: spacing.sm },
  assistantShortcutTitle: { fontSize: typography.sm, fontWeight: typography.bold },
  assistantShortcutSubtitle: { fontSize: typography.xs, lineHeight: 17, marginTop: 2 },
  universityFilterSection: { marginBottom: spacing.sm, paddingHorizontal: spacing.lg },
  filterSectionLabel: { fontSize: typography.xs, fontWeight: typography.semibold, marginBottom: spacing.xs, textTransform: 'uppercase', letterSpacing: 0.5 },
  universityPillsContainer: { gap: spacing.sm },
  universityPill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: borderRadius.full, gap: spacing.xs },
  universityPillActive: {},
  universityPillText: { fontSize: typography.sm, fontWeight: typography.medium },
  loadingSkeleton: { flex: 1, padding: spacing.lg },
  loadingText: { marginTop: spacing.md, fontSize: typography.base },
  listContent: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  listingItem: { marginBottom: spacing.md },
  nativeAdItem: { marginBottom: spacing.md },
  resultsHeader: { marginBottom: spacing.md },
  resultsCount: { fontSize: typography.base, fontWeight: typography.semibold },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: spacing['3xl'] },
  emptyTitle: { fontSize: typography.xl, fontWeight: typography.bold, marginTop: spacing.md },
  emptySubtitle: { fontSize: typography.base, marginTop: spacing.xs },
  listFooter: { paddingTop: spacing.md },
  bottomSpacer: { height: 100 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: borderRadius['2xl'], borderTopRightRadius: borderRadius['2xl'], maxHeight: '80%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.borderGray },
  modalTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  modalBody: { padding: spacing.lg },
  filterSection: { marginBottom: spacing.xl },
  filterLabel: { fontSize: typography.base, fontWeight: typography.semibold, marginBottom: spacing.md },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pillButton: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: borderRadius.full, borderWidth: 1, borderColor: colors.borderGray },
  pillButtonActive: { borderColor: colors.black },
  pillButtonText: { fontSize: typography.sm, fontWeight: typography.medium },
  pillButtonTextActive: {},
  modalFooter: { padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.borderGray },
  showResultsButton: { paddingVertical: spacing.md, borderRadius: borderRadius.xl, alignItems: 'center' },
  showResultsText: { color: colors.white, fontSize: typography.base, fontWeight: typography.semibold },
});
