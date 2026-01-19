import { supabase } from '../config/supabase';
import { Listing, MarketplaceItem } from '../types';
import { 
  sanitizeSearchTerm as sanitizeSearch, 
  sanitizePrice, 
  checkRateLimit 
} from '../utils/security';

/**
 * Enhanced search term sanitization
 * Prevents SQL injection and limits search abuse
 */
const sanitizeSearchTerm = (term: string | null | undefined): string => {
  if (!term) return '';
  // Use the security utility for comprehensive sanitization
  return sanitizeSearch(term);
};

/**
 * Validates and sanitizes price filter values
 */
const sanitizePriceFilter = (priceFilter?: { min?: number; max?: number }): { min?: number; max?: number } | undefined => {
  if (!priceFilter) return undefined;
  
  const result: { min?: number; max?: number } = {};
  
  if (priceFilter.min !== undefined) {
    const sanitized = sanitizePrice(priceFilter.min);
    if (sanitized !== null && sanitized >= 0) {
      result.min = sanitized;
    }
  }
  
  if (priceFilter.max !== undefined) {
    const sanitized = sanitizePrice(priceFilter.max);
    if (sanitized !== null && sanitized >= 0) {
      result.max = sanitized;
    }
  }
  
  // Ensure min <= max
  if (result.min !== undefined && result.max !== undefined && result.min > result.max) {
    [result.min, result.max] = [result.max, result.min];
  }
  
  return Object.keys(result).length > 0 ? result : undefined;
};

export type ListingSearchFilter = 'rooms' | 'apartments' | 'houses' | 'listings' | null;
export type MarketplaceSearchFilter = MarketplaceItem['category'] | null;

export const searchListings = async (
  term: string,
  filter: ListingSearchFilter = null,
  priceFilter?: { min?: number; max?: number },
  locationFilter?: string
): Promise<Listing[]> => {
  // Rate limiting to prevent search abuse
  const rateLimit = checkRateLimit('search_listings', 30, 60000); // 30 searches per minute
  if (!rateLimit.allowed) {
    console.warn('Search rate limit exceeded');
    return [];
  }

  const sanitizedTerm = sanitizeSearchTerm(term);
  const sanitizedPriceFilter = sanitizePriceFilter(priceFilter);
  const sanitizedLocation = locationFilter ? sanitizeSearchTerm(locationFilter) : undefined;

  // Allow search without text if filters are applied
  if (!sanitizedTerm && !sanitizedPriceFilter?.min && !sanitizedPriceFilter?.max && !sanitizedLocation) {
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

  // Apply price filters with sanitized values
  if (sanitizedPriceFilter?.min !== undefined) {
    query = query.gte('price', sanitizedPriceFilter.min);
  }
  if (sanitizedPriceFilter?.max !== undefined) {
    query = query.lte('price', sanitizedPriceFilter.max);
  }

  // Apply location filter with sanitized value
  if (sanitizedLocation) {
    const locationPattern = `%${sanitizedLocation}%`;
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
  // Rate limiting
  const rateLimit = checkRateLimit('search_marketplace', 30, 60000);
  if (!rateLimit.allowed) {
    console.warn('Search rate limit exceeded');
    return [];
  }

  const sanitizedTerm = sanitizeSearchTerm(term);
  const sanitizedPriceFilter = sanitizePriceFilter(priceFilter);

  // Allow search without text if filters are applied
  if (!sanitizedTerm && !sanitizedPriceFilter?.min && !sanitizedPriceFilter?.max) {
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

  // Validate category to prevent injection
  const validCategories = ['electronics', 'books', 'furniture', 'clothing', 'headphones', 'other'];
  if (category && validCategories.includes(category)) {
    query = query.eq('category', category);
  }

  // Apply price filters with sanitized values
  if (sanitizedPriceFilter?.min !== undefined) {
    query = query.gte('price', sanitizedPriceFilter.min);
  }
  if (sanitizedPriceFilter?.max !== undefined) {
    query = query.lte('price', sanitizedPriceFilter.max);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Error searching marketplace items:', error);
    return [];
  }

  return data || [];
};
