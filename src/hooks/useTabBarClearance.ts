import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '../theme';

/** Height of the floating tab bar pill (see styles.tabBarContainer minHeight). */
const TAB_BAR_HEIGHT = 65;

/**
 * Bottom padding a scrolling tab screen needs so its last item is not hidden
 * behind the floating tab bar.
 *
 * The tab bars are absolutely positioned and sized as
 * `TAB_BAR_HEIGHT + insets.bottom`, so a hardcoded value (every screen used
 * 100) under-clips on any device with a tall gesture bar or three-button
 * navigation, where insets.bottom can reach ~48. Computing it keeps the last
 * card reachable on every device.
 */
export const useTabBarClearance = (extra: number = spacing.lg): number => {
  const insets = useSafeAreaInsets();
  const barBottom = insets.bottom > 0 ? insets.bottom : spacing.md;
  return TAB_BAR_HEIGHT + barBottom + extra;
};
