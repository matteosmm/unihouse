import { supabase } from '../config/supabase';
import { User } from '../types';
import { sendPushNotification } from './pushNotificationService';
import { SERVER_SIDE_NOTIFICATION_PUSH } from '../config/push';

export interface SupportMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  receiver_id: string;
  message: string;
  attachments?: string[];
  read: boolean;
  read_by?: string[]; // Track which admins have read the message
  created_at: string;
  sender?: User;
  receiver?: User;
}

export interface SupportConversationSummary {
  conversation_id: string;
  student: User;
  last_message: string;
  last_message_at: string;
  unread_count: number;
}

const SUPPORT_NOTIFICATION_TITLE = 'New Support Message';

/**
 * Support staff who should receive incoming support messages.
 *
 * Admins and ministers (union leaders) only. BH Assistances are senders in
 * support chat, not recipients — including them here meant every BH
 * Assistance was notified of every support message while ministers, who
 * actually handle them, were notified of none.
 */
const SUPPORT_STAFF_ROLES = ['admin', 'minister'];

// Get all support staff user IDs for broadcasting messages
const getAllAdminIds = async (): Promise<string[]> => {
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .in('role', SUPPORT_STAFF_ROLES);

  if (error || !data) {
    console.error('Failed to fetch admin IDs:', error);
    return [];
  }

  return data.map((u) => u.id);
};

const getDefaultAdminId = async (): Promise<string | null> => {
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .in('role', SUPPORT_STAFF_ROLES)
    .order('created_at', { ascending: true })
    .limit(1)
    .single();

  if (error || !data) {
    console.error('No admin account available for support chat');
    return null;
  }

  return data.id;
};

const insertNotification = async (
  userId: string,
  message: string,
  data: Record<string, any>
) => {
  try {
    // Create in-app notification using secure RPC
    await supabase.rpc('create_notification', {
      p_user_id: userId,
      p_type: 'message',
      p_title: SUPPORT_NOTIFICATION_TITLE,
      p_message: message,
      p_data: data,
    });

    // Delivered server-side by the notifications trigger; sending here too
    // would duplicate it. See src/config/push.ts.
    if (!SERVER_SIDE_NOTIFICATION_PUSH) {
      await sendPushNotification(userId, SUPPORT_NOTIFICATION_TITLE, message, data);
    }
  } catch (error) {
    console.error('Failed to create support notification:', error);
  }
};

// Notify ALL admins when a student sends a support message
const notifyAllAdmins = async (
  message: string,
  conversationId: string,
  senderId: string
) => {
  try {
    const adminIds = await getAllAdminIds();
    const notificationData = {
      conversation_id: conversationId,
      sender_id: senderId,
    };

    // Send notification to each admin
    await Promise.all(
      adminIds.map((adminId) =>
        insertNotification(adminId, message, notificationData)
      )
    );
  } catch (error) {
    console.error('Failed to notify all admins:', error);
  }
};

export const getSupportMessages = async (
  conversationId: string
): Promise<SupportMessage[]> => {
  const { data, error } = await supabase
    .from('admin_messages')
    .select(`
      *,
      sender:sender_id(*),
      receiver:receiver_id(*)
    `)
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error) throw error;
  return (data as SupportMessage[]) || [];
};

export const sendSupportMessage = async (
  conversationId: string,
  senderId: string,
  receiverId: string,
  message: string
): Promise<SupportMessage | null> => {
  const { data, error } = await supabase
    .from('admin_messages')
    .insert({
      conversation_id: conversationId,
      sender_id: senderId,
      receiver_id: receiverId,
      message,
    })
    .select(`
      *,
      sender:sender_id(*),
      receiver:receiver_id(*)
    `)
    .single();

  if (error) throw error;

  // Create notifications for receiver
  await insertNotification(receiverId, message, {
    conversation_id: conversationId,
    sender_id: senderId,
  });

  return data as SupportMessage;
};

export const sendStudentSupportMessage = async (
  studentId: string,
  message: string
): Promise<SupportMessage | null> => {
  // Re-use student's UUID as conversation id
  const conversationId = studentId;

  // Get a default admin for the receiver_id field (for backwards compatibility)
  // But ALL admins will see this conversation
  let adminId = await getDefaultAdminId();

  if (!adminId) {
    throw new Error('No admin available to receive support messages.');
  }

  // Insert the message
  const { data, error } = await supabase
    .from('admin_messages')
    .insert({
      conversation_id: conversationId,
      sender_id: studentId,
      receiver_id: adminId, // Default admin, but all admins can see
      message,
    })
    .select(`
      *,
      sender:sender_id(*),
      receiver:receiver_id(*)
    `)
    .single();

  if (error) throw error;

  // Notify ALL admins about the new message
  await notifyAllAdmins(message, conversationId, studentId);

  return data as SupportMessage;
};

