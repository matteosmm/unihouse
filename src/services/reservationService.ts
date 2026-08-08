import { supabase } from '../config/supabase';

/** Mobile money networks Bila accepts in Zambia. */
export type MobileNetwork = 'airtel' | 'mtn' | 'zamtel';

export type ReservationStatus =
  | 'awaiting_payment'
  | 'paid'
  | 'cancelled'
  | 'expired'
  | 'refunded';

/** Bila collection states. Only 'successful' releases the house. */
export type PaymentStatus = 'pending' | 'successful' | 'failed' | 'cancelled';

/** How the K240 owed to the BH Assistance was settled, if it has been. */
export type BalanceStatus = 'unpaid' | 'paid_in_app' | 'paid_in_person';

export interface Reservation {
  id: string;
  listing_id: string;
  student_id: string;
  agent_id: string;
  reporting_date: string;
  status: ReservationStatus;
  fee_ngwee: number;
  paid_at: string | null;
  created_at: string;
  balance_status?: BalanceStatus;
  balance_settled_at?: string | null;
}

export interface UnlockedDetails {
  latitude: number;
  longitude: number;
  landlord_phone: string | null;
  agent_id: string;
  agent_name: string;
  agent_phone: string | null;
  /** Set once the student confirms entry; access closes at the end of that day. */
  checked_in_at: string | null;
}

export interface AgentEarnings {
  total_earned_ngwee: number;
  settled_ngwee: number;
  pending_ngwee: number;
  reservation_count: number;
}

