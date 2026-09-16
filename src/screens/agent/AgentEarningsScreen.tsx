import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { AdBanner } from '../../components/AdBanner';
import { colors, spacing, typography, shadows } from '../../theme';
import { AgentScreenLayout } from '../../components/agent/AgentScreenLayout';
import { Skeleton } from '../../components/Skeleton';
import {
  getAgentEarnings,
  getMyPayouts,
  resolvePayoutAccount,
  savePayoutDetails,
  formatKwacha,
  AgentEarnings,
  MobileNetwork,
} from '../../services/reservationService';

const NETWORKS: { id: MobileNetwork; label: string }[] = [
  { id: 'airtel', label: 'Airtel' },
  { id: 'mtn', label: 'MTN' },
  { id: 'zamtel', label: 'Zamtel' },
];

const PAYOUT_TONE: Record<string, { bg: string; fg: string; label: string }> = {
  settled:    { bg: '#DCFCE7', fg: '#166534', label: 'Paid' },
  processing: { bg: '#FEF3C7', fg: '#B45309', label: 'Sending' },
  failed:     { bg: '#FEE2E2', fg: '#B91C1C', label: 'Failed' },
};

export const AgentEarningsScreen = ({ navigation }: any) => {
  const { user, refreshUserProfile } = useAuth() as any;
  const { theme, isDarkMode } = useTheme();

  const [earnings, setEarnings] = useState<AgentEarnings | null>(null);
  const [payouts, setPayouts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Payout destination
  const [msisdn, setMsisdn] = useState(user?.payout_msisdn ?? '');
  const [operator, setOperator] = useState<MobileNetwork>(user?.payout_operator ?? 'airtel');
  const [resolvedName, setResolvedName] = useState<string | null>(user?.payout_name ?? null);
  const [checking, setChecking] = useState(false);
  const [savingDetails, setSavingDetails] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      const [e, p] = await Promise.all([getAgentEarnings(user.id), getMyPayouts()]);
      setEarnings(e);
      setPayouts(p);
    } catch (err) {
      console.error('Error loading earnings:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  /**
   * Confirm the number before saving. A single wrong digit is usually still a
   * VALID number belonging to a stranger, and a transfer to it is not
   * reversible. Showing the account name back is the only cheap defence.
   */
  const verify = async () => {
    const digits = msisdn.replace(/\D/g, '');
    if (digits.length < 9) {
      Alert.alert('Check the number', 'Enter the mobile money number that should receive payouts.');
      return;
    }

    setChecking(true);
    try {
      const res = await resolvePayoutAccount(digits, operator);
      setResolvedName(res.account_name);
      if (!res.account_name) {
        Alert.alert('Could not confirm', 'We could not read the account name. Check the number.');
      }
    } catch (e: any) {
      Alert.alert('Could not verify', e?.message ?? 'Please try again.');
    } finally {
      setChecking(false);
    }
  };

  const saveDetails = async () => {
    const digits = msisdn.replace(/\D/g, '');
    if (digits.length < 9) return;

    setSavingDetails(true);
    try {
      await savePayoutDetails({
        agentId: user.id,
        msisdn: digits,
        operator,
        accountName: resolvedName,
      });
      await refreshUserProfile?.();
      Alert.alert(
        'Saved',
        resolvedName
          ? `Payouts will go to ${resolvedName}.`
          : 'Payout number saved. Anything already owed will be sent shortly.'
      );
    } catch (e: any) {
      Alert.alert('Could not save', e?.message ?? 'Please try again.');
    } finally {
      setSavingDetails(false);
    }
  };

  const hasDetails = !!user?.payout_msisdn;

  return (
    <AgentScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Earnings</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
          />
        }
      >
        {loading ? (
          <>
            <Skeleton height={140} radius={22} />
            <View style={{ height: spacing.md }} />
            <Skeleton height={90} radius={18} />
          </>
        ) : (
          <>
            {/* Total */}
            <View style={[styles.hero, { backgroundColor: colors.primary }]}>
              <Text style={styles.heroLabel}>Total earned</Text>
              <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                {formatKwacha(earnings?.total_earned_ngwee ?? 0)}
              </Text>
              <Text style={styles.heroSub}>
                From {earnings?.reservation_count ?? 0} reservation
                {earnings?.reservation_count === 1 ? '' : 's'}
              </Text>
            </View>

            <View style={styles.splitRow}>
              <View style={[styles.splitCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Ionicons name="checkmark-circle" size={18} color={colors.success} />
                <Text
                  style={[styles.splitValue, { color: theme.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {formatKwacha(earnings?.settled_ngwee ?? 0)}
                </Text>
                <Text style={[styles.splitLabel, { color: theme.textSecondary }]}>Paid out</Text>
              </View>
              <View style={[styles.splitCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Ionicons name="time" size={18} color={colors.warning} />
                <Text
                  style={[styles.splitValue, { color: theme.text }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.7}
                >
                  {formatKwacha(earnings?.pending_ngwee ?? 0)}
                </Text>
                <Text style={[styles.splitLabel, { color: theme.textSecondary }]}>On the way</Text>
              </View>
            </View>

            {/* Payout destination */}
            <Text style={[styles.section, { color: theme.text }]}>Where you get paid</Text>

            {!hasDetails && (
              <View style={[styles.warnCard, { backgroundColor: '#FEF3C7' }]}>
                <Ionicons name="alert-circle" size={18} color="#B45309" />
                <Text style={styles.warnText}>
                  Add your mobile money number or your earnings cannot be sent. Anything
                  already owed is held until you do.
                </Text>
              </View>
            )}

            <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.netRow}>
                {NETWORKS.map((n) => {
                  const active = n.id === operator;
                  return (
                    <TouchableOpacity
                      key={n.id}
                      style={[
                        styles.netChip,
                        {
                          backgroundColor: active ? colors.primary : theme.background,
                          borderColor: active ? colors.primary : theme.border,
                        },
                      ]}
                      onPress={() => {
                        setOperator(n.id);
                        setResolvedName(null);
                      }}
                    >
                      <Text style={[styles.netText, { color: active ? colors.white : theme.text }]}>
                        {n.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: theme.background, borderColor: theme.border, color: theme.text },
                ]}
                placeholder="e.g. 0977123456"
                placeholderTextColor={theme.placeholderText}
                value={msisdn}
                onChangeText={(v) => {
                  setMsisdn(v);
                  setResolvedName(null);
                }}
                keyboardType="phone-pad"
                maxLength={13}
              />

              {resolvedName && (
                <View style={styles.resolvedRow}>
                  <Ionicons name="shield-checkmark" size={16} color={colors.success} />
                  <Text style={[styles.resolvedText, { color: theme.text }]}>{resolvedName}</Text>
                </View>
              )}

              <View style={styles.btnRow}>
                <TouchableOpacity
                  style={[styles.ghostBtn, { borderColor: theme.linkColor }]}
                  onPress={verify}
                  disabled={checking}
                >
                  {checking ? (
                    <ActivityIndicator size="small" color={theme.linkColor} />
                  ) : (
                    <Text style={[styles.ghostText, { color: theme.linkColor }]}>Check name</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.solidBtn, savingDetails && { opacity: 0.6 }]}
                  onPress={saveDetails}
                  disabled={savingDetails}
                >
                  <Text style={styles.solidText}>{savingDetails ? 'Saving…' : 'Save'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* History */}
            <Text style={[styles.section, { color: theme.text }]}>Payout history</Text>

            {payouts.length === 0 ? (
              <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <Text style={[styles.empty, { color: theme.textSecondary }]}>
                  No payouts yet. Each reservation is paid out on its own, as soon as the
                  student's payment clears.
                </Text>
              </View>
            ) : (
              payouts.map((p) => {
                const tone = PAYOUT_TONE[p.status] ?? PAYOUT_TONE.processing;
                return (
                  <View
                    key={p.id}
                    style={[styles.payoutRow, { backgroundColor: theme.card, borderColor: theme.border }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.payoutAmount, { color: theme.text }]}>
                        {formatKwacha(p.amount_ngwee)}
                      </Text>
                      <Text style={[styles.payoutMeta, { color: theme.textSecondary }]} numberOfLines={1}>
                        {new Date(p.created_at).toLocaleDateString()} · {p.msisdn}
                      </Text>
                      {p.status === 'failed' && !!p.failure_reason && (
                        <Text style={styles.payoutError} numberOfLines={2}>
                          {p.failure_reason}
                        </Text>
                      )}
                    </View>
                    <View style={[styles.badge, { backgroundColor: tone.bg }]}>
                      <Text style={[styles.badgeText, { color: tone.fg }]}>{tone.label}</Text>
                    </View>
                  </View>
                );
              })
            )}

            <View style={styles.adSection}>
              <AdBanner showLabel={false} />
            </View>
          </>
        )}
      </ScrollView>
    </AgentScreenLayout>
  );
};

const styles = StyleSheet.create({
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
  adSection: { marginTop: spacing.lg },
  hero: { borderRadius: 22, padding: spacing.lg, ...shadows.sm },
  heroLabel: { color: 'rgba(255,255,255,0.85)', fontSize: typography.sm, fontWeight: typography.semibold },
  heroValue: { color: colors.white, fontSize: 34, fontWeight: typography.bold, marginVertical: 2 },
  heroSub: { color: 'rgba(255,255,255,0.85)', fontSize: typography.xs },
  splitRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  splitCard: { flex: 1, borderRadius: 18, borderWidth: 1, padding: spacing.md },
  splitValue: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: 6 },
  splitLabel: { fontSize: typography.xs, marginTop: 2 },
  section: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  warnCard: {
    flexDirection: 'row',
    // Without this the row defaults to 'stretch', so the icon floats against a
    // two-line paragraph instead of sitting on its first line.
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: 14,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  warnText: { flex: 1, fontSize: typography.xs, color: '#B45309', lineHeight: 17 },
  card: { borderRadius: 18, borderWidth: 1, padding: spacing.md },
  netRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  netChip: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 9,
    alignItems: 'center',
  },
  netText: { fontSize: typography.xs, fontWeight: typography.bold },
  input: {
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: typography.base,
  },
  resolvedRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  resolvedText: { fontSize: typography.sm, fontWeight: typography.bold },
  btnRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  ghostBtn: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1.5,
    paddingVertical: 12,
    alignItems: 'center',
  },
  ghostText: { color: colors.primary, fontSize: typography.sm, fontWeight: typography.bold },
  solidBtn: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: colors.primary,
  },
  solidText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  empty: { fontSize: typography.sm, lineHeight: 19 },
  payoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  payoutAmount: { fontSize: typography.base, fontWeight: typography.bold },
  payoutMeta: { fontSize: typography.xs, marginTop: 2 },
  payoutError: { fontSize: typography.xs, color: colors.error, marginTop: 4 },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  badgeText: { fontSize: 10, fontWeight: typography.bold },
});
