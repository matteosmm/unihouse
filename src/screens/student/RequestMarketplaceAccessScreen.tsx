import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { colors, typography, spacing, gradients } from '../../theme';
import { Button } from '../../components/Button';
import { MobileNetwork } from '../../services/reservationService';
import {
  MarketplaceAccess,
  MarketplacePrice,
  formatKwacha,
  getMarketplaceAccess,
  getMarketplacePrice,
  startMarketplaceSubscription,
  verifyMarketplaceSubscription,
  waitForMarketplaceAccess,
} from '../../services/marketplaceSubscriptionService';

const NETWORKS: { id: MobileNetwork; label: string }[] = [
  { id: 'airtel', label: 'Airtel Money' },
  { id: 'mtn', label: 'MTN MoMo' },
  { id: 'zamtel', label: 'Zamtel Kwacha' },
];

type Phase = 'form' | 'awaiting' | 'stalled';

/**
 * Marketplace upload access, sold by the week.
 *
 * This used to be a request queue: the student asked, an admin approved by
 * hand, and nothing happened until someone noticed. It is now a K5 weekly
 * subscription that grants itself the moment Bila confirms the money.
 *
 * Admins can still grant access outright by setting the flag on the user. Such
 * a grant has no subscription behind it and never expires, so this screen
 * recognises it and never asks that person to pay.
 */
