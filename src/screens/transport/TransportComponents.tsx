import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, spacing, typography } from '../../theme';
import {
  formatTransportPrice,
  providerTypeLabel,
  TransportBookingStatus,
  TransportProviderStatus,
  TransportTrip,
  TransportTripStatus,
} from '../../services/transportService';

type AnyStatus = TransportTripStatus | TransportBookingStatus | TransportProviderStatus;

const STATUS_STYLES: Record<AnyStatus, { background: string; text: string; dot: string }> = {
  open: { background: '#DCFCE7', text: '#166534', dot: '#22C55E' },
  full: { background: '#FEF3C7', text: '#92400E', dot: '#F59E0B' },
  in_progress: { background: '#DBEAFE', text: '#1E40AF', dot: '#3B82F6' },
  completed: { background: '#F1F5F9', text: '#475569', dot: '#94A3B8' },
  cancelled: { background: '#FEE2E2', text: '#991B1B', dot: '#EF4444' },
  pending: { background: '#FEF3C7', text: '#92400E', dot: '#F59E0B' },
  confirmed: { background: '#DCFCE7', text: '#166534', dot: '#22C55E' },
  declined: { background: '#FEE2E2', text: '#991B1B', dot: '#EF4444' },
  verified: { background: '#DCFCE7', text: '#166534', dot: '#22C55E' },
  rejected: { background: '#FEE2E2', text: '#991B1B', dot: '#EF4444' },
  suspended: { background: '#F1F5F9', text: '#475569', dot: '#64748B' },
  held: { background: '#FEF3C7', text: '#92400E', dot: '#F59E0B' },
  payment_pending: { background: '#DBEAFE', text: '#1E40AF', dot: '#3B82F6' },
  expired: { background: '#F1F5F9', text: '#475569', dot: '#94A3B8' },
};

export const TransportHeader = ({
  title,
  onBack,
  right,
}: {
  title: string;
  onBack?: () => void;
  right?: React.ReactNode;
}) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.header, { borderBottomColor: theme.border }]}>
      {onBack ? (
        <TouchableOpacity onPress={onBack} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
      ) : <View style={styles.headerPlaceholder} />}
      <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>{title}</Text>
      <View style={styles.headerRight}>{right}</View>
    </View>
  );
};

export const TransportStatusBadge = ({ status }: { status: AnyStatus }) => {
  const statusStyle = STATUS_STYLES[status] ?? STATUS_STYLES.expired;
  return (
    <View style={[styles.badge, { backgroundColor: statusStyle.background }]}>
      <View style={[styles.badgeDot, { backgroundColor: statusStyle.dot }]} />
      <Text style={[styles.badgeText, { color: statusStyle.text }]}>{status.replace('_', ' ')}</Text>
    </View>
  );
};

export const TransportField = ({
  label,
  multiline,
  leftIcon,
  onFocus,
  onBlur,
  style,
  ...props
}: React.ComponentProps<typeof TextInput> & { label: string; leftIcon?: React.ComponentProps<typeof Ionicons>['name'] }) => {
  const { theme } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.fieldLabel, { color: theme.text }]}>{label}</Text>
      <View style={[
        styles.inputShell,
        multiline && styles.multiline,
        {
          backgroundColor: theme.inputBackground,
          borderColor: focused ? colors.accent : theme.border,
        },
        focused && styles.inputShellFocused,
      ]}>
        {leftIcon ? (
          <View style={[styles.inputIcon, { backgroundColor: focused ? colors.accentSoft : theme.highlightColor }]}>
            <Ionicons name={leftIcon} size={17} color={focused ? colors.accent : colors.primary} />
          </View>
        ) : null}
        <TextInput
          {...props}
          multiline={multiline}
          onFocus={(event) => { setFocused(true); onFocus?.(event); }}
          onBlur={(event) => { setFocused(false); onBlur?.(event); }}
          placeholderTextColor={theme.textTertiary}
          style={[styles.input, multiline && styles.multilineInput, { color: theme.text }, style]}
        />
      </View>
    </View>
  );
};

