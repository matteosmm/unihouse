import { supabase } from '../config/supabase';
import { Listing, MarketplaceItem } from '../types';

const sanitizeSearchTerm = (term: string) => term.replace(/[%_]/g, '').trim();

export type ListingSearchFilter = 'rooms' | 'apartments' | 'houses' | 'listings' | null;
export type MarketplaceSearchFilter = MarketplaceItem['category'] | null;

export const searchListings = async (
  term: string,
  filter: ListingSearchFilter = null,
  priceFilter?: { min?: number; max?: number },
  locationFilter?: string
): Promise<Listing[]> => {
  const sanitizedTerm = sanitizeSearchTerm(term);

  // Allow search without text if filters are applied
  if (!sanitizedTerm && !priceFilter?.min && !priceFilter?.max && !locationFilter) {
    return [];
  }

  let query = supabase
    .from('listings')
    .select('*')
    .eq('available', true)
    .order('created_at', { ascending: false })
    .limit(30);

  if (filter === 'rooms') {
    query = query.eq('type', 'room');
  } else if (filter === 'apartments') {
    query = query.eq('type', 'apartment');
  } else if (filter === 'houses') {
    query = query.eq('type', 'house');
  }

  // Apply text search if term is provided
  if (sanitizedTerm) {
    const pattern = `%${sanitizedTerm}%`;
    query = query.or(
      `title.ilike.${pattern},description.ilike.${pattern},location.ilike.${pattern}`
    );
  }

  // Apply price filters
  if (priceFilter?.min !== undefined) {
    query = query.gte('price', priceFilter.min);
  }
  if (priceFilter?.max !== undefined) {
    query = query.lte('price', priceFilter.max);
  }

  // Apply location filter
  if (locationFilter) {
    const locationPattern = `%${locationFilter.trim()}%`;
    query = query.ilike('location', locationPattern);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error searching listings:', error);
    return [];
  }

  return data || [];
};

export const searchMarketplaceItems = async (
  term: string,
  category: MarketplaceSearchFilter = null,
  priceFilter?: { min?: number; max?: number }
): Promise<MarketplaceItem[]> => {
  const sanitizedTerm = sanitizeSearchTerm(term);

  // Allow search without text if filters are applied
  if (!sanitizedTerm && !priceFilter?.min && !priceFilter?.max) {
    return [];
  }

  let query = supabase
    .from('marketplace_items')
    .select('*')
    .eq('sold', false)
    .eq('pending_approval', false)
    .order('created_at', { ascending: false })
    .limit(30);

  // Apply text search if term is provided
  if (sanitizedTerm) {
    const pattern = `%${sanitizedTerm}%`;
    query = query.or(`title.ilike.${pattern},description.ilike.${pattern}`);
  }

  if (category) {
    query = query.eq('category', category);
  }

  // Apply price filters
  if (priceFilter?.min !== undefined) {
    query = query.gte('price', priceFilter.min);
  }
  if (priceFilter?.max !== undefined) {
    query = query.lte('price', priceFilter.max);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error searching marketplace items:', error);
    return [];
  }

  return data || [];
};
