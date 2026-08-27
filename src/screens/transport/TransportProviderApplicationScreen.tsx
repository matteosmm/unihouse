import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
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
  getTransportProvider,
  providerTypeLabel,
  submitTransportProviderApplication,
  TransportProvider,
  TransportProviderType,
} from '../../services/transportService';
import { TransportField, TransportHeader, TransportStatusBadge } from './TransportComponents';

const TYPES: TransportProviderType[] = ['student_driver', 'taxi_driver', 'minibus_operator'];

export const TransportProviderApplicationScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [provider, setProvider] = useState<TransportProvider | null>(null);
  const [checking, setChecking] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [providerType, setProviderType] = useState<TransportProviderType>('student_driver');
  const [displayName, setDisplayName] = useState(user?.full_name ?? '');
  const [identityNumber, setIdentityNumber] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [registration, setRegistration] = useState('');
  const [capacity, setCapacity] = useState('4');

  const load = useCallback(async () => {
    if (!user) return;
    try {
      setProvider(await getTransportProvider(user.id));
    } catch (error) {
      console.error('Could not check transport provider application:', error);
    } finally {
      setChecking(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const submit = async () => {
    if (!user) return;
    const vehicleCapacity = Number(capacity);
    if ([displayName, identityNumber, licenseNumber, make, model, color, registration].some((value) => !value.trim())) {
      Alert.alert('Missing information', 'Complete all required fields before submitting.');
      return;
    }
    if (!Number.isInteger(vehicleCapacity) || vehicleCapacity < 1 || vehicleCapacity > 100) {
      Alert.alert('Invalid capacity', 'Enter the number of passenger seats, from 1 to 100.');
      return;
    }

    setSubmitting(true);
    try {
      await submitTransportProviderApplication({
        providerType,
        displayName,
        identityNumber,
        driversLicenseNumber: licenseNumber,
        vehicleMake: make,
        vehicleModel: model,
        vehicleColor: color,
        registrationNumber: registration,
        vehicleCapacity,
      });
      await load();
      Alert.alert('Application submitted', 'UniHouse staff will review your identity, licence and vehicle details.');
    } catch (error: any) {
      Alert.alert('Could not submit application', error?.message ?? 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <TransportHeader title="Offer transport" onBack={() => navigation.goBack()} />
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      </SafeAreaView>
    );
  }

  if (provider) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        <TransportHeader title="Provider application" onBack={() => navigation.goBack()} />
        <View style={styles.statusContent}>
          <View style={[styles.statusCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.statusIcon}>
              <Ionicons name={provider.status === 'verified' ? 'shield-checkmark' : 'time'} size={34} color={colors.white} />
            </View>
            <Text style={[styles.statusTitle, { color: theme.text }]}>Application {provider.status}</Text>
            <TransportStatusBadge status={provider.status} />
            <Text style={[styles.statusBody, { color: theme.textSecondary }]}>
              {provider.status === 'pending' && 'Your details are waiting for staff review. You will be notified after a decision.'}
              {provider.status === 'verified' && 'You can publish scheduled trips and respond to student seat requests.'}
              {provider.status === 'rejected' && (provider.verification_notes || 'The application did not meet the verification requirements.')}
              {provider.status === 'suspended' && (provider.verification_notes || 'Your transport provider access is currently suspended.')}
            </Text>
            <Text style={[styles.providerType, { color: theme.textSecondary }]}>{providerTypeLabel(provider.provider_type)} · {provider.display_name}</Text>
            {provider.status === 'verified' && (
              <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.replace('TransportProviderDashboard')}>
                <Text style={styles.primaryBtnText}>Open provider dashboard</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader title="Offer transport" onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <View style={[styles.notice, { backgroundColor: colors.primaryMuted }]}>
            <Ionicons name="shield-checkmark" size={24} color={colors.primary} />
            <Text style={styles.noticeText}>Only verified drivers and operators can publish trips. Identity and licence details are private and visible only to you and UniHouse staff.</Text>
          </View>

          <Text style={[styles.sectionTitle, { color: theme.text }]}>Provider type</Text>
          <View style={styles.typeGrid}>
            {TYPES.map((type) => (
              <TouchableOpacity
                key={type}
                style={[styles.typeChip, { borderColor: providerType === type ? colors.primary : theme.border, backgroundColor: providerType === type ? colors.primaryMuted : theme.card }]}
                onPress={() => setProviderType(type)}
              >
                <Text style={[styles.typeText, { color: providerType === type ? colors.primary : theme.text }]}>{providerTypeLabel(type)}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.sectionTitle, { color: theme.text }]}>Identity</Text>
          <TransportField label="Public display name" value={displayName} onChangeText={setDisplayName} placeholder="Name students will see" maxLength={100} />
          <TransportField label="National ID / NRC number" value={identityNumber} onChangeText={setIdentityNumber} placeholder="Identity number" autoCapitalize="characters" />
          <TransportField label="Driver's licence number" value={licenseNumber} onChangeText={setLicenseNumber} placeholder="Licence number" autoCapitalize="characters" />

          <Text style={[styles.sectionTitle, { color: theme.text }]}>Vehicle</Text>
          <View style={styles.row}>
            <View style={styles.half}><TransportField label="Make" value={make} onChangeText={setMake} placeholder="Toyota" /></View>
            <View style={styles.half}><TransportField label="Model" value={model} onChangeText={setModel} placeholder="Corolla" /></View>
          </View>
          <View style={styles.row}>
            <View style={styles.half}><TransportField label="Color" value={color} onChangeText={setColor} placeholder="Silver" /></View>
            <View style={styles.half}><TransportField label="Passenger seats" value={capacity} onChangeText={setCapacity} placeholder="4" keyboardType="number-pad" /></View>
          </View>
          <TransportField label="Registration number" value={registration} onChangeText={setRegistration} placeholder="ABC 1234" autoCapitalize="characters" maxLength={20} />

          <TouchableOpacity style={[styles.primaryBtn, submitting && styles.disabled]} onPress={submit} disabled={submitting}>
            {submitting ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryBtnText}>Submit for verification</Text>}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: spacing['3xl'] },
  form: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, borderRadius: borderRadius.md, padding: spacing.md, marginBottom: spacing.lg },
  noticeText: { flex: 1, color: colors.primaryDark, fontSize: typography.sm, lineHeight: 20 },
  sectionTitle: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: spacing.sm, marginBottom: spacing.md },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  typeChip: { borderWidth: 1, borderRadius: borderRadius.full, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  typeText: { fontSize: typography.sm, fontWeight: typography.semibold },
  row: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  primaryBtn: { minHeight: 52, borderRadius: borderRadius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
  primaryBtnText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  disabled: { opacity: 0.6 },
  statusContent: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  statusCard: { alignItems: 'center', borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.xl },
  statusIcon: { width: 70, height: 70, borderRadius: 35, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  statusTitle: { fontSize: typography.xl, fontWeight: typography.bold, textTransform: 'capitalize', marginBottom: spacing.sm },
  statusBody: { textAlign: 'center', fontSize: typography.sm, lineHeight: 21, marginTop: spacing.md },
  providerType: { fontSize: typography.sm, marginTop: spacing.md },
});
