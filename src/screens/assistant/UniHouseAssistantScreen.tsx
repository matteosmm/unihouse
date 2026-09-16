import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useChatKeyboard } from '../../hooks/useChatKeyboard';
import { FormattedAssistantText } from '../../components/assistant/FormattedAssistantText';
import {
  askUniHouseAssistant,
  AssistantHistoryItem,
  AssistantRole,
} from '../../services/aiAssistantService';
import { borderRadius, colors, gradients, spacing, typography } from '../../theme';

interface ChatMessage {
  id: string;
  role: AssistantRole;
  text: string;
  includeInHistory?: boolean;
  isError?: boolean;
  retryQuestion?: string;
}

const ROLE_GUIDANCE = {
  student: {
    label: 'Student guide',
    welcome: 'Hi! I am your UniHouse guide. Ask me where to find anything or how to use accommodation, transport, marketplace, chats, payments, and your profile.',
    questions: [
      'How do I book a bus?',
      'Where can I find my ticket?',
      'How do I reserve a room?',
      'Where are my chats and bookings?',
    ],
  },
  agent: {
    label: 'BH Assistance guide',
    welcome: 'Hi! I am your BH Assistance guide. Ask me how to manage listings, bookings, earnings, adverts, marketplace items, reviews, and student messages.',
    questions: [
      'How do I add a property listing?',
      'Where do I manage bookings?',
      'Where can I see my earnings?',
      'How do I reply to a student?',
    ],
  },
  transport_provider: {
    label: 'Provider guide',
    welcome: 'Hi! I am your transport provider guide. Ask me how to publish schedules, set route prices, view paid passengers, and confirm boarding.',
    questions: [
      'How do I publish a bus schedule?',
      'How do I set route prices?',
      'Where is my paid passenger list?',
      'How do I confirm boarding?',
    ],
  },
  admin: {
    label: 'Admin guide',
    welcome: 'Hi! I am your UniHouse admin guide. Ask me where to manage listings, users, payments, transport providers, notices, complaints, and support requests.',
    questions: [
      'Where do I review transport providers?',
      'How do I manage a payment issue?',
      'Where do I answer support requests?',
      'How do I publish a notice?',
    ],
  },
  minister: {
    label: 'Union leader guide',
    welcome: 'Hi! I am your UniHouse guide. Ask me how to manage BH Assistance providers, complaints, notices, and other union-leader tools.',
    questions: [
      'Where do I review BH Assistance providers?',
      'How do I manage complaints?',
      'How do I publish a notice?',
      'Where can I view my profile?',
    ],
  },
} as const;

