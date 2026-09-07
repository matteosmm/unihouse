import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../config/supabase';
import { getUnreadCount } from '../services/chatService';

/**
 * Keeps the Chats tab badge in sync with unread marketplace/listing messages.
 * The database RLS policies decide which message rows the signed-in user can
 * receive; the callback then refreshes the authoritative count.
 */
export const useUnreadChatCount = (userId?: string | null) => {
  const [unreadCount, setUnreadCount] = useState(0);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setUnreadCount(0);
      return;
    }

    setUnreadCount(await getUnreadCount(userId));
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel(`chat-badge:${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'chat_messages' },
        () => void refresh()
      )
      .subscribe();

    channelRef.current = channel;

    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });

    return () => {
      appStateSubscription.remove();
      if (channelRef.current === channel) channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [refresh, userId]);

  return { unreadCount, refresh };
};
