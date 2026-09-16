import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { colors, spacing, typography } from '../../theme';
import {
  initiatePayment,
  waitForPayment,
  waitForBalancePayment,
  verifyPayment,
  getLatestPayment,
  formatKwacha,
  MobileNetwork,
} from '../../services/reservationService';

const NETWORKS: { id: MobileNetwork; label: string }[] = [
  { id: 'airtel', label: 'Airtel Money' },
  { id: 'mtn', label: 'MTN MoMo' },
  { id: 'zamtel', label: 'Zamtel Kwacha' },
];

type Phase = 'form' | 'awaiting' | 'stalled' | 'done';

export const ReservationPaymentScreen = ({ route, navigation }: any) => {
  // 'balance' is the K240 owed to the assistance; anything else is the K10
  // that reserves the listing. One screen for both - the flow is identical
  // and duplicating it would leave two copies of the sandbox and timeout
  // handling to keep in step.
  const { listing, reservation, kind = 'reservation' } = route.params;
  const isBalance = kind === 'balance';
  const { theme, isDarkMode } = useTheme();

  const [network, setNetwork] = useState<MobileNetwork>('airtel');
  const [msisdn, setMsisdn] = useState('');
  const [phase, setPhase] = useState<Phase>('form');
  const [note, setNote] = useState<string | null>(null);
  const [sandbox, setSandbox] = useState(false);
  const [checkingAgain, setCheckingAgain] = useState(false);
  const [paymentReference, setPaymentReference] = useState<string | null>(null);

  // Lets the polling loop stop if the screen goes away mid-wait.
  const cancelRef = useRef({ cancelled: false });
  useEffect(() => () => {
    cancelRef.current.cancelled = true;
  }, []);

  const pay = async () => {
    const digits = msisdn.replace(/\D/g, '');
    if (digits.length < 9) {
      Alert.alert('Check the number', 'Enter the mobile money number that will pay.');
      return;
    }

    setPhase('awaiting');
    setNote(null);

    try {
      const res = await initiatePayment({
        reservationId: reservation.id,
        msisdn: digits,
        network,
        kind,
      });
      setPaymentReference(res.reference);

      setSandbox(Boolean(res.sandbox));

      if (res.sandbox) {
        // Sandbox accepts the request and reports 'pending', but no prompt is
        // ever sent and no webhook ever fires. Waiting two minutes for it is
        // pointless, so say so immediately rather than spinning.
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

      // Never trust the initiate response for confirmation — only the server
      // webhook can mark a reservation paid. Watch the reservation instead.
      const paid = isBalance
        ? await waitForBalancePayment(reservation.id, { signal: cancelRef.current })
        : await waitForPayment(reservation.id, { signal: cancelRef.current });

      if (paid) {
        setPhase('done');
        return;
      }

      // Timed out. The payment may still land, so this is not a failure - and
      // dropping back to a blank form left the student with nothing to do but
      // pay again. Offer to re-check instead.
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
      const result = await verifyPayment(reservation.id);
      if (result?.status === 'successful') {
        const latest = await getLatestPayment(reservation.id);
        setPaymentReference(latest?.reference ?? null);
        setPhase('done');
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

  if (phase === 'done') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        <View style={styles.centred}>
          <View style={styles.successCircle}>
            <Ionicons name="checkmark" size={44} color={colors.white} />
          </View>
          <Text style={[styles.successTitle, { color: theme.text }]}>
            {isBalance ? 'Paid' : 'Reserved'}
          </Text>
          <Text style={[styles.successBody, { color: theme.textSecondary }]}>
            {isBalance
              ? 'The BH Assistance has been paid in full. It is on its way to their mobile money.'
              : 'The location and the contact details are now unlocked. The rest is paid to the BH Assistance directly - in person or through the app.'}
          </Text>

          <TouchableOpacity
            style={styles.receiptCta}
            onPress={() =>
              paymentReference
                ? navigation.navigate('Receipt', { reference: paymentReference })
                : navigation.navigate('StaffReceipts')
            }
            activeOpacity={0.9}
          >
            <Ionicons name="document-text" size={18} color={colors.primary} />
              <Text style={[styles.receiptCtaText, { color: theme.linkColor }]}>
              {paymentReference ? 'View and save receipt PDF' : 'Open my payment receipts'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cta}
            onPress={() =>
              isBalance
                ? navigation.goBack()
                : navigation.replace('UnlockedListing', { listing, reservation })
            }
            activeOpacity={0.9}
          >
            <Text style={styles.ctaText}>
              {isBalance ? 'Done' : 'Show me the location'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (phase === 'stalled') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        <View style={styles.centred}>
          <Ionicons
            name={sandbox ? 'construct-outline' : 'time-outline'}
            size={56}
            color={sandbox ? colors.warning : colors.primary}
          />
          <Text style={[styles.successTitle, { color: theme.text, marginTop: spacing.lg }]}>
            {sandbox ? 'Test mode' : 'Still waiting'}
          </Text>
          <Text style={[styles.successBody, { color: theme.textSecondary }]}>
            {note ??
              'We have not seen the payment yet. If you approved it on your phone, it may take a ' +
                'moment to come through. You have not been charged twice.'}
          </Text>

          {!sandbox && (
            <TouchableOpacity
              style={[styles.cta, checkingAgain && { opacity: 0.6 }]}
              onPress={checkAgain}
              disabled={checkingAgain}
              activeOpacity={0.9}
            >
              <Text style={styles.ctaText}>
                {checkingAgain ? 'Checking…' : 'Check again'}
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.secondaryCta}
            onPress={() => {
              setNote(null);
              setPhase('form');
            }}
            activeOpacity={0.7}
          >
            <Text style={[styles.secondaryCtaText, { color: theme.textSecondary }]}>
              Back to payment details
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const waiting = phase === 'awaiting';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} disabled={waiting}>
          <Ionicons name="arrow-back" size={24} color={waiting ? theme.border : theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Pay by mobile money</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={[styles.amountCard, { backgroundColor: colors.primaryMuted }]}>
          <Text style={[styles.amountLabel, { color: colors.primaryDark }]}>Amount due</Text>
          <Text style={[styles.amountValue, { color: theme.linkColor }]}>{formatKwacha(reservation.fee_ngwee)}</Text>
          <Text style={[styles.amountSub, { color: colors.primaryDark }]} numberOfLines={1}>
            {listing.title}
          </Text>
        </View>

        <Text style={[styles.label, { color: theme.text }]}>Network</Text>
        <View style={styles.networkRow}>
          {NETWORKS.map((n) => {
            const active = n.id === network;
            return (
              <TouchableOpacity
                key={n.id}
                style={[
                  styles.networkChip,
                  { backgroundColor: active ? colors.primary : theme.card, borderColor: active ? colors.primary : theme.border },
                ]}
                onPress={() => setNetwork(n.id)}
                disabled={waiting}
                activeOpacity={0.85}
              >
                <Text
                  style={[
                    styles.networkText,
                    { color: active ? colors.white : theme.text },
                  ]}
                >
                  {n.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.label, { color: theme.text }]}>Mobile money number</Text>
        <TextInput
          style={[
            styles.input,
            { backgroundColor: theme.card, borderColor: theme.border, color: theme.text },
          ]}
          placeholder="e.g. 0977123456"
          placeholderTextColor={theme.placeholderText}
          value={msisdn}
          onChangeText={setMsisdn}
          keyboardType="phone-pad"
          maxLength={13}
          editable={!waiting}
        />

        {waiting && (
          <View style={[styles.waitCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <ActivityIndicator color={colors.primary} />
            <Text style={[styles.waitText, { color: theme.text }]}>
              {note ?? 'Approve the prompt on your phone…'}
            </Text>
            <Text style={[styles.waitHint, { color: theme.textSecondary }]}>
              Keep this screen open. It confirms automatically.
            </Text>
          </View>
        )}

        <View style={styles.secureRow}>
          <Ionicons name="lock-closed" size={14} color={colors.gray} />
          <Text style={[styles.secure, { color: theme.textSecondary }]}>
            Payment is handled by Bila. UniHouse never sees your PIN.
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.cta, waiting && { opacity: 0.6 }]}
          onPress={pay}
          disabled={waiting}
          activeOpacity={0.9}
        >
          <Text style={styles.ctaText}>
            {waiting ? 'Waiting for approval…' : `Pay ${formatKwacha(reservation.fee_ngwee)}`}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: typography.base, fontWeight: typography.bold },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  amountCard: { borderRadius: 18, padding: spacing.lg, alignItems: 'center', marginBottom: spacing.xl },
  amountLabel: { fontSize: typography.sm, fontWeight: typography.semibold },
  amountValue: { fontSize: 34, fontWeight: typography.bold, color: colors.primary, marginVertical: 2 },
  amountSub: { fontSize: typography.sm, opacity: 0.8 },
  label: { fontSize: typography.sm, fontWeight: typography.bold, marginBottom: spacing.sm },
  networkRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  networkChip: {
    flex: 1,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  networkText: { fontSize: typography.xs, fontWeight: typography.bold },
  input: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: typography.base,
  },
  waitCard: {
    marginTop: spacing.lg,
    borderRadius: 16,
    borderWidth: 1,
    padding: spacing.lg,
    alignItems: 'center',
    gap: 8,
  },
  waitText: { fontSize: typography.sm, fontWeight: typography.semibold, textAlign: 'center' },
  waitHint: { fontSize: typography.xs, textAlign: 'center' },
  secureRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.lg },
  secure: { fontSize: typography.xs, flex: 1 },
  footer: { padding: spacing.lg, borderTopWidth: 1 },
  cta: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
  },
  ctaText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  receiptCta: {
    width: '100%',
    maxWidth: 420,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: 999,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  receiptCtaText: { color: colors.primary, fontSize: typography.sm, fontWeight: typography.bold },
  secondaryCta: { paddingVertical: spacing.md, marginTop: spacing.sm },
  secondaryCtaText: { fontSize: typography.sm, fontWeight: typography.semibold },
  centred: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  successCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  successTitle: { fontSize: 26, fontWeight: typography.bold, marginBottom: 6 },
  successBody: { fontSize: typography.sm, textAlign: 'center', lineHeight: 20, marginBottom: spacing.xl },
});
