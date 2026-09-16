import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  ImageBackground,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AdBanner } from '../../components/AdBanner';
import { AssistantFloatingButton } from '../../components/AssistantFloatingButton';
import { supabase } from '../../config/supabase';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useFabOffset, useTabBarClearance } from '../../hooks/useTabBarClearance';
import { listAgents } from '../../services/agentAdminService';
import { getOpenComplaintCount } from '../../services/complaintService';
import { colors, spacing, typography } from '../../theme';
import { navigateToAvailableRoute } from '../../utils/stackNavigation';

interface MinisterStats {
  listings: number;
  agents: number;
  activeAgents: number;
  pendingVerifications: number;
  openComplaints: number;
}

const MINISTER_IMAGES = {
  hero: require('../../../assets/admin-dashboard/control-center-hero.jpg'),
  listings: require('../../../assets/admin-dashboard/listings.jpg'),
  bookings: require('../../../assets/admin-dashboard/bookings.jpg'),
  students: require('../../../assets/admin-dashboard/students.jpg'),
  marketplace: require('../../../assets/admin-dashboard/marketplace.jpg'),
  messages: require('../../../assets/admin-dashboard/messages.jpg'),
} as const;

const EMPTY_STATS: MinisterStats = {
  listings: 0,
  agents: 0,
  activeAgents: 0,
  pendingVerifications: 0,
  openComplaints: 0,
};

