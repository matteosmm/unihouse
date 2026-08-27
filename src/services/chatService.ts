import { supabase } from '../config/supabase';
import { Chat, ChatMessage } from '../types';
import { sendPushNotification } from './pushNotificationService';
import { sanitizeMessage, sanitizeId, sanitizeUrl, escapeHtml } from '../utils/security';

/**
 * Chat Service - Handle all chat-related operations
 */

interface ChatContext {
  marketplaceItemId?: string | null;
  listingId?: string | null;
  buyerId: string;
  sellerId: string;
}

const hasValidContext = (params: ChatContext) => Boolean(params.marketplaceItemId || params.listingId);

/**
 * Get existing chat or create new one between two users
 * Ensures only one chat exists between buyer and seller for a specific item
 */
export const getOrCreateChat = async ({
  marketplaceItemId,
  listingId,
  buyerId,
  sellerId,
}: ChatContext): Promise<Chat | null> => {
  if (!hasValidContext({ marketplaceItemId, listingId, buyerId, sellerId })) {
    console.warn('getOrCreateChat called without marketplaceItemId or listingId');
    return null;
  }

  try {
    // Check if chat already exists
    const existingChat = await checkChatExists({ marketplaceItemId, listingId, buyerId });
    
    if (existingChat) {
      return existingChat;
    }

    // Create new chat if doesn't exist
    return await createChat({ marketplaceItemId, listingId, buyerId, sellerId });
  } catch (error) {
    console.error('Error in getOrCreateChat:', error);
    return null;
  }
};

/**
 * Create a new chat conversation
 */
export const createChat = async ({
  marketplaceItemId,
  listingId,
  buyerId,
  sellerId,
}: ChatContext): Promise<Chat | null> => {
  if (!hasValidContext({ marketplaceItemId, listingId, buyerId, sellerId })) {
    console.warn('createChat called without marketplaceItemId or listingId');
    return null;
  }

  try {
    const { data, error } = await supabase
      .from('chats')
      .insert({
        marketplace_item_id: marketplaceItemId ?? null,
        listing_id: listingId ?? null,
        buyer_id: buyerId,
        seller_id: sellerId,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error creating chat:', error);
    return null;
  }
};

/**
 * Get all chats for a user
 */
export const getUserChats = async (userId: string): Promise<Chat[]> => {
  try {
    const { data, error } = await supabase
      .from('chats')
      .select(`
        *,
        marketplace_item:marketplace_items(*),
        listing:listings(*),
        buyer:users!chats_buyer_id_fkey(*),
        seller:users!chats_seller_id_fkey(*)
      `)
      .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
      .order('last_message_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching chats:', error);
    return [];
  }
};

/**
 * Get chats where the authenticated user is the seller (agent marketplace inbox)
 */
export const getAgentChats = async (sellerId: string): Promise<Chat[]> => {
  try {
    const { data, error } = await supabase
      .from('chats')
      .select(`
        *,
        marketplace_item:marketplace_items(*),
        listing:listings(*),
        buyer:users!chats_buyer_id_fkey(*),
        seller:users!chats_seller_id_fkey(*)
      `)
      .eq('seller_id', sellerId)
      .order('last_message_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching agent chats:', error);
    return [];
  }
};

/**
 * Get a specific chat by ID
 */
export const getChatById = async (chatId: string): Promise<Chat | null> => {
  try {
    const { data, error } = await supabase
      .from('chats')
      .select(`
        *,
        marketplace_item:marketplace_items(*),
        listing:listings(*),
        buyer:users!chats_buyer_id_fkey(*),
        seller:users!chats_seller_id_fkey(*)
      `)
      .eq('id', chatId)
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error fetching chat:', error);
    return null;
  }
};

/**
 * Send a message in a chat
 * Includes input sanitization to prevent XSS and injection attacks
 */
export const sendMessage = async (
  chatId: string,
  senderId: string,
  message: string,
  imageUrl?: string
): Promise<ChatMessage | null> => {
  try {
    // Validate and sanitize inputs
    const sanitizedChatId = sanitizeId(chatId);
    const sanitizedSenderId = sanitizeId(senderId);
    const sanitizedMessage = sanitizeMessage(message);
    const sanitizedImageUrl = imageUrl ? sanitizeUrl(imageUrl) : undefined;

    if (!sanitizedChatId || !sanitizedSenderId) {
      console.error('Invalid chat or sender ID');
      return null;
    }

    if (!sanitizedMessage || sanitizedMessage.trim().length === 0) {
      console.error('Message is empty or invalid');
      return null;
    }

    // Limit message length to prevent abuse
    if (sanitizedMessage.length > 10000) {
      console.error('Message too long');
      return null;
    }

    const { data, error } = await supabase
      .from('chat_messages')
      .insert({
        chat_id: sanitizedChatId,
        sender_id: sanitizedSenderId,
        message: sanitizedMessage,
        image_url: sanitizedImageUrl || null,
      })
      .select()
      .single();

    if (error) throw error;

    // Get chat details to find receiver and send push notification
    const chat = await getChatById(chatId);
    if (chat) {
      const receiverId = chat.buyer_id === senderId ? chat.seller_id : chat.buyer_id;
      const senderName = chat.buyer_id === senderId ? chat.buyer?.full_name : chat.seller?.full_name;
      const itemTitle = chat.marketplace_item?.title || chat.listing?.title || 'Item';
      
      // Send push notification to receiver. message_id lets the sign-in
      // catch-up recognise this exact message as already delivered instead of
      // popping it a second time.
      await sendPushNotification(
        receiverId,
        `💬 ${senderName || 'Someone'}`,
        message.length > 50 ? message.substring(0, 50) + '...' : message,
        { type: 'message', chat_id: chatId, message_id: data.id, item_title: itemTitle }
      );
    }

    return data;
  } catch (error) {
    console.error('Error sending message:', error);
    return null;
  }
};

/**
 * Get all messages for a chat
 */
export const getChatMessages = async (chatId: string): Promise<ChatMessage[]> => {
  try {
    const { data, error } = await supabase
      .from('chat_messages')
      .select(`
        *,
        sender:users(*)
      `)
      .eq('chat_id', chatId)
      .order('created_at', { ascending: true });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching messages:', error);
    return [];
  }
};

/**
 * Mark messages as read
 */
export const markMessagesAsRead = async (
  chatId: string,
  userId: string
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('chat_messages')
      .update({ read: true, delivered: true })
      .eq('chat_id', chatId)
      .neq('sender_id', userId)
      .eq('read', false);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error marking messages as read:', error);
    return false;
  }
};

/**
 * Mark messages as delivered (when recipient opens chat but hasn't read yet)
 */
export const markMessagesAsDelivered = async (
  chatId: string,
  userId: string
): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('chat_messages')
      .update({ delivered: true })
      .eq('chat_id', chatId)
      .neq('sender_id', userId)
      .eq('delivered', false);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error marking messages as delivered:', error);
    return false;
  }
};

