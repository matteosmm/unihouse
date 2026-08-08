import { supabase } from '../config/supabase';

/**
 * The two-hour response window on paid reservations.
 *
 * A student reserves a listing and the BH Assistance goes quiet. The database decides
 * who may see this list and who may open a staff chat - see
 * SETUP_AGENT_RESPONSE_SLA.sql. Nothing here can widen that.
 */

export interface UnansweredReservation {
  reservation_id: string;
  listing_id: string;
  listing_title: string;
  paid_at: string;
  /** Hours since the payment settled, to one decimal place. */
  hours_waiting: number;
  student_id: string;
  student_name: string | null;
  student_phone: string | null;
  agent_id: string | null;
  agent_name: string | null;
  agent_phone: string | null;
  /** When admins were first alerted. Null means this one is newly overdue. */
  escalated_at: string | null;
}

export const listUnansweredReservations = async (): Promise<UnansweredReservation[]> => {
  const { data, error } = await supabase.rpc('list_unanswered_paid_reservations');
  if (error) throw error;
  return (data ?? []) as UnansweredReservation[];
};

/**
 * Open (or reopen) a chat between the signed-in staff member and an assistance.
 *
 * Goes through an RPC rather than inserting into `chats` directly: that table's
 * RLS only admits the two participants, so an admin has no route in from the
 * client. The function is idempotent, so tapping twice reopens one thread
 * rather than making a second.
 */
export const openStaffChatWithAgent = async (
  agentId: string,
  listingId: string
): Promise<string> => {
  const { data, error } = await supabase.rpc('staff_open_agent_chat', {
    p_agent_id: agentId,
    p_listing_id: listingId,
  });
  if (error) throw error;
  return data as string;
};

/**
 * Run the escalation sweep now.
 *
 * Normally hourly via pg_cron. Exposed so an admin opening the screen gets a
 * current list rather than one that is up to an hour stale - the function only
 * ever notifies about reservations that are genuinely overdue, and marks each
 * one so a second call cannot double-notify.
 */
export const runEscalationSweep = async (): Promise<number> => {
  const { data, error } = await supabase.rpc('escalate_unanswered_reservations');
  if (error) throw error;
  return (data as number) ?? 0;
};
