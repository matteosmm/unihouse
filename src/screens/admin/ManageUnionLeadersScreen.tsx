import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  Switch,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../context/ThemeContext';
import { colors, typography, spacing } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import {
  listMinisters,
  updateStaffProfile,
  deleteStaffAccount,
} from '../../services/agentAdminService';
import { User } from '../../types';

/**
 * Admin-only roster of union leaders (ministers), with the two operations the
 * "Add Union Leader" flow left missing: correcting a profile, and removing
 * someone who no longer holds the role.
 *
 * Editing is an ordinary profile update. Deleting is permanent and takes the
 * login with it, so it is behind a typed confirmation rather than a single
 * "Are you sure?" - an accidental tap here cannot be undone from the app.
 */
export const ManageUnionLeadersScreen = ({ navigation }: any) => {
  const { theme, isDarkMode } = useTheme();
  const [leaders, setLeaders] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [editing, setEditing] = useState<User | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [university, setUniversity] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<User | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deletingBusy, setDeletingBusy] = useState(false);

  const fetch = useCallback(async () => {
    try {
      setLeaders(await listMinisters());
    } catch (error) {
      console.error('Error listing union leaders:', error);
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

  const filtered = leaders.filter((leader) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      leader.full_name?.toLowerCase().includes(q) ||
      leader.email?.toLowerCase().includes(q) ||
      leader.university?.toLowerCase().includes(q)
    );
  });

  const openEditor = (leader: User) => {
    setEditing(leader);
    setFullName(leader.full_name ?? '');
    setPhone(leader.phone ?? '');
    setUniversity(leader.university ?? '');
    setIsActive(leader.is_active !== false);
  };

  const saveEdits = async () => {
    if (!editing) return;

    if (!fullName.trim()) {
      Alert.alert('Name required', 'A union leader needs a name students can recognise.');
      return;
    }

    setSaving(true);
    try {
      await updateStaffProfile(editing.id, {
        fullName,
        phone,
        university,
        isActive,
      });

      // Patch in place rather than refetching: the list is already correct
      // everywhere else, and this keeps the scroll position.
      setLeaders((prev) =>
        prev.map((leader) =>
          leader.id === editing.id
            ? {
                ...leader,
                full_name: fullName.trim(),
                phone: phone.trim() || null,
                university: university.trim(),
                is_active: isActive,
              }
            : leader
        ) as User[]
      );
      setEditing(null);
    } catch (error: any) {
      Alert.alert('Could not save', error?.message ?? 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;

    setDeletingBusy(true);
    try {
      await deleteStaffAccount(deleting.id);
      setLeaders((prev) => prev.filter((leader) => leader.id !== deleting.id));
      setDeleting(null);
      setDeleteConfirm('');
    } catch (error: any) {
      Alert.alert('Could not delete', error?.message ?? 'Please try again.');
    } finally {
      setDeletingBusy(false);
    }
  };

  const renderItem = ({ item }: { item: User }) => (
    <View style={[styles.card, { backgroundColor: theme.card }]}>
      <View style={styles.cardTop}>
        <View style={styles.avatar}>
          <Ionicons name="shield-checkmark" size={22} color={colors.white} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: theme.text }]}>{item.full_name}</Text>
          <Text style={[styles.email, { color: theme.textSecondary }]} numberOfLines={1}>
            {item.email}
          </Text>
          <View style={styles.metaRow}>
            <Ionicons name="school" size={13} color={theme.textSecondary} />
            <Text style={[styles.meta, { color: theme.textSecondary }]} numberOfLines={1}>
              {item.university || 'No university set'}
            </Text>
            {item.is_active === false && (
              <View style={styles.suspendedBadge}>
                <Text style={styles.suspendedText}>Suspended</Text>
              </View>
            )}
          </View>
          {!!item.phone && (
            <View style={styles.metaRow}>
              <Ionicons name="call" size={13} color={theme.textSecondary} />
              <Text style={[styles.meta, { color: theme.textSecondary }]}>{item.phone}</Text>
            </View>
          )}
        </View>
      </View>

      <View style={[styles.actions, { borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={styles.action}
          onPress={() => openEditor(item)}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${item.full_name}`}
        >
          <Ionicons name="create-outline" size={17} color={colors.primary} />
          <Text style={[styles.actionText, { color: colors.primary }]}>Edit</Text>
        </TouchableOpacity>

        <View style={[styles.actionDivider, { backgroundColor: theme.border }]} />

        <TouchableOpacity
          style={styles.action}
          onPress={() => {
            setDeleting(item);
            setDeleteConfirm('');
          }}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${item.full_name}`}
        >
          <Ionicons name="trash-outline" size={17} color={colors.error} />
          <Text style={[styles.actionText, { color: colors.error }]}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View
        style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}
      >
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Union Leaders</Text>
        <TouchableOpacity onPress={() => navigation.navigate('AddMinister')}>
          <Ionicons name="person-add" size={22} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.searchWrap}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: isDarkMode ? theme.inputBackground : colors.backgroundGray },
          ]}
        >
          <Ionicons name="search" size={18} color={theme.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search union leaders"
            placeholderTextColor={theme.placeholderText}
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
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                No union leaders yet
              </Text>
              <TouchableOpacity
                style={styles.addBtn}
                onPress={() => navigation.navigate('AddMinister')}
              >
                <Text style={styles.addBtnText}>Add a union leader</Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
      />

      {/* Edit */}
      <Modal visible={!!editing} transparent animationType="slide" onRequestClose={() => setEditing(null)}>
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.sheet, { backgroundColor: theme.card }]}>
            <View style={styles.sheetHandle} />
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Edit union leader</Text>
            <Text style={[styles.sheetSub, { color: theme.textSecondary }]}>
              {editing?.email}
            </Text>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={[styles.label, { color: theme.textSecondary }]}>Full name</Text>
              <TextInput
                style={[styles.input, { color: theme.text, borderColor: theme.border }]}
                value={fullName}
                onChangeText={setFullName}
                placeholder="Full name"
                placeholderTextColor={theme.placeholderText}
              />

              <Text style={[styles.label, { color: theme.textSecondary }]}>Phone</Text>
              <TextInput
                style={[styles.input, { color: theme.text, borderColor: theme.border }]}
                value={phone}
                onChangeText={setPhone}
                placeholder="09xx xxx xxx"
                placeholderTextColor={theme.placeholderText}
                keyboardType="phone-pad"
              />

              <Text style={[styles.label, { color: theme.textSecondary }]}>University</Text>
              <TextInput
                style={[styles.input, { color: theme.text, borderColor: theme.border }]}
                value={university}
                onChangeText={setUniversity}
                placeholder="University"
                placeholderTextColor={theme.placeholderText}
              />

              <View style={[styles.switchRow, { borderColor: theme.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.switchLabel, { color: theme.text }]}>Account active</Text>
                  <Text style={[styles.switchHint, { color: theme.textSecondary }]}>
                    Suspending blocks sign-in without deleting anything.
                  </Text>
                </View>
                <Switch value={isActive} onValueChange={setIsActive} />
              </View>

              {/* Email is the login identity and lives in auth.users, which the
                  app cannot change - saying so beats a field that silently
                  does nothing. */}
              <Text style={[styles.note, { color: theme.textTertiary }]}>
                Email addresses cannot be changed here. The union leader can update theirs from
                their own profile.
              </Text>
            </ScrollView>

            <View style={styles.sheetActions}>
              <TouchableOpacity
                style={[styles.ghostBtn, { borderColor: theme.border }]}
                onPress={() => setEditing(null)}
                disabled={saving}
              >
                <Text style={[styles.ghostBtnText, { color: theme.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.solidBtn} onPress={saveEdits} disabled={saving}>
                {saving ? (
                  <ActivityIndicator color={colors.white} size="small" />
                ) : (
                  <Text style={styles.solidBtnText}>Save changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Delete */}
      <Modal
        visible={!!deleting}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleting(null)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={[styles.dialog, { backgroundColor: theme.card }]}>
            <View style={styles.dangerIcon}>
              <Ionicons name="warning" size={26} color={colors.error} />
            </View>
            <Text style={[styles.dialogTitle, { color: theme.text }]}>
              Delete {deleting?.full_name}?
            </Text>
            <Text style={[styles.dialogBody, { color: theme.textSecondary }]}>
              This removes their login permanently. Any listings they uploaded are handed to you
              rather than deleted. This cannot be undone.
            </Text>

            <Text style={[styles.label, { color: theme.textSecondary }]}>
              Type DELETE to confirm
            </Text>
            <TextInput
              style={[styles.input, { color: theme.text, borderColor: theme.border }]}
              value={deleteConfirm}
              onChangeText={setDeleteConfirm}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="DELETE"
              placeholderTextColor={theme.placeholderText}
            />

            <View style={styles.sheetActions}>
              <TouchableOpacity
                style={[styles.ghostBtn, { borderColor: theme.border }]}
                onPress={() => setDeleting(null)}
                disabled={deletingBusy}
              >
                <Text style={[styles.ghostBtnText, { color: theme.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.dangerBtn,
                  deleteConfirm.trim().toUpperCase() !== 'DELETE' && styles.dangerBtnDisabled,
                ]}
                onPress={confirmDelete}
                disabled={deletingBusy || deleteConfirm.trim().toUpperCase() !== 'DELETE'}
              >
                {deletingBusy ? (
                  <ActivityIndicator color={colors.white} size="small" />
                ) : (
                  <Text style={styles.solidBtnText}>Delete account</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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

  card: {
    borderRadius: 16,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.14)',
    overflow: 'hidden',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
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
  meta: { fontSize: typography.xs, flexShrink: 1 },
  suspendedBadge: {
    backgroundColor: colors.error,
    borderRadius: 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: 1,
    marginLeft: spacing.sm,
  },
  suspendedText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold },

  actions: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1 },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: spacing.md,
  },
  actionDivider: { width: 1, height: '60%' },
  actionText: { fontSize: typography.sm, fontWeight: typography.semibold },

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

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: spacing.lg,
    maxHeight: '88%',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(148,163,184,0.4)',
    marginBottom: spacing.md,
  },
  sheetTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  sheetSub: { fontSize: typography.sm, marginTop: 2, marginBottom: spacing.md },
  label: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: spacing.md,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: spacing.md,
    height: 46,
    fontSize: typography.base,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  switchLabel: { fontSize: typography.base, fontWeight: typography.semibold },
  switchHint: { fontSize: typography.xs, marginTop: 2 },
  note: { fontSize: typography.xs, marginTop: spacing.md, lineHeight: 17 },

  sheetActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  ghostBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
  },
  ghostBtnText: { fontSize: typography.base, fontWeight: typography.semibold },
  solidBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
  },
  solidBtnText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },

  dialog: {
    margin: spacing.lg,
    borderRadius: 24,
    padding: spacing.lg,
    alignSelf: 'center',
    width: '90%',
  },
  dangerIcon: {
    alignSelf: 'center',
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(239,68,68,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  dialogTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    textAlign: 'center',
  },
  dialogBody: {
    fontSize: typography.sm,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: spacing.sm,
  },
  dangerBtn: {
    flex: 1,
    backgroundColor: colors.error,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
  },
  dangerBtnDisabled: { opacity: 0.45 },
});

export default ManageUnionLeadersScreen;
