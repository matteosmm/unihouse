import { useColorScheme } from 'react-native';

/**
 * Get system color scheme (light or dark)
 * Can be used to auto-detect user's system preference
 */
export const useSystemColorScheme = () => {
  return useColorScheme();
};

/**
 * Helper to determine if a color is dark or light
 * Useful for dynamic text color selection
 */
export const isColorDark = (color: string): boolean => {
  // Remove # if present
  const hex = color.replace('#', '');
  
  // Convert to RGB
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  
  // Calculate luminance
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  
  return luminance < 0.5;
};

/**
 * Get contrasting text color for a given background
 */
export const getContrastingTextColor = (backgroundColor: string): string => {
  return isColorDark(backgroundColor) ? '#FFFFFF' : '#000000';
};

/**
 * Adjust color opacity
 */
export const adjustColorOpacity = (color: string, opacity: number): string => {
  // Remove # if present
  const hex = color.replace('#', '');
  
  // Convert to RGB
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
};

/**
 * Theme-aware shadow styles
 */
export const getThemedShadow = (isDarkMode: boolean) => {
  if (isDarkMode) {
    return {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.5,
      shadowRadius: 4,
      elevation: 8,
    };
  }
  
  return {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  };
};

/**
 * Get elevation color for dark mode
 * Higher elevation = lighter color
 */
export const getElevationColor = (elevation: number): string => {
  const baseColor = 0x12; // Base dark color
  const increment = Math.min(elevation * 2, 50); // Max increment
  const colorValue = baseColor + increment;
  const hex = colorValue.toString(16).padStart(2, '0');
  return `#${hex}${hex}${hex}`;
};
