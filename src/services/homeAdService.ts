import { supabase } from '../config/supabase';
import { HomeAd } from '../types';

/**
 * Home Ad Service - Handle home advertising operations
 */

/**
 * Create a new home advertisement
 */
export const createHomeAd = async (
  userId: string,
  title: string,
  description: string,
  mediaUrl: string,
  mediaType: 'image' | 'video',
  linkUrl?: string
): Promise<HomeAd | null> => {
  try {
    // Set expiry date (30 days from now)
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    const { data, error } = await supabase
      .from('home_ads')
      .insert({
        user_id: userId,
        title,
        description,
        media_url: mediaUrl,
        media_type: mediaType,
        link_url: linkUrl,
        status: 'pending',
        payment_status: 'unpaid',
        payment_amount: 15,
        expires_at: expiresAt.toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error creating home ad:', error);
    return null;
  }
};

/**
 * Get approved home ads
 */
export const getApprovedHomeAds = async (): Promise<HomeAd[]> => {
  try {
    const now = new Date().toISOString();
    
    const { data, error } = await supabase
      .from('home_ads')
      .select(`
        *,
        user:users!home_ads_user_id_fkey(*)
      `)
      .eq('status', 'approved')
      .eq('payment_status', 'verified')
      .gt('expires_at', now)
      .order('approved_at', { ascending: false })
      .limit(10);

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching approved ads:', error);
    return [];
  }
};

/**
 * Get user's home ads
 */
export const getUserHomeAds = async (userId: string): Promise<HomeAd[]> => {
  try {
    const { data, error } = await supabase
      .from('home_ads')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching user ads:', error);
    return [];
  }
};

/**
 * Get pending home ads (Admin)
 */
export const getPendingHomeAds = async (): Promise<HomeAd[]> => {
  try {
    const { data, error } = await supabase
      .from('home_ads')
      .select(`
        *,
        user:users!home_ads_user_id_fkey(*)
      `)
      .eq('status', 'pending')
      .eq('payment_status', 'verified')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching pending ads:', error);
    return [];
  }
};

/**
 * Approve home ad (Admin)
 */
export const approveHomeAd = async (
  adId: string,
  adminId: string,
  adminNotes?: string
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('home_ads')
      .update({
        status: 'approved',
        approved_by: adminId,
        approved_at: new Date().toISOString(),
        admin_notes: adminNotes,
      })
      .eq('id', adId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error approving ad:', error);
    return false;
  }
};

/**
 * Reject home ad (Admin)
 */
export const rejectHomeAd = async (
  adId: string,
  adminId: string,
  adminNotes: string
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('home_ads')
      .update({
        status: 'rejected',
        approved_by: adminId,
        approved_at: new Date().toISOString(),
        admin_notes: adminNotes,
      })
      .eq('id', adId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error rejecting ad:', error);
    return false;
  }
};

/**
 * Increment ad views
 */
export const incrementAdViews = async (adId: string): Promise<void> => {
  try {
    await supabase.rpc('increment_ad_views', { ad_id: adId });
  } catch (error) {
    console.error('Error incrementing views:', error);
  }
};

/**
 * Increment ad clicks
 */
export const incrementAdClicks = async (adId: string): Promise<void> => {
  try {
    await supabase.rpc('increment_ad_clicks', { ad_id: adId });
  } catch (error) {
    console.error('Error incrementing clicks:', error);
  }
};

/**
 * Get home ad statistics (Admin)
 */
export const getHomeAdStats = async (): Promise<{
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  totalViews: number;
  totalClicks: number;
}> => {
  try {
    const { data, error } = await supabase
      .from('home_ads')
      .select('status, views, clicks');

    if (error) throw error;

    const stats = {
      total: data?.length || 0,
      pending: 0,
      approved: 0,
      rejected: 0,
      totalViews: 0,
      totalClicks: 0,
    };

    data?.forEach((ad) => {
      if (ad.status === 'pending') stats.pending++;
      if (ad.status === 'approved') stats.approved++;
      if (ad.status === 'rejected') stats.rejected++;
      stats.totalViews += ad.views || 0;
      stats.totalClicks += ad.clicks || 0;
    });

    return stats;
  } catch (error) {
    console.error('Error fetching ad stats:', error);
    return {
      total: 0,
      pending: 0,
      approved: 0,
      rejected: 0,
      totalViews: 0,
      totalClicks: 0,
    };
  }
};
