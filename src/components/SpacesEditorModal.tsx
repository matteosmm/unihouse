import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { colors, spacing, typography } from '../theme';
import { setListingAvailability } from '../services/listingAvailabilityService';

interface Props {
  visible: boolean;
  onClose: () => void;
  listing: {
    id: string;
    title?: string | null;
    available_rooms?: number | null;
    total_rooms?: number | null;
  } | null;
  /** Called with the saved count so the list can update without refetching. */
  onSaved?: (availableRooms: number) => void;
}

/**
 * Set how many spaces a listing has left.
 *
 * Deliberately a stepper rather than a text field. The number is small, it is
 * usually being changed by one, and it is often being typed on a phone while
 * standing in a corridor - a keypad invites a stray digit that closes a house
 * nobody meant to close.
 *
 * Saving goes through an RPC, which is also what lets an admin fix any
 * listing rather than only the assistance who posted it.
 */
export const SpacesEditorModal: React.FC<Props> = ({ visible, onClose, listing, onSaved }) => {
  const { theme } = useTheme();
  const total = Math.max(1, listing?.total_rooms ?? 1);
  const [value, setValue] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) setValue(Math.max(0, Math.min(listing?.available_rooms ?? 0, total)));
  }, [visible, listing?.available_rooms, total]);

  const save = async () => {
    if (!listing) return;
    setSaving(true);
    try {
      await setListingAvailability(listing.id, value);
      onSaved?.(value);
      onClose();
    } catch (e: any) {
      Alert.alert('Could not save', e?.message ?? 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const step = (delta: number) =>
    setValue((current) => Math.max(0, Math.min(current + delta, total)));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: theme.card }]}>
          <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
            {listing?.title ?? 'Spaces left'}
          </Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            How many spaces are still free?
          </Text>

          <View style={styles.stepper}>
            <TouchableOpacity
              style={[styles.stepBtn, { borderColor: theme.border }]}
              onPress={() => step(-1)}
              disabled={value === 0}
            >
              <Ionicons
                name="remove"
                size={24}
                color={value === 0 ? theme.textSecondary : theme.text}
              />
            </TouchableOpacity>

            <View style={styles.valueBox}>
              <Text style={[styles.value, { color: theme.linkColor }]}>{value}</Text>
              <Text style={[styles.ofTotal, { color: theme.textSecondary }]}>of {total}</Text>
            </View>

            <TouchableOpacity
              style={[styles.stepBtn, { borderColor: theme.border }]}
              onPress={() => step(1)}
              disabled={value >= total}
            >
              <Ionicons
                name="add"
                size={24}
                color={value >= total ? theme.textSecondary : theme.text}
              />
            </TouchableOpacity>
          </View>

          {/* Saying what zero does, before they tap it rather than after. */}
          <Text style={[styles.note, { color: value === 0 ? colors.warning : theme.textSecondary }]}>
            {value === 0
              ? 'Setting this to zero hides the listing from students until a space frees up.'
              : 'Students see this on the listing card.'}
          </Text>

          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.action, styles.ghost, { borderColor: theme.border }]}
              onPress={onClose}
              disabled={saving}
            >
              <Text style={[styles.actionText, { color: theme.text }]}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.action, styles.solid]}
              onPress={save}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text style={[styles.actionText, { color: colors.white }]}>Save</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  sheet: { width: '100%', borderRadius: 18, padding: spacing.xl, gap: spacing.sm },
  title: { fontSize: typography.base, fontWeight: typography.bold, textAlign: 'center' },
  subtitle: { fontSize: typography.sm, textAlign: 'center' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
    marginVertical: spacing.lg,
  },
  stepBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueBox: { alignItems: 'center', minWidth: 72 },
  value: { fontSize: 44, fontWeight: typography.bold, color: colors.primary, lineHeight: 50 },
  ofTotal: { fontSize: typography.xs },
  note: { fontSize: typography.xs, textAlign: 'center', lineHeight: 17 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  action: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center' },
  ghost: { borderWidth: 1 },
  solid: { backgroundColor: colors.primary },
  actionText: { fontSize: typography.base, fontWeight: typography.bold },
});

export default SpacesEditorModal;
