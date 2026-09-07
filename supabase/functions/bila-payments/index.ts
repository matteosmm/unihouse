// Bila reservation payments - initiate + webhook
//
// Implemented against Bila's OpenAPI spec:
//   https://docs.usebila.com/docs/api-reference/openapi.json
//
//   POST {base}/bila/collections/mobile-money
//   auth:   x-api-key header
//   amount: MAJOR units (kwacha). We store ngwee, so we divide by 100 here.
//           This is the only place the two unit systems meet.
//   status: pending | successful | failed | otp-required | pay-offline
//   webhook events: collection.pending | collection.completed | collection.failed
//
// ONE THING STILL UNCONFIRMED
//   Bila documents a "Rotate webhook signing secret" endpoint, so webhooks
//   are signed - but the OpenAPI spec does not say which header carries the
//   signature or how it is computed. verifySignature() below fails CLOSED
//   and logs the headers actually received, so the first real webhook tells
//   us the header name. Do not relax it to open: an unverified webhook URL
//   lets anyone mark reservations paid for free.
//
// WHY THE AMOUNT IS READ FROM THE DATABASE
//   The client sends a reservation id, never a price. If the client supplied
//   the amount, a modified app could reserve a house for one ngwee.

declare const Deno: { env: { get: (k: string) => string | undefined } };
declare const EdgeRuntime: { waitUntil: (work: Promise<unknown>) => void };

// @ts-ignore remote URL import, resolved by Deno at runtime
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
// @ts-ignore remote URL import, resolved by Deno at runtime
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const BILA_SANDBOX_URL = 'https://sandbox.usebila.com/api/v1';
const BILA_LIVE_URL    = 'https://api.usebila.com/api/v1';

// Defaults to sandbox on purpose: an unset variable must never mean
// "charge real money".
const BILA_ENV      = Deno.env.get('BILA_ENV') ?? 'sandbox';
const BILA_BASE_URL = Deno.env.get('BILA_BASE_URL')
  ?? (BILA_ENV === 'live' ? BILA_LIVE_URL : BILA_SANDBOX_URL);

// Server-to-server calls use the SECRET key. The publishable key (pk_...)
// is client-side only and cannot authorise a collection.
const BILA_SECRET_KEY     = Deno.env.get('BILA_SECRET_KEY') ?? '';
const BILA_WALLET_ID      = Deno.env.get('BILA_WALLET_ID') ?? '';
const BILA_WEBHOOK_SECRET = Deno.env.get('BILA_WEBHOOK_SECRET') ?? '';

// Bila requires a LOWERCASE ISO code and rejects 'ZM' with
// "country must be one of the following values: zm, ng".
const BILA_COUNTRY = 'zm';

/**
 * Whether we are talking to the sandbox.
 *
 * This matters enormously to the caller and is invisible from the outside:
 * sandbox ACCEPTS a collection and answers 'pending', but never prompts a real
 * handset and never fires a real webhook. The app then sits on a spinner until
 * it times out, with nothing to show for it. Reporting this back lets the
 * screen say so instead of pretending a prompt is on its way.
 */
const IS_SANDBOX = BILA_BASE_URL.includes('sandbox');

/**
 * Cap on the outbound call to Bila.
 *
 * Without it a stalled provider holds the request open until the platform
 * kills it, and the app shows an indefinite spinner with no error.
 */
const BILA_TIMEOUT_MS = 30000;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const admin = () =>
  createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });

/**
 * Our idempotency key. Sent as `reference`, echoed back on the webhook.
 *
 * The prefix is load-bearing. Bila delivers every event to one endpoint, so the
 * prefix is how the webhook tells a reservation from an agent payout from a
 * marketplace subscription when the event name is missing:
 *   UH- reservation   PO- agent payout   MS- marketplace subscription
 *   TB- transport collection             TP- transport driver payout
 */
const makeReference = (id: string, prefix = 'UH') =>
  `${prefix}-${id.slice(0, 8)}-${Date.now().toString(36).toUpperCase()}`;

const MARKETPLACE_PREFIX = 'MS-';
const TRANSPORT_PREFIX = 'TB-';
const TRANSPORT_PAYOUT_PREFIX = 'TP-';
const TRANSPORT_REFUND_PREFIX = 'TR-';

async function transportCollectionsEnabled(db: any): Promise<boolean> {
  const { data, error } = await db.from('transport_payment_health').select('collections_enabled').eq('id', true).single();
  return !error && data?.collections_enabled === true;
}

async function triggerTransportRefund(db: any, refundId: string): Promise<void> {
  const { data, error } = await db.rpc('claim_transport_refund', { p_refund_id: refundId });
  if (error) throw error;
  const refund = data?.[0];
  if (!refund) return;
  try {
    const response = await fetch(`${BILA_BASE_URL}/bila/transfers/mobile-money`, {
      method: 'POST', signal: AbortSignal.timeout(BILA_TIMEOUT_MS),
      headers: { 'x-api-key': BILA_SECRET_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: refund.amount_ngwee / 100, reference: refund.reference,
        phone: refund.msisdn, operator: refund.operator, country: BILA_COUNTRY,
        narration: 'UniHouse transport refund', walletId: BILA_WALLET_ID }),
    });
    const out = await response.json();
    const status = out?.data?.status;
    const successful = ['successful', 'completed'].includes(status);
    // Only an explicit rejection is a known failure. An HTTP error without a
    // structured rejection may have happened after the transfer was accepted.
    const failed = out?.status === false || status === 'failed';
    if (successful || failed) {
      const { error: settleError } = await db.rpc('settle_transport_refund', {
        p_reference: refund.reference, p_provider_ref: out?.data?.id ?? null,
        p_success: successful, p_reason: successful ? null : out?.message ?? 'Transfer rejected', p_payload: out,
      });
      if (settleError) throw settleError;
    } else {
      await db.from('transport_refunds').update({ provider_ref: out?.data?.id ?? null, provider_payload: out }).eq('id', refund.id);
    }
  } catch (error) {
    // Never retry a transfer with an unknown outcome. Reconcile it first.
    await db.from('transport_refunds').update({ failure_reason: 'Transfer outcome unconfirmed; support must reconcile before retrying.' }).eq('id', refund.id);
    console.error('[bila] refund transfer requires reconciliation', error);
  }
}

async function triggerBookingRefunds(db: any, bookingId: string): Promise<void> {
  const { data } = await db.from('transport_refunds').select('id').eq('booking_id', bookingId).eq('status', 'pending');
  for (const refund of data ?? []) await triggerTransportRefund(db, refund.id);
}

async function cancelTransport(raw: string, req: Request): Promise<Response> {
  if (!(await callerId(req))) return json({ error: 'Sign in and retry.' }, 401);
  const { booking_id, trip_id } = JSON.parse(raw || '{}');
  if (Boolean(booking_id) === Boolean(trip_id)) return json({ error: 'Supply one booking or trip.' }, 400);
  const callerDb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization')! } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await callerDb.rpc(trip_id ? 'cancel_transport_trip' : 'cancel_transport_booking',
    trip_id ? { p_trip_id: trip_id } : { p_booking_id: booking_id });
  if (error) return json({ error: error.message }, 400);
  // Cancellation commits independently of transfer availability. The ledger
  // survives client disconnection and can be resumed by the settlement action.
  const db = admin();
  const settleCancelledBookings = async () => {
    if (booking_id) return triggerBookingRefunds(db, booking_id);
    const { data: bookings, error: lookupError } = await db.from('transport_bookings').select('id').eq('trip_id', trip_id).eq('payment_status', 'refund_pending');
    if (lookupError) throw lookupError;
    for (const booking of bookings ?? []) await triggerBookingRefunds(db, booking.id);
  };
  EdgeRuntime.waitUntil(settleCancelledBookings().catch(error => console.error('[bila] queued refunds await settlement check', error)));
  return json({ cancelled: true, message: 'Cancellation saved. Eligible refunds appear under My bookings. A refund remains pending until confirmed by mobile money.' });
}

