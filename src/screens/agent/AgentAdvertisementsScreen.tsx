import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabase';
import { colors, gradients, spacing, typography } from '../../theme';
import { AgentScreenLayout } from '../../components/agent/AgentScreenLayout';
import { useTabBarClearance, useFabOffset } from '../../hooks/useTabBarClearance';
import { getUserHomeAds, getApprovedHomeAds } from '../../services/homeAdService';
import { HomeAd } from '../../types';
import { canAgentUpload, getTrialStatusInfo } from '../../utils/agentUtils';

const CARD_HEIGHT = 260;

export const AgentAdvertisementsScreen = () => {
  const navigation = useNavigation();
  const { user } = useAuth();
  // Floating tab bar is ~65px + bottom inset tall; without this the last
  // row sits underneath it.
  const tabBarClearance = useTabBarClearance();
  // Sits above the map FAB that AgentTabs renders on every agent tab.
  const fabBottom = useFabOffset(1);
  const [ads, setAds] = useState<HomeAd[]>([]);
  const [featuredAds, setFeaturedAds] = useState<HomeAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasPremiumAdsAccess, setHasPremiumAdsAccess] = useState(false);

  useEffect(() => {
    const checkPremiumAccess = async () => {
      if (!user?.id) {
        setHasPremiumAdsAccess(false);
        return;
      }

      if (user.agent_subscription_status === 'trial') {
        setHasPremiumAdsAccess(true);
        return;
      }

      try {
        const { data, error } = await supabase
          .from('agent_subscription_payments')
          .select('amount, plan, status')
          .eq('agent_id', user.id)
          .eq('status', 'verified')
          .order('submitted_at', { ascending: false })
          .limit(10);

        if (error) {
          throw error;
        }

        const hasPremium = (data ?? []).some((payment: any) => {
          const amount = Number(payment.amount ?? 0);
          return payment.plan === 'weekly' && Number.isFinite(amount) && amount >= 25;
        });

        setHasPremiumAdsAccess(hasPremium);
      } catch (error) {
        console.error('Failed to check premium advertising access', error);
        setHasPremiumAdsAccess(false);
      }
    };

    void checkPremiumAccess();
  }, [user?.id, user?.agent_subscription_status]);

  const canUpload = useMemo(
    () => canAgentUpload(user) && hasPremiumAdsAccess,
    [user, hasPremiumAdsAccess]
  );
  const trialStatus = useMemo(() => getTrialStatusInfo(user), [user]);

  const fetchAds = useCallback(async () => {
    if (!user?.id) {
      setAds([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      if (!refreshing) {
        setLoading(true);
      }

      const [userAds, approvedAds] = await Promise.all([
        getUserHomeAds(user.id),
        getApprovedHomeAds(),
      ]);

      setAds(userAds);
      setFeaturedAds(approvedAds);
    } catch (error) {
      console.error('Failed to load adverts', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshing, user?.id]);

  useEffect(() => {
    void fetchAds();
  }, [fetchAds]);

  const onRefresh = () => {
    setRefreshing(true);
    void fetchAds();
  };

  const handleUploadPress = () => {
    if (!canUpload) {
      if (trialStatus.trialEnded) {
        Alert.alert(
          'Trial Ended',
          trialStatus.message,
          [
            {
              text: 'Cancel',
              style: 'cancel',
            },
            {
              text: 'Subscribe',
              onPress: () => navigation.navigate('AgentBilling'),
            },
          ]
        );
      } else if (!hasPremiumAdsAccess && user?.agent_subscription_status !== 'trial') {
        Alert.alert(
          'Premium Plan Required',
          'Upgrade to the 25 ZMW/week premium plan to upload advertisements.',
          [
            { text: 'Maybe later', style: 'cancel' },
            {
              text: 'Go to Billing',
              onPress: () => navigation.navigate('AgentBilling'),
            },
          ]
        );
      } else {
        Alert.alert(
          'Upload Restricted',
          'Your account does not have permission to upload advertisements. Contact support for assistance.'
        );
      }
      return;
    }

    navigation.navigate('UploadAd');
  };

  const renderAdCard = (ad: HomeAd) => (
    <TouchableOpacity
      key={ad.id}
      style={styles.card}
      activeOpacity={0.9}
      onPress={() => navigation.navigate('AgentAdvertisementDetail', { advertisement: ad })}
    >
      <Image source={{ uri: ad.media_url }} style={styles.cardMedia} resizeMode="cover" />
      <LinearGradient colors={["rgba(0,0,0,0.05)", "rgba(0,0,0,0.8)"]} style={styles.cardOverlay}>
        <View style={styles.cardHeader}>
          <View style={styles.statusBadge}>
            <Ionicons
              name={ad.status === 'approved' ? 'checkmark-circle' : ad.status === 'rejected' ? 'close-circle' : 'time'}
              size={16}
              color={colors.white}
            />
            <Text style={styles.statusBadgeText}>{ad.status.toUpperCase()}</Text>
          </View>
          <View style={styles.metricPill}>
            <Ionicons name="calendar" size={14} color={colors.white} />
            <Text style={styles.metricText}>
              {new Date(ad.created_at).toLocaleDateString()}
            </Text>
          </View>
        </View>

        <View style={styles.cardContent}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {ad.title}
          </Text>
          {ad.description ? (
            <Text style={styles.cardDescription} numberOfLines={2}>
              {ad.description}
            </Text>
          ) : null}

          <View style={styles.cardMetricsRow}>
            <View style={styles.metricPill}>
              <Ionicons name="eye" size={14} color={colors.white} />
              <Text style={styles.metricText}>{ad.views}</Text>
            </View>
            <View style={styles.metricPill}>
              <Ionicons name="hand-left" size={14} color={colors.white} />
              <Text style={styles.metricText}>{ad.clicks}</Text>
            </View>
            <View style={[styles.metricPill, ad.payment_status === 'verified' ? styles.paymentVerifiedPill : styles.paymentPill]}>
              <Ionicons name="card" size={14} color={ad.payment_status === 'verified' ? colors.emerald : colors.warning} />
              <Text
                style={[
                  styles.metricText,
                  ad.payment_status === 'verified'
                    ? { color: colors.emerald }
                    : { color: colors.warning },
                ]}
              >
                {ad.payment_status === 'verified' ? 'Verified Payment' : 'Payment Pending'}
              </Text>
            </View>
          </View>
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );

  return (
    <AgentScreenLayout backgroundColor={colors.surface}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          {/* flex:1 so the subtitle wraps rather than shoving the icon out. */}
          <View style={styles.headerTextGroup}>
            <Text style={styles.headerTitle}>Your Adverts</Text>
            <Text style={styles.headerSubtitle}>
              Upgrade to the 25 ZMW/week premium plan to unlock advert uploads.
            </Text>
          </View>
          <View style={styles.headerIcon}>
            <Ionicons name="megaphone" size={24} color={colors.white} />
          </View>
        </View>
      </LinearGradient>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          style={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={[
            ads.length === 0 && featuredAds.length === 0
              ? styles.emptyContentContainer
              : styles.contentContainer,
            { paddingBottom: tabBarClearance },
          ]}
        >
          {ads.length === 0 && featuredAds.length === 0 ? (
            <View style={styles.emptyState}>
              <View style={styles.emptyIconWrapper}>
                <Ionicons name="images" size={48} color={colors.primary} />
              </View>
              <Text style={styles.emptyTitle}>No adverts yet</Text>
              <Text style={styles.emptyDescription}>
                Upgrade to the 25 ZMW/week premium plan to unlock advert uploads and reach more students.
              </Text>
              <TouchableOpacity
                style={styles.upgradeButton}
                onPress={() => navigation.navigate('AgentBilling')}
              >
                <Ionicons name="arrow-up-circle" size={18} color={colors.white} />
                <Text style={styles.upgradeButtonText}>Upgrade Plan</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {ads.length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Your Adverts</Text>
                  {ads.map(renderAdCard)}
                </View>
              )}

              {featuredAds.length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>All Student Adverts</Text>
                  {featuredAds.map(renderAdCard)}
                </View>
              )}
            </>
          )}
        </ScrollView>
      )}

      <TouchableOpacity
        style={[styles.fab, { bottom: fabBottom }, !canUpload && styles.fabDisabled]}
        onPress={handleUploadPress}
        activeOpacity={0.85}
      >
        <Ionicons name="add" size={28} color={colors.white} />
      </TouchableOpacity>
    </AgentScreenLayout>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerTextGroup: {
    flex: 1,
  },
  headerTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.white,
  },
  headerSubtitle: {
    marginTop: spacing.xs,
    color: 'rgba(255,255,255,0.85)',
    fontSize: typography.sm,
  },
  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    // A fixed circle must never be squashed into an oval by the text beside it.
    flexShrink: 0,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  section: {
    marginTop: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.primaryDark,
    marginBottom: spacing.sm,
  },
  contentContainer: {
    paddingVertical: spacing.lg,
    gap: spacing.lg,
  },
  emptyContentContainer: {
    flexGrow: 1,
    paddingVertical: spacing['2xl'],
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    height: CARD_HEIGHT,
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 6,
  },
  cardMedia: {
    width: '100%',
    height: '100%',
  },
  cardOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.lg,
    justifyContent: 'space-between',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: 'rgba(255,255,255,0.15)',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 999,
  },
  statusBadgeText: {
    color: colors.white,
    fontSize: typography.xs,
    fontWeight: typography.semibold,
  },
  cardContent: {
    gap: spacing.sm,
  },
  cardTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.white,
  },
  cardDescription: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: typography.sm,
  },
  cardMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  metricPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  metricText: {
    color: colors.white,
    fontSize: typography.xs,
    fontWeight: typography.semibold,
  },
  paymentPill: {
    backgroundColor: 'rgba(255, 193, 7, 0.18)',
  },
  paymentVerifiedPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.22)',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  emptyIconWrapper: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.primaryDark,
    textAlign: 'center',
  },
  emptyDescription: {
    fontSize: typography.sm,
    color: colors.darkGray,
    textAlign: 'center',
  },
  upgradeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: 999,
  },
  upgradeButtonText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  fabDisabled: {
    backgroundColor: colors.borderGray,
  },
});


