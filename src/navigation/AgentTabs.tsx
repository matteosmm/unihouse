import React from 'react';
import { View, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { AgentDashboardScreen } from '../screens/agent/AgentDashboardScreen';
import { AgentManageListingsScreen } from '../screens/agent/AgentManageListingsScreen';
import { AgentMarketplaceScreen } from '../screens/agent/AgentMarketplaceScreen';
import { AgentAdvertisementsScreen } from '../screens/agent/AgentAdvertisementsScreen';
import { AgentChatsScreen } from '../screens/agent/AgentChatsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { useTheme } from '../context/ThemeContext';
import { useFabOffset } from '../hooks/useTabBarClearance';
import { colors, spacing, borderRadius, shadows } from '../theme';
import { useAuth } from '../context/AuthContext';
import { useUnreadChatCount } from '../hooks/useUnreadChatCount';

const Tab = createBottomTabNavigator();

const FloatingTabBar = ({ state, descriptors, navigation, unreadChatCount = 0 }: any) => {
  const insets = useSafeAreaInsets();
  const { theme, isDarkMode } = useTheme();

  return (
    <View style={[styles.tabBarWrapper, { paddingBottom: insets.bottom > 0 ? insets.bottom : spacing.md }]}>
      <View style={[
        styles.tabBarContainer, 
        { 
          backgroundColor: isDarkMode ? theme.card : colors.white,
          borderWidth: isDarkMode ? 1 : 0,
          borderColor: isDarkMode ? theme.border : 'transparent',
        }, 
        shadows.float
      ]}>
        {state.routes.map((route: any, index: number) => {
          const isFocused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
          };

          const getIcon = () => {
            const iconMap: Record<string, string> = {
              AgentDashboard: 'stats-chart',
              AgentChats: 'chatbubbles',
              AgentListings: 'home',
              AgentMarketplace: 'cart',
              AgentAdvertisements: 'megaphone',
              AgentProfile: 'person',
            };
            return iconMap[route.name] || 'ellipse';
          };

          return (
            <TouchableOpacity
              key={route.key}
              onPress={onPress}
              style={[styles.tabButton, isFocused && styles.tabButtonActive, isFocused && { backgroundColor: colors.primary }]}
              activeOpacity={0.8}
            >
              <Ionicons name={getIcon() as any} size={22} color={isFocused ? colors.white : theme.tabBarInactive} />
              {route.name === 'AgentChats' && unreadChatCount > 0 && (
                <View style={styles.chatBadge}>
                  <Text style={styles.chatBadgeText}>{unreadChatCount > 99 ? '99+' : unreadChatCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

/**
 * Floating shortcut to the boarding-house map. Sits above the floating tab
 * bar so it never overlaps it, and is rendered once here so it appears on
 * every agent tab.
 */
const MapFab = () => {
  const navigation = useNavigation() as any;

  // Lowest button in the floating stack. Screens that add their own FAB use
  // useFabOffset(1) so the two never land on top of each other.
  const bottom = useFabOffset(0);

  return (
    <TouchableOpacity
      style={[styles.fab, { bottom }, shadows.float]}
      onPress={() => navigation.navigate('BoardingHouseMap', {})}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel="Open boarding house map"
    >
      <Ionicons name="map" size={24} color={colors.white} />
    </TouchableOpacity>
  );
};

export const AgentTabs = () => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { unreadCount: unreadChatCount } = useUnreadChatCount(user?.id);

  return (
    <View style={{ flex: 1 }}>
      <Tab.Navigator tabBar={(props) => <FloatingTabBar {...props} unreadChatCount={unreadChatCount} />} sceneContainerStyle={{ backgroundColor: theme.background }} screenOptions={{ headerShown: false }}>
        <Tab.Screen name="AgentDashboard" component={AgentDashboardScreen} />
        <Tab.Screen name="AgentChats" component={AgentChatsScreen} />
        <Tab.Screen name="AgentListings" component={AgentManageListingsScreen} />
        <Tab.Screen name="AgentMarketplace" component={AgentMarketplaceScreen} />
        <Tab.Screen name="AgentAdvertisements" component={AgentAdvertisementsScreen} />
        <Tab.Screen name="AgentProfile" component={ProfileScreen} />
      </Tab.Navigator>
      <MapFab />
    </View>
  );
};

const styles = StyleSheet.create({
  tabBarWrapper: { 
    position: 'absolute', 
    bottom: 0, 
    left: 0, 
    right: 0, 
    alignItems: 'center', 
    paddingHorizontal: spacing['2xl'] 
  },
  tabBarContainer: { 
    flexDirection: 'row', 
    borderRadius: borderRadius.full, 
    paddingVertical: spacing.sm, 
    paddingHorizontal: spacing.md, 
    gap: spacing.xs, 
    minHeight: 65 
  },
  tabButton: { 
    width: 48, 
    height: 48, 
    borderRadius: 24, 
    alignItems: 'center', 
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tabButtonActive: { 
    transform: [{ scale: 1.05 }] 
  },
  chatBadge: {
    position: 'absolute',
    top: 1,
    right: 1,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E53935',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  chatBadgeText: { color: '#FFFFFF', fontSize: 9, lineHeight: 11, fontWeight: '800' },
  fab: {
    position: 'absolute',
    right: spacing.lg,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
});
