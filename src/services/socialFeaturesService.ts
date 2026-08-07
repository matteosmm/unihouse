import { supabase } from '../config/supabase';
import { sendInstantNotification } from './realtimeNotificationService';
import { sendPushNotificationsBatch, shouldAppSendPush } from './pushNotificationService';

export interface Comment {
  id: string;
  user_id: string;
  target_type: 'marketplace_item' | 'listing';
  target_id: string;
  content: string;
  created_at: string;
  updated_at: string;
  user?: {
    id: string;
    full_name: string;
    avatar_url?: string;
  };
}

export interface Like {
  id: string;
  user_id: string;
  target_type: 'marketplace_item' | 'listing';
  target_id: string;
  created_at: string;
}

export interface Share {
  id: string;
  user_id: string;
  target_type: 'marketplace_item' | 'listing';
  target_id: string;
  created_at: string;
}

export interface SocialStats {
  comment_count: number;
  like_count: number;
  share_count: number;
  user_liked: boolean;
}

const normalizeCommentUser = (user: any) => {
  if (Array.isArray(user)) {
    return user[0] || undefined;
  }
  return user || undefined;
};

const normalizeComment = (row: any): Comment => ({
  ...row,
  user: normalizeCommentUser(row?.user),
});

/**
 * Social Features Service - Comments, Likes, Shares for marketplace items and listings
 */

/**
 * Get social stats for a target (comments, likes, shares count + user's like status)
 */
export const getSocialStats = async (
  targetType: 'marketplace_item' | 'listing',
  targetId: string,
  userId?: string
): Promise<SocialStats> => {
  try {
    const [commentCount, likeCount, shareCount, userLiked] = await Promise.all([
      getCommentCount(targetType, targetId),
      getLikeCount(targetType, targetId),
      getShareCount(targetType, targetId),
      userId ? hasUserLiked(userId, targetType, targetId) : Promise.resolve(false),
    ]);

    return {
      comment_count: commentCount,
      like_count: likeCount,
      share_count: shareCount,
      user_liked: userLiked,
    };
  } catch (error) {
    console.error('Error getting social stats:', error);
    return {
      comment_count: 0,
      like_count: 0,
      share_count: 0,
      user_liked: false,
    };
  }
};

/**
 * COMMENTS
 */

/**
 * Get comments for a target
 */
export const getComments = async (
  targetType: 'marketplace_item' | 'listing',
  targetId: string,
  limit: number = 50,
  offset: number = 0
): Promise<Comment[]> => {
  try {
    const { data, error } = await supabase
      .from('comments')
      .select(`
        id,
        user_id,
        target_type,
        target_id,
        content,
        created_at,
        updated_at,
        user:users!comments_user_id_fkey (
          id,
          full_name,
          avatar_url
        )
      `)
      .eq('target_type', targetType)
      .eq('target_id', targetId)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw error;
    return (data || []).map(normalizeComment);
  } catch (error) {
    console.error('Error fetching comments:', error);
    return [];
  }
};

/**
 * Add a comment
 */
export const addComment = async (
  targetType: 'marketplace_item' | 'listing',
  targetId: string,
  content: string,
  userId: string
): Promise<Comment | null> => {
  try {
    const { data, error } = await supabase
      .from('comments')
      .insert({
        user_id: userId,
        target_type: targetType,
        target_id: targetId,
        content: content.trim(),
      })
      .select(`
        id,
        user_id,
        target_type,
        target_id,
        content,
        created_at,
        updated_at,
        user:users!comments_user_id_fkey (
          id,
          full_name,
          avatar_url
        )
      `)
      .single();

    if (error) throw error;

    // Notification will be sent automatically by database trigger
    // No need to call sendInstantNotification here

    return normalizeComment(data);
  } catch (error) {
    console.error('Error adding comment:', error);
    return null;
  }
};

/**
 * Update a comment
 */
