import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from '../../context/ThemeContext';
import { colors, typography, spacing } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { useAuth } from '../../context/AuthContext';
import { shareAssistanceRosterPdf } from '../../services/assistanceReportService';
import {
  AgentDetails,
  getAgentDetails,
  setAgentActive,
  setAgentSubscription,
  SubscriptionMode,
} from '../../services/agentAdminService';

export const AgentDetailScreen = ({ route, navigation }: any) => {
  const { agentId } = route.params;
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [details, setDetails] = useState<AgentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);

  const load = useCallback(async () => {
    try {
      setDetails(await getAgentDetails(agentId));
    } catch (error) {
      console.error('Error loading agent details:', error);
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => {
    load();
  }, [load]);

  const applySubscription = (mode: SubscriptionMode) => {
    if (mode === 'inactive') {
      void runSubscription(mode, 0);
      return;
    }
    const label = mode === 'premium' ? 'Premium' : 'Trial';
    Alert.alert(`${label} duration`, `How long should ${label} last?`, [
      { text: '1 week', onPress: () => runSubscription(mode, 7) },
      { text: '1 month', onPress: () => runSubscription(mode, 30) },
      { text: '3 months', onPress: () => runSubscription(mode, 90) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const runSubscription = async (mode: SubscriptionMode, durationDays: number) => {
    if (!details) return;
    setWorking(true);
    try {
      await setAgentSubscription({ agentId, mode, durationDays });
      Alert.alert(
        'Updated',
        mode === 'inactive'
          ? 'BH Assistance subscription deactivated.'
          : `Agent set to ${mode} for ${durationDays} days.`
      );
      await load();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Could not update subscription.');
    } finally {
      setWorking(false);
    }
  };

  const toggleActive = async () => {
    if (!details) return;
    const activate = details.agent.is_active === false;
    setWorking(true);
    try {
      await setAgentActive(agentId, activate);
      setDetails({ ...details, agent: { ...details.agent, is_active: activate } as any });
      Alert.alert('Updated', activate ? 'BH Assistance reactivated.' : 'BH Assistance suspended.');
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Could not update agent.');
    } finally {
      setWorking(false);
    }
  };

  if (loading) {
    return (
      <AdminScreenLayout backgroundColor={theme.background}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </AdminScreenLayout>
    );
  }

  if (!details) {
    return (
      <AdminScreenLayout backgroundColor={theme.background}>
        <View style={styles.center}>
          <Text style={{ color: theme.textSecondary }}>BH Assistance not found.</Text>
        </View>
      </AdminScreenLayout>
    );
  }

  const { agent, listings, homeAds, verificationStatus } = details;
  const suspended = agent.is_active === false;
  const isMinister = user?.role === 'minister';

  const exportAgent = async () => {
    setWorking(true);
    try {
      await shareAssistanceRosterPdf([agent], isMinister ? 'CBU' : agent.university || 'UniHouse');
    } catch (error: any) {
      console.error('Could not create BH Assistance profile PDF:', error);
      Alert.alert(
        'Could not create PDF',
        'The Assistant report could not be generated right now. Please close other apps and try again.'
      );
    } finally {
      setWorking(false);
    }
  };

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>BH Assistance</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Profile */}
        <View style={[styles.card, { backgroundColor: theme.card }]}>
          <View style={styles.profileRow}>
            {agent.avatar_url ? (
              <Image source={{ uri: agent.avatar_url }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatar}>
                <Ionicons name="person" size={26} color={colors.white} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: theme.text }]}>{agent.full_name}</Text>
              <Text style={[styles.email, { color: theme.textSecondary }]}>{agent.email}</Text>
              <View style={styles.badgeRow}>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: verificationStatus === 'approved' ? colors.success : colors.warning },
                  ]}
                >
                  <Text style={styles.badgeText}>
                    {verificationStatus === 'approved' ? 'Verified' : verificationStatus ?? 'Unverified'}
                  </Text>
                </View>
                {suspended && (
                  <View style={[styles.badge, { backgroundColor: colors.error }]}>
                    <Text style={styles.badgeText}>Suspended</Text>
                  </View>
                )}
              </View>
            </View>
          </View>
          <View style={styles.infoGrid}>
            <InfoItem icon="school" label="University" value={agent.university} theme={theme} />
            {agent.phone ? (
              <InfoItem icon="call" label="Phone" value={agent.phone} theme={theme} />
            ) : null}
            <InfoItem
              icon="calendar"
              label="Joined"
              value={new Date(agent.created_at).toLocaleDateString()}
              theme={theme}
            />
          </View>
        </View>

        <TouchableOpacity
          style={[styles.pdfButton, working && { opacity: 0.6 }]}
          onPress={() => void exportAgent()}
          disabled={working}
        >
          <Ionicons name="document-text" size={18} color={colors.white} />
          <Text style={styles.pdfButtonText}>Generate Assistance PDF</Text>
          <Ionicons name="download-outline" size={18} color={colors.white} />
        </TouchableOpacity>

        {/* Stat cards */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: theme.card }]}>
            <Text style={[styles.statValue, { color: theme.text }]}>{listings.length}</Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Listings</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: theme.card }]}>
            <Text style={[styles.statValue, { color: theme.text }]}>{homeAds.length}</Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Uploads / Ads</Text>
          </View>
        </View>

        {/* Listings */}
        <Text style={[styles.section, { color: theme.text }]}>Listings</Text>
        {listings.length === 0 ? (
          <Text style={[styles.emptyLine, { color: theme.textTertiary }]}>No listings.</Text>
        ) : (
          listings.map((l: any) => (
            <TouchableOpacity
              key={l.id}
              style={[styles.rowItem, { backgroundColor: theme.card }]}
              disabled={isMinister}
              onPress={() => navigation.navigate('EditListing', { listing: l })}
              activeOpacity={isMinister ? 1 : 0.8}
            >
              <Ionicons name="home" size={18} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
                  {l.title}
                </Text>
                <Text style={[styles.rowSub, { color: theme.textSecondary }]}>
                  K{l.price} · {l.available ? 'Available' : 'Unavailable'}
                </Text>
              </View>
              {!isMinister && <Ionicons name="chevron-forward" size={18} color={theme.textTertiary} />}
            </TouchableOpacity>
          ))
        )}

        {/* Uploads / Ads */}
        <Text style={[styles.section, { color: theme.text }]}>Uploads / Ads</Text>
        {homeAds.length === 0 ? (
          <Text style={[styles.emptyLine, { color: theme.textTertiary }]}>No uploads.</Text>
        ) : (
          homeAds.map((ad: any) => (
            <View key={ad.id} style={[styles.rowItem, { backgroundColor: theme.card }]}>
              <Ionicons name="megaphone" size={18} color={colors.secondary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowTitle, { color: theme.text }]} numberOfLines={1}>
                  {ad.title || 'Advertisement'}
                </Text>
                <Text style={[styles.rowSub, { color: theme.textSecondary }]}>
                  {ad.status ?? 'pending'}
                </Text>
              </View>
            </View>
          ))
        )}

        {/* Subscription (Premium / Trial) */}
        <Text style={[styles.section, { color: theme.text }]}>Subscription</Text>
        <View style={[styles.subCard, { backgroundColor: theme.card }]}>
          <View style={styles.subStatusRow}>
            <Ionicons
              name={
                agent.agent_subscription_status === 'active'
                  ? 'star'
                  : agent.agent_subscription_status === 'trial'
                  ? 'time'
                  : 'lock-closed'
              }
              size={18}
              color={
                agent.agent_subscription_status === 'active'
                  ? colors.warning
                  : agent.agent_subscription_status === 'trial'
                  ? colors.secondary
                  : colors.gray
              }
            />
            <Text style={[styles.subStatusText, { color: theme.text }]}>
              {agent.agent_subscription_status === 'active'
                ? 'Premium'
                : agent.agent_subscription_status === 'trial'
                ? 'Trial'
                : agent.agent_subscription_status || 'Inactive'}
            </Text>
            {agent.agent_trial_ends_at || agent.agent_subscription_renew_at ? (
              <Text style={[styles.subExpiry, { color: theme.textSecondary }]}>
                until{' '}
                {new Date(
                  (agent.agent_subscription_status === 'trial'
                    ? agent.agent_trial_ends_at
                    : agent.agent_subscription_renew_at) as string
                ).toLocaleDateString()}
              </Text>
            ) : null}
          </View>
          <View style={styles.subButtons}>
            <TouchableOpacity
              style={[styles.subBtn, { backgroundColor: colors.warning }]}
              onPress={() => applySubscription('premium')}
              disabled={working}
            >
              <Ionicons name="star" size={15} color={colors.white} />
              <Text style={styles.subBtnText}>Premium</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.subBtn, { backgroundColor: colors.secondary }]}
              onPress={() => applySubscription('trial')}
              disabled={working}
            >
              <Ionicons name="time" size={15} color={colors.white} />
              <Text style={styles.subBtnText}>Trial</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.subBtn, { backgroundColor: colors.gray }]}
              onPress={() => applySubscription('inactive')}
              disabled={working}
            >
              <Ionicons name="lock-closed" size={15} color={colors.white} />
              <Text style={styles.subBtnText}>Off</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Actions */}
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: suspended ? colors.success : colors.error }, working && { opacity: 0.6 }]}
          onPress={toggleActive}
          disabled={working}
        >
          <Ionicons name={suspended ? 'checkmark-circle' : 'ban'} size={18} color={colors.white} />
          <Text style={styles.actionText}>{suspended ? 'Reactivate BH Assistance' : 'Suspend BH Assistance'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </AdminScreenLayout>
  );
};

