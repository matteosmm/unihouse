import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { sendNoticeToAllStudents } from '../../services/noticeService';
import { colors, gradients, spacing, typography } from '../../theme';

const UNIVERSITY_LABELS: Record<string, string> = {
  CBU: 'Copperbelt University',
  'CBU-SOM': 'CBU School of Medicine',
  Northrise: 'Northrise University',
  Mukuba: 'Mukuba University',
  UNZA: 'University of Zambia',
  ZUT: 'Zambia University College of Technology',
  Ndola: 'Ndola',
  Both: 'all campuses',
};

/**
 * Union leader announcements.
 *
 * Scoped to the leader's own campus and not selectable. A union leader speaks
 * for the students who elected them, so a CBU leader's notice reaching UNZA
 * would be wrong on its face - and a campus picker would invite exactly that.
 * Admins keep the unscoped version of this screen.
 */
export const MinisterNoticeScreen = ({ navigation }: any) => {
  const { theme, isDarkMode } = useTheme();
  const { user } = useAuth();

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [actionUrl, setActionUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<number | null>(null);

  const campus = user?.university || 'CBU';
  const campusLabel = UNIVERSITY_LABELS[campus] ?? campus;

  const handleSend = async () => {
    if (!title.trim() || !message.trim()) {
      Alert.alert('Notice', 'Title and message are required.');
      return;
    }

    // Reaching every student on a campus at once is not undoable, so it is
    // confirmed rather than fired on the first tap.
    Alert.alert(
      'Send to all students?',
      `This will notify every student at ${campusLabel}. It cannot be recalled.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send notice', style: 'default', onPress: send },
      ]
    );
  };

  const send = async () => {
    setSubmitting(true);
    setLastResult(null);

    try {
      const { recipients } = await sendNoticeToAllStudents({
        title: title.trim(),
        message: message.trim(),
        actionUrl: actionUrl.trim() || undefined,
        createdBy: user?.id,
        university: campus,
      });

      setLastResult(recipients);
      Alert.alert(
        'Notice Sent',
        recipients > 0
          ? `Delivered to ${recipients} student${recipients === 1 ? '' : 's'} at ${campusLabel}.`
          : `There are no student accounts at ${campusLabel} yet.`
      );

      setTitle('');
      setMessage('');
      setActionUrl('');
    } catch (error) {
      console.error('Failed to send notice:', error);
      Alert.alert('Error', 'Unable to send notice. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const canSend = Boolean(title.trim() && message.trim()) && !submitting;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <LinearGradient colors={gradients.primary} style={styles.header}>
          <View style={styles.headerContent}>
            <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={24} color={colors.white} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Post a Notice</Text>
            <View style={styles.headerRight} />
          </View>
          <View style={styles.campusPill}>
            <Ionicons name="school" size={14} color={colors.white} />
            <Text style={styles.campusText}>{campusLabel}</Text>
          </View>
        </LinearGradient>

        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.form}
          keyboardShouldPersistTaps="handled"
        >
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.label, { color: theme.text }]}>Notice Title</Text>
            <TextInput
              style={[
                styles.input,
                { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface },
              ]}
              placeholder="Eg. Accommodation meeting on Friday"
              placeholderTextColor={theme.textSecondary}
              value={title}
              onChangeText={setTitle}
              editable={!submitting}
            />

            <Text style={[styles.label, { color: theme.text }]}>Message</Text>
            <TextInput
              style={[
                styles.textArea,
                { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface },
              ]}
              placeholder="Include the details students need — what, when and where."
              placeholderTextColor={theme.textSecondary}
              multiline
              numberOfLines={6}
              textAlignVertical="top"
              value={message}
              onChangeText={setMessage}
              editable={!submitting}
            />

            <Text style={[styles.label, { color: theme.text }]}>Optional Link</Text>
            <TextInput
              style={[
                styles.input,
                { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface },
              ]}
              placeholder="https://example.com/more-info"
              placeholderTextColor={theme.textSecondary}
              value={actionUrl}
              onChangeText={setActionUrl}
              autoCapitalize="none"
              keyboardType="url"
              editable={!submitting}
            />

            <TouchableOpacity
              style={[styles.submitButton, !canSend && styles.submitButtonDisabled]}
              onPress={handleSend}
              disabled={!canSend}
              activeOpacity={0.85}
            >
              {submitting ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <>
                  <Ionicons name="megaphone" size={18} color={colors.white} />
                  <Text style={styles.submitText}>Send to {campusLabel}</Text>
                </>
              )}
            </TouchableOpacity>

            {lastResult !== null && (
              <Text style={[styles.resultText, { color: theme.textSecondary }]}>
                {lastResult > 0
                  ? `Last notice reached ${lastResult} student${lastResult === 1 ? '' : 's'}.`
                  : 'No students received the last notice.'}
              </Text>
            )}
          </View>

          <View style={styles.noteRow}>
            <Ionicons name="information-circle-outline" size={16} color={theme.textSecondary} />
            <Text style={[styles.note, { color: theme.textSecondary }]}>
              Students get this as a push notification and in their notifications list. Only
              students at your campus receive it.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingTop: spacing.lg,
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
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.white,
  },
  headerRight: { width: 40 },
  campusPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.md,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 999,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  campusText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.white,
    letterSpacing: 0.4,
  },
  content: { flex: 1 },
  form: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
    shadowColor: colors.black,
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
    elevation: 3,
  },
  label: { fontSize: typography.sm, fontWeight: typography.semibold },
  input: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: typography.base,
  },
  textArea: {
    minHeight: 140,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: typography.base,
  },
  submitButton: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    paddingVertical: spacing.md,
    borderRadius: 12,
  },
  submitButtonDisabled: { backgroundColor: colors.borderGray },
  submitText: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  resultText: { marginTop: spacing.md, fontSize: typography.sm, textAlign: 'center' },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.xs,
  },
  note: { flex: 1, fontSize: typography.xs, lineHeight: 17 },
});

export default MinisterNoticeScreen;
