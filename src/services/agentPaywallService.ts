import { supabase } from '../config/supabase';

export interface AgentPaywallSettings {
  agent_id: string;
  payment_phone: string;
  reservation_fee: number;
  instructions: string | null;
  accepted_methods: string[];
  created_at?: string;
  updated_at?: string;
}

export interface ResolvedPaywallSettings {
  agentId: string | null;
  listingId: string | null;
  listingTitle?: string | null;
  paymentPhone: string;
  reservationFee: number;
  instructions: string | null;
  acceptedMethods: string[];
  source: 'agent' | 'admin_default';
}

/**
 * Fallback only. The live figure is reservation_settings.reservation_fee_ngwee,
 * read through getReservationFee(). Kwacha here, not ngwee - this older service
 * predates the ngwee convention and its column is a plain number.
 */
export const DEFAULT_RESERVATION_FEE = 10;
export const DEFAULT_ACCEPTED_METHODS = ['MTN Money', 'Airtel Money'];
export const DEFAULT_INSTRUCTIONS =
  'Send the reservation fee to the mobile money number above and upload your payment proof.';
export const FALLBACK_PAYMENT_PHONE = '0572090639';

export const fetchAgentPaywallSettings = async (agentId: string) => {
  const { data, error } = await supabase
    .from('agent_paywall_settings')
    .select('*')
    .eq('agent_id', agentId)
    .maybeSingle();

  if (error) throw error;
  return (data as AgentPaywallSettings | null) ?? null;
};

export const upsertAgentPaywallSettings = async (
  agentId: string,
  payload: Partial<Omit<AgentPaywallSettings, 'agent_id'>>
) => {
  const { data, error } = await supabase
    .from('agent_paywall_settings')
    .upsert({
      agent_id: agentId,
      ...payload,
    })
    .select()
    .maybeSingle();

  if (error) throw error;
  return data as AgentPaywallSettings | null;
};

const fetchAdminPaymentPhone = async (): Promise<string> => {
  const { data, error } = await supabase
    .from('admin_settings')
    .select('setting_value')
    .eq('setting_key', 'payment_phone_number')
    .maybeSingle();

  if (error) throw error;

  const value = (data as { setting_value?: any } | null)?.setting_value;
  if (!value) return FALLBACK_PAYMENT_PHONE;

  if (typeof value === 'string') return value;
  if (typeof value === 'object' && 'value' in value) return value.value as string;

  return String(value);
};

export const resolvePaywallForBooking = async (
  bookingId: string
): Promise<ResolvedPaywallSettings | null> => {
  const { data: booking, error } = await supabase
    .from('bookings')
    .select(
      `id,
       listing:listings (
         id,
         title,
         owner_id
       )`
    )
    .eq('id', bookingId)
    .maybeSingle();

  if (error) throw error;
  const typedBooking = booking as {
    id: string;
    listing:
      | { id: string; title: string | null; owner_id: string | null }
      | Array<{ id: string; title: string | null; owner_id: string | null }>
      | null;
  } | null;

  const normalizedListing = Array.isArray(typedBooking?.listing)
    ? typedBooking?.listing?.[0] ?? null
    : typedBooking?.listing ?? null;

  if (!normalizedListing?.owner_id) {
    return {
      agentId: null,
      listingId: normalizedListing?.id ?? null,
      listingTitle: normalizedListing?.title ?? null,
      paymentPhone: FALLBACK_PAYMENT_PHONE,
      reservationFee: DEFAULT_RESERVATION_FEE,
      instructions: DEFAULT_INSTRUCTIONS,
      acceptedMethods: DEFAULT_ACCEPTED_METHODS,
      source: 'admin_default',
    };
  }

  const agentPaywall = await fetchAgentPaywallSettings(normalizedListing.owner_id);

  if (agentPaywall?.payment_phone?.trim()) {
    return {
      agentId: normalizedListing.owner_id,
      listingId: normalizedListing.id,
      listingTitle: normalizedListing.title,
      paymentPhone: agentPaywall.payment_phone,
      reservationFee: Number(agentPaywall.reservation_fee) || DEFAULT_RESERVATION_FEE,
      instructions: agentPaywall.instructions ?? DEFAULT_INSTRUCTIONS,
      acceptedMethods: agentPaywall.accepted_methods?.length
        ? agentPaywall.accepted_methods
        : DEFAULT_ACCEPTED_METHODS,
      source: 'agent',
    };
  }

  const adminPhone = await fetchAdminPaymentPhone();

  return {
    agentId: normalizedListing.owner_id,
    listingId: normalizedListing.id,
    listingTitle: normalizedListing.title,
    paymentPhone: adminPhone,
    reservationFee: DEFAULT_RESERVATION_FEE,
    instructions: DEFAULT_INSTRUCTIONS,
    acceptedMethods: DEFAULT_ACCEPTED_METHODS,
    source: 'admin_default',
  };
};
