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
          <TouchableOpacity onPress={() => setShowFilters(true)} style={[styles.filterIconButton, { backgroundColor: isDarkMode ? theme.card : colors.white }, shadows.sm]}>
            <Ionicons name="options-outline" size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>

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
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading listings...</Text>
        </View>
      ) : (
        <FlatList
          data={listingFeed}
          renderItem={({ item }) => {
            if (item.type === 'native') {
              return (
                <View style={styles.nativeAdItem}>
                  <NativeFeedAd showLabel={false} />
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
          <View style={[styles.modalContent, { backgroundColor: isDarkMode ? theme.card : colors.white }]}>
            {/* Modal Handle */}
            <View style={styles.modalHandle}>
              <View style={[styles.modalHandleBar, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.2)' }]} />
            </View>

            <View style={[styles.modalHeader, { borderBottomColor: isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)' }]}>
              <View style={styles.modalHeaderLeft}>
                <View style={[styles.modalIconContainer, { backgroundColor: colors.primary + '15' }]}>
                  <Ionicons name="options" size={20} color={colors.primary} />
                </View>
                <Text style={[styles.modalTitle, { color: theme.text }]}>Filters</Text>
              </View>
              <TouchableOpacity 
                onPress={() => setShowFilters(false)}
                style={[styles.closeButton, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)' }]}
              >
                <Ionicons name="close" size={20} color={theme.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              {/* Bedrooms Filter */}
              <View style={[styles.filterSection, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.05)' : '#F8F9FA', borderRadius: borderRadius.xl, padding: spacing.md }]}>
                <View style={styles.filterHeader}>
                  <Ionicons name="bed-outline" size={20} color={colors.primary} />
                  <Text style={[styles.filterLabel, { color: theme.text }]}>Bedrooms</Text>
                </View>
                <View style={styles.pillRow}>
                  {bedroomOptions.map((opt) => (
                    <TouchableOpacity
                      key={`bed-${opt}`}
                      style={[
                        styles.pillButton,
                        selectedBedrooms === opt && styles.pillButtonActive,
                        { 
                          backgroundColor: selectedBedrooms === opt ? colors.primary : isDarkMode ? theme.background : colors.white,
                          borderColor: selectedBedrooms === opt ? colors.primary : isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                        }
                      ]}
                      onPress={() => setSelectedBedrooms(opt)}
                      activeOpacity={0.7}
                    >
                      <Text style={[
                        styles.pillButtonText,
                        { color: selectedBedrooms === opt ? colors.white : theme.text }
                      ]}>
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Bathrooms Filter */}
              <View style={[styles.filterSection, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.05)' : '#F8F9FA', borderRadius: borderRadius.xl, padding: spacing.md }]}>
                <View style={styles.filterHeader}>
                  <Ionicons name="water-outline" size={20} color={colors.primary} />
                  <Text style={[styles.filterLabel, { color: theme.text }]}>Bathrooms</Text>
                </View>
                <View style={styles.pillRow}>
                  {bathroomOptions.map((opt) => (
                    <TouchableOpacity
                      key={`bath-${opt}`}
                      style={[
                        styles.pillButton,
                        selectedBathrooms === opt && styles.pillButtonActive,
                        { 
                          backgroundColor: selectedBathrooms === opt ? colors.primary : isDarkMode ? theme.background : colors.white,
                          borderColor: selectedBathrooms === opt ? colors.primary : isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                        }
                      ]}
                      onPress={() => setSelectedBathrooms(opt)}
                      activeOpacity={0.7}
                    >
                      <Text style={[
                        styles.pillButtonText,
                        { color: selectedBathrooms === opt ? colors.white : theme.text }
                      ]}>
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Campus Filter */}
              <View style={[styles.filterSection, { backgroundColor: isDarkMode ? 'rgba(255,255,255,0.05)' : '#F8F9FA', borderRadius: borderRadius.xl, padding: spacing.md }]}>
                <View style={styles.filterHeader}>
                  <Ionicons name="school-outline" size={20} color={colors.primary} />
                  <Text style={[styles.filterLabel, { color: theme.text }]}>Campus</Text>
                </View>
                <View style={styles.campusGrid}>
                  <TouchableOpacity
                    key="campus-any"
                    style={[
                      styles.campusCard,
                      !activeUniversity && styles.campusCardActive,
                      { 
                        backgroundColor: !activeUniversity ? colors.primary : isDarkMode ? theme.background : colors.white,
                        borderColor: !activeUniversity ? colors.primary : isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                      }
                    ]}
                    onPress={() => setActiveUniversity(null)}
                    activeOpacity={0.7}
                  >
                    <Ionicons name="apps" size={18} color={!activeUniversity ? colors.white : theme.text} />
                    <Text style={[
                      styles.campusCardText,
                      { color: !activeUniversity ? colors.white : theme.text }
                    ]}>
                      All
                    </Text>
                  </TouchableOpacity>
                  {UNIVERSITY_OPTIONS.map((uni) => (
                    <TouchableOpacity
                      key={`campus-${uni.value}`}
                      style={[
                        styles.campusCard,
                        activeUniversity === uni.value && styles.campusCardActive,
                        { 
                          backgroundColor: activeUniversity === uni.value ? colors.primary : isDarkMode ? theme.background : colors.white,
                          borderColor: activeUniversity === uni.value ? colors.primary : isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
                        }
                      ]}
                      onPress={() => setActiveUniversity(uni.value)}
                      activeOpacity={0.7}
                    >
                      <Ionicons name="location" size={18} color={activeUniversity === uni.value ? colors.white : theme.text} />
                      <Text style={[
                        styles.campusCardText,
                        { color: activeUniversity === uni.value ? colors.white : theme.text }
                      ]}>
                        {uni.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <View style={{ height: spacing.xl }} />
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: isDarkMode ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)', backgroundColor: isDarkMode ? theme.card : colors.white }]}>
              <TouchableOpacity
                style={[styles.showResultsButton, { backgroundColor: colors.primary }]}
                onPress={() => setShowFilters(false)}
                activeOpacity={0.9}
              >
                <Ionicons name="checkmark-circle" size={20} color={colors.white} />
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
  universityFilterSection: { marginBottom: spacing.sm, paddingHorizontal: spacing.lg },
  filterSectionLabel: { fontSize: typography.xs, fontWeight: typography.semibold, marginBottom: spacing.xs, textTransform: 'uppercase', letterSpacing: 0.5 },
  universityPillsContainer: { gap: spacing.sm },
  universityPill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: borderRadius.full, gap: spacing.xs },
  universityPillActive: {},
  universityPillText: { fontSize: typography.sm, fontWeight: typography.medium },
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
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
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { 
    borderTopLeftRadius: 24, 
    borderTopRightRadius: 24, 
    maxHeight: '85%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  modalHandle: {
    alignItems: 'center',
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  modalHandleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  modalHeader: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    justifyContent: 'space-between', 
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  modalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  modalIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: { padding: spacing.lg },
  filterSection: { marginBottom: spacing.lg },
  filterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  filterLabel: { fontSize: typography.base, fontWeight: typography.bold },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pillButton: { 
    paddingHorizontal: spacing.lg, 
    paddingVertical: spacing.md, 
    borderRadius: borderRadius.full, 
    borderWidth: 1.5,
    minWidth: 60,
    alignItems: 'center',
  },
  pillButtonActive: {},
  pillButtonText: { fontSize: typography.base, fontWeight: typography.semibold },
  pillButtonTextActive: {},
  campusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  campusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.lg,
    borderWidth: 1.5,
    minWidth: 80,
  },
  campusCardActive: {},
  campusCardText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  modalFooter: { 
    padding: spacing.lg, 
    borderTopWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 4,
  },
  showResultsButton: { 
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md, 
    borderRadius: borderRadius.xl,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  showResultsText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
});