async function processTransportSettlements(req: Request): Promise<Response> {
  const internal = isServiceRole(req);
  const caller = internal ? null : await callerId(req);
  if (!internal && !caller) return json({ error: 'Sign in and retry.' }, 401);
  const db = admin();
  const { data: profile } = caller ? await db.from('users').select('role').eq('id', caller).single() : { data: null };
  const staff = internal || profile?.role === 'admin';
  let payouts = db.from('transport_payouts').select('booking_id').in('status', ['pending', 'failed']).order('created_at').limit(1);
  let refunds = db.from('transport_refunds').select('id').eq('status', 'pending').order('created_at').limit(1);
  if (!staff) { payouts = payouts.eq('provider_id', caller); refunds = refunds.eq('student_id', caller); }
  const [p, r] = await Promise.all([payouts, refunds]);
  if (p.error || r.error) return json({ error: 'Could not load outstanding settlements.' }, 500);
  for (const payout of p.data ?? []) await triggerTransportPayout(db, payout.booking_id);
  for (const refund of r.data ?? []) await triggerTransportRefund(db, refund.id);
  return json({ message: 'Settlement check complete. Refresh to see the confirmed status.' });
}

/**
 * Pay the BH Assistance their K240 for this reservation, right away.
 *
 * Deliberately fire-and-forget: the student's payment is already settled and
 * must not be reported as failed just because the outbound transfer was slow.
 * If this call does not land, the row stays 'pending' and the hourly sweep in
 * bila-payouts picks it up.
 */
async function triggerPayout(db: any, reservationId: string): Promise<void> {
  try {
    const { data: rows } = await db
      .from('reservation_ledger')
      .select('id')
      .eq('reservation_id', reservationId)
      .eq('beneficiary', 'agent')
      .eq('payout_status', 'pending')
      .limit(1);

    const ledgerId = rows?.[0]?.id;
    if (!ledgerId) return;

    await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/bila-payouts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: 'run', ledger_id: ledgerId }),
    });
  } catch (e) {
    // Swallowed on purpose - the sweep is the safety net.
    console.error('[bila] immediate payout trigger failed; sweep will retry', e);
  }
}

/**
 * Send the complete transport fare to the driver whose trip was booked.
 * The claim RPC changes the payout to processing before Bila is called, so
 * webhook delivery and a manual status check cannot pay the same fare twice.
 */
async function triggerTransportPayout(db: any, bookingId: string): Promise<void> {
  await triggerBookingRefunds(db, bookingId);
  const { data: claimed, error: claimError } = await db.rpc('claim_transport_payout', {
    p_booking_id: bookingId,
  });

  if (claimError) {
    console.error('[bila] could not claim transport payout', claimError);
    return;
  }

  const payout = Array.isArray(claimed) ? claimed[0] : claimed;
  if (!payout?.payout_id) return;

  try {
    const res = await fetch(`${BILA_BASE_URL}/bila/transfers/mobile-money`, {
      method: 'POST',
      signal: AbortSignal.timeout(BILA_TIMEOUT_MS),
      headers: {
        'x-api-key': BILA_SECRET_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: payout.amount_ngwee / 100,
        reference: payout.reference,
        phone: payout.msisdn,
        operator: String(payout.operator).toLowerCase(),
        country: BILA_COUNTRY,
        narration: 'UniHouse transport fare - paid directly to driver',
        ...(BILA_WALLET_ID ? { walletId: BILA_WALLET_ID } : {}),
        ...(payout.recipient_name ? { recipientName: payout.recipient_name } : {}),
      }),
    });

    const out = await res.json().catch(() => ({}));
    if (out?.status === false || out?.data?.status === 'failed') {
      if (/transfers.*disabled/i.test(out?.message ?? '')) {
        await db.from('transport_payment_health').update({ collections_enabled: false, updated_at: new Date().toISOString() }).eq('id', true);
      }
      await db.rpc('settle_transport_payout', {
        p_reference: payout.reference,
        p_provider_ref: out?.data?.id ?? null,
        p_success: false,
        p_reason: out?.message ?? `Bila returned HTTP ${res.status}`,
        p_payload: out,
      });
      return;
    }

    const status = out?.data?.status;
    if (status === 'successful' || status === 'completed') {
      await db.rpc('settle_transport_payout', {
        p_reference: payout.reference,
        p_provider_ref: out?.data?.id ?? null,
        p_success: true,
        p_reason: null,
        p_payload: out,
      });
      return;
    }

    await db
      .from('transport_payouts')
      .update({ provider_ref: out?.data?.id ?? null, provider_payload: out })
      .eq('id', payout.payout_id);
  } catch (e) {
    // A timeout is ambiguous: the transfer may have reached Bila. Keeping the
    // row processing prevents an unsafe automatic duplicate transfer.
    await db
      .from('transport_payouts')
      .update({ failure_reason: `UNCONFIRMED: ${e instanceof Error ? e.message : String(e)}` })
      .eq('id', payout.payout_id);
    console.error('[bila] transport payout outcome is unconfirmed', e);
  }
}

/**
 * Resolve which operation to run.
 *
 * Accepts either form so deployment never depends on URL shape:
 *   - a trailing path segment  .../bila-payments/initiate
 *   - an "action" field in the JSON body
 *
 * The body form is what the app uses. A Supabase function slug cannot
 * contain "/", so anything path-based is easy to get wrong when deploying
 * by hand; reading the body removes that whole class of mistake.
 *
 * Returns the action plus the already-read raw body, because a request body
 * can only be consumed once.
 */
async function resolveAction(req: Request): Promise<{ action: string; raw: string }> {
  const raw = await req.text();

  let bodyAction: string | undefined;
  try {
    bodyAction = raw ? JSON.parse(raw)?.action : undefined;
  } catch {
    // Not JSON (a webhook could be anything) — fall back to the path.
  }

  const last = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? '';
  const pathAction = last === 'bila-payments' ? '' : last;

  return { action: bodyAction || pathAction, raw };
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const { action, raw } = await resolveAction(req);

    // config and wallets report merchant configuration and the live account
    // list. Neither is needed by the app at runtime; both are operator
    // diagnostics, so they are service-role only.
    if (action === 'config') {
      if (!isServiceRole(req)) return json({ error: 'Forbidden' }, 403);
      return config();
    }
    if (action === 'wallets') {
      if (!isServiceRole(req)) return json({ error: 'Forbidden' }, 403);
      return await wallets();
    }

    if (action === 'initiate') return await initiate(raw, req);
    if (action === 'verify') return await verify(raw, req);
    if (action === 'initiate_transport') return await initiateTransport(raw, req);
    if (action === 'verify_transport') return await verifyTransport(raw, req);
    if (action === 'cancel_transport') return await cancelTransport(raw, req);
    if (action === 'process_transport_settlements') return await processTransportSettlements(req);
    if (action === 'configure_transport_payout') return await configureTransportPayout(raw, req);
    if (action === 'subscribe_marketplace') return await subscribeMarketplace(raw, req);
    if (action === 'verify_marketplace') return await verifyMarketplace(raw, req);
    if (action === 'webhook') return await webhook(req, raw);

    // A signed webhook may arrive with no action marker at all; anything
    // carrying a reference is treated as one.
    if (!action && raw.includes('reference')) return await webhook(req, raw);

    return json(
      { error: 'Unknown action. Send { "action": "initiate" } or POST to /webhook.' },
      404
    );
  } catch (e) {
    console.error('[bila] unhandled', e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});

