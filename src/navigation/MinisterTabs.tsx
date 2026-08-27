import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MinisterDashboardScreen } from '../screens/minister/MinisterDashboardScreen';
import { ManageAgentsScreen } from '../screens/minister/ManageAgentsScreen';
import { ManageComplaintsScreen } from '../screens/minister/ManageComplaintsScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { NotificationScreen } from '../screens/NotificationScreen';
import { useTheme } from '../context/ThemeContext';
import { colors, spacing, borderRadius, shadows } from '../theme';

const Tab = createBottomTabNavigator();

const FloatingTabBar = ({ state, descriptors, navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { theme, isDarkMode } = useTheme();

  return (
    <View style={[styles.tabBarWrapper, { paddingBottom: insets.bottom > 0 ? insets.bottom : spacing.md }]}>
      <View
        style={[
          styles.tabBarContainer,
          {
            backgroundColor: isDarkMode ? theme.card : colors.white,
            borderWidth: isDarkMode ? 1 : 0,
            borderColor: isDarkMode ? theme.border : 'transparent',
          },
          shadows.float,
        ]}
      >
        {state.routes.map((route: any, index: number) => {
          const isFocused = state.index === index;
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!isFocused && !event.defaultPrevented) navigation.navigate(route.name);
          };

          const iconMap: Record<string, string> = {
            Dashboard: 'grid',
            Agents: 'people',
            Complaints: 'chatbox-ellipses',
            Notifications: 'notifications',
            Profile: 'person',
          };

          return (
            <TouchableOpacity
              key={route.key}
              onPress={onPress}
              style={[styles.tabButton, isFocused && { backgroundColor: colors.primary }]}
              activeOpacity={0.8}
            >
              <Ionicons
                name={(iconMap[route.name] || 'ellipse') as any}
                size={22}
                color={isFocused ? colors.white : theme.tabBarInactive}
              />
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

export const MinisterTabs = () => {
  const { theme } = useTheme();
  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} />}
      sceneContainerStyle={{ backgroundColor: theme.background }}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Dashboard" component={MinisterDashboardScreen} />
      <Tab.Screen name="Agents" component={ManageAgentsScreen} />
      <Tab.Screen name="Complaints" component={ManageComplaintsScreen} />
      <Tab.Screen name="Notifications" component={NotificationScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  tabBarWrapper: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center', paddingHorizontal: spacing['2xl'] },
  tabBarContainer: { flexDirection: 'row', borderRadius: borderRadius.full, paddingVertical: spacing.md, paddingHorizontal: spacing.md, gap: spacing.xs, minHeight: 65 },
  tabButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
