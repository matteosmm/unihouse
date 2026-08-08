import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../../context/ThemeContext';
import { colors, spacing, typography } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { LoadingState, EmptyState } from '../../components/LoadingState';
import {
  UnansweredReservation,
  listUnansweredReservations,
  openStaffChatWithAgent,
  runEscalationSweep,
} from '../../services/agentResponseService';

/**
 * Paid reservations the BH Assistance has not answered.
 *
 * A student who has paid K250 and heard nothing is the worst state the app can
 * be in, and until this screen existed nobody found out until they complained.
 * Everything here is two hours or more past payment with no reply from the
 * assistance in the listing chat.
 */
export const AdminUnansweredScreen = ({ navigation }: any) => {
  const { theme, isDarkMode } = useTheme();
  const [rows, setRows] = useState<UnansweredReservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      // Sweep first, so the list is current rather than up to an hour stale.
      // It only ever alerts on genuinely overdue rows and marks each one, so
      // calling it here cannot double-notify.
      try {
        await runEscalationSweep();
      } catch {
        // Not deployed yet, or no permission. The read below still works.
      }
      setRows(await listUnansweredReservations());
    } catch (error: any) {
      console.error('Error loading unanswered reservations:', error);
      Alert.alert('Could not load', error?.message ?? 'Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const messageAgent = async (row: UnansweredReservation) => {
    if (!row.agent_id) {
      Alert.alert('No assistance', 'This listing has no BH Assistance attached to it.');
      return;
    }
    setOpening(row.reservation_id);
    try {
      const chatId = await openStaffChatWithAgent(row.agent_id, row.listing_id);
      navigation.navigate('Chat', { chatId });
    } catch (error: any) {
      Alert.alert('Could not open chat', error?.message ?? 'Please try again.');
    } finally {
      setOpening(null);
    }
  };

  const callAgent = (phone?: string | null) => {
    if (!phone) {
      Alert.alert('No number', 'This BH Assistance has not published a contact number.');
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() =>
      Alert.alert('Cannot call', `Dial ${phone} manually.`)
    );
  };

  const renderItem = ({ item }: { item: UnansweredReservation }) => {
    const hours = Math.floor(item.hours_waiting);
    // Anything past half a day has stopped being a missed notification.
    const severe = item.hours_waiting >= 12;

    return (
      <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={styles.cardTop}>
          <Text style={[styles.listing, { color: theme.text }]} numberOfLines={1}>
            {item.listing_title}
          </Text>
          <View
            style={[
              styles.waitPill,
              { backgroundColor: severe ? '#FEE2E2' : '#FEF3C7' },
            ]}
          >
            <Ionicons
              name="time-outline"
              size={12}
              color={severe ? '#B91C1C' : '#B45309'}
            />
            <Text style={[styles.waitText, { color: severe ? '#B91C1C' : '#B45309' }]}>
              {hours < 1 ? 'over 2h' : `${hours}h waiting`}
            </Text>
          </View>
        </View>

        <View style={styles.row}>
          <Ionicons name="person-outline" size={15} color={theme.textSecondary} />
          <Text style={[styles.rowText, { color: theme.textSecondary }]} numberOfLines={1}>
            {item.student_name ?? 'Student'} paid and is waiting
          </Text>
        </View>

        <View style={styles.row}>
          <Ionicons name="briefcase-outline" size={15} color={theme.textSecondary} />
          <Text style={[styles.rowText, { color: theme.textSecondary }]} numberOfLines={1}>
            {item.agent_name ?? 'No BH Assistance'}
            {item.agent_phone ? ` · ${item.agent_phone}` : ''}
          </Text>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.action, styles.actionGhost, { borderColor: theme.border }]}
            onPress={() => callAgent(item.agent_phone)}
          >
            <Ionicons name="call-outline" size={16} color={theme.text} />
            <Text style={[styles.actionText, { color: theme.text }]}>Call</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.action, styles.actionSolid]}
            onPress={() => messageAgent(item)}
            disabled={opening === item.reservation_id}
          >
            <Ionicons name="chatbubble-outline" size={16} color={colors.white} />
            <Text style={[styles.actionText, { color: colors.white }]}>
              {opening === item.reservation_id ? 'Opening…' : 'Message'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />

      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={10}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Awaiting a reply</Text>
        <View style={{ width: 24 }} />
      </View>

      {loading ? (
        <LoadingState shape="list" count={5} style={styles.skeleton} />
      ) : (
        <FlatList
          data={rows}
          renderItem={renderItem}
          keyExtractor={(item) => item.reservation_id}
          contentContainerStyle={rows.length === 0 ? styles.emptyList : styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void load();
              }}
              colors={[colors.primary]}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="checkmark-done-outline"
              title="Everyone has replied"
              body="No student who has paid is waiting more than two hours for their BH Assistance."
            />
          }
        />
      )}
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: typography.base, fontWeight: typography.bold },
  skeleton: { flex: 1, padding: spacing.lg },
  list: { padding: spacing.lg },
  emptyList: { flexGrow: 1 },

  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  listing: { flex: 1, fontSize: typography.base, fontWeight: typography.bold },
  waitPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  waitText: { fontSize: typography.xs, fontWeight: typography.bold },

  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowText: { flex: 1, fontSize: typography.sm },

  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
  },
  actionGhost: { borderWidth: 1 },
  actionSolid: { backgroundColor: colors.primary },
  actionText: { fontSize: typography.sm, fontWeight: typography.bold },
});

export default AdminUnansweredScreen;
