import { supabase } from '../config/supabase';
import { Share } from 'react-native';

/**
 * Advertisement Social Service - Handle likes, comments, and shares
 */

// ============================================================================
// LIKES
// ============================================================================

type AnyAdType = 'student' | 'home';

const tablesByType: Record<AnyAdType, { likes: string; likesInsert: (id: string) => Record<string, any>; checkColumns: { ad: string; user: string } }> = {
  student: {
    likes: 'advertisement_likes',
    likesInsert: (id: string) => ({ advertisement_id: id }),
    checkColumns: { ad: 'advertisement_id', user: 'user_id' },
  },
  home: {
    likes: 'home_ad_likes',
    likesInsert: (id: string) => ({ home_ad_id: id }),
    checkColumns: { ad: 'home_ad_id', user: 'user_id' },
  },
};

const resolveAdTable = (type: AnyAdType | null | undefined) =>
  tablesByType[type ?? 'student'];

export const likeAd = async (
  adId: string,
  userId: string,
  type: AnyAdType | null
): Promise<boolean> => {
  try {
    const table = resolveAdTable(type);
    const { likes, likesInsert, checkColumns } = table;
    const onConflict = `${checkColumns.ad},${checkColumns.user}`;
    const { error } = await supabase
      .from(likes)
      .upsert(
        {
          ...likesInsert(adId),
          user_id: userId,
        },
        {
          onConflict,
          ignoreDuplicates: true,
        }
      );

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error liking ad:', error);
    return false;
  }
};

export const unlikeAd = async (
  adId: string,
  userId: string,
  type: AnyAdType | null
): Promise<boolean> => {
  try {
    const table = resolveAdTable(type);
    const { likes, checkColumns } = table;
    const { error } = await supabase
      .from(likes)
      .delete()
      .eq(checkColumns.ad, adId)
      .eq(checkColumns.user, userId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error unliking ad:', error);
    return false;
  }
};

export const isAdLiked = async (
  adId: string,
  userId: string,
  type: AnyAdType | null
): Promise<boolean> => {
  try {
    const table = resolveAdTable(type);
    const { likes, checkColumns } = table;
    const { data, error } = await supabase
      .from(likes)
      .select('id')
      .eq(checkColumns.ad, adId)
      .eq(checkColumns.user, userId)
      .maybeSingle();

    if (error) throw error;
    return !!data;
  } catch (error) {
    console.error('Error checking like status:', error);
    return false;
  }
};

// ============================================================================
// COMMENTS
// ============================================================================

export interface AdvertisementComment {
  id: string;
  advertisement_id: string;
  user_id: string;
  comment: string;
  parent_comment_id: string | null;
  likes_count: number;
  created_at: string;
  updated_at: string;
  user: {
    full_name: string;
    avatar_url: string | null;
  };
}

export const addComment = async (
  advertisementId: string,
  userId: string,
  comment: string,
  parentCommentId?: string
): Promise<AdvertisementComment | null> => {
  try {
    const { data, error } = await supabase
      .from('advertisement_comments')
      .insert({
        advertisement_id: advertisementId,
        user_id: userId,
        comment: comment.trim(),
        parent_comment_id: parentCommentId || null,
      })
      .select(`
        *,
        user:users(full_name, avatar_url)
      `)
      .single();

    if (error) throw error;
    return data as AdvertisementComment;
  } catch (error) {
    console.error('Error adding comment:', error);
    return null;
  }
};

export const getComments = async (
  advertisementId: string
): Promise<AdvertisementComment[]> => {
  try {
    const { data, error } = await supabase
      .from('advertisement_comments')
      .select(`
        *,
        user:users(full_name, avatar_url)
      `)
      .eq('advertisement_id', advertisementId)
      .is('parent_comment_id', null)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []) as AdvertisementComment[];
  } catch (error) {
    console.error('Error fetching comments:', error);
    return [];
  }
};

