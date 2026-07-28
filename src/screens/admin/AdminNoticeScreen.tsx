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
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { sendNoticeToAllStudents } from '../../services/noticeService';
import { colors, gradients, spacing, typography } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';

export const AdminNoticeScreen = ({ navigation }: any) => {
  const { theme, isDarkMode } = useTheme();
  const { user } = useAuth();

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [actionUrl, setActionUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<number | null>(null);

  const handleSendNotice = async () => {
    if (!title.trim() || !message.trim()) {
      Alert.alert('Notice', 'Title and message are required.');
      return;
    }

    setSubmitting(true);
    setLastResult(null);

    try {
      const { recipients } = await sendNoticeToAllStudents({
        title: title.trim(),
        message: message.trim(),
        actionUrl: actionUrl.trim() || undefined,
        createdBy: user?.id,
      });

      setLastResult(recipients);
      Alert.alert(
        'Notice Sent',
        recipients > 0
          ? `Message delivered to ${recipients} student${recipients === 1 ? '' : 's'}.`
          : 'There are no student accounts to notify yet.'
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

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Send Student Notice</Text>
          <View style={styles.headerRight} />
        </View>
        <Text style={styles.headerSubtitle}>
          Craft an important announcement for all students instantly.
        </Text>
      </LinearGradient>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}> 
          <Text style={[styles.label, { color: theme.text }]}>Notice Title</Text>
          <TextInput
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface }]}
            placeholder="Eg. Maintenance Alert"
            placeholderTextColor={theme.textSecondary}
            value={title}
            onChangeText={setTitle}
            editable={!submitting}
          />

          <Text style={[styles.label, { color: theme.text }]}>Message</Text>
          <TextInput
            style={[styles.textArea, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface }]}
            placeholder="Include all relevant details for students..."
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
            style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface }]}
            placeholder="https://example.com/more-info"
            placeholderTextColor={theme.textSecondary}
            value={actionUrl}
            onChangeText={setActionUrl}
            autoCapitalize="none"
            keyboardType="url"
            editable={!submitting}
          />

          <TouchableOpacity
            style={[styles.submitButton, (!title.trim() || !message.trim() || submitting) && styles.submitButtonDisabled]}
            onPress={handleSendNotice}
            disabled={!title.trim() || !message.trim() || submitting}
            activeOpacity={0.85}
          >
            {submitting ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <>
                <Ionicons name="send" size={18} color={colors.white} style={styles.submitIcon} />
                <Text style={styles.submitText}>Send Notice</Text>
              </>
            )}
          </TouchableOpacity>

          {lastResult !== null && (
            <Text style={[styles.resultText, { color: theme.textSecondary }]}>
              {lastResult > 0
                ? `Last announcement reached ${lastResult} student${lastResult === 1 ? '' : 's'}.`
                : 'No students received the last announcement.'}
            </Text>
          )}
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </AdminScreenLayout>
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
  headerRight: {
    width: 40,
  },
  headerSubtitle: {
    marginTop: spacing.sm,
    fontSize: typography.sm,
    color: 'rgba(255, 255, 255, 0.85)',
  },
  content: {
    flex: 1,
  },
  form: {
    padding: spacing.lg,
  },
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
  label: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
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
    backgroundColor: colors.primary,
    paddingVertical: spacing.md,
    borderRadius: 12,
  },
  submitButtonDisabled: {
    backgroundColor: colors.borderGray,
  },
  submitIcon: {
    marginRight: spacing.sm,
  },
  submitText: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  resultText: {
    marginTop: spacing.md,
    fontSize: typography.sm,
    textAlign: 'center',
  },
});
