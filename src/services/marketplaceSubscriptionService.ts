import { supabase } from '../config/supabase';
import { MobileNetwork } from './reservationService';

/**
 * Marketplace upload access, sold as a K5 week.
 *
 * Access is granted by the server when Bila confirms the money, never by this
 * file. Everything here either reads state or asks the edge function to start a
 * collection - see SETUP_MARKETPLACE_SUBSCRIPTION.sql for the settle path.
 */

export interface MarketplaceSubscription {
  user_id: string;
  status: 'inactive' | 'active';
  current_period_end: string | null;
  last_paid_at: string | null;
  total_paid_ngwee: number;
}

export interface MarketplaceAccess {
  /** Whether they may post right now. */
  canUpload: boolean;
  /** Null when access came from an admin grant rather than a subscription. */
  subscription: MarketplaceSubscription | null;
  /** Days left in the paid period, 0 when lapsed or not subscribed. */
  daysRemaining: number;
  /** True when an admin granted access outright - no expiry, nothing to pay. */
  grantedByAdmin: boolean;
  /** Inside the first three weeks after sign-up, when selling is free. */
  inFreeTrial: boolean;
  /** When the free period ends. Null if it could not be determined. */
  freeTrialEndsAt: string | null;
  /** Days left of the free period, 0 once it has passed. */
  freeDaysRemaining: number;
}

export interface MarketplacePrice {
  priceNgwee: number;
  periodDays: number;
  currency: string;
}

const DEFAULT_PRICE: MarketplacePrice = {
  priceNgwee: 500,
  periodDays: 7,
  currency: 'ZMW',
};

export const formatKwacha = (ngwee: number): string =>
  `K${(ngwee / 100).toFixed(2).replace(/\.00$/, '')}`;

export const getMarketplacePrice = async (): Promise<MarketplacePrice> => {
  const { data, error } = await supabase
    .from('marketplace_subscription_settings')
    .select('price_ngwee, period_days, currency')
    .eq('id', 1)
    .maybeSingle();

  // The table only exists once the SQL has been run. Falling back to the
  // documented default keeps the screen usable instead of blank.
  if (error || !data) return DEFAULT_PRICE;

  return {
    priceNgwee: data.price_ngwee ?? DEFAULT_PRICE.priceNgwee,
    periodDays: data.period_days ?? DEFAULT_PRICE.periodDays,
    currency: data.currency ?? DEFAULT_PRICE.currency,
  };
};

const daysBetween = (endIso: string): number => {
  const ms = new Date(endIso).getTime() - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.ceil(ms / 86_400_000);
};

/**
 * Current access state for a user.
 *
 * Sweeps lapsed subscriptions first. The database function only ever revokes
 * and takes no arguments, so calling it here is safe and means access stops the
 * moment someone opens the screen after their week runs out - without waiting
 * on a scheduled job that may not be configured.
 */
