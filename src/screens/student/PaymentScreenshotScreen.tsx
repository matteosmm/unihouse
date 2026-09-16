import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { uploadPaymentScreenshot } from '../../services/paymentScreenshotService';
import { Button } from '../../components/Button';
import { colors, typography, spacing } from '../../theme';
import {
  DEFAULT_ACCEPTED_METHODS,
  DEFAULT_INSTRUCTIONS,
  FALLBACK_PAYMENT_PHONE,
  resolvePaywallForBooking,
  ResolvedPaywallSettings,
} from '../../services/agentPaywallService';

export const PaymentScreenshotScreen = ({ route, navigation }: any) => {
  const {
    referenceType,
    referenceId,
    amount,
    title,
    paywall,
    agentId,
    agentName,
  } = route.params;

  const { theme, isDarkMode } = useTheme();
  const { user } = useAuth();
  const [screenshotUri, setScreenshotUri] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [loading, setLoading] = useState(false);
  const [resolvedPaywall, setResolvedPaywall] = useState<ResolvedPaywallSettings | null>(null);

  useEffect(() => {
    let isMounted = true;

    const loadResolvedPaywall = async () => {
      // Only try to resolve from bookings; marketplace/home_ad flows
      // currently use the global admin/default payment details.
      if (referenceType !== 'booking') {
        return;
      }

      // If we already have an agent-provided paywall from the parent screen,
      // don't override it here.
      if (paywall?.source === 'agent') {
        return;
      }

      try {
        const resolved = await resolvePaywallForBooking(referenceId);
        if (!isMounted) return;
        if (resolved) {
          setResolvedPaywall(resolved);
        }
      } catch (error) {
        console.error('Error resolving paywall in PaymentScreenshotScreen:', error);
      }
    };

    void loadResolvedPaywall();

    return () => {
      isMounted = false;
    };
  }, [referenceType, referenceId, paywall?.source]);

  const effectivePaywall = (resolvedPaywall ?? paywall) as
    | (ResolvedPaywallSettings & { source?: 'agent' | 'admin_default' })
    | undefined;

  const paymentPhone: string = effectivePaywall?.paymentPhone ?? FALLBACK_PAYMENT_PHONE;
  const acceptedMethods: string[] = effectivePaywall?.acceptedMethods?.length
    ? effectivePaywall.acceptedMethods
    : DEFAULT_ACCEPTED_METHODS;
  const providedByLabel =
    effectivePaywall?.source === 'agent'
      ? 'Payment details provided by the listing BH Assistance'
      : 'Default UniHouse admin payment details';

  const acceptedMethodsDisplay = useMemo(() => {
    if (acceptedMethods.length === 0) return 'mobile money';
    if (acceptedMethods.length === 1) return acceptedMethods[0];
    const head = acceptedMethods.slice(0, -1).join(', ');
    const tail = acceptedMethods[acceptedMethods.length - 1];
    return `${head} or ${tail}`;
  }, [acceptedMethods]);

  const instructionText = (effectivePaywall?.instructions ?? DEFAULT_INSTRUCTIONS).trim();
  const extraInstructionLines = useMemo(() => {
    if (!instructionText || instructionText === DEFAULT_INSTRUCTIONS) return [] as string[];
    return instructionText.split('\n').map((line) => line.trim()).filter(Boolean);
  }, [instructionText]);

  const handleCopyPhone = async () => {
    try {
      await Clipboard.setStringAsync(paymentPhone);
      Alert.alert('Copied', 'Payment number copied to clipboard');
    } catch (error) {
      console.error('Error copying phone number to clipboard:', error);
      Alert.alert('Error', 'Failed to copy phone number');
    }
  };

  const pickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        quality: 1,
      });

      if (!result.canceled && result.assets[0]) {
        setScreenshotUri(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Failed to pick image');
    }
  };

  const handleSubmit = async () => {
    if (!screenshotUri) {
      Alert.alert('Error', 'Please select a payment screenshot');
      return;
    }

    if (!user) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }

    setLoading(true);

    try {
      const result = await uploadPaymentScreenshot(
        user.id,
        referenceType,
        referenceId,
        amount,
        screenshotUri,
        paymentMethod || undefined,
        transactionId || undefined
      );

      if (result) {
        if (referenceType === 'booking' && agentId) {
          Alert.alert(
            'Success',
            'Payment proof submitted successfully! An admin will verify it shortly.',
            [
              {
                text: 'Rate BH Assistance',
                onPress: () =>
                  navigation.navigate('RateSeller', {
                    sellerId: agentId,
                    sellerName: agentName || 'Agent',
                    bookingId: referenceId,
                  }),
              },
              {
                text: 'Close',
                style: 'cancel',
                onPress: () => navigation.goBack(),
              },
            ]
          );
        } else {
          Alert.alert(
            'Success',
            'Payment proof submitted successfully! An admin will verify it shortly.',
            [
              {
                text: 'OK',
                onPress: () => navigation.goBack(),
              },
            ]
          );
        }
      } else {
        Alert.alert('Error', 'Failed to submit payment proof');
      }
    } catch (error) {
      console.error('Error submitting payment screenshot:', error);
      Alert.alert('Error', 'Failed to submit payment proof');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      {/* Header */}
      <View style={[styles.header, { backgroundColor: theme.background }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Upload Payment Proof</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView style={styles.content}>
        {/* Info Card */}
        <View style={[styles.infoCard, { backgroundColor: theme.card }]}>
          <View style={styles.infoRow}>
            <Ionicons name="information-circle" size={24} color={colors.primary} />
            <View style={styles.infoText}>
              <Text style={[styles.infoTitle, { color: theme.text }]}>Payment Details</Text>
              <Text style={[styles.infoDescription, { color: theme.textSecondary }]}>
                {title || 'Payment'}
              </Text>
            </View>
          </View>
          <View style={styles.amountContainer}>
            <Text style={[styles.amountLabel, { color: theme.textSecondary }]}>Amount:</Text>
            <Text style={[styles.amount, { color: theme.linkColor }]}>K{amount}</Text>
          </View>
        </View>

        {/* Payment Number */}
        <View style={[styles.paymentNumberCard, { backgroundColor: colors.primary + '15', borderColor: colors.primary }]}>
          <View style={styles.paymentNumberHeader}>
            <Ionicons name="call" size={24} color={colors.primary} />
            <Text style={[styles.paymentNumberTitle, { color: theme.linkColor }]}>
              Send Money To:
            </Text>
          </View>
          <TouchableOpacity 
            style={styles.phoneNumberContainer}
            onPress={handleCopyPhone}
            onLongPress={() => Alert.alert('Phone Number', paymentPhone)}
          >
            <Text style={[styles.phoneNumber, { color: theme.linkColor }]}>{paymentPhone}</Text>
            <Ionicons name="copy-outline" size={20} color={colors.primary} />
          </TouchableOpacity>
          <Text style={[styles.paymentNumberHint, { color: theme.textSecondary }]}> 
            Accepted methods: {acceptedMethodsDisplay}
          </Text>
          <Text style={[styles.sourceLabel, { color: theme.textSecondary }]}>{providedByLabel}</Text>
        </View>

        {/* Instructions */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Instructions</Text>
          <View style={styles.instructionsList}>
            <View style={styles.instructionItem}>
              <View style={styles.stepNumberSmall}>
                <Text style={styles.stepNumberTextSmall}>1</Text>
              </View>
              <Text style={[styles.instructionText, { color: theme.textSecondary }]}> 
                Send K{amount} to <Text style={{ fontWeight: typography.bold, color: theme.linkColor }}>{paymentPhone}</Text> via {acceptedMethodsDisplay}
              </Text>
            </View>
            <View style={styles.instructionItem}>
              <View style={styles.stepNumberSmall}>
                <Text style={styles.stepNumberTextSmall}>2</Text>
              </View>
              <Text style={[styles.instructionText, { color: theme.textSecondary }]}>
                Take a screenshot of the payment confirmation message
              </Text>
            </View>
            <View style={styles.instructionItem}>
              <View style={styles.stepNumberSmall}>
                <Text style={styles.stepNumberTextSmall}>3</Text>
              </View>
              <Text style={[styles.instructionText, { color: theme.textSecondary }]}>
                Upload the screenshot below and submit
              </Text>
            </View>
            <View style={styles.instructionItem}>
              <View style={styles.stepNumberSmall}>
                <Text style={styles.stepNumberTextSmall}>4</Text>
              </View>
              <Text style={[styles.instructionText, { color: theme.textSecondary }]}> 
                Admin will verify and approve within 24 hours
              </Text>
            </View>
            {extraInstructionLines.length > 0 && (
              <View style={styles.customInstructionBlock}>
                {extraInstructionLines.map((line, idx) => (
                  <Text
                    key={`${line}-${idx}`}
                    style={[styles.customInstructionText, { color: theme.textSecondary }]}
                  >
                    {line}
                  </Text>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* Screenshot Upload */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Payment Screenshot</Text>
          
          {screenshotUri ? (
            <View style={styles.imagePreview}>
              <Image source={{ uri: screenshotUri }} style={styles.previewImage} />
              <TouchableOpacity
                style={styles.removeButton}
                onPress={() => setScreenshotUri(null)}
              >
                <Ionicons name="close-circle" size={32} color={colors.error} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              style={[styles.uploadButton, { backgroundColor: theme.card }]}
              onPress={pickImage}
            >
              <Ionicons name="cloud-upload" size={48} color={colors.primary} />
              <Text style={[styles.uploadText, { color: theme.text }]}>
                Tap to select screenshot
              </Text>
              <Text style={[styles.uploadHint, { color: theme.textSecondary }]}>
                PNG, JPG up to 5MB
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Payment Method */}
        <View style={styles.section}>
          <Text style={[styles.label, { color: theme.text }]}>Payment Method (Optional)</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.card, color: theme.text }]}
            placeholder="e.g., MTN Money, Airtel Money"
            placeholderTextColor={theme.textSecondary}
            value={paymentMethod}
            onChangeText={setPaymentMethod}
          />
        </View>

        {/* Transaction ID */}
        <View style={styles.section}>
          <Text style={[styles.label, { color: theme.text }]}>Transaction ID (Optional)</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.card, color: theme.text }]}
            placeholder="Enter transaction reference"
            placeholderTextColor={theme.textSecondary}
            value={transactionId}
            onChangeText={setTransactionId}
          />
        </View>

        {/* Submit Button */}
        <Button
          title="Submit Payment Proof"
          onPress={handleSubmit}
          loading={loading}
          disabled={!screenshotUri}
          style={styles.submitButton}
        />

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  headerTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
  },
  content: {
    flex: 1,
    padding: spacing.lg,
  },
  infoCard: {
    padding: spacing.lg,
    borderRadius: 12,
    marginBottom: spacing.xl,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  infoText: {
    flex: 1,
    marginLeft: spacing.md,
  },
  infoTitle: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    marginBottom: spacing.xs,
  },
  infoDescription: {
    fontSize: typography.sm,
  },
  amountContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
  },
  amountLabel: {
    fontSize: typography.base,
  },
  amount: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    marginBottom: spacing.md,
  },
  instructionsList: {
    gap: spacing.md,
  },
  instructionItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  instructionText: {
    flex: 1,
    fontSize: typography.base,
    lineHeight: 22,
  },
  uploadButton: {
    height: 200,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadText: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    marginTop: spacing.md,
  },
  uploadHint: {
    fontSize: typography.sm,
    marginTop: spacing.xs,
  },
  imagePreview: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: 300,
    borderRadius: 12,
  },
  removeButton: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    backgroundColor: colors.white,
    borderRadius: 16,
  },
  label: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    marginBottom: spacing.sm,
  },
  input: {
    borderRadius: 12,
    padding: spacing.md,
    fontSize: typography.base,
    borderWidth: 1,
    borderColor: colors.borderGray,
  },
  submitButton: {
    marginTop: spacing.lg,
  },
  paymentNumberCard: {
    padding: spacing.lg,
    borderRadius: 16,
    borderWidth: 2,
    marginBottom: spacing.xl,
  },
  paymentNumberHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  paymentNumberTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
  },
  phoneNumberContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.sm,
  },
  phoneNumber: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.primary,
    letterSpacing: 1,
  },
  paymentNumberHint: {
    fontSize: typography.sm,
    textAlign: 'center',
  },
  stepNumberSmall: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberTextSmall: {
    fontSize: typography.sm,
    fontWeight: typography.bold,
    color: colors.white,
  },
});
