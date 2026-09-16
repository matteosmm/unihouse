import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TransportProviderDashboardScreen } from '../screens/transport/TransportProviderDashboardScreen';
import { TransportFareListScreen } from '../screens/transport/TransportFareListScreen';
import { NotificationScreen } from '../screens/NotificationScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { useTheme } from '../context/ThemeContext';
import { useFabOffset } from '../hooks/useTabBarClearance';
import { borderRadius, colors, shadows, spacing } from '../theme';

const Tab = createBottomTabNavigator();

const FloatingTabBar = ({ state, navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { theme, isDarkMode } = useTheme();

  const icons: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
    ProviderHome: 'stats-chart',
    TransportFareList: 'pricetags',
    Notifications: 'notifications',
    Profile: 'person',
  };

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

          return (
            <TouchableOpacity
              key={route.key}
              style={[styles.tabButton, isFocused && styles.tabButtonActive]}
              onPress={onPress}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={route.name === 'ProviderHome' ? 'Provider dashboard' : route.name}
            >
              <Ionicons
                name={icons[route.name] ?? 'ellipse'}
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

const ScannerFab = () => {
  const navigation = useNavigation() as any;
  const bottom = useFabOffset(0);

  return (
    <TouchableOpacity
      style={[styles.fab, { bottom }, shadows.float]}
      onPress={() => navigation.navigate('TransportTicketScanner')}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel="Scan passenger ticket"
    >
      <Ionicons name="scan" size={25} color={colors.white} />
    </TouchableOpacity>
  );
};

export const TransportProviderTabs = () => {
  const { theme } = useTheme();

  return (
    <View style={styles.container}>
      <Tab.Navigator
        tabBar={(props) => <FloatingTabBar {...props} />}
        sceneContainerStyle={{ backgroundColor: theme.background }}
        screenOptions={{ headerShown: false }}
      >
        <Tab.Screen name="ProviderHome" component={TransportProviderDashboardScreen} />
        <Tab.Screen name="TransportFareList" component={TransportFareListScreen} />
        <Tab.Screen name="Notifications" component={NotificationScreen} />
        <Tab.Screen name="Profile" component={ProfileScreen} />
      </Tab.Navigator>
      <ScannerFab />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabBarWrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: spacing['2xl'],
  },
  tabBarContainer: {
    flexDirection: 'row',
    borderRadius: borderRadius.full,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: spacing.xs,
    minHeight: 65,
  },
  tabButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabButtonActive: {
    backgroundColor: colors.primary,
    transform: [{ scale: 1.05 }],
  },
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
