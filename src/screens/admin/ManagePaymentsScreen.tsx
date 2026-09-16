import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  RefreshControl,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { verifyPaymentScreenshot } from '../../services/paymentScreenshotService';
import { fetchAllAgentPayments } from '../../services/agentBillingService';
import { Button } from '../../components/Button';
import { Input } from '../../components/Input';
import { colors, typography, spacing, gradients } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';

interface PaymentRecord {
  id: string;
  user_id: string;
  booking_id?: string;
  advertising_application_id?: string;
  amount: number;
  payment_type: string;
  payment_phone: string;
  payment_proof_url: string;
  status: string;
  created_at: string;
  users: {
    full_name: string;
    email: string;
  };
  bookings?: {
    id: string;
    listings: {
      title: string;
    };
  };
  advertising_applications?: {
    id: string;
    duration_weeks: number;
  };
}

interface AgentPayment {
  id: string;
  agent_id: string;
  invoice_id?: string | null;
  plan?: string | null;
  amount: number;
  currency: string;
  status: 'pending' | 'verified' | 'rejected';
  proof_url?: string | null;
  reference?: string | null;
  notes?: string | null;
  submitted_at?: string | null;
  created_at: string;
  agents?: {
    full_name?: string | null;
    email?: string | null;
    phone?: string | null;
  } | null;
  invoices?: {
    plan?: string | null;
    amount?: number | null;
    due_at?: string | null;
  } | null;
}

type AdminPaymentItem = {
  id: string;
  source: 'record' | 'screenshot' | 'agent_subscription';
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  rawStatus?: 'pending' | 'verified' | 'rejected';
  created_at: string;
  typeLabel: string;
  phone?: string;
  proofUrl?: string;
  users: {
    full_name: string;
    email: string;
  };
  invoiceDueAt?: string | null;
  invoicePlan?: string | null;
  reference?: string | null;
  notes?: string | null;
  invoiceId?: string | null;
  raw?: any;
};