// ------------------------------------------------------------
// POST { action: 'config' }
//
// Answers "am I on test or live?" - which is otherwise unanswerable, because
// Supabase never lets a secret's value be read back, not in the dashboard and
// not through the CLI. Sandbox and live behave identically from the app's side
// right up until the handset never rings, so this has to come from the server.
//
// Reports only SHAPE, never a value: which environment the URL points at, and
// whether the key is a test or live one from its prefix. No part of any secret
// is returned.
// ------------------------------------------------------------
function config(): Response {
  const keyType = !BILA_SECRET_KEY
    ? 'missing'
    : BILA_SECRET_KEY.startsWith('sk_live_')
      ? 'live'
      : BILA_SECRET_KEY.startsWith('sk_test_')
        ? 'test'
        : BILA_SECRET_KEY.startsWith('pk_')
          ? 'publishable-key-WRONG'
          : 'unrecognised';

  // A live key against the sandbox URL (or the reverse) fails auth on every
  // call, so the mismatch matters as much as either value on its own.
  const environment = IS_SANDBOX ? 'sandbox' : 'live';
  const matched = (environment === 'live') === (keyType === 'live');

  return json({
    environment,
    base_url: BILA_BASE_URL,
    key_type: keyType,
    key_matches_environment: keyType === 'missing' ? false : matched,
    wallet_configured: Boolean(BILA_WALLET_ID),
    webhook_secret_configured: Boolean(BILA_WEBHOOK_SECRET),
    bila_env_var: Deno.env.get('BILA_ENV') ?? '(unset - defaults to sandbox)',
  });
}

// ------------------------------------------------------------
// POST { action: 'wallets' }
//
// Lists the wallets the CONFIGURED key can see, and says whether the wallet id
// we actually send is among them.
//
// NOTE ON THE ENDPOINT
//   Bila's dashboard calls these "wallets", but the API resource is
//   /bila/accounts - there is no /bila/wallets, and asking for one returns
//   "Cannot GET /api/v1/bila/wallets". The collection payload still names the
//   field walletId, and it wants the account's UUID.
//
// Wallets are per-environment: a sandbox id does not exist on live, and Bila
// rejects the collection with "wallet not found" before the handset is ever
// contacted. Reading the id off the dashboard is not proof either - it may be
// showing a different environment than the key belongs to. Asking with the
// real key is the only authoritative answer.
// ------------------------------------------------------------
async function wallets(): Promise<Response> {
  if (!BILA_SECRET_KEY) return json({ error: 'Bila is not configured' }, 501);

  try {
    const res = await fetch(`${BILA_BASE_URL}/bila/accounts`, {
      method: 'GET',
      signal: AbortSignal.timeout(BILA_TIMEOUT_MS),
      headers: { 'x-api-key': BILA_SECRET_KEY },
    });

    const body = await res.json().catch(() => ({}));

    if (!res.ok) {
      // Report the raw shape so an unexpected endpoint or payload is visible
      // rather than being swallowed.
      return json({ error: body?.message ?? `Bila returned HTTP ${res.status}`, raw: body }, 502);
    }

    // Paginated: { data: { data: [...], meta: {...} } }
    const list = Array.isArray(body?.data?.data)
      ? body.data.data
      : Array.isArray(body?.data)
        ? body.data
        : [];

    const accounts = list.map((account: any) => ({
      id: account?.id,
      type: account?.type ?? null,
      status: account?.status ?? null,
      currency: account?.currency ?? null,
      available_balance: account?.availableBalance ?? null,
    }));

    return json({
      environment: IS_SANDBOX ? 'sandbox' : 'live',
      configured_wallet_id: BILA_WALLET_ID || null,
      configured_wallet_is_valid: accounts.some((a: any) => a.id === BILA_WALLET_ID),
      available_wallets: accounts,
      // Kept so an unfamiliar response shape can still be read off.
      raw: accounts.length === 0 ? body : undefined,
    });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 502);
  }
}

