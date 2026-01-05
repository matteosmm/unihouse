import { supabase } from '../config/supabase';
import { uploadImage } from './imageUploadService';
import {
  AgentStudentPayment,
  AgentSubscriptionInvoice,
  AgentSubscriptionPayment,
} from '../types';

type SupportedPlan = 'weekly' | 'monthly';

type SubmitAgentPaymentPayload = {
  invoiceId?: string | null;
  plan?: SupportedPlan | null;
  amount: number;
  currency?: string;
  reference?: string | null;
  notes?: string | null;
  proofUri?: string | null;
};

const BILLING_PROOF_BUCKET = 'payment-screenshots';

export const fetchAgentInvoices = async (
  agentId: string
): Promise<AgentSubscriptionInvoice[]> => {
  const { data, error } = await supabase
    .from('agent_subscription_invoices')
    .select('*')
    .eq('agent_id', agentId)
    .order('due_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as AgentSubscriptionInvoice[];
};

export const fetchAgentPayments = async (
  agentId: string
): Promise<AgentSubscriptionPayment[]> => {
  const { data, error } = await supabase
    .from('agent_subscription_payments')
    .select('*')
    .eq('agent_id', agentId)
    .order('submitted_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as AgentSubscriptionPayment[];
};

export const fetchAllAgentPayments = async () => {
  const { data, error } = await supabase
    .from('agent_subscription_payments')
    .select(
      `*,
        users:agent_id (
          full_name,
          email,
          phone
        ),
        invoices:agent_subscription_invoices!invoice_id (
          plan,
          amount,
          due_at
        )`
    )
    .order('submitted_at', { ascending: false });

  if (error) throw error;
  return data ?? [];
};

export const fetchAgentStudentPayments = async (
  agentId: string
): Promise<AgentStudentPayment[]> => {
  const { data, error } = await supabase
    .from('bookings')
    .select(
      `id,
       reservation_fee,
       payment_method,
       payment_status,
       paid_at,
       student:users!bookings_student_id_fkey(
         full_name,
         phone
       ),
       listing:listings!inner (
         id,
         title,
         owner_id
       )`
    )
    .eq('listing.owner_id', agentId)
    .order('paid_at', { ascending: false, nullsFirst: false });

  if (error) throw error;

  const typed = (data ?? []) as unknown as Array<{
    id: string;
    reservation_fee: number;
    payment_method?: string | null;
    payment_status?: string | null;
    paid_at?: string | null;
    student?: { full_name?: string | null; phone?: string | null } | null;
    listing?: { id: string; title?: string | null } | null;
  }>;

  return typed
    .filter((record) => record.payment_status === 'paid')
    .map((record) => ({
      booking_id: record.id,
      listing_id: record.listing?.id ?? '',
      listing_title: record.listing?.title ?? null,
      reservation_fee: Number(record.reservation_fee) || 0,
      payment_method: record.payment_method ?? null,
      paid_at: record.paid_at ?? null,
      student_name: record.student?.full_name ?? null,
      student_phone: record.student?.phone ?? null,
    }));
};

export const submitAgentPayment = async (
  agentId: string,
  payload: SubmitAgentPaymentPayload
): Promise<AgentSubscriptionPayment | null> => {
  const {
    invoiceId = null,
    plan = null,
    amount,
    currency = 'ZMW',
    reference = null,
    notes = null,
    proofUri = null,
  } = payload;

  let workingInvoiceId = invoiceId;

  if (!workingInvoiceId) {
    const resolvedPlan = plan ?? 'weekly';

    // Try to reuse an existing due invoice for this agent/plan first
    const { data: dueInvoice, error: fetchInvoiceError } = await supabase
      .from('agent_subscription_invoices')
      .select('id')
      .eq('agent_id', agentId)
      .eq('plan', resolvedPlan)
      .eq('status', 'due')
      .order('due_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (fetchInvoiceError) {
      throw fetchInvoiceError;
    }

    if (dueInvoice?.id) {
      workingInvoiceId = dueInvoice.id;
    } else {
      // Create a fresh invoice so finance has something to reconcile against
      const { data: createdInvoiceId, error: createInvoiceError } = await supabase.rpc('create_agent_invoice', {
        p_agent_id: agentId,
        p_plan: resolvedPlan,
      });

      if (createInvoiceError) {
        throw createInvoiceError;
      }

      workingInvoiceId = createdInvoiceId as string | null;
    }
  }

  let proofUrl: string | null = null;

  if (proofUri) {
    proofUrl = await uploadImage(proofUri, BILLING_PROOF_BUCKET);
  }

  const { data, error } = await supabase
    .from('agent_subscription_payments')
    .insert({
      agent_id: agentId,
      invoice_id: workingInvoiceId,
      plan,
      amount,
      currency,
      reference,
      notes,
      proof_url: proofUrl,
    })
    .select()
    .maybeSingle();

  if (error) throw error;
  return (data as AgentSubscriptionPayment | null) ?? null;
};
