import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Image,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { colors, typography, spacing } from '../../theme';
import { useChatKeyboard } from '../../hooks/useChatKeyboard';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import {
  addComplaintResponse,
  getComplaint,
  getComplaintResponses,
  updateComplaintStatus,
} from '../../services/complaintService';
import { Complaint, ComplaintResponse, ComplaintStatus } from '../../types';

const STATUS_OPTIONS: { label: string; value: ComplaintStatus }[] = [
  { label: 'Open', value: 'open' },
  { label: 'In Progress', value: 'in_progress' },
  { label: 'Resolved', value: 'resolved' },
  { label: 'Closed', value: 'closed' },
];

const STATUS_COLOR: Record<ComplaintStatus, string> = {
  open: colors.warning,
  in_progress: colors.secondary,
  resolved: colors.success,
  closed: colors.gray,
};

export const ComplaintDetailScreen = ({ route, navigation }: any) => {
  const { complaintId } = route.params;
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const {
    behavior: kbBehavior,
    keyboardVerticalOffset: kbOffset,
    keyboardOffset,
    inputBottomPadding,
  } = useChatKeyboard(undefined, { insetHandledByParent: true });

  const isStaff = user?.role === 'admin' || user?.role === 'minister';

  const [complaint, setComplaint] = useState<Complaint | null>(null);
  const [responses, setResponses] = useState<ComplaintResponse[]>([]);
  const [reply, setReply] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    try {
      const [c, r] = await Promise.all([
        getComplaint(complaintId),
        getComplaintResponses(complaintId),
      ]);
      setComplaint(c);
      setResponses(r);
    } catch (error) {
      console.error('Error loading complaint:', error);
    } finally {
      setLoading(false);
    }
  }, [complaintId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSend = async () => {
    if (!reply.trim() || !complaint || !user) return;
    setSending(true);
    try {
      // Notify the other party: staff replies notify the student, student
      // replies notify the assigned staff member (if any).
      const notifyUserId = isStaff ? complaint.student_id : complaint.assigned_to ?? null;
      await addComplaintResponse({
        complaintId,
        senderId: user.id,
        message: reply,
        notifyUserId,
        notifyTitle: isStaff ? 'Reply from UniHouse' : 'Student replied to a complaint',
      });
      setReply('');
      await load();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Could not send reply.');
    } finally {
      setSending(false);
    }
  };

  const changeStatus = async (status: ComplaintStatus) => {
    if (!complaint) return;
    try {
      await updateComplaintStatus({
        complaintId,
        status,
        assignedTo: user?.id,
        notifyStudentId: complaint.student_id,
      });
      setComplaint({ ...complaint, status });
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Could not update status.');
    }
  };

  if (loading) {
    return (
      <AdminScreenLayout backgroundColor={theme.background}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </AdminScreenLayout>
    );
  }

  if (!complaint) {
    return (
      <AdminScreenLayout backgroundColor={theme.background}>
        <View style={styles.center}>
          <Text style={{ color: theme.textSecondary }}>Complaint not found.</Text>
        </View>
      </AdminScreenLayout>
    );
  }

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>
          Complaint
        </Text>
        <View style={{ width: 24 }} />
      </View>

      {/* Same handling as the chat screens. The hardcoded offset of 90 was
          wrong on every device whose notch is not the one it was measured
          against, and `behavior` on Android double-adjusted against the OS
          resize, leaving the reply bar behind the keyboard. */}
      <KeyboardAvoidingView
        style={{ flex: 1, paddingBottom: keyboardOffset }}
        behavior={kbBehavior}
        keyboardVerticalOffset={kbOffset}
      >
        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.card, { backgroundColor: theme.card }]}>
            <View style={styles.cardTop}>
              <Text style={[styles.subject, { color: theme.text }]}>{complaint.subject}</Text>
              <View style={[styles.statusBadge, { backgroundColor: STATUS_COLOR[complaint.status] }]}>
                <Text style={styles.statusText}>{complaint.status.replace('_', ' ')}</Text>
              </View>
            </View>
            <Text style={[styles.meta, { color: theme.textSecondary }]}>
              {complaint.category} · {new Date(complaint.created_at).toLocaleString()}
            </Text>
            {isStaff && complaint.student && (
              <Text style={[styles.meta, { color: theme.textSecondary }]}>
                From: {complaint.student.full_name} ({complaint.student.email})
              </Text>
            )}
            <Text style={[styles.description, { color: theme.text }]}>{complaint.description}</Text>

            {complaint.images?.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageRow}>
                {complaint.images.map((uri) => (
                  <Image key={uri} source={{ uri }} style={styles.image} />
                ))}
              </ScrollView>
            )}
          </View>

          {isStaff && (
            <View style={styles.statusControls}>
              <Text style={[styles.sectionLabel, { color: theme.textSecondary }]}>Update status</Text>
              <View style={styles.statusButtons}>
                {STATUS_OPTIONS.map((opt) => (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      styles.statusButton,
                      { borderColor: STATUS_COLOR[opt.value] },
                      complaint.status === opt.value && { backgroundColor: STATUS_COLOR[opt.value] },
                    ]}
                    onPress={() => changeStatus(opt.value)}
                  >
                    <Text
                      style={[
                        styles.statusButtonText,
                        { color: complaint.status === opt.value ? colors.white : STATUS_COLOR[opt.value] },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          <Text style={[styles.sectionLabel, { color: theme.textSecondary, marginTop: spacing.lg }]}>
            Conversation
          </Text>
          {responses.length === 0 ? (
            <Text style={[styles.noReplies, { color: theme.textTertiary }]}>
              No replies yet.
            </Text>
          ) : (
            responses.map((r) => {
              const mine = r.sender_id === user?.id;
              return (
                <View
                  key={r.id}
                  style={[
                    styles.bubble,
                    mine
                      ? [styles.bubbleMine, { backgroundColor: colors.primary }]
                      : [styles.bubbleOther, { backgroundColor: theme.card }],
                  ]}
                >
                  <Text style={[styles.bubbleSender, { color: mine ? 'rgba(255,255,255,0.85)' : theme.textSecondary }]}>
                    {r.sender?.full_name ?? 'User'}
                    {r.sender?.role && r.sender.role !== 'student' ? ' · Staff' : ''}
                  </Text>
                  <Text style={[styles.bubbleText, { color: mine ? colors.white : theme.text }]}>
                    {r.message}
                  </Text>
                </View>
              );
            })
          )}
        </ScrollView>

        <View
          style={[
            styles.replyBar,
            {
              backgroundColor: theme.card,
              borderTopColor: theme.border,
              // Clears the gesture bar when the keyboard is down, and drops to
              // zero when it is up - otherwise there is a visible gap between
              // the keyboard and the reply bar.
              paddingBottom: styles.replyBar.paddingBottom + inputBottomPadding,
            },
          ]}
        >
          <TextInput
            style={[styles.replyInput, { color: theme.text, backgroundColor: isDarkMode ? theme.inputBackground : '#F5F7FA' }]}
            placeholder="Type a reply..."
            placeholderTextColor={theme.placeholderText}
            value={reply}
            onChangeText={setReply}
            multiline
          />
          <TouchableOpacity
            style={[styles.sendButton, (!reply.trim() || sending) && { opacity: 0.5 }]}
            onPress={handleSend}
            disabled={!reply.trim() || sending}
          >
            <Ionicons name="send" size={18} color={colors.white} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  content: { padding: spacing.lg, paddingBottom: spacing.xl },
  card: { borderRadius: 16, padding: spacing.md },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  subject: { flex: 1, fontSize: typography.lg, fontWeight: typography.bold },
  statusBadge: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: 999 },
  statusText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold, textTransform: 'capitalize' },
  meta: { fontSize: typography.xs, marginTop: spacing.xs },
  description: { fontSize: typography.base, marginTop: spacing.md, lineHeight: 20 },
  imageRow: { marginTop: spacing.md },
  image: { width: 90, height: 90, borderRadius: 10, marginRight: spacing.sm },
  statusControls: { marginTop: spacing.lg },
  sectionLabel: { fontSize: typography.sm, fontWeight: typography.bold, marginBottom: spacing.sm },
  statusButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  statusButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  statusButtonText: { fontSize: typography.sm, fontWeight: typography.semibold },
  noReplies: { fontSize: typography.sm, marginTop: spacing.sm, fontStyle: 'italic' },
  bubble: { borderRadius: 14, padding: spacing.md, marginTop: spacing.sm, maxWidth: '90%' },
  bubbleMine: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  bubbleOther: { alignSelf: 'flex-start', borderBottomLeftRadius: 4, borderWidth: 1, borderColor: 'rgba(148,163,184,0.14)' },
  bubbleSender: { fontSize: typography.xs, fontWeight: typography.semibold, marginBottom: 2 },
  bubbleText: { fontSize: typography.sm, lineHeight: 19 },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    padding: spacing.md,
    borderTopWidth: 1,
  },
  replyInput: {
    flex: 1,
    maxHeight: 110,
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    fontSize: typography.base,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