// ------------------------------------------------------------
// POST /bila-payments/initiate
// Body: { reservation_id, msisdn, network }
// ------------------------------------------------------------
async function initiate(raw: string, req: Request): Promise<Response> {
  const { reservation_id, msisdn, network, kind = 'reservation' } = JSON.parse(raw || '{}');

  if (!reservation_id || !msisdn || !network) {
    return json({ error: 'reservation_id, msisdn and network are required' }, 400);
  }

  // Who is asking. Without this the endpoint was open to the internet: anyone
  // could push a real mobile money debit prompt to any handset in Zambia by
  // supplying someone else's msisdn, and insert unbounded payment rows while
  // doing it.
  const internal = isServiceRole(req);
  const caller = internal ? null : await callerId(req);
  if (!internal && !caller) return json({ error: 'Sign in and retry.' }, 401);
  if (kind !== 'reservation' && kind !== 'balance') {
    return json({ error: 'kind must be reservation or balance' }, 400);
  }

  const db = admin();

  const { data: reservation, error: resErr } = await db
    .from('reservations')
    .select(
      'id, student_id, agent_id, status, fee_ngwee, balance_status, student:users!student_id(full_name)'
    )
    .eq('id', reservation_id)
    .single();

  if (resErr || !reservation) return json({ error: 'Reservation not found' }, 404);

  // Only the student who made the reservation may pay for it. 404 rather than
  // 403 so this cannot be used to test whether a reservation id exists.
  if (caller && reservation.student_id !== caller) {
    return json({ error: 'Reservation not found' }, 404);
  }

  // The two payments have opposite preconditions: the K10 requires an unpaid
  // reservation, the K240 requires a paid one.
  if (kind === 'reservation') {
    if (reservation.status === 'paid') return json({ error: 'Already paid' }, 409);
  } else {
    if (reservation.status !== 'paid') {
      return json({ error: 'Reserve the listing before paying the balance' }, 409);
    }
    if (reservation.balance_status && reservation.balance_status !== 'unpaid') {
      return json({ error: 'The balance is already settled' }, 409);
    }
  }

  const { data: settings } = await db
    .from('reservation_settings')
    .select('reservation_fee_ngwee, balance_fee_ngwee, currency')
    .eq('id', 1)
    .single();

  // Read from the database in both cases. The client never sends an amount -
  // a modified app must not be able to reserve, or settle a K240 balance, for
  // one ngwee.
  //
  // THE LIVE SETTING WINS, not reservations.fee_ngwee. That column freezes the
  // price at the moment the row was created, which made sense when each
  // assistance could set their own fee. The fee is one platform-wide number
  // now, so a row created before the change - or by an app build carrying the
  // old K250 fallback - would otherwise keep charging K250 forever, and the
  // handset prompt would disagree with every screen in the app.
  //
  // fee_ngwee remains the fallback for the case where the settings row is
  // somehow missing, so a reservation is never charged zero.
  const amount_ngwee =
    kind === 'balance'
      ? settings?.balance_fee_ngwee ?? 24000
      : settings?.reservation_fee_ngwee ?? reservation.fee_ngwee ?? 1000;

  const currency = settings?.currency ?? 'ZMW';
  const reference = makeReference(reservation.id);
  const studentName = (reservation as any)?.student?.full_name ?? undefined;

  // Record the attempt BEFORE calling Bila, so a webhook that arrives before
  // our own response still finds a row to settle.
  const { data: payment, error: payErr } = await db
    .from('reservation_payments')
    .insert({
      reservation_id: reservation.id,
      // Which of the two payments this is. settle_reservation_payment branches
      // on it: 'reservation' keeps the K10, 'balance' books the whole amount to
      // the assistance and queues the transfer out.
      kind,
      provider: 'bila',
      reference,
      amount_ngwee,
      currency,
      msisdn,
      network,
      status: 'pending',
    })
    .select()
    .single();

  if (payErr) return json({ error: payErr.message }, 500);

  if (!BILA_SECRET_KEY || !BILA_WALLET_ID) {
    return json(
      {
        error: 'Bila is not configured yet',
        detail: 'Set BILA_SECRET_KEY and BILA_WALLET_ID as Supabase secrets.',
        reference,
        payment_id: payment.id,
      },
      501
    );
  }

  try {
    const res = await fetch(`${BILA_BASE_URL}/bila/collections/mobile-money`, {
      method: 'POST',
      signal: AbortSignal.timeout(BILA_TIMEOUT_MS),
      headers: {
        'x-api-key': BILA_SECRET_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amount_ngwee / 100,   // spec: major units
        reference,
        phone: msisdn,
        // Lowercased for the same reason as country — Bila's enums are
        // case-sensitive and reject anything else outright.
        operator: String(network).toLowerCase(),   // airtel | mtn | zamtel
        country: BILA_COUNTRY,
        walletId: BILA_WALLET_ID,
        narration:
          kind === 'balance'
            ? 'UniHouse boarding house payment'
            : 'UniHouse reservation fee',
        ...(studentName ? { customerName: studentName } : {}),
      }),
    });

    const body = await res.json().catch(() => ({}));

    if (!res.ok || body?.status === false) {
      const reason = body?.message ?? `Bila returned HTTP ${res.status}`;
      await db
        .from('reservation_payments')
        .update({
          status: 'failed',
          failure_reason: reason,
          provider_payload: body,
          completed_at: new Date().toISOString(),
        })
        .eq('id', payment.id);
      return json({ error: reason }, 502);
    }

    const providerRef: string | null = body?.data?.id ?? null;
    const bilaStatus: string = body?.data?.status ?? 'pending';

    // Bila may settle immediately rather than prompting the handset.
    if (bilaStatus === 'successful') {
      await db.rpc('settle_reservation_payment', {
        p_reference: reference,
        p_provider_ref: providerRef,
        p_payload: body,
      });
      await triggerPayout(db, reservation.id);
      return json({ status: 'successful', reference, payment_id: payment.id, sandbox: IS_SANDBOX });
    }

    await db
      .from('reservation_payments')
      .update({ provider_ref: providerRef, provider_payload: body })
      .eq('id', payment.id);

    return json({
      status: bilaStatus,               // pending | otp-required | pay-offline
      reference,
      payment_id: payment.id,
      amount_kwacha: amount_ngwee / 100,
      // The app cannot otherwise tell a sandbox no-op from a live prompt that
      // is genuinely on its way to the handset.
      sandbox: IS_SANDBOX,
      provider_status: bilaStatus,
      message:
        bilaStatus === 'otp-required'
          ? 'Enter the OTP sent to your phone.'
          : 'Approve the payment prompt on your phone.',
    });
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    await db
      .from('reservation_payments')
      .update({
        status: 'failed',
        failure_reason: reason,
        completed_at: new Date().toISOString(),
      })
      .eq('id', payment.id);
    return json({ error: reason }, 502);
  }
}

// ------------------------------------------------------------
// POST { action: 'verify', reservation_id }
//
// Asks Bila directly whether the collection succeeded, and settles it if so.
//
// The webhook is the fast path, but it is not the only truth: it can be
// rejected (Supabase's Verify JWT setting bounces unauthenticated callers
// with a 401), delayed, or lost. Bila always knows the real state, so the
// app polls this as well. Without it a payment can be complete and paid for
// on Bila's side while the reservation sits unpaid forever - which is
// exactly what happened before this existed.
//
// Settlement runs through the same idempotent RPC as the webhook, so a
// verify and a webhook arriving together cannot double-settle or double-pay.
// ------------------------------------------------------------
async function verify(raw: string, req: Request): Promise<Response> {
  const { reservation_id, reference: suppliedRef } = JSON.parse(raw || '{}');

  if (!reservation_id && !suppliedRef) {
    return json({ error: 'reservation_id or reference is required' }, 400);
  }
  if (!BILA_SECRET_KEY) return json({ error: 'Bila is not configured' }, 501);

  const internal = isServiceRole(req);
  const caller = internal ? null : await callerId(req);
  if (!internal && !caller) return json({ error: 'Sign in and retry.' }, 401);

  const db = admin();
  let reference = suppliedRef;

  // Settlement is real: a successful verify releases the house and queues the
  // outbound transfer. Confirm the caller owns the reservation being settled,
  // whether they addressed it by id or by payment reference.
  if (caller) {
    const owningId = reservation_id
      ? reservation_id
      : (
          await db
            .from('reservation_payments')
            .select('reservation_id')
            .eq('reference', suppliedRef)
            .maybeSingle()
        ).data?.reservation_id;

    if (!owningId) return json({ status: 'no_payment' });

    const { data: owner } = await db
      .from('reservations')
      .select('student_id')
      .eq('id', owningId)
      .maybeSingle();

    if (!owner || owner.student_id !== caller) {
      return json({ error: 'Reservation not found' }, 404);
    }
  }

  if (!reference) {
    const { data: payment } = await db
      .from('reservation_payments')
      .select('reference, status')
      .eq('reservation_id', reservation_id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!payment) return json({ status: 'no_payment' });
    if (payment.status === 'successful') return json({ status: 'successful', already: true });
    reference = payment.reference;
  }

  try {
    const res = await fetch(`${BILA_BASE_URL}/bila/collections/status/${encodeURIComponent(reference)}`, {
      method: 'GET',
      signal: AbortSignal.timeout(BILA_TIMEOUT_MS),
      headers: { 'x-api-key': BILA_SECRET_KEY },
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return json({ error: body?.message ?? `Bila returned HTTP ${res.status}` }, 502);
    }

    const status: string = body?.data?.status ?? 'unknown';

    if (status === 'successful') {
      const { data, error } = await db.rpc('settle_reservation_payment', {
        p_reference: reference,
        p_provider_ref: body?.data?.id ?? null,
        p_payload: body,
      });
      if (error) return json({ error: error.message }, 500);

      await triggerPayout(db, data as string);
      return json({ status: 'successful', settled: true, reservation_id: data });
    }

    if (status === 'failed') {
      await db
        .from('reservation_payments')
        .update({
          status: 'failed',
          failure_reason: body?.message ?? 'declined',
          provider_payload: body,
          completed_at: new Date().toISOString(),
        })
        .eq('reference', reference);
    }

    return json({ status, settled: false, sandbox: IS_SANDBOX });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 502);
  }
}

