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
// ORDER OF OPERATIONS MATTERS
//   claim_agent_payout() flips the ledger rows to 'processing' and stamps a
//   payout id in ONE transaction, before Bila is called. If we called Bila
//   first, a timeout would leave us unsure whether money moved - and the
//   next run would pay again. Claiming first means the worst case is a
//   payout stuck in 'processing', which is visible and fixable. Paying
//   twice is neither.
//
// INVOKE
//   Scheduled (recommended): daily via Supabase cron.
//   Manually:  POST /bila-payouts/run           -> everyone owed
//              POST /bila-payouts/run {agent_id} -> one assistance
//              POST /bila-payouts/resolve {phone, operator} -> name check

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

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  const action = new URL(req.url).pathname.split('/').pop();

  try {
    if (action === 'run') return await run(req);
    if (action === 'resolve') return await resolve(req);
    return json({ error: 'Unknown action. Use /run or /resolve.' }, 404);
  } catch (e) {
    console.error('[bila-payouts] unhandled', e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});

// ------------------------------------------------------------
// POST /bila-payouts/resolve   { phone, operator }
// Confirms the mobile money account name before an assistance saves it.
// ------------------------------------------------------------
async function resolve(req: Request): Promise<Response> {
  const { phone, operator } = await req.json();
  if (!phone || !operator) return json({ error: 'phone and operator are required' }, 400);
  if (!BILA_SECRET_KEY) return json({ error: 'Bila is not configured' }, 501);

  const res = await fetch(`${BILA_BASE_URL}/bila/resolve/mobile-money`, {
    method: 'POST',
    headers: { 'x-api-key': BILA_SECRET_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, operator, country: 'ZM' }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.status === false) {
    return json({ error: body?.message ?? `Bila returned HTTP ${res.status}` }, 502);
  }

  return json({
    account_name: body?.data?.accountName ?? null,
    phone: body?.data?.phone ?? phone,
    operator: body?.data?.operator ?? operator,
  });
}

// ------------------------------------------------------------
// POST /bila-payouts/run   { agent_id? }
// ------------------------------------------------------------
async function run(req: Request): Promise<Response> {
  if (!BILA_SECRET_KEY) return json({ error: 'Bila is not configured' }, 501);

  const db = admin();
  let agentIds: string[] = [];

  const body = await req.json().catch(() => ({}));

  if (body?.agent_id) {
    agentIds = [body.agent_id];
  } else {
    const { data, error } = await db.rpc('list_agents_awaiting_payout');
    if (error) return json({ error: error.message }, 500);
    agentIds = (data ?? [])
      .filter((r: any) => r.has_payout_details)
      .map((r: any) => r.agent_id);
  }

  const results: any[] = [];

  for (const agentId of agentIds) {
    // Claim FIRST. See the note at the top of this file.
    const { data: claimed, error: claimErr } = await db.rpc('claim_agent_payout', {
      p_agent_id: agentId,
    });

    if (claimErr) {
      results.push({ agent_id: agentId, skipped: claimErr.message });
      continue;
    }

    const payout = Array.isArray(claimed) ? claimed[0] : claimed;
    if (!payout?.payout_id) {
      results.push({ agent_id: agentId, skipped: 'nothing owing or no payout details' });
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
          operator: payout.operator,
          country: 'ZM',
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
        results.push({ agent_id: agentId, reference: payout.reference, failed: reason });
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
        results.push({ agent_id: agentId, reference: payout.reference, settled: true });
      } else {
        await db
          .from('payouts')
          .update({ provider_ref: out?.data?.id ?? null, provider_payload: out })
          .eq('reference', payout.reference);
        results.push({
          agent_id: agentId,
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
      results.push({
        agent_id: agentId,
        reference: payout.reference,
        unconfirmed: reason,
        action_required: 'Check this reference in the Bila dashboard before retrying.',
      });
    }
  }

  return json({ processed: results.length, results });
}