const InfoItem = ({ icon, label, value, theme }: any) => (
  <View style={styles.infoItem}>
    <Ionicons name={icon} size={15} color={theme.textSecondary} />
    <View>
      <Text style={[styles.infoLabel, { color: theme.textTertiary }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: theme.text }]}>{value}</Text>
    </View>
  </View>
);

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  card: { borderRadius: 16, padding: spacing.md },
  profileRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: 56, height: 56, borderRadius: 28 },
  name: { fontSize: typography.lg, fontWeight: typography.bold },
  email: { fontSize: typography.sm, marginTop: 2 },
  badgeRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: 999 },
  badgeText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold, textTransform: 'capitalize' },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, marginTop: spacing.lg },
  infoItem: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  infoLabel: { fontSize: typography.xs },
  infoValue: { fontSize: typography.sm, fontWeight: typography.semibold },
  statsRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  statCard: { flex: 1, borderRadius: 16, padding: spacing.md, alignItems: 'center' },
  statValue: { fontSize: typography['2xl'], fontWeight: typography.bold },
  statLabel: { fontSize: typography.xs, marginTop: 2 },
  section: { fontSize: typography.base, fontWeight: typography.bold, marginTop: spacing.lg, marginBottom: spacing.sm },
  emptyLine: { fontSize: typography.sm, fontStyle: 'italic' },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  rowTitle: { fontSize: typography.sm, fontWeight: typography.semibold },
  rowSub: { fontSize: typography.xs, marginTop: 2 },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: 28,
    paddingVertical: 14,
    marginTop: spacing.xl,
  },
  pdfButton: {
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  pdfButtonText: { flex: 1, color: colors.white, fontWeight: typography.bold, textAlign: 'center' },
  actionText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  subCard: { borderRadius: 16, padding: spacing.md },
  subStatusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.md },
  subStatusText: { fontSize: typography.base, fontWeight: typography.bold, textTransform: 'capitalize' },
  subExpiry: { fontSize: typography.xs, marginLeft: 'auto' },
  subButtons: { flexDirection: 'row', gap: spacing.sm },
  subBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: spacing.sm,
    borderRadius: 10,
  },
  subBtnText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold },
});
