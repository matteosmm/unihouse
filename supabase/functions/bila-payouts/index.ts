// Bila agent payouts - Option 1 settlement runner
//
// Collections land K250 in the platform wallet. settle_reservation_payment
// records K240 owed to the BH Assistance. This function turns those owed
// amounts into real mobile money transfers.
//
//   POST {base}/bila/transfers/mobile-money
//   POST {base}/bila/resolve/mobile-money      (verify a number before paying)
//   auth:   x-api-key
//   amount: MAJOR units (kwacha)
//   hooks:  transfer.pending | transfer.completed | transfer.failed
//
// ONE PAYOUT PER RESERVATION
//   Each paid booking sends its own K240 transfer, immediately. The normal
//   path is bila-payments calling /run with the ledger_id the moment the
//   student's K250 clears, so the assistance is paid within seconds.
//
// ORDER OF OPERATIONS MATTERS
//   claim_ledger_payout() flips the ledger row to 'processing' and stamps a
//   payout id in ONE transaction, before Bila is called. If we called Bila
//   first, a timeout would leave us unsure whether money moved - and the
//   next run would pay again. Claiming first means the worst case is a
//   payout stuck in 'processing', which is visible and fixable. Paying
//   twice is neither.
//
// INVOKE
//   Automatic:  bila-payments fires /run { ledger_id } after each payment.
//   Sweep:      POST /bila-payouts/run  -> retries anything still pending,
//               i.e. failed transfers and assistances who had not yet saved
//               a payout number. Schedule this hourly as a safety net.
//   Name check: POST /bila-payouts/resolve { phone, operator }

declare const Deno: { env: { get: (k: string) => string | undefined } };

// @ts-ignore remote URL import, resolved by Deno at runtime
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
// @ts-ignore remote URL import, resolved by Deno at runtime
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const BILA_SANDBOX_URL = 'https://sandbox.usebila.com/api/v1';
const BILA_LIVE_URL    = 'https://api.usebila.com/api/v1';

const BILA_ENV      = Deno.env.get('BILA_ENV') ?? 'sandbox';
const BILA_BASE_URL = Deno.env.get('BILA_BASE_URL')
  ?? (BILA_ENV === 'live' ? BILA_LIVE_URL : BILA_SANDBOX_URL);

const BILA_SECRET_KEY = Deno.env.get('BILA_SECRET_KEY') ?? '';
const BILA_WALLET_ID  = Deno.env.get('BILA_WALLET_ID') ?? '';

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

const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

/** Length-independent comparison, so a bad token cannot be found byte by byte. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const bearer = (req: Request): string =>
  (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();

/**
 * This function moves real money OUT, and it runs with the service role, which
 * bypasses RLS entirely. Supabase's own JWT gate is disabled here (the sibling
 * bila-payments must accept unauthenticated webhooks from Bila), so without
 * this check the endpoint is open to the whole internet - and `run` defaults on
 * an empty body, meaning a bare POST would sweep every pending payout.
 *
 * Two callers are legitimate and nothing else is:
 *   run     - internal only: triggerPayout in bila-payments, and the scheduled
 *             sweep. Both hold the service role key. A user JWT is never
 *             acceptable here; no end user may choose when money leaves.
 *   resolve - an agent confirming their own mobile money account name before
 *             saving it. A normal signed-in user, so a valid JWT is enough.
 */
const isServiceRole = (req: Request): boolean => {
  const token = bearer(req);
  return Boolean(SERVICE_ROLE_KEY) && Boolean(token) && safeEqual(token, SERVICE_ROLE_KEY);
};

async function isSignedIn(req: Request): Promise<boolean> {
  const token = bearer(req);
  if (!token) return false;
  const { data, error } = await admin().auth.getUser(token);
  return !error && Boolean(data?.user);
}

/**
 * Accepts the action from an "action" body field or a trailing path segment.
 * A Supabase function slug cannot contain "/", so relying on the path alone
 * makes hand-deployment error-prone. Defaults to "run" so a bare scheduled
 * POST with no body still sweeps.
 */
serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const raw = await req.text();
    let body: any = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }

    const last = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? '';
    const pathAction = last === 'bila-payouts' ? '' : last;
    const action = body?.action || pathAction || 'run';

    if (action === 'run') {
      if (!isServiceRole(req)) return json({ error: 'Forbidden' }, 403);
      return await run(body);
    }

    if (action === 'resolve') {
      if (!isServiceRole(req) && !(await isSignedIn(req))) {
        return json({ error: 'Sign in and retry.' }, 401);
      }
      return await resolve(body);
    }
    return json({ error: 'Unknown action. Send { "action": "run" } or { "action": "resolve" }.' }, 404);
  } catch (e) {
    console.error('[bila-payouts] unhandled', e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});