export const getReplies = async (
  parentCommentId: string
): Promise<AdvertisementComment[]> => {
  try {
    const { data, error } = await supabase
      .from('advertisement_comments')
      .select(`
        *,
        user:users(full_name, avatar_url)
      `)
      .eq('parent_comment_id', parentCommentId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return (data || []) as AdvertisementComment[];
  } catch (error) {
    console.error('Error fetching replies:', error);
    return [];
  }
};

export const deleteComment = async (
  commentId: string,
  userId: string
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('advertisement_comments')
      .delete()
      .eq('id', commentId)
      .eq('user_id', userId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error deleting comment:', error);
    return false;
  }
};

// ============================================================================
// SHARES
// ============================================================================

export type ShareMethod = 'whatsapp' | 'facebook' | 'twitter' | 'email' | 'copy_link' | 'other';

export const shareAdvertisement = async (
  advertisementId: string,
  userId: string,
  title: string,
  description: string,
  method?: ShareMethod
): Promise<boolean> => {
  try {
    // Use React Native Share API
    const result = await Share.share({
      title: title,
      message: `${title}\n\n${description}\n\nCheck out this advertisement on UniHouse!`,
    });

    // Log the share
    if (result.action === Share.sharedAction) {
      await supabase.from('advertisement_shares').insert({
        advertisement_id: advertisementId,
        user_id: userId,
        share_method: method || 'other',
      });
      return true;
    }

    return false;
  } catch (error) {
    console.error('Error sharing advertisement:', error);
    return false;
  }
};

export const incrementViews = async (advertisementId: string): Promise<void> => {
  try {
    await supabase.rpc('increment_advertisement_views', { ad_id: advertisementId });
  } catch (error) {
    console.error('Error incrementing views:', error);
  }
};

// ============================================================================
// STATS
// ============================================================================

export interface AdvertisementStats {
  likes_count: number;
  comments_count: number;
  shares_count: number;
  views_count: number;
}

export const getAdvertisementStats = async (
  advertisementId: string
): Promise<AdvertisementStats> => {
  try {
    const { data, error } = await supabase
      .from('advertisements')
      .select('likes_count, comments_count, shares_count, views_count')
      .eq('id', advertisementId)
      .single();

    if (error) throw error;
    return data as AdvertisementStats;
  } catch (error) {
    console.error('Error fetching advertisement stats:', error);
    return {
      likes_count: 0,
      comments_count: 0,
      shares_count: 0,
      views_count: 0,
    };
  }
};

// ============================================================================
// HOME AD (ADMIN) SOCIAL HELPERS
// ============================================================================

export interface HomeAdStats {
  likes_count: number;
  comments_count: number;
  shares_count: number;
  views_count: number;
  is_liked: boolean;
}

export interface HomeAdComment {
  id: string;
  user_id: string;
  user_name: string;
  user_avatar: string | null;
  comment: string;
  created_at: string;
  replies_count: number;
}

export const getHomeAdStats = async (homeAdId: string): Promise<HomeAdStats | null> => {
  try {
    const { data, error } = await supabase
      .rpc('get_home_ad_stats', { home_ad: homeAdId });

    if (error) throw error;
    if (!data || data.length === 0) {
      return null;
    }

    const [stats] = data as HomeAdStats[];
    return stats;
  } catch (error) {
    console.error('Error fetching home ad stats:', error);
    return null;
  }
};

export const getHomeAdComments = async (homeAdId: string): Promise<HomeAdComment[]> => {
  try {
    const { data, error } = await supabase
      .rpc('get_home_ad_comments', { home_ad: homeAdId });

    if (error) throw error;
    return (data || []) as HomeAdComment[];
  } catch (error) {
    console.error('Error fetching home ad comments:', error);
    return [];
  }
};

export const addHomeAdComment = async (
  homeAdId: string,
  userId: string,
  comment: string,
  parentCommentId?: string
): Promise<string | null> => {
  try {
    const { data, error } = await supabase.rpc('add_home_ad_comment', {
      home_ad: homeAdId,
      user_uuid: userId,
      comment_text: comment.trim(),
      parent_comment: parentCommentId || null,
    });

    if (error) throw error;
    return (data as string) || null;
  } catch (error) {
    console.error('Error adding home ad comment:', error);
    return null;
  }
};

export const deleteHomeAdComment = async (
  commentId: string,
  userId: string
): Promise<boolean> => {
  try {
    const { error } = await supabase.rpc('delete_home_ad_comment', {
      comment_id: commentId,
      user_uuid: userId,
    });

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error deleting home ad comment:', error);
    return false;
  }
};

export const likeHomeAd = async (homeAdId: string, userId: string): Promise<boolean> => {
  try {
    const { error } = await supabase.rpc('like_home_ad', {
      home_ad: homeAdId,
      user_uuid: userId,
    });

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error liking home ad:', error);
    return false;
  }
};

export const unlikeHomeAd = async (homeAdId: string, userId: string): Promise<boolean> => {
  try {
    const { error } = await supabase.rpc('unlike_home_ad', {
      home_ad: homeAdId,
      user_uuid: userId,
    });

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error unliking home ad:', error);
    return false;
  }
};

export const incrementHomeAdViews = async (homeAdId: string): Promise<void> => {
  try {
    await supabase.rpc('increment_home_ad_views', { home_ad: homeAdId });
  } catch (error) {
    console.error('Error incrementing home ad views:', error);
  }
};

export const incrementHomeAdShares = async (
  homeAdId: string,
  userId?: string,
  shareMethod: ShareMethod = 'other'
): Promise<void> => {
  try {
    await supabase.rpc('increment_home_ad_shares', {
      home_ad: homeAdId,
      user_uuid: userId || null,
      share_method: shareMethod,
    });
  } catch (error) {
    console.error('Error incrementing home ad shares:', error);
  }
};
