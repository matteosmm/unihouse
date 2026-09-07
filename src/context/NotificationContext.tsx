import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { supabase } from '../config/supabase';
import { useAuth } from './AuthContext';
import { updateBadgeCount } from '../services/pushNotificationService';
import { RealtimeChannel } from '@supabase/supabase-js';

interface Notification {
  id: string;
  user_id: string;
  type: string;
  title: string;
  message: string;
  data: any;
  read: boolean;
  read_at: string | null;
  created_at: string;
}

// Chat activity has its own destination and unread badge. Keeping message rows
// out of this context prevents them from appearing in the main notification
// feed or inflating the bell badge.
const isMessageNotification = (notification: Pick<Notification, 'type'>) =>
  notification.type === 'message' || notification.type === 'chat';

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  loading: boolean;
  refreshNotifications: () => Promise<void>;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  deleteNotification: (notificationId: string) => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const unreadCount = notifications.filter(n => !n.read).length;

  const fetchNotifications = useCallback(async () => {
    if (!user?.id) return;

    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .not('type', 'in', '(message,chat)')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setNotifications((data || []).filter((item) => !isMessageNotification(item)));
    } catch (error) {
      console.error('Error fetching notifications:', error);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  const markAsRead = useCallback(async (notificationId: string) => {
    try {
      // Update database
      const { error } = await supabase
        .from('notifications')
        .update({ read: true, read_at: new Date().toISOString() })
        .eq('id', notificationId);

      if (error) throw error;

      // Update local state
      setNotifications(prev =>
        prev.map(notification =>
          notification.id === notificationId
            ? { ...notification, read: true, read_at: new Date().toISOString() }
            : notification
        )
      );

      // Update badge count
      if (user?.id) {
        await updateBadgeCount(user.id);
      }
    } catch (error) {
      console.error('Error marking notification as read:', error);
    }
  }, [user?.id]);

  const markAllAsRead = useCallback(async () => {
    if (!user?.id) return;

    try {
      // Update database directly without relying on RPC
      await supabase
        .from('notifications')
        .update({ read: true, read_at: new Date().toISOString() })
        .eq('user_id', user.id)
        .not('type', 'in', '(message,chat)')
        .eq('read', false);

      // Update local state
      setNotifications(prev =>
        prev.map(notification => ({
          ...notification,
          read: true,
          read_at: new Date().toISOString(),
        }))
      );

      // Update badge count
      await updateBadgeCount(user.id);
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
    }
  }, [user?.id]);

  const deleteNotification = useCallback(async (notificationId: string) => {
    try {
      // Delete from database
      const { error } = await supabase
        .from('notifications')
        .delete()
        .eq('id', notificationId);

      if (error) throw error;

      // Update local state
      setNotifications(prev => prev.filter(n => n.id !== notificationId));

      // Update badge count
      if (user?.id) {
        await updateBadgeCount(user.id);
      }
    } catch (error) {
      console.error('Error deleting notification:', error);
    }
  }, [user?.id]);

  // Setup real-time subscription
  useEffect(() => {
    if (!user?.id) return;

    // Clean up existing subscription
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current);
    }

    // Subscribe to notifications table changes
    channelRef.current = supabase
      .channel(`user-notifications-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          console.log('Real-time notification update:', payload);

          if (payload.eventType === 'INSERT') {
            const next = payload.new as Notification;
            if (!isMessageNotification(next)) {
              setNotifications(prev => [next, ...prev]);
            }
          } else if (payload.eventType === 'UPDATE') {
            const next = payload.new as Notification;
            setNotifications(prev =>
              isMessageNotification(next)
                ? prev.filter(notification => notification.id !== next.id)
                : prev.map(notification =>
                    notification.id === next.id ? next : notification
                  )
            );
          } else if (payload.eventType === 'DELETE') {
            setNotifications(prev =>
              prev.filter(notification => notification.id !== payload.old.id)
            );
          }
        }
      )
      .subscribe();

    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
    };
  }, [user?.id]);

  // Initial fetch
  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Update badge count when unread count changes
  useEffect(() => {
    if (user?.id) {
      updateBadgeCount(user.id);
    }
  }, [unreadCount, user?.id]);

  // Memoised. A fresh object here gives every consumer a new context value on
  // every provider render, so a realtime notification arriving re-rendered
  // each screen reading this - including the student home screen, which then
  // rebuilt twenty image cards for a badge number it may not even show.
  const value: NotificationContextType = useMemo(
    () => ({
      notifications,
      unreadCount,
      loading,
      refreshNotifications: fetchNotifications,
      markAsRead,
      markAllAsRead,
      deleteNotification,
    }),
    [
      notifications,
      unreadCount,
      loading,
      fetchNotifications,
      markAsRead,
      markAllAsRead,
      deleteNotification,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
