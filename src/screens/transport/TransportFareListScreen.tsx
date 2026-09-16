import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, gradients, spacing, typography } from '../../theme';
import {
  createTransportRouteFare,
  deleteTransportRouteFare,
  formatTransportPrice,
  getProviderTransportRouteFares,
  TransportRouteFare,
  updateTransportRouteFare,
} from '../../services/transportService';
import { TransportEmpty, TransportField, TransportHeader } from './TransportComponents';

const emptyForm = {
  pickup: '',
  destination: '',
  price: '',
  duration: '',
};

export const TransportFareListScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [fares, setFares] = useState<TransportRouteFare[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<TransportRouteFare | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      setFares(await getProviderTransportRouteFares(user.id));
    } catch (error) {
      console.error('Could not load route fares:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const activeCount = useMemo(() => fares.filter((fare) => fare.is_active).length, [fares]);

  const startNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  };

  const startEdit = (fare: TransportRouteFare) => {
    setEditing(fare);
    setForm({
      pickup: fare.pickup_location,
      destination: fare.destination,
      price: String(fare.price_per_seat),
      duration: fare.estimated_duration_minutes ? String(fare.estimated_duration_minutes) : '',
    });
    setFormOpen(true);
  };

  const save = async () => {
    if (!user?.id) return;
    const price = Number(form.price);
    const duration = form.duration.trim() ? Number(form.duration) : null;
    if (!form.pickup.trim() || !form.destination.trim() || !form.price.trim()) {
      Alert.alert('Complete the route', 'Add a pickup point, destination and price per seat.');
      return;
    }
    if (form.pickup.trim().toLowerCase() === form.destination.trim().toLowerCase()) {
      Alert.alert('Check the route', 'Pickup and destination must be different.');
      return;
    }
    if (!Number.isFinite(price) || price <= 0) {
      Alert.alert('Check the price', 'Enter a price greater than K0.');
      return;
    }
    if (duration !== null && (!Number.isInteger(duration) || duration < 5 || duration > 1440)) {
      Alert.alert('Check the duration', 'Estimated travel time must be between 5 and 1,440 minutes.');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateTransportRouteFare({
          id: editing.id,
          pickupLocation: form.pickup,
          destination: form.destination,
          pricePerSeat: price,
          estimatedDurationMinutes: duration,
          isActive: editing.is_active,
        });
      } else {
        await createTransportRouteFare({
          providerId: user.id,
          pickupLocation: form.pickup,
          destination: form.destination,
          pricePerSeat: price,
          estimatedDurationMinutes: duration,
        });
      }
      setFormOpen(false);
      setEditing(null);
      setForm(emptyForm);
      await load();
    } catch (error: any) {
      const duplicate = error?.code === '23505';
      Alert.alert(
        duplicate ? 'Route already listed' : 'Could not save fare',
        duplicate ? 'Edit the existing pickup-to-destination fare instead.' : (error?.message ?? 'Please try again.')
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (fare: TransportRouteFare) => {
    try {
      await updateTransportRouteFare({
        id: fare.id,
        pickupLocation: fare.pickup_location,
        destination: fare.destination,
        pricePerSeat: Number(fare.price_per_seat),
        estimatedDurationMinutes: fare.estimated_duration_minutes,
        isActive: !fare.is_active,
      });
      await load();
    } catch (error: any) {
      Alert.alert('Could not update fare', error?.message ?? 'Please try again.');
    }
  };

  const remove = (fare: TransportRouteFare) => {
    Alert.alert('Delete this fare?', `${fare.pickup_location} to ${fare.destination} will be removed from your price list.`, [
      { text: 'Keep fare', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteTransportRouteFare(fare.id);
            await load();
          } catch (error: any) {
            Alert.alert('Could not delete fare', error?.message ?? 'Please try again.');
          }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader
        title="Route price list"
        onBack={() => navigation.goBack()}
        right={
          <TouchableOpacity style={styles.headerAdd} onPress={startNew} accessibilityLabel="Add route fare">
            <Ionicons name="add" size={22} color={colors.white} />
          </TouchableOpacity>
        }
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
      >
        <LinearGradient colors={gradients.primary} style={styles.hero}>
          <View style={styles.heroGlow} />
          <View style={styles.heroIcon}><Ionicons name="pricetags" size={25} color={colors.primary} /></View>
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrow}>PUBLISHED FARES</Text>
            <Text style={styles.heroTitle}>Clear prices build trust</Text>
            <Text style={styles.heroBody}>{activeCount} active {activeCount === 1 ? 'route' : 'routes'} visible to students</Text>
          </View>
        </LinearGradient>

        {formOpen && (
          <View style={[styles.formCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.formHeading}>
              <View>
                <Text style={[styles.formEyebrow, { color: colors.primary }]}>{editing ? 'EDIT FARE' : 'NEW FARE'}</Text>
                <Text style={[styles.formTitle, { color: theme.text }]}>Pickup to destination</Text>
              </View>
              <TouchableOpacity onPress={() => setFormOpen(false)}><Ionicons name="close" size={24} color={theme.textSecondary} /></TouchableOpacity>
            </View>
            <TransportField label="Pickup point" value={form.pickup} onChangeText={(pickup) => setForm((current) => ({ ...current, pickup }))} placeholder="e.g. CBU main gate" leftIcon="radio-button-on-outline" />
            <TransportField label="Destination" value={form.destination} onChangeText={(destination) => setForm((current) => ({ ...current, destination }))} placeholder="e.g. Ndola city centre" leftIcon="location-outline" />
            <View style={styles.formRow}>
              <View style={styles.formHalf}><TransportField label="Price per seat (K)" value={form.price} onChangeText={(price) => setForm((current) => ({ ...current, price }))} placeholder="50" keyboardType="decimal-pad" /></View>
              <View style={styles.formHalf}><TransportField label="Est. minutes" value={form.duration} onChangeText={(duration) => setForm((current) => ({ ...current, duration }))} placeholder="90" keyboardType="number-pad" /></View>
            </View>
            <TouchableOpacity style={[styles.saveBtn, saving && styles.disabled]} onPress={save} disabled={saving}>
              {saving ? <ActivityIndicator color={colors.white} /> : <>
                <Ionicons name="checkmark-circle-outline" size={20} color={colors.white} />
                <Text style={styles.saveText}>{editing ? 'Save fare changes' : 'Add to price list'}</Text>
              </>}
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.sectionHeading}>
          <View>
            <Text style={[styles.sectionEyebrow, { color: colors.success }]}>YOUR NETWORK</Text>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Route fares</Text>
          </View>
          <Text style={[styles.countText, { color: theme.textSecondary }]}>{fares.length} total</Text>
        </View>

        {loading ? <ActivityIndicator size="large" color={colors.primary} style={styles.loader} /> : fares.length ? (
          fares.map((fare) => (
            <View key={fare.id} style={[styles.fareCard, { backgroundColor: theme.card, borderColor: theme.border, opacity: fare.is_active ? 1 : 0.68 }]}>
              <View style={styles.fareTop}>
                <View style={[styles.routeIcon, { backgroundColor: fare.is_active ? '#D1FAE5' : theme.highlightColor }]}>
                  <Ionicons name="bus" size={21} color={fare.is_active ? colors.primary : theme.textSecondary} />
                </View>
                <View style={styles.priceWrap}>
                  <Text style={[styles.fromText, { color: theme.textSecondary }]}>per seat</Text>
                  <Text style={[styles.priceText, { color: theme.linkColor }]}>{formatTransportPrice(fare.price_per_seat)}</Text>
                </View>
              </View>
              <View style={styles.routeLine}>
                <View style={styles.routeTrack}>
                  <View style={styles.pickupDot} />
                  <View style={styles.trackLine} />
                  <View style={styles.destinationDot} />
                </View>
                <View style={styles.routeCopy}>
                  <Text style={[styles.pointLabel, { color: theme.textSecondary }]}>PICKUP</Text>
                  <Text style={[styles.pointName, { color: theme.text }]}>{fare.pickup_location}</Text>
                  <Text style={[styles.pointLabel, styles.destinationLabel, { color: theme.textSecondary }]}>DESTINATION</Text>
                  <Text style={[styles.pointName, { color: theme.text }]}>{fare.destination}</Text>
                </View>
              </View>
              <View style={[styles.fareFooter, { borderTopColor: theme.border }]}>
                <View style={styles.metaPill}>
                  <Ionicons name={fare.is_active ? 'eye-outline' : 'eye-off-outline'} size={15} color={fare.is_active ? colors.success : theme.textSecondary} />
                  <Text style={[styles.metaText, { color: fare.is_active ? colors.success : theme.textSecondary }]}>{fare.is_active ? 'Visible' : 'Hidden'}</Text>
                </View>
                {fare.estimated_duration_minutes ? <View style={styles.metaPill}><Ionicons name="time-outline" size={15} color={theme.textSecondary} /><Text style={[styles.metaText, { color: theme.textSecondary }]}>{fare.estimated_duration_minutes} min</Text></View> : null}
                <View style={styles.actions}>
                  <TouchableOpacity style={[styles.iconBtn, { backgroundColor: theme.highlightColor }]} onPress={() => toggleActive(fare)}><Ionicons name={fare.is_active ? 'pause-outline' : 'play-outline'} size={18} color={theme.linkColor} /></TouchableOpacity>
                  <TouchableOpacity style={[styles.iconBtn, { backgroundColor: theme.highlightColor }]} onPress={() => startEdit(fare)}><Ionicons name="create-outline" size={18} color={theme.linkColor} /></TouchableOpacity>
                  <TouchableOpacity style={[styles.iconBtn, styles.deleteBtn]} onPress={() => remove(fare)}><Ionicons name="trash-outline" size={18} color={colors.error} /></TouchableOpacity>
                </View>
              </View>
            </View>
          ))
        ) : (
          <TransportEmpty icon="pricetags-outline" title="No route fares yet" body="Add pickup-to-destination prices so students can compare routes before choosing a bus." />
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  headerAdd: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  hero: { overflow: 'hidden', minHeight: 132, flexDirection: 'row', alignItems: 'center', borderRadius: borderRadius['2xl'], padding: spacing.lg, borderCurve: 'continuous', boxShadow: '0 14px 32px rgba(15,42,36,0.17)' },
  heroGlow: { position: 'absolute', width: 160, height: 160, borderRadius: 80, right: -55, top: -75, backgroundColor: 'rgba(16,185,129,0.18)' },
  heroIcon: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  heroCopy: { flex: 1, marginLeft: spacing.md },
  eyebrow: { color: '#A7F3D0', fontSize: 10, fontWeight: typography.bold, letterSpacing: 1.2 },
  heroTitle: { color: colors.white, fontSize: typography.xl, fontWeight: typography.bold, marginTop: 4 },
  heroBody: { color: 'rgba(255,255,255,0.7)', fontSize: typography.xs, marginTop: 5 },
  formCard: { borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, marginTop: spacing.md, borderCurve: 'continuous', boxShadow: '0 8px 24px rgba(15,42,36,0.07)' },
  formHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  formEyebrow: { fontSize: 10, fontWeight: typography.bold, letterSpacing: 1 },
  formTitle: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: 3 },
  formRow: { flexDirection: 'row', gap: spacing.sm },
  formHalf: { flex: 1 },
  saveBtn: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderRadius: borderRadius.lg, backgroundColor: colors.primary },
  saveText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  disabled: { opacity: 0.6 },
  sectionHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: spacing.xl, marginBottom: spacing.md },
  sectionEyebrow: { fontSize: 10, fontWeight: typography.bold, letterSpacing: 1 },
  sectionTitle: { fontSize: typography.xl, fontWeight: typography.bold, marginTop: 3 },
  countText: { fontSize: typography.xs },
  loader: { marginVertical: spacing['2xl'] },
  fareCard: { borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, marginBottom: spacing.md, borderCurve: 'continuous', boxShadow: '0 7px 22px rgba(15,42,36,0.06)' },
  fareTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  routeIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  priceWrap: { alignItems: 'flex-end' },
  fromText: { fontSize: 10 },
  priceText: { color: colors.primary, fontSize: typography.xl, fontWeight: typography.bold, fontVariant: ['tabular-nums'] },
  routeLine: { flexDirection: 'row', marginTop: spacing.md },
  routeTrack: { width: 20, alignItems: 'center', paddingTop: 4, paddingBottom: 4 },
  pickupDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.secondary },
  trackLine: { width: 2, height: 34, backgroundColor: '#BBF7D0' },
  destinationDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.primary },
  routeCopy: { flex: 1, marginLeft: spacing.sm },
  pointLabel: { fontSize: 9, fontWeight: typography.bold, letterSpacing: 0.8 },
  pointName: { fontSize: typography.sm, fontWeight: typography.bold, marginTop: 1 },
  destinationLabel: { marginTop: spacing.sm },
  fareFooter: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderTopWidth: 1, marginTop: spacing.md, paddingTop: spacing.sm },
  metaPill: { flexDirection: 'row', alignItems: 'center', gap: 4, marginRight: spacing.sm },
  metaText: { fontSize: 10, fontWeight: typography.semibold },
  actions: { marginLeft: 'auto', flexDirection: 'row', gap: 6 },
  iconBtn: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  deleteBtn: { backgroundColor: '#FEF2F2' },
});
