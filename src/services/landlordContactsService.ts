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
    console.log('[LANDLORD_CONTACTS] Creating contact:', contact.name);
    
    const { data, error } = await supabase
      .from('landlord_contacts')
      .insert({
        name: contact.name,
        phone_numbers: contact.phone_numbers || [],
        email: contact.email || null,
        location: contact.location || null,
        property_count: contact.property_count || 0,
        notes: contact.notes || null,
        created_by: contact.created_by || null,
      })
      .select()
      .single();

    if (error) {
      console.error('[LANDLORD_CONTACTS] Create error:', error);
      throw error;
    }
    
    console.log('[LANDLORD_CONTACTS] Contact created successfully:', data?.id);
    return data;
  } catch (error: any) {
    console.error('[LANDLORD_CONTACTS] Error creating contact:', error?.message || error);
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
    console.log('[LANDLORD_CONTACTS] Updating contact:', id);
    
    // Clean up undefined values
    const cleanUpdates: any = {};
    if (updates.name !== undefined) cleanUpdates.name = updates.name;
    if (updates.phone_numbers !== undefined) cleanUpdates.phone_numbers = updates.phone_numbers;
    if (updates.email !== undefined) cleanUpdates.email = updates.email || null;
    if (updates.location !== undefined) cleanUpdates.location = updates.location || null;
    if (updates.property_count !== undefined) cleanUpdates.property_count = updates.property_count || 0;
    if (updates.notes !== undefined) cleanUpdates.notes = updates.notes || null;
    
    const { error } = await supabase
      .from('landlord_contacts')
      .update(cleanUpdates)
      .eq('id', id);

    if (error) {
      console.error('[LANDLORD_CONTACTS] Update error:', error);
      throw error;
    }
    
    console.log('[LANDLORD_CONTACTS] Contact updated successfully');
    return true;
  } catch (error: any) {
    console.error('[LANDLORD_CONTACTS] Error updating contact:', error?.message || error);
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
