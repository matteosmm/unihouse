import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { lencoService } from '../../services/lencoService';
import { colors, typography, spacing } from '../../theme';
import { Button } from '../../components/Button';
import { AnimatedLoader } from '../../components/AnimatedLoader';
import {
  resolvePaywallForBooking,
  ResolvedPaywallSettings,
  DEFAULT_ACCEPTED_METHODS,
  DEFAULT_RESERVATION_FEE,
} from '../../services/agentPaywallService';

const SUPPORT_PHONE_FALLBACK = '+260-XXX-XXXXXX';

const METHOD_OPTIONS = [
  {
    id: 'mtn_money' as const,
    label: 'MTN Money',
    description: 'Pay with MTN Mobile Money',
  },
  {
    id: 'airtel_money' as const,
    label: 'Airtel Money',
    description: 'Pay with Airtel Mobile Money',
  },
];

export const PaymentScreen = ({ route, navigation }: any) => {
  const { bookingId, listingTitle, totalPrice } = route.params;
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [selectedMethod, setSelectedMethod] = useState<'mtn_money' | 'airtel_money' | null>(null);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [paymentReference, setPaymentReference] = useState('');
  const [paywall, setPaywall] = useState<ResolvedPaywallSettings | null>(null);
  const [paywallLoading, setPaywallLoading] = useState(true);
  const [paywallError, setPaywallError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [agentId, setAgentId] = useState<string | null>(null);
  const [agentName, setAgentName] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const loadPaywall = async () => {
      setPaywallLoading(true);
      setPaywallError(null);

      try {
        const data = await resolvePaywallForBooking(bookingId);
        if (!isMounted) return;
        setPaywall(data);
      } catch (error: any) {
        console.error('Error loading paywall settings:', error);
        if (!isMounted) return;
        setPaywallError(error?.message || 'Failed to load payment details');
      } finally {
        if (isMounted) {
          setPaywallLoading(false);
        }
      }
    };

    loadPaywall();

    return () => {
      isMounted = false;
    };
  }, [bookingId, reloadKey]);

  useEffect(() => {
    let isMounted = true;

    const loadAgentInfo = async () => {
      try {
        const { data: booking, error: bookingError } = await supabase
          .from('bookings')
          .select('listing_id')
          .eq('id', bookingId)
          .single();

        if (bookingError || !booking) return;

        const { data: listing, error: listingError } = await supabase
          .from('listings')
          .select('owner_id')
          .eq('id', booking.listing_id)
          .single();

        if (listingError || !listing) return;

        const { data: agent, error: agentError } = await supabase
          .from('users')
          .select('id, full_name')
          .eq('id', listing.owner_id)
          .single();

        if (agentError || !agent) return;

        if (!isMounted) return;

        setAgentId(agent.id);
        setAgentName(agent.full_name);
      } catch (error) {
        console.error('Error loading agent info for booking:', error);
      }
    };

    loadAgentInfo();

    return () => {
      isMounted = false;
    };
  }, [bookingId]);

  const reservationFee = paywall?.reservationFee ?? DEFAULT_RESERVATION_FEE;
  const paymentPhone = paywall?.paymentPhone ?? SUPPORT_PHONE_FALLBACK;

  // For now, disable direct mobile money (Lenco) paywall methods and rely only on
  // the "Upload Payment Proof" flow. This keeps the paywall data but hides
  // MTN/Airtel pay options.
  const acceptedMethods: typeof METHOD_OPTIONS = useMemo(() => {
    return [];
  }, [paywall]);

  useEffect(() => {
    if (!selectedMethod && acceptedMethods.length > 0) {
      setSelectedMethod(acceptedMethods[0].id);
    } else if (
      selectedMethod &&
      !acceptedMethods.some((option) => option.id === selectedMethod)
    ) {
      setSelectedMethod(acceptedMethods[0]?.id ?? null);
    }
  }, [acceptedMethods, selectedMethod]);

  if (paywallLoading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.background }]}>
        <AnimatedLoader message="Loading payment details..." />
      </View>
    );
  }

  if (paywallError) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.background }]}>
        <Text style={[styles.errorTitle, { color: colors.error }]}>Something went wrong</Text>
        <Text style={[styles.errorMessage, { color: theme.textSecondary }]}>{paywallError}</Text>
        <Button
          title="Retry"
          onPress={() => {
            setPaywallError(null);
            setPaywall(null);
            setSelectedMethod(null);
            setReloadKey((key) => key + 1);
          }}
        />
      </View>
    );
  }

  const handlePayment = async () => {
    if (!selectedMethod) {
      Alert.alert('Error', 'Please select a payment method');
      return;
    }

    if (!phoneNumber || phoneNumber.length < 10) {
      Alert.alert('Error', 'Please enter a valid phone number');
      return;
    }

    setLoading(true);
    try {
      // Generate payment reference
      const reference = lencoService.generateReference(bookingId);
      setPaymentReference(reference);

      // Initiate payment based on selected method
      let paymentResponse;
      if (selectedMethod === 'mtn_money') {
        paymentResponse = await lencoService.initiateMTNPayment(
          reservationFee,
          phoneNumber,
          reference,
          user?.full_name || 'Student',
          user?.email || ''
        );
      } else {
        paymentResponse = await lencoService.initiateAirtelPayment(
          reservationFee,
          phoneNumber,
          reference,
          user?.full_name || 'Student',
          user?.email || ''
        );
      }

      if (paymentResponse.success) {
        // Update booking with payment reference
        const { error: updateError } = await supabase
          .from('bookings')
          .update({
            payment_reference: reference,
            payment_method: selectedMethod,
          })
          .eq('id', bookingId);

        if (updateError) throw updateError;

        Alert.alert(
          'Payment Initiated',
          `A payment request has been sent to your ${selectedMethod === 'mtn_money' ? 'MTN' : 'Airtel'} Money account. Please check your phone and approve the transaction.`,
          [
            {
              text: 'Verify Payment',
              onPress: () => verifyPayment(reference),
            },
          ]
        );
      } else {
        Alert.alert('Payment Failed', paymentResponse.message || 'Failed to initiate payment');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to process payment');
    } finally {
      setLoading(false);
    }
  };

  const verifyPayment = async (reference: string) => {
    setVerifying(true);
    try {
      const verification = await lencoService.verifyPayment(reference);

      if (verification.status === 'success') {
        // Update booking payment status
        const { error: updateError } = await supabase
          .from('bookings')
          .update({
            payment_status: 'paid',
            paid_at: new Date().toISOString(),
          })
          .eq('id', bookingId);

        if (updateError) throw updateError;

        if (agentId) {
          Alert.alert(
            'Payment Successful! 🎉',
            `Your reservation fee of K${reservationFee} has been paid successfully. The property owner will confirm your booking shortly.`,
            [
              {
                text: 'Rate Agent',
                onPress: () =>
                  navigation.navigate('RateSeller', {
                    sellerId: agentId,
                    sellerName: agentName || 'Agent',
                    bookingId,
                  }),
              },
              {
                text: 'View Bookings',
                onPress: () => navigation.navigate('Bookings'),
              },
            ]
          );
        } else {
          Alert.alert(
            'Payment Successful! 🎉',
            `Your reservation fee of K${reservationFee} has been paid successfully. The property owner will confirm your booking shortly.`,
            [
              {
                text: 'View Bookings',
                onPress: () => navigation.navigate('Bookings'),
              },
            ]
          );
        }
      } else if (verification.status === 'pending') {
        Alert.alert(
          'Payment Pending',
          'Your payment is still being processed. Please wait a moment and try verifying again.',
          [
            {
              text: 'Verify Again',
              onPress: () => verifyPayment(reference),
            },
            { text: 'Cancel', style: 'cancel' },
          ]
        );
      } else {
        Alert.alert('Payment Failed', verification.message || 'Payment verification failed');
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to verify payment');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      
      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Payment</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView style={[styles.content, { backgroundColor: theme.background }]} showsVerticalScrollIndicator={false}>
        {/* Payment Info Card */}
        <View style={[styles.infoCard, { backgroundColor: theme.card, shadowColor: theme.shadowColor }]}>
          <View style={styles.infoHeader}>
            <Ionicons name="home" size={24} color={colors.primary} />
            <Text style={[styles.infoTitle, { color: theme.text }]}>Reservation Fee</Text>
          </View>
          <Text style={[styles.propertyName, { color: theme.textSecondary }]}>{listingTitle}</Text>
          <View style={[styles.divider, { backgroundColor: theme.divider }]} />
          <View style={styles.priceRow}>
            <Text style={[styles.priceLabel, { color: theme.text }]}>Reservation Fee:</Text>
          <Text style={[styles.priceValue, { color: theme.linkColor }]}>K{reservationFee}</Text>
          </View>
          <Text style={[styles.noteText, { color: theme.textSecondary }]}>
            This fee secures your booking. Pay within 3 days or your reservation will be cancelled.
          </Text>
        </View>

        {/* Support Contact */}
        <View style={[styles.supportCard, { backgroundColor: theme.highlightColor }]}>
          <Ionicons name="call" size={20} color={colors.primary} />
          <View style={styles.supportText}>
            <Text style={[styles.supportLabel, { color: theme.textSecondary }]}>Need help?</Text>
          <Text style={[styles.supportPhone, { color: theme.linkColor }]}>{paymentPhone || SUPPORT_PHONE_FALLBACK}</Text>
          </View>
        </View>

        {/* Payment Method Selection */}
        <Text style={[styles.sectionTitle, { color: theme.text }]}>Select Payment Method</Text>
        
        {acceptedMethods.map((option) => (
          <TouchableOpacity
            key={option.id}
            style={[
              styles.methodCard,
              selectedMethod === option.id && styles.methodCardSelected,
              {
                backgroundColor: selectedMethod === option.id ? theme.highlightColor : theme.card,
                borderColor: selectedMethod === option.id ? colors.primary : theme.border,
              },
            ]}
            onPress={() => setSelectedMethod(option.id)}
            activeOpacity={0.85}
          >
            <View style={styles.methodIcon}>
              <Ionicons
                name="phone-portrait"
                size={32}
                color={selectedMethod === option.id ? colors.primary : colors.gray}
              />
            </View>
            <View style={styles.methodInfo}>
              <Text style={[styles.methodName, { color: theme.text }]}>{option.label}</Text>
              <Text style={[styles.methodDesc, { color: theme.textSecondary }]}>{option.description}</Text>
            </View>
            {selectedMethod === option.id && (
              <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
            )}
          </TouchableOpacity>
        ))}

        {/* Alternative Payment Method */}
        <View style={styles.dividerContainer}>
          <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
          <Text style={[styles.dividerText, { color: theme.textSecondary }]}>OR</Text>
          <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
        </View>

        <TouchableOpacity
          style={[styles.alternativeButton, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={() =>
            navigation.navigate('PaymentScreenshot', {
              referenceType: 'booking',
              referenceId: bookingId,
              amount: reservationFee,
              title: `Reservation Fee - ${listingTitle}`,
              paywall: paywall || undefined,
              agentId,
              agentName,
            })
          }
        >
          <Ionicons name="camera" size={24} color={colors.primary} />
          <View style={styles.alternativeInfo}>
            <Text style={[styles.alternativeName, { color: theme.text }]}>Upload Payment Proof</Text>
            <Text style={[styles.alternativeDesc, { color: theme.textSecondary }]}>
              Pay via mobile money and upload screenshot
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={24} color={theme.textSecondary} />
        </TouchableOpacity>

        {/* Phone Number Input */}
        {selectedMethod && (
          <View style={styles.inputContainer}>
            <Text style={[styles.inputLabel, { color: theme.text }]}>Phone Number</Text>
            <TextInput
              style={[styles.input, { backgroundColor: theme.inputBackground, borderColor: theme.border, color: theme.text }]}
              placeholder="e.g., 0977123456"
              placeholderTextColor={theme.placeholderText}
              value={phoneNumber}
              onChangeText={setPhoneNumber}
              keyboardType="phone-pad"
              maxLength={10}
            />
            <Text style={[styles.inputHint, { color: theme.textSecondary }]}>
              Enter your {selectedMethod === 'mtn_money' ? 'MTN' : 'Airtel'} Money number
            </Text>
          </View>
        )}

        {/* Payment Instructions */}
        {selectedMethod && (
          <View style={[styles.instructionsCard, { backgroundColor: theme.card }]}
          >
            <Text style={[styles.instructionsTitle, { color: theme.text }]}>Payment Instructions:</Text>
            <Text style={[styles.instructionStep, { color: theme.textSecondary }]}>1. Click "Pay Now" below</Text>
            <Text style={[styles.instructionStep, { color: theme.textSecondary }]}>
              2. You'll receive a payment prompt on your phone
            </Text>
            <Text style={[styles.instructionStep, { color: theme.textSecondary }]}>3. Enter your PIN to confirm</Text>
            <Text style={[styles.instructionStep, { color: theme.textSecondary }]}>4. Click "Verify Payment" to complete</Text>
          </View>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* Payment Button */}
      {selectedMethod && (
        <View style={[styles.footer, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
          <Button
            title={loading ? 'Processing...' : `Pay K${reservationFee} Now`}
            onPress={handlePayment}
            loading={loading}
            disabled={loading || verifying}
            style={styles.payButton}
          />
          {paymentReference && (
            <TouchableOpacity
              style={styles.verifyButton}
              onPress={() => verifyPayment(paymentReference)}
              disabled={verifying}
            >
              {verifying ? (
                <AnimatedLoader
                  size={28}
                  variant="inline"
                  icon="checkmark-circle-outline"
                  message=""
                />
              ) : (
                <>
                  <Ionicons name="checkmark-done" size={20} color={colors.primary} />
                  <Text style={[styles.verifyButtonText, { color: theme.linkColor }]}>Verify Payment</Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.backgroundGray,
  },
  loadingText: {
    marginTop: spacing.md,
    fontSize: 16,
    color: colors.gray,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.error,
    marginBottom: spacing.sm,
  },
  errorMessage: {
    fontSize: 14,
    color: colors.darkGray,
    marginBottom: spacing.lg,
    textAlign: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  backButton: {
    padding: spacing.xs,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.black,
  },
  content: {
    flex: 1,
    padding: spacing.lg,
  },
  infoCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.lg,
    marginBottom: spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  infoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.black,
    marginLeft: spacing.sm,
  },
  propertyName: {
    fontSize: 14,
    color: colors.gray,
    marginBottom: spacing.md,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderGray,
    marginVertical: spacing.md,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  priceLabel: {
    fontSize: 16,
    color: colors.black,
    fontWeight: '500',
  },
  priceValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.primary,
  },
  noteText: {
    fontSize: 12,
    color: colors.gray,
    fontStyle: 'italic',
    marginTop: spacing.sm,
  },
  supportCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E3F2FD',
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  supportText: {
    marginLeft: spacing.sm,
  },
  supportLabel: {
    fontSize: 12,
    color: colors.gray,
  },
  supportPhone: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.black,
    marginBottom: spacing.md,
  },
  methodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 2,
    borderColor: colors.borderGray,
  },
  methodCardSelected: {
    borderColor: colors.primary,
    backgroundColor: '#E3F2FD',
  },
  methodIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.backgroundGray,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  methodInfo: {
    flex: 1,
  },
  methodName: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.black,
    marginBottom: 4,
  },
  methodDesc: {
    fontSize: 12,
    color: colors.gray,
  },
  inputContainer: {
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.black,
    marginBottom: spacing.xs,
  },
  input: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    fontSize: 16,
    borderWidth: 1,
    borderColor: colors.borderGray,
  },
  inputHint: {
    fontSize: 12,
    color: colors.gray,
    marginTop: spacing.xs,
  },
  instructionsCard: {
    backgroundColor: '#E8F5E9',
    borderRadius: 12,
    padding: spacing.md,
    marginTop: spacing.md,
  },
  instructionsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.black,
    marginBottom: spacing.sm,
  },
  instructionStep: {
    fontSize: 13,
    color: colors.darkGray,
    marginBottom: spacing.xs,
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.lg,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.borderGray,
  },
  dividerText: {
    marginHorizontal: spacing.md,
    fontSize: typography.sm,
    color: colors.gray,
    fontWeight: typography.semibold,
  },
  alternativeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderGray,
  },
  alternativeInfo: {
    flex: 1,
    marginLeft: spacing.md,
  },
  alternativeName: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  alternativeDesc: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  footer: {
    padding: spacing.lg,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
  },
  payButton: {
    marginBottom: spacing.sm,
  },
  verifyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  verifyButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.primary,
    marginLeft: spacing.xs,
  },
  shadow: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
});
