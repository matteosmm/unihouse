import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Modal,
  TextInput,
  Image,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { colors, gradients, spacing, typography } from '../../theme';
import { AgentScreenLayout } from '../../components/agent/AgentScreenLayout';
import { useNavigation } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { AnimatedLoader } from '../../components/AnimatedLoader';
import { Button } from '../../components/Button';
import {
  fetchAgentInvoices,
  fetchAgentPayments,
  fetchAgentStudentPayments,
  submitAgentPayment,
} from '../../services/agentBillingService';
import {
  AgentStudentPayment,
  AgentSubscriptionInvoice,
  AgentSubscriptionPayment,
} from '../../types';

type PlanOption = 'weekly' | 'monthly';
type WeeklyTier = 'standard' | 'premium';

const PLAN_OPTIONS: PlanOption[] = ['weekly', 'monthly'];

const PAYMENT_STATUS_META: Record<
  NonNullable<AgentSubscriptionPayment['status']>,
  { label: string; background: string; color: string }
> = {
  pending: {
    label: 'Pending review',
    background: 'rgba(249, 115, 22, 0.15)',
    color: '#EA580C',
  },
  verified: {
    label: 'Verified',
    background: 'rgba(16, 185, 129, 0.15)',
    color: '#047857',
  },
  rejected: {
    label: 'Rejected',
    background: 'rgba(239, 68, 68, 0.12)',
    color: '#B91C1C',
  },
};

const INVOICE_STATUS_META: Record<
  NonNullable<AgentSubscriptionInvoice['status']>,
  { label: string; background: string; color: string }
> = {
  due: {
    label: 'Payment due',
    background: 'rgba(239, 68, 68, 0.12)',
    color: '#B91C1C',
  },
  paid: {
    label: 'Paid',
    background: 'rgba(16, 185, 129, 0.15)',
    color: '#047857',
  },
  forgiven: {
    label: 'Forgiven',
    background: 'rgba(59, 130, 246, 0.12)',
    color: '#1D4ED8',
  },
  void: {
    label: 'Voided',
    background: 'rgba(148, 163, 184, 0.12)',
    color: '#475569',
  },
  cancelled: {
    label: 'Cancelled',
    background: 'rgba(148, 163, 184, 0.12)',
    color: '#475569',
  },
};

