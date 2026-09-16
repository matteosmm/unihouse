import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import {
  formatDateTime,
  kwacha,
  listMyReceipts,
  receiptNumber,
  ReceiptSummary,
} from '../../services/receiptService';
import { borderRadius, colors, gradients, spacing, typography } from '../../theme';

export const StaffReceiptsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [receipts, setReceipts] = useState<ReceiptSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadReceipts = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    setError(null);
    try {
      setReceipts(await listMyReceipts(100));
    } catch (loadError) {
      console.error('Could not load staff receipts:', loadError);
      setError('Payment receipts could not be loaded. Check your connection and try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadReceipts();
  }, [loadReceipts]);

  const renderReceipt = ({ item }: { item: ReceiptSummary }) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`Open receipt ${receiptNumber(item.reference)}`}
      style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
      activeOpacity={0.82}
      onPress={() => navigation.navigate('Receipt', { reference: item.reference })}
    >
      <View style={styles.cardTopRow}>
        <View style={styles.iconWrap}>
          <Ionicons
            name={item.kind === 'reservation' ? 'home-outline' : 'cart-outline'}
            size={20}
            color={colors.primary}
          />
        </View>
        <View style={styles.cardHeading}>
          <Text style={[styles.description, { color: theme.text }]} numberOfLines={2}>
            {item.description}
          </Text>
          <Text style={[styles.receiptNo, { color: theme.textSecondary }]}>
            {receiptNumber(item.reference)}
          </Text>
        </View>
          <Text style={[styles.amount, { color: theme.linkColor }]}>{kwacha(item.amount_ngwee)}</Text>
      </View>

      <View style={[styles.divider, { backgroundColor: theme.border }]} />

      <View style={styles.cardBottomRow}>
        <View>
          <Text style={[styles.date, { color: theme.textSecondary }]}>
            {formatDateTime(item.paid_at)}
          </Text>
          <View style={styles.statusRow}>
            <View style={styles.paidDot} />
            <Text style={styles.paidText}>Paid</Text>
          </View>
        </View>
        <View style={styles.pdfAction}>
          <Ionicons name="document-text-outline" size={17} color={colors.primary} />
          <Text style={[styles.pdfActionText, { color: theme.linkColor }]}>View / PDF</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.primary} />
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={styles.headerButton}
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="arrow-back" size={22} color={colors.white} />
        </TouchableOpacity>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>
            {user?.role === 'minister' ? 'CBU Payment Receipts' : user?.role === 'student' ? 'My Payment Receipts' : 'Payment Receipts'}
          </Text>
          <Text style={styles.headerSubtitle}>
            {user?.role === 'minister'
              ? 'Reservation payments linked to CBU BH Assistants'
              : 'Open, save or print completed payments'}
          </Text>
        </View>
        <View style={styles.headerButton} />
      </LinearGradient>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.centeredText, { color: theme.textSecondary }]}>Loading receipts…</Text>
        </View>
      ) : error ? (
        <View style={styles.centered}>
          <Ionicons name="cloud-offline-outline" size={54} color={theme.textTertiary} />
          <Text style={[styles.centeredText, { color: theme.textSecondary }]}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => void loadReceipts()}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={receipts}
          keyExtractor={(item) => `${item.kind}-${item.reference}`}
          renderItem={renderReceipt}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadReceipts(true)}
              tintColor={colors.primary}
            />
          }
          contentContainerStyle={[
            styles.list,
            receipts.length === 0 && styles.emptyList,
          ]}
          ListHeaderComponent={
            receipts.length > 0 ? (
              <Text style={[styles.summary, { color: theme.textSecondary }]}>
                {receipts.length} completed {receipts.length === 1 ? 'payment' : 'payments'}
              </Text>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.centered}>
              <View style={[styles.emptyIcon, { backgroundColor: theme.card }]}>
                <Ionicons name="receipt-outline" size={34} color={colors.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>No receipts yet</Text>
              <Text style={[styles.centeredText, { color: theme.textSecondary }]}>
                {user?.role === 'minister'
                  ? 'Completed reservation payments linked to CBU BH Assistants will appear here.'
                  : 'Completed reservation and marketplace payments will appear here.'}
              </Text>
            </View>
          }
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    minHeight: 88,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  headerCopy: { flex: 1 },
  headerTitle: { color: colors.white, fontSize: typography.xl, fontWeight: typography.bold },
  headerSubtitle: { color: 'rgba(255,255,255,0.75)', fontSize: typography.xs, marginTop: 3 },
  list: { padding: spacing.md, paddingBottom: spacing['3xl'], gap: spacing.md },
  emptyList: { flexGrow: 1 },
  summary: { fontSize: typography.xs, fontWeight: typography.semibold, marginBottom: 2 },
  card: {
    borderWidth: 1,
    borderRadius: borderRadius.xl,
    padding: spacing.md,
  },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryMuted,
  },
  cardHeading: { flex: 1 },
  description: { fontSize: typography.sm, fontWeight: typography.bold },
  receiptNo: { fontSize: 11, marginTop: 3 },
  amount: { color: colors.primary, fontSize: typography.base, fontWeight: typography.bold },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: spacing.md },
  cardBottomRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  date: { fontSize: 11 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  paidDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success },
  paidText: { color: colors.success, fontSize: 11, fontWeight: typography.bold },
  pdfAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primaryMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
  },
  pdfActionText: { color: colors.primary, fontSize: 11, fontWeight: typography.bold },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  centeredText: { fontSize: typography.sm, lineHeight: 20, textAlign: 'center', maxWidth: 300 },
  retryButton: { backgroundColor: colors.primary, borderRadius: borderRadius.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  retryText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  emptyIcon: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: typography.lg, fontWeight: typography.bold },
});

export default StaffReceiptsScreen;
