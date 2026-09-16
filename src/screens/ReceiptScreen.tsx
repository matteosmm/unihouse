import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { colors, spacing, typography } from '../theme';
import {
  PaymentReceipt,
  formatDate,
  formatDateTime,
  getReceipt,
  kwacha,
  printReceipt,
  receiptNumber,
  shareReceipt,
} from '../services/receiptService';

/**
 * A payment receipt, opened from a notification by whichever of the three
 * parties tapped it - the student who paid, the assistance who was paid, or an
 * admin. They all see the same document, including the split, because a
 * receipt that says different things to different people is not a receipt.
 *
 * Access is decided by the database. An unauthorised caller gets no row, which
 * lands here as "not found" rather than a partial view of someone's payment.
 */
export const ReceiptScreen = ({ route, navigation }: any) => {
  const { reference } = (route.params ?? {}) as { reference?: string };
  const { theme, isDarkMode } = useTheme();

  const [receipt, setReceipt] = useState<PaymentReceipt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const load = async () => {
      if (!reference) {
        setError('This notification has no payment attached to it.');
        setLoading(false);
        return;
      }
      try {
        const found = await getReceipt(reference);
        if (!found) {
          setError('That receipt is not available on this account.');
        } else {
          setReceipt(found);
        }
      } catch (e: any) {
        setError(e?.message ?? 'Could not load the receipt.');
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [reference]);

  const run = async (action: (r: PaymentReceipt) => Promise<void>) => {
    if (!receipt) return;
    setBusy(true);
    try {
      await action(receipt);
    } finally {
      setBusy(false);
    }
  };

  const Header = (
    <View style={[styles.header, { borderBottomColor: theme.border }]}>
      <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10}>
        <Ionicons name="arrow-back" size={24} color={theme.text} />
      </TouchableOpacity>
      <Text style={[styles.headerTitle, { color: theme.text }]}>Receipt</Text>
      <View style={{ width: 24 }} />
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        {Header}
        <View style={styles.centred}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  if (error || !receipt) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        {Header}
        <View style={styles.centred}>
          <Ionicons name="document-outline" size={56} color={theme.textSecondary} />
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
            {error ?? 'Receipt not found.'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const isReservation = receipt.kind === 'reservation';
  const settled = receipt.status === 'successful';

  const Line = ({ label, value }: { label: string; value?: string | null }) =>
    value ? (
      <View style={[styles.line, { borderBottomColor: theme.border }]}>
        <Text style={[styles.lineKey, { color: theme.textSecondary }]}>{label}</Text>
        <Text style={[styles.lineValue, { color: theme.text }]} numberOfLines={2}>
          {value}
        </Text>
      </View>
    ) : null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      {Header}

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.paper, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.brandRow}>
            <View>
              <Text style={styles.brand}>UniHouse</Text>
              <Text style={[styles.brandSub, { color: theme.textSecondary }]}>
                Student Accommodation
              </Text>
            </View>
            <View
              style={[
                styles.stamp,
                { borderColor: settled ? colors.success : colors.warning },
              ]}
            >
              <Text
                style={[
                  styles.stampText,
                  { color: settled ? colors.success : colors.warning },
                ]}
              >
                {settled ? 'PAID' : receipt.status.toUpperCase()}
              </Text>
            </View>
          </View>

          <Text style={[styles.description, { color: theme.text }]}>{receipt.description}</Text>
          <Text style={[styles.receiptNo, { color: theme.textSecondary }]}>
            Receipt {receiptNumber(receipt.reference)}
          </Text>

          <View style={styles.totalBox}>
            <Text style={styles.totalLabel}>Amount paid</Text>
            <Text style={styles.totalValue}>{kwacha(receipt.amount_ngwee)}</Text>
          </View>

          <Line label="Payment reference" value={receipt.reference} />
          <Line label="Date" value={formatDateTime(receipt.paid_at)} />
          <Line label="Paid by" value={receipt.payer_name} />
          <Line label="Email" value={receipt.payer_email} />
          <Line
            label="Paid from"
            value={
              receipt.msisdn
                ? `${receipt.msisdn}${
                    receipt.network ? ` (${receipt.network.toUpperCase()})` : ''
                  }`
                : null
            }
          />

          {isReservation ? (
            <>
              <Line label="Boarding house" value={receipt.listing_title} />
              <Line label="Location" value={receipt.listing_location} />
              <Line label="BH Assistance" value={receipt.agent_name} />
              <Line label="Reporting date" value={formatDate(receipt.reporting_date)} />
            </>
          ) : (
            <Line label="Access until" value={formatDate(receipt.period_end)} />
          )}

          {isReservation && receipt.agent_ngwee != null && (
            <View style={[styles.split, { borderColor: theme.border }]}>
              <View style={styles.splitRow}>
                <Text style={[styles.splitKey, { color: theme.textSecondary }]}>
                  Paid to the BH Assistance
                </Text>
                <Text style={[styles.splitValue, { color: theme.text }]}>
                  {kwacha(receipt.agent_ngwee)}
                </Text>
              </View>
              <View style={styles.splitRow}>
                <Text style={[styles.splitKey, { color: theme.textSecondary }]}>
                  {receipt.platform_ngwee ? 'Platform service fee' : 'Kept by UniHouse'}
                </Text>
                <Text style={[styles.splitValue, { color: theme.text }]}>
                  {kwacha(receipt.platform_ngwee)}
                </Text>
              </View>
            </View>
          )}

          <Text style={[styles.footNote, { color: theme.textSecondary }]}>
            Payment collected by Bila on behalf of UniHouse. Generated automatically and valid
            without a signature.
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.actions, { borderTopColor: theme.border, backgroundColor: theme.background }]}>
        <TouchableOpacity
          style={[styles.action, styles.actionGhost, { borderColor: colors.primary }]}
          onPress={() => run(shareReceipt)}
          disabled={busy}
        >
          <Ionicons name="share-outline" size={18} color={colors.primary} />
          <Text style={[styles.actionText, { color: colors.primary }]}>Save as PDF</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.action, styles.actionSolid]}
          onPress={() => run(printReceipt)}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator size="small" color={colors.white} />
          ) : (
            <>
              <Ionicons name="print-outline" size={18} color={colors.white} />
              <Text style={[styles.actionText, { color: colors.white }]}>Print</Text>
            </>
          )}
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
  centred: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md },
  emptyText: { fontSize: typography.base, textAlign: 'center', lineHeight: 22 },

  content: { padding: spacing.lg },
  paper: { borderRadius: 16, borderWidth: 1, padding: spacing.lg },
  brandRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 3,
    borderBottomColor: colors.primary,
    paddingBottom: spacing.md,
  },
  brand: { fontSize: 24, fontWeight: typography.bold, color: colors.primary, letterSpacing: -0.4 },
  brandSub: { fontSize: 10, letterSpacing: 2, textTransform: 'uppercase', fontWeight: typography.semibold, marginTop: 2 },
  stamp: { borderWidth: 2, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 4 },
  stampText: { fontSize: 12, fontWeight: typography.bold, letterSpacing: 1.5 },

  description: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: spacing.lg },
  receiptNo: { fontSize: typography.xs, marginTop: 2, marginBottom: spacing.md },

  totalBox: {
    backgroundColor: colors.primaryMuted,
    borderRadius: 10,
    padding: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.md,
  },
  totalLabel: {
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: colors.primary,
    fontWeight: typography.semibold,
  },
  totalValue: { fontSize: 28, fontWeight: typography.bold, color: colors.primary },

  line: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 8, borderBottomWidth: 1 },
  lineKey: { fontSize: typography.sm, flexShrink: 0 },
  lineValue: { fontSize: typography.sm, fontWeight: typography.semibold, flex: 1, textAlign: 'right' },

  split: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 10, padding: spacing.md, marginTop: spacing.lg },
  splitRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  splitKey: { fontSize: typography.sm },
  splitValue: { fontSize: typography.sm, fontWeight: typography.bold },

  footNote: { fontSize: typography.xs, lineHeight: 16, marginTop: spacing.lg },

  actions: { flexDirection: 'row', gap: spacing.md, padding: spacing.lg, borderTopWidth: 1 },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: 14,
    borderRadius: 12,
  },
  actionGhost: { borderWidth: 1.5 },
  actionSolid: { backgroundColor: colors.primary },
  actionText: { fontSize: typography.base, fontWeight: typography.bold },
});

export default ReceiptScreen;