export const TransportTripCard = ({
  trip,
  onPress,
}: {
  trip: TransportTrip;
  onPress: () => void;
}) => {
  const { theme } = useTheme();
  const date = new Date(trip.departure_at);
  const arrival = trip.arrival_at ? new Date(trip.arrival_at) : null;
  const departureTime = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const arrivalTime = arrival?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) ?? '—';

  return (
    <TouchableOpacity
      style={[styles.tripCard, { backgroundColor: theme.card, borderColor: theme.border }]}
      onPress={onPress}
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel={`${trip.origin} to ${trip.destination}`}
      accessibilityHint="Opens bus details so you can choose a seat and book"
    >
      <View style={styles.tripTop}>
        <View style={styles.operatorRow}>
          <View style={styles.routeIcon}>
            <Ionicons name="bus" size={19} color={colors.white} />
          </View>
          <View style={styles.routeCopy}>
            <View style={styles.verifiedProviderRow}>
              <Text style={[styles.provider, { color: theme.text }]} numberOfLines={1}>
                {trip.provider?.display_name ?? 'Verified provider'}
              </Text>
              <Ionicons name="checkmark-circle" size={14} color={colors.success} />
            </View>
            <Text style={[styles.providerType, { color: theme.textSecondary }]} numberOfLines={1}>
              {trip.provider ? providerTypeLabel(trip.provider.provider_type) : 'Transport'}
            </Text>
          </View>
        </View>
        <TransportStatusBadge status={trip.status} />
      </View>

      <View style={styles.dateRow}>
        <Ionicons name="calendar-clear-outline" size={15} color={colors.primary} />
        <Text style={[styles.dateText, { color: theme.textSecondary }]}>
          {date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}
        </Text>
      </View>

      <View style={styles.journeyRow}>
        <View style={styles.timeColumn}>
          <Text style={[styles.time, { color: theme.text }]}>{departureTime}</Text>
          <Text style={[styles.place, { color: theme.textSecondary }]} numberOfLines={1}>{trip.origin}</Text>
        </View>
        <View style={styles.routeTrack}>
          <View style={styles.trackDot} />
          <View style={styles.trackLine} />
          <View style={styles.trackBus}>
            <Ionicons name="bus-outline" size={14} color={colors.primary} />
          </View>
          <View style={styles.trackLine} />
          <View style={[styles.trackDot, styles.trackDotEnd]} />
        </View>
        <View style={[styles.timeColumn, styles.timeColumnEnd]}>
          <Text style={[styles.time, { color: theme.text }]}>{arrivalTime}</Text>
          <Text style={[styles.place, { color: theme.textSecondary }]} numberOfLines={1}>{trip.destination}</Text>
        </View>
      </View>

      <View style={styles.tripBottom}>
        <View style={styles.tripFooterInfo}>
          <View style={styles.seatPill}>
            <Ionicons name="people-outline" size={14} color={colors.primary} />
            <Text style={[styles.seatPillText, { color: theme.linkColor }]}>{trip.seats_available} seats left</Text>
          </View>
          <Text style={[styles.vehicle, { color: theme.textSecondary }]} numberOfLines={1}>
            {trip.vehicle ? `${trip.vehicle.make} ${trip.vehicle.model}` : trip.pickup_area}
          </Text>
        </View>
        <View style={styles.priceBlock}>
          <Text style={[styles.priceLabel, { color: theme.textSecondary }]}>per seat</Text>
          <Text style={[styles.price, { color: theme.linkColor }]}>{formatTransportPrice(trip.price_per_seat)}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

export const TransportEmpty = ({ icon, title, body }: { icon: any; title: string; body: string }) => {
  const { theme } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: theme.highlightColor }]}>
        <Ionicons name={icon} size={34} color={theme.linkColor} />
      </View>
      <Text style={[styles.emptyTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>{body}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
  },
  headerTitle: {
    flex: 1,
    marginHorizontal: spacing.md,
    fontSize: typography.xl,
    fontWeight: typography.bold,
  },
  headerRight: { minWidth: 24, alignItems: 'flex-end' },
  headerPlaceholder: { width: 24 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: borderRadius.full, paddingHorizontal: spacing.sm, paddingVertical: 6 },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 10, fontWeight: typography.bold, textTransform: 'capitalize' },
  fieldWrap: { marginBottom: spacing.md },
  fieldLabel: { fontSize: typography.xs, fontWeight: typography.bold, marginBottom: 7, letterSpacing: 0.2 },
  inputShell: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: borderRadius.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  inputShellFocused: { borderWidth: 1.5, boxShadow: '0 0 0 3px rgba(16, 185, 129, 0.10)' },
  inputIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1,
    minHeight: 48,
    fontSize: typography.base,
  },
  multiline: { minHeight: 96, alignItems: 'flex-start' },
  multilineInput: { minHeight: 92, paddingTop: spacing.md, textAlignVertical: 'top' },
  tripCard: {
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderCurve: 'continuous',
    boxShadow: '0 8px 30px rgba(15, 42, 36, 0.08)',
  },
  tripTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  operatorRow: { flex: 1, flexDirection: 'row', alignItems: 'center', marginRight: spacing.sm },
  routeIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  routeCopy: { flex: 1, marginLeft: spacing.sm },
  verifiedProviderRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  provider: { maxWidth: '88%', fontSize: typography.sm, fontWeight: typography.bold },
  providerType: { fontSize: 10, marginTop: 2 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.lg },
  dateText: { fontSize: typography.xs, fontWeight: typography.semibold },
  journeyRow: { flexDirection: 'row', alignItems: 'flex-start', marginTop: spacing.sm },
  timeColumn: { width: '32%' },
  timeColumnEnd: { alignItems: 'flex-end' },
  time: { fontSize: typography.xl, fontWeight: typography.bold, fontVariant: ['tabular-nums'] },
  place: { width: '100%', fontSize: typography.xs, marginTop: 3 },
  routeTrack: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingTop: 10, paddingHorizontal: spacing.sm },
  trackDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  trackDotEnd: { backgroundColor: colors.primary },
  trackLine: { flex: 1, height: 1, backgroundColor: '#B8D8CF' },
  trackBus: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryMuted },
  tripBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lightGray,
  },
  tripFooterInfo: { flex: 1, gap: 5, marginRight: spacing.sm },
  seatPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: borderRadius.full, backgroundColor: colors.primaryMuted, paddingHorizontal: spacing.sm, paddingVertical: 5 },
  seatPillText: { color: colors.primary, fontSize: 10, fontWeight: typography.bold },
  vehicle: { flex: 1, fontSize: 10 },
  priceBlock: { alignItems: 'flex-end' },
  priceLabel: { fontSize: 10 },
  price: { color: colors.primary, fontSize: typography.lg, fontWeight: typography.bold },
  empty: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing['3xl'] },
  emptyIcon: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { marginTop: spacing.md, fontSize: typography.lg, fontWeight: typography.bold, textAlign: 'center' },
  emptyBody: { marginTop: spacing.sm, fontSize: typography.sm, lineHeight: 20, textAlign: 'center' },
});
