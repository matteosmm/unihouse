import { supabase } from '../config/supabase';
import { Listing, User } from '../types';

export type PublicAssistant = Pick<
  User,
  | 'id'
  | 'full_name'
  | 'university'
  | 'avatar_url'
  | 'average_rating'
  | 'total_ratings'
  | 'created_at'
> & {
  listing_count: number;
};

const PUBLIC_ASSISTANT_FIELDS =
  'id, full_name, university, avatar_url, average_rating, total_ratings, created_at';

const mapListingCounts = (rows: Array<{ owner_id: string }> = []) => {
  return rows.reduce<Record<string, number>>((counts, row) => {
    counts[row.owner_id] = (counts[row.owner_id] ?? 0) + 1;
    return counts;
  }, {});
};

/**
 * Student-safe assistant directory.
 *
 * Account credentials and private contact details are intentionally omitted.
 * Students only receive the fields needed to identify an active BH Assistant.
 */
export const listPublicAssistants = async (): Promise<PublicAssistant[]> => {
  const [{ data: assistants, error: assistantError }, { data: listings, error: listingError }] =
    await Promise.all([
      supabase
        .from('users')
        .select(PUBLIC_ASSISTANT_FIELDS)
        .eq('role', 'agent')
        .or('is_active.eq.true,is_active.is.null')
        .order('full_name', { ascending: true }),
      supabase.from('listings').select('owner_id').eq('available', true),
    ]);

  if (assistantError) throw assistantError;
  if (listingError) throw listingError;

  const listingCounts = mapListingCounts((listings ?? []) as Array<{ owner_id: string }>);

  return (assistants ?? []).map((assistant: any) => ({
    ...assistant,
    listing_count: listingCounts[assistant.id] ?? 0,
  })) as PublicAssistant[];
};

export const getPublicAssistant = async (
  assistantId: string
): Promise<{ assistant: PublicAssistant; listings: Listing[] }> => {
  const [{ data: assistant, error: assistantError }, { data: listings, error: listingError }] =
    await Promise.all([
      supabase
        .from('users')
        .select(PUBLIC_ASSISTANT_FIELDS)
        .eq('id', assistantId)
        .eq('role', 'agent')
        .or('is_active.eq.true,is_active.is.null')
        .single(),
      supabase
        .from('listings')
        .select('*')
        .eq('owner_id', assistantId)
        .eq('available', true)
        .order('created_at', { ascending: false }),
    ]);

  if (assistantError) throw assistantError;
  if (listingError) throw listingError;

  const publicListings = (listings ?? []) as Listing[];
  return {
    assistant: {
      ...(assistant as any),
      listing_count: publicListings.length,
    } as PublicAssistant,
    listings: publicListings,
  };
};