export const ManagePaymentsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [payments, setPayments] = useState<AdminPaymentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<AdminPaymentItem | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [selectedImageUrl, setSelectedImageUrl] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [processing, setProcessing] = useState(false);
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('pending');

  const mapAgentStatus = (status: typeof filterStatus) => {
    switch (status) {
      case 'pending':
        return 'pending';
      case 'approved':
        return 'verified';
      case 'rejected':
        return 'rejected';
      default:
        return null;
    }
  };

  const mapAgentAdminStatus = (status?: 'pending' | 'verified' | 'rejected' | null) => {
    if (status === 'verified') return 'approved';
    if (status === 'rejected') return 'rejected';
    return 'pending';
  };

  useEffect(() => {
    fetchPayments();
  }, [filterStatus]);

  const fetchPayments = async () => {
    try {
      let recordsQuery = supabase
        .from('payment_records')
        .select(`
          *,
          users:user_id (
            full_name,
            email
          ),
          bookings:booking_id (
            id,
            listings:listing_id (
              title
            )
          ),
          advertising_applications:advertising_application_id (
            id,
            duration_weeks
          )
        `);

      if (filterStatus !== 'all') {
        recordsQuery = recordsQuery.eq('status', filterStatus);
      }

      const { data: recordData, error: recordError } = await recordsQuery;
      if (recordError) {
        console.error('Error fetching payment records:', recordError);
        throw recordError;
      }

      const mappedRecords: AdminPaymentItem[] = (recordData || []).map((r: any) => ({
        id: r.id,
        source: 'record',
        amount: r.amount,
        status: r.status as 'pending' | 'approved' | 'rejected',
        created_at: r.created_at,
        typeLabel: r.payment_type,
        phone: r.payment_phone,
        proofUrl: r.payment_proof_url,
        users: r.users,
        raw: r,
      }));

      let screenshotsQuery = supabase
        .from('payment_screenshots')
        .select(`
          *,
          users:user_id (
            full_name,
            email
          )
        `);

      if (filterStatus !== 'all') {
        screenshotsQuery = screenshotsQuery.eq('status', filterStatus);
      }

      const { data: screenshotData, error: screenshotError } = await screenshotsQuery;
      if (screenshotError) {
        console.error('Error fetching payment screenshots:', screenshotError);
        throw screenshotError;
      }

      const mappedScreenshots: AdminPaymentItem[] = (screenshotData || []).map((s: any) => ({
        id: s.id,
        source: 'screenshot',
        amount: s.amount,
        status: (s.status === 'approved' ? 'approved' : s.status === 'rejected' ? 'rejected' : 'pending') as 'pending' | 'approved' | 'rejected',
        created_at: s.created_at,
        typeLabel: s.reference_type,
        phone: undefined,
        proofUrl: s.screenshot_url,
        users: s.users,
        raw: s,
      }));

      let agentPayments: AdminPaymentItem[] = [];

      try {
        const agentData = await fetchAllAgentPayments();
        agentPayments = (agentData || [])
          .filter((p: any) => (filterStatus === 'all' ? true : (p.status ?? 'pending') === mapAgentStatus(filterStatus)))
          .map((p: any) => ({
            id: p.id,
            source: 'agent_subscription' as const,
            amount: Number(p.amount) || 0,
            status: mapAgentAdminStatus(p.status),
            rawStatus: p.status,
            created_at: p.created_at || p.submitted_at,
            typeLabel: 'BH Assistance subscription',
            phone: p.users?.phone ?? undefined,
            proofUrl: p.proof_url ?? undefined,
            users: {
              full_name: p.users?.full_name ?? 'BH Assistance',
              email: p.users?.email ?? 'N/A',
            },
            invoiceDueAt: p.invoices?.due_at ?? null,
            invoicePlan: p.invoices?.plan ?? null,
            reference: p.reference ?? null,
            notes: p.notes ?? null,
            invoiceId: p.invoice_id ?? null,
            raw: p,
          }));
      } catch (agentError) {
        console.error('Error fetching agent subscription payments:', agentError);
      }

      const combined = [...mappedRecords, ...mappedScreenshots, ...agentPayments].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      setPayments(combined);
    } catch (error: any) {
      console.error('Error fetching payments:', error);
      Alert.alert('Error', error.message || 'Failed to load payments');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchPayments();
  };

  const ensureAgentInvoice = async (payment: AdminPaymentItem) => {
    const agentId = payment.raw?.agent_id;
    if (!agentId) {
      throw new Error('Missing BH Assistance information for this payment');
    }

    const plan = payment.invoicePlan ?? payment.raw?.plan ?? 'weekly';

    const { data: existingInvoice, error: invoiceError } = await supabase
      .from('agent_subscription_invoices')
      .select('id')
      .eq('agent_id', agentId)
      .eq('plan', plan)
      .eq('status', 'due')
      .order('due_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (invoiceError && invoiceError.code !== 'PGRST116') {
      throw invoiceError;
    }

    let invoiceId = existingInvoice?.id as string | undefined;

    if (!invoiceId) {
      const { data: createdInvoiceId, error: createError } = await supabase.rpc('create_agent_invoice', {
        p_agent_id: agentId,
        p_plan: plan,
      });

      if (createError) {
        throw createError;
      }

      invoiceId = createdInvoiceId as string;
    }

    const { error: updateError } = await supabase
      .from('agent_subscription_payments')
      .update({ invoice_id: invoiceId })
      .eq('id', payment.id);

    if (updateError) {
      throw updateError;
    }

    return invoiceId;
  };

  const handleApprove = async (payment: AdminPaymentItem) => {
    Alert.alert(
      'Approve Payment',
      `Approve payment of K${payment.amount.toFixed(2)} from ${payment.users.full_name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve',
          onPress: async () => {
            setProcessing(true);
            try {
              if (payment.source === 'record') {
                const { error } = await supabase.rpc('approve_payment_with_notification', {
                  payment_id: payment.id,
                  admin_id: user?.id,
                });
                if (error) throw error;
              } else if (payment.source === 'screenshot') {
                if (!user?.id) throw new Error('Missing admin ID');
                const ok = await verifyPaymentScreenshot(payment.id, user.id, true);
                if (!ok) throw new Error('Failed to approve payment screenshot');
              } else {
                if (!user?.id) throw new Error('Missing admin ID');
                let invoiceId = payment.invoiceId;
                if (!invoiceId) {
                  invoiceId = await ensureAgentInvoice(payment);
                }
                const { error } = await supabase.rpc('verify_agent_payment', {
                  p_payment_id: payment.id,
                  p_invoice_id: invoiceId,
                  p_verified_by: user.id,
                });
                if (error) throw error;
              }

              Alert.alert('Success', 'Payment approved successfully');
              fetchPayments();
            } catch (error: any) {
              console.error('Error approving payment:', error);
              Alert.alert('Error', error.message || 'Failed to approve payment');
            } finally {
              setProcessing(false);
            }
          },
        },
      ]
    );
  };

  const handleReject = (payment: AdminPaymentItem) => {
    setSelectedPayment(payment);
    setShowModal(true);
  };

  const confirmReject = async () => {
    if (!selectedPayment) return;
    if (!rejectionReason.trim()) {
      Alert.alert('Error', 'Please provide a rejection reason');
      return;
    }

    setProcessing(true);
    try {
      if (selectedPayment.source === 'record') {
        const { error } = await supabase.rpc('reject_payment_with_notification', {
          payment_id: selectedPayment.id,
          admin_id: user?.id,
          reason: rejectionReason.trim(),
        });
        if (error) throw error;
      } else if (selectedPayment.source === 'screenshot') {
        if (!user?.id) throw new Error('Missing admin ID');
        const ok = await verifyPaymentScreenshot(selectedPayment.id, user.id, false, rejectionReason.trim());
        if (!ok) throw new Error('Failed to reject payment screenshot');
      } else {
        const { error } = await supabase
          .from('agent_subscription_payments')
          .update({
            status: 'rejected',
            notes: rejectionReason.trim(),
            verified_by: user?.id ?? null,
            verified_at: new Date().toISOString(),
          })
          .eq('id', selectedPayment.id);
        if (error) throw error;
      }

      Alert.alert('Success', 'Payment rejected');
      setShowModal(false);
      setRejectionReason('');
      setSelectedPayment(null);
      fetchPayments();
    } catch (error: any) {
      console.error('Error rejecting payment:', error);
      Alert.alert('Error', error.message || 'Failed to reject payment');
    } finally {
      setProcessing(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return colors.success;
      case 'pending':
        return colors.warning;
      case 'rejected':
        return colors.error;
      default:
        return colors.gray;
    }
  };

  const renderPaymentCard = (payment: AdminPaymentItem) => (
    <View key={payment.id} style={[styles.card, { backgroundColor: theme.card }]}>
      <View style={styles.cardHeader}>
        <View style={styles.userInfo}>
          <Text style={[styles.userName, { color: theme.text }]}>{payment.users.full_name}</Text>
          <Text style={[styles.userEmail, { color: theme.textSecondary }]}>{payment.users.email}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(payment.status) }]}>
          <Text style={styles.statusText}>{payment.status}</Text>
        </View>
      </View>

      <View style={styles.cardContent}>
        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Amount:</Text>
          <Text style={[styles.detailValue, { color: theme.text }]}>K{payment.amount.toFixed(2)}</Text>
        </View>

        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Type:</Text>
          <Text style={[styles.detailValue, { color: theme.text }]}>{payment.typeLabel}</Text>
        </View>

        {!!payment.phone && (
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Phone:</Text>
            <Text style={[styles.detailValue, { color: theme.text }]}>{payment.phone}</Text>
          </View>
        )}

        {payment.source === 'record' && payment.raw?.bookings && (
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Booking:</Text>
            <Text style={[styles.detailValue, { color: theme.text }]} numberOfLines={1}>
              {payment.raw.bookings.listings.title}
            </Text>
          </View>
        )}

        {payment.source === 'record' && payment.raw?.advertising_applications && (
          <View style={styles.detailRow}>
            <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Ad Duration:</Text>
            <Text style={[styles.detailValue, { color: theme.text }]}>
              {payment.raw.advertising_applications.duration_weeks} week(s)
            </Text>
          </View>
        )}

        <View style={styles.detailRow}>
          <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Date:</Text>
          <Text style={[styles.detailValue, { color: theme.text }]}>
            {new Date(payment.created_at).toLocaleDateString()}
          </Text>
        </View>

        {payment.proofUrl && (
          <TouchableOpacity
            style={styles.proofContainer}
            onPress={() => {
              setSelectedImageUrl(payment.proofUrl!);
              setShowImageModal(true);
            }}
          >
              <Text style={[styles.proofLabel, { color: theme.text }]}>Payment Proof:</Text>
            <Image source={{ uri: payment.proofUrl }} style={styles.proofImage} />
            <View style={styles.viewFullImageBadge}>
              <Ionicons name="expand" size={16} color={colors.primary} />
              <Text style={[styles.viewFullImageText, { color: theme.linkColor }]}>Tap to view full image</Text>
            </View>
          </TouchableOpacity>
        )}

        {payment.status === 'pending' && (
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.actionButton, styles.rejectButton]}
              onPress={() => handleReject(payment)}
              disabled={processing}
            >
              <Ionicons name="close-circle" size={20} color={colors.white} />
              <Text style={styles.actionButtonText}>Reject</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionButton, styles.approveButton]}
              onPress={() => handleApprove(payment)}
              disabled={processing}
            >
              <Ionicons name="checkmark-circle" size={20} color={colors.white} />
              <Text style={styles.actionButtonText}>Approve</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Manage Payments</Text>
          <View style={{ width: 24 }} />
        </View>

        <View style={styles.filterContainer}>
          {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
            <TouchableOpacity
              key={status}
              style={[styles.filterButton, filterStatus === status && styles.filterButtonActive]}
              onPress={() => setFilterStatus(status)}
            >
              <Text
                style={[
                  styles.filterButtonText,
                  filterStatus === status && styles.filterButtonTextActive,
                ]}
              >
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </LinearGradient>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {payments.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="card-outline" size={64} color={theme.textTertiary} />
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No {filterStatus} payments</Text>
          </View>
        ) : (
          payments.map(renderPaymentCard)
        )}
      </ScrollView>

      {/* Rejection Modal */}
      <Modal visible={showModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.card }]}>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Reject Payment</Text>
            <Text style={[styles.modalSubtitle, { color: theme.textSecondary }]}>
              Please provide a reason for rejecting this payment
            </Text>

            <Input
              label="Rejection Reason"
              placeholder="Enter reason..."
              value={rejectionReason}
              onChangeText={setRejectionReason}
              multiline
              numberOfLines={4}
              style={styles.textArea}
            />

            <View style={styles.modalActions}>
              <Button
                title="Cancel"
                onPress={() => {
                  setShowModal(false);
                  setRejectionReason('');
                  setSelectedPayment(null);
                }}
                style={styles.modalCancelButton}
              />
              <Button
                title="Reject"
                onPress={confirmReject}
                loading={processing}
                style={styles.modalRejectButton}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Full Image Modal */}
      <Modal visible={showImageModal} transparent animationType="fade">
        <View style={styles.imageModalOverlay}>
          <TouchableOpacity
            style={styles.imageModalClose}
            onPress={() => {
              setShowImageModal(false);
              setSelectedImageUrl(null);
            }}
          >
            <Ionicons name="close-circle" size={40} color={colors.white} />
          </TouchableOpacity>
          {selectedImageUrl && (
            <Image
              source={{ uri: selectedImageUrl }}
              style={styles.fullScreenImage}
              resizeMode="contain"
            />
          )}
          <Text style={styles.imageModalHint}>Pinch to zoom • Tap X to close</Text>
        </View>
      </Modal>
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
  },
  filterContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  filterButton: {
    flexGrow: 1,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    minWidth: 88,
  },
  filterButtonActive: {
    backgroundColor: colors.white,
  },
  filterButtonText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  filterButtonTextActive: {
    color: colors.primary,
  },
  content: {
    flex: 1,
    padding: spacing.lg,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    marginBottom: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.black,
  },
  userEmail: {
    fontSize: typography.sm,
    color: colors.gray,
    marginTop: spacing.xs,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 12,
  },
  statusText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.white,
    textTransform: 'capitalize',
  },
  cardContent: {
    padding: spacing.md,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  detailLabel: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  detailValue: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    flex: 1,
    textAlign: 'right',
  },
  proofContainer: {
    marginTop: spacing.md,
  },
  proofLabel: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.sm,
  },
  proofImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
    backgroundColor: colors.backgroundGray,
  },
  viewFullImageBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.backgroundGray,
    borderRadius: 8,
  },
  viewFullImageText: {
    fontSize: typography.xs,
    color: colors.primary,
    fontWeight: typography.semibold,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderRadius: 12,
    gap: spacing.xs,
  },
  rejectButton: {
    backgroundColor: colors.error,
  },
  approveButton: {
    backgroundColor: colors.success,
  },
  actionButtonText: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.white,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
  },
  emptyText: {
    fontSize: typography.lg,
    color: colors.gray,
    marginTop: spacing.md,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalContent: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.xl,
    width: '100%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.sm,
  },
  modalSubtitle: {
    fontSize: typography.base,
    color: colors.gray,
    marginBottom: spacing.lg,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  modalCancelButton: {
    flex: 1,
    backgroundColor: colors.gray,
  },
  modalRejectButton: {
    flex: 1,
    backgroundColor: colors.error,
  },
  imageModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  imageModalClose: {
    position: 'absolute',
    top: 50,
    right: spacing.lg,
    zIndex: 10,
    padding: spacing.xs,
  },
  fullScreenImage: {
    width: '100%',
    height: '80%',
  },
  imageModalHint: {
    position: 'absolute',
    bottom: 50,
    fontSize: typography.sm,
    color: colors.white,
    opacity: 0.7,
  },
});



