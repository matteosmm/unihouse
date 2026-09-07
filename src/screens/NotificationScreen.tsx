import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { LoadingState } from '../components/LoadingState';
import { useNotifications } from '../context/NotificationContext';
import { AdBanner } from '../components/AdBanner';
import { borderRadius, colors, spacing, typography } from '../theme';

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  data: Record<string, any> | null;
  read: boolean;
  created_at: string;
}

type FeedFilter = 'all' | 'unread';

export const NotificationScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const insets = useSafeAreaInsets();
  const {
    notifications,
    unreadCount,
    loading,
    refreshNotifications,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotifications();
  const [filter, setFilter] = useState<FeedFilter>('all');
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshNotifications();
    setRefreshing(false);
  }, [refreshNotifications]);

  const safeNavigate = useCallback(
    (routeName: string, params?: any) => {
      try {
        navigation.navigate(routeName, params);
      } catch (error) {
        console.error('Error navigating from notification press:', error);
        Alert.alert('Notification', 'Unable to open this update. Please open the relevant app section.');
      }
    },
    [navigation]
  );

  const handleNotificationPress = (notification: Notification) => {
    if (!notification.read) void markAsRead(notification.id);

    const type = notification.type;
    const role = user?.role;
    const data = notification.data || {};
    const receiptRef = (data.reference || data.receipt_reference) as string | undefined;

    if (receiptRef && (type === 'payment' || type === 'booking')) {
      safeNavigate('Receipt', { reference: receiptRef });
      return;
    }

    if (data.type === 'availability') {
      if (role === 'admin' || role === 'minister') safeNavigate('ManageListings');
      if (role === 'agent') safeNavigate('AgentManageListings');
      return;
    }

    if (data.type === 'agent_unresponsive') {
      if (role === 'admin' || role === 'minister') safeNavigate('AdminUnanswered');
      if (role === 'agent') safeNavigate('AgentChats');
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
      case 'booking':
        safeNavigate(role === 'admin' ? 'ManageBookings' : role === 'agent' ? 'AgentEarnings' : 'MyBookings');
        break;
      case 'approval':
      case 'rejection':
        if (role === 'student') {
          safeNavigate(data.reference_type === 'home_ad' ? 'AdvertisingDashboard' : 'MyBookings');
        } else if (role === 'admin') {
          safeNavigate('ManagePayments');
        } else if (role === 'agent') {
          safeNavigate('AgentEarnings');
        }
        break;
      case 'listing':
        safeNavigate(role === 'admin' ? 'ManageListings' : role === 'agent' ? 'AgentManageListings' : 'Listings');
        break;
      case 'marketplace': {
        const itemId = (data.item_id || data.marketplace_item_id) as string | undefined;
        if (role === 'admin') safeNavigate('ManageMarketplace');
        else if (role === 'agent') safeNavigate(itemId ? 'AgentMarketplaceDetail' : 'AgentMarketplace', itemId ? { itemId } : undefined);
        else safeNavigate(itemId ? 'MarketplaceDetail' : 'Marketplace', itemId ? { itemId } : undefined);
        break;
      }
      case 'advertising':
        safeNavigate(role === 'admin' ? 'ManagePayments' : role === 'agent' ? 'AgentAdvertisements' : 'AdvertisingDashboard');
        break;
      case 'review':
        safeNavigate('UserReviews');
        break;
      case 'payment_approval':
      case 'payment':
        if (role === 'admin') safeNavigate('ManagePayments');
        break;
      default:
        break;
    }
  };

  const getVisual = (notification: Notification): {
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
  } => {
    if (notification.data?.module === 'transport') return { icon: 'bus', color: '#1976D2' };

    switch (notification.type) {
      case 'approval': return { icon: 'checkmark', color: colors.success };
      case 'rejection': return { icon: 'close', color: colors.error };
      case 'review': return { icon: 'star', color: '#F59E0B' };
      case 'listing': return { icon: 'home', color: colors.primary };
      case 'marketplace': return { icon: 'storefront', color: '#7C3AED' };
      case 'advertising': return { icon: 'megaphone', color: '#DB2777' };
      case 'booking': return { icon: 'calendar', color: '#0284C7' };
      case 'payment':
      case 'payment_approval': return { icon: 'card', color: '#059669' };
      case 'incoming_call':
      case 'missed_call':
      case 'call': return { icon: 'call', color: '#0EA5E9' };
      case 'system': return { icon: 'information', color: '#2563EB' };
      default: return { icon: 'notifications', color: colors.primary };
    }
  };

  const formatTime = (dateString: string) => {
    const timestamp = new Date(dateString).getTime();
    if (!Number.isFinite(timestamp)) return '';
    const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d`;
    return new Date(dateString).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  const sections = useMemo(() => {
    const visible = filter === 'unread' ? notifications.filter((item) => !item.read) : notifications;
    return [
      { title: 'New', data: visible.filter((item) => !item.read) },
      { title: 'Earlier', data: visible.filter((item) => item.read) },
    ].filter((section) => section.data.length > 0);
  }, [filter, notifications]);

  const showOptions = (notification: Notification) => {
    const options: any[] = [];
    if (!notification.read) {
      options.push({ text: 'Mark as read', onPress: () => void markAsRead(notification.id) });
    }
    options.push(
      { text: 'Delete', style: 'destructive', onPress: () => void deleteNotification(notification.id) },
      { text: 'Cancel', style: 'cancel' }
    );
    Alert.alert(notification.title || 'Notification', 'Choose what to do with this update.', options);
  };

  const renderNotification = ({ item }: { item: Notification }) => {
    const visual = getVisual(item);
    return (
      <TouchableOpacity
        style={[
          styles.notificationRow,
          {
            backgroundColor: item.read ? theme.background : theme.highlightColor,
            borderBottomColor: theme.border,
          },
        ]}
        onPress={() => handleNotificationPress(item)}
        activeOpacity={0.72}
        accessibilityLabel={`${item.read ? '' : 'Unread '}${item.title}. ${item.message}`}
      >
        <View style={[styles.avatar, { backgroundColor: `${visual.color}18` }]}>
          <Ionicons name={visual.icon} size={25} color={visual.color} />
          <View style={[styles.avatarBadge, { backgroundColor: visual.color }]}>
            <Ionicons name="notifications" size={10} color="#FFFFFF" />
          </View>
        </View>
        <View style={styles.notificationCopy}>
          <Text style={[styles.notificationTitle, { color: theme.text }]} numberOfLines={2}>{item.title}</Text>
          <Text style={[styles.notificationMessage, { color: theme.textSecondary }]} numberOfLines={3}>{item.message}</Text>
          <Text style={[styles.notificationTime, { color: item.read ? theme.textTertiary : colors.primary }]}>
            {formatTime(item.created_at)}{!item.read ? '  •  New' : ''}
          </Text>
        </View>
        <TouchableOpacity style={styles.moreButton} onPress={() => showOptions(item)} accessibilityLabel={`More options for ${item.title}`}>
          <Ionicons name="ellipsis-horizontal" size={20} color={theme.textSecondary} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  const emptyTitle = filter === 'unread' ? 'You’re all caught up' : 'No notifications yet';
  const emptyBody = filter === 'unread'
    ? 'There are no unread updates right now.'
    : 'Important bookings, payments, listings and account updates will appear here. Messages stay in Chats.';

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm, borderBottomColor: theme.border }]}>
        <TouchableOpacity style={[styles.circleButton, { backgroundColor: theme.surface }]} onPress={() => navigation.goBack()} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.screenTitle, { color: theme.text }]}>Notifications</Text>
        <TouchableOpacity
          style={[styles.circleButton, { backgroundColor: theme.surface }]}
          onPress={() => unreadCount > 0 && void markAllAsRead()}
          disabled={unreadCount === 0}
          accessibilityLabel="Mark all notifications as read"
        >
          <Ionicons name="checkmark-done" size={22} color={unreadCount > 0 ? colors.primary : theme.textTertiary} />
        </TouchableOpacity>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={renderNotification}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View>
            <View style={[styles.summaryCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.summaryIcon}><Ionicons name="notifications" size={22} color="#FFFFFF" /></View>
              <View style={styles.summaryCopy}>
                <Text style={[styles.summaryTitle, { color: theme.text }]}>Stay in the loop</Text>
                <Text style={[styles.summaryText, { color: theme.textSecondary }]}>
                  {unreadCount > 0
                    ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'} need your attention.`
                    : 'You have seen every important update.'}
                </Text>
              </View>
              {unreadCount > 0 && <View style={styles.summaryCount}><Text style={styles.summaryCountText}>{unreadCount > 99 ? '99+' : unreadCount}</Text></View>}
            </View>
            <View style={styles.filters}>
              {(['all', 'unread'] as FeedFilter[]).map((value) => {
                const selected = filter === value;
                return (
                  <TouchableOpacity key={value} style={[styles.filterChip, { backgroundColor: selected ? colors.primary : theme.surface }]} onPress={() => setFilter(value)}>
                    <Text style={[styles.filterLabel, { color: selected ? '#FFFFFF' : theme.text }]}>
                      {value === 'all' ? 'All' : `Unread${unreadCount ? ` ${unreadCount}` : ''}`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>{section.title}</Text>
            {section.title === 'New' && <Text style={[styles.sectionMeta, { color: theme.textSecondary }]}>{section.data.length}</Text>}
          </View>
        )}
        ListEmptyComponent={loading ? (
          <LoadingState shape="list" count={6} style={styles.loadingList} />
        ) : (
          <View style={styles.emptyState}>
            <View style={[styles.emptyIcon, { backgroundColor: theme.surface }]}><Ionicons name="checkmark-circle" size={44} color={colors.primary} /></View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>{emptyTitle}</Text>
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>{emptyBody}</Text>
          </View>
        )}
        ListFooterComponent={sections.length > 0 ? <View style={styles.adBannerContainer}><AdBanner showLabel={false} /></View> : null}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { minHeight: 68, paddingHorizontal: spacing.lg, paddingBottom: spacing.md, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  circleButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  screenTitle: { flex: 1, marginHorizontal: spacing.md, fontSize: typography['2xl'], fontWeight: typography.bold },
  listContent: { paddingBottom: spacing['3xl'] },
  summaryCard: { marginHorizontal: spacing.lg, marginTop: spacing.lg, padding: spacing.md, borderRadius: borderRadius.xl, borderWidth: 1, flexDirection: 'row', alignItems: 'center' },
  summaryIcon: { width: 46, height: 46, borderRadius: 15, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  summaryCopy: { flex: 1, marginLeft: spacing.md },
  summaryTitle: { fontSize: typography.base, fontWeight: typography.bold },
  summaryText: { marginTop: 2, fontSize: typography.sm, lineHeight: 19 },
  summaryCount: { minWidth: 28, height: 28, paddingHorizontal: 7, borderRadius: 14, backgroundColor: '#E53935', alignItems: 'center', justifyContent: 'center', marginLeft: spacing.sm },
  summaryCountText: { color: '#FFFFFF', fontSize: typography.xs, fontWeight: typography.bold },
  filters: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  filterChip: { paddingHorizontal: spacing.lg, paddingVertical: 9, borderRadius: 20 },
  filterLabel: { fontSize: typography.sm, fontWeight: typography.bold },
  sectionHeader: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sectionTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  sectionMeta: { fontSize: typography.sm, fontWeight: typography.semibold },
  notificationRow: { minHeight: 96, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, flexDirection: 'row', alignItems: 'flex-start', borderBottomWidth: StyleSheet.hairlineWidth },
  avatar: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', marginRight: spacing.md },
  avatarBadge: { position: 'absolute', right: -1, bottom: -1, width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  notificationCopy: { flex: 1, paddingRight: spacing.xs },
  notificationTitle: { fontSize: typography.base, fontWeight: typography.bold, lineHeight: 21 },
  notificationMessage: { marginTop: 2, fontSize: typography.sm, lineHeight: 19 },
  notificationTime: { marginTop: 5, fontSize: typography.xs, fontWeight: typography.semibold },
  moreButton: { padding: spacing.sm, marginTop: -spacing.sm, marginRight: -spacing.sm },
  loadingList: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  emptyState: { alignItems: 'center', paddingHorizontal: spacing['2xl'], paddingTop: spacing['3xl'] },
  emptyIcon: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { marginTop: spacing.lg, fontSize: typography.xl, fontWeight: typography.bold },
  emptyText: { marginTop: spacing.sm, fontSize: typography.base, lineHeight: 22, textAlign: 'center' },
  adBannerContainer: { marginHorizontal: spacing.lg, marginTop: spacing.xl },
});
