import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import {
  getAdminSupportConversations,
  subscribeToAdminSupportInbox,
  markSupportMessagesRead,
  SupportConversationSummary,
} from '../../services/supportChatService';
import { colors, gradients, spacing, typography } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';

export const AdminSupportDashboardScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [conversations, setConversations] = useState<SupportConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const adminId = user?.id;

  useEffect(() => {
    if (!adminId) return;

    const loadConversations = async () => {
      try {
        const data = await getAdminSupportConversations(adminId);
        setConversations(data);
      } catch (error) {
        console.error('Failed to load support conversations', error);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    };

    loadConversations();

    const subscription = subscribeToAdminSupportInbox(adminId, (message) => {
      setConversations((prev) => {
        const existing = prev.find((c) => c.conversation_id === message.conversation_id);

        const updatedConversation: SupportConversationSummary = {
          conversation_id: message.conversation_id,
          student:
            message.sender?.role === 'student' ? message.sender! : message.receiver!,
          last_message: message.message,
          last_message_at: message.created_at,
          unread_count: existing
            ? existing.unread_count + 1
            : message.receiver_id === adminId
            ? 1
            : 0,
        };

        const filtered = prev.filter((c) => c.conversation_id !== message.conversation_id);
        return [updatedConversation, ...filtered];
      });
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [adminId]);

  const handleRefresh = async () => {
    if (!adminId) return;
    setRefreshing(true);
    try {
      const data = await getAdminSupportConversations(adminId);
      setConversations(data);
    } catch (error) {
      console.error('Failed to refresh conversations', error);
    } finally {
      setRefreshing(false);
    }
  };

  const handleOpenConversation = async (conversationId: string) => {
    if (!adminId) return;

    await markSupportMessagesRead(conversationId, adminId);
    navigation.navigate('AdminSupportChat', { conversationId });
  };

  const renderConversation = ({ item }: { item: SupportConversationSummary }) => (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: theme.card }]}
      onPress={() => handleOpenConversation(item.conversation_id)}
    >
      <View style={styles.cardHeader}>
        <Text style={[styles.studentName, { color: theme.text }]}>{item.student.full_name}</Text>
        {item.unread_count > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{item.unread_count}</Text>
          </View>
        )}
      </View>
      <Text style={[styles.lastMessage, { color: theme.textSecondary }]} numberOfLines={2}>
        {item.last_message}
      </Text>
      <View style={styles.cardFooter}>
        <View style={styles.footerLeft}>
          <Ionicons name="time-outline" size={16} color={theme.textSecondary} />
          <Text style={[styles.timestamp, { color: theme.textSecondary }]}>
            {new Date(item.last_message_at).toLocaleString()}
          </Text>
        </View>
        <View style={styles.footerRight}>
          <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}
    >
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <Text style={styles.headerTitle}>Support Inbox</Text>
        <Text style={styles.headerSubtitle}>Assist students quickly and efficiently</Text>
      </LinearGradient>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      ) : (
        <FlatList
          data={conversations}
          renderItem={renderConversation}
          keyExtractor={(item) => item.conversation_id}
          contentContainerStyle={
            conversations.length === 0 ? styles.emptyList : styles.listContainer
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="chatbubbles-outline" size={72} color={theme.textSecondary} />
              <Text style={[styles.emptyTitle, { color: theme.text }]}>No conversations yet</Text>
              <Text style={[styles.emptySubtitle, { color: theme.textSecondary }]}>
                Students will appear here once they contact support
              </Text>
            </View>
          }
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  headerTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.white,
  },
  headerSubtitle: {
    fontSize: typography.base,
    color: 'rgba(255, 255, 255, 0.8)',
    marginTop: spacing.xs,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContainer: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing['2xl'],
  },
  emptyState: {
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
  },
  emptySubtitle: {
    fontSize: typography.base,
    textAlign: 'center',
  },
  card: {
    borderRadius: 16,
    padding: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  studentName: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
  },
  badge: {
    backgroundColor: colors.error,
    borderRadius: 999,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  badgeText: {
    color: colors.white,
    fontSize: typography.xs,
    fontWeight: typography.bold,
  },
  lastMessage: {
    fontSize: typography.base,
    marginBottom: spacing.md,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  timestamp: {
    fontSize: typography.sm,
  },
  footerRight: {},
});


