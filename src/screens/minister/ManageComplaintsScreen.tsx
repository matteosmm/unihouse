import React, { useEffect, useState, useCallback } from 'react';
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
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../context/ThemeContext';
import { AdBanner } from '../../components/AdBanner';
import { colors, typography, spacing } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { getAllComplaints } from '../../services/complaintService';
import { Complaint, ComplaintStatus } from '../../types';

type FilterValue = ComplaintStatus | 'all';

const FILTERS: { label: string; value: FilterValue }[] = [
  { label: 'All', value: 'all' },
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

const STATUS_LABEL: Record<ComplaintStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const ManageComplaintsScreen = ({ navigation }: any) => {
  const { theme, isDarkMode } = useTheme();
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [filter, setFilter] = useState<FilterValue>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchComplaints = useCallback(async () => {
    try {
      const data = await getAllComplaints(filter);
      setComplaints(data);
    } catch (error) {
      console.error('Error fetching complaints:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter]);

  useEffect(() => {
    fetchComplaints();
  }, [fetchComplaints]);

  // Refresh when returning from the detail screen (status may have changed).
  useFocusEffect(
    useCallback(() => {
      fetchComplaints();
    }, [fetchComplaints])
  );

  const renderItem = ({ item }: { item: Complaint }) => (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: theme.card }]}
      onPress={() => navigation.navigate('ComplaintDetail', { complaintId: item.id })}
      activeOpacity={0.85}
    >
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.subject, { color: theme.text }]} numberOfLines={1}>
            {item.subject}
          </Text>
          <Text style={[styles.student, { color: theme.textSecondary }]} numberOfLines={1}>
            {item.student?.full_name ?? 'Student'} · {item.category}
          </Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: STATUS_COLOR[item.status] }]}>
          <Text style={styles.statusText}>{STATUS_LABEL[item.status]}</Text>
        </View>
      </View>
      <Text style={[styles.desc, { color: theme.textSecondary }]} numberOfLines={2}>
        {item.description}
      </Text>
      <View style={styles.cardFooter}>
        {item.priority === 'high' && (
          <View style={styles.priorityPill}>
            <Ionicons name="flame" size={12} color={colors.error} />
            <Text style={styles.priorityText}>High priority</Text>
          </View>
        )}
        <Text style={[styles.date, { color: theme.textTertiary }]}>
          {new Date(item.created_at).toLocaleDateString()}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Complaints</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.filterRow}>
        <FlatList
          horizontal
          data={FILTERS}
          keyExtractor={(f) => f.value}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.filterChip,
                { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray },
                filter === item.value && { backgroundColor: colors.primary },
              ]}
              onPress={() => setFilter(item.value)}
            >
              <Text
                style={[
                  styles.filterChipText,
                  { color: theme.textSecondary },
                  filter === item.value && { color: colors.white },
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          )}
        />
      </View>

      <FlatList
        data={complaints}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchComplaints();
            }}
          />
        }
        ListEmptyComponent={
          !loading ? (
            <View style={styles.empty}>
              <Ionicons name="checkmark-done-circle-outline" size={64} color={theme.textTertiary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                No complaints here
              </Text>
            </View>
          ) : null
        }
        ListFooterComponent={
          <View style={styles.adSection}>
            <AdBanner showLabel={false} />
          </View>
        }
      />
    </AdminScreenLayout>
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
  filterRow: { paddingVertical: spacing.md },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 999,
  },
  filterChipText: { fontSize: typography.sm, fontWeight: typography.semibold },
  listContent: { padding: spacing.lg, paddingTop: 0 },
  adSection: {
    paddingTop: spacing.xl,
  },
  card: {
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.14)',
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  subject: { fontSize: typography.base, fontWeight: typography.bold },
  student: { fontSize: typography.xs, marginTop: 2 },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold },
  desc: { fontSize: typography.sm, marginTop: spacing.sm },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  priorityPill: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  priorityText: { fontSize: typography.xs, color: colors.error, fontWeight: typography.semibold },
  date: { fontSize: typography.xs, marginLeft: 'auto' },
  empty: { alignItems: 'center', paddingVertical: spacing['3xl'] },
  emptyText: { fontSize: typography.base, fontWeight: typography.semibold, marginTop: spacing.md },
});