/**
 * Get unread message count for a user
 */
export const getUnreadCount = async (userId: string): Promise<number> => {
  try {
    // Get all chats where user is buyer or seller
    const { data: chats, error: chatsError } = await supabase
      .from('chats')
      .select('id')
      .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`);

    if (chatsError) throw chatsError;

    if (!chats || chats.length === 0) return 0;

    const chatIds = chats.map(chat => chat.id);

    // Count unread messages in those chats where user is not the sender
    const { count, error: countError } = await supabase
      .from('chat_messages')
      .select('*', { count: 'exact', head: true })
      .in('chat_id', chatIds)
      .neq('sender_id', userId)
      .eq('read', false);

    if (countError) throw countError;
    return count || 0;
  } catch (error) {
    console.error('Error getting unread count:', error);
    return 0;
  }
};

/**
 * Subscribe to new messages in a chat
 */
export const subscribeToMessages = (
  chatId: string,
  callback: (message: ChatMessage) => void
) => {
  const subscription = supabase
    .channel(`chat:${chatId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'chat_messages',
        filter: `chat_id=eq.${chatId}`,
      },
      async (payload) => {
        // Fetch the complete message with sender info
        const { data, error } = await supabase
          .from('chat_messages')
          .select(`
            *,
            sender:users(*)
          `)
          .eq('id', payload.new.id)
          .single();

        if (!error && data) {
          callback(data);
        }
      }
    )
    .subscribe();

  return subscription;
};

/**
 * Check if chat exists between buyer and seller for an item
 */
export const checkChatExists = async ({
  marketplaceItemId,
  listingId,
  buyerId,
}: {
  marketplaceItemId?: string;
  listingId?: string;
  buyerId: string;
}): Promise<Chat | null> => {
  if (!marketplaceItemId && !listingId) {
    console.warn('checkChatExists called without marketplaceItemId or listingId');
    return null;
  }

  try {
    let query = supabase.from('chats').select('*').eq('buyer_id', buyerId);

    if (marketplaceItemId) {
      query = query.eq('marketplace_item_id', marketplaceItemId);
    } else if (listingId) {
      query = query.eq('listing_id', listingId);
    }

    const { data, error } = await query.single();

    if (error && error.code !== 'PGRST116') throw error; // PGRST116 = no rows returned
    return data;
  } catch (error) {
    console.error('Error checking chat exists:', error);
    return null;
  }
};

/**
 * Delete a chat (admin only)
 */
export const deleteChat = async (chatId: string): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('chats')
      .delete()
      .eq('id', chatId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error deleting chat:', error);
    return false;
  }
};

/**
 * Delete a message
 */
export const deleteMessage = async (messageId: string): Promise<boolean> => {
  try {
    const { error } = await supabase
      .from('chat_messages')
      .delete()
      .eq('id', messageId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error deleting message:', error);
    return false;
  }
};
