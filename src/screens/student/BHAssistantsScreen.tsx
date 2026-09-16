import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { RemoteImage } from '../../components/RemoteImage';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, shadows, spacing, typography } from '../../theme';
import {
  listPublicAssistants,
  PublicAssistant,
} from '../../services/assistantDirectoryService';

export const BHAssistantsScreen = ({ navigation }: any) => {
  const { theme, isDarkMode } = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 380;
  const [assistants, setAssistants] = useState<PublicAssistant[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setAssistants(await listPublicAssistants());
    } catch (loadError) {
      console.error('Could not load the BH Assistance directory:', loadError);
      setError('The directory could not be loaded. Check your connection and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    if (!normalized) return assistants;
    return assistants.filter((assistant) =>
      `${assistant.full_name ?? ''} ${assistant.university ?? ''}`
        .toLocaleLowerCase()
        .includes(normalized)
    );
  }, [assistants, query]);

  const renderAssistant = ({ item }: { item: PublicAssistant }) => {
    const rating = item.average_rating ?? 0;
    return (
      <TouchableOpacity
        style={[
          styles.card,
          shadows.card,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}
        onPress={() => navigation.navigate('BHAssistantProfile', { assistantId: item.id, assistant: item })}
        activeOpacity={0.82}
        accessibilityRole="button"
        accessibilityLabel={`View ${item.full_name}'s profile and listings`}
      >
        <RemoteImage
          uri={item.avatar_url}
          bucket="avatars"
          style={[styles.avatar, compact && styles.avatarCompact]}
          fallbackIcon="person"
          showSpinner={false}
        />
        <View style={styles.cardBody}>
          <View style={styles.nameRow}>
            <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
              {item.full_name || 'BH Assistant'}
            </Text>
            <Ionicons name="checkmark-circle" size={18} color={colors.success} />
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="school-outline" size={15} color={theme.textSecondary} />
            <Text style={[styles.meta, { color: theme.textSecondary }]} numberOfLines={1}>
              {item.university || 'University not specified'}
            </Text>
          </View>
          <View style={styles.statsRow}>
            <View style={[styles.statPill, { backgroundColor: isDarkMode ? theme.surface : colors.primaryMuted }]}>
              <Ionicons name="home-outline" size={14} color={theme.linkColor} />
              <Text style={[styles.statText, { color: theme.linkColor }]}>
                {item.listing_count} {item.listing_count === 1 ? 'listing' : 'listings'}
              </Text>
            </View>
            {item.total_ratings ? (
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={14} color={colors.warning} />
                <Text style={[styles.ratingText, { color: theme.textSecondary }]}>
                  {rating.toFixed(1)}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <View style={[styles.chevron, { backgroundColor: isDarkMode ? theme.surface : colors.primarySoft }]}>
          <Ionicons name="chevron-forward" size={19} color={theme.linkColor} />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={styles.page}>
        <View style={styles.header}>
          <TouchableOpacity
            style={[styles.headerButton, { backgroundColor: theme.card, borderColor: theme.border }]}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </TouchableOpacity>
          <View style={styles.headerCopy}>
            <Text style={[styles.headerTitle, { color: theme.text }]}>BH Assistants</Text>
            <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>Find accommodation support</Text>
          </View>
          <View style={styles.headerButtonPlaceholder} />
        </View>

        <LinearGradient colors={['#0F2A24', '#245E50']} style={styles.hero}>
          <View style={styles.heroIcon}>
            <Ionicons name="people" size={25} color={colors.white} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroTitle}>Know who you are dealing with</Text>
            <Text style={styles.heroSubtitle}>
              View an assistant's photo, campus and current properties before opening a listing.
            </Text>
          </View>
        </LinearGradient>

        <View
          style={[
            styles.searchBox,
            shadows.sm,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}
        >
          <Ionicons name="search" size={20} color={theme.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search name or university"
            placeholderTextColor={theme.textTertiary}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search BH Assistants"
          />
          {query.length > 0 ? (
            <TouchableOpacity onPress={() => setQuery('')} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={20} color={theme.textTertiary} />
            </TouchableOpacity>
          ) : null}
        </View>

        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.stateText, { color: theme.textSecondary }]}>Loading assistants…</Text>
          </View>
        ) : (
          <FlatList
            data={filtered}
            renderItem={renderAssistant}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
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
            ListHeaderComponent={
              <View style={styles.resultsHeading}>
                <Text style={[styles.resultsTitle, { color: theme.text }]}>Available assistants</Text>
                <Text style={[styles.resultsCount, { color: theme.textSecondary }]}>
                  {filtered.length} found
                </Text>
              </View>
            }
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <View style={[styles.emptyIcon, { backgroundColor: colors.primaryMuted }]}>
                  <Ionicons name={error ? 'cloud-offline-outline' : 'search-outline'} size={32} color={colors.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  {error ? 'Could not load assistants' : 'No assistants found'}
                </Text>
                <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                  {error || 'Try a different name or university.'}
                </Text>
                {error ? (
                  <TouchableOpacity style={styles.retryButton} onPress={() => void load()}>
                    <Text style={styles.retryText}>Try again</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            }
            ListFooterComponent={<View style={styles.footerSpace} />}
          />
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  page: { flex: 1, width: '100%', maxWidth: 760, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 64,
  },
  headerButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  headerButtonPlaceholder: { width: 42 },
  headerCopy: { flex: 1, alignItems: 'center', paddingHorizontal: spacing.sm },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  headerSubtitle: { fontSize: typography.xs, marginTop: 2 },
  hero: {
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    padding: spacing.md,
    minHeight: 116,
    borderRadius: borderRadius['2xl'],
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCopy: { flex: 1 },
  heroTitle: { color: colors.white, fontSize: typography.lg, fontWeight: typography.bold },
  heroSubtitle: { color: 'rgba(255,255,255,0.78)', fontSize: typography.sm, lineHeight: 19, marginTop: 4 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.lg,
    borderWidth: 1,
  },
  searchInput: { flex: 1, fontSize: typography.base, paddingVertical: spacing.sm },
  listContent: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  resultsHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  resultsTitle: { fontSize: typography.base, fontWeight: typography.bold },
  resultsCount: { fontSize: typography.sm },
  card: {
    minHeight: 104,
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    padding: spacing.sm,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: { width: 82, height: 82, borderRadius: 19 },
  avatarCompact: { width: 70, height: 70, borderRadius: 17 },
  cardBody: { flex: 1, paddingHorizontal: spacing.md },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  name: { flexShrink: 1, fontSize: typography.base, fontWeight: typography.bold },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  meta: { flex: 1, fontSize: typography.sm },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: borderRadius.full,
  },
  statText: { color: colors.primary, fontSize: typography.xs, fontWeight: typography.semibold },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { fontSize: typography.xs, fontWeight: typography.semibold },
  chevron: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  centerState: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  stateText: { marginTop: spacing.sm, fontSize: typography.sm },
  emptyState: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingTop: spacing['2xl'] },
  emptyIcon: { width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { marginTop: spacing.md, fontSize: typography.lg, fontWeight: typography.bold, textAlign: 'center' },
  emptySubtitle: { marginTop: spacing.xs, fontSize: typography.sm, lineHeight: 20, textAlign: 'center' },
  retryButton: { marginTop: spacing.md, backgroundColor: colors.primary, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: borderRadius.full },
  retryText: { color: colors.white, fontWeight: typography.semibold },
  footerSpace: { height: 34 },
});
