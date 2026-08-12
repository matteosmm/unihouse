import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { colors, typography, spacing } from '../../theme';
import { AdBanner } from '../../components/AdBanner';
import { getMyComplaints } from '../../services/complaintService';
import { Complaint, ComplaintStatus } from '../../types';

const STATUS_COLOR: Record<ComplaintStatus, string> = {
  open: colors.warning,
  in_progress: colors.secondary,
  resolved: colors.success,
  closed: colors.gray,
};

const STATUS_LABEL: Record<ComplaintStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const MyComplaintsScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetch = useCallback(async () => {
    if (!user) return;
    try {
      setComplaints(await getMyComplaints(user.id));
    } catch (error) {
      console.error('Error fetching complaints:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    fetch();
  }, [fetch]);

  useFocusEffect(
    useCallback(() => {
      fetch();
    }, [fetch])
  );

  const renderItem = ({ item }: { item: Complaint }) => (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: theme.card }]}
      onPress={() => navigation.navigate('ComplaintDetail', { complaintId: item.id })}
      activeOpacity={0.85}
    >
      <View style={styles.cardTop}>
        <Text style={[styles.subject, { color: theme.text }]} numberOfLines={1}>
          {item.subject}
        </Text>
        <View style={[styles.statusBadge, { backgroundColor: STATUS_COLOR[item.status] }]}>
          <Text style={styles.statusText}>{STATUS_LABEL[item.status]}</Text>
        </View>
      </View>
      <Text style={[styles.desc, { color: theme.textSecondary }]} numberOfLines={2}>
        {item.description}
      </Text>
      <Text style={[styles.date, { color: theme.textTertiary }]}>
        {item.category} · {new Date(item.created_at).toLocaleDateString()}
      </Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>My Complaints</Text>
        <TouchableOpacity onPress={() => navigation.navigate('SubmitComplaint')}>
          <Ionicons name="add-circle" size={26} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <FlatList
        data={complaints}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListFooterComponent={
          complaints.length ? (
            <View style={styles.adBannerContainer}>
              <AdBanner showLabel={false} />
            </View>
          ) : null
        }
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetch();
            }}
          />
        }
        ListEmptyComponent={
          !loading ? (
            <View style={styles.empty}>
              <Ionicons name="document-text-outline" size={64} color={theme.textTertiary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                You haven't filed any complaints
              </Text>
              <TouchableOpacity
                style={styles.newBtn}
                onPress={() => navigation.navigate('SubmitComplaint')}
              >
                <Text style={styles.newBtnText}>File a complaint</Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  adBannerContainer: { marginTop: spacing.lg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  listContent: { padding: spacing.lg },
  card: {
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.14)',
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  subject: { flex: 1, fontSize: typography.base, fontWeight: typography.bold },
  statusBadge: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: 999 },
  statusText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold },
  desc: { fontSize: typography.sm, marginTop: spacing.sm },
  date: { fontSize: typography.xs, marginTop: spacing.sm },
  empty: { alignItems: 'center', paddingVertical: spacing['3xl'] },
  emptyText: { fontSize: typography.base, fontWeight: typography.semibold, marginTop: spacing.md, textAlign: 'center' },
  newBtn: {
    marginTop: spacing.lg,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: 999,
  },
  newBtnText: { color: colors.white, fontWeight: typography.semibold },
});
