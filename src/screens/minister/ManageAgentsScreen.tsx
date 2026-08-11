import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../context/ThemeContext';
import { AdBanner } from '../../components/AdBanner';
import { colors, typography, spacing } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { listAgents } from '../../services/agentAdminService';
import { User } from '../../types';

export const ManageAgentsScreen = ({ navigation }: any) => {
  const { theme, isDarkMode } = useTheme();
  const [agents, setAgents] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetch = useCallback(async () => {
    try {
      setAgents(await listAgents());
    } catch (error) {
      console.error('Error listing agents:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetch();
  }, [fetch]);

  useFocusEffect(
    useCallback(() => {
      fetch();
    }, [fetch])
  );

  const filtered = agents.filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.full_name?.toLowerCase().includes(q) ||
      a.email?.toLowerCase().includes(q) ||
      a.university?.toLowerCase().includes(q)
    );
  });

  const renderItem = ({ item }: { item: User }) => (
    <TouchableOpacity
      style={[styles.card, { backgroundColor: theme.card }]}
      onPress={() => navigation.navigate('AgentDetail', { agentId: item.id })}
      activeOpacity={0.85}
    >
      <View style={styles.avatar}>
        <Ionicons name="person" size={22} color={colors.white} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.name, { color: theme.text }]}>{item.full_name}</Text>
        <Text style={[styles.email, { color: theme.textSecondary }]} numberOfLines={1}>
          {item.email}
        </Text>
        <View style={styles.metaRow}>
          <Ionicons name="school" size={13} color={theme.textSecondary} />
          <Text style={[styles.meta, { color: theme.textSecondary }]}>{item.university}</Text>
          {item.is_active === false && (
            <View style={styles.suspendedBadge}>
              <Text style={styles.suspendedText}>Suspended</Text>
            </View>
          )}
        </View>
      </View>
      <Ionicons name="chevron-forward" size={20} color={theme.textTertiary} />
    </TouchableOpacity>
  );

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Manage BH Assistance</Text>
        <TouchableOpacity onPress={() => navigation.navigate('AddAgent')}>
          <Ionicons name="person-add" size={22} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.searchWrap}>
        <View style={[styles.searchBox, { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray }]}>
          <Ionicons name="search" size={18} color={theme.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search agents"
            placeholderTextColor={colors.gray}
            value={search}
            onChangeText={setSearch}
          />
        </View>
      </View>

      <FlatList
        data={filtered}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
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
              <Ionicons name="people-outline" size={64} color={theme.textTertiary} />
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>No agents yet</Text>
              <TouchableOpacity style={styles.addBtn} onPress={() => navigation.navigate('AddAgent')}>
                <Text style={styles.addBtnText}>Add an agent</Text>
              </TouchableOpacity>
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
  searchWrap: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: typography.base },
  listContent: { padding: spacing.lg, paddingTop: 0 },
  adSection: {
    paddingTop: spacing.xl,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: 16,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.14)',
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: typography.base, fontWeight: typography.bold },
  email: { fontSize: typography.sm, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  meta: { fontSize: typography.xs },
  suspendedBadge: {
    backgroundColor: colors.error,
    borderRadius: 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    marginLeft: spacing.sm,
  },
  suspendedText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold },
  empty: { alignItems: 'center', paddingVertical: spacing['3xl'] },
  emptyText: { fontSize: typography.base, fontWeight: typography.semibold, marginTop: spacing.md },
  addBtn: {
    marginTop: spacing.lg,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: 999,
  },
  addBtnText: { color: colors.white, fontWeight: typography.semibold },
});