// ------------------------------------------------------------
// POST { action: 'initiate_transport', booking_id, msisdn, network }
//
// The booking amount and owner come from the database. The selected seats are
// already held atomically by hold_transport_seats; payment settlement merely
// promotes those same seats from held to booked and creates the ticket.
// ------------------------------------------------------------
async function initiateTransport(raw: string, req: Request): Promise<Response> {
  const { booking_id, msisdn, network } = JSON.parse(raw || '{}');

  if (!booking_id || !msisdn || !network) {
    return json({ error: 'booking_id, msisdn and network are required' }, 400);
  }
  if (!['airtel', 'mtn', 'zamtel'].includes(String(network).toLowerCase())) {
    return json({ error: 'Choose Airtel, MTN or Zamtel mobile money' }, 400);
  }

  const caller = await callerId(req);
  if (!caller) return json({ error: 'Sign in and retry.' }, 401);

  const db = admin();
  if (!(await transportCollectionsEnabled(db))) {
    return json({ error: 'Transport payments are temporarily paused because mobile money transfers to providers are unavailable. You have not been charged for this attempt.' }, 503);
  }
  await db.rpc('expire_transport_holds', { p_trip_id: null });

  const { data: booking, error: bookingError } = await db
    .from('transport_bookings')
    .select('id, trip_id, student_id, status, amount_ngwee, hold_expires_at, passenger_name')
    .eq('id', booking_id)
    .maybeSingle();

  if (bookingError) return json({ error: bookingError.message }, 500);
  if (!booking || booking.student_id !== caller) return json({ error: 'Booking not found' }, 404);
  if (!['held', 'payment_pending'].includes(booking.status)) {
    return json({ error: 'This seat hold is no longer payable' }, 409);
  }
  if (!booking.hold_expires_at || new Date(booking.hold_expires_at).getTime() <= Date.now()) {
    return json({ error: 'The seat hold has expired. Select your seats again.' }, 409);
  }
  if (!booking.amount_ngwee || booking.amount_ngwee <= 0) {
    return json({ error: 'The booking amount is invalid' }, 409);
  }

  const { data: trip } = await db
    .from('transport_trips')
    .select('provider_id, departure_at, status')
    .eq('id', booking.trip_id)
    .maybeSingle();

  if (!trip || !['open', 'full'].includes(trip.status) || !Number.isFinite(Date.parse(trip.departure_at)) || Date.parse(trip.departure_at) <= Date.now()) {
    return json({ error: 'Booking closed: this trip has reached its scheduled departure time or is no longer available.' }, 409);
  }

  const { data: driver } = trip?.provider_id
    ? await db
        .from('transport_providers')
        .select('user_id, display_name, status, payment_phone, payout_operator, payout_name, payout_verified_at')
        .eq('user_id', trip.provider_id)
        .maybeSingle()
    : { data: null };

  if (
    !driver ||
    driver.status !== 'verified' ||
    !driver.payment_phone?.trim() ||
    !driver.payout_operator ||
    !driver.payout_name?.trim() ||
    !driver.payout_verified_at
  ) {
    return json({
      error: 'This driver has not verified the mobile money account that receives fares yet.',
    }, 409);
  }

  const reference = makeReference(booking.id, 'TB');
  const normalizedNetwork = String(network).toLowerCase();

  const { data: payment, error: paymentError } = await db
    .from('transport_payments')
    .insert({
      booking_id: booking.id,
      student_id: caller,
      reference,
      amount_ngwee: booking.amount_ngwee,
      network: normalizedNetwork,
      msisdn: String(msisdn).trim(),
      status: 'pending',
      recipient_id: driver.user_id,
      payout_msisdn: driver.payment_phone.trim(),
      payout_operator: driver.payout_operator,
      recipient_name: driver.payout_name,
    })
    .select()
    .single();

  // The payment insert trigger validates the server clock and atomically moves
  // the booking to payment_pending, without resurrecting a cancelled hold.
  if (paymentError) return json({ error: paymentError.message }, paymentError.code === 'P0001' ? 409 : 500);

  if (!BILA_SECRET_KEY || !BILA_WALLET_ID) {
    return json({
      error: 'Bila is not configured yet',
      detail: 'Set BILA_SECRET_KEY and BILA_WALLET_ID as Supabase secrets.',
      reference,
      payment_id: payment.id,
    }, 501);
  }

  try {
    const res = await fetch(`${BILA_BASE_URL}/bila/collections/mobile-money`, {
      method: 'POST',
      signal: AbortSignal.timeout(BILA_TIMEOUT_MS),
      headers: {
        'x-api-key': BILA_SECRET_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: booking.amount_ngwee / 100,
        reference,
        phone: String(msisdn).trim(),
        operator: normalizedNetwork,
        country: BILA_COUNTRY,
        walletId: BILA_WALLET_ID,
        narration: 'UniHouse student transport ticket',
        ...(booking.passenger_name ? { customerName: booking.passenger_name } : {}),
      }),
    });

    const body = await res.json().catch(() => ({}));
    if (!res.ok || body?.status === false) {
      const reason = body?.message ?? `Bila returned HTTP ${res.status}`;
      await db.from('transport_payments').update({
        status: 'failed', failure_reason: reason, provider_payload: body, completed_at: new Date().toISOString(),
      }).eq('id', payment.id);
      await db.from('transport_bookings').update({ payment_status: 'failed' }).eq('id', booking.id);
      return json({ error: reason }, 502);
    }

    const providerRef: string | null = body?.data?.id ?? null;
    const status: string = body?.data?.status ?? 'pending';

    if (status === 'successful') {
      const { error: settleError } = await db.rpc('settle_transport_payment', {
        p_reference: reference,
        p_provider_ref: providerRef,
        p_payload: body,
      });
      if (settleError) return json({ error: settleError.message }, 500);
      await triggerTransportPayout(db, booking.id);
    } else {
      await db.from('transport_payments').update({
        provider_ref: providerRef,
        provider_payload: body,
      }).eq('id', payment.id);
    }

    return json({
      status,
      reference,
      payment_id: payment.id,
      amount_kwacha: booking.amount_ngwee / 100,
      sandbox: IS_SANDBOX,
      provider_status: status,
      message: status === 'otp-required'
        ? 'Enter the OTP sent to your phone.'
        : 'Approve the payment prompt on your phone.',
    });
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    await db.from('transport_payments').update({
      status: 'failed', failure_reason: reason, completed_at: new Date().toISOString(),
    }).eq('id', payment.id);
    await db.from('transport_bookings').update({ payment_status: 'failed' }).eq('id', booking.id);
    return json({ error: reason }, 502);
  }
}

