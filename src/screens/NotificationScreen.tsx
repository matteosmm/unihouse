import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { LoadingState } from '../components/LoadingState';
import { useNotifications } from '../context/NotificationContext';
import { supabase } from '../config/supabase';
import { colors, typography, spacing, gradients } from '../theme';
import { AdBanner } from '../components/AdBanner';

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  data: any;
  read: boolean;
  created_at: string;
}

export const NotificationScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const { notifications, unreadCount, loading, refreshNotifications, markAsRead, markAllAsRead, deleteNotification } = useNotifications();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshNotifications();
    setRefreshing(false);
  }, [refreshNotifications]);

  const handleNotificationPress = (notification: Notification) => {
    if (!notification.read) {
      markAsRead(notification.id);
    }

    const type = notification.type;
    const role = user?.role;
    const data = notification.data || {};

    const safeNavigate = (routeName: string, params?: any) => {
      try {
        if (params !== undefined) {
          navigation.navigate(routeName, params);
        } else {
          navigation.navigate(routeName);
        }
      } catch (error) {
        console.error('Error navigating from notification press:', error);
        Alert.alert(
          'Notification',
          'Unable to open the linked screen. Please navigate to it manually from the app.'
        );
      }
    };

    // A payment reference on the notification means there is a receipt behind
    // it, and the receipt is the most useful thing to open for every role -
    // the student wants proof, the assistance wants to know what sold and for
    // how much, the admin wants the split. Checked ahead of the type switch so
    // one branch serves all three rather than three branches agreeing.
    const receiptRef = (data.reference || data.receipt_reference) as string | undefined;
    if (receiptRef && (type === 'payment' || type === 'booking')) {
      safeNavigate('Receipt', { reference: receiptRef });
      return;
    }

    // A prompt to correct the spaces count. Both the assistance and an admin
    // can act on it, so both are taken to a screen where they can.
    if (data.type === 'availability') {
      if (role === 'admin' || role === 'minister') {
        safeNavigate('ManageListings');
      } else if (role === 'agent') {
        safeNavigate('AgentManageListings');
      }
      return;
    }

    // A paid student who has heard nothing from their assistance. Staff get
    // taken to the list they can act on; the assistance gets their own chats.
    if (data.type === 'agent_unresponsive') {
      if (role === 'admin' || role === 'minister') {
        safeNavigate('AdminUnanswered');
      } else if (role === 'agent') {
        safeNavigate('AgentChats');
      }
      return;
    }

    if (data.module === 'transport') {
      if (role === 'admin' || role === 'minister') {
        safeNavigate('ManageTransportProviders');
      } else if (data.audience === 'provider') {
        safeNavigate(data.provider_status ? 'TransportProviderApplication' : 'TransportProviderDashboard');
      } else {
        safeNavigate('TransportBookings');
      }
      return;
    }

    switch (type) {
      case 'message': {
        const chatId = (data.chat_id || data.chatId) as string | undefined;
        const conversationId = data.conversation_id as string | undefined;

        if (role === 'student') {
          if (chatId) {
            safeNavigate('Chat', { chatId });
          } else {
            safeNavigate('StudentSupportChat');
          }
        } else if (role === 'agent') {
          if (chatId) {
            safeNavigate('Chat', { chatId });
          } else {
            safeNavigate('AgentSupportChat');
          }
        } else if (role === 'admin') {
          if (conversationId) {
            safeNavigate('AdminSupportChat', { conversationId });
          } else {
            safeNavigate('AdminSupportDashboard');
          }
        }
        break;
      }
      case 'booking': {
        const bookingId = data.booking_id as string | undefined;
        if (role === 'student') {
          if (bookingId) {
            safeNavigate('MyBookings');
          } else {
            safeNavigate('MyBookings');
          }
        } else if (role === 'admin') {
          safeNavigate('ManageBookings');
        } else if (role === 'agent') {
          safeNavigate('AgentEarnings');
        }
        break;
      }
      case 'approval':
      case 'rejection': {
        const referenceType = data.reference_type as string | undefined;
        if (role === 'student') {
          if (referenceType === 'home_ad') {
            safeNavigate('AdvertisingDashboard');
          } else {
            safeNavigate('MyBookings');
          }
        } else if (role === 'admin') {
          safeNavigate('ManagePayments');
        } else if (role === 'agent') {
          safeNavigate('AgentEarnings');
        }
        break;
      }
      case 'listing': {
        if (role === 'student') {
          safeNavigate('Listings');
        } else if (role === 'admin') {
          safeNavigate('ManageListings');
        } else if (role === 'agent') {
          safeNavigate('AgentManageListings');
        }
        break;
      }
      case 'marketplace': {
        const itemId = (data.item_id || data.marketplace_item_id) as string | undefined;
        if (role === 'student') {
          if (itemId) {
            safeNavigate('MarketplaceDetail', { itemId });
          } else {
            safeNavigate('Marketplace');
          }
        } else if (role === 'agent') {
          if (itemId) {
            safeNavigate('AgentMarketplaceDetail', { itemId });
          } else {
            safeNavigate('AgentMarketplace');
          }
        } else if (role === 'admin') {
          safeNavigate('ManageMarketplace');
        }
        break;
      }
      case 'advertising': {
        if (role === 'student') {
          safeNavigate('AdvertisingDashboard');
        } else if (role === 'agent') {
          safeNavigate('AgentAdvertisements');
        } else if (role === 'admin') {
          safeNavigate('ManagePayments');
        }
        break;
      }
      case 'review': {
        if (role === 'agent' || role === 'student') {
          safeNavigate('UserReviews');
        }
        break;
      }
      case 'payment_approval': {
        if (role === 'admin') {
          safeNavigate('ManagePayments');
        }
        break;
      }
      default: {
        Alert.alert(
          'Notification',
          'Open the Notifications screen or the relevant section of the app to see more details.'
        );
      }
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'message':
        return 'chatbubble';
      case 'approval':
        return 'checkmark-circle';
      case 'rejection':
        return 'close-circle';
      case 'review':
        return 'star';
      case 'listing':
        return 'home';
      case 'marketplace':
        return 'cart';
      case 'advertising':
        return 'megaphone';
      case 'booking':
        return 'calendar';
      case 'system':
        return 'information-circle';
      default:
        return 'notifications';
    }
  };

  const getNotificationColor = (type: string) => {
    switch (type) {
      case 'message':
        return colors.info;
      case 'approval':
        return colors.success;
      case 'rejection':
        return colors.error;
      case 'review':
        return colors.warning;
      case 'listing':
        return colors.primary;
      case 'marketplace':
        return colors.secondary;
      case 'advertising':
        return '#9B59B6';
      case 'booking':
        return colors.primary;
      case 'system':
        return colors.info;
      default:
        return colors.gray;
    }
  };

  const getTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInMs = now.getTime() - date.getTime();
    const diffInMins = Math.floor(diffInMs / 60000);
    const diffInHours = Math.floor(diffInMs / 3600000);
    const diffInDays = Math.floor(diffInMs / 86400000);

    if (diffInMins < 1) return 'Just now';
    if (diffInMins < 60) return `${diffInMins}m ago`;
    if (diffInHours < 24) return `${diffInHours}h ago`;
    if (diffInDays < 7) return `${diffInDays}d ago`;
    return date.toLocaleDateString();
  };

  const filteredNotifications = notifications.filter((n) =>
    filter === 'all' ? true : !n.read
  );

  // No early return for loading. Replacing the whole screen with a centred
  // spinner threw away the header and filter chips, so the chrome vanished and
  // then snapped back when the data landed. The skeleton goes inside the list
  // instead, below, and everything around it stays put.

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Notifications</Text>
          {unreadCount > 0 && (
            <TouchableOpacity onPress={markAllAsRead}>
              <Text style={styles.markAllText}>Mark all read</Text>
            </TouchableOpacity>
          )}
          {unreadCount === 0 && <View style={{ width: 24 }} />}
        </View>

        <View style={styles.filterContainer}>
          <TouchableOpacity
            style={[styles.filterButton, filter === 'all' && styles.filterButtonActive]}
            onPress={() => setFilter('all')}
          >
            <Text
              style={[
                styles.filterText,
                filter === 'all' && styles.filterTextActive,
              ]}
            >
              All ({notifications.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.filterButton, filter === 'unread' && styles.filterButtonActive]}
            onPress={() => setFilter('unread')}
          >
            <Text
              style={[
                styles.filterText,
                filter === 'unread' && styles.filterTextActive,
              ]}
            >
              Unread ({unreadCount})
            </Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {loading && filteredNotifications.length === 0 ? (
          <LoadingState shape="list" count={7} style={styles.loadingList} />
        ) : filteredNotifications.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons
              name="notifications-outline"
              size={80}
              color={theme.textSecondary}
            />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            </Text>
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              {filter === 'unread'
                ? 'All caught up! Check back later for updates.'
                : "You'll see updates about messages, approvals, and more here."}
            </Text>
          </View>
        ) : (
          filteredNotifications.map((notification) => (
            <TouchableOpacity
              key={notification.id}
              style={[
                styles.notificationCard,
                {
                  backgroundColor: notification.read ? theme.card : theme.surface,
                  borderColor: theme.border,
                },
              ]}
              onPress={() => handleNotificationPress(notification)}
              activeOpacity={0.7}
            >
              <View
                style={[
                  styles.iconContainer,
                  { backgroundColor: getNotificationColor(notification.type) + '20' },
                ]}
              >
                <Ionicons
                  name={getNotificationIcon(notification.type) as any}
                  size={24}
                  color={getNotificationColor(notification.type)}
                />
              </View>

              <View style={styles.notificationContent}>
                <View style={styles.notificationHeader}>
                  <Text
                    style={[
                      styles.notificationTitle,
                      { color: theme.text },
                      !notification.read && styles.notificationTitleUnread,
                    ]}
                    numberOfLines={1}
                  >
                    {notification.title}
                  </Text>
                  {!notification.read && <View style={styles.unreadDot} />}
                </View>

                <Text
                  style={[styles.notificationMessage, { color: theme.textSecondary }]}
                  numberOfLines={2}
                >
                  {notification.message}
                </Text>

                <Text style={[styles.notificationTime, { color: theme.textTertiary }]}>
                  {getTimeAgo(notification.created_at)}
                </Text>
              </View>

              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => {
                  Alert.alert(
                    'Delete Notification',
                    'Are you sure you want to delete this notification?',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => deleteNotification(notification.id),
                      },
                    ]
                  );
                }}
              >
                <Ionicons name="trash-outline" size={18} color={colors.error} />
              </TouchableOpacity>
            </TouchableOpacity>
          ))
        )}

        {/* Only under a populated list - the empty state should stay clean. */}
        {filteredNotifications.length > 0 && (
          <View style={styles.adBannerContainer}>
            <AdBanner showLabel={false} />
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  adBannerContainer: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    marginBottom: spacing['2xl'],
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
  },
  markAllText: {
    fontSize: typography.sm,
    color: colors.white,
    fontWeight: typography.semibold,
  },
  filterContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 12,
    padding: 4,
  },
  filterButton: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: 8,
  },
  filterButtonActive: {
    backgroundColor: colors.white,
  },
  filterText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  filterTextActive: {
    color: colors.primary,
  },
  content: {
    flex: 1,
  },
  notificationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    gap: spacing.md,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationContent: {
    flex: 1,
    gap: spacing.xs,
  },
  notificationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  notificationTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    flex: 1,
  },
  notificationTitleUnread: {
    fontWeight: typography.bold,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  notificationMessage: {
    fontSize: typography.sm,
    lineHeight: 18,
  },
  notificationTime: {
    fontSize: typography.xs,
  },
  loadingList: { paddingHorizontal: 0, paddingTop: 4 },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing['3xl'],
    paddingHorizontal: spacing.xl,
    gap: spacing.md,
  },
  emptyTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    marginTop: spacing.md,
  },
  emptyText: {
    fontSize: typography.base,
    textAlign: 'center',
    lineHeight: 22,
  },
  deleteButton: {
    padding: spacing.sm,
    marginLeft: spacing.xs,
  },
});