const formatCurrency = (value?: number | null): string => {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat('en-ZM', {
    style: 'currency',
    currency: 'ZMW',
    minimumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
};

const formatDate = (isoDate?: string | null): string => {
  if (!isoDate) return '—';

  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleDateString('en-ZM', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

export const AgentBillingScreen = () => {
  const { user } = useAuth();
  const navigation = useNavigation();

  const subscriptionStatus = user?.agent_subscription_status ?? 'inactive';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);

  const [invoices, setInvoices] = useState<AgentSubscriptionInvoice[]>([]);
  const [payments, setPayments] = useState<AgentSubscriptionPayment[]>([]);
  const [studentPayments, setStudentPayments] = useState<AgentStudentPayment[]>([]);

  const [submitModalVisible, setSubmitModalVisible] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<AgentSubscriptionInvoice | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [planInput, setPlanInput] = useState<PlanOption>('weekly');
  const [weeklyTier, setWeeklyTier] = useState<WeeklyTier>('standard');
  const [referenceInput, setReferenceInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [proofUri, setProofUri] = useState<string | null>(null);
  const [submittingPayment, setSubmittingPayment] = useState(false);

  // First-time popup state
  const [showFirstTimePopup, setShowFirstTimePopup] = useState(false);

  const statusCard = useMemo(() => {
    switch (subscriptionStatus) {
      case 'trial':
        return {
          label: 'Free Trial',
          gradient: gradients.sunrise,
          icon: 'sparkles',
          message: 'Enjoy premium agent tools during your free trial.',
        };
      case 'active':
        return {
          label: 'Active',
          gradient: gradients.emerald,
          icon: 'checkmark-circle',
          message: user?.agent_subscription_renew_at
            ? `Renews on ${new Date(user.agent_subscription_renew_at).toLocaleDateString()}`
            : 'Your agent tools are fully unlocked.',
        };
      case 'past_due':
        return {
          label: 'Past Due',
          gradient: gradients.sunset,
          icon: 'alert',
          message: 'Settle payment to restore access to restricted tools.',
        };
      case 'inactive':
      default:
        return {
          label: 'Inactive',
          gradient: gradients.primary,
          icon: 'pause',
          message: 'Activate a plan to unlock listing, marketplace, and booking tools.',
        };
    }
  }, [subscriptionStatus, user?.agent_subscription_renew_at, user?.agent_trial_ends_at]);

  const planLabel = user?.agent_subscription_plan ? user.agent_subscription_plan.toUpperCase() : 'WEEKLY';

  const latestPayment = useMemo(() => payments[0] ?? null, [payments]);

  const nextDueInvoice = useMemo(
    () => invoices.find((invoice) => invoice.status === 'due') ?? null,
    [invoices]
  );

  const totalDue = useMemo(
    () =>
      invoices
        .filter((invoice) => invoice.status === 'due')
        .reduce((sum, invoice) => sum + Number(invoice.amount ?? 0), 0),
    [invoices]
  );

  const totalStudentIncome = useMemo(
    () => studentPayments.reduce((sum, payment) => sum + Number(payment.reservation_fee ?? 0), 0),
    [studentPayments]
  );

  const loadBillingData = useCallback(async () => {
    if (!user?.id) return;

    try {
      setBillingError(null);
      const [invoiceData, paymentData, studentPaymentData] = await Promise.all([
        fetchAgentInvoices(user.id),
        fetchAgentPayments(user.id),
        fetchAgentStudentPayments(user.id),
      ]);

      setInvoices(invoiceData);
      setPayments(paymentData);
      setStudentPayments(studentPaymentData);
    } catch (error: any) {
      console.error('Failed to load agent billing data', error);
      setBillingError(error?.message ?? 'Please try again later.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadBillingData();
  }, [loadBillingData]);

  useEffect(() => {
    const checkFirstTimeBilling = async () => {
      try {
        const hasSeenBillingPopup = await AsyncStorage.getItem('hasSeenBillingPopup');
        if (!hasSeenBillingPopup) {
          setShowFirstTimePopup(true);
        }
      } catch (error) {
        console.error('Error checking first-time billing user:', error);
      }
    };

    checkFirstTimeBilling();
  }, []);

  const handleDismissFirstTimePopup = async () => {
    try {
      await AsyncStorage.setItem('hasSeenBillingPopup', 'true');
      setShowFirstTimePopup(false);
    } catch (error) {
      console.error('Error saving billing popup preference:', error);
      setShowFirstTimePopup(false);
    }
  };

  const handleRefresh = useCallback(() => {
    if (!user?.id) return;
    setRefreshing(true);
    void loadBillingData();
  }, [user?.id, loadBillingData]);

  const resetPaymentForm = useCallback(() => {
    setAmountInput('');
    setPlanInput((user?.agent_subscription_plan as PlanOption) ?? 'weekly');
    setWeeklyTier('standard');
    setReferenceInput('');
    setNotesInput('');
    setProofUri(null);
  }, [user?.agent_subscription_plan]);

  const openSubmitModal = useCallback(
    (invoice?: AgentSubscriptionInvoice | null) => {
      if (!user?.id) {
        Alert.alert('Unavailable', 'You must be signed in to submit a payment proof.');
        return;
      }

      if (invoice) {
        setSelectedInvoice(invoice);
        setAmountInput(String(invoice.amount ?? ''));
        setPlanInput(invoice.plan);
        if (invoice.plan === 'weekly') {
          const numericAmount = Number(invoice.amount ?? 0);
          setWeeklyTier(numericAmount >= 25 ? 'premium' : 'standard');
        }
      } else {
        setSelectedInvoice(null);
        setPlanInput((user?.agent_subscription_plan as PlanOption) ?? 'weekly');
        setAmountInput('');
        setWeeklyTier('standard');
      }

      setSubmitModalVisible(true);
    },
    [user?.id, user?.agent_subscription_plan]
  );

  const closeSubmitModal = useCallback(() => {
    if (submittingPayment) return;
    setSubmitModalVisible(false);
    setSelectedInvoice(null);
    resetPaymentForm();
  }, [resetPaymentForm, submittingPayment]);

  const handlePickProof = useCallback(async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'Please grant photo access to upload your receipt.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });

    if (!result.canceled && result.assets?.[0]?.uri) {
      setProofUri(result.assets[0].uri);
    }
  }, []);

  const handleSubmitPayment = useCallback(async () => {
    if (!user?.id) {
      Alert.alert('Unavailable', 'You must be signed in to submit a payment proof.');
      return;
    }

    const isWeeklyPlan = planInput === 'weekly';
    const weeklyTierAmount = weeklyTier === 'premium' ? 25 : 20;
    const parsedAmount = Number(amountInput);
    if (!isWeeklyPlan) {
      if (!amountInput || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
        Alert.alert('Invalid amount', 'Enter a valid payment amount.');
        return;
      }
    }

    if (!proofUri) {
      Alert.alert('Proof required', 'Attach a payment screenshot so we can verify your payment.');
      return;
    }

    try {
      setSubmittingPayment(true);
      const amountToSend = isWeeklyPlan ? weeklyTierAmount : parsedAmount;
      const tierNote = isWeeklyPlan
        ? weeklyTier === 'premium'
          ? 'Weekly premium (K25) – unlocks advertising tools'
          : 'Weekly standard (K20)'
        : null;
      const composedNotes = [notesInput.trim() || null, tierNote]
        .filter(Boolean)
        .join(' • ');

      await submitAgentPayment(user.id, {
        invoiceId: selectedInvoice?.id ?? null,
        plan: planInput,
        amount: amountToSend,
        reference: referenceInput.trim() || null,
        notes: composedNotes || null,
        proofUri,
      });

      Alert.alert('Submitted', 'Your payment proof has been sent for verification.');
      closeSubmitModal();
      setRefreshing(true);
      void loadBillingData();
    } catch (error: any) {
      console.error('Failed to submit agent payment', error);
      Alert.alert('Submission failed', error?.message ?? 'Please try again later.');
    } finally {
      setSubmittingPayment(false);
    }
  }, [
    amountInput,
    closeSubmitModal,
    loadBillingData,
    notesInput,
    weeklyTier,
    planInput,
    proofUri,
    referenceInput,
    selectedInvoice?.id,
    user?.id,
  ]);

  return (
    <AgentScreenLayout backgroundColor={colors.surface}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={styles.headerTextGroup}>
            <Text style={styles.headerTitle}>Billing & Subscription</Text>
            <Text style={styles.headerSubtitle}>Manage your agent plan and payments</Text>
          </View>
          <View style={styles.badge}>
            <Ionicons name="card" size={18} color={colors.primaryDark} />
            <Text style={styles.badgeText}>Plan {planLabel}</Text>
          </View>
        </View>
      </LinearGradient>

      {loading && !refreshing ? (
        <View style={styles.loadingStateContainer}>
          <AnimatedLoader message="Loading billing overview..." />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />
          }
          showsVerticalScrollIndicator={false}
        >
          <LinearGradient colors={statusCard.gradient} style={styles.statusCard}>
            <View style={styles.statusHeader}>
              <View style={styles.statusIconWrapper}>
                <Ionicons name={statusCard.icon as any} size={24} color={colors.white} />
              </View>
              <Text style={styles.statusLabel}>{statusCard.label}</Text>
            </View>
            <Text style={styles.statusMessage}>{statusCard.message}</Text>
          </LinearGradient>

          {billingError && (
            <View style={styles.errorCard}>
              <View style={styles.errorIconWrapper}>
                <Ionicons name="warning" size={20} color={colors.error} />
              </View>
              <View style={styles.errorTextGroup}>
                <Text style={styles.errorTitle}>Unable to refresh billing data</Text>
                <Text style={styles.errorMessage}>{billingError}</Text>
              </View>
              <TouchableOpacity
                style={styles.errorRetryButton}
                onPress={() => {
                  void loadBillingData();
                }}
                activeOpacity={0.85}
              >
                <Ionicons name="refresh" size={20} color={colors.primaryDark} />
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Billing overview</Text>
            <View style={styles.summaryGrid}>
              <View style={styles.summaryCard}>
                <Text style={styles.summaryLabel}>Outstanding balance</Text>
                <Text style={styles.summaryValue}>{formatCurrency(totalDue)}</Text>
                <Text style={styles.summaryMeta}>
                  {nextDueInvoice
                    ? `Next invoice due ${formatDate(nextDueInvoice.due_at)}`
                    : 'No unpaid invoices right now'}
                </Text>
              </View>

              <View style={styles.summaryCard}>
                <Text style={styles.summaryLabel}>Student payments received</Text>
                <Text style={styles.summaryValue}>{formatCurrency(totalStudentIncome)}</Text>
                <Text style={styles.summaryMeta}>
                  {studentPayments.length > 0
                    ? `${studentPayments.length} booking ${studentPayments.length === 1 ? 'payment' : 'payments'} recorded`
                    : 'No confirmed booking payments yet'}
                </Text>
              </View>

              {latestPayment && (
                <View style={styles.summaryCard}>
                  <Text style={styles.summaryLabel}>Last proof submitted</Text>
                  <Text style={styles.summaryValue}>{formatCurrency(latestPayment.amount)}</Text>
                  <View style={[styles.statusPill, { backgroundColor: PAYMENT_STATUS_META[latestPayment.status].background }]}>
                    <Text style={[styles.statusPillText, { color: PAYMENT_STATUS_META[latestPayment.status].color }]}>
                      {PAYMENT_STATUS_META[latestPayment.status].label}
                    </Text>
                  </View>
                  <Text style={styles.summaryMeta}>
                    {`${formatDate(latestPayment.submitted_at)} • ${latestPayment.plan ? latestPayment.plan.toUpperCase() : '—'} plan`}
                  </Text>
                </View>
              )}
            </View>

            <Button
              title={nextDueInvoice ? 'Submit payment for due invoice' : 'Submit payment proof'}
              onPress={() => openSubmitModal(nextDueInvoice)}
              style={styles.primaryButton}
            />
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Next steps</Text>
            <View style={styles.actionCardContainer}>
              <View style={styles.actionCard}>
                <View style={[styles.actionIcon, { backgroundColor: colors.primaryMuted }]}>
                  <Ionicons name="cloud-upload" size={20} color={colors.primaryDark} />
                </View>
                <View style={styles.actionContent}>
                  <Text style={styles.actionTitle}>Submit payment proof</Text>
                  <Text style={styles.actionSubtitle}>Upload your receipt so the UniHouse team can verify it.</Text>
                </View>
                <TouchableOpacity
                  style={styles.actionButton}
                  onPress={() => openSubmitModal(nextDueInvoice)}
                  activeOpacity={0.85}
                >
                  <Ionicons name="arrow-forward" size={18} color={colors.primaryDark} />
                </TouchableOpacity>
              </View>

              <View style={styles.actionCard}>
                <View style={[styles.actionIcon, { backgroundColor: colors.accentSoft }]}>
                  <Ionicons name="calendar" size={20} color={colors.accent} />
                </View>
                <View style={styles.actionContent}>
                  <Text style={styles.actionTitle}>Schedule renewal reminder</Text>
                  <Text style={styles.actionSubtitle}>Add a reminder so you never miss your renewal date.</Text>
                </View>
                <TouchableOpacity
                  style={styles.actionButton}
                  onPress={() => {
                    Alert.alert(
                      'Reminder tip',
                      'We will soon automate renewal reminders. For now, add a calendar reminder three days before your due date.'
                    );
                  }}
                  activeOpacity={0.85}
                >
                  <Ionicons name="alarm" size={18} color={colors.accent} />
                </TouchableOpacity>
              </View>

              <View style={styles.actionCard}>
                <View style={[styles.actionIcon, { backgroundColor: colors.primary + '20' }]}>
                  <Ionicons name="shield-checkmark" size={20} color={colors.primaryDark} />
                </View>
                <View style={styles.actionContent}>
                  <Text style={styles.actionTitle}>Configure paywall details</Text>
                  <Text style={styles.actionSubtitle}>Update payment phone, reservation fee, and instructions.</Text>
                </View>
                <TouchableOpacity
                  style={styles.actionButton}
                  onPress={() => navigation.navigate('AgentPaywallSettings')}
                  activeOpacity={0.85}
                >
                  <Ionicons name="arrow-forward" size={18} color={colors.primaryDark} />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Invoices</Text>
            {invoices.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="file-tray" size={26} color={colors.primary} />
                <Text style={styles.emptyText}>We’ll generate your first invoice once a plan is active.</Text>
              </View>
            ) : (
              invoices.map((invoice) => (
                <View key={invoice.id} style={styles.invoiceCard}>
                  <View style={styles.invoiceHeader}>
                    {/* flex:1 so a long period range wraps inside the card
                        instead of pushing the status pill off the edge. */}
                    <View style={styles.headerTextGroup}>
                      <Text style={styles.invoiceTitle} numberOfLines={1}>
                        {invoice.plan.toUpperCase()} plan
                      </Text>
                      <Text style={styles.invoiceSubtitle} numberOfLines={2}>
                        {formatDate(invoice.period_start)} – {formatDate(invoice.period_end)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: INVOICE_STATUS_META[invoice.status].background },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          { color: INVOICE_STATUS_META[invoice.status].color },
                        ]}
                      >
                        {INVOICE_STATUS_META[invoice.status].label}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.invoiceRow}>
                    <Text style={styles.invoiceLabel}>Amount</Text>
                    <Text style={styles.invoiceValue}>{formatCurrency(invoice.amount)}</Text>
                  </View>
                  <View style={styles.invoiceRow}>
                    <Text style={styles.invoiceLabel}>Due date</Text>
                    <Text style={styles.invoiceValue}>{formatDate(invoice.due_at)}</Text>
                  </View>

                  {invoice.status === 'due' && (
                    <View style={styles.invoiceActions}>
                      <TouchableOpacity
                        style={styles.invoiceActionButton}
                        onPress={() => openSubmitModal(invoice)}
                        activeOpacity={0.9}
                      >
                        <Ionicons name="cloud-upload-outline" size={16} color={colors.white} />
                        <Text style={styles.invoiceActionText}>Submit proof</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              ))
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Payment history</Text>
            {payments.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="receipt" size={26} color={colors.primary} />
                <Text style={styles.emptyText}>You haven’t submitted any payments yet.</Text>
              </View>
            ) : (
              payments.map((payment) => (
                <View key={payment.id} style={styles.paymentCard}>
                  <View style={styles.paymentHeader}>
                    <View style={styles.headerTextGroup}>
                      <Text style={styles.paymentTitle} numberOfLines={1}>
                        {(payment.plan ?? planInput).toUpperCase()} plan
                      </Text>
                      <Text style={styles.paymentSubtitle} numberOfLines={1}>
                        Submitted {formatDate(payment.submitted_at)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        { backgroundColor: PAYMENT_STATUS_META[payment.status].background },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          { color: PAYMENT_STATUS_META[payment.status].color },
                        ]}
                      >
                        {PAYMENT_STATUS_META[payment.status].label}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.paymentMetaRow}>
                    <Text style={styles.paymentAmount}>{formatCurrency(payment.amount)}</Text>
                    <Text style={styles.paymentMeta}>
                      {payment.reference ? `Ref ${payment.reference}` : 'No reference'}
                    </Text>
                  </View>

                  {payment.notes && <Text style={styles.paymentMeta}>{payment.notes}</Text>}

                  {payment.proof_url && (
                    <Image source={{ uri: payment.proof_url }} style={styles.paymentProofImage} />
                  )}
                </View>
              ))
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Student payments</Text>
            {studentPayments.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="people" size={26} color={colors.primary} />
                <Text style={styles.emptyText}>No student reservation fees recorded yet.</Text>
              </View>
            ) : (
              studentPayments.map((payment) => (
                <View key={payment.booking_id} style={styles.studentPaymentCard}>
                  <View style={styles.studentPaymentHeader}>
                    <View style={styles.headerTextGroup}>
                      <Text style={styles.studentPaymentTitle} numberOfLines={1}>
                        {payment.student_name ?? 'Student'}
                      </Text>
                      <Text style={styles.studentPaymentSubtitle} numberOfLines={1}>
                        {payment.student_phone ?? 'No phone number provided'}
                      </Text>
                    </View>
                    <Text style={styles.studentPaymentAmount} numberOfLines={1}>
                      {formatCurrency(payment.reservation_fee)}
                    </Text>
                  </View>
                  <View style={styles.studentPaymentRow}>
                    <Text style={styles.studentPaymentLabel}>Listing</Text>
                    <Text style={styles.studentPaymentValue}>{payment.listing_title ?? 'Unknown listing'}</Text>
                  </View>
                  <View style={styles.studentPaymentRow}>
                    <Text style={styles.studentPaymentLabel}>Paid at</Text>
                    <Text style={styles.studentPaymentValue}>{formatDate(payment.paid_at)}</Text>
                  </View>
                  <View style={styles.studentPaymentRow}>
                    <Text style={styles.studentPaymentLabel}>Method</Text>
                    <Text style={styles.studentPaymentValue}>
                      {payment.payment_method ? payment.payment_method.replace('_', ' ').toUpperCase() : 'Manual'}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Pricing & Payment</Text>
            <View style={styles.pricingCard}>
              <View style={styles.pricingHeader}>
                <Ionicons name="card" size={24} color={colors.primary} />
                <Text style={styles.pricingTitle}>BH Assistance Subscription Plans</Text>
              </View>

              <View style={styles.planContainer}>
                <View style={styles.planCard}>
                  <View style={styles.planHeader}>
                    <Text style={styles.planName}>Basic BH Assistance</Text>
                    <Text style={styles.planPrice}>20 ZMW/week</Text>
                  </View>
                  <Text style={styles.planDescription}>Access to marketplace and basic listing tools</Text>
                  <View style={styles.planFeatures}>
                    <Text style={styles.planFeature}>✓ Marketplace access</Text>
                    <Text style={styles.planFeature}>✓ Basic listing tools</Text>
                    <Text style={styles.planFeature}>✓ Student inquiries</Text>
                  </View>
                </View>

                <View style={[styles.planCard, styles.planCardPremium]}>
                  <View style={styles.planHeader}>
                    <Text style={styles.planName}>Premium BH Assistance</Text>
                    <Text style={styles.planPrice}>25 ZMW/week</Text>
                  </View>
                  <Text style={styles.planDescription}>Everything in Basic + advertising capabilities</Text>
                  <View style={styles.planFeatures}>
                    <Text style={styles.planFeature}>✓ All Basic features</Text>
                    <Text style={styles.planFeature}>✓ Advertising uploads</Text>
                    <Text style={styles.planFeature}>✓ Premium visibility</Text>
                    <Text style={styles.planFeature}>✓ Priority support</Text>
                  </View>
                </View>
              </View>

              <View style={styles.paymentInstructions}>
                <View style={styles.paymentInstructionsHeader}>
                  <Ionicons name="phone-portrait" size={20} color={colors.primary} />
                  <Text style={styles.paymentInstructionsTitle}>Payment Instructions</Text>
                </View>
                <View style={styles.paymentDetails}>
                  <View style={styles.paymentRow}>
                    <Text style={styles.paymentLabel}>Send to</Text>
                    <Text style={styles.paymentValue}>097 000 0000</Text>
                  </View>
                  <Text style={styles.paymentNote}>
                    Send money to this MTN/Airtel number and upload your payment proof below for verification.
                  </Text>
                  {subscriptionStatus !== 'trial' ? (
                    <Text style={styles.paymentNote}>
                      <Text style={styles.paymentHighlight}>Note:</Text> To upload advertisements, you must upgrade to the Premium Agent plan (25 ZMW/week).
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>
          </View>

          <View style={styles.helpCard}>
            <View style={styles.helpIconWrapper}>
              <Ionicons name="help-circle" size={22} color={colors.primary} />
            </View>
            <View style={styles.helpContent}>
              <Text style={styles.helpTitle}>Need assistance?</Text>
              <Text style={styles.helpSubtitle}>Chat with UniHouse support for faster verification.</Text>
            </View>
            <TouchableOpacity
              style={styles.helpButton}
              onPress={() => navigation.navigate('AgentSupportChat')}
              activeOpacity={0.85}
            >
              <Ionicons name="chatbox" size={18} color={colors.white} />
              <Text style={styles.helpButtonText}>Chat now</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      <Modal visible={submitModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.headerTextGroup}>
                <Text style={styles.modalTitle}>Submit payment proof</Text>
                <Text style={styles.modalSubtitle}>
                  {selectedInvoice
                    ? `Invoice due ${formatDate(selectedInvoice.due_at)}`
                    : 'Upload your receipt and we will verify it shortly.'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={closeSubmitModal}
                style={styles.modalCloseButton}
                disabled={submittingPayment}
              >
                <Ionicons name="close" size={22} color={colors.slate} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.modalBody}
              contentContainerStyle={styles.modalBodyContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.modalField}>
                <Text style={styles.modalLabel}>Amount</Text>
                <TextInput
                  style={styles.modalInput}
                  value={amountInput}
                  onChangeText={setAmountInput}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 50"
                  placeholderTextColor={colors.secondaryText}
                  editable={!submittingPayment}
                />
              </View>

              <View style={styles.modalField}>
                <Text style={styles.modalLabel}>Plan</Text>
                <View style={styles.planRow}>
                  {PLAN_OPTIONS.map((option) => {
                    const active = planInput === option;
                    return (
                      <TouchableOpacity
                        key={option}
                        style={[styles.planChip, active && styles.planChipActive]}
                        onPress={() => setPlanInput(option)}
                        activeOpacity={0.85}
                        disabled={submittingPayment}
                      >
                        <Text style={[styles.planChipText, active && styles.planChipTextActive]}>
                          {option === 'weekly' ? 'Weekly' : 'Monthly'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.modalField}>
                <Text style={styles.modalLabel}>Reference (optional)</Text>
                <TextInput
                  style={styles.modalInput}
                  value={referenceInput}
                  onChangeText={setReferenceInput}
                  autoCapitalize="characters"
                  placeholder="Transaction reference"
                  placeholderTextColor={colors.secondaryText}
                  editable={!submittingPayment}
                />
              </View>

              <View style={styles.modalField}>
                <Text style={styles.modalLabel}>Notes (optional)</Text>
                <TextInput
                  style={[styles.modalInput, styles.modalNotesInput]}
                  value={notesInput}
                  onChangeText={setNotesInput}
                  placeholder="Anything the team should know about this payment"
                  placeholderTextColor={colors.secondaryText}
                  multiline
                  numberOfLines={4}
                  editable={!submittingPayment}
                />
              </View>

              <View style={styles.modalField}>
                <Text style={styles.modalLabel}>Payment proof</Text>
                {proofUri ? (
                  <View style={styles.proofPreview}>
                    <Image source={{ uri: proofUri }} style={styles.proofImage} />
                    <TouchableOpacity
                      style={styles.proofRemove}
                      onPress={() => setProofUri(null)}
                      disabled={submittingPayment}
                    >
                      <Ionicons name="trash" size={18} color={colors.error} />
                      <Text style={styles.proofRemoveText}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.proofButton}
                    onPress={handlePickProof}
                    disabled={submittingPayment}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="image" size={20} color={colors.primaryDark} />
                    <Text style={styles.proofButtonText}>Upload payment screenshot</Text>
                  </TouchableOpacity>
                )}
              </View>
            </ScrollView>

            <View style={styles.modalActions}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={closeSubmitModal}
                disabled={submittingPayment}
                style={styles.modalButton}
              />
              <Button
                title="Submit"
                onPress={handleSubmitPayment}
                loading={submittingPayment}
                disabled={submittingPayment}
                style={styles.modalButton}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* First Time Billing Popup */}
      <Modal visible={showFirstTimePopup} animationType="fade" transparent>
        <View style={styles.popupOverlay}>
          <View style={styles.popupContent}>
            <View style={styles.popupIcon}>
              <Ionicons name="card" size={48} color={colors.primary} />
            </View>
            <Text style={styles.popupTitle}>Configure Your Paywall</Text>
            <Text style={styles.popupMessage}>
              Ensure you configure your paywall settings so students who make booking payments are directed directly to you.
            </Text>
            <TouchableOpacity
              style={styles.popupButton}
              onPress={handleDismissFirstTimePopup}
            >
              <Text style={styles.popupButtonText}>Got it!</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </AgentScreenLayout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing['2xl'],
    paddingHorizontal: spacing.lg,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 8,
  },
  headerTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  headerTextGroup: {
    // Shared by the screen header and every card header: the text side takes
    // the free space so the badge or button beside it is never pushed out.
    flex: 1,
    gap: spacing.xs,
  },
  headerTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.white,
  },
  headerSubtitle: {
    fontSize: typography.sm,
    color: 'rgba(255,255,255,0.85)',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.primaryDark,
    letterSpacing: 0.2,
  },
  content: {
    padding: spacing.lg,
    gap: spacing['2xl'],
  },
  statusCard: {
    borderRadius: 20,
    padding: spacing.lg,
    gap: spacing.sm,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 4,
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  statusIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusLabel: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.white,
  },
  statusMessage: {
    fontSize: typography.base,
    color: 'rgba(255,255,255,0.95)',
    lineHeight: 22,
  },
  loadingStateContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing['2xl'],
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.slate,
  },
  benefitList: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: spacing.lg,
    gap: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  benefitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  benefitIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitText: {
    flex: 1,
    fontSize: typography.base,
    color: colors.slateLight,
    lineHeight: 20,
  },
  errorCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  errorIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(239,68,68,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorTextGroup: {
    flex: 1,
    gap: spacing.xs,
  },
  errorTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.slate,
  },
  errorMessage: {
    fontSize: typography.sm,
    color: colors.secondaryText,
    lineHeight: 18,
  },
  errorRetryButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryGrid: {
    gap: spacing.md,
  },
  summaryCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: spacing.lg,
    gap: spacing.sm,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  summaryLabel: {
    fontSize: typography.sm,
    color: colors.secondaryText,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  summaryValue: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.slate,
  },
  summaryMeta: {
    fontSize: typography.sm,
    color: colors.secondaryText,
    lineHeight: 18,
  },
  statusPill: {
    alignSelf: 'flex-start',
    // Never let the label be squeezed to nothing by a long title beside it.
    flexShrink: 0,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
  },
  primaryButton: {
    marginTop: spacing.md,
  },
  emptyState: {
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 1,
  },
  emptyText: {
    fontSize: typography.sm,
    color: colors.secondaryText,
    textAlign: 'center',
    lineHeight: 18,
  },
  invoiceCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    gap: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  invoiceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  invoiceTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.slate,
  },
  invoiceSubtitle: {
    fontSize: typography.sm,
    color: colors.secondaryText,
  },
  invoiceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  invoiceLabel: {
    fontSize: typography.sm,
    color: colors.secondaryText,
  },
  invoiceValue: {
    fontSize: typography.sm,
    color: colors.slate,
    fontWeight: typography.semibold,
  },
  invoiceActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  invoiceActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  invoiceActionText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  paymentCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    gap: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  paymentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
  },
  paymentTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.slate,
  },
  paymentSubtitle: {
    fontSize: typography.sm,
    color: colors.secondaryText,
  },
  paymentMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paymentAmount: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.slate,
  },
  paymentMeta: {
    fontSize: typography.sm,
    color: colors.secondaryText,
  },
  paymentProofImage: {
    width: '100%',
    height: 160,
    borderRadius: 12,
    backgroundColor: colors.backgroundGray,
    resizeMode: 'cover',
  },
  studentPaymentCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    gap: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  studentPaymentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  studentPaymentTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.slate,
  },
  studentPaymentSubtitle: {
    fontSize: typography.sm,
    color: colors.secondaryText,
  },
  studentPaymentAmount: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.slate,
  },
  studentPaymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  studentPaymentLabel: {
    fontSize: typography.sm,
    color: colors.secondaryText,
  },
  studentPaymentValue: {
    fontSize: typography.sm,
    color: colors.slate,
    flexShrink: 1,
    textAlign: 'right',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingBottom: spacing['2xl'],
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  modalTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.slate,
  },
  modalSubtitle: {
    fontSize: typography.sm,
    color: colors.secondaryText,
    lineHeight: 18,
  },
  modalCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.backgroundGray,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    maxHeight: 420,
  },
  modalBodyContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing['2xl'],
    gap: spacing.lg,
  },
  modalField: {
    gap: spacing.sm,
  },
  modalLabel: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.slate,
  },
  modalInput: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderGray,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.base,
    color: colors.slate,
    backgroundColor: colors.white,
  },
  modalNotesInput: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  planRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  planChip: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderGray,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  planChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  planChipText: {
    fontSize: typography.base,
    color: colors.slate,
    fontWeight: typography.semibold,
  },
  planChipTextActive: {
    color: colors.primaryDark,
  },
  proofPreview: {
    gap: spacing.sm,
  },
  proofImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    backgroundColor: colors.backgroundGray,
  },
  proofRemove: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  proofRemoveText: {
    fontSize: typography.sm,
    color: colors.error,
    fontWeight: typography.semibold,
  },
  proofButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.white,
  },
  proofButtonText: {
    fontSize: typography.base,
    color: colors.primaryDark,
    fontWeight: typography.semibold,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  modalButton: {
    flex: 1,
  },
  actionCardContainer: {
    gap: spacing.md,
  },
  actionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.md,
    gap: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionContent: {
    flex: 1,
    gap: spacing.xs,
  },
  actionTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.slate,
  },
  actionSubtitle: {
    fontSize: typography.sm,
    color: colors.secondaryText,
    lineHeight: 18,
  },
  actionButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: spacing.lg,
    gap: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  helpIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpContent: {
    flex: 1,
    gap: spacing.xs,
  },
  helpTitle: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.slate,
  },
  helpSubtitle: {
    fontSize: typography.sm,
    color: colors.secondaryText,
  },
  helpButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 999,
  },
  helpButtonText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  pricingCard: {
    backgroundColor: colors.white,
    borderRadius: 18,
    padding: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 2,
  },
  pricingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  pricingTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.slate,
  },
  planContainer: {
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  planCard: {
    backgroundColor: colors.backgroundGray,
    borderRadius: 16,
    padding: spacing.lg,
    borderWidth: 2,
    borderColor: colors.borderGray,
  },
  planCardPremium: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  planName: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.slate,
  },
  planPrice: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.primary,
  },
  planDescription: {
    fontSize: typography.sm,
    color: colors.secondaryText,
    marginBottom: spacing.md,
    lineHeight: 18,
  },
  planFeatures: {
    gap: spacing.xs,
  },
  planFeature: {
    fontSize: typography.sm,
    color: colors.slate,
    lineHeight: 18,
  },
  paymentInstructions: {
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
    paddingTop: spacing.lg,
  },
  paymentInstructionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  paymentInstructionsTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.slate,
  },
  paymentDetails: {
    gap: spacing.sm,
  },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paymentLabel: {
    fontSize: typography.sm,
    color: colors.secondaryText,
  },
  paymentValue: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.primary,
    letterSpacing: 1,
  },
  paymentNote: {
    fontSize: typography.sm,
    color: colors.secondaryText,
    lineHeight: 18,
  },
  paymentHighlight: {
    fontWeight: typography.semibold,
    color: colors.primary,
  },
  popupOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  popupContent: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: spacing['2xl'],
    alignItems: 'center',
    maxWidth: 320,
    width: '100%',
  },
  popupIcon: {
    marginBottom: spacing.md,
  },
  popupTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.slate,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  popupMessage: {
    fontSize: typography.sm,
    color: colors.secondaryText,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.lg,
  },
  popupButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: 25,
    minWidth: 120,
    alignItems: 'center',
  },
  popupButtonText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
});


