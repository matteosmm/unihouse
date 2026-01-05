export const colors = {
  // Primary colors - Modern Real Estate Theme (dark teal/green)
  primary: '#1A3C34',        // Dark teal green (main brand color)
  primaryDark: '#0F2A24',    // Deeper teal for contrast
  primaryLight: '#2D5A4E',   // Lighter teal for highlights
  primaryMuted: '#E8F0EE',   // Very light teal for backgrounds
  primarySoft: '#F0F5F4',    // Ultra soft teal tint
  
  // Secondary colors
  secondary: '#3D6B5F',      // Complementary teal
  secondaryDark: '#1A3C34',  // Deeper secondary
  accent: '#10B981',         // Emerald green for price/highlights
  accentSoft: '#D1FAE5',     // Light emerald
  emerald: '#10B981',
  lavender: '#A78BFA',
  
  // Neutral colors - Refined palette
  black: '#1F2937',          // Dark gray (gray-800)
  darkGray: '#4B5563',       // gray-600
  gray: '#9CA3AF',           // gray-400
  lightGray: '#E5E7EB',      // gray-200
  borderGray: '#F3F4F6',     // gray-100
  backgroundGray: '#F5F5F5', // Light background
  white: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  
  // Dark mode specific
  slate: '#1E293B',
  slateLight: '#334155',
  secondaryText: '#6B7280',
  
  // Status colors
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#1A3C34',
  
  // Overlay
  overlay: 'rgba(31, 41, 55, 0.5)',
  overlayLight: 'rgba(31, 41, 55, 0.3)',
  
  // Card shadows
  shadowLight: 'rgba(0, 0, 0, 0.05)',
  shadowMedium: 'rgba(0, 0, 0, 0.1)',
};

export const gradients = {
  // Teal green gradients (main theme)
  skyBlue: ['#E8F0EE', '#D1E7E2', '#B8DED6'] as const,
  softBlue: ['#F0F5F4', '#E8F0EE'] as const,
  primary: ['#1A3C34', '#2D5A4E'] as const,
  primarySoft: ['#E8F0EE', '#F0F5F4'] as const,
  
  // Secondary gradients
  secondary: ['#2D5A4E', '#3D6B5F'] as const,
  dark: ['#1F2937', '#374151'] as const,
  
  // Accent gradients
  midnight: ['#0F2A24', '#1A3C34'] as const,
  sunrise: ['#1A3C34', '#10B981'] as const,
  sunset: ['#F97316', '#FB7185'] as const,
  emerald: ['#34D399', '#10B981'] as const,
  
  // Background gradients
  lightBlue: ['#F5F5F5', '#FFFFFF'] as const,
  cardGlow: ['rgba(26, 60, 52, 0.05)', 'rgba(26, 60, 52, 0)'] as const,
};
