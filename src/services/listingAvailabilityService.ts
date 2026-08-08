import { supabase } from '../config/supabase';

/**
 * Setting how many spaces a listing has left.
 *
 * Goes through an RPC rather than a direct update, for two reasons. It is the
 * only route an admin has - the listings table's RLS lets the owner write and
 * nobody else, so before this a stale listing could only be fixed by the
 * assistance who posted it, however long that took. And it is the only place
 * the count is bounded: the function refuses a negative number and refuses
 * more spaces than the listing actually has, so a mistyped value cannot make a
 * house advertise rooms that do not exist.
 */
export const setListingAvailability = async (
  listingId: string,
  availableRooms: number,
  /**
   * Leave undefined to derive it: no spaces means unavailable, spaces means
   * available. Pass false explicitly to keep a house closed while it still has
   * rooms - repairs, a hold, an assistance on leave.
   */
  available?: boolean
): Promise<void> => {
  const { error } = await supabase.rpc('set_listing_availability', {
    p_listing_id: listingId,
    p_available_rooms: availableRooms,
    p_available: available ?? null,
  });
  if (error) throw error;
};

/**
 * Run the stale-availability sweep now.
 *
 * Normally daily via pg_cron. Exposed so opening the manage screen surfaces
 * anything overdue rather than waiting for the next scheduled run. It marks
 * each listing as it goes, so calling it twice cannot send two reminders.
 */
export const remindStaleAvailability = async (): Promise<number> => {
  const { data, error } = await supabase.rpc('remind_stale_availability');
  if (error) throw error;
  return (data as number) ?? 0;
};
