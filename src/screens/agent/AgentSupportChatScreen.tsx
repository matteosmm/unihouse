import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import {
  getSupportMessages,
  sendSupportMessage,
  subscribeToSupportMessages,
  markSupportMessagesRead,
  SupportMessage,
} from '../../services/supportChatService';
import { colors, gradients, spacing, typography } from '../../theme';
import { useChatKeyboard } from '../../hooks/useChatKeyboard';
import { AgentScreenLayout } from '../../components/agent/AgentScreenLayout';

export const AgentSupportChatScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const {
    behavior: kbBehavior,
    keyboardVerticalOffset: kbOffset,
    keyboardOffset,
    inputBottomPadding,
  } = useChatKeyboard(undefined, { insetHandledByParent: true });
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const flatListRef = useRef<any>(null);

  const conversationId = user?.id;

  useEffect(() => {
    if (!conversationId || !user?.id) return;

    const loadMessages = async () => {
      try {
        const data = await getSupportMessages(conversationId);
        setMessages(data);
        await markSupportMessagesRead(conversationId, user.id);
      } catch (error) {
        console.error('Failed to load support messages', error);
      } finally {
        setLoading(false);
      }
    };

    void loadMessages();

    const subscription = subscribeToSupportMessages(conversationId, async (message) => {
      setMessages((prev) => [...prev, message]);
      await markSupportMessagesRead(conversationId, user.id);
      scrollToBottom();
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [conversationId, user?.id]);

  const scrollToBottom = () => {
    if (flatListRef.current) {
      flatListRef.current.scrollToEnd({ animated: true });
    }
  };

  const handleSend = async () => {
    if (!inputText.trim() || !conversationId || !user?.id) return;

    const messageText = inputText.trim();
    setInputText('');
    setSending(true);

    try {
      const message = await sendSupportMessage(conversationId, user.id, conversationId, messageText);
      if (message) {
        setMessages((prev) => [...prev, message]);
        scrollToBottom();
      }
    } catch (error) {
      console.error('Failed to send support message', error);
    } finally {
      setSending(false);
    }
  };

  const renderMessage = ({ item }: { item: SupportMessage }) => {
    const isMine = item.sender_id === user?.id;

    return (
      <View
        style={[
          styles.messageRow,
          isMine ? styles.myMessageRow : styles.theirMessageRow,
        ]}
      >
        <View
          style={[
            styles.messageBubble,
            isMine
              ? styles.myMessageBubble
              : [styles.theirMessageBubble, { backgroundColor: theme.card }],
          ]}
        >
          <Text
            style={[
              styles.messageText,
              isMine ? styles.myMessageText : { color: theme.text },
            ]}
          >
            {item.message}
          </Text>
          <Text
            style={[
              styles.messageTime,
              isMine ? styles.myMessageTime : { color: theme.textSecondary },
            ]}
          >
            {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <AgentScreenLayout backgroundColor={theme.background}>
      <KeyboardAvoidingView
        style={[
          styles.container,
          { backgroundColor: theme.background, paddingBottom: keyboardOffset },
        ]}
        behavior={kbBehavior}
        keyboardVerticalOffset={kbOffset}
      >
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />

        <LinearGradient colors={gradients.primary} style={styles.header}>
          <View style={styles.headerContent}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={24} color={colors.white} />
            </TouchableOpacity>
            <View style={styles.headerTextContainer}>
              <Text style={styles.headerTitle}>Support</Text>
              <Text style={styles.headerSubtitle}>Chat with UniHouse Team</Text>
            </View>
            <View style={styles.headerPlaceholder} />
          </View>
        </LinearGradient>

        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator color={colors.primary} size="large" />
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={messages}
            renderItem={renderMessage}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.messagesList}
            onContentSizeChange={scrollToBottom}
            onLayout={scrollToBottom}
            keyboardShouldPersistTaps="handled"
          />
        )}

        <View style={[styles.inputContainer, { backgroundColor: theme.card, paddingBottom: spacing.md + inputBottomPadding }]}
        >
          <TextInput
            style={[styles.input, { color: theme.text, backgroundColor: theme.surface }]}
            placeholder="Type your message..."
            placeholderTextColor={theme.textSecondary}
            value={inputText}
            onChangeText={setInputText}
            multiline
            maxLength={500}
          />
          <TouchableOpacity
            style={[styles.sendButton, (!inputText.trim() || sending) && styles.sendButtonDisabled]}
            onPress={handleSend}
            disabled={!inputText.trim() || sending}
          >
            <Ionicons
              name="send"
              size={20}
              color={inputText.trim() && !sending ? colors.white : colors.gray}
            />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </AgentScreenLayout>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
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
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  headerTextContainer: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.white,
  },
  headerSubtitle: {
    fontSize: typography.sm,
    color: 'rgba(255, 255, 255, 0.8)',
    marginTop: spacing.xs,
  },
  headerPlaceholder: {
    width: 40,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messagesList: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  messageRow: {
    marginBottom: spacing.md,
  },
  myMessageRow: {
    alignItems: 'flex-end',
  },
  theirMessageRow: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    maxWidth: '80%',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: 16,
    backgroundColor: colors.white,
  },
  myMessageBubble: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 4,
  },
  theirMessageBubble: {
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: typography.base,
    color: colors.darkGray,
  },
  myMessageText: {
    color: colors.white,
  },
  messageTime: {
    fontSize: typography.xs,
    color: colors.lightGray,
    marginTop: spacing.xs,
  },
  myMessageTime: {
    color: 'rgba(255, 255, 255, 0.8)',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
    backgroundColor: colors.white,
  },
  input: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
    borderRadius: 16,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.base,
    maxHeight: 120,
    color: colors.darkGray,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: spacing.sm,
  },
  sendButtonDisabled: {
    backgroundColor: colors.borderGray,
  },
});


