// Bila reservation payments — initiate + webhook
//
// ============================================================
// WHAT IS FINISHED AND WHAT IS NOT
//
// Finished (and platform-independent): request routing, idempotency,
// amount authority, the database writes, and the split via
// settle_reservation_payment().
//
// NOT finished: the three blocks marked  >>> BILA <<<  below. Those need
// Bila's actual API contract — their charge endpoint, their payload shape,
// and how they sign webhooks. I have deliberately not guessed at these:
// invented endpoints would compile, deploy, and silently take nobody's
// money, which is worse than an obvious gap.
//
// ============================================================
// WHY THE AMOUNT IS READ FROM THE DATABASE
//
// The client never tells us what to charge. It sends a reservation id; we
// look up the fee. If the client supplied the amount, a modified app could
// reserve a house for one ngwee.
// ============================================================

declare const Deno: { env: { get: (k: string) => string | undefined } };

// @ts-ignore remote URL import, resolved by Deno at runtime
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
// @ts-ignore remote URL import, resolved by Deno at runtime
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const BILA_BASE_URL       = Deno.env.get('BILA_BASE_URL') ?? '';
const BILA_API_KEY        = Deno.env.get('BILA_API_KEY') ?? '';
const BILA_MERCHANT_ID    = Deno.env.get('BILA_MERCHANT_ID') ?? '';
const BILA_WEBHOOK_SECRET = Deno.env.get('BILA_WEBHOOK_SECRET') ?? '';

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

/** Our own idempotency key. Sent to Bila, echoed back on the webhook. */
const makeReference = (reservationId: string) =>
  `UH-${reservationId.slice(0, 8)}-${Date.now().toString(36).toUpperCase()}`;

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const url = new URL(req.url);
  const action = url.pathname.split('/').pop();

  try {
    if (action === 'initiate') return await initiate(req);
    if (action === 'webhook') return await webhook(req);
    return json({ error: 'Unknown action. Use /initiate or /webhook.' }, 404);
  } catch (e) {
    console.error('[bila] unhandled', e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});

// ------------------------------------------------------------
// POST /bila-payments/initiate
// Body: { reservation_id, msisdn, network }
// ------------------------------------------------------------
async function initiate(req: Request): Promise<Response> {
  const { reservation_id, msisdn, network } = await req.json();

  if (!reservation_id || !msisdn) {
    return json({ error: 'reservation_id and msisdn are required' }, 400);
  }

  const db = admin();

  const { data: reservation, error: resErr } = await db
    .from('reservations')
    .select('id, student_id, agent_id, status, fee_ngwee')
    .eq('id', reservation_id)
    .single();

  if (resErr || !reservation) return json({ error: 'Reservation not found' }, 404);
  if (reservation.status === 'paid') return json({ error: 'Already paid' }, 409);

  // Authoritative amount — from the database, never from the caller.
  const { data: settings } = await db
    .from('reservation_settings')
    .select('reservation_fee_ngwee, currency')
    .eq('id', 1)
    .single();

  const amount_ngwee = reservation.fee_ngwee ?? settings?.reservation_fee_ngwee ?? 25000;
  const currency = settings?.currency ?? 'ZMW';
  const reference = makeReference(reservation.id);

  // Record the attempt BEFORE calling Bila, so a webhook that arrives
  // before our response still finds a row to settle.
  const { data: payment, error: payErr } = await db
    .from('reservation_payments')
    .insert({
      reservation_id: reservation.id,
      provider: 'bila',
      reference,
      amount_ngwee,
      currency,
      msisdn,
      network: network ?? null,
      status: 'pending',
    })
    .select()
    .single();

  if (payErr) return json({ error: payErr.message }, 500);

  // >>> BILA <<< ------------------------------------------------------
  // Replace this block with Bila's collection/charge call. What our system
  // needs back is only: did the request get accepted, and Bila's own id.
  //
  //   const res = await fetch(`${BILA_BASE_URL}/<their charge path>`, {
  //     method: 'POST',
  //     headers: {
  //       'Authorization': `Bearer ${BILA_API_KEY}`,
  //       'Content-Type': 'application/json',
  //     },
  //     body: JSON.stringify({
  //       merchantId: BILA_MERCHANT_ID,
  //       amount: amount_ngwee / 100,   // confirm: major or minor units?
  //       currency,
  //       phoneNumber: msisdn,
  //       network,
  //       reference,                     // must come back on the webhook
  //       callbackUrl: `${Deno.env.get('SUPABASE_URL')}/functions/v1/bila-payments/webhook`,
  //     }),
  //   });
  //   const body = await res.json();
  //   if (!res.ok) { ...mark failed, return error... }
  //   providerRef = body.<their id field>;
  // -------------------------------------------------------------------

  if (!BILA_BASE_URL || !BILA_API_KEY) {
    return json(
      {
        error: 'Bila is not configured yet',
        detail:
          'Set BILA_BASE_URL, BILA_API_KEY, BILA_MERCHANT_ID and complete the ' +
          'charge call in supabase/functions/bila-payments/index.ts.',
        reference,
        payment_id: payment.id,
      },
      501
    );
  }

  // The student now approves the prompt on their handset. Confirmation
  // arrives asynchronously on the webhook — never from the app.
  return json({
    status: 'pending',
    reference,
    payment_id: payment.id,
    amount_kwacha: amount_ngwee / 100,
    message: 'Approve the payment prompt on your phone.',
  });
}

