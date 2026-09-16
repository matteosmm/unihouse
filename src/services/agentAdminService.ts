import { supabase } from '../config/supabase';
import { User, UserRole } from '../types';
import { sendInstantNotification } from './realtimeNotificationService';

export interface CreateAgentInput {
  email: string;
  password: string;
  fullName: string;
  university: string;
  phone?: string | null;
  /** Admins may also bootstrap ministers; ministers can only add agents. */
  role?: Extract<UserRole, 'agent' | 'minister'>;
}

export interface CreateAgentResult {
  userId: string | null;
  needsEmailConfirmation: boolean;
}

const isCbuUniversity = (value?: string | null): boolean => {
  const normalized = (value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return ['cbu', 'copperbeltuniversity', 'thecopperbeltuniversity'].includes(normalized);
};

const getCallerProfile = async (): Promise<Pick<User, 'id' | 'role' | 'university'> | null> => {
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) return null;

  const { data, error } = await supabase
    .from('users')
    .select('id, role, university')
    .eq('id', authData.user.id)
    .single();
  if (error) throw error;
  return data as Pick<User, 'id' | 'role' | 'university'>;
};

/**
 * Create a pre-verified agent (or minister) account directly from an
 * admin/minister dashboard.
 *
 * The Supabase `handle_agent_signup_bootstrap` trigger creates the public.users
 * profile from the signup metadata. Because a staff member is adding this
 * account, we then insert an already-approved agent_verification_request so the
 * new agent skips the "verification pending" gate and can sign in immediately.
 *
 * NOTE: this uses the shared client's `signUp`, which transiently switches the
 * active session to the new user. We capture the caller's tokens first and
 * restore them afterwards so the admin/minister stays logged in.
 *
 * If email confirmation is enabled on the Supabase project, the new agent will
 * still need to confirm their email before their first login.
 */
export const createVerifiedAgent = async (
  input: CreateAgentInput
): Promise<CreateAgentResult> => {
  const caller = await getCallerProfile();
  const ministerCaller = caller?.role === 'minister';
  const role = ministerCaller ? 'agent' : input.role ?? 'agent';
  const university = ministerCaller ? 'CBU' : input.university;

  if (ministerCaller && !isCbuUniversity(caller?.university)) {
    throw new Error('Only a CBU Minister can add CBU BH Assistance accounts.');
  }

  // 1. Remember the caller's session so we can restore it after signUp.
  const {
    data: { session: callerSession },
  } = await supabase.auth.getSession();

  // 2. Create the auth user. The DB trigger creates the matching profile.
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      data: {
        full_name: input.fullName.trim(),
        university,
        role,
        can_upload_marketplace: true,
        marketplace_permission_requested: false,
      },
    },
  });

  if (error) throw error;

  const newUserId = data.user?.id ?? null;
  const needsEmailConfirmation = !data.session;

  // 3. Restore the caller's (admin/minister) session immediately.
  if (callerSession) {
    await supabase.auth.setSession({
      access_token: callerSession.access_token,
      refresh_token: callerSession.refresh_token,
    });
  }

  if (!newUserId) {
    return { userId: null, needsEmailConfirmation };
  }

  // 4. Persist extra details + mark as verified (staff RLS allows this).
  try {
    if (input.phone) {
      await supabase.from('users').update({ phone: input.phone }).eq('id', newUserId);
    }

    if (role === 'agent') {
      await supabase.from('agent_verification_requests').upsert(
        {
          user_id: newUserId,
          student_number: 'Added by staff',
          portal_password: 'Added by staff',
          mobile_line: input.phone ?? 'Added by staff',
          status: 'approved',
          reviewed_by: callerSession?.user?.id ?? null,
          reviewed_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );
    }
  } catch (postError) {
    console.warn('Agent post-creation setup failed:', postError);
  }

  return { userId: newUserId, needsEmailConfirmation };
};

/**
 * List every agent account.
 */
export const listAgents = async (): Promise<User[]> => {
  const caller = await getCallerProfile();
  let query = supabase
    .from('users')
    .select('*')
    .eq('role', 'agent');

  if (caller?.role === 'minister') {
    query = query.eq('university', 'CBU');
  }

  const { data, error } = await query.order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as User[];
};

/**
 * List every union leader (minister) account.
 */
export const listMinisters = async (): Promise<User[]> => {
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('role', 'minister')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as User[];
};

export interface StaffProfileUpdate {
  fullName?: string;
  phone?: string | null;
  university?: string;
  isActive?: boolean;
}

/**
 * Correct a union leader's (or BH Assistance's) profile.
 *
 * Email is deliberately not editable here: it is the login identity and lives
 * in auth.users, which the client cannot touch. Changing it means the person
 * updating their own account, or an admin recreating it.
 */
export const updateStaffProfile = async (
  userId: string,
  updates: StaffProfileUpdate
): Promise<void> => {
  const patch: Record<string, any> = {};

  if (updates.fullName !== undefined) patch.full_name = updates.fullName.trim();
  if (updates.phone !== undefined) patch.phone = updates.phone?.trim() || null;
  if (updates.university !== undefined) patch.university = updates.university.trim();
  if (updates.isActive !== undefined) patch.is_active = updates.isActive;

  if (Object.keys(patch).length === 0) return;

  const { error } = await supabase.from('users').update(patch).eq('id', userId);
  if (error) throw error;
};

