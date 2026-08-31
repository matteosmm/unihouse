import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { borderRadius, colors, gradients, spacing, typography } from '../theme';

const MINIMIZED_STORAGE_KEY = 'unihouse_assistant_fab_minimized_v1';

interface AssistantFloatingButtonProps {
  onPress: () => void;
  bottom?: number;
  side?: 'left' | 'right';
}

/**
 * A dashboard-level entry point to the UniHouse guide.
 *
 * The close control collapses the labelled pill into a small icon instead of
 * removing it completely, so users can clear their dashboard without losing
 * the assistant. The preference is shared across role dashboards on the same
 * device.
 */
export const AssistantFloatingButton = ({
  onPress,
  bottom,
  side = 'right',
}: AssistantFloatingButtonProps) => {
  const insets = useSafeAreaInsets();
  const [isMinimized, setIsMinimized] = useState(false);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(MINIMIZED_STORAGE_KEY)
      .then((value) => {
        if (mounted) setIsMinimized(value === 'true');
      })
      .catch(() => undefined)
      .finally(() => {
        if (mounted) setIsReady(true);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const minimize = () => {
    setIsMinimized(true);
    void AsyncStorage.setItem(MINIMIZED_STORAGE_KEY, 'true');
  };

  if (!isReady) return null;

  const edgeStyle = side === 'left' ? { left: spacing.lg } : { right: spacing.lg };
  const bottomOffset = bottom ?? Math.max(insets.bottom, spacing.md) + spacing.md;

  if (isMinimized) {
    return (
      <TouchableOpacity
        style={[styles.minimizedButton, edgeStyle, { bottom: bottomOffset }]}
        onPress={onPress}
        activeOpacity={0.86}
        accessibilityRole="button"
        accessibilityLabel="Open UniHouse Assistant"
        accessibilityHint="Ask for help navigating UniHouse"
      >
        <LinearGradient colors={gradients.primary} style={styles.minimizedGradient}>
          <Ionicons name="sparkles" size={21} color={colors.white} />
        </LinearGradient>
      </TouchableOpacity>
    );
  }

  return (
    <View style={[styles.expandedWrap, edgeStyle, { bottom: bottomOffset }]} pointerEvents="box-none">
      <TouchableOpacity
        style={styles.expandedButton}
        onPress={onPress}
        activeOpacity={0.88}
        accessibilityRole="button"
        accessibilityLabel="Ask UniHouse Assistant"
        accessibilityHint="Ask how to find or use anything in UniHouse"
      >
        <LinearGradient colors={gradients.primary} style={styles.expandedGradient}>
          <View style={styles.iconBubble}>
            <Ionicons name="sparkles" size={19} color={colors.primary} />
          </View>
          <View style={styles.labelWrap}>
            <Text style={styles.eyebrow}>NEED HELP?</Text>
            <Text style={styles.label}>Ask Uni</Text>
          </View>
          <Ionicons name="arrow-forward" size={18} color={colors.white} />
        </LinearGradient>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.minimizeButton}
        onPress={minimize}
        activeOpacity={0.82}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel="Minimize assistant button"
      >
        <Ionicons name="close" size={14} color={colors.primary} />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  expandedWrap: {
    position: 'absolute',
    zIndex: 50,
  },
  expandedButton: {
    width: 154,
    height: 58,
    borderRadius: borderRadius.full,
    overflow: 'hidden',
    borderCurve: 'continuous',
    boxShadow: '0 10px 26px rgba(15, 118, 110, 0.28)',
  },
  expandedGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    gap: spacing.sm,
  },
  iconBubble: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  labelWrap: {
    flex: 1,
  },
  eyebrow: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 8,
    fontWeight: typography.bold,
    letterSpacing: 0.8,
  },
  label: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.bold,
    marginTop: 1,
  },
  minimizeButton: {
    position: 'absolute',
    top: -8,
    right: -6,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.18)',
    boxShadow: '0 4px 12px rgba(15, 42, 36, 0.18)',
  },
  minimizedButton: {
    position: 'absolute',
    zIndex: 50,
    width: 46,
    height: 46,
    borderRadius: 23,
    overflow: 'hidden',
    borderCurve: 'continuous',
    boxShadow: '0 8px 20px rgba(15, 118, 110, 0.24)',
  },
  minimizedGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
