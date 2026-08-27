import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, spacing, typography } from '../../theme';
import {
  getPendingTransportProviders,
  providerTypeLabel,
  reviewTransportProvider,
  TransportProvider,
  TransportProviderStatus,
  TransportVerification,
} from '../../services/transportService';
import { TransportEmpty, TransportHeader, TransportStatusBadge } from './TransportComponents';

type Filter = 'all' | TransportProviderStatus;
const FILTERS: Filter[] = ['all', 'pending', 'verified', 'rejected', 'suspended'];

export const ManageTransportProvidersScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [providers, setProviders] = useState<TransportProvider[]>([]);
  const [filter, setFilter] = useState<Filter>('pending');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [workingId, setWorkingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setProviders(await getPendingTransportProviders());
    } catch (error) {
      console.error('Could not load transport provider applications:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const visible = useMemo(() => filter === 'all' ? providers : providers.filter((provider) => provider.status === filter), [filter, providers]);

  const review = (provider: TransportProvider, status: 'verified' | 'rejected' | 'suspended') => {
    const action = status === 'verified' ? 'Verify' : status === 'rejected' ? 'Reject' : 'Suspend';
    Alert.alert(`${action} provider?`, `${provider.display_name} will ${status === 'verified' ? 'be able to publish trips' : 'not be able to publish new trips'}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: action, style: status === 'verified' ? 'default' : 'destructive', onPress: async () => {
        if (!user) return;
        setWorkingId(provider.user_id);
        try {
          await reviewTransportProvider({
            providerId: provider.user_id,
            staffId: user.id,
            status,
            notes: status === 'verified' ? 'Identity, licence and vehicle details reviewed.' : `Application ${status} by UniHouse staff.`,
          });
          await load();
        } catch (error: any) {
          Alert.alert('Could not update application', error?.message ?? 'Please try again.');
        } finally {
          setWorkingId(null);
        }
      } },
    ]);
  };

  const renderProvider = ({ item }: { item: TransportProvider }) => {
    const verification = (Array.isArray(item.verification) ? item.verification[0] : item.verification) as TransportVerification | undefined | null;
    const vehicle = item.vehicles?.[0];
    const busy = workingId === item.user_id;
    return (
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.cardTop}>
          <View style={styles.providerIcon}><Ionicons name="car-sport" size={22} color={colors.white} /></View>
          <View style={styles.cardCopy}>
            <Text style={[styles.name, { color: theme.text }]}>{item.display_name}</Text>
            <Text style={[styles.type, { color: theme.textSecondary }]}>{providerTypeLabel(item.provider_type)} · {item.user?.university ?? 'University not listed'}</Text>
          </View>
          <TransportStatusBadge status={item.status} />
        </View>

        <View style={[styles.detailsBox, { backgroundColor: isDarkMode ? theme.background : '#F8FAFC' }]}>
          <Detail label="Account" value={item.user?.full_name ?? item.display_name} />
          <Detail label="Email" value={item.user?.email ?? 'Not available'} />
          <Detail label="Phone" value={item.user?.phone ?? 'Not provided'} />
          <Detail label="Identity" value={verification?.identity_number ?? 'Not provided'} />
          <Detail label="Driver licence" value={verification?.drivers_license_number ?? 'Not provided'} />
          <Detail label="Vehicle" value={vehicle ? `${vehicle.color} ${vehicle.make} ${vehicle.model}` : 'Not provided'} />
          <Detail label="Registration" value={vehicle?.registration_number ?? 'Not provided'} />
          <Detail label="Capacity" value={vehicle ? `${vehicle.capacity} passenger seats` : 'Not provided'} />
        </View>

        {item.verification_notes ? <Text style={[styles.notes, { color: theme.textSecondary }]}>Staff note: {item.verification_notes}</Text> : null}

        {busy ? <ActivityIndicator color={colors.primary} style={styles.busy} /> : (
          <View style={styles.actions}>
            {item.status === 'pending' && (
              <>
                <TouchableOpacity style={[styles.actionBtn, styles.rejectBtn]} onPress={() => review(item, 'rejected')}><Text style={styles.rejectText}>Reject</Text></TouchableOpacity>
                <TouchableOpacity style={[styles.actionBtn, styles.verifyBtn]} onPress={() => review(item, 'verified')}><Text style={styles.verifyText}>Verify provider</Text></TouchableOpacity>
              </>
            )}
            {item.status === 'verified' && <TouchableOpacity style={[styles.actionBtn, styles.rejectBtn]} onPress={() => review(item, 'suspended')}><Text style={styles.rejectText}>Suspend access</Text></TouchableOpacity>}
            {(item.status === 'rejected' || item.status === 'suspended') && <TouchableOpacity style={[styles.actionBtn, styles.verifyBtn]} onPress={() => review(item, 'verified')}><Text style={styles.verifyText}>Verify provider</Text></TouchableOpacity>}
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader title="Transport providers" onBack={() => navigation.goBack()} />
      <View style={styles.filterWrap}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={FILTERS}
          keyExtractor={(item) => item}
          contentContainerStyle={styles.filters}
          renderItem={({ item }) => (
            <TouchableOpacity style={[styles.filter, { backgroundColor: filter === item ? colors.primary : theme.card, borderColor: filter === item ? colors.primary : theme.border }]} onPress={() => setFilter(item)}>
              <Text style={[styles.filterText, { color: filter === item ? colors.white : theme.textSecondary }]}>{item}</Text>
            </TouchableOpacity>
          )}
        />
      </View>
      {loading ? <ActivityIndicator size="large" color={colors.primary} style={styles.loader} /> : (
        <FlatList
          data={visible}
          renderItem={renderProvider}
          keyExtractor={(item) => item.user_id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
          ListEmptyComponent={<TransportEmpty icon="shield-checkmark-outline" title={`No ${filter === 'all' ? '' : filter} providers`} body="Transport provider applications will appear here for staff review." />}
        />
      )}
    </SafeAreaView>
  );
};

const Detail = ({ label, value }: { label: string; value: string }) => {
  const { theme } = useTheme();
  return <View style={styles.detailRow}><Text style={[styles.detailLabel, { color: theme.textSecondary }]}>{label}</Text><Text style={[styles.detailValue, { color: theme.text }]} selectable>{value}</Text></View>;
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: spacing['3xl'] },
  filterWrap: { minHeight: 60 },
  filters: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm },
  filter: { borderWidth: 1, borderRadius: borderRadius.full, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  filterText: { fontSize: typography.sm, fontWeight: typography.semibold, textTransform: 'capitalize' },
  list: { padding: spacing.lg, flexGrow: 1 },
  card: { borderWidth: 1, borderRadius: borderRadius.lg, padding: spacing.md, marginBottom: spacing.md },
  cardTop: { flexDirection: 'row', alignItems: 'center' },
  providerIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  cardCopy: { flex: 1, marginHorizontal: spacing.sm },
  name: { fontSize: typography.base, fontWeight: typography.bold },
  type: { fontSize: typography.xs, marginTop: 2 },
  detailsBox: { borderRadius: borderRadius.md, padding: spacing.md, marginTop: spacing.md, gap: spacing.sm },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start' },
  detailLabel: { width: 96, fontSize: typography.xs },
  detailValue: { flex: 1, fontSize: typography.sm, fontWeight: typography.semibold },
  notes: { fontSize: typography.xs, lineHeight: 18, marginTop: spacing.md },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm, marginTop: spacing.md },
  actionBtn: { minHeight: 42, paddingHorizontal: spacing.md, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center' },
  rejectBtn: { borderWidth: 1, borderColor: colors.error },
  rejectText: { color: colors.error, fontWeight: typography.semibold },
  verifyBtn: { backgroundColor: colors.primary },
  verifyText: { color: colors.white, fontWeight: typography.semibold },
  busy: { marginTop: spacing.md },
});