export const getMarketplaceAccess = async (userId: string): Promise<MarketplaceAccess> => {
  try {
    // Reconciles the flag both ways: opens selling for accounts inside their
    // first three weeks, closes it for lapsed ones.
    await supabase.rpc('expire_marketplace_subscriptions');
  } catch {
    // Not deployed yet, or no permission. The reads below are still correct.
  }

  // One authoritative answer for the trial, because the precedence between a
  // free window, a paid week and an admin grant is easy to get subtly wrong
  // if each screen assembles it from parts.
  let freeTrialEndsAt: string | null = null;
  let inFreeTrial = false;
  let rpcCanUpload: boolean | null = null;

  try {
    const { data, error } = await supabase.rpc('get_marketplace_access');
    if (!error) {
      const row = Array.isArray(data) ? data[0] : data;
      if (row) {
        freeTrialEndsAt = row.free_trial_ends_at ?? null;
        inFreeTrial = Boolean(row.in_free_trial);
        rpcCanUpload = Boolean(row.can_upload);
      }
    }
  } catch {
    // Older database: fall back to the flag alone, below.
  }

  const [{ data: profile }, { data: sub }] = await Promise.all([
    supabase.from('users').select('can_upload_marketplace').eq('id', userId).maybeSingle(),
    supabase
      .from('marketplace_subscriptions')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  const canUpload = rpcCanUpload ?? Boolean(profile?.can_upload_marketplace);
  const subscription = (sub as MarketplaceSubscription | null) ?? null;

  return {
    canUpload,
    subscription,
    daysRemaining:
      subscription?.status === 'active' && subscription.current_period_end
        ? daysBetween(subscription.current_period_end)
        : 0,
    // Access with no subscription row behind it, and not explained by the free
    // window, can only have come from an admin setting the flag by hand.
    // Charging that person would be wrong.
    grantedByAdmin: canUpload && !subscription && !inFreeTrial,
    inFreeTrial,
    freeTrialEndsAt,
    freeDaysRemaining: freeTrialEndsAt ? daysBetween(freeTrialEndsAt) : 0,
  };
};

export interface SubscribeResult {
  status: string;
  reference: string;
  payment_id: string;
  amount_kwacha?: number;
  sandbox?: boolean;
  message?: string;
}

const FUNCTION_TIMEOUT_MS = 40000;

const invokeWithTimeout = async (slug: string, body: Record<string, unknown>) => {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () =>
        reject(
          new Error('The payment service did not respond. Check your connection and try again.')
        ),
      FUNCTION_TIMEOUT_MS
    );
  });

  try {
    return await Promise.race([supabase.functions.invoke(slug, { body }), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

/**
 * supabase-js reports every non-2xx as the same opaque string and hides the
 * real body on `error.context`. Unwrapped, the user is told nothing at all.
 */
const describeFunctionError = async (error: any, fallback: string): Promise<string> => {
  const res = error?.context;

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
    // Body already consumed or not JSON.
  }

  if (res?.status) return `${fallback} (HTTP ${res.status})`;
  return error?.message || fallback;
};

/** Ask Bila to prompt the handset for the weekly fee. */
export const startMarketplaceSubscription = async (params: {
  msisdn: string;
  network: MobileNetwork;
}): Promise<SubscribeResult> => {
  const { data, error } = await invokeWithTimeout('bila-payments', {
    action: 'subscribe_marketplace',
    msisdn: params.msisdn,
    network: params.network,
  });

  if (error) {
    throw new Error(await describeFunctionError(error, 'Could not start the payment'));
  }
  if ((data as any)?.error) throw new Error((data as any).error);

  return data as SubscribeResult;
};

/** Ask the server to confirm with Bila directly, rather than wait on a webhook. */
export const verifyMarketplaceSubscription = async (reference?: string) => {
  const { data, error } = await invokeWithTimeout('bila-payments', {
    action: 'verify_marketplace',
    ...(reference ? { reference } : {}),
  });

  if (error) throw new Error(await describeFunctionError(error, 'Could not verify the payment'));
  return data as { status: string; settled?: boolean; sandbox?: boolean };
};

/**
 * Wait for access to open.
 *
 * Watches the user's own flag rather than trusting the initiate response -
 * only the server can grant access. Resolves false on timeout, which is not the
 * same as failure: the payment may still land a moment later.
 */
export const waitForMarketplaceAccess = async (
  userId: string,
  opts: { timeoutMs?: number; intervalMs?: number; signal?: { cancelled: boolean } } = {}
): Promise<boolean> => {
  const timeoutMs = opts.timeoutMs ?? 120000;
  const intervalMs = opts.intervalMs ?? 3000;
  const deadline = Date.now() + timeoutMs;
  let tick = 0;

  while (Date.now() < deadline) {
    if (opts.signal?.cancelled) return false;

    const { data } = await supabase
      .from('users')
      .select('can_upload_marketplace')
      .eq('id', userId)
      .maybeSingle();

    if (data?.can_upload_marketplace) return true;

    // Every few ticks ask Bila, so a dropped webhook does not strand someone
    // who has already paid.
    tick += 1;
    if (tick % 3 === 0) {
      try {
        const result = await verifyMarketplaceSubscription();
        if (result?.status === 'successful') return true;
      } catch {
        // Best effort; keep polling the flag.
      }
    }

    await new Promise((r) => setTimeout(r, intervalMs));
  }

  return false;
};

/** Payment history, newest first. */
export const getMarketplacePayments = async (userId: string) => {
  const { data } = await supabase
    .from('marketplace_subscription_payments')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(20);
  return data ?? [];
};
