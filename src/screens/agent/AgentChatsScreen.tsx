import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Image,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { getAgentChats } from '../../services/chatService';
import { Chat } from '../../types';
import { RemoteImage, firstImage } from '../../components/RemoteImage';
import { colors, spacing, typography } from '../../theme';
import { LoadingState } from '../../components/LoadingState';
import { AgentScreenLayout } from '../../components/agent/AgentScreenLayout';
import { useTabBarClearance } from '../../hooks/useTabBarClearance';
import { supabase } from '../../config/supabase';

interface AgentChatsScreenProps {
  navigation: any;
}

interface LastMessageStatus {
  sender_id: string;
  read: boolean;
  delivered: boolean;
}

export const AgentChatsScreen: React.FC<AgentChatsScreenProps> = ({ navigation }) => {
  const { theme, isDarkMode } = useTheme();
  // Floating tab bar is ~65px + bottom inset tall; without this the last
  // row sits underneath it.
  const tabBarClearance = useTabBarClearance();
  const { user } = useAuth();
  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [lastMessageStatus, setLastMessageStatus] = useState<Record<string, LastMessageStatus>>({});

  const fetchUnreadCounts = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('chat_messages')
        .select('chat_id')
        .neq('sender_id', user.id)
        .eq('read', false);
      
      if (!error && data) {
        const counts: Record<string, number> = {};
        data.forEach(msg => {
          counts[msg.chat_id] = (counts[msg.chat_id] || 0) + 1;
        });
        setUnreadCounts(counts);
      }
    } catch (error) {
      console.error('Error fetching unread counts:', error);
    }
  }, [user]);

  const fetchLastMessageStatus = useCallback(async (chatIds: string[]) => {
    if (!user || chatIds.length === 0) return;
    try {
      const statusMap: Record<string, LastMessageStatus> = {};
      
      for (const chatId of chatIds) {
        const { data: lastMsg } = await supabase
          .from('chat_messages')
          .select('sender_id, read, delivered')
          .eq('chat_id', chatId)
          .order('created_at', { ascending: false })
          .limit(1)
          .single();
        
        if (lastMsg) {
          statusMap[chatId] = {
            sender_id: lastMsg.sender_id,
            read: lastMsg.read,
            delivered: lastMsg.delivered ?? true,
          };
        }
      }
      
      setLastMessageStatus(statusMap);
    } catch (error) {
      console.error('Error fetching last message status:', error);
    }
  }, [user]);

  const fetchChats = useCallback(async () => {
    if (!user?.id) {
      setChats([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      if (!refreshing) {
        setLoading(true);
      }

      const data = await getAgentChats(user.id);
      // Sort by latest message first
      const sortedData = data.sort((a, b) => 
        new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
      );
      setChats(sortedData);
      await fetchUnreadCounts();
      await fetchLastMessageStatus(sortedData.map(c => c.id));
    } catch (error) {
      console.error('Error fetching agent chats:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshing, user?.id, fetchUnreadCounts, fetchLastMessageStatus]);

  useFocusEffect(
    useCallback(() => {
      void fetchChats();
    }, [fetchChats])
  );

  const onRefresh = () => {
    setRefreshing(true);
    void fetchChats();
  };

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);

    if (days > 0) {
      return `${days}d ago`;
    }

    if (hours > 0) {
      return `${hours}h ago`;
    }

    const minutes = Math.floor(diff / (1000 * 60));
    return minutes > 0 ? `${minutes}m ago` : 'Just now';
  };

  const renderChatItem = ({ item }: { item: Chat }) => {
    const buyer = item.buyer;
    const listingTitle = item.marketplace_item?.title || 'Marketplace item';
    const previewText = item.last_message || 'No messages yet';
    const unreadCount = unreadCounts[item.id] || 0;
    const msgStatus = lastMessageStatus[item.id];
    const isMyLastMessage = msgStatus?.sender_id === user?.id;

    // Render WhatsApp-style ticks for messages I sent
    const renderMessageTicks = () => {
      if (!isMyLastMessage || !msgStatus) return null;
      
      const tickColor = msgStatus.read ? colors.primary : theme.textSecondary;
      
      if (msgStatus.read) {
        // Double blue ticks - read
        return (
          <View style={styles.tickContainer}>
            <Ionicons name="checkmark-done" size={16} color={tickColor} />
          </View>
        );
      } else if (msgStatus.delivered) {
        // Double gray ticks - delivered
        return (
          <View style={styles.tickContainer}>
            <Ionicons name="checkmark-done" size={16} color={tickColor} />
          </View>
        );
      } else {
        // Single gray tick - sent
        return (
          <View style={styles.tickContainer}>
            <Ionicons name="checkmark" size={16} color={tickColor} />
          </View>
        );
      }
    };

    return (
      <TouchableOpacity
        style={[styles.chatItem, { backgroundColor: theme.card }]}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('Chat', { chatId: item.id })}
      >
        <View style={styles.chatAvatar}>
          <RemoteImage
            uri={firstImage(item.marketplace_item?.images, 'marketplace')}
            style={styles.avatarImage}
            fallbackIcon="cube-outline"
            showSpinner={false}
          />
        </View>

        <View style={styles.chatContent}>
          <View style={styles.chatHeader}>
            <Text style={[styles.chatName, { color: theme.text }, unreadCount > 0 && styles.unreadName]} numberOfLines={1}>
              {buyer?.full_name || 'Prospective tenant'}
            </Text>
            <Text style={[styles.chatTime, { color: unreadCount > 0 ? colors.primary : theme.textSecondary }]}>
              {formatTime(item.last_message_at)}
            </Text>
          </View>

          <Text style={[styles.chatListing, { color: theme.textSecondary }]} numberOfLines={1}>
            {listingTitle}
          </Text>

          <View style={styles.chatPreviewRow}>
            {renderMessageTicks()}
            <Text 
              style={[
                styles.chatPreview, 
                { color: unreadCount > 0 ? theme.text : theme.textSecondary },
                unreadCount > 0 && styles.unreadMessage
              ]} 
              numberOfLines={1}
            >
              {previewText}
            </Text>
            {unreadCount > 0 && (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Ionicons name="chatbubbles-outline" size={64} color={theme.textSecondary} />
      <Text style={[styles.emptyTitle, { color: theme.text }]}>No messages yet</Text>
      <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>Interested students will appear here once they contact you through your marketplace listings.</Text>
    </View>
  );

  const showEmpty = !loading && chats.length === 0;

  return (
    <AgentScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <View style={[styles.header, { backgroundColor: theme.background }]}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Marketplace Inbox</Text>
        <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]}>Reply to student inquiries and keep deals moving.</Text>
      </View>

      <FlatList
        data={chats}
        renderItem={renderChatItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[
          showEmpty ? styles.emptyList : styles.listContent,
          { paddingBottom: tabBarClearance },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
        ListEmptyComponent={
          loading ? (
            <LoadingState shape="list" count={7} style={styles.loadingSkeleton} />
          ) : showEmpty ? (
            renderEmptyState
          ) : null
        }
      />
    </AgentScreenLayout>
  );
};

const styles = StyleSheet.create({
  loadingSkeleton: { flex: 1, paddingTop: spacing.md },
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.md,
  },
  headerTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
  },
  headerSubtitle: {
    fontSize: typography.sm,
    marginTop: spacing.xs,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing['2xl'],
    gap: spacing.sm,
  },
  chatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: 16,
    gap: spacing.md,
    shadowColor: 'rgba(0,0,0,0.08)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.9,
    shadowRadius: 10,
    elevation: 2,
  },
  chatAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.backgroundGray,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  chatContent: {
    flex: 1,
  },
  chatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  chatName: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    flex: 1,
    marginRight: spacing.sm,
  },
  unreadName: {
    fontWeight: typography.bold,
  },
  chatTime: {
    fontSize: typography.xs,
  },
  chatListing: {
    fontSize: typography.sm,
    marginBottom: spacing.xs,
  },
  chatPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tickContainer: {
    marginRight: 4,
  },
  chatPreview: {
    fontSize: typography.sm,
    flex: 1,
  },
  unreadMessage: {
    fontWeight: typography.semibold,
  },
  unreadBadge: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    marginLeft: spacing.sm,
  },
  unreadBadgeText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: typography.bold,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  emptyState: {
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
  },
  emptySubtitle: {
    fontSize: typography.sm,
    textAlign: 'center',
    lineHeight: 20,
  },
});