export const updateComment = async (
  commentId: string,
  content: string,
  userId: string
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('comments')
      .update({
        content: content.trim(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', commentId)
      .eq('user_id', userId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error updating comment:', error);
    return false;
  }
};

/**
 * Delete a comment
 */
export const deleteComment = async (
  commentId: string,
  userId: string
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('comments')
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

/**
 * Get comment count for a target
 */
export const getCommentCount = async (
  targetType: 'marketplace_item' | 'listing',
  targetId: string
): Promise<number> => {
  try {
    const { count, error } = await supabase
      .from('comments')
      .select('*', { count: 'exact', head: true })
      .eq('target_type', targetType)
      .eq('target_id', targetId);

    if (error) throw error;
    return count || 0;
  } catch (error) {
    console.error('Error getting comment count:', error);
    return 0;
  }
};

/**
 * LIKES
 */

/**
 * Toggle like (add if not exists, remove if exists)
 */
export const toggleLike = async (
  targetType: 'marketplace_item' | 'listing',
  targetId: string,
  userId: string
): Promise<{ liked: boolean; like_count: number }> => {
  try {
    // Check if user already liked
    const { data: existingLike } = await supabase
      .from('likes')
      .select('id')
      .eq('user_id', userId)
      .eq('target_type', targetType)
      .eq('target_id', targetId)
      .single();

    if (existingLike) {
      // Unlike
      await supabase
        .from('likes')
        .delete()
        .eq('id', existingLike.id);

      const likeCount = await getLikeCount(targetType, targetId);
      return { liked: false, like_count: likeCount };
    } else {
      // Like
      await supabase
        .from('likes')
        .insert({
          user_id: userId,
          target_type: targetType,
          target_id: targetId,
        });

      const likeCount = await getLikeCount(targetType, targetId);
      return { liked: true, like_count: likeCount };
    }
  } catch (error) {
    console.error('Error toggling like:', error);
    return { liked: false, like_count: 0 };
  }
};

/**
 * Check if user liked a target
 */
export const hasUserLiked = async (
  userId: string,
  targetType: 'marketplace_item' | 'listing',
  targetId: string
): Promise<boolean> => {
  try {
    const { data, error } = await supabase
      .from('likes')
      .select('id')
      .eq('user_id', userId)
      .eq('target_type', targetType)
      .eq('target_id', targetId)
      .single();

    if (error && error.code !== 'PGRST116') throw error; // PGRST116 is "not found"
    return !!data;
  } catch (error) {
    console.error('Error checking if user liked:', error);
    return false;
  }
};

/**
 * Get like count for a target
 */
export const getLikeCount = async (
  targetType: 'marketplace_item' | 'listing',
  targetId: string
): Promise<number> => {
  try {
    const { count, error } = await supabase
      .from('likes')
      .select('*', { count: 'exact', head: true })
      .eq('target_type', targetType)
      .eq('target_id', targetId);

    if (error) throw error;
    return count || 0;
  } catch (error) {
    console.error('Error getting like count:', error);
    return 0;
  }
};

/**
 * SHARES
 */

/**
 * Record a share
 */
export const recordShare = async (
  targetType: 'marketplace_item' | 'listing',
  targetId: string,
  userId: string
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('shares')
      .insert({
        user_id: userId,
        target_type: targetType,
        target_id: targetId,
      });

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error recording share:', error);
    return false;
  }
};

/**
 * Get share count for a target
 */
export const getShareCount = async (
  targetType: 'marketplace_item' | 'listing',
  targetId: string
): Promise<number> => {
  try {
    const { count, error } = await supabase
      .from('shares')
      .select('*', { count: 'exact', head: true })
      .eq('target_type', targetType)
      .eq('target_id', targetId);

    if (error) throw error;
    return count || 0;
  } catch (error) {
    console.error('Error getting share count:', error);
    return 0;
  }
};

/**
 * NOTIFICATION HELPERS
 */

/**
 * Send booking notification to agent
 */
export const notifyAgentOfBooking = async (
  agentId: string,
  bookingData: {
    booking_id: string;
    student_name: string;
    listing_title: string;
    reservation_fee: number;
  }
): Promise<void> => {
  await sendInstantNotification(
    agentId,
    'booking',
    'New Booking Request',
    `${bookingData.student_name} wants to book your listing: ${bookingData.listing_title}`,
    {
      booking_id: bookingData.booking_id,
      student_name: bookingData.student_name,
      listing_title: bookingData.listing_title,
      reservation_fee: bookingData.reservation_fee,
    }
  );
};

/**
 * Send payment approval needed notification to admins
 */
export const notifyAdminsOfPaymentApproval = async (
  paymentData: {
    payment_id: string;
    payer_name: string;
    amount: number;
    payment_type: string;
  }
): Promise<void> => {
  try {
    // Get all admin users
    const { data: admins } = await supabase
      .from('users')
      .select('id')
      .eq('role', 'admin');

    if (!admins) return;

    // Send notification to each admin
    for (const admin of admins) {
      await sendInstantNotification(
        admin.id,
        'payment_approval',
        'Payment Requires Approval',
        `${paymentData.payer_name} submitted a ${paymentData.payment_type} of K${paymentData.amount}`,
        {
          payment_id: paymentData.payment_id,
          payer_name: paymentData.payer_name,
          amount: paymentData.amount,
          payment_type: paymentData.payment_type,
        }
      );
    }
  } catch (error) {
    console.error('Error notifying admins of payment approval:', error);
  }
};

/**
 * Send new listing notification to students
 */
/**
 * How many `create_notification` calls are in flight at once.
 *
 * The rows still have to go through the RPC one at a time (it is the
 * SECURITY DEFINER path that gets past RLS), but they do not have to go one
 * AFTER another. Eight keeps the round trips overlapping without opening
 * hundreds of concurrent requests on a phone.
 */
const NOTIFICATION_WRITE_CONCURRENCY = 8;

const mapWithConcurrency = async <T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> => {
  const results: R[] = new Array(items.length);
  let cursor = 0;

  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index]);
    }
  });

  await Promise.all(runners);
  return results;
};