// ------------------------------------------------------------
// POST { action: 'verify_transport', booking_id?, reference? }
// ------------------------------------------------------------
async function verifyTransport(raw: string, req: Request): Promise<Response> {
  const { booking_id, reference: suppliedReference } = JSON.parse(raw || '{}');
  const caller = await callerId(req);
  if (!caller) return json({ error: 'Sign in and retry.' }, 401);
  if (!BILA_SECRET_KEY) return json({ error: 'Bila is not configured' }, 501);

  const db = admin();
  let query = db
    .from('transport_payments')
    .select('id, booking_id, student_id, reference, status')
    .eq('student_id', caller)
    .order('created_at', { ascending: false })
    .limit(1);
  query = suppliedReference
    ? query.eq('reference', suppliedReference)
    : query.eq('booking_id', booking_id);

  const { data: payment } = await query.maybeSingle();
  if (!payment) return json({ status: 'no_payment' });
  if (payment.status === 'successful') {
    await triggerTransportPayout(db, payment.booking_id);
    return json({ status: 'successful', already: true, booking_id: payment.booking_id });
  }

  try {
    const res = await fetch(
      `${BILA_BASE_URL}/bila/collections/status/${encodeURIComponent(payment.reference)}`,
      {
        method: 'GET',
        signal: AbortSignal.timeout(BILA_TIMEOUT_MS),
        headers: { 'x-api-key': BILA_SECRET_KEY },
      }
    );
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return json({ error: body?.message ?? `Bila returned HTTP ${res.status}` }, 502);

    const status: string = body?.data?.status ?? 'unknown';
    if (status === 'successful') {
      const { error } = await db.rpc('settle_transport_payment', {
        p_reference: payment.reference,
        p_provider_ref: body?.data?.id ?? null,
        p_payload: body,
      });
      if (error) return json({ error: error.message }, 500);
      await triggerTransportPayout(db, payment.booking_id);
      return json({ status: 'successful', settled: true, booking_id: payment.booking_id });
    }

    if (status === 'failed') {
      await db.from('transport_payments').update({
        status: 'failed', failure_reason: body?.message ?? 'declined',
        provider_payload: body, completed_at: new Date().toISOString(),
      }).eq('id', payment.id);
      await db.from('transport_bookings').update({ payment_status: 'failed' }).eq('id', payment.booking_id);
    }

    return json({ status, settled: false, sandbox: IS_SANDBOX });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 502);
  }
}

// ------------------------------------------------------------
// POST { action: 'configure_transport_payout', phone, operator }
// Resolves the signed-in driver's account with Bila before saving it.
// ------------------------------------------------------------
async function configureTransportPayout(raw: string, req: Request): Promise<Response> {
  const { phone, operator } = JSON.parse(raw || '{}');
  const caller = await callerId(req);
  if (!caller) return json({ error: 'Sign in and retry.' }, 401);
  if (!phone || !operator) return json({ error: 'phone and operator are required' }, 400);

  const normalizedOperator = String(operator).toLowerCase();
  const normalizedPhone = String(phone).replace(/[\s()-]/g, '').trim();
  if (!['airtel', 'mtn', 'zamtel'].includes(normalizedOperator)) {
    return json({ error: 'Choose Airtel, MTN or Zamtel mobile money' }, 400);
  }
  if (!/^\+?260\d{9}$/.test(normalizedPhone) && !/^0\d{9}$/.test(normalizedPhone)) {
    return json({ error: 'Enter a valid Zambian mobile money number' }, 400);
  }
  if (!BILA_SECRET_KEY) return json({ error: 'Bila is not configured' }, 501);

  const db = admin();
  const { data: provider } = await db
    .from('transport_providers')
    .select('user_id, status')
    .eq('user_id', caller)
    .maybeSingle();
  if (!provider || !['pending', 'verified'].includes(provider.status)) {
    return json({ error: 'Transport provider account not found' }, 404);
  }

  try {
    const res = await fetch(`${BILA_BASE_URL}/bila/resolve/mobile-money`, {
      method: 'POST',
      signal: AbortSignal.timeout(BILA_TIMEOUT_MS),
      headers: {
        'x-api-key': BILA_SECRET_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        phone: normalizedPhone,
        operator: normalizedOperator,
        country: BILA_COUNTRY,
      }),
    });

    const out = await res.json().catch(() => ({}));
    if (!res.ok || out?.status === false) {
      return json({ error: out?.message ?? `Bila returned HTTP ${res.status}` }, 502);
    }

    const accountName = out?.data?.accountName?.trim();
    if (!accountName) return json({ error: 'Bila could not verify the account holder' }, 502);

    const verifiedPhone = String(out?.data?.phone ?? normalizedPhone).trim();
    const verifiedOperator = String(out?.data?.operator ?? normalizedOperator).toLowerCase();
    const { error: updateError } = await db
      .from('transport_providers')
      .update({
        payment_phone: verifiedPhone,
        payout_operator: verifiedOperator,
        payout_name: accountName,
        payout_verified_at: new Date().toISOString(),
      })
      .eq('user_id', caller);
    if (updateError) return json({ error: updateError.message }, 500);

    // A corrected account also repairs fares that failed before the driver
    // updated their number. Processing rows remain untouched because their
    // provider outcome is ambiguous and must be reconciled first.
    const { data: retryPayouts } = await db
      .from('transport_payouts')
      .update({
        msisdn: verifiedPhone,
        operator: verifiedOperator,
        recipient_name: accountName,
        status: 'pending',
        failure_reason: null,
      })
      .eq('provider_id', caller)
      .eq('status', 'failed')
      .select('booking_id');

    // Correcting a rejected payout account should finish the affected fares
    // without waiting for the student to reopen their payment screen.
    for (const payout of retryPayouts ?? []) {
      await triggerTransportPayout(db, payout.booking_id);
    }

    return json({
      account_name: accountName,
      phone: verifiedPhone,
      operator: verifiedOperator,
      verified: true,
    });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 502);
  }
}

