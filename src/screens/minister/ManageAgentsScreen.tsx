import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  ActivityIndicator,
  Alert,
  ImageBackground,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { AdBanner } from '../../components/AdBanner';
import { colors, typography, spacing } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { listAgents } from '../../services/agentAdminService';
import { User } from '../../types';
import { shareAssistanceRosterPdf } from '../../services/assistanceReportService';
import { RemoteImage } from '../../components/RemoteImage';

const ASSISTANCE_IMAGES = [
  require('../../../assets/admin-dashboard/listings.jpg'),
  require('../../../assets/admin-dashboard/bookings.jpg'),
  require('../../../assets/admin-dashboard/students.jpg'),
] as const;

export const ManageAgentsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const { width } = useWindowDimensions();
  const isCompact = width < 380;
  const pageBackground = isDarkMode ? theme.background : '#061712';
  const surface = isDarkMode ? theme.card : '#0D2822';
  const pageText = '#F8FAFC';
  const mutedText = '#A9BDB6';
  const [agents, setAgents] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);

  const exportRoster = async () => {
    setExporting(true);
    try {
      await shareAssistanceRosterPdf(
        filtered,
        user?.role === 'minister' ? 'CBU' : 'All universities'
      );
    } catch (error: any) {
      console.error('Could not create BH Assistance roster PDF:', error);
      Alert.alert(
        'Could not create PDF',
        'The roster could not be generated right now. Please close other apps and try again.'
      );
    } finally {
      setExporting(false);
    }
  };

  const fetch = useCallback(async () => {
    try {
      setAgents(await listAgents());
    } catch (error) {
      console.error('Error listing agents:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetch();
  }, [fetch]);

  useFocusEffect(
    useCallback(() => {
      fetch();
    }, [fetch])
  );

  const filtered = agents.filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.full_name?.toLowerCase().includes(q) ||
      a.email?.toLowerCase().includes(q) ||
      a.university?.toLowerCase().includes(q)
    );
  });

  const activeCount = agents.filter((agent) => agent.is_active !== false).length;

  const renderItem = ({ item, index }: { item: User; index: number }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => navigation.navigate('AgentDetail', { agentId: item.id })}
      activeOpacity={0.85}
    >
      <ImageBackground
        source={ASSISTANCE_IMAGES[index % ASSISTANCE_IMAGES.length]}
        style={styles.cardImage}
        imageStyle={styles.cardImageRadius}
      >
        <LinearGradient
          colors={['rgba(3,28,23,0.30)', 'rgba(3,28,23,0.96)']}
          style={styles.cardOverlay}
        >
          <View style={styles.cardTopRow}>
            <RemoteImage
              uri={item.avatar_url}
              bucket="avatars"
              style={styles.avatar}
              fallbackIcon="person"
              showSpinner={false}
            />
            <View style={[styles.statusBadge, item.is_active === false && styles.statusBadgeSuspended]}>
              <View style={[styles.statusDot, item.is_active === false && styles.statusDotSuspended]} />
              <Text style={styles.statusText}>{item.is_active === false ? 'Suspended' : 'Active'}</Text>
            </View>
          </View>
          <View style={styles.cardBottomRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>{item.full_name}</Text>
              <Text style={styles.email} numberOfLines={1}>{item.email}</Text>
              <View style={styles.metaRow}>
                <Ionicons name="school" size={13} color="rgba(255,255,255,0.78)" />
                <Text style={styles.meta}>{item.university || 'University not set'}</Text>
              </View>
            </View>
            <View style={styles.openButton}>
              <Ionicons name="chevron-forward" size={20} color={colors.white} />
            </View>
          </View>
        </LinearGradient>
      </ImageBackground>
    </TouchableOpacity>
  );

  return (
    <AdminScreenLayout backgroundColor={pageBackground}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={pageText} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: pageText }]}>BH Assistance</Text>
        <TouchableOpacity style={styles.headerAddButton} onPress={() => navigation.navigate('AddAgent')}>
          <Ionicons name="person-add" size={20} color={colors.white} />
        </TouchableOpacity>
      </View>

      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        data={filtered}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        style={{ backgroundColor: pageBackground }}
        contentContainerStyle={[
          styles.listContent,
          { paddingHorizontal: isCompact ? spacing.sm : spacing.md },
        ]}
        ListHeaderComponent={
          <View>
            <ImageBackground
              source={require('../../../assets/admin-dashboard/control-center-hero.jpg')}
              style={styles.hero}
              imageStyle={styles.heroImage}
            >
              <LinearGradient
                colors={['rgba(3,28,23,0.62)', 'rgba(5,66,53,0.82)', 'rgba(3,28,23,0.96)']}
                style={styles.heroOverlay}
              >
                <View style={styles.heroIconRow}>
                  <View style={styles.heroIcon}>
                    <Ionicons name="people" size={24} color={colors.white} />
                  </View>
                  <Text style={styles.heroScope}>{user?.role === 'minister' ? 'CBU oversight' : 'All universities'}</Text>
                </View>
                <Text style={[styles.heroTitle, isCompact && styles.heroTitleCompact]}>BH Assistance Directory</Text>
                <Text style={styles.heroSubtitle}>Manage profiles, activity and printable identification rosters.</Text>
                <View style={styles.summaryRow}>
                  <View style={styles.summaryPill}><Text style={styles.summaryValue}>{agents.length}</Text><Text style={styles.summaryLabel}>Total</Text></View>
                  <View style={styles.summaryPill}><Text style={styles.summaryValue}>{activeCount}</Text><Text style={styles.summaryLabel}>Active</Text></View>
                  <View style={styles.summaryPill}><Text style={styles.summaryValue}>{agents.length - activeCount}</Text><Text style={styles.summaryLabel}>Suspended</Text></View>
                </View>
                <TouchableOpacity
                  style={[styles.exportButton, filtered.length === 0 && { opacity: 0.5 }]}
                  onPress={() => void exportRoster()}
                  disabled={exporting || filtered.length === 0}
                  accessibilityRole="button"
                  accessibilityLabel="Generate BH Assistance roster PDF"
                >
                  {exporting ? <ActivityIndicator size="small" color={colors.primary} /> : <Ionicons name="document-text" size={20} color={colors.primary} />}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.exportTitle}>{exporting ? 'Creating PDF…' : 'Generate PDF roster'}</Text>
                    <Text style={styles.exportSubtitle}>{user?.role === 'minister' ? 'CBU Assistants with profile photos' : 'Current filtered directory with photos'}</Text>
                  </View>
                  {!exporting && <Ionicons name="download-outline" size={20} color={colors.primary} />}
                </TouchableOpacity>
              </LinearGradient>
            </ImageBackground>

            <View style={[styles.searchBox, { backgroundColor: surface }]}>
              <Ionicons name="search" size={19} color={mutedText} />
              <TextInput
                style={[styles.searchInput, { color: pageText }]}
                placeholder="Search name, email or university"
                placeholderTextColor={mutedText}
                value={search}
                onChangeText={setSearch}
              />
            </View>
            <View style={styles.directoryHeading}>
              <Text style={[styles.directoryTitle, { color: pageText }]}>Current Assistants</Text>
              <Text style={[styles.directoryCount, { color: mutedText }]}>{filtered.length} shown</Text>
            </View>
          </View>
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetch();
            }}
          />
        }
        ListEmptyComponent={
          !loading ? (
            <View style={styles.empty}>
              <Ionicons name="people-outline" size={64} color="#789088" />
              <Text style={[styles.emptyText, { color: mutedText }]}>No Assistants found</Text>
              <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('AddAgent')}>
                <Text style={styles.addBtnText}>Add Assistance</Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
        ListFooterComponent={
          <View style={styles.adSection}>
            <AdBanner showLabel={false} />
          </View>
        }
      />
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  headerAddButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  hero: {
    borderRadius: 24,
    overflow: 'hidden',
    minHeight: 330,
  },
  heroImage: { borderRadius: 24 },
  heroOverlay: {
    minHeight: 330,
    padding: spacing.lg,
    justifyContent: 'flex-end',
  },
  heroIconRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(16,185,129,0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  heroScope: {
    color: colors.white,
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    backgroundColor: 'rgba(3,28,23,0.66)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 999,
  },
  heroTitle: { color: colors.white, fontSize: typography['2xl'], fontWeight: typography.bold, marginTop: spacing.lg },
  heroTitleCompact: { fontSize: typography.xl },
  heroSubtitle: { color: 'rgba(255,255,255,0.82)', fontSize: typography.sm, lineHeight: 20, marginTop: 4 },
  summaryRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  summaryPill: {
    flex: 1,
    minHeight: 54,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  summaryValue: { color: colors.white, fontSize: typography.lg, fontWeight: typography.bold, fontVariant: ['tabular-nums'] },
  summaryLabel: { color: 'rgba(255,255,255,0.76)', fontSize: 10, marginTop: 1 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: 16,
    paddingHorizontal: spacing.md,
    height: 52,
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.14)',
  },
  searchInput: { flex: 1, fontSize: typography.base },
  exportButton: {
    marginTop: spacing.md,
    borderRadius: 14,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  exportTitle: { color: '#0B3B35', fontSize: typography.sm, fontWeight: typography.bold },
  exportSubtitle: { color: '#55716A', fontSize: 11, marginTop: 1 },
  directoryHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  directoryTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  directoryCount: { fontSize: typography.xs, fontWeight: typography.semibold, textTransform: 'uppercase', letterSpacing: 0.6 },
  listContent: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingBottom: spacing['3xl'] },
  adSection: {
    paddingTop: spacing.xl,
  },
  card: {
    marginBottom: spacing.md,
    borderRadius: 20,
    overflow: 'hidden',
    minHeight: 190,
  },
  cardImage: { minHeight: 190 },
  cardImageRadius: { borderRadius: 20 },
  cardOverlay: { minHeight: 190, padding: spacing.md, justifyContent: 'space-between' },
  cardTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  cardBottomRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(5,150,105,0.88)',
  },
  statusBadgeSuspended: { backgroundColor: 'rgba(220,38,38,0.90)' },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#A7F3D0' },
  statusDotSuspended: { backgroundColor: '#FECACA' },
  statusText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.bold },
  openButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 2,
    borderColor: colors.white,
  },
  name: { color: colors.white, fontSize: typography.lg, fontWeight: typography.bold },
  email: { color: 'rgba(255,255,255,0.78)', fontSize: typography.sm, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  meta: { color: 'rgba(255,255,255,0.78)', fontSize: typography.xs },
  empty: { alignItems: 'center', paddingVertical: spacing['3xl'] },
  emptyText: { fontSize: typography.base, fontWeight: typography.semibold, marginTop: spacing.md },
  addBtn: {
    marginTop: spacing.lg,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: 999,
  },
  addBtnText: { color: colors.white, fontWeight: typography.semibold },
});