// ------------------------------------------------------------
// POST /bila-payouts/resolve   { phone, operator }
// Confirms the mobile money account name before an assistance saves it.
// ------------------------------------------------------------
async function resolve(body: any): Promise<Response> {
  const { phone, operator } = body ?? {};
  if (!phone || !operator) return json({ error: 'phone and operator are required' }, 400);
  if (!BILA_SECRET_KEY) return json({ error: 'Bila is not configured' }, 501);

  const res = await fetch(`${BILA_BASE_URL}/bila/resolve/mobile-money`, {
    method: 'POST',
    headers: { 'x-api-key': BILA_SECRET_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, operator: String(operator).toLowerCase(), country: BILA_COUNTRY }),
  });

  const out = await res.json().catch(() => ({}));
  if (!res.ok || out?.status === false) {
    return json({ error: out?.message ?? `Bila returned HTTP ${res.status}` }, 502);
  }

  return json({
    account_name: out?.data?.accountName ?? null,
    phone: out?.data?.phone ?? phone,
    operator: out?.data?.operator ?? operator,
  });
}

// ------------------------------------------------------------
// POST /bila-payouts/run   { ledger_id? }
// ------------------------------------------------------------
async function run(body: any): Promise<Response> {
  if (!BILA_SECRET_KEY) return json({ error: 'Bila is not configured' }, 501);

  const db = admin();

  // One reservation = one payout. `ledger_id` pays a single booking (the
  // normal path, fired the moment the student pays); no argument sweeps
  // everything still outstanding, which is the retry path.
  let ledgerIds: string[] = [];

  if (body?.ledger_id) {
    ledgerIds = [body.ledger_id];
  } else {
    const { data, error } = await db.rpc('list_pending_ledger_payouts');
    if (error) return json({ error: error.message }, 500);
    ledgerIds = (data ?? [])
      .filter((r: any) => r.has_payout_details)
      .map((r: any) => r.ledger_id);
  }

  const results: any[] = [];

  for (const ledgerId of ledgerIds) {
    // Claim FIRST. See the note at the top of this file.
    const { data: claimed, error: claimErr } = await db.rpc('claim_ledger_payout', {
      p_ledger_id: ledgerId,
    });

    if (claimErr) {
      results.push({ ledger_id: ledgerId, skipped: claimErr.message });
      continue;
    }

    const payout = Array.isArray(claimed) ? claimed[0] : claimed;
    if (!payout?.payout_id) {
      results.push({ ledger_id: ledgerId, skipped: 'already claimed or no payout details' });
      continue;
    }

    
    try {
      const res = await fetch(`${BILA_BASE_URL}/bila/transfers/mobile-money`, {
        method: 'POST',
        headers: { 'x-api-key': BILA_SECRET_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: payout.amount_ngwee / 100,   // spec: major units
          reference: payout.reference,          // echoed on the webhook
          phone: payout.msisdn,
          operator: String(payout.operator).toLowerCase(),
          country: BILA_COUNTRY,
          narration: 'UniHouse reservation earnings',
          ...(BILA_WALLET_ID ? { walletId: BILA_WALLET_ID } : {}),
          ...(payout.recipient_name ? { recipientName: payout.recipient_name } : {}),
        }),
      });

      const out = await res.json().catch(() => ({}));

      if (!res.ok || out?.status === false) {
        const reason = out?.message ?? `Bila returned HTTP ${res.status}`;
        // Releases the ledger rows back to 'pending' so the next run retries.
        await db.rpc('settle_agent_payout', {
          p_reference: payout.reference,
          p_provider_ref: out?.data?.id ?? null,
          p_success: false,
          p_reason: reason,
          p_payload: out,
        });
        results.push({ ledger_id: ledgerId, reference: payout.reference, failed: reason });
        continue;
      }

      // Transfers usually complete asynchronously; the webhook settles them.
      // If Bila reports success synchronously, settle now.
      if (out?.data?.status === 'successful' || out?.data?.status === 'completed') {
        await db.rpc('settle_agent_payout', {
          p_reference: payout.reference,
          p_provider_ref: out?.data?.id ?? null,
          p_success: true,
          p_reason: null,
          p_payload: out,
        });
        results.push({ ledger_id: ledgerId, reference: payout.reference, settled: true });
      } else {
        await db
          .from('payouts')
          .update({ provider_ref: out?.data?.id ?? null, provider_payload: out })
          .eq('reference', payout.reference);
        results.push({ ledger_id: ledgerId,
          reference: payout.reference,
          pending: true,
          amount_kwacha: payout.amount_ngwee / 100,
        });
      }
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e);
      // A network error is genuinely ambiguous - the transfer may or may not
      // have been accepted. Leave the payout in 'processing' and record the
      // reason rather than releasing the rows, so a human reconciles it.
      // Releasing here is what would cause a double payment.
      await db
        .from('payouts')
        .update({ failure_reason: `UNCONFIRMED: ${reason}` })
        .eq('reference', payout.reference);
      results.push({ ledger_id: ledgerId,
        reference: payout.reference,
        unconfirmed: reason,
        action_required: 'Check this reference in the Bila dashboard before retrying.',
      });
    }
  }

  return json({ processed: results.length, results });
}
