import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { colors, spacing, typography } from '../../theme';
import { getMyReview, submitReview } from '../../services/reservationService';

const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

export const RateExperienceScreen = ({ route, navigation }: any) => {
  const { listing, reservation } = route.params;
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [matched, setMatched] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [existing, setExisting] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getMyReview(reservation.id)
      .then(setExisting)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [reservation.id]);

  const save = async () => {
    if (rating === 0) {
      Alert.alert('Add a rating', 'Tap a star to rate your experience.');
      return;
    }

    setSaving(true);
    try {
      await submitReview({
        reservationId: reservation.id,
        studentId: user!.id,
        agentId: reservation.agent_id,
        rating,
        comment,
        matchedListing: matched,
      });
      Alert.alert('Thank you', 'Your review helps the next student.', [
        { text: 'Done', onPress: () => navigation.goBack() },
      ]);
    } catch (e: any) {
      Alert.alert('Could not save', e?.message ?? 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.centred}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  // One review per reservation, enforced by a unique constraint. Show the
  // existing one rather than letting a second insert fail.
  if (existing) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={theme.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.text }]}>Your review</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView contentContainerStyle={styles.content}>
          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Ionicons
                  key={n}
                  name={n <= existing.rating ? 'star' : 'star-outline'}
                  size={22}
                  color={colors.warning}
                />
              ))}
            </View>
            {!!existing.comment && (
              <Text style={[styles.body, { color: theme.text }]}>{existing.comment}</Text>
            )}
          </View>

          {existing.agent_response ? (
            <View style={[styles.card, { backgroundColor: colors.primaryMuted, borderColor: 'transparent' }]}>
              <Text style={[styles.replyLabel, { color: colors.primaryDark }]}>
                Reply from the BH Assistance
              </Text>
              <Text style={[styles.body, { color: colors.primaryDark }]}>
                {existing.agent_response}
              </Text>
            </View>
          ) : (
            <Text style={[styles.hint, { color: theme.textSecondary }]}>
              The BH Assistance has not replied yet.
            </Text>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Rate your stay</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.listing, { color: theme.textSecondary }]} numberOfLines={1}>
          {listing.title}
        </Text>

        <View style={styles.starsRow}>
          {[1, 2, 3, 4, 5].map((n) => (
            <TouchableOpacity key={n} onPress={() => setRating(n)} activeOpacity={0.7}>
              <Ionicons
                name={n <= rating ? 'star' : 'star-outline'}
                size={38}
                color={colors.warning}
                style={{ marginHorizontal: 4 }}
              />
            </TouchableOpacity>
          ))}
        </View>
        <Text style={[styles.ratingWord, { color: theme.text }]}>
          {rating > 0 ? RATING_WORDS[rating] : 'Tap to rate'}
        </Text>

        {/* The single most useful anti-scam signal we can collect. */}
        <Text style={[styles.label, { color: theme.text }]}>
          Did the house match the listing?
        </Text>
        <View style={styles.matchRow}>
          {[
            { v: true, label: 'Yes, it matched', icon: 'checkmark-circle' as const, tone: colors.success },
            { v: false, label: 'No, it differed', icon: 'alert-circle' as const, tone: colors.error },
          ].map((opt) => {
            const active = matched === opt.v;
            return (
              <TouchableOpacity
                key={String(opt.v)}
                style={[
                  styles.matchBtn,
                  { backgroundColor: active ? opt.tone : theme.card, borderColor: active ? opt.tone : theme.border },
                ]}
                onPress={() => setMatched(opt.v)}
                activeOpacity={0.85}
              >
                <Ionicons name={opt.icon} size={17} color={active ? colors.white : opt.tone} />
                <Text style={[styles.matchText, { color: active ? colors.white : theme.text }]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.label, { color: theme.text }]}>Tell other students (optional)</Text>
        <TextInput
          style={[
            styles.input,
            { backgroundColor: theme.card, borderColor: theme.border, color: theme.text },
          ]}
          placeholder="How was the room, the landlord, getting there?"
          placeholderTextColor={theme.placeholderText}
          value={comment}
          onChangeText={setComment}
          multiline
          numberOfLines={5}
          maxLength={600}
          textAlignVertical="top"
        />
        <Text style={[styles.counter, { color: theme.textSecondary }]}>{comment.length}/600</Text>
      </ScrollView>

      <View style={[styles.footer, { backgroundColor: theme.card, borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.cta, (saving || rating === 0) && { opacity: 0.6 }]}
          onPress={save}
          disabled={saving || rating === 0}
          activeOpacity={0.9}
        >
          <Text style={styles.ctaText}>{saving ? 'Saving…' : 'Submit review'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  centred: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: typography.base, fontWeight: typography.bold },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  listing: { fontSize: typography.sm, textAlign: 'center' },
  starsRow: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.lg },
  ratingWord: {
    textAlign: 'center',
    fontSize: typography.base,
    fontWeight: typography.bold,
    marginTop: spacing.sm,
    marginBottom: spacing.xl,
  },
  label: { fontSize: typography.sm, fontWeight: typography.bold, marginBottom: spacing.sm },
  matchRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.xl },
  matchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
  },
  matchText: { fontSize: typography.xs, fontWeight: typography.bold },
  input: {
    minHeight: 120,
    borderRadius: 14,
    borderWidth: 1,
    padding: spacing.md,
    fontSize: typography.sm,
  },
  counter: { fontSize: typography.xs, textAlign: 'right', marginTop: 4 },
  card: { borderRadius: 16, borderWidth: 1, padding: spacing.md, marginBottom: spacing.md },
  body: { fontSize: typography.sm, lineHeight: 20, marginTop: spacing.sm },
  replyLabel: { fontSize: typography.xs, fontWeight: typography.bold },
  hint: { fontSize: typography.sm, textAlign: 'center' },
  footer: { padding: spacing.lg, borderTopWidth: 1 },
  cta: { backgroundColor: colors.primary, borderRadius: 999, paddingVertical: 16, alignItems: 'center' },
  ctaText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
});