const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const UniHouseAssistantScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const {
    behavior: keyboardBehavior,
    keyboardVerticalOffset,
    keyboardOffset,
    inputBottomPadding,
  } = useChatKeyboard();
  const listRef = useRef<any>(null);
  const roleGuidance = ROLE_GUIDANCE[user?.role ?? 'student'];
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      includeInHistory: false,
      text: roleGuidance.welcome,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const history = useMemo<AssistantHistoryItem[]>(
    () =>
      messages
        .filter((item) => item.includeInHistory && !item.isError)
        .map((item) => ({ role: item.role, text: item.text })),
    [messages]
  );

  const scrollToLatest = () => {
    requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
  };

  const sendQuestion = async (suggestedQuestion?: string) => {
    const question = (suggestedQuestion ?? input).trim();
    if (!question || sending) return;

    const userMessage: ChatMessage = {
      id: makeId(),
      role: 'user',
      text: question.slice(0, 800),
      includeInHistory: true,
    };

    setInput('');
    setSending(true);
    setMessages((current) => [...current, userMessage]);
    scrollToLatest();

    try {
      const answer = await askUniHouseAssistant(userMessage.text, history, user?.role);
      setMessages((current) => [
        ...current,
        {
          id: makeId(),
          role: 'assistant',
          text: answer,
          includeInHistory: true,
        },
      ]);
    } catch (error: any) {
      setMessages((current) => [
        ...current,
        {
          id: makeId(),
          role: 'assistant',
          text: error?.message || 'I could not respond right now. Please try again.',
          includeInHistory: false,
          isError: true,
          retryQuestion: userMessage.text,
        },
      ]);
    } finally {
      setSending(false);
      scrollToLatest();
    }
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isUser = item.role === 'user';

    return (
      <View style={[styles.messageRow, isUser ? styles.userRow : styles.assistantRow]}>
        {!isUser && (
          <View style={[styles.avatar, { backgroundColor: item.isError ? '#FEE2E2' : colors.accentSoft }]}>
            <Ionicons
              name={item.isError ? 'alert-circle' : 'sparkles'}
              size={16}
              color={item.isError ? colors.error : colors.primary}
            />
          </View>
        )}
        <View
          style={[
            styles.bubble,
            isUser
              ? styles.userBubble
              : {
                  backgroundColor: theme.card,
                  borderColor: item.isError ? `${colors.error}55` : theme.border,
                },
          ]}
        >
          {isUser ? (
            <Text selectable style={[styles.messageText, { color: colors.white }]}>
              {item.text}
            </Text>
          ) : (
            <FormattedAssistantText style={[styles.messageText, { color: theme.text }]}>
              {item.text}
            </FormattedAssistantText>
          )}
          {item.isError && item.retryQuestion ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Try this question again"
              style={styles.retryInline}
              onPress={() => void sendQuestion(item.retryQuestion)}
              disabled={sending}
            >
              <Ionicons name="refresh" size={15} color={colors.primary} />
              <Text style={[styles.retryInlineText, { color: theme.linkColor }]}>Try again</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background, paddingBottom: keyboardOffset }]}
      behavior={keyboardBehavior}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
      <StatusBar style="light" />

      <LinearGradient
        colors={gradients.primary}
        style={[styles.header, { paddingTop: insets.top + spacing.sm }]}
      >
        <TouchableOpacity style={styles.headerButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={22} color={colors.white} />
        </TouchableOpacity>
        <View style={styles.headerIdentity}>
          <View style={styles.headerAvatar}>
            <Ionicons name="sparkles" size={19} color={colors.primary} />
          </View>
          <View style={styles.headerCopy}>
            <View style={styles.titleRow}>
              <Text style={styles.headerTitle}>UniHouse Assistant</Text>
              <View style={styles.aiBadge}><Text style={styles.aiBadgeText}>AI</Text></View>
            </View>
            <Text style={styles.headerSubtitle}>{roleGuidance.label} · Ask where to find anything</Text>
          </View>
        </View>
        <View style={styles.headerButton} />
      </LinearGradient>

      <FlatList
        ref={listRef}
        data={messages}
        renderItem={renderMessage}
        keyExtractor={(item) => item.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.messageList}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={scrollToLatest}
        ListHeaderComponent={
          <>
            <View style={[styles.privacyCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <View style={styles.privacyIcon}>
                <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
              </View>
              <Text style={[styles.privacyText, { color: theme.textSecondary }]}>
                Ask app questions only. Never share your password, PIN, OTP, full payment details, or full student ID.
              </Text>
            </View>

            {messages.length === 1 && (
              <View style={styles.quickSection}>
                <Text style={[styles.quickTitle, { color: theme.textSecondary }]}>Try asking</Text>
                <View style={styles.quickGrid}>
                  {roleGuidance.questions.map((question) => (
                    <TouchableOpacity
                      key={question}
                      style={[styles.quickChip, { backgroundColor: theme.card, borderColor: theme.border }]}
                      onPress={() => void sendQuestion(question)}
                      disabled={sending}
                    >
                      <Text style={[styles.quickChipText, { color: theme.text }]}>{question}</Text>
                      <Ionicons name="arrow-up-forward" size={14} color={colors.accent} />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}
          </>
        }
        ListFooterComponent={
          sending ? (
            <View style={[styles.messageRow, styles.assistantRow]}>
              <View style={[styles.avatar, { backgroundColor: colors.accentSoft }]}>
                <Ionicons name="sparkles" size={16} color={colors.primary} />
              </View>
              <View style={[styles.typingBubble, { backgroundColor: theme.card, borderColor: theme.border }]}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.typingText, { color: theme.textSecondary }]}>Thinking…</Text>
              </View>
            </View>
          ) : null
        }
      />

      <View
        style={[
          styles.composerWrap,
          {
            backgroundColor: theme.card,
            borderTopColor: theme.border,
            paddingBottom: spacing.md + inputBottomPadding,
          },
        ]}
      >
        <View style={[styles.composer, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}>
          <TextInput
            style={[styles.input, { color: theme.text }]}
            placeholder="Ask about UniHouse…"
            placeholderTextColor={theme.placeholderText}
            value={input}
            onChangeText={setInput}
            multiline
            maxLength={800}
            editable={!sending}
            returnKeyType="send"
            blurOnSubmit={false}
            onSubmitEditing={() => void sendQuestion()}
          />
          <TouchableOpacity
            style={[styles.sendButton, (!input.trim() || sending) && styles.sendButtonDisabled]}
            onPress={() => void sendQuestion()}
            disabled={!input.trim() || sending}
          >
            {sending ? (
              <ActivityIndicator size="small" color={colors.white} />
            ) : (
              <Ionicons name="arrow-up" size={20} color={colors.white} />
            )}
          </TouchableOpacity>
        </View>
        <Text style={[styles.footerNote, { color: theme.textTertiary }]}>AI can make mistakes. Use Support Chat for account-specific help.</Text>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    minHeight: 92,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  headerIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerAvatar: {
    width: 42,
    height: 42,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  headerCopy: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  headerTitle: { color: colors.white, fontSize: typography.lg, fontWeight: typography.bold },
  headerSubtitle: { color: 'rgba(255,255,255,0.72)', fontSize: typography.xs, marginTop: 2 },
  aiBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.accent },
  aiBadgeText: { color: colors.white, fontSize: 9, fontWeight: typography.bold, letterSpacing: 0.5 },
  messageList: { padding: spacing.md, paddingBottom: spacing.lg, gap: spacing.md },
  privacyCard: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  privacyIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryMuted,
  },
  privacyText: { flex: 1, fontSize: typography.xs, lineHeight: 18 },
  quickSection: { gap: spacing.sm, marginBottom: spacing.md },
  quickTitle: { fontSize: typography.xs, fontWeight: typography.semibold, textTransform: 'uppercase', letterSpacing: 0.8 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quickChip: {
    width: '48%',
    minHeight: 64,
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: borderRadius.lg,
    padding: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  quickChipText: { flex: 1, fontSize: typography.xs, fontWeight: typography.medium, lineHeight: 17 },
  messageRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' },
  userRow: { justifyContent: 'flex-end', paddingLeft: spacing['2xl'] },
  assistantRow: { justifyContent: 'flex-start', paddingRight: spacing.xl },
  avatar: { width: 30, height: 30, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  bubble: {
    maxWidth: '88%',
    borderRadius: borderRadius.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderCurve: 'continuous',
  },
  userBubble: { backgroundColor: colors.primary, borderColor: colors.primary, borderBottomRightRadius: 7 },
  messageText: { fontSize: typography.sm, lineHeight: 21 },
  retryInline: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: `${colors.error}33`,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
  },
  retryInlineText: { color: colors.primary, fontSize: typography.xs, fontWeight: typography.bold },
  typingBubble: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: borderRadius.xl,
    borderBottomLeftRadius: 7,
    paddingHorizontal: spacing.md,
  },
  typingText: { fontSize: typography.sm },
  composerWrap: { borderTopWidth: 1, paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.xs },
  composer: {
    minHeight: 52,
    maxHeight: 128,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderWidth: 1,
    borderRadius: borderRadius.xl,
    paddingLeft: spacing.md,
    paddingRight: 6,
    paddingVertical: 6,
  },
  input: { flex: 1, minHeight: 38, maxHeight: 108, fontSize: typography.base, paddingTop: 9, paddingBottom: 8 },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  sendButtonDisabled: { opacity: 0.42 },
  footerNote: { textAlign: 'center', fontSize: 10, lineHeight: 14 },
});
