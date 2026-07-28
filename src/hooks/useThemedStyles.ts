import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';

/**
 * Custom hook to create theme-aware styles
 * Usage:
 * const styles = useThemedStyles(createStyles);
 * 
 * function createStyles(theme) {
 *   return StyleSheet.create({
 *     container: {
 *       backgroundColor: theme.background,
 *       color: theme.text,
 *     }
 *   });
 * }
 */
export function useThemedStyles<T>(
  styleCreator: (theme: any, isDarkMode: boolean) => T
): T {
  const { theme, isDarkMode } = useTheme();
  
  return useMemo(() => styleCreator(theme, isDarkMode), [theme, isDarkMode]);
}
