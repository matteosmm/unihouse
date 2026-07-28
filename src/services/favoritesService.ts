import { supabase } from '../config/supabase';
import { Listing } from '../types';

export interface Favorite {
  id: string;
  user_id: string;
  listing_id: string;
  created_at: string;
  listing?: Listing;
}

/**
 * Get all favorites for a user
 */
export const getUserFavorites = async (userId: string): Promise<Favorite[]> => {
  try {
    const { data, error } = await supabase
      .from('favorites')
      .select(`
        *,
        listing:listings(*)
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching favorites:', error);
    return [];
  }
};

/**
 * Check if a listing is favorited by user
 */
export const isListingFavorited = async (userId: string, listingId: string): Promise<boolean> => {
  try {
    const { data, error } = await supabase
      .from('favorites')
      .select('id')
      .eq('user_id', userId)
      .eq('listing_id', listingId)
      .maybeSingle();

    if (error) throw error;
    return !!data;
  } catch (error) {
    console.error('Error checking favorite:', error);
    return false;
  }
};

/**
 * Add a listing to favorites
 */
export const addFavorite = async (userId: string, listingId: string): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('favorites')
      .insert({ user_id: userId, listing_id: listingId });

    if (error) {
      // Ignore duplicate error
      if (error.code === '23505') return true;
      throw error;
    }
    return true;
  } catch (error) {
    console.error('Error adding favorite:', error);
    return false;
  }
};

/**
 * Remove a listing from favorites
 */
export const removeFavorite = async (userId: string, listingId: string): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('favorites')
      .delete()
      .eq('user_id', userId)
      .eq('listing_id', listingId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error removing favorite:', error);
    return false;
  }
};

/**
 * Toggle favorite status
 */
export const toggleFavorite = async (userId: string, listingId: string): Promise<{ isFavorited: boolean; success: boolean }> => {
  try {
    const isFavorited = await isListingFavorited(userId, listingId);
    
    if (isFavorited) {
      const success = await removeFavorite(userId, listingId);
      return { isFavorited: false, success };
    } else {
      const success = await addFavorite(userId, listingId);
      return { isFavorited: true, success };
    }
  } catch (error) {
    console.error('Error toggling favorite:', error);
    return { isFavorited: false, success: false };
  }
};

/**
 * Get favorite count for a user
 */
export const getFavoriteCount = async (userId: string): Promise<number> => {
  try {
    const { count, error } = await supabase
      .from('favorites')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    if (error) throw error;
    return count || 0;
  } catch (error) {
    console.error('Error getting favorite count:', error);
    return 0;
  }
};