export const MinisterDashboardScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const { width } = useWindowDimensions();
  const tabBarClearance = useTabBarClearance();
  const assistantBottom = useFabOffset(0);

  const background = isDarkMode ? theme.background : '#061712';
  const surface = isDarkMode ? theme.card : '#0D2822';
  const text = '#F8FAFC';
  const muted = '#A9BDB6';
  const isCompact = width < 380;
  const sectionPadding = isCompact ? spacing.md : spacing.lg;
  const gridPadding = isCompact ? spacing.sm : spacing.md;
  const gridGap = isCompact ? spacing.xs : spacing.sm;
  const cardWidth = (width - gridPadding * 2 - gridGap) / 2;
  const primaryCardWidth = isCompact ? 208 : 236;

  const heroOpacity = useState(new Animated.Value(0))[0];
  const heroTranslateY = useState(new Animated.Value(18))[0];
  const metricsOpacity = useState(new Animated.Value(0))[0];
  const metricsTranslateY = useState(new Animated.Value(18))[0];
  const actionsOpacity = useState(new Animated.Value(0))[0];
  const actionsTranslateY = useState(new Animated.Value(18))[0];

  const [stats, setStats] = useState<MinisterStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchStats = useCallback(async () => {
    try {
      setLoading(true);
      const agents = await listAgents();
      const agentIds = agents.map((agent) => agent.id);
      const pendingRequest = agentIds.length
        ? supabase
            .from('agent_verification_requests')
            .select('*', { count: 'exact', head: true })
            .eq('status', 'pending')
            .in('user_id', agentIds)
        : Promise.resolve({ count: 0 });
      const listingRequest = agentIds.length
        ? supabase
            .from('listings')
            .select('*', { count: 'exact', head: true })
            .in('owner_id', agentIds)
        : Promise.resolve({ count: 0 });

      const [{ count: pending }, listingResult, openComplaints] = await Promise.all([
        pendingRequest,
        listingRequest,
        getOpenComplaintCount(),
      ]);

      setStats({
        listings: listingResult.count ?? 0,
        agents: agents.length,
        activeAgents: agents.filter((agent) => agent.is_active !== false).length,
        pendingVerifications: pending ?? 0,
        openComplaints,
      });
    } catch (error) {
      console.error('Error fetching minister stats:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const openRoute = useCallback(
    (routeName: string, params?: Record<string, unknown>) => {
      navigateToAvailableRoute(navigation, routeName, params);
    },
    [navigation]
  );

  useFocusEffect(
    useCallback(() => {
      void fetchStats();
    }, [fetchStats])
  );

  useEffect(() => {
    const animate = (opacity: any, translateY: any, duration: number) =>
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]);

    Animated.stagger(90, [
      animate(heroOpacity, heroTranslateY, 420),
      animate(metricsOpacity, metricsTranslateY, 380),
      animate(actionsOpacity, actionsTranslateY, 380),
    ]).start();
  }, [
    actionsOpacity,
    actionsTranslateY,
    heroOpacity,
    heroTranslateY,
    metricsOpacity,
    metricsTranslateY,
  ]);

  const promptedRef = useRef(false);
  useEffect(() => {
    if (promptedRef.current) return;
    if (user && user.role === 'minister' && !user.avatar_url) {
      promptedRef.current = true;
      Alert.alert(
        'Add your profile photo',
        'Students you assist will see your photo when they are welcomed. Add a clear profile picture so they recognise you.',
        [
          { text: 'Later', style: 'cancel' },
          { text: 'Add photo', onPress: () => openRoute('EditProfile') },
        ]
      );
    }
  }, [openRoute, user]);

  const metrics = useMemo(
    () => [
      { key: 'agents', label: 'CBU Assistants', value: stats.agents, icon: 'people' as const, image: MINISTER_IMAGES.students, color: '#0EA5E9', route: 'ManageAgents' },
      { key: 'active', label: 'Active Assistants', value: stats.activeAgents, icon: 'checkmark-circle' as const, image: MINISTER_IMAGES.listings, color: '#22C55E', route: 'ManageAgents' },
      { key: 'complaints', label: 'Open Complaints', value: stats.openComplaints, icon: 'chatbox-ellipses' as const, image: MINISTER_IMAGES.messages, color: '#F59E0B', route: 'ManageComplaints' },
      { key: 'verify', label: 'To Verify', value: stats.pendingVerifications, icon: 'shield-checkmark' as const, image: MINISTER_IMAGES.bookings, color: '#14B8A6', route: 'ManageAgentVerifications' },
    ],
    [stats]
  );

  const primaryActions = useMemo(
    () => [
      { key: 'agents', title: 'Manage CBU Assistants', subtitle: 'Profiles, activity and PDF roster', icon: 'people' as const, image: MINISTER_IMAGES.students, route: 'ManageAgents' },
      { key: 'receipts', title: 'CBU Payment PDFs', subtitle: 'Receipts linked to CBU Assistants', icon: 'receipt' as const, image: MINISTER_IMAGES.marketplace, route: 'StaffReceipts' },
      { key: 'map', title: 'Boarding House Map', subtitle: `${stats.listings} CBU Assistant listings`, icon: 'map' as const, image: MINISTER_IMAGES.listings, route: 'AdminListingsMap' },
      { key: 'complaints', title: 'Student Complaints', subtitle: 'Review concerns from CBU students', icon: 'chatbox-ellipses' as const, image: MINISTER_IMAGES.messages, route: 'ManageComplaints' },
    ],
    [stats.listings]
  );

  const tools = useMemo(
    () => [
      { key: 'add', title: 'Add CBU Assistance', icon: 'person-add' as const, color: '#0EA5E9', route: 'AddAgent' },
      { key: 'verify', title: 'Verify CBU Assistance', icon: 'shield-checkmark' as const, color: '#22C55E', route: 'ManageAgentVerifications' },
    ],
    []
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: background }]} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void fetchStats();
            }}
            tintColor={colors.white}
          />
        }
        contentContainerStyle={[styles.content, { paddingBottom: tabBarClearance + 72 }]}
      >
        <Animated.View style={{ opacity: heroOpacity, transform: [{ translateY: heroTranslateY }] }}>
          <ImageBackground
            source={MINISTER_IMAGES.hero}
            style={[styles.hero, { marginHorizontal: isCompact ? spacing.sm : spacing.md, borderRadius: isCompact ? 22 : 28 }]}
            imageStyle={[styles.heroImage, { borderRadius: isCompact ? 22 : 28 }]}
          >
            <LinearGradient
              colors={['rgba(3, 28, 23, 0.70)', 'rgba(7, 71, 57, 0.78)', 'rgba(5, 42, 35, 0.94)']}
              style={[styles.heroOverlay, { paddingHorizontal: sectionPadding }]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <View style={styles.heroHeaderRow}>
                <View style={styles.brandRow}>
                  <Image source={require('../../../assets/icon.png')} style={styles.brandLogo} />
                  <View>
                    <Text style={styles.brandName}>UNIHOUSE</Text>
                    <Text style={styles.brandTagline}>Minister workspace</Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => openRoute('Profile')} accessibilityLabel="Open profile">
                  <View style={[styles.avatar, isCompact && styles.avatarCompact]}>
                    <Ionicons name="person" size={isCompact ? 20 : 22} color={colors.white} />
                  </View>
                </TouchableOpacity>
              </View>

              <View style={styles.heroTitleBlock}>
                <Text style={[styles.greeting, isCompact && styles.greetingCompact]}>Minister Control Center</Text>
                <Text style={[styles.subGreeting, isCompact && styles.subGreetingCompact]} numberOfLines={1}>
                  Welcome back, {user?.full_name || 'Minister'}
                </Text>
              </View>

              <View style={styles.heroMetaRow}>
                <View style={styles.metaPill}>
                  <Ionicons name="people" size={14} color={colors.white} />
                  <Text style={styles.metaPillText}>{stats.agents} CBU assistants</Text>
                </View>
                <View style={styles.metaPill}>
                  <Ionicons name="chatbox-ellipses" size={14} color={colors.white} />
                  <Text style={styles.metaPillText}>{stats.openComplaints} open complaints</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.heroAction}
                onPress={() => openRoute('StaffReceipts')}
                activeOpacity={0.84}
                accessibilityRole="button"
                accessibilityLabel="Open CBU payment receipts and PDF tools"
              >
                <View style={styles.heroActionIcon}>
                  <Ionicons name="document-text" size={19} color={colors.primary} />
                </View>
                <View style={styles.heroActionCopy}>
                  <Text style={styles.heroActionTitle}>CBU Receipts & PDFs</Text>
                  <Text style={styles.heroActionSubtitle}>View, save or print CBU payment receipts</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.white} />
              </TouchableOpacity>
            </LinearGradient>
          </ImageBackground>
        </Animated.View>

        <View style={[styles.scopeCard, { backgroundColor: surface }]}>
          <View style={styles.scopeIcon}>
            <Ionicons name="shield-checkmark" size={18} color={colors.white} />
          </View>
          <View style={styles.scopeCopy}>
            <Text style={[styles.scopeTitle, { color: text }]}>CBU oversight only</Text>
            <Text style={[styles.scopeText, { color: muted }]}>
              Manage CBU BH Assistants, their listings, receipts and CBU student complaints. Other universities remain with Agents and Admins.
            </Text>
          </View>
        </View>

        <Animated.View style={{ opacity: metricsOpacity, transform: [{ translateY: metricsTranslateY }] }}>
          <SectionHeader title="Performance Snapshot" caption="Live totals" color={text} muted={muted} padding={sectionPadding} />
          <View style={[styles.grid, { paddingHorizontal: gridPadding, gap: gridGap }]}>
            {metrics.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={[styles.statCard, { width: cardWidth }]}
                onPress={() => openRoute(item.route)}
                activeOpacity={0.9}
              >
                <ImageBackground source={item.image} style={styles.statImage} imageStyle={styles.statImageRadius}>
                  <LinearGradient colors={['rgba(3, 28, 23, 0.18)', 'rgba(3, 28, 23, 0.92)']} style={styles.statGradient}>
                    <View style={[styles.statIcon, { backgroundColor: item.color }]}>
                      <Ionicons name={item.icon} size={18} color={colors.white} />
                    </View>
                    <Text style={styles.statValue}>{item.value}</Text>
                    <Text style={styles.statLabel} numberOfLines={1}>{item.label}</Text>
                  </LinearGradient>
                </ImageBackground>
              </TouchableOpacity>
            ))}
          </View>
        </Animated.View>

        <Animated.View style={{ opacity: actionsOpacity, transform: [{ translateY: actionsTranslateY }] }}>
          <SectionHeader title="Primary Actions" caption="Most used tools" color={text} muted={muted} padding={sectionPadding} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.actionRail, { paddingHorizontal: sectionPadding }]}>
            {primaryActions.map((action) => (
              <TouchableOpacity
                key={action.key}
                style={[styles.primaryCard, { width: primaryCardWidth }]}
                onPress={() => openRoute(action.route)}
                activeOpacity={0.9}
              >
                <ImageBackground source={action.image} style={styles.primaryImage} imageStyle={styles.primaryImageRadius}>
                  <LinearGradient colors={['rgba(3, 28, 23, 0.22)', 'rgba(3, 28, 23, 0.94)']} style={styles.primaryGradient}>
                    <View style={styles.primaryIcon}>
                      <Ionicons name={action.icon} size={22} color={colors.white} />
                    </View>
                    <Text style={styles.primaryTitle}>{action.title}</Text>
                    <Text style={styles.primarySubtitle} numberOfLines={2}>{action.subtitle}</Text>
                  </LinearGradient>
                </ImageBackground>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <SectionHeader title="Operations Tools" caption="CBU management" color={text} muted={muted} padding={sectionPadding} />
          <View style={[styles.grid, { paddingHorizontal: gridPadding, gap: gridGap }]}>
            {tools.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={[styles.toolCard, { backgroundColor: surface, width: cardWidth }]}
                onPress={() => openRoute(item.route)}
                activeOpacity={0.85}
              >
                <View style={[styles.toolIcon, { backgroundColor: item.color }]}>
                  <Ionicons name={item.icon} size={18} color={colors.white} />
                </View>
                <Text style={[styles.toolText, { color: text }]} numberOfLines={2}>{item.title}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </Animated.View>

        {loading ? (
          <View style={[styles.loadingCard, { backgroundColor: surface, marginHorizontal: sectionPadding }]}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={[styles.loadingText, { color: muted }]}>Refreshing CBU dashboard data...</Text>
          </View>
        ) : null}

        <View style={styles.adSection}><AdBanner showLabel={false} /></View>
      </ScrollView>
      <AssistantFloatingButton bottom={assistantBottom} onPress={() => openRoute('UniHouseAssistant')} />
    </SafeAreaView>
  );
};

const SectionHeader = ({ title, caption, color, muted, padding }: any) => (
  <View style={[styles.sectionHeader, { paddingHorizontal: padding }]}>
    <Text style={[styles.sectionTitle, { color }]}>{title}</Text>
    <Text style={[styles.sectionCaption, { color: muted }]}>{caption}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingBottom: spacing['3xl'] },
  hero: { marginTop: spacing.sm, borderRadius: 28, overflow: 'hidden' },
  heroImage: { resizeMode: 'cover' },
  heroOverlay: { minHeight: 292, paddingTop: spacing.md, paddingBottom: spacing.lg },
  heroHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandLogo: { width: 42, height: 42, borderRadius: 12 },
  brandName: { color: colors.white, fontSize: typography.lg, fontWeight: typography.bold, letterSpacing: 0.4 },
  brandTagline: { color: 'rgba(255,255,255,0.76)', fontSize: 10, marginTop: 1 },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  avatarCompact: { width: 40, height: 40, borderRadius: 20 },
  heroTitleBlock: { marginTop: spacing.lg },
  greeting: { fontSize: typography['2xl'], fontWeight: typography.bold, color: colors.white },
  greetingCompact: { fontSize: typography.xl },
  subGreeting: { fontSize: typography.sm, color: 'rgba(255,255,255,0.86)', marginTop: spacing.xs },
  subGreetingCompact: { fontSize: typography.xs },
  heroMetaRow: { marginTop: spacing.md, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metaPill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: 999, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.24)' },
  metaPillText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold },
  heroAction: { minHeight: 56, marginTop: spacing.md, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, borderRadius: 16, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  heroActionIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  heroActionCopy: { flex: 1, marginHorizontal: spacing.sm },
  heroActionTitle: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  heroActionSubtitle: { color: 'rgba(255,255,255,0.76)', fontSize: 11, marginTop: 2 },
  scopeCard: { marginHorizontal: spacing.md, marginTop: spacing.md, borderRadius: 18, padding: spacing.md, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, borderWidth: 1, borderColor: 'rgba(148,163,184,0.14)' },
  scopeIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  scopeCopy: { flex: 1 },
  scopeTitle: { fontSize: typography.sm, fontWeight: typography.bold },
  scopeText: { fontSize: typography.xs, lineHeight: 17, marginTop: 3 },
  sectionHeader: { marginTop: spacing.lg, marginBottom: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  sectionCaption: { fontSize: typography.xs, fontWeight: typography.medium, textTransform: 'uppercase', letterSpacing: 0.8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  statCard: { minHeight: 148, borderRadius: 20, overflow: 'hidden' },
  statImage: { flex: 1, minHeight: 148 },
  statImageRadius: { borderRadius: 20 },
  statGradient: { borderRadius: 20, paddingHorizontal: spacing.md, paddingVertical: spacing.md, minHeight: 148, justifyContent: 'space-between' },
  statIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: typography['2xl'], fontWeight: typography.bold, color: colors.white, marginTop: spacing.md, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: typography.xs, color: 'rgba(255,255,255,0.9)', fontWeight: typography.medium, marginTop: spacing.xs },
  actionRail: { gap: spacing.md },
  primaryCard: { minHeight: 164, borderRadius: 22, overflow: 'hidden' },
  primaryImage: { flex: 1, minHeight: 164 },
  primaryImageRadius: { borderRadius: 22 },
  primaryGradient: { borderRadius: 22, padding: spacing.lg, minHeight: 164, justifyContent: 'space-between' },
  primaryIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' },
  primaryTitle: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold, marginTop: spacing.lg },
  primarySubtitle: { color: 'rgba(255,255,255,0.86)', fontSize: typography.sm, marginTop: spacing.xs },
  toolCard: { borderRadius: 18, paddingVertical: spacing.md, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: 'rgba(148,163,184,0.14)' },
  toolIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  toolText: { flex: 1, fontSize: typography.sm, fontWeight: typography.semibold },
  loadingCard: { marginTop: spacing.lg, borderRadius: 18, padding: spacing.lg, alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: 'rgba(148,163,184,0.12)' },
  loadingText: { fontSize: typography.sm },
  adSection: { marginTop: spacing.xl, paddingHorizontal: spacing.lg },
});
