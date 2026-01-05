import { supabase } from '../config/supabase';
import { LandlordContact } from '../types';

/**
 * Landlord Contacts Service - Admin phone book management
 */

/**
 * Get all landlord contacts
 */
export const getLandlordContacts = async (): Promise<LandlordContact[]> => {
  try {
    const { data, error } = await supabase
      .from('landlord_contacts')
      .select('*')
      .order('name', { ascending: true });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching landlord contacts:', error);
    return [];
  }
};

/**
 * Get landlord contact by ID
 */
export const getLandlordContact = async (id: string): Promise<LandlordContact | null> => {
  try {
    const { data, error } = await supabase
      .from('landlord_contacts')
      .select('*')
      .eq('id', id)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  } catch (error) {
    console.error('Error fetching landlord contact:', error);
    return null;
  }
};

/**
 * Create new landlord contact
 */
export const createLandlordContact = async (
  contact: Omit<LandlordContact, 'id' | 'created_at' | 'updated_at'>
): Promise<LandlordContact | null> => {
  try {
    const { data, error } = await supabase
      .from('landlord_contacts')
      .insert({
        name: contact.name,
        phone_numbers: contact.phone_numbers,
        email: contact.email,
        location: contact.location,
        property_count: contact.property_count,
        notes: contact.notes,
        created_by: contact.created_by,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error creating landlord contact:', error);
    return null;
  }
};

/**
 * Update landlord contact
 */
export const updateLandlordContact = async (
  id: string,
  updates: Partial<Omit<LandlordContact, 'id' | 'created_at' | 'updated_at'>>
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('landlord_contacts')
      .update(updates)
      .eq('id', id);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error updating landlord contact:', error);
    return false;
  }
};

/**
 * Delete landlord contact
 */
export const deleteLandlordContact = async (id: string): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('landlord_contacts')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error deleting landlord contact:', error);
    return false;
  }
};

/**
 * Search landlord contacts by name or phone
 */
export const searchLandlordContacts = async (query: string): Promise<LandlordContact[]> => {
  try {
    if (!query.trim()) {
      return await getLandlordContacts();
    }

    const { data, error } = await supabase
      .from('landlord_contacts')
      .select('*')
      .or(`name.ilike.%${query}%,location.ilike.%${query}%`)
      .order('name', { ascending: true });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error searching landlord contacts:', error);
    return [];
  }
};