// ------------------------------------------------------------
// POST /bila-payments/webhook
// The ONLY path that can mark a reservation paid.
// ------------------------------------------------------------
async function webhook(req: Request): Promise<Response> {
  const raw = await req.text();

  // >>> BILA <<< ------------------------------------------------------
  // Verify the signature before trusting anything. Without this, anyone who
  // learns the URL can mark reservations paid for free. Ask Bila which
  // header carries the signature and how it is computed (usually
  // HMAC-SHA256 of the raw body with your webhook secret).
  //
  //   const signature = req.headers.get('<their header>') ?? '';
  //   const expected = await hmacSha256Hex(BILA_WEBHOOK_SECRET, raw);
  //   if (signature !== expected) return json({ error: 'bad signature' }, 401);
  // -------------------------------------------------------------------
  if (!BILA_WEBHOOK_SECRET) {
    console.warn('[bila] BILA_WEBHOOK_SECRET unset — signature NOT verified');
  }

  const payload = JSON.parse(raw);

  // >>> BILA <<< ------------------------------------------------------
  // Map Bila's field names onto these three. Confirm with their docs what
  // the success status string actually is.
  const reference: string | undefined = payload.reference ?? payload.merchantReference;
  const providerRef: string | undefined = payload.transactionId ?? payload.id;
  const succeeded: boolean =
    payload.status === 'SUCCESS' || payload.status === 'successful';
  // -------------------------------------------------------------------

  if (!reference) return json({ error: 'No reference on webhook' }, 400);

  const db = admin();

  if (!succeeded) {
    await db
      .from('reservation_payments')
      .update({
        status: 'failed',
        failure_reason: payload.message ?? payload.status ?? 'declined',
        provider_payload: payload,
        completed_at: new Date().toISOString(),
      })
      .eq('reference', reference);

    return json({ received: true, settled: false });
  }

  // settle_reservation_payment is idempotent and does everything atomically:
  // marks the payment successful, flips the reservation to paid (unlocking
  // the map pin and contact), writes the K240 / K10 split, and notifies both
  // parties. Re-delivery of the same webhook is a no-op.
  const { data, error } = await db.rpc('settle_reservation_payment', {
    p_reference: reference,
    p_provider_ref: providerRef ?? null,
    p_payload: payload,
  });

  if (error) {
    console.error('[bila] settle failed', error);
    // Non-2xx tells Bila to retry.
    return json({ error: error.message }, 500);
  }

  return json({ received: true, settled: true, reservation_id: data });
}