/**
 * Announce a new listing to every student.
 *
 * This used to await one `sendInstantNotification` per student, in sequence,
 * and each of those cost a row insert plus up to three token lookups, an Expo
 * call and a log write. On an audience of a few hundred that is minutes - and
 * the upload screens awaited it before showing "Success", so the uploader sat
 * on a spinner for the whole broadcast.
 *
 * Now the rows are written with bounded concurrency and the pushes go out in
 * one batched pass. Callers should also NOT await this: the listing row is
 * already saved by the time it runs.
 */
export const notifyStudentsOfNewListing = async (
  listingData: {
    listing_id: string;
    title: string;
    location?: string;
    type: string;
    price: number;
  },
  excludeUserId: string
): Promise<void> => {
  try {
    // Get all students except the listing owner
    const { data: students } = await supabase
      .from('users')
      .select('id')
      .eq('role', 'student')
      .neq('id', excludeUserId);

    if (!students || students.length === 0) return;

    const title = 'New Listing Available';
    const message = `A new ${listingData.type} is now available near ${listingData.location || 'your area'}`;
    const payload = {
      type: 'listing',
      listing_id: listingData.listing_id,
      title: listingData.title,
      location: listingData.location,
      type_label: listingData.type,
      price: listingData.price,
    };

    const created = await mapWithConcurrency(
      students,
      NOTIFICATION_WRITE_CONCURRENCY,
      async (student: any) => {
        try {
          const { data: notificationId, error } = await supabase.rpc('create_notification', {
            p_user_id: student.id,
            p_type: 'listing',
            p_title: title,
            p_message: message,
            p_data: payload,
          });

          if (error) throw error;
          return { userId: student.id as string, notificationId: notificationId ?? null };
        } catch (error) {
          console.warn('Failed to create listing notification for a student', error);
          return null;
        }
      }
    );

    // Delivered server-side by the notifications trigger when it is installed;
    // sending here as well would double every one of them.
    if (!(await shouldAppSendPush())) return;

    const messages = created
      .filter((entry): entry is { userId: string; notificationId: string | null } => Boolean(entry))
      .map((entry) => ({
        userId: entry.userId,
        title,
        body: message,
        // Each recipient keeps their own notification_id so tapping the push
        // routes and marks read correctly, and so the app can recognise it as
        // already delivered.
        data: { ...payload, notification_id: entry.notificationId ?? undefined },
      }));

    await sendPushNotificationsBatch(messages);
  } catch (error) {
    console.error('Error notifying students of new listing:', error);
  }
};
