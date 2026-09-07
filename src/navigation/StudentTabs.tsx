import React from 'react';
import { View, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeScreen } from '../screens/student/HomeScreen';
import { ListingsScreen } from '../screens/student/ListingsScreen';
import { MarketplaceScreen } from '../screens/student/MarketplaceScreen';
import { ChatsListScreen } from '../screens/student/ChatsListScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { TransportHomeScreen } from '../screens/transport/TransportHomeScreen';
import { useTheme } from '../context/ThemeContext';
import { spacing } from '../theme';
import { useAuth } from '../context/AuthContext';
import { useUnreadChatCount } from '../hooks/useUnreadChatCount';

const Tab = createBottomTabNavigator();

const FloatingTabBar = ({ state, descriptors, navigation, unreadChatCount = 0 }: any) => {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();

  const getIcon = (routeName: string, focused: boolean) => {
    const iconMap: Record<string, { active: string; inactive: string }> = {
      Home: { active: 'home', inactive: 'home-outline' },
      Listings: { active: 'business', inactive: 'business-outline' },
      Marketplace: { active: 'cart', inactive: 'cart-outline' },
      Transport: { active: 'bus', inactive: 'bus-outline' },
      Chats: { active: 'chatbubbles', inactive: 'chatbubbles-outline' },
      Profile: { active: 'person', inactive: 'person-outline' },
    };
    const icons = iconMap[routeName] || { active: 'ellipse', inactive: 'ellipse-outline' };
    return focused ? icons.active : icons.inactive;
  };

  return (
    <View style={[
      styles.tabBarWrapper, 
      { paddingBottom: insets.bottom > 0 ? insets.bottom : 20 }
    ]}>
      <View style={styles.tabBarOuter}>
        <View style={[
          styles.tabBarContainer,
          {
            backgroundColor: theme.card,
            borderColor: theme.border,
          }
        ]}>
          {state.routes.map((route: any, index: number) => {
            const isFocused = state.index === index;

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };

            return (
              <TouchableOpacity
                key={route.key}
                onPress={onPress}
                style={[styles.tabButton, isFocused && styles.tabButtonFocused]}
                activeOpacity={0.7}
                accessibilityRole="tab"
                accessibilityLabel={route.name}
                accessibilityState={{ selected: isFocused }}
              >
                <Ionicons
                  name={getIcon(route.name, isFocused) as any}
                  size={23}
                  color={isFocused ? '#FFFFFF' : theme.textSecondary}
                />
                {route.name === 'Chats' && unreadChatCount > 0 && (
                  <View style={styles.chatBadge}>
                    <Text style={styles.chatBadgeText}>
                      {unreadChatCount > 99 ? '99+' : unreadChatCount}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
};

export const StudentTabs = () => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const { unreadCount: unreadChatCount } = useUnreadChatCount(user?.id);

  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} unreadChatCount={unreadChatCount} />}
      sceneContainerStyle={{ backgroundColor: theme.background }}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Listings" component={ListingsScreen} />
      <Tab.Screen name="Transport" component={TransportHomeScreen} />
      <Tab.Screen name="Marketplace" component={MarketplaceScreen} />
      <Tab.Screen name="Chats" component={ChatsListScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
};

const styles = StyleSheet.create({
  tabBarWrapper: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  tabBarOuter: {
    width: '100%',
    borderRadius: 28,
    boxShadow: '0 16px 38px rgba(15,42,36,0.2)',
  },
  tabBarContainer: {
    width: '100%',
    flexDirection: 'row',
    minHeight: 66,
    paddingVertical: 6,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'space-around',
    borderRadius: 28,
    borderWidth: 1,
    borderCurve: 'continuous',
  },
  tabButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    borderRadius: 18,
  },
  tabButtonFocused: {
    maxWidth: 48,
    backgroundColor: '#1A3C34',
    boxShadow: '0 6px 14px rgba(26,60,52,0.22)',
  },
  chatBadge: {
    position: 'absolute',
    top: 4,
    right: 5,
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
  chatBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '800',
  },
});
