import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { colors, spacing, typography } from '../../theme';
import {
  createReservation,
  getReservationForListing,
  getReservationFee,
  getBalanceFee,
  formatKwacha,
} from '../../services/reservationService';

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
const toISODate = (d: Date) => d.toISOString().slice(0, 10);

export const ReserveListingScreen = ({ route, navigation }: any) => {
  const { listing } = route.params;
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();

  const [feeNgwee, setFeeNgwee] = useState(1000);
  const [balanceNgwee, setBalanceNgwee] = useState(24000);
  const [reportingDate, setReportingDate] = useState<Date>(addDays(new Date(), 7));
  const [showPicker, setShowPicker] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    getReservationFee().then(setFeeNgwee).catch(() => {});
    getBalanceFee().then(setBalanceNgwee).catch(() => {});
  }, []);

  const handleContinue = async () => {
    if (!user?.id) return;

    setSubmitting(true);
    try {
      // Reuse an unpaid reservation rather than creating a second one — the
      // database has a unique index on (student, listing) while live, so a
      // duplicate insert would fail anyway.
      let reservation = await getReservationForListing(listing.id, user.id);

      if (reservation?.status === 'paid') {
        navigation.replace('UnlockedListing', { listing, reservation });
        return;
      }

      if (!reservation) {
        reservation = await createReservation({
          listingId: listing.id,
          studentId: user.id,
          agentId: listing.owner_id,
          reportingDate: toISODate(reportingDate),
        });
      }

      navigation.navigate('ReservationPayment', { listing, reservation });
    } catch (e: any) {
      Alert.alert('Could not reserve', e?.message ?? 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const dateLabel = reportingDate.toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Reserve</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.listingTitle, { color: theme.text }]} numberOfLines={2}>
            {listing.title}
          </Text>
          <View style={styles.row}>
            <Ionicons name="location-outline" size={14} color={colors.gray} />
            <Text style={[styles.muted, { color: theme.textSecondary }]}>{listing.location}</Text>
          </View>
        </View>

        {/* Reporting date */}
        <Text style={[styles.label, { color: theme.text }]}>When will you report? *</Text>
        <Text style={[styles.help, { color: theme.textSecondary }]}>
          The date you will physically move in. We remind you 3 days before, the day
          before, and on the day. The BH Assistance sees this too.
        </Text>

        <TouchableOpacity
          style={[styles.dateBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={() => setShowPicker(true)}
          activeOpacity={0.85}
        >
          <Ionicons name="calendar-outline" size={20} color={colors.primary} />
          <Text style={[styles.dateText, { color: theme.text }]}>{dateLabel}</Text>
          <Ionicons name="chevron-down" size={18} color={theme.textSecondary} />
        </TouchableOpacity>

        {showPicker && (
          <DateTimePicker
            value={reportingDate}
            mode="date"
            minimumDate={new Date()}
            maximumDate={addDays(new Date(), 365)}
            onChange={(_e, picked) => {
              // Android closes on selection; iOS keeps the spinner open.
              if (Platform.OS === 'android') setShowPicker(false);
              if (picked) setReportingDate(picked);
            }}
          />
        )}
        {showPicker && Platform.OS === 'ios' && (
          <TouchableOpacity style={styles.doneBtn} onPress={() => setShowPicker(false)}>
          <Text style={[styles.doneText, { color: theme.linkColor }]}>Done</Text>
          </TouchableOpacity>
        )}

        {/* What the fee buys */}
        <View style={[styles.feeCard, { backgroundColor: colors.primaryMuted }]}>
          <View style={styles.feeRow}>
            <Text style={[styles.feeLabel, { color: colors.primaryDark }]}>Reservation fee</Text>
            <Text style={[styles.feeValue, { color: theme.linkColor }]}>{formatKwacha(feeNgwee)}</Text>
          </View>
          <View style={[styles.divider, { backgroundColor: 'rgba(0,0,0,0.08)' }]} />
          {[
            'The exact location on the map',
            'The BH Assistance’s contact details',
            'Your reporting date is held',
          ].map((line) => (
            <View key={line} style={styles.benefitRow}>
              <Ionicons name="checkmark-circle" size={16} color={colors.success} />
              <Text style={[styles.benefit, { color: colors.primaryDark }]}>{line}</Text>
            </View>
          ))}
        </View>

        <View style={styles.noticeRow}>
          <Ionicons name="information-circle-outline" size={16} color={colors.warning} />
          <Text style={[styles.notice, { color: theme.textSecondary }]}>
            {formatKwacha(feeNgwee)} by mobile money unlocks the location straight away. The
            remaining {formatKwacha(balanceNgwee)} goes to the BH Assistance, not to us — pay
            them in person or through the app once you have spoken to them.
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.cta, submitting && { opacity: 0.6 }]}
          onPress={handleContinue}
          disabled={submitting}
          activeOpacity={0.9}
        >
          <Text style={styles.ctaText}>
            {submitting ? 'Please wait…' : `Continue to pay ${formatKwacha(feeNgwee)}`}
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
  headerTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  card: { borderRadius: 18, borderWidth: 1, padding: spacing.md, marginBottom: spacing.lg },
  listingTitle: { fontSize: typography.base, fontWeight: typography.bold, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  muted: { fontSize: typography.sm },
  label: { fontSize: typography.base, fontWeight: typography.bold, marginBottom: 4 },
  help: { fontSize: typography.sm, lineHeight: 19, marginBottom: spacing.md },
  dateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: spacing.md,
  },
  dateText: { flex: 1, fontSize: typography.base, fontWeight: typography.semibold },
  doneBtn: { alignSelf: 'flex-end', padding: spacing.sm },
  doneText: { color: colors.primary, fontWeight: typography.bold, fontSize: typography.base },
  feeCard: { borderRadius: 18, padding: spacing.md, marginTop: spacing.xl },
  feeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  feeLabel: { fontSize: typography.base, fontWeight: typography.semibold },
  feeValue: { fontSize: typography.xl, fontWeight: typography.bold, color: colors.primary },
  divider: { height: 1, marginVertical: spacing.md },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  benefit: { fontSize: typography.sm, flex: 1 },
  noticeRow: { flexDirection: 'row', gap: 8, marginTop: spacing.lg },
  notice: { flex: 1, fontSize: typography.sm, lineHeight: 19 },
  footer: { padding: spacing.lg, borderTopWidth: 1 },
  cta: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingVertical: 16,
    alignItems: 'center',
  },
  ctaText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
});