/**
 * Permanently delete a union leader or BH Assistance account.
 *
 * Goes through the `admin_delete_staff_account` RPC rather than a plain
 * DELETE, because removing the auth.users row needs privileges the client does
 * not have. The function re-checks that the caller is an admin server-side, so
 * this cannot be driven from a tampered client.
 *
 * Their listings are reassigned to the deleting admin, not destroyed - see
 * SETUP_UNION_LEADER_MANAGEMENT.sql.
 */
export const deleteStaffAccount = async (userId: string): Promise<void> => {
  const { error } = await supabase.rpc('admin_delete_staff_account', {
    p_user_id: userId,
  });

  if (error) {
    // PGRST202 = the function is not deployed on this project yet. Say so
    // plainly instead of surfacing PostgREST's schema-cache wording.
    if (error.code === 'PGRST202') {
      throw new Error(
        'Account deletion is not set up on this project yet. Run SETUP_UNION_LEADER_MANAGEMENT.sql in the Supabase SQL editor.'
      );
    }
    throw new Error(error.message);
  }
};

export interface AgentDetails {
  agent: User;
  listings: any[];
  homeAds: any[];
  verificationStatus: string | null;
}

/**
 * Full agent detail: profile + their listings + their uploaded home ads.
 */
export const getAgentDetails = async (agentId: string): Promise<AgentDetails> => {
  const caller = await getCallerProfile();
  const [{ data: agent, error: agentError }, { data: listings }, verification] =
    await Promise.all([
      supabase.from('users').select('*').eq('id', agentId).single(),
      supabase
        .from('listings')
        .select('*')
        .eq('owner_id', agentId)
        .order('created_at', { ascending: false }),
      supabase
        .from('agent_verification_requests')
        .select('status')
        .eq('user_id', agentId)
        .maybeSingle(),
    ]);

  if (agentError) throw agentError;
  if (
    caller?.role === 'minister' &&
    ((agent as User).role !== 'agent' || !isCbuUniversity((agent as User).university))
  ) {
    throw new Error('This BH Assistance is outside your CBU scope.');
  }

  // home_ads may not exist on every deployment — fail soft.
  let homeAds: any[] = [];
  try {
    const { data: ads } = await supabase
      .from('home_ads')
      .select('*')
      .eq('user_id', agentId)
      .order('created_at', { ascending: false });
    homeAds = ads ?? [];
  } catch {
    homeAds = [];
  }

  return {
    agent: agent as User,
    listings: listings ?? [],
    homeAds,
    verificationStatus: (verification.data?.status as string) ?? null,
  };
};

/**
 * Suspend/reactivate an agent (staff only).
 */
export const setAgentActive = async (
  agentId: string,
  isActive: boolean
): Promise<void> => {
  const { error } = await supabase
    .from('users')
    .update({ is_active: isActive })
    .eq('id', agentId);
  if (error) throw error;
};

export type SubscriptionMode = 'premium' | 'trial' | 'inactive';

/**
 * Admin/staff: put an agent into Premium (active) or Trial mode for a set number
 * of days, or deactivate them. Premium = full paid access; Trial = same access
 * but time-limited; inactive = restricted.
 *
 * Uses the existing agent_subscription_* columns so both the app and web read
 * the same state:
 *  - agent_subscription_status: 'active' (premium) | 'trial' | 'inactive'
 *  - agent_trial_ends_at: trial expiry
 *  - agent_subscription_renew_at: premium expiry/renewal
 */
export const setAgentSubscription = async (params: {
  agentId: string;
  mode: SubscriptionMode;
  durationDays?: number; // required for premium/trial
  plan?: 'weekly' | 'monthly';
}): Promise<void> => {
  const { agentId, mode, durationDays = 30, plan = 'monthly' } = params;

  const end = new Date();
  end.setDate(end.getDate() + durationDays);
  const endIso = end.toISOString();

  let updates: Record<string, any>;
  if (mode === 'premium') {
    updates = {
      agent_subscription_status: 'active',
      agent_subscription_plan: plan,
      agent_subscription_renew_at: endIso,
      agent_trial_ends_at: null,
    };
  } else if (mode === 'trial') {
    updates = {
      agent_subscription_status: 'trial',
      agent_subscription_plan: plan,
      agent_trial_ends_at: endIso,
      agent_subscription_renew_at: endIso,
    };
  } else {
    updates = {
      agent_subscription_status: 'inactive',
      agent_subscription_renew_at: null,
    };
  }

  const { error } = await supabase.from('users').update(updates).eq('id', agentId);
  if (error) throw error;

  // Notify the agent about the change.
  try {
    const title =
      mode === 'premium'
        ? 'Premium activated'
        : mode === 'trial'
        ? 'Free trial started'
        : 'Subscription deactivated';
    const body =
      mode === 'inactive'
        ? 'Your agent access has been deactivated. Contact support or settle billing to continue.'
        : `Your agent account is now on ${mode} until ${end.toLocaleDateString()}.`;
    await sendInstantNotification(agentId, 'system', title, body, { type: 'billing' });
  } catch {
    // non-fatal
  }
};
