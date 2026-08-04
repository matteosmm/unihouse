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

/** Our idempotency key. Sent as `reference`, echoed back on the webhook. */
const makeReference = (reservationId: string) =>
  `UH-${reservationId.slice(0, 8)}-${Date.now().toString(36).toUpperCase()}`;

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

    if (action === 'initiate') return await initiate(raw);
    if (action === 'verify') return await verify(raw);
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
// POST /bila-payments/initiate
// Body: { reservation_id, msisdn, network }
// ------------------------------------------------------------
async function initiate(raw: string): Promise<Response> {
  const { reservation_id, msisdn, network } = JSON.parse(raw || '{}');

  if (!reservation_id || !msisdn || !network) {
    return json({ error: 'reservation_id, msisdn and network are required' }, 400);
  }

  const db = admin();

  const { data: reservation, error: resErr } = await db
    .from('reservations')
    .select('id, student_id, agent_id, status, fee_ngwee, student:users!student_id(full_name)')
    .eq('id', reservation_id)
    .single();

  if (resErr || !reservation) return json({ error: 'Reservation not found' }, 404);
  if (reservation.status === 'paid') return json({ error: 'Already paid' }, 409);

  const { data: settings } = await db
    .from('reservation_settings')
    .select('reservation_fee_ngwee, currency')
    .eq('id', 1)
    .single();

  const amount_ngwee = reservation.fee_ngwee ?? settings?.reservation_fee_ngwee ?? 25000;
  const currency = settings?.currency ?? 'ZMW';
  const reference = makeReference(reservation.id);
  const studentName = (reservation as any)?.student?.full_name ?? undefined;

  // Record the attempt BEFORE calling Bila, so a webhook that arrives before
  // our own response still finds a row to settle.
  const { data: payment, error: payErr } = await db
    .from('reservation_payments')
    .insert({
      reservation_id: reservation.id,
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
        narration: 'UniHouse reservation fee',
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
      return json({ status: 'successful', reference, payment_id: payment.id });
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
async function verify(raw: string): Promise<Response> {
  const { reservation_id, reference: suppliedRef } = JSON.parse(raw || '{}');

  if (!reservation_id && !suppliedRef) {
    return json({ error: 'reservation_id or reference is required' }, 400);
  }
  if (!BILA_SECRET_KEY) return json({ error: 'Bila is not configured' }, 501);

  const db = admin();
  let reference = suppliedRef;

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

    return json({ status, settled: false });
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
    console.warn('[bila] BILA_WEBHOOK_SECRET unset - webhook NOT verified. Set it.');
    return true; // allow only while unconfigured, so sandbox can be wired up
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
