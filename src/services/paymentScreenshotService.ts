import { supabase } from '../config/supabase';
import { uploadImage } from './imageUploadService';
import { PaymentScreenshot } from '../types';
import { sendPushNotification } from './pushNotificationService';
import { SERVER_SIDE_NOTIFICATION_PUSH } from '../config/push';

/**
 * Payment Screenshot Service - Handle screenshot payment proofs
 */

/**
 * Upload payment screenshot
 */
export const uploadPaymentScreenshot = async (
  userId: string,
  referenceType: 'booking' | 'marketplace' | 'home_ad',
  referenceId: string,
  amount: number,
  screenshotUri: string,
  paymentMethod?: string,
  transactionId?: string
): Promise<PaymentScreenshot | null> => {
  try {
    // Upload screenshot to storage
    console.log('Uploading payment screenshot...');
    const screenshotUrl = await uploadImage(screenshotUri, 'payment-screenshots');
    console.log('Screenshot uploaded:', screenshotUrl);

    // Create payment screenshot record
    const { data, error } = await supabase
      .from('payment_screenshots')
      .insert({
        user_id: userId,
        reference_type: referenceType,
        reference_id: referenceId,
        amount,
        screenshot_url: screenshotUrl,
        payment_method: paymentMethod,
        transaction_id: transactionId,
        status: 'pending',
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error uploading payment screenshot:', error);
    return null;
  }
};

/**
 * Get user's payment screenshots
 */
export const getUserPaymentScreenshots = async (
  userId: string
): Promise<PaymentScreenshot[]> => {
  try {
    const { data, error } = await supabase
      .from('payment_screenshots')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching payment screenshots:', error);
    return [];
  }
};

/**
 * Get payment screenshot by reference
 */
export const getPaymentScreenshotByReference = async (
  referenceType: string,
  referenceId: string
): Promise<PaymentScreenshot | null> => {
  try {
    const { data, error } = await supabase
      .from('payment_screenshots')
      .select('*')
      .eq('reference_type', referenceType)
      .eq('reference_id', referenceId)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  } catch (error) {
    console.error('Error fetching payment screenshot:', error);
    return null;
  }
};

/**
 * Get all pending payment screenshots (Admin)
 */
export const getPendingPaymentScreenshots = async (): Promise<PaymentScreenshot[]> => {
  try {
    const { data, error } = await supabase
      .from('payment_screenshots')
      .select(`
        *,
        user:users(*)
      `)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching pending screenshots:', error);
    return [];
  }
};

export const verifyPaymentScreenshot = async (
  screenshotId: string,
  adminId: string,
  approved: boolean,
  adminNotes?: string
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('payment_screenshots')
      .update({
        status: approved ? 'approved' : 'rejected',
        verified_by: adminId,
        verified_at: new Date().toISOString(),
        admin_notes: adminNotes,
      })
      .eq('id', screenshotId);

    if (error) throw error;

    // If approved, update the related record and send notification
    if (approved) {
      const { data: screenshot } = await supabase
        .from('payment_screenshots')
        .select('*')
        .eq('id', screenshotId)
        .single();

      if (screenshot) {
        await updateRelatedPaymentStatus(
          screenshot.reference_type,
          screenshot.reference_id,
          adminId
        );

        // Send notification to user using secure RPC
        await supabase.rpc('create_notification', {
          p_user_id: screenshot.user_id,
          p_type: 'approval',
          p_title: 'Payment Approved',
          p_message: `Your payment of K${screenshot.amount} has been approved!`,
          p_data: { screenshot_id: screenshotId, reference_type: screenshot.reference_type },
        });
        
        // Delivered server-side by the notifications trigger; sending here
        // too would duplicate it. See src/config/push.ts.
        if (!SERVER_SIDE_NOTIFICATION_PUSH) {
          await sendPushNotification(
            screenshot.user_id,
            '✅ Payment Approved',
            `Your payment of K${screenshot.amount} has been approved!`,
            { type: 'approval', screenshot_id: screenshotId, reference_type: screenshot.reference_type }
          );
        }
      }
    } else {
      // Send rejection notification
      const { data: screenshot } = await supabase
        .from('payment_screenshots')
        .select('*')
        .eq('id', screenshotId)
        .single();

      if (screenshot) {
        // Send rejection notification using secure RPC
        await supabase.rpc('create_notification', {
          p_user_id: screenshot.user_id,
          p_type: 'rejection',
          p_title: 'Payment Rejected',
          p_message: `Your payment has been rejected. ${adminNotes || ''}`,
          p_data: { screenshot_id: screenshotId, reference_type: screenshot.reference_type },
        });
        
        // Delivered server-side by the notifications trigger.
        if (!SERVER_SIDE_NOTIFICATION_PUSH) {
          await sendPushNotification(
            screenshot.user_id,
            '❌ Payment Rejected',
            `Your payment has been rejected. ${adminNotes || 'Please contact support.'}`,
            { type: 'rejection', screenshot_id: screenshotId, reference_type: screenshot.reference_type }
          );
        }
      }
    }

    return true;
  } catch (error) {
    console.error('Error verifying payment screenshot:', error);
    return false;
  }
};

/**
 * Update related record payment status
 */
const updateRelatedPaymentStatus = async (
  referenceType: string,
  referenceId: string,
  adminId: string
): Promise<void> => {
  try {
    switch (referenceType) {
      case 'booking':
        await supabase
          .from('bookings')
          .update({
            payment_status: 'paid',
            payment_method: 'screenshot',
            screenshot_verified: true,
            paid_at: new Date().toISOString(),
          })
          .eq('id', referenceId);
        break;

      case 'marketplace':
        // Get the marketplace item to send notification
        const { data: item } = await supabase
          .from('marketplace_items')
          .select('title, seller_id')
          .eq('id', referenceId)
          .single();

        await supabase
          .from('marketplace_items')
          .update({
            payment_status: 'verified',
            payment_verified_at: new Date().toISOString(),
            pending_approval: false,
            approved_by: adminId,
            approved_at: new Date().toISOString(),
          })
          .eq('id', referenceId);

        // Send notification to seller using secure RPC
        if (item) {
          await supabase.rpc('create_notification', {
            p_user_id: item.seller_id,
            p_type: 'marketplace',
            p_title: 'Marketplace Item Approved',
            p_message: `Your item "${item.title}" has been approved and is now live in the marketplace!`,
            p_data: { item_id: referenceId },
          });
          
          // Delivered server-side by the notifications trigger.
          if (!SERVER_SIDE_NOTIFICATION_PUSH) {
            await sendPushNotification(
              item.seller_id,
              '🎉 Item Approved',
              `Your item "${item.title}" is now live in the marketplace!`,
              { type: 'marketplace', item_id: referenceId }
            );
          }
        }
        break;

      case 'home_ad':
        await supabase
          .from('home_ads')
          .update({
            payment_status: 'verified',
          })
          .eq('id', referenceId);
        break;
    }
  } catch (error) {
    console.error('Error updating related payment status:', error);
  }
};

/**
 * Get payment screenshot statistics (Admin)
 */
export const getPaymentScreenshotStats = async (): Promise<{
  pending: number;
  approved: number;
  rejected: number;
  total: number;
}> => {
  try {
    const { data, error } = await supabase
      .from('payment_screenshots')
      .select('status');

    if (error) throw error;

    const stats = {
      pending: 0,
      approved: 0,
      rejected: 0,
      total: data?.length || 0,
    };

    data?.forEach((item) => {
      if (item.status === 'pending') stats.pending++;
      if (item.status === 'approved') stats.approved++;
      if (item.status === 'rejected') stats.rejected++;
    });

    return stats;
  } catch (error) {
    console.error('Error fetching payment screenshot stats:', error);
    return { pending: 0, approved: 0, rejected: 0, total: 0 };
  }
};
