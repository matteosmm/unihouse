import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Alert,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { AdBanner } from '../../components/AdBanner';
import { colors, spacing, typography } from '../../theme';
import { AgentScreenLayout } from '../../components/agent/AgentScreenLayout';
import { Skeleton } from '../../components/Skeleton';
import { RemoteImage } from '../../components/RemoteImage';
import { getAgentReviews, respondToReview } from '../../services/reservationService';

export const AgentReviewsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();

  const [reviews, setReviews] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Which review is being replied to, and the draft text.
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!user?.id) return;
    try {
      setReviews(await getAgentReviews(user.id));
    } catch (e) {
      console.error('Error loading reviews:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const send = async (reviewId: string) => {
    if (!draft.trim()) return;
    setSaving(true);
    try {
      await respondToReview(reviewId, draft);
      setReplyingTo(null);
      setDraft('');
      await load();
    } catch (e: any) {
      Alert.alert('Could not reply', e?.message ?? 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const average =
    reviews.length > 0
      ? reviews.reduce((s, r) => s + (r.rating ?? 0), 0) / reviews.length
      : 0;

  const renderItem = ({ item }: { item: any }) => {
    const isReplying = replyingTo === item.id;

    return (
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.topRow}>
          <RemoteImage
            uri={item.student?.avatar_url}
            bucket="avatars"
            style={styles.studentAvatar}
            fallbackIcon="person"
            showSpinner={false}
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
              {item.student?.full_name ?? 'Student'}
            </Text>
            <View style={styles.stars}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Ionicons
                  key={n}
                  name={n <= item.rating ? 'star' : 'star-outline'}
                  size={13}
                  color={colors.warning}
                />
              ))}
              <Text style={[styles.date, { color: theme.textSecondary }]}>
                {new Date(item.created_at).toLocaleDateString()}
              </Text>
            </View>
          </View>

          {item.matched_listing === false && (
            <View style={styles.mismatch}>
              <Ionicons name="alert-circle" size={12} color="#B91C1C" />
              <Text style={styles.mismatchText}>Did not match</Text>
            </View>
          )}
        </View>

        {!!item.comment && (
          <Text style={[styles.comment, { color: theme.text }]}>{item.comment}</Text>
        )}

        {item.agent_response ? (
          <View style={[styles.reply, { backgroundColor: colors.primaryMuted }]}>
            <Text style={[styles.replyLabel, { color: theme.linkColor }]}>Your reply</Text>
            <Text style={[styles.replyText, { color: colors.primaryDark }]}>
              {item.agent_response}
            </Text>
          </View>
        ) : isReplying ? (
          <View style={{ marginTop: spacing.sm }}>
            <TextInput
              style={[
                styles.input,
                { backgroundColor: theme.background, borderColor: theme.border, color: theme.text },
              ]}
              placeholder="Reply once — students see this on your listings."
              placeholderTextColor={theme.placeholderText}
              value={draft}
              onChangeText={setDraft}
              multiline
              maxLength={400}
              textAlignVertical="top"
            />
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={styles.ghostBtn}
                onPress={() => {
                  setReplyingTo(null);
                  setDraft('');
                }}
              >
                <Text style={[styles.ghostText, { color: theme.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.solidBtn, (saving || !draft.trim()) && { opacity: 0.6 }]}
                onPress={() => send(item.id)}
                disabled={saving || !draft.trim()}
              >
                <Text style={styles.solidText}>{saving ? 'Sending…' : 'Reply'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.replyPrompt}
            onPress={() => {
              setReplyingTo(item.id);
              setDraft('');
            }}
          >
            <Ionicons name="return-down-forward" size={15} color={colors.primary} />
            <Text style={[styles.replyPromptText, { color: theme.linkColor }]}>Reply</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <AgentScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Reviews</Text>
        <View style={{ width: 24 }} />
      </View>

      {loading ? (
        <View style={{ padding: spacing.lg }}>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} height={110} radius={18} style={{ marginBottom: 12 }} />
          ))}
        </View>
      ) : reviews.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="chatbubble-ellipses-outline" size={60} color={colors.lightGray} />
          <Text style={[styles.emptyTitle, { color: theme.text }]}>No reviews yet</Text>
          <Text style={[styles.emptyBody, { color: theme.textSecondary }]}>
            Students can review a boarding house once they have reserved it.
          </Text>
        </View>
      ) : (
        <FlatList
          data={reviews}
          keyExtractor={(r) => r.id}
          renderItem={renderItem}
          contentContainerStyle={{ padding: spacing.lg }}
          ListHeaderComponent={
            <View style={[styles.summary, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[styles.avg, { color: theme.linkColor }]}>{average.toFixed(1)}</Text>
              <View>
                <View style={{ flexDirection: 'row' }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Ionicons
                      key={n}
                      name={n <= Math.round(average) ? 'star' : 'star-outline'}
                      size={15}
                      color={colors.warning}
                    />
                  ))}
                </View>
                <Text style={[styles.avgSub, { color: theme.textSecondary }]}>
                  {reviews.length} review{reviews.length === 1 ? '' : 's'}
                </Text>
              </View>
            </View>
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
            />
          }
          ListFooterComponent={
            <View style={styles.adSection}>
              <AdBanner showLabel={false} />
            </View>
          }
        />
      )}
    </AgentScreenLayout>
  );
};

const styles = StyleSheet.create({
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
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: 18,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  avg: { fontSize: 34, fontWeight: typography.bold, color: colors.primary },
  avgSub: { fontSize: typography.xs, marginTop: 2 },
  card: { borderRadius: 18, borderWidth: 1, padding: spacing.md, marginBottom: spacing.md },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  studentAvatar: { width: 42, height: 42, borderRadius: 21 },
  name: { fontSize: typography.sm, fontWeight: typography.bold },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 3 },
  date: { fontSize: typography.xs, marginLeft: 6 },
  mismatch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  mismatchText: { fontSize: 10, fontWeight: typography.bold, color: '#B91C1C' },
  comment: { fontSize: typography.sm, lineHeight: 19, marginTop: spacing.sm },
  reply: { borderRadius: 12, padding: spacing.sm, marginTop: spacing.sm },
  replyLabel: { fontSize: 10, fontWeight: typography.bold, color: colors.primary },
  replyText: { fontSize: typography.sm, lineHeight: 18, marginTop: 3 },
  replyPrompt: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.sm },
  replyPromptText: { fontSize: typography.sm, fontWeight: typography.bold, color: colors.primary },
  input: {
    minHeight: 84,
    borderRadius: 12,
    borderWidth: 1,
    padding: spacing.sm,
    fontSize: typography.sm,
  },
  btnRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  ghostBtn: { flex: 1, borderRadius: 999, paddingVertical: 10, alignItems: 'center' },
  ghostText: { fontSize: typography.sm, fontWeight: typography.bold },
  solidBtn: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: colors.primary,
  },
  solidText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  emptyTitle: { fontSize: typography.lg, fontWeight: typography.bold, marginTop: spacing.md },
  emptyBody: { fontSize: typography.sm, textAlign: 'center', lineHeight: 20, marginTop: 6 },
  adSection: { marginTop: spacing.xl },
});