// ------------------------------------------------------------
// POST { action: 'subscribe_marketplace', msisdn, network }
//
// K5 a week for marketplace upload access.
//
// The price is read from the database, never from the request. The client
// sends only a phone number and a network; a modified app cannot buy a week
// for one ngwee.
//
// The buyer is taken from the caller's JWT rather than the body for the same
// reason - a supplied user_id would let anyone name whose account gets the
// access. Paying for someone else is still possible by design (a friend can
// settle it), but only by paying, never by claiming.
// ------------------------------------------------------------
async function callerId(req: Request): Promise<string | null> {
  const auth = req.headers.get('Authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;

  const { data, error } = await admin().auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user.id;
}

const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

/**
 * True only for our own server-to-server callers (triggerPayout, the sweep,
 * operator tooling). Supabase's JWT gate is disabled on this function because
 * Bila's webhook cannot present one, so every other action has to authenticate
 * itself - this is how the internal ones do it.
 */
const isServiceRole = (req: Request): boolean => {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  return Boolean(SERVICE_ROLE_KEY) && Boolean(token) && safeEqual(token, SERVICE_ROLE_KEY);
};

async function subscribeMarketplace(raw: string, req?: Request): Promise<Response> {
  const { msisdn, network, user_id: bodyUserId } = JSON.parse(raw || '{}');

  if (!msisdn || !network) {
    return json({ error: 'msisdn and network are required' }, 400);
  }

  const db = admin();

  // Prefer the JWT. Fall back to the body only so a service-role caller (a
  // retry script, an admin tool) can still settle on someone's behalf.
  // The body fallback is for service-role callers only. Honouring it for an
  // anonymous request let anyone name a user_id and push a real debit prompt
  // to any msisdn they liked.
  const tokenUser = req ? await callerId(req) : null;
  const userId = tokenUser ?? (req && isServiceRole(req) ? bodyUserId : null);

  if (!userId) return json({ error: 'Sign in again and retry.' }, 401);

  const { data: buyer } = await db
    .from('users')
    .select('id, full_name')
    .eq('id', userId)
    .maybeSingle();

  if (!buyer) return json({ error: 'Account not found' }, 404);

  const { data: settings } = await db
    .from('marketplace_subscription_settings')
    .select('price_ngwee, currency')
    .eq('id', 1)
    .maybeSingle();

  const amount_ngwee = settings?.price_ngwee ?? 500;
  const currency = settings?.currency ?? 'ZMW';
  const reference = makeReference(userId, 'MS');

  // Recorded before the call to Bila, so a webhook that beats our own response
  // still finds a row to settle.
  const { data: payment, error: payErr } = await db
    .from('marketplace_subscription_payments')
    .insert({
      user_id: userId,
      provider: 'bila',
      reference,
      amount_ngwee,
      currency,
      msisdn,
      network,
      status: 'pending',
    })
    .select()
    .single();

  if (payErr) return json({ error: payErr.message }, 500);

  if (!BILA_SECRET_KEY || !BILA_WALLET_ID) {
    return json(
      {
        error: 'Bila is not configured yet',
        detail: 'Set BILA_SECRET_KEY and BILA_WALLET_ID as Supabase secrets.',
        reference,
        payment_id: payment.id,
      },
      501
    );
  }

  try {
    const res = await fetch(`${BILA_BASE_URL}/bila/collections/mobile-money`, {
      method: 'POST',
      signal: AbortSignal.timeout(BILA_TIMEOUT_MS),
      headers: {
        'x-api-key': BILA_SECRET_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amount_ngwee / 100,
        reference,
        phone: msisdn,
        operator: String(network).toLowerCase(),
        country: BILA_COUNTRY,
        walletId: BILA_WALLET_ID,
        narration: 'UniHouse marketplace access (1 week)',
        ...(buyer.full_name ? { customerName: buyer.full_name } : {}),
      }),
    });

    const body = await res.json().catch(() => ({}));

    if (!res.ok || body?.status === false) {
      const reason = body?.message ?? `Bila returned HTTP ${res.status}`;
      await db
        .from('marketplace_subscription_payments')
        .update({
          status: 'failed',
          failure_reason: reason,
          provider_payload: body,
          completed_at: new Date().toISOString(),
        })
        .eq('id', payment.id);
      return json({ error: reason }, 502);
    }

    const providerRef: string | null = body?.data?.id ?? null;
    const bilaStatus: string = body?.data?.status ?? 'pending';

    if (bilaStatus === 'successful') {
      await db.rpc('settle_marketplace_subscription', {
        p_reference: reference,
        p_provider_ref: providerRef,
        p_payload: body,
      });
      return json({ status: 'successful', reference, payment_id: payment.id, sandbox: IS_SANDBOX });
    }

    await db
      .from('marketplace_subscription_payments')
      .update({ provider_ref: providerRef, provider_payload: body })
      .eq('id', payment.id);

    return json({
      status: bilaStatus,
      reference,
      payment_id: payment.id,
      amount_kwacha: amount_ngwee / 100,
      sandbox: IS_SANDBOX,
      provider_status: bilaStatus,
      message:
        bilaStatus === 'otp-required'
          ? 'Enter the OTP sent to your phone.'
          : 'Approve the payment prompt on your phone.',
    });
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    await db
      .from('marketplace_subscription_payments')
      .update({
        status: 'failed',
        failure_reason: reason,
        completed_at: new Date().toISOString(),
      })
      .eq('id', payment.id);
    return json({ error: reason }, 502);
  }
}

// ------------------------------------------------------------
// POST { action: 'verify_marketplace', reference? }
//
// Same reason the reservation flow has a verify: the webhook is the fast path,
// not the only one. Without this a student can pay K5 and never get access
// because a callback was dropped.
// ------------------------------------------------------------
async function verifyMarketplace(raw: string, req?: Request): Promise<Response> {
  const { reference: suppliedRef, user_id: bodyUserId } = JSON.parse(raw || '{}');
  if (!BILA_SECRET_KEY) return json({ error: 'Bila is not configured' }, 501);

  const db = admin();
  let reference = suppliedRef;

  if (!reference) {
    const tokenUser = req ? await callerId(req) : null;
    const userId = tokenUser ?? (req && isServiceRole(req) ? bodyUserId : null);
    if (!userId) return json({ error: 'reference or a signed-in caller is required' }, 400);

    const { data: payment } = await db
      .from('marketplace_subscription_payments')
      .select('reference, status')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!payment) return json({ status: 'no_payment' });
    if (payment.status === 'successful') return json({ status: 'successful', already: true });
    reference = payment.reference;
  }

  try {
    const res = await fetch(
      `${BILA_BASE_URL}/bila/collections/status/${encodeURIComponent(reference)}`,
      {
        method: 'GET',
        signal: AbortSignal.timeout(BILA_TIMEOUT_MS),
        headers: { 'x-api-key': BILA_SECRET_KEY },
      }
    );

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return json({ error: body?.message ?? `Bila returned HTTP ${res.status}` }, 502);
    }

    const status: string = body?.data?.status ?? 'unknown';

    if (status === 'successful') {
      const { data, error } = await db.rpc('settle_marketplace_subscription', {
        p_reference: reference,
        p_provider_ref: body?.data?.id ?? null,
        p_payload: body,
      });
      if (error) return json({ error: error.message }, 500);
      return json({ status: 'successful', settled: true, user_id: data });
    }

    if (status === 'failed') {
      await db
        .from('marketplace_subscription_payments')
        .update({
          status: 'failed',
          failure_reason: body?.message ?? 'declined',
          provider_payload: body,
          completed_at: new Date().toISOString(),
        })
        .eq('reference', reference);
    }

    return json({ status, settled: false, sandbox: IS_SANDBOX });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 502);
  }
}

