import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Image,
  TextInput,
  Alert,
  ScrollView,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { Swipeable } from 'react-native-gesture-handler';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { getUserChats, deleteChat } from '../../services/chatService';
import { Chat } from '../../types';
import { LoadingState } from '../../components/LoadingState';
import { colors, typography, spacing, borderRadius } from '../../theme';
import { supabase } from '../../config/supabase';

type FilterType = 'all' | 'unread' | 'favourites';

interface LastMessageStatus {
  sender_id: string;
  read: boolean;
  delivered: boolean;
}

export const ChatsListScreen = ({ navigation }: any) => {
  const { theme, isDarkMode } = useTheme();
  const { user } = useAuth();
  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [favouriteChats, setFavouriteChats] = useState<string[]>([]);
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});
  const [lastMessageStatus, setLastMessageStatus] = useState<Record<string, LastMessageStatus>>({});

  useEffect(() => {
    if (user) {
      fetchChats();
      fetchFavourites();
      fetchUnreadCounts();
      fetchLastMessageStatus();
    }
  }, [user]);

  // Refresh unread counts when screen comes into focus (e.g., returning from chat)
  useFocusEffect(
    useCallback(() => {
      if (user) {
        fetchChats();
        fetchUnreadCounts();
        fetchLastMessageStatus();
      }
    }, [user])
  );

  const fetchChats = async () => {
    if (!user) return;
    
    try {
      const data = await getUserChats(user.id);
      // Sort by latest message first
      const sortedData = data.sort((a, b) => 
        new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
      );
      setChats(sortedData);
    } catch (error) {
      console.error('Error fetching chats:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchLastMessageStatus = async () => {
    if (!user) return;
    try {
      // Get the last message for each chat the user is part of
      const { data: userChats } = await supabase
        .from('chats')
        .select('id')
        .or(`buyer_id.eq.${user.id},seller_id.eq.${user.id}`);

      if (!userChats) return;

      const chatIds = userChats.map(c => c.id);
      
      // For each chat, get the last message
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
  };

  const fetchFavourites = async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase
        .from('favourite_chats')
        .select('chat_id')
        .eq('user_id', user.id);
      if (!error && data) {
        setFavouriteChats(data.map(f => f.chat_id));
      }
    } catch (error) {
      console.error('Error fetching favourites:', error);
    }
  };

  const fetchUnreadCounts = async () => {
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
  };

  const toggleFavourite = async (chatId: string) => {
    if (!user) return;
    
    const isFavourite = favouriteChats.includes(chatId);
    
    try {
      if (isFavourite) {
        await supabase
          .from('favourite_chats')
          .delete()
          .eq('user_id', user.id)
          .eq('chat_id', chatId);
        setFavouriteChats(prev => prev.filter(id => id !== chatId));
      } else {
        await supabase
          .from('favourite_chats')
          .insert({ user_id: user.id, chat_id: chatId });
        setFavouriteChats(prev => [...prev, chatId]);
      }
    } catch (error) {
      console.error('Error toggling favourite:', error);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchChats();
    fetchFavourites();
    fetchUnreadCounts();
    fetchLastMessageStatus();
  };

  const handleDeleteChat = (chatId: string, otherUserName: string) => {
    Alert.alert(
      'Delete Chat',
      `Delete conversation with ${otherUserName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const success = await deleteChat(chatId);
            if (success) {
              setChats(chats.filter(c => c.id !== chatId));
            } else {
              Alert.alert('Error', 'Failed to delete chat');
            }
          },
        },
      ]
    );
  };

  const filteredChats = useMemo(() => {
    let result = chats;
    
    // Apply filter
    if (activeFilter === 'unread') {
      result = result.filter(chat => unreadCounts[chat.id] > 0);
    } else if (activeFilter === 'favourites') {
      result = result.filter(chat => favouriteChats.includes(chat.id));
    }
    
    // Apply search
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter(chat => {
        const otherUser = chat.buyer_id === user?.id ? chat.seller : chat.buyer;
        const userName = otherUser?.full_name?.toLowerCase() || '';
        const itemTitle = (chat.marketplace_item?.title || chat.listing?.title || '').toLowerCase();
        const lastMessage = (chat.last_message || '').toLowerCase();
        
        return userName.includes(query) || itemTitle.includes(query) || lastMessage.includes(query);
      });
    }
    
    // Sort by latest message
    return result.sort((a, b) => 
      new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
    );
  }, [chats, searchQuery, user, activeFilter, unreadCounts, favouriteChats]);

  const totalUnread = useMemo(() => {
    return Object.values(unreadCounts).reduce((sum, count) => sum + count, 0);
  }, [unreadCounts]);

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);

    if (days > 0) {
      return `${days}d ago`;
    } else if (hours > 0) {
      return `${hours}h ago`;
    } else {
      const minutes = Math.floor(diff / (1000 * 60));
      return minutes > 0 ? `${minutes}m ago` : 'Just now';
    }
  };

  const renderRightActions = (progress: any, dragX: any, chatId: string, otherUserName: string) => {
    const scale = dragX.interpolate({
      inputRange: [-100, 0],
      outputRange: [1, 0],
      extrapolate: 'clamp',
    });

    return (
      <TouchableOpacity
        style={styles.swipeDeleteButton}
        onPress={() => handleDeleteChat(chatId, otherUserName)}
      >
        <Animated.View style={{ transform: [{ scale }] }}>
          <Ionicons name="trash" size={24} color={colors.white} />
        </Animated.View>
      </TouchableOpacity>
    );
  };

  const renderLeftActions = (progress: any, dragX: any, chatId: string) => {
    const isFavourite = favouriteChats.includes(chatId);
    const scale = dragX.interpolate({
      inputRange: [0, 100],
      outputRange: [0, 1],
      extrapolate: 'clamp',
    });

    return (
      <TouchableOpacity
        style={[styles.swipeFavouriteButton, isFavourite && styles.swipeUnfavouriteButton]}
        onPress={() => toggleFavourite(chatId)}
      >
        <Animated.View style={{ transform: [{ scale }] }}>
          <Ionicons 
            name={isFavourite ? "heart-dislike" : "heart"} 
            size={24} 
            color={colors.white} 
          />
        </Animated.View>
      </TouchableOpacity>
    );
  };

  const renderChatItem = ({ item }: { item: Chat }) => {
    const otherUser = item.buyer_id === user?.id ? item.seller : item.buyer;
    const lastMessage = item.last_message || 'No messages yet';
    const profilePic = otherUser?.avatar_url;
    const unreadCount = unreadCounts[item.id] || 0;
    const isFavourite = favouriteChats.includes(item.id);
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
      <Swipeable
        renderRightActions={(progress, dragX) => 
          renderRightActions(progress, dragX, item.id, otherUser?.full_name || 'User')
        }
        renderLeftActions={(progress, dragX) => 
          renderLeftActions(progress, dragX, item.id)
        }
        overshootRight={false}
        overshootLeft={false}
      >
        <TouchableOpacity
          style={[styles.chatItem, { backgroundColor: theme.card }]}
          onPress={() => navigation.navigate('Chat', { chatId: item.id })}
          activeOpacity={0.7}
        >
          <View style={styles.chatAvatarContainer}>
            <View style={styles.chatAvatar}>
              {profilePic ? (
                <Image
                  source={{ uri: profilePic }}
                  style={styles.avatarImage}
                />
              ) : (
                <Ionicons name="person" size={32} color={colors.primary} />
              )}
            </View>
            {isFavourite && (
              <View style={styles.favouriteBadge}>
                <Ionicons name="heart" size={12} color={colors.white} />
              </View>
            )}
          </View>

          <View style={styles.chatContent}>
            <View style={styles.chatHeader}>
              <Text style={[styles.chatName, { color: theme.text }, unreadCount > 0 && styles.unreadName]} numberOfLines={1}>
                {otherUser?.full_name || 'User'}
              </Text>
              <Text style={[styles.chatTime, { color: unreadCount > 0 ? colors.primary : theme.textSecondary }]}>
                {formatTime(item.last_message_at)}
              </Text>
            </View>

            <View style={styles.chatMessageRow}>
              {renderMessageTicks()}
              <Text 
                style={[
                  styles.chatItemTitle, 
                  { color: unreadCount > 0 ? theme.text : theme.textSecondary },
                  unreadCount > 0 && styles.unreadMessage
                ]} 
                numberOfLines={1}
              >
                {lastMessage}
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
      </Swipeable>
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="chatbubbles-outline" size={64} color={theme.textSecondary} />
      <Text style={[styles.emptyTitle, { color: theme.text }]}>No Chats Yet</Text>
      <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
        Start a conversation by contacting a seller on a marketplace item
      </Text>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      
      <View style={[styles.header, { backgroundColor: theme.background }]}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Chats</Text>
        
        <View style={[styles.searchBar, { backgroundColor: theme.inputBackground }]}>
          <Ionicons name="search" size={20} color={theme.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search chats..."
            placeholderTextColor={theme.placeholderText}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Filter Chips */}
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          style={styles.filtersContainer}
          contentContainerStyle={styles.filtersContent}
        >
          <TouchableOpacity
            style={[
              styles.filterChip,
              activeFilter === 'all' && styles.filterChipActive,
              activeFilter !== 'all' && { backgroundColor: theme.inputBackground, borderColor: theme.border },
            ]}
            onPress={() => setActiveFilter('all')}
          >
            <Text style={[
              styles.filterChipText,
              activeFilter === 'all' ? styles.filterChipTextActive : { color: theme.textSecondary },
            ]}>
              All
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterChip,
              activeFilter === 'unread' && styles.filterChipActive,
              activeFilter !== 'unread' && { backgroundColor: theme.inputBackground, borderColor: theme.border },
            ]}
            onPress={() => setActiveFilter('unread')}
          >
            <Text style={[
              styles.filterChipText,
              activeFilter === 'unread' ? styles.filterChipTextActive : { color: theme.textSecondary },
            ]}>
              Unread {totalUnread > 0 ? totalUnread : ''}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.filterChip,
              activeFilter === 'favourites' && styles.filterChipActive,
              activeFilter !== 'favourites' && { backgroundColor: theme.inputBackground, borderColor: theme.border },
            ]}
            onPress={() => setActiveFilter('favourites')}
          >
            <Text style={[
              styles.filterChipText,
              activeFilter === 'favourites' ? styles.filterChipTextActive : { color: theme.textSecondary },
            ]}>
              Favourites
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      <FlatList
        data={filteredChats}
        renderItem={renderChatItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={filteredChats.length === 0 ? styles.emptyList : styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
        ListEmptyComponent={
          loading ? (
            <LoadingState shape="list" count={7} style={styles.loadingSkeleton} />
          ) : (
            renderEmptyState
          )
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  loadingSkeleton: { flex: 1, padding: spacing.lg },
  container: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing['3xl'], paddingBottom: spacing.md },
  headerTitle: { fontSize: typography['2xl'], fontWeight: typography.bold, marginBottom: spacing.md },
  searchBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: borderRadius.xl, gap: spacing.sm },
  searchInput: { flex: 1, fontSize: typography.base, paddingVertical: spacing.xs },
  filtersContainer: { marginTop: spacing.md },
  filtersContent: { gap: spacing.sm },
  filterChip: { 
    paddingHorizontal: spacing.lg, 
    paddingVertical: spacing.sm, 
    borderRadius: 20, 
    borderWidth: 1, 
    borderColor: 'transparent',
  },
  filterChipActive: { 
    backgroundColor: colors.primary, 
    borderColor: colors.primary,
  },
  filterChipText: { 
    fontSize: typography.base, 
    fontWeight: typography.medium,
  },
  filterChipTextActive: { 
    color: colors.white,
  },
  list: { padding: spacing.md },
  emptyList: { flex: 1 },
  chatItem: { flexDirection: 'row', padding: spacing.md, marginBottom: spacing.sm, borderRadius: 12, alignItems: 'center' },
  chatAvatarContainer: { position: 'relative', marginRight: spacing.md },
  chatAvatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.backgroundGray, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  favouriteBadge: { 
    position: 'absolute', 
    bottom: -2, 
    right: -2, 
    backgroundColor: colors.error, 
    borderRadius: 10, 
    width: 20, 
    height: 20, 
    alignItems: 'center', 
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
  },
  chatContent: { flex: 1 },
  chatHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.xs },
  chatName: { fontSize: typography.lg, fontWeight: typography.semibold, flex: 1 },
  unreadName: { fontWeight: typography.bold },
  chatTime: { fontSize: typography.sm, marginLeft: spacing.sm },
  chatItemTitle: { fontSize: typography.sm, flex: 1 },
  chatMessageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tickContainer: { marginRight: 4 },
  unreadMessage: { fontWeight: typography.semibold },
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
  chatMessage: { fontSize: typography.base },
  swipeDeleteButton: { 
    backgroundColor: colors.error, 
    justifyContent: 'center', 
    alignItems: 'center', 
    width: 80, 
    marginBottom: spacing.sm,
    borderTopRightRadius: 12,
    borderBottomRightRadius: 12,
  },
  swipeFavouriteButton: { 
    backgroundColor: colors.primary, 
    justifyContent: 'center', 
    alignItems: 'center', 
    width: 80, 
    marginBottom: spacing.sm,
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 12,
  },
  swipeUnfavouriteButton: { 
    backgroundColor: colors.secondary, 
  },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl },
  emptyTitle: { fontSize: typography.xl, fontWeight: typography.bold, marginTop: spacing.md, marginBottom: spacing.xs },
  emptyText: { fontSize: typography.base, textAlign: 'center' },
});
