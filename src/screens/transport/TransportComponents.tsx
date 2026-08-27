import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, shadows, spacing, typography } from '../../theme';
import {
  formatTransportPrice,
  providerTypeLabel,
  TransportBookingStatus,
  TransportProviderStatus,
  TransportTrip,
  TransportTripStatus,
} from '../../services/transportService';

type AnyStatus = TransportTripStatus | TransportBookingStatus | TransportProviderStatus;

const STATUS_COLORS: Record<AnyStatus, string> = {
  open: colors.success,
  full: colors.warning,
  in_progress: colors.info,
  completed: colors.gray,
  cancelled: colors.error,
  pending: colors.warning,
  confirmed: colors.success,
  declined: colors.error,
  verified: colors.success,
  rejected: colors.error,
  suspended: colors.darkGray,
};

export const TransportHeader = ({
  title,
  onBack,
  right,
}: {
  title: string;
  onBack: () => void;
  right?: React.ReactNode;
}) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.header, { borderBottomColor: theme.border }]}>
      <TouchableOpacity onPress={onBack} accessibilityLabel="Go back">
        <Ionicons name="arrow-back" size={24} color={theme.text} />
      </TouchableOpacity>
      <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>{title}</Text>
      <View style={styles.headerRight}>{right}</View>
    </View>
  );
};

export const TransportStatusBadge = ({ status }: { status: AnyStatus }) => (
  <View style={[styles.badge, { backgroundColor: STATUS_COLORS[status] ?? colors.gray }]}>
    <Text style={styles.badgeText}>{status.replace('_', ' ')}</Text>
  </View>
);

export const TransportField = ({
  label,
  multiline,
  ...props
}: React.ComponentProps<typeof TextInput> & { label: string }) => {
  const { theme } = useTheme();
  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.fieldLabel, { color: theme.text }]}>{label}</Text>
      <TextInput
        {...props}
        multiline={multiline}
        placeholderTextColor={theme.textTertiary}
        style={[
          styles.input,
          multiline && styles.multiline,
          { backgroundColor: theme.card, borderColor: theme.border, color: theme.text },
          props.style,
        ]}
      />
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

  return (
    <TouchableOpacity
      style={[styles.tripCard, { backgroundColor: theme.card, borderColor: theme.border }]}
      onPress={onPress}
      activeOpacity={0.86}
    >
      <View style={styles.tripTop}>
        <View style={styles.routeIcon}>
          <Ionicons name="bus" size={22} color={colors.white} />
        </View>
        <View style={styles.routeCopy}>
          <Text style={[styles.route, { color: theme.text }]} numberOfLines={1}>
            {trip.origin} → {trip.destination}
          </Text>
          <Text style={[styles.provider, { color: theme.textSecondary }]} numberOfLines={1}>
            {trip.provider?.display_name ?? 'Verified provider'} · {trip.provider ? providerTypeLabel(trip.provider.provider_type) : 'Transport'}
          </Text>
        </View>
        <TransportStatusBadge status={trip.status} />
      </View>

      <View style={styles.tripMeta}>
        <View style={styles.metaItem}>
          <Ionicons name="calendar-outline" size={16} color={colors.primary} />
          <Text style={[styles.metaText, { color: theme.textSecondary }]}>
            {date.toLocaleDateString()} · {date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
        <View style={styles.metaItem}>
          <Ionicons name="people-outline" size={16} color={colors.primary} />
          <Text style={[styles.metaText, { color: theme.textSecondary }]}>
            {trip.seats_available} of {trip.seats_total} seats
          </Text>
        </View>
      </View>

      <View style={styles.tripBottom}>
        <Text style={[styles.vehicle, { color: theme.textSecondary }]}>
          {trip.vehicle ? `${trip.vehicle.color} ${trip.vehicle.make} ${trip.vehicle.model}` : trip.pickup_area}
        </Text>
        <Text style={styles.price}>{formatTransportPrice(trip.price_per_seat)}</Text>
      </View>
    </TouchableOpacity>
  );
};

export const TransportEmpty = ({ icon, title, body }: { icon: any; title: string; body: string }) => {
  const { theme } = useTheme();
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={54} color={theme.textTertiary} />
      <Text style={[styles.emptyTitle, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>{body}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    minHeight: 58,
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
  badge: { borderRadius: borderRadius.full, paddingHorizontal: spacing.sm, paddingVertical: 4 },
  badgeText: { color: colors.white, fontSize: 10, fontWeight: typography.bold, textTransform: 'capitalize' },
  fieldWrap: { marginBottom: spacing.md },
  fieldLabel: { fontSize: typography.sm, fontWeight: typography.semibold, marginBottom: spacing.xs },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: borderRadius.md,
    paddingHorizontal: spacing.md,
    fontSize: typography.base,
  },
  multiline: { minHeight: 96, paddingTop: spacing.md, textAlignVertical: 'top' },
  tripCard: {
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.md,
    ...shadows.sm,
  },
  tripTop: { flexDirection: 'row', alignItems: 'center' },
  routeIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  routeCopy: { flex: 1, marginHorizontal: spacing.sm },
  route: { fontSize: typography.base, fontWeight: typography.bold },
  provider: { fontSize: typography.xs, marginTop: 3 },
  tripMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, marginTop: spacing.md },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: typography.xs },
  tripBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lightGray,
  },
  vehicle: { flex: 1, fontSize: typography.xs, marginRight: spacing.sm },
  price: { color: colors.primary, fontSize: typography.lg, fontWeight: typography.bold },
  empty: { alignItems: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing['3xl'] },
  emptyTitle: { marginTop: spacing.md, fontSize: typography.lg, fontWeight: typography.bold, textAlign: 'center' },
  emptyBody: { marginTop: spacing.sm, fontSize: typography.sm, lineHeight: 20, textAlign: 'center' },
});
