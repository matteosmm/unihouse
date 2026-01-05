import { supabase } from '../config/supabase';
import { User } from '../types';
import { sendPushNotification } from './pushNotificationService';

export interface SupportMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  receiver_id: string;
  message: string;
  attachments?: string[];
  read: boolean;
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

const getDefaultAdminId = async (): Promise<string | null> => {
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .in('role', ['admin', 'agent'])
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

    // Send push notification
    await sendPushNotification(userId, SUPPORT_NOTIFICATION_TITLE, message, data);
  } catch (error) {
    console.error('Failed to create support notification:', error);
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

  // Determine the admin to receive the message
  const { data: existingMessages, error: existingError } = await supabase
    .from('admin_messages')
    .select('receiver_id')
    .eq('conversation_id', conversationId)
    .limit(1)
    .maybeSingle();

  let adminId = !existingError && existingMessages ? existingMessages.receiver_id : null;

  if (!adminId) {
    adminId = await getDefaultAdminId();
  }

  if (!adminId) {
    throw new Error('No admin available to receive support messages.');
  }

  return sendSupportMessage(conversationId, studentId, adminId, message);
};

export const sendAgentSupportMessage = async (
  agentId: string,
  message: string
): Promise<SupportMessage | null> => {
  const conversationId = agentId;

  const { data: existingMessages, error: existingError } = await supabase
    .from('admin_messages')
    .select('receiver_id, sender_id')
    .eq('conversation_id', conversationId)
    .limit(1)
    .maybeSingle();

  let supportReceiverId: string | null = null;

  if (!existingError && existingMessages) {
    supportReceiverId = existingMessages.receiver_id === agentId
      ? existingMessages.sender_id
      : existingMessages.receiver_id;
  }

  if (!supportReceiverId) {
    supportReceiverId = await getDefaultAdminId();
  }

  if (!supportReceiverId) {
    throw new Error('No admin or agent available to receive support messages.');
  }

  return sendSupportMessage(conversationId, agentId, supportReceiverId, message);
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

export const subscribeToAdminSupportInbox = (
  adminId: string,
  callback: (message: SupportMessage) => void
) =>
  supabase
    .channel(`support_inbox:${adminId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'admin_messages',
        filter: `receiver_id=eq.${adminId}`,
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
  const { data, error } = await supabase
    .from('admin_messages')
    .select(`
      *,
      sender:sender_id(*),
      receiver:receiver_id(*)
    `)
    .or(`sender_id.eq.${adminId},receiver_id.eq.${adminId}`)
    .order('created_at', { ascending: false });

  if (error) throw error;

  const summaries: Record<string, SupportConversationSummary> = {};

  (data as SupportMessage[]).forEach((message) => {
    const { conversation_id, sender, receiver, sender_id, receiver_id } = message;

    const senderUser = sender as User | undefined;
    const receiverUser = receiver as User | undefined;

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

    if (!message.read && receiver_id === adminId) {
      summaries[conversation_id].unread_count += 1;
    }
  });

  return Object.values(summaries);
};