// ------------------------------------------------------------
// Webhook signature
// ------------------------------------------------------------
const hmacSha256Hex = async (secret: string, message: string): Promise<string> => {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

/** Constant-time compare, so a wrong guess cannot be timed out character by character. */
const safeEqual = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

const CANDIDATE_SIGNATURE_HEADERS = [
  'x-bila-signature',
  'bila-signature',
  'x-webhook-signature',
  'x-signature',
  'x-hub-signature-256',
];

async function verifySignature(req: Request, raw: string): Promise<boolean> {
  if (!BILA_WEBHOOK_SECRET) {
    // Fails CLOSED, as the header of this file requires. Returning true here
    // meant that unsetting or rotating away the secret silently turned the one
    // path that can mark a reservation paid into an open endpoint: anyone who
    // knew the URL could POST a "successful" collection, release a house for
    // free, and trigger the K240 outbound transfer that follows settlement.
    // A missing secret is a deployment fault; refusing every webhook makes it
    // loud and costs nothing but a retry once the secret is set.
    console.error('[bila] BILA_WEBHOOK_SECRET unset - refusing webhook. Set the secret.');
    return false;
  }

  const present = CANDIDATE_SIGNATURE_HEADERS
    .map((h) => [h, req.headers.get(h)] as const)
    .filter(([, v]) => !!v);

  if (present.length === 0) {
    // Fail closed, and log what DID arrive so the header name can be confirmed.
    console.error(
      '[bila] no known signature header. Headers received:',
      JSON.stringify([...req.headers.keys()])
    );
    return false;
  }

  const expected = await hmacSha256Hex(BILA_WEBHOOK_SECRET, raw);
  for (const [name, value] of present) {
    const candidate = (value as string).replace(/^sha256=/i, '').trim().toLowerCase();
    if (safeEqual(candidate, expected)) return true;
    console.error(`[bila] signature mismatch on ${name}`);
  }
  return false;
}

// ------------------------------------------------------------
// POST /bila-payments/webhook
// The ONLY path that can mark a reservation paid.
// ------------------------------------------------------------
async function webhook(req: Request, raw: string): Promise<Response> {
  if (!(await verifySignature(req, raw))) {
    return json({ error: 'Invalid signature' }, 401);
  }

  const parsed = JSON.parse(raw);

  // Accept both a bare object and an { event, data } envelope.
  const event: string | undefined = parsed.event ?? parsed.type;
  const collection = parsed.data ?? parsed;

  const reference: string | undefined = collection?.reference;
  const providerRef: string | undefined = collection?.id;
  const status: string | undefined = collection?.status;

  if (!reference) return json({ error: 'No reference on webhook' }, 400);

  const db = admin();

  if (reference.startsWith(TRANSPORT_REFUND_PREFIX)) {
    const successful = status === 'successful' || status === 'completed' || event === 'transfer.completed';
    const failed = status === 'failed' || event === 'transfer.failed';
    if (!successful && !failed) return json({ received: true, settled: false });
    const { data, error } = await db.rpc('settle_transport_refund', {
      p_reference: reference, p_provider_ref: providerRef ?? null, p_success: successful,
      p_reason: successful ? null : collection?.message ?? 'Transfer failed', p_payload: parsed,
    });
    return error ? json({ error: error.message }, 500) : json({ received: true, refund_id: data });
  }

  if (reference.startsWith(TRANSPORT_PREFIX)) {
    const paid = status === 'successful' || event === 'collection.completed';

    if (!paid) {
      if (status === 'failed' || event === 'collection.failed') {
        const { data: failedPayment } = await db
          .from('transport_payments')
          .update({
            status: 'failed',
            failure_reason: collection?.message ?? status ?? 'declined',
            provider_payload: parsed,
            completed_at: new Date().toISOString(),
          })
          .eq('reference', reference)
          .neq('status', 'successful')
          .select('booking_id')
          .maybeSingle();
        if (failedPayment?.booking_id) {
          await db
            .from('transport_bookings')
            .update({ payment_status: 'failed' })
            .eq('id', failedPayment.booking_id);
        }
      }
      return json({ received: true, settled: false, status: status ?? event });
    }

    const { data, error } = await db.rpc('settle_transport_payment', {
      p_reference: reference,
      p_provider_ref: providerRef ?? null,
      p_payload: parsed,
    });
    if (error) {
      console.error('[bila] transport settle failed', error);
      return json({ error: error.message }, 500);
    }
    await triggerTransportPayout(db, data as string);
    return json({ received: true, settled: true, booking_id: data });
  }

  // Marketplace subscriptions ride the same endpoint. The MS- prefix on our
  // own reference is what separates them from reservation collections, which
  // are otherwise identical in shape.
  if (reference.startsWith(MARKETPLACE_PREFIX)) {
    const paid = status === 'successful' || event === 'collection.completed';

    if (!paid) {
      if (status === 'failed' || event === 'collection.failed') {
        await db
          .from('marketplace_subscription_payments')
          .update({
            status: 'failed',
            failure_reason: collection?.message ?? status ?? 'declined',
            provider_payload: parsed,
            completed_at: new Date().toISOString(),
          })
          .eq('reference', reference);
      }
      return json({ received: true, settled: false, status: status ?? event });
    }

    const { data, error } = await db.rpc('settle_marketplace_subscription', {
      p_reference: reference,
      p_provider_ref: providerRef ?? null,
      p_payload: parsed,
    });

    if (error) {
      console.error('[bila] marketplace settle failed', error);
      return json({ error: error.message }, 500); // non-2xx asks Bila to retry
    }
    return json({ received: true, settled: true, user_id: data });
  }

  if (reference.startsWith(TRANSPORT_PAYOUT_PREFIX)) {
    const ok = status === 'successful' || status === 'completed' || event === 'transfer.completed';
    const finished = ok || status === 'failed' || event === 'transfer.failed';
    if (!finished) return json({ received: true, settled: false, status: status ?? event });

    const { data, error } = await db.rpc('settle_transport_payout', {
      p_reference: reference,
      p_provider_ref: providerRef ?? null,
      p_success: ok,
      p_reason: ok ? null : (collection?.message ?? status ?? 'transfer failed'),
      p_payload: parsed,
    });
    if (error) {
      console.error('[bila] transport payout settle failed', error);
      return json({ error: error.message }, 500);
    }
    return json({ received: true, settled: true, payout_id: data });
  }

  // Bila delivers transfer.* events to the same endpoint. Those settle an
  // agent payout, not a reservation. Our payout references are prefixed PO-,
  // which disambiguates even if the event name is absent.
  const isTransfer =
    event?.startsWith('transfer.') || collection?.type === 'transfer' || reference.startsWith('PO-');

  if (isTransfer) {
    const ok = status === 'successful' || status === 'completed' || event === 'transfer.completed';
    const finished = ok || status === 'failed' || event === 'transfer.failed';

    if (!finished) return json({ received: true, settled: false, status: status ?? event });

    const { data, error } = await db.rpc('settle_agent_payout', {
      p_reference: reference,
      p_provider_ref: providerRef ?? null,
      p_success: ok,
      p_reason: ok ? null : (collection?.message ?? status ?? 'transfer failed'),
      p_payload: parsed,
    });

    if (error) {
      console.error('[bila] payout settle failed', error);
      return json({ error: error.message }, 500);
    }
    return json({ received: true, settled: true, payout_id: data });
  }

  // Only 'successful' releases the house. 'pending' and 'otp-required' are
  // progress updates, not confirmation.
  const succeeded = status === 'successful' || event === 'collection.completed';

  if (!succeeded) {
    if (status === 'failed' || event === 'collection.failed') {
      await db
        .from('reservation_payments')
        .update({
          status: 'failed',
          failure_reason: collection?.message ?? status ?? 'declined',
          provider_payload: parsed,
          completed_at: new Date().toISOString(),
        })
        .eq('reference', reference);
    }
    return json({ received: true, settled: false, status: status ?? event });
  }

  // Idempotent and atomic: marks the payment successful, flips the
  // reservation to paid (unlocking the map pin and contact), writes the
  // K240 / K10 split, and notifies both parties.
  const { data, error } = await db.rpc('settle_reservation_payment', {
    p_reference: reference,
    p_provider_ref: providerRef ?? null,
    p_payload: parsed,
  });

  if (error) {
    console.error('[bila] settle failed', error);
    return json({ error: error.message }, 500); // non-2xx asks Bila to retry
  }

  await triggerPayout(db, data as string);

  return json({ received: true, settled: true, reservation_id: data });
}
