import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../config/supabase';
import { colors, typography, spacing } from '../theme';

// Bump the version suffix if you ever want the popup to show again for everyone.
const SEEN_KEY_PREFIX = 'seen_minister_welcome_v1_';

const isCopperbelt = (university?: string) =>
  !!university && university.toUpperCase().startsWith('CBU');

interface MinisterInfo {
  full_name: string;
  avatar_url: string;
}

/**
 * One-time welcome shown to Copperbelt University (CBU) students introducing the
 * off-campus minister who offers them special assistance. Displays the
 * minister's profile image and only ever appears ONCE per student.
 */
export const MinisterWelcomeModal: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [minister, setMinister] = useState<MinisterInfo | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const maybeShow = async () => {
      if (!user || user.role !== 'student' || !isCopperbelt(user.university)) return;

      try {
        const seen = await AsyncStorage.getItem(`${SEEN_KEY_PREFIX}${user.id}`);
        if (seen) return;

        // Find the off-campus minister that has a profile image.
        const { data } = await supabase
          .from('users')
          .select('full_name, avatar_url')
          .eq('role', 'minister')
          .not('avatar_url', 'is', null)
          .order('created_at', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (cancelled) return;
        if (data?.avatar_url) {
          setMinister({ full_name: data.full_name, avatar_url: data.avatar_url });
          setVisible(true);
        }
      } catch (error) {
        console.warn('Minister welcome check failed:', error);
      }
    };

    maybeShow();
    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.role, user?.university]);

  const dismiss = async () => {
    if (user) {
      try {
        await AsyncStorage.setItem(`${SEEN_KEY_PREFIX}${user.id}`, 'true');
      } catch {
        // ignore
      }
    }
    setVisible(false);
  };

  if (!minister) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={dismiss}>
      <View style={styles.overlay}>
        <View style={[styles.card, { backgroundColor: theme.card }]}>
          <View style={styles.imageRing}>
            <Image source={{ uri: minister.avatar_url }} style={styles.image} />
          </View>

          <View style={styles.badge}>
            <Ionicons name="ribbon" size={14} color={colors.white} />
            <Text style={styles.badgeText}>Special Assistance</Text>
          </View>

          <Text style={[styles.title, { color: theme.text }]}>
            Special assistance from the Off-Campus Minister
          </Text>
          <Text style={[styles.name, { color: theme.linkColor }]}>{minister.full_name}</Text>
          <Text style={[styles.body, { color: theme.textSecondary }]}>
            As a Copperbelt University student, you have direct support from the off-campus
            minister. Raise any accommodation issue as a complaint and it will be handled personally.
          </Text>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={async () => {
              await dismiss();
              navigation?.navigate?.('SubmitComplaint');
            }}
          >
            <Ionicons name="chatbox-ellipses" size={18} color={colors.white} />
            <Text style={styles.primaryBtnText}>Raise a complaint</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.secondaryBtn} onPress={dismiss}>
            <Text style={[styles.secondaryBtnText, { color: theme.textSecondary }]}>Got it</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  card: {
    width: '100%',
    borderRadius: 24,
    padding: spacing.xl,
    alignItems: 'center',
  },
  imageRing: {
    width: 108,
    height: 108,
    borderRadius: 54,
    borderWidth: 3,
    borderColor: colors.primary,
    padding: 3,
    marginTop: -spacing['2xl'] - spacing.md,
    backgroundColor: colors.white,
  },
  image: { width: '100%', height: '100%', borderRadius: 52 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.secondary,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: 999,
    marginTop: spacing.md,
  },
  badgeText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold },
  title: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  name: { fontSize: typography.base, fontWeight: typography.semibold, marginTop: spacing.xs },
  body: {
    fontSize: typography.sm,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: spacing.md,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingVertical: 14,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.lg,
    alignSelf: 'stretch',
  },
  primaryBtnText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  secondaryBtn: { paddingVertical: spacing.md, marginTop: spacing.xs },
  secondaryBtnText: { fontSize: typography.sm, fontWeight: typography.semibold },
});