/** Money is stored in ngwee. Format only at the edge, never in arithmetic. */
export const formatKwacha = (ngwee: number): string =>
  `K${(ngwee / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

/**
 * What the student pays to reserve. K10 - it unlocks the location and the
 * assistance's contact details, and the platform keeps all of it.
 */
export const getReservationFee = async (): Promise<number> => {
  const { data } = await supabase
    .from('reservation_settings')
    .select('reservation_fee_ngwee')
    .eq('id', 1)
    .maybeSingle();
  return data?.reservation_fee_ngwee ?? 1000;
};

/**
 * What the student still owes the BH Assistance after reserving. K240, settled
 * between the two of them - in person, or through the app.
 */
export const getBalanceFee = async (): Promise<number> => {
  const { data } = await supabase
    .from('reservation_settings')
    .select('balance_fee_ngwee')
    .eq('id', 1)
    .maybeSingle();
  return data?.balance_fee_ngwee ?? 24000;
};

/** The student's live reservation for a listing, if any. */
export const getReservationForListing = async (
  listingId: string,
  studentId: string
): Promise<Reservation | null> => {
  const { data } = await supabase
    .from('reservations')
    .select('*')
    .eq('listing_id', listingId)
    .eq('student_id', studentId)
    .in('status', ['awaiting_payment', 'paid'])
    .maybeSingle();
  return (data as Reservation) ?? null;
};

export const getMyReservations = async (studentId: string) => {
  const { data, error } = await supabase
    .from('reservations')
    .select('*, listing:listings(id, title, location, images, price)')
    .eq('student_id', studentId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
};

/**
 * Create the reservation. It starts 'awaiting_payment' and only the payment
 * webhook can promote it â€” the app cannot mark itself paid.
 */
export const createReservation = async (params: {
  listingId: string;
  studentId: string;
  agentId: string;
  reportingDate: string; // YYYY-MM-DD
}): Promise<Reservation> => {
  const fee = await getReservationFee();

  const { data, error } = await supabase
    .from('reservations')
    .insert({
      listing_id: params.listingId,
      student_id: params.studentId,
      agent_id: params.agentId,
      reporting_date: params.reportingDate,
      fee_ngwee: fee,
      status: 'awaiting_payment',
    })
    .select()
    .single();

  if (error) throw error;
  return data as Reservation;
};

export interface InitiateResult {
  status: PaymentStatus | 'otp-required' | 'pay-offline';
  reference: string;
  payment_id: string;
  amount_kwacha?: number;
  message?: string;
  /**
   * True when the edge function is pointed at Bila's sandbox.
   *
   * Sandbox ACCEPTS the collection and answers 'pending', but never prompts a
   * real handset and never fires a real webhook - so the payment can never
   * complete. Indistinguishable from a genuine "waiting for approval" unless
   * the server says so, which is why it is reported here.
   */
  sandbox?: boolean;
  provider_status?: string;
}

/**
 * How long to wait on an edge function before giving up.
 *
 * `supabase.functions.invoke` has no timeout of its own: if the function
 * stalls - a hung call to the payment provider, a cold start that never
 * finishes - the promise simply never settles and the user watches a spinner
 * with no error and no way out.
 */
const FUNCTION_TIMEOUT_MS = 40000;

const invokeWithTimeout = async (
  slug: string,
  body: Record<string, unknown>,
  timeoutMs: number = FUNCTION_TIMEOUT_MS
) => {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('The payment service did not respond. Check your connection and try again.')),
      timeoutMs
    );
  });

  try {
    return await Promise.race([supabase.functions.invoke(slug, { body }), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

/**
 * Pull the real reason out of a Supabase Functions error.
 *
 * supabase-js reports every non-2xx as the same opaque string, "Edge Function
 * returned a non-2xx status code", and hides the body on `error.context`.
 * Without unwrapping it the user is told nothing at all â€” the function may
 * have said "Bila is not configured yet" or "Reservation not found" and none
 * of it reaches the screen.
 */
const describeFunctionError = async (error: any, fallback: string): Promise<string> => {
  const res = error?.context;

  // 404 means the function was never deployed, which is worth saying plainly
  // rather than leaving as a mystery.
  if (res?.status === 404) {
    return 'The payment service is not deployed yet. Deploy the bila-payments function.';
  }

  try {
    if (typeof res?.json === 'function') {
      const body = await res.json();
      const detail = body?.detail ? ` ${body.detail}` : '';
      if (body?.error) return `${body.error}.${detail}`.trim();
    } else if (typeof res?.text === 'function') {
      const text = await res.text();
      if (text) return text;
    }
  } catch {
    // Body already consumed or not JSON â€” fall through.
  }

  if (res?.status) return `${fallback} (HTTP ${res.status})`;
  return error?.message || fallback;
};

/**
 * Ask Bila to prompt the student's handset. Confirmation never comes back
 * through this call â€” it arrives on the server webhook â€” so the UI must
 * watch the reservation rather than trust this response.
 */
export const initiatePayment = async (params: {
  reservationId: string;
  msisdn: string;
  network: MobileNetwork;
  /**
   * 'reservation' is the K10 that unlocks the listing. 'balance' is the K240
   * owed to the BH Assistance, which passes through the platform wallet only
   * because Bila cannot move money between two customers directly - the
   * platform keeps none of it.
   */
  kind?: 'reservation' | 'balance';
}): Promise<InitiateResult> => {
  // Bare function slug plus an `action` in the body. Supabase function slugs
  // cannot contain "/", so routing on the path made the deploy step easy to
  // get wrong; the action travels in the payload instead.
  const { data, error } = await invokeWithTimeout('bila-payments', {
    action: 'initiate',
    reservation_id: params.reservationId,
    msisdn: params.msisdn,
    network: params.network,
    kind: params.kind ?? 'reservation',
  });

  if (error) {
    throw new Error(await describeFunctionError(error, 'Could not start the payment'));
  }
  if ((data as any)?.error) throw new Error((data as any).error);

  const result = data as InitiateResult;

  if (result?.sandbox) {
    console.warn(
      '[PAY] bila-payments is running against the SANDBOX. No prompt will reach the handset ' +
        'and no webhook will fire. Set BILA_ENV=live (and a live sk_live_ key) in Supabase secrets.'
    );
  }

  return result;
};

/** Latest attempt for a reservation, for showing progress or a failure reason. */
export const getLatestPayment = async (reservationId: string) => {
  const { data } = await supabase
    .from('reservation_payments')
    .select('*')
    .eq('reservation_id', reservationId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
};

/**
 * Wait for the webhook to mark the reservation paid.
 *
 * Polls rather than subscribing: a realtime subscription would need RLS to
 * expose the row on UPDATE, and this runs for at most a couple of minutes on
 * one screen. Resolves false on timeout â€” the payment may still land later,
 * so the caller must not treat that as failure.
 */
/**
 * Ask the server to confirm the payment with Bila directly.
 *
 * The webhook is the fast path but not the only one â€” it can be rejected,
 * delayed or lost. Bila always knows the true state, so this closes the gap.
 */
export const verifyPayment = async (reservationId: string) => {
  const { data, error } = await invokeWithTimeout('bila-payments', {
    action: 'verify',
    reservation_id: reservationId,
  });
  if (error) throw new Error(await describeFunctionError(error, 'Could not verify the payment'));
  return data as { status: string; settled?: boolean; sandbox?: boolean };
};

export const waitForPayment = async (
  reservationId: string,
  opts: { timeoutMs?: number; intervalMs?: number; signal?: { cancelled: boolean } } = {}
): Promise<boolean> => {
  const timeoutMs = opts.timeoutMs ?? 120000;
  const intervalMs = opts.intervalMs ?? 3000;
  const deadline = Date.now() + timeoutMs;
  let tick = 0;

  while (Date.now() < deadline) {
    if (opts.signal?.cancelled) return false;

    const { data } = await supabase
      .from('reservations')
      .select('status')
      .eq('id', reservationId)
      .maybeSingle();

    if (data?.status === 'paid') return true;

    const payment = await getLatestPayment(reservationId);
    if (payment?.status === 'failed') {
      throw new Error(payment.failure_reason || 'The payment was declined.');
    }

    // Every few ticks, ask Bila rather than only waiting on the webhook.
    // Bila settles these in under a minute, so a payment that has actually
    // gone through is picked up here even when the callback never arrives.
    tick += 1;
    if (tick % 3 === 0) {
      try {
        const result = await verifyPayment(reservationId);
        if (result?.status === 'successful') return true;
      } catch {
        // Verification is best-effort; keep polling the reservation.
      }
    }

    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
};

/**
 * Coordinates and contact details. Throws unless the caller has a PAID
 * reservation â€” the check lives in the database, so hiding the button is a
 * courtesy rather than the actual protection.
 */
export const getUnlockedDetails = async (listingId: string): Promise<UnlockedDetails> => {
  const { data, error } = await supabase.rpc('get_unlocked_listing_details', {
    p_listing_id: listingId,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('Details are not available yet.');
  return row as UnlockedDetails;
};

/**
 * Confirm the student has entered the house.
 *
 * Closes the contact/location window at the end of today. Idempotent â€” the
 * database keeps the first timestamp, so confirming twice cannot extend it.
 */
/**
 * Wait for the K240 to be marked settled.
 *
 * Watches `balance_status` rather than the payment row, for the same reason
 * the reservation wait watches the reservation: only the server can settle it,
 * and the webhook is not the only path in.
 */
export const waitForBalancePayment = async (
  reservationId: string,
  opts: { timeoutMs?: number; intervalMs?: number; signal?: { cancelled: boolean } } = {}
): Promise<boolean> => {
  const timeoutMs = opts.timeoutMs ?? 120000;
  const intervalMs = opts.intervalMs ?? 3000;
  const deadline = Date.now() + timeoutMs;
  let tick = 0;

  while (Date.now() < deadline) {
    if (opts.signal?.cancelled) return false;

    const { data } = await supabase
      .from('reservations')
      .select('balance_status')
      .eq('id', reservationId)
      .maybeSingle();

    if (data?.balance_status && data.balance_status !== 'unpaid') return true;

    const payment = await getLatestPayment(reservationId);
    if (payment?.status === 'failed') {
      throw new Error(payment.failure_reason || 'The payment was declined.');
    }

    tick += 1;
    if (tick % 3 === 0) {
      try {
        await verifyPayment(reservationId);
      } catch {
        // Best effort; keep watching the reservation.
      }
    }

    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return false;
};

/**
 * Record that the K240 changed hands in cash.
 *
 * Either the student or the assistance can record it - either might be the one
 * holding a phone when the money moves. This is a note both parties can see,
 * not proof: the app has no way to know whether cash actually changed hands,
 * and the screen says so rather than implying otherwise.
 */
export const markBalancePaidInPerson = async (reservationId: string): Promise<void> => {
  const { error } = await supabase.rpc('mark_balance_paid_in_person', {
    p_reservation_id: reservationId,
  });
  if (error) throw error;
};

export const confirmCheckIn = async (reservationId: string): Promise<string> => {
  const { data, error } = await supabase.rpc('confirm_check_in', {
    p_reservation_id: reservationId,
  });
  if (error) throw error;
  return data as string;
};

export const getAgentEarnings = async (agentId: string): Promise<AgentEarnings> => {
  const { data, error } = await supabase.rpc('get_agent_earnings', { p_agent_id: agentId });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return (
    row ?? { total_earned_ngwee: 0, settled_ngwee: 0, pending_ngwee: 0, reservation_count: 0 }
  );
};

export const getMyPayouts = async () => {
  const { data, error } = await supabase
    .from('payouts')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
};

/** Confirm a mobile money number belongs to who the agent thinks it does. */
export const resolvePayoutAccount = async (phone: string, operator: MobileNetwork) => {
  const { data, error } = await supabase.functions.invoke('bila-payouts', {
    body: { action: 'resolve', phone, operator },
  });
  if (error) {
    throw new Error(await describeFunctionError(error, 'Could not verify that number'));
  }
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as { account_name: string | null; phone: string; operator: string };
};

export const savePayoutDetails = async (params: {
  agentId: string;
  msisdn: string;
  operator: MobileNetwork;
  accountName?: string | null;
}) => {
  const { error } = await supabase
    .from('users')
    .update({
      payout_msisdn: params.msisdn,
      payout_operator: params.operator,
      payout_name: params.accountName ?? null,
      payout_verified: !!params.accountName,
    })
    .eq('id', params.agentId);
  if (error) throw error;
};

export const getMyReview = async (reservationId: string) => {
  const { data } = await supabase
    .from('reservation_reviews')
    .select('*')
    .eq('reservation_id', reservationId)
    .maybeSingle();
  return data;
};

export const submitReview = async (params: {
  reservationId: string;
  studentId: string;
  agentId: string;
  rating: number;
  comment?: string;
  matchedListing?: boolean | null;
}) => {
  const { error } = await supabase.from('reservation_reviews').insert({
    reservation_id: params.reservationId,
    student_id: params.studentId,
    agent_id: params.agentId,
    rating: params.rating,
    comment: params.comment?.trim() || null,
    matched_listing: params.matchedListing ?? null,
  });
  if (error) throw error;
};

/** The BH Assistance's single reply to a review. */
export const respondToReview = async (reviewId: string, response: string) => {
  const { error } = await supabase
    .from('reservation_reviews')
    .update({ agent_response: response.trim(), responded_at: new Date().toISOString() })
    .eq('id', reviewId);
  if (error) throw error;
};

export const getAgentReviews = async (agentId: string) => {
  const { data, error } = await supabase
    .from('reservation_reviews')
    .select('*, student:users!student_id(full_name, avatar_url)')
    .eq('agent_id', agentId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
};
