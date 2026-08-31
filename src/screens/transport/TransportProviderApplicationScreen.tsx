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
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, gradients, spacing, typography } from '../../theme';
import {
  getTransportProvider,
  providerTypeLabel,
  submitTransportProviderApplication,
  TransportProvider,
  TransportProviderType,
} from '../../services/transportService';
import { TransportEmpty, TransportField, TransportHeader, TransportStatusBadge } from './TransportComponents';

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
        <TransportHeader title="Provider registration" onBack={() => navigation.goBack()} />
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      </SafeAreaView>
    );
  }

  if (user?.role !== 'transport_provider') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <TransportHeader title="Provider registration" onBack={() => navigation.goBack()} />
        <View style={styles.statusContent}>
          <TransportEmpty
            icon="lock-closed-outline"
            title="Provider account required"
            body="Transport providers must choose the Transport Provider account type during registration. Student and agent accounts cannot apply from inside the app."
          />
        </View>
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
      <TransportHeader title="Provider registration" onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <LinearGradient colors={gradients.primary} style={styles.notice}>
            <View style={styles.noticeGlow} />
            <View style={styles.noticeIcon}><Ionicons name="shield-checkmark" size={23} color={colors.primary} /></View>
            <View style={styles.noticeCopy}>
              <Text style={styles.noticeEyebrow}>BECOME A VERIFIED PROVIDER</Text>
              <Text style={styles.noticeTitle}>Turn every empty seat into an opportunity.</Text>
              <Text style={styles.noticeText}>Register your first vehicle. Identity and licence details stay private.</Text>
            </View>
          </LinearGradient>

          <View style={styles.reviewSteps}>
            <ReviewStep icon="person-outline" label="Identity" />
            <View style={styles.reviewLine} />
            <ReviewStep icon="car-outline" label="Vehicle" />
            <View style={styles.reviewLine} />
            <ReviewStep icon="shield-checkmark-outline" label="Review" />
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
            <LinearGradient colors={gradients.sunrise} style={styles.primaryBtnGradient}>
              {submitting ? <ActivityIndicator color={colors.white} /> : (
                <>
                  <Ionicons name="shield-checkmark-outline" size={19} color={colors.white} />
                  <Text style={styles.primaryBtnText}>Submit for verification</Text>
                  <Ionicons name="arrow-forward" size={18} color={colors.white} />
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const ReviewStep = ({ icon, label }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string }) => (
  <View style={styles.reviewStep}>
    <View style={styles.reviewStepIcon}><Ionicons name={icon} size={16} color={colors.primary} /></View>
    <Text style={styles.reviewStepLabel}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: spacing['3xl'] },
  form: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  notice: { overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: borderRadius.xl, padding: spacing.lg, marginBottom: spacing.md, borderCurve: 'continuous' },
  noticeGlow: { position: 'absolute', width: 130, height: 130, borderRadius: 65, right: -45, top: -65, backgroundColor: 'rgba(16,185,129,0.2)' },
  noticeIcon: { width: 50, height: 50, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  noticeCopy: { flex: 1 },
  noticeEyebrow: { color: '#A7F3D0', fontSize: 9, fontWeight: typography.bold, letterSpacing: 1 },
  noticeTitle: { color: colors.white, fontSize: typography.base, lineHeight: 20, fontWeight: typography.bold, marginTop: 3 },
  noticeText: { color: 'rgba(255,255,255,0.68)', fontSize: 10, lineHeight: 15, marginTop: 3 },
  reviewSteps: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', marginBottom: spacing.lg },
  reviewStep: { width: 58, alignItems: 'center' },
  reviewStepIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primaryMuted },
  reviewStepLabel: { color: colors.primary, fontSize: 9, fontWeight: typography.semibold, marginTop: 4 },
  reviewLine: { width: 36, height: 1, backgroundColor: '#C9DDD7', marginTop: 16 },
  sectionTitle: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: spacing.sm, marginBottom: spacing.md },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  typeChip: { minHeight: 42, justifyContent: 'center', borderWidth: 1, borderRadius: borderRadius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  typeText: { fontSize: typography.sm, fontWeight: typography.semibold },
  row: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  primaryBtn: { minHeight: 56, overflow: 'hidden', borderRadius: borderRadius.lg, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm, boxShadow: '0 10px 24px rgba(26,60,52,0.22)' },
  primaryBtnGradient: { width: '100%', minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingHorizontal: spacing.md },
  primaryBtnText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  disabled: { opacity: 0.6 },
  statusContent: { flex: 1, justifyContent: 'center', padding: spacing.lg },
  statusCard: { alignItems: 'center', borderWidth: 1, borderRadius: borderRadius['2xl'], padding: spacing.xl, borderCurve: 'continuous', boxShadow: '0 14px 36px rgba(15,42,36,0.08)' },
  statusIcon: { width: 72, height: 72, borderRadius: 24, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  statusTitle: { fontSize: typography.xl, fontWeight: typography.bold, textTransform: 'capitalize', marginBottom: spacing.sm },
  statusBody: { textAlign: 'center', fontSize: typography.sm, lineHeight: 21, marginTop: spacing.md },
  providerType: { fontSize: typography.sm, marginTop: spacing.md },
});
