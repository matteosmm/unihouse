import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { colors, spacing, typography } from '../../theme';

interface HeaderProps {
  onBack: () => void;
}

interface SectionProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  badge?: string;
  children: React.ReactNode;
}

export const ListingFormHeader = ({ onBack }: HeaderProps) => {
  const { theme } = useTheme();

  return (
    <View style={styles.header}>
      <TouchableOpacity
        style={[styles.backButton, { backgroundColor: colors.primaryMuted }]}
        onPress={onBack}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <Ionicons name="arrow-back" size={24} color={colors.primaryDark} />
      </TouchableOpacity>
      <View style={styles.headerCopy}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Add Listing</Text>
        <Text style={[styles.headerSubtitle, { color: theme.textSecondary }]} numberOfLines={1}>
          List your property and reach more students
        </Text>
      </View>
      <View style={styles.houseMark}>
        <View style={styles.houseHalo} />
        <Ionicons name="home" size={29} color={colors.primary} />
      </View>
    </View>
  );
};

export const ListingInfoBanner = () => {
  const { theme } = useTheme();
  const [visible, setVisible] = useState(true);
  if (!visible) return null;

  return (
    <View style={[styles.infoBanner, { borderColor: theme.border }]}>
      <View style={styles.infoIcon}>
        <Ionicons name="information" size={21} color={colors.white} />
      </View>
      <View style={styles.infoCopy}>
        <Text style={[styles.infoTitle, { color: theme.text }]}>
          Create a complete listing with clear details and quality photos to improve student trust.
        </Text>
        <Text style={[styles.infoSubtitle, { color: theme.linkColor }]}>Listings with photos get more student attention.</Text>
      </View>
      <TouchableOpacity
        style={styles.dismissButton}
        onPress={() => setVisible(false)}
        accessibilityRole="button"
        accessibilityLabel="Dismiss listing advice"
      >
        <Ionicons name="close" size={20} color={theme.textSecondary} />
      </TouchableOpacity>
    </View>
  );
};

export const ListingSectionCard = ({ icon, title, subtitle, badge, children }: SectionProps) => {
  const { theme } = useTheme();

  return (
    <View style={[styles.sectionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.sectionHeader}>
        <View style={styles.sectionIcon}>
          <Ionicons name={icon} size={22} color={colors.primary} />
        </View>
        <View style={styles.sectionCopy}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
          <Text style={[styles.sectionSubtitle, { color: theme.textSecondary }]}>{subtitle}</Text>
        </View>
        {badge ? (
          <View style={styles.sectionBadge}>
            <Ionicons name="camera" size={14} color={colors.primary} />
            <Text style={[styles.sectionBadgeText, { color: theme.linkColor }]}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    minHeight: 94,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  backButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: typography['2xl'], fontWeight: typography.bold },
  headerSubtitle: { fontSize: typography.xs, marginTop: 3, textAlign: 'center' },
  houseMark: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  houseHalo: {
    position: 'absolute',
    width: 46,
    height: 34,
    borderRadius: 18,
    backgroundColor: colors.accentSoft,
    transform: [{ rotate: '-8deg' }],
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 22,
    borderWidth: 1,
    backgroundColor: colors.primarySoft,
  },
  infoIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCopy: { flex: 1 },
  infoTitle: { fontSize: typography.sm, lineHeight: 20, fontWeight: typography.semibold },
  infoSubtitle: { color: colors.secondary, fontSize: typography.xs, lineHeight: 17, marginTop: 4 },
  dismissButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  sectionCard: {
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: spacing.md,
    boxShadow: '0 8px 22px rgba(15, 42, 36, 0.07)',
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sectionIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCopy: { flex: 1 },
  sectionTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  sectionSubtitle: { fontSize: typography.xs, lineHeight: 17, marginTop: 2 },
  sectionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    backgroundColor: colors.primaryMuted,
  },
  sectionBadgeText: { color: colors.primary, fontSize: 10, fontWeight: typography.semibold },
  sectionBody: { marginTop: spacing.lg },
});
