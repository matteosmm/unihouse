import React, { createContext, useState, useContext, useEffect, useCallback, useMemo } from 'react';
import * as SecureStore from 'expo-secure-store';

interface ThemeContextType {
  isDarkMode: boolean;
  toggleTheme: () => void;
  theme: Theme;
}

interface Theme {
  // Backgrounds
  background: string;
  surface: string;
  card: string;
  searchBar: string;
  
  // Text colors
  text: string;
  textSecondary: string;
  textTertiary: string;
  
  // Borders & Dividers
  border: string;
  divider: string;
  
  // Interactive elements
  inputBackground: string;
  inputBorder: string;
  buttonBackground: string;
  
  // Status colors (adapt to theme)
  success: string;
  warning: string;
  error: string;
  info: string;
  
  // Overlays
  overlay: string;
  modalBackground: string;
  
  // Shadows
  shadowColor: string;
  
  // Additional properties
  headerBackground: string;
  tabBarBackground: string;
  tabBarInactive: string;
  placeholderText: string;
  iconColor: string;
  iconColorSecondary: string;
  separatorColor: string;
  highlightColor: string;
  disabledBackground: string;
  disabledText: string;
  linkColor: string;
  badgeBackground: string;
  badgeText: string;
  skeletonBase: string;
  skeletonHighlight: string;
}

const lightTheme: Theme = {
  // Backgrounds - Clean, modern aesthetic
  background: '#F5F5F5',      // Light gray background
  surface: '#FFFFFF',
  card: '#FFFFFF',
  searchBar: '#FFFFFF',
  
  // Text colors - Clean gray palette
  text: '#1F2937',            // gray-800
  textSecondary: '#6B7280',   // gray-500
  textTertiary: '#9CA3AF',    // gray-400
  
  // Borders & Dividers - Subtle
  border: '#E5E7EB',          // gray-200
  divider: '#F3F4F6',         // gray-100
  
  // Interactive elements
  inputBackground: '#FFFFFF',
  inputBorder: '#E5E7EB',     // gray-200
  buttonBackground: '#F3F4F6', // gray-100
  
  // Status colors
  success: '#10B981',         // emerald-500
  warning: '#F59E0B',         // amber-500
  error: '#EF4444',           // red-500
  info: '#1A3C34',            // primary teal
  
  // Overlays
  overlay: 'rgba(31, 41, 55, 0.5)',
  modalBackground: '#FFFFFF',
  
  // Shadows
  shadowColor: '#9CA3AF',     // gray-400 for softer shadows
  
  // Additional properties
  headerBackground: '#1A3C34', // primary teal
  tabBarBackground: '#FFFFFF',
  tabBarInactive: '#6B7280',  // gray-500
  placeholderText: '#9CA3AF', // gray-400
  iconColor: '#1F2937',       // gray-800
  iconColorSecondary: '#6B7280', // gray-500
  separatorColor: '#F3F4F6',  // gray-100
  highlightColor: '#E8F0EE',  // light teal
  disabledBackground: '#F3F4F6', // gray-100
  disabledText: '#D1D5DB',    // gray-300
  linkColor: '#1A3C34',       // primary teal
  badgeBackground: '#EF4444', // red-500
  badgeText: '#FFFFFF',
  skeletonBase: '#E5E7EB',    // gray-200
  skeletonHighlight: '#F3F4F6', // gray-100
};

const darkTheme: Theme = {
  // Backgrounds - Dark mode
  background: '#000000',      // Pure black
  surface: '#000000',         // Pure black for surfaces
  card: '#16181C',           // Slightly elevated cards
  searchBar: '#202327',      // Search bar
  
  // Text colors - High contrast
  text: '#F8FAFC',           // slate-50 — primary copy stays crisp on black
  textSecondary: '#CBD5E1',  // slate-300 — readable labels and supporting copy
  textTertiary: '#94A3B8',   // slate-400 — accessible placeholders and metadata
  
  // Borders & Dividers - Subtle
  border: '#2F3336',         // Subtle borders
  divider: '#2F3336',        // Divider lines
  
  // Interactive elements
  inputBackground: '#202327', // Input fields
  inputBorder: '#333639',     // Input borders
  buttonBackground: '#1A3C34', // Button background (teal)
  
  // Status colors (vibrant for dark mode)
  success: '#10B981',        // Emerald
  warning: '#FFD400',        // Yellow
  error: '#F4212E',          // Red
  info: '#2D5A4E',           // Teal
  
  // Overlays
  overlay: 'rgba(91, 112, 131, 0.4)',
  modalBackground: '#000000',
  
  // Shadows
  shadowColor: '#000000',
  
  // Additional properties
  headerBackground: '#000000',      // Pure black header
  tabBarBackground: '#000000',      // Pure black tab bar
  tabBarInactive: '#CBD5E1',        // Inactive tabs
  placeholderText: '#94A3B8',       // Placeholder text
  iconColor: '#F8FAFC',             // Primary icons
  iconColorSecondary: '#CBD5E1',    // Secondary icons
  separatorColor: '#2F3336',        // Separators
  highlightColor: '#0F2A24',        // Dark teal highlight
  disabledBackground: '#202327',    // Disabled elements
  disabledText: '#94A3B8',          // Disabled text remains legible
  linkColor: '#5EEAD4',             // Bright teal links on dark surfaces
  badgeBackground: '#F4212E',       // Badge background
  badgeText: '#FFFFFF',             // Badge text
  skeletonBase: '#202327',          // Skeleton loader base
  skeletonHighlight: '#2F3336',     // Skeleton loader highlight
};

export const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isDarkMode, setIsDarkMode] = useState(false);

  useEffect(() => {
    loadThemePreference();
  }, []);

  const loadThemePreference = async () => {
    try {
      const savedTheme = await SecureStore.getItemAsync('theme_preference');
      if (savedTheme !== null) {
        setIsDarkMode(savedTheme === 'dark');
      }
    } catch (error) {
      console.error('Error loading theme preference:', error);
    }
  };

  const toggleTheme = useCallback(async () => {
    setIsDarkMode((current) => {
      const next = !current;
      SecureStore.setItemAsync('theme_preference', next ? 'dark' : 'light').catch((error) =>
        console.error('Error saving theme preference:', error)
      );
      return next;
    });
  }, []);

  const theme = isDarkMode ? darkTheme : lightTheme;

  // Memoised for the same reason as the notification context: an inline object
  // literal here is a new value on every provider render, which re-renders
  // every screen in the app. This provider sits above everything.
  const value = useMemo(
    () => ({ isDarkMode, toggleTheme, theme }),
    [isDarkMode, toggleTheme, theme]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
