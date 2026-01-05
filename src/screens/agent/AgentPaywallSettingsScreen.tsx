import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { colors, gradients, spacing, typography } from '../../theme';
import { Input } from '../../components/Input';
import { useAuth } from '../../context/AuthContext';
import {
  DEFAULT_ACCEPTED_METHODS,
  DEFAULT_INSTRUCTIONS,
  DEFAULT_RESERVATION_FEE,
  FALLBACK_PAYMENT_PHONE,
  fetchAgentPaywallSettings,
  upsertAgentPaywallSettings,
} from '../../services/agentPaywallService';
import { Button } from '../../components/Button';

const METHOD_OPTIONS = [
  {
    id: 'MTN Money',
    label: 'MTN Money',
    description: 'Students can pay using MTN Mobile Money.',
    icon: 'cellular',
  },
  {
    id: 'Airtel Money',
    label: 'Airtel Money',
    description: 'Students can pay using Airtel Mobile Money.',
    icon: 'phone-portrait',
  },
];

export const AgentPaywallSettingsScreen = () => {
  const navigation = useNavigation<any>();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [paymentPhone, setPaymentPhone] = useState('');
  const [reservationFee, setReservationFee] = useState('');
  const [instructions, setInstructions] = useState('');
  const [acceptedMethods, setAcceptedMethods] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [initialState, setInitialState] = useState({
    paymentPhone: FALLBACK_PAYMENT_PHONE,
    reservationFee: String(DEFAULT_RESERVATION_FEE),
    instructions: DEFAULT_INSTRUCTIONS,
    acceptedMethods: DEFAULT_ACCEPTED_METHODS,
  });

  const hydrateState = useCallback((data: any | null) => {
    const nextPaymentPhone = data?.payment_phone ?? FALLBACK_PAYMENT_PHONE;
    const nextReservationFee = String(data?.reservation_fee ?? DEFAULT_RESERVATION_FEE);
    const nextInstructions = data?.instructions ?? DEFAULT_INSTRUCTIONS;
    const nextAcceptedMethods =
      data?.accepted_methods && data.accepted_methods.length > 0
        ? data.accepted_methods
        : DEFAULT_ACCEPTED_METHODS;

    setPaymentPhone(nextPaymentPhone);
    setReservationFee(nextReservationFee);
    setInstructions(nextInstructions);
    setAcceptedMethods(nextAcceptedMethods);
    setInitialState({
      paymentPhone: nextPaymentPhone,
      reservationFee: nextReservationFee,
      instructions: nextInstructions,
      acceptedMethods: nextAcceptedMethods,
    });
  }, []);

  const loadSettings = useCallback(async () => {
    if (!user?.id) return;
    setLoading(true);
    setError(null);

    try {
      const data = await fetchAgentPaywallSettings(user.id);
      hydrateState(data);
    } catch (err: any) {
      console.error('Failed to load paywall settings', err);
      setError(err?.message || 'Unable to load paywall settings');
    } finally {
      setLoading(false);
    }
  }, [hydrateState, user?.id]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const hasChanges = useMemo(() => {
    const normalizedPhone = paymentPhone.trim();
    const normalizedFee = reservationFee.trim();
    const normalizedInstructions = instructions.trim();
    const normalizedMethods = [...acceptedMethods].sort().join('|');

    const baselineMethods = [...initialState.acceptedMethods].sort().join('|');

    return (
      normalizedPhone !== initialState.paymentPhone.trim() ||
      normalizedFee !== initialState.reservationFee.trim() ||
      normalizedInstructions !== initialState.instructions.trim() ||
      normalizedMethods !== baselineMethods
    );
  }, [acceptedMethods, initialState, instructions, paymentPhone, reservationFee]);

  const toggleMethod = (methodId: string) => {
    setAcceptedMethods((prev) =>
      prev.includes(methodId)
        ? prev.filter((m) => m !== methodId)
        : [...prev, methodId]
    );
  };

  const handleResetDefaults = () => {
    setPaymentPhone(FALLBACK_PAYMENT_PHONE);
    setReservationFee(String(DEFAULT_RESERVATION_FEE));
    setInstructions(DEFAULT_INSTRUCTIONS);
    setAcceptedMethods(DEFAULT_ACCEPTED_METHODS);
  };

  const handleSave = async () => {
    if (!user?.id) return;

    if (!paymentPhone.trim()) {
      Alert.alert('Validation Error', 'Payment phone number is required.');
      return;
    }

    const feeValue = Number(reservationFee);
    if (Number.isNaN(feeValue) || feeValue <= 0) {
      Alert.alert('Validation Error', 'Reservation fee must be a positive number.');
      return;
    }

    if (acceptedMethods.length === 0) {
      Alert.alert('Validation Error', 'Select at least one accepted payment method.');
      return;
    }

    setSaving(true);
    try {
      await upsertAgentPaywallSettings(user.id, {
        payment_phone: paymentPhone.trim(),
        reservation_fee: feeValue,
        instructions: instructions.trim(),
        accepted_methods: acceptedMethods,
      });

      Alert.alert('Saved', 'Your paywall settings have been updated.');
      hydrateState({
        payment_phone: paymentPhone.trim(),
        reservation_fee: feeValue,
        instructions: instructions.trim(),
        accepted_methods: acceptedMethods,
      });
    } catch (err: any) {
      console.error('Failed to save paywall settings', err);
      Alert.alert('Save Failed', err?.message || 'Could not update paywall settings.');
    } finally {
      setSaving(false);
    }
  };

  const renderMethodOption = (option: (typeof METHOD_OPTIONS)[number]) => {
    const isSelected = acceptedMethods.includes(option.id);
    return (
      <TouchableOpacity
        key={option.id}
        style={[styles.methodCard, isSelected && styles.methodCardSelected]}
        onPress={() => toggleMethod(option.id)}
        activeOpacity={0.85}
      >
        <View style={styles.methodIconWrapper}>
          <Ionicons
            name={option.icon as any}
            size={24}
            color={isSelected ? colors.primary : colors.gray}
          />
        </View>
        <View style={styles.methodDetails}>
          <Text style={styles.methodLabel}>{option.label}</Text>
          <Text style={styles.methodDescription}>{option.description}</Text>
        </View>
        <Ionicons
          name={isSelected ? 'checkmark-circle' : 'ellipse-outline'}
          size={24}
          color={isSelected ? colors.primary : colors.borderGray}
        />
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer} edges={['top', 'bottom']}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading your paywall settings...</Text>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={styles.loadingContainer} edges={['top', 'bottom']}>
        <Text style={styles.errorTitle}>Unable to load settings</Text>
        <Text style={styles.errorDescription}>{error}</Text>
        <Button title="Try Again" onPress={loadSettings} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <View style={styles.headerTextGroup}>
            <Text style={styles.headerTitle}>Paywall Settings</Text>
            <Text style={styles.headerSubtitle}>
              Customize how students see and pay your reservation fee.
            </Text>
          </View>
          <View style={styles.headerSpacer} />
        </View>
      </LinearGradient>

      <ScrollView
        style={styles.content}
        contentContainerStyle={{ paddingBottom: spacing['2xl'] }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Payment Details</Text>
          <Input
            label="Payment Phone Number"
            placeholder="e.g. 0977123456"
            keyboardType="phone-pad"
            value={paymentPhone}
            onChangeText={setPaymentPhone}
          />

          <Input
            label="Reservation Fee (ZMW)"
            placeholder="Enter amount"
            keyboardType="numeric"
            value={reservationFee}
            onChangeText={setReservationFee}
          />

          <Input
            label="Instructions"
            multiline
            numberOfLines={4}
            style={styles.instructionsInput}
            value={instructions}
            onChangeText={setInstructions}
          />

          <TouchableOpacity onPress={handleResetDefaults} activeOpacity={0.75}>
            <Text style={styles.resetDefaults}>Reset to defaults</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Accepted Payment Methods</Text>
          <Text style={styles.sectionCaption}>
            Select the mobile money platforms you accept for reservation fees.
          </Text>
          {METHOD_OPTIONS.map(renderMethodOption)}
        </View>

        <View style={styles.previewCard}>
          <View style={styles.previewHeader}>
            <Ionicons name="eye" size={20} color={colors.primary} />
            <Text style={styles.previewTitle}>Student Preview</Text>
          </View>
          <Text style={styles.previewDescription}>
            Students will see this number when paying for their booking reservation.
          </Text>
          <View style={styles.previewPhoneRow}>
            <Text style={styles.previewPhoneLabel}>Send Money To</Text>
            <Text style={styles.previewPhoneValue}>{paymentPhone}</Text>
          </View>
          <View style={styles.previewDivider} />
          <Text style={styles.previewStepsTitle}>Instructions</Text>
          <Text style={styles.previewInstructions}>{instructions}</Text>
          <Text style={styles.previewMethods}>
            Accepted: {acceptedMethods.join(', ')}
          </Text>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Button
          title={saving ? 'Saving...' : 'Save Paywall Settings'}
          onPress={handleSave}
          loading={saving}
          disabled={saving || !hasChanges}
        />
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.xl,
    paddingHorizontal: spacing.lg,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextGroup: {
    flex: 1,
    marginHorizontal: spacing.md,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
    marginBottom: spacing.xs,
  },
  headerSubtitle: {
    fontSize: typography.sm,
    color: 'rgba(255,255,255,0.85)',
  },
  headerSpacer: {
    width: 40,
  },
  content: {
    flex: 1,
    padding: spacing.lg,
  },
  sectionCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 5,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.md,
  },
  sectionCaption: {
    fontSize: typography.sm,
    color: colors.gray,
    marginBottom: spacing.md,
  },
  instructionsInput: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  resetDefaults: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.primary,
    marginTop: spacing.sm,
  },
  methodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderGray,
    marginBottom: spacing.md,
    backgroundColor: colors.white,
  },
  methodCardSelected: {
    borderColor: colors.primary,
    backgroundColor: '#F5F5F5',
  },
  methodIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.backgroundGray,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  methodDetails: {
    flex: 1,
  },
  methodLabel: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  methodDescription: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  previewCard: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: spacing.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 5,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  previewTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.primary,
  },
  previewDescription: {
    fontSize: typography.sm,
    color: colors.gray,
    marginBottom: spacing.md,
  },
  previewPhoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  previewPhoneLabel: {
    fontSize: typography.sm,
    color: colors.gray,
    letterSpacing: 0.6,
  },
  previewPhoneValue: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.primary,
    letterSpacing: 1,
  },
  previewDivider: {
    height: 1,
    backgroundColor: colors.borderGray,
    marginVertical: spacing.md,
  },
  previewStepsTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  previewInstructions: {
    fontSize: typography.sm,
    color: colors.darkGray,
    lineHeight: 20,
    marginBottom: spacing.sm,
  },
  previewMethods: {
    fontSize: typography.sm,
    color: colors.gray,
    fontStyle: 'italic',
  },
  previewTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  previewMethodsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  footer: {
    padding: spacing.lg,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.backgroundGray,
    padding: spacing.lg,
  },
  loadingText: {
    marginTop: spacing.md,
    fontSize: typography.base,
    color: colors.gray,
  },
  errorTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.error,
    marginBottom: spacing.sm,
  },
  errorDescription: {
    fontSize: typography.sm,
    color: colors.darkGray,
    marginBottom: spacing.lg,
    textAlign: 'center',
  },
  methodList: {
    gap: spacing.sm,
  },
});