export const RequestMarketplaceAccessScreen = ({ navigation }: any) => {
  const { user } = useAuth();

  const [access, setAccess] = useState<MarketplaceAccess | null>(null);
  const [price, setPrice] = useState<MarketplacePrice | null>(null);
  const [loading, setLoading] = useState(true);

  const [network, setNetwork] = useState<MobileNetwork>('airtel');
  const [msisdn, setMsisdn] = useState(user?.phone ?? '');
  const [phase, setPhase] = useState<Phase>('form');
  const [note, setNote] = useState<string | null>(null);
  const [checkingAgain, setCheckingAgain] = useState(false);

  // Lets the polling loop stop if the screen goes away mid-wait.
  const cancelRef = useRef({ cancelled: false });
  useEffect(
    () => () => {
      cancelRef.current.cancelled = true;
    },
    []
  );

  const load = async () => {
    if (!user?.id) return;
    try {
      const [state, pricing] = await Promise.all([
        getMarketplaceAccess(user.id),
        getMarketplacePrice(),
      ]);
      setAccess(state);
      setPrice(pricing);
    } catch (error) {
      console.error('Error loading marketplace access:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const pay = async () => {
    const digits = msisdn.replace(/\D/g, '');
    if (digits.length < 9) {
      Alert.alert('Check the number', 'Enter the mobile money number that will pay.');
      return;
    }
    if (!user?.id) return;

    setPhase('awaiting');
    setNote(null);

    try {
      const res = await startMarketplaceSubscription({ msisdn: digits, network });

      if (res.sandbox) {
        // Sandbox accepts the collection and reports 'pending', but no prompt
        // is ever sent and no webhook ever fires. Waiting two minutes for that
        // is pointless.
        setPhase('stalled');
        setNote(
          'Test mode is on, so no prompt was sent to your phone. ' +
            'This payment cannot complete until live payments are switched on.'
        );
        return;
      }

      if (res.status === 'otp-required') {
        setNote('Enter the OTP sent to your phone, then approve the payment.');
      } else if (res.status === 'pay-offline') {
        setNote('Complete the payment using the USSD prompt on your phone.');
      } else if (res.status !== 'successful') {
        setNote('Approve the prompt on your phone to complete the payment.');
      }

      const granted = await waitForMarketplaceAccess(user.id, { signal: cancelRef.current });

      if (granted) {
        await load();
        setPhase('form');
        return;
      }

      // Timed out. The payment may still land, so this is not failure - offer
      // to re-check rather than sending them back to a blank form.
      setNote(null);
      setPhase('stalled');
    } catch (e: any) {
      setPhase('form');
      Alert.alert('Payment failed', e?.message ?? 'Please try again.');
    }
  };

  const checkAgain = async () => {
    setCheckingAgain(true);
    try {
      const result = await verifyMarketplaceSubscription();
      if (result?.status === 'successful') {
        await load();
        setPhase('form');
        return;
      }
      Alert.alert(
        'Not yet',
        result?.sandbox
          ? 'Test mode is on, so this payment can never complete. Live payments need to be switched on.'
          : 'The payment still has not come through. If you approved it, give it another moment.'
      );
    } catch (e: any) {
      Alert.alert('Could not check', e?.message ?? 'Please try again.');
    } finally {
      setCheckingAgain(false);
    }
  };

  const header = (title: string) => (
    <LinearGradient colors={gradients.primary} style={styles.header}>
      <TouchableOpacity onPress={() => navigation.goBack()}>
        <Ionicons name="arrow-back" size={24} color={colors.white} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>{title}</Text>
      <View style={{ width: 24 }} />
    </LinearGradient>
  );

  if (loading) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        {header('Marketplace Access')}
        <View style={styles.centred}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </View>
    );
  }

  // ---------------------------------------------------------------------------
  // Active
  // ---------------------------------------------------------------------------
  if (access?.canUpload) {
    const days = access.daysRemaining;
    const expires = access.subscription?.current_period_end
      ? new Date(access.subscription.current_period_end).toLocaleDateString()
      : null;

    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        {header('Marketplace Access')}

        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          <View style={styles.card}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark-circle" size={72} color={colors.success} />
            </View>
            <Text style={styles.successTitle}>Access Active</Text>

            {access.inFreeTrial ? (
              <>
                <Text style={styles.body}>
                  Your first three weeks are free. Post as many items as you like — there is
                  nothing to pay until{' '}
                  {access.freeTrialEndsAt
                    ? new Date(access.freeTrialEndsAt).toLocaleDateString()
                    : 'it ends'}
                  .
                </Text>
                <View style={styles.daysPill}>
                  <Ionicons name="gift-outline" size={16} color={colors.primary} />
                  <Text style={styles.daysText}>
                    {access.freeDaysRemaining === 0
                      ? 'Last day free'
                      : `${access.freeDaysRemaining} free day${
                          access.freeDaysRemaining === 1 ? '' : 's'
                        } left`}
                  </Text>
                </View>
              </>
            ) : access.grantedByAdmin ? (
              <Text style={styles.body}>
                An admin granted you marketplace access. There is nothing to pay.
              </Text>
            ) : (
              <>
                <Text style={styles.body}>
                  You can post items to the marketplace
                  {expires ? ` until ${expires}` : ''}.
                </Text>
                <View style={styles.daysPill}>
                  <Ionicons name="time-outline" size={16} color={colors.primary} />
                  <Text style={styles.daysText}>
                    {days === 0
                      ? 'Expires today'
                      : `${days} day${days === 1 ? '' : 's'} remaining`}
                  </Text>
                </View>
              </>
            )}

            <Button
              title="Go to Marketplace"
              onPress={() => navigation.navigate('Marketplace')}
              style={styles.button}
            />

            {!access.grantedByAdmin && price && (
              // Renewing early tops up rather than resetting - the settle
              // function extends from whichever is later, now or the current
              // period end - so this is safe to offer at any point. Offered
              // during the free window too, for anyone who would rather buy
              // ahead than be interrupted when it ends.
              <TouchableOpacity
                style={styles.renewLink}
                onPress={() => {
                  setAccess({ ...access, canUpload: false });
                  setPhase('form');
                }}
              >
                <Text style={styles.renewText}>
                  {access.inFreeTrial ? 'Buy' : 'Add'} another {price.periodDays} days for{' '}
                  {formatKwacha(price.priceNgwee)}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      </View>
    );
  }

  // ---------------------------------------------------------------------------
  // Waiting on the prompt
  // ---------------------------------------------------------------------------
  if (phase === 'awaiting') {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        {header('Marketplace Access')}
        <View style={styles.centred}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.waitTitle}>Waiting for your approval</Text>
          <Text style={styles.waitBody}>
            {note ?? 'Approve the prompt on your phone to complete the payment.'}
          </Text>
        </View>
      </View>
    );
  }

  // ---------------------------------------------------------------------------
  // Prompt sent but nothing came back yet
  // ---------------------------------------------------------------------------
  if (phase === 'stalled') {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        {header('Marketplace Access')}
        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          <View style={styles.card}>
            <Ionicons name="hourglass-outline" size={64} color={colors.warning} />
            <Text style={styles.title}>Still waiting</Text>
            <Text style={styles.body}>
              {note ??
                'We have not had confirmation yet. If you approved the payment on your phone, give it a moment and check again.'}
            </Text>

            <Button
              title={checkingAgain ? 'Checking...' : 'Check again'}
              onPress={checkAgain}
              loading={checkingAgain}
              style={styles.button}
            />
            <TouchableOpacity style={styles.renewLink} onPress={() => setPhase('form')}>
              <Text style={styles.renewText}>Start over</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  // ---------------------------------------------------------------------------
  // Pay
  // ---------------------------------------------------------------------------
  const priceLabel = price ? formatKwacha(price.priceNgwee) : 'K5';
  const periodLabel = price ? `${price.periodDays} days` : '7 days';

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      {header('Marketplace Access')}

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        <View style={styles.card}>
          <View style={styles.priceBadge}>
            <Text style={styles.priceAmount}>{priceLabel}</Text>
            <Text style={styles.pricePeriod}>per week</Text>
          </View>

          <Text style={styles.title}>Sell on the Marketplace</Text>
          <Text style={styles.body}>
            {priceLabel} opens marketplace uploads for {periodLabel}. Pay again whenever you want
            to keep going — there is nothing to cancel and no automatic charge.
          </Text>

          <View style={styles.section}>
            {[
              'Post as many items as you like',
              'Reach every student on UniHouse',
              'Your listings stay up for the whole period',
            ].map((line) => (
              <View key={line} style={styles.row}>
                <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                <Text style={styles.rowText}>{line}</Text>
              </View>
            ))}
          </View>

          <View style={styles.divider} />

          <Text style={styles.label}>Mobile money network</Text>
          <View style={styles.networks}>
            {NETWORKS.map((n) => {
              const selected = n.id === network;
              return (
                <TouchableOpacity
                  key={n.id}
                  style={[styles.network, selected && styles.networkSelected]}
                  onPress={() => setNetwork(n.id)}
                  activeOpacity={0.85}
                >
                  <Text style={[styles.networkText, selected && styles.networkTextSelected]}>
                    {n.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>Number that will pay</Text>
          <TextInput
            style={styles.input}
            value={msisdn}
            onChangeText={setMsisdn}
            placeholder="09xx xxx xxx"
            placeholderTextColor={colors.gray}
            keyboardType="phone-pad"
          />

          <Button title={`Pay ${priceLabel}`} onPress={pay} style={styles.button} />

          <Text style={styles.finePrint}>
            You will get a prompt on your phone to approve the payment. Access opens as soon as it
            clears.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.backgroundGray },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.lg,
  },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold, color: colors.white },
  content: { flex: 1 },
  contentContainer: { padding: spacing.lg },
  centred: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },

  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.xl,
    alignItems: 'center',
  },
  priceBadge: {
    alignItems: 'center',
    backgroundColor: colors.primaryMuted,
    borderRadius: 20,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.lg,
  },
  priceAmount: { fontSize: 40, fontWeight: typography.bold, color: colors.primary },
  pricePeriod: {
    fontSize: typography.sm,
    color: colors.primary,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.black,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  body: {
    fontSize: typography.base,
    color: colors.darkGray,
    textAlign: 'center',
    lineHeight: 23,
  },
  section: { width: '100%', marginTop: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
  rowText: { fontSize: typography.base, color: colors.darkGray, flex: 1 },

  divider: {
    height: 1,
    width: '100%',
    backgroundColor: colors.lightGray,
    marginVertical: spacing.xl,
  },
  label: {
    alignSelf: 'flex-start',
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.darkGray,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: spacing.sm,
  },
  networks: { flexDirection: 'row', gap: spacing.sm, width: '100%', marginBottom: spacing.lg },
  network: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.lightGray,
    borderRadius: 12,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  networkSelected: { borderColor: colors.primary, backgroundColor: colors.primaryMuted },
  networkText: { fontSize: typography.xs, color: colors.darkGray, fontWeight: typography.semibold },
  networkTextSelected: { color: colors.primary },
  input: {
    width: '100%',
    borderWidth: 1.5,
    borderColor: colors.lightGray,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    height: 50,
    fontSize: typography.base,
    color: colors.black,
    marginBottom: spacing.lg,
  },
  button: { width: '100%', marginTop: spacing.md },
  finePrint: {
    fontSize: typography.xs,
    color: colors.gray,
    textAlign: 'center',
    marginTop: spacing.md,
    lineHeight: 17,
  },

  successIcon: { marginBottom: spacing.md },
  successTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.success,
    marginBottom: spacing.sm,
  },
  daysPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primaryMuted,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    marginTop: spacing.md,
  },
  daysText: { fontSize: typography.sm, color: colors.primary, fontWeight: typography.semibold },
  renewLink: { marginTop: spacing.md, padding: spacing.sm },
  renewText: { fontSize: typography.sm, color: colors.primary, fontWeight: typography.semibold },

  waitTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
    marginTop: spacing.lg,
  },
  waitBody: {
    fontSize: typography.base,
    color: colors.darkGray,
    textAlign: 'center',
    marginTop: spacing.sm,
    lineHeight: 22,
  },
});