export const sendAgentSupportMessage = async (
  agentId: string,
  message: string
): Promise<SupportMessage | null> => {
  const conversationId = agentId;

  // Get a default admin for the receiver_id field
  let supportReceiverId = await getDefaultAdminId();

  if (!supportReceiverId) {
    throw new Error('No admin or BH Assistance available to receive support messages.');
  }

  // Insert the message
  const { data, error } = await supabase
    .from('admin_messages')
    .insert({
      conversation_id: conversationId,
      sender_id: agentId,
      receiver_id: supportReceiverId,
      message,
    })
    .select(`
      *,
      sender:sender_id(*),
      receiver:receiver_id(*)
    `)
    .single();

  if (error) throw error;

  // Notify ALL admins about the new message
  await notifyAllAdmins(message, conversationId, agentId);

  return data as SupportMessage;
};

export const sendAdminSupportMessage = async (
  adminId: string,
  conversationId: string,
  message: string
): Promise<SupportMessage | null> => {
  // Fetch student id from conversation
  const { data, error } = await supabase
    .from('admin_messages')
    .select(`
      *,
      sender:sender_id!inner(*)
    `)
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Error fetching conversation data:', error);
  }

  let studentId: string | null = null;

  if (data) {
    const senderUser = Array.isArray(data.sender)
      ? (data.sender[0] as User | undefined)
      : (data.sender as User | undefined);

    studentId = senderUser?.role === 'student' ? data.sender_id : data.receiver_id;
  }

  if (!studentId) {
    studentId = conversationId;
  }

  if (!studentId) {
    throw new Error('Unable to determine student for this conversation.');
  }

  return sendSupportMessage(conversationId, adminId, studentId, message);
};

export const markSupportMessagesRead = async (
  conversationId: string,
  userId: string
): Promise<void> => {
  const { error } = await supabase
    .from('admin_messages')
    .update({ read: true, read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .neq('sender_id', userId)
    .eq('read', false);

  if (error) throw error;
};

export const subscribeToSupportMessages = (
  conversationId: string,
  callback: (message: SupportMessage) => void
) =>
  supabase
    .channel(`support_chat:${conversationId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'admin_messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      async (payload) => {
        const { data, error } = await supabase
          .from('admin_messages')
          .select(`
            *,
            sender:sender_id(*),
            receiver:receiver_id(*)
          `)
          .eq('id', payload.new.id)
          .single();

        if (!error && data) {
          callback(data as SupportMessage);
        }
      }
    )
    .subscribe();

// Subscribe to ALL new support messages (for admin inbox)
// This ensures all admins see new messages in real-time
export const subscribeToAdminSupportInbox = (
  adminId: string,
  callback: (message: SupportMessage) => void
) =>
  supabase
    .channel(`support_inbox_all:${adminId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'admin_messages',
      },
      async (payload) => {
        const { data, error } = await supabase
          .from('admin_messages')
          .select(`
            *,
            sender:sender_id(*),
            receiver:receiver_id(*)
          `)
          .eq('id', payload.new.id)
          .single();

        if (!error && data) {
          callback(data as SupportMessage);
        }
      }
    )
    .subscribe();

export const getAdminSupportConversations = async (
  adminId: string
): Promise<SupportConversationSummary[]> => {
  // Get ALL support conversations (not just ones where this admin is sender/receiver)
  // This ensures all admins see the same inbox
  const { data, error } = await supabase
    .from('admin_messages')
    .select(`
      *,
      sender:sender_id(*),
      receiver:receiver_id(*)
    `)
    .order('created_at', { ascending: false });

  if (error) throw error;

  const summaries: Record<string, SupportConversationSummary> = {};

  (data as SupportMessage[]).forEach((message) => {
    const { conversation_id, sender, receiver, sender_id } = message;

    const senderUser = sender as User | undefined;
    const receiverUser = receiver as User | undefined;

    // Find the student in this conversation
    const student = senderUser?.role === 'student' ? senderUser : receiverUser;

    if (!student) return;

    if (!summaries[conversation_id]) {
      summaries[conversation_id] = {
        conversation_id,
        student,
        last_message: message.message,
        last_message_at: message.created_at,
        unread_count: 0,
      };
    }

    // Count unread messages from students (messages not sent by any admin)
    // Check if the sender is a student and message is unread
    if (!message.read && senderUser?.role === 'student') {
      summaries[conversation_id].unread_count += 1;
    }
  });

  return Object.values(summaries);
};
