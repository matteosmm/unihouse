import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HomeScreen } from '../screens/student/HomeScreen';
import { ListingsScreen } from '../screens/student/ListingsScreen';
import { MarketplaceScreen } from '../screens/student/MarketplaceScreen';
import { ChatsListScreen } from '../screens/student/ChatsListScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { useTheme } from '../context/ThemeContext';
import { spacing } from '../theme';

const Tab = createBottomTabNavigator();

const FloatingTabBar = ({ state, descriptors, navigation }: any) => {
  const insets = useSafeAreaInsets();
  const { theme, isDarkMode } = useTheme();

  const getIcon = (routeName: string, focused: boolean) => {
    const iconMap: Record<string, { active: string; inactive: string }> = {
      Home: { active: 'home', inactive: 'home-outline' },
      Listings: { active: 'business', inactive: 'business-outline' },
      Marketplace: { active: 'cart', inactive: 'cart-outline' },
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
            backgroundColor: '#FFFFFF',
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
                style={styles.tabButton}
                activeOpacity={0.7}
              >
                <View style={[
                  styles.iconWrapper,
                  isFocused && styles.iconWrapperFocused
                ]}>
                  <Ionicons
                    name={getIcon(route.name, isFocused) as any}
                    size={24}
                    color={isFocused ? '#B8E5D5' : '#9CA3AF'}
                  />
                </View>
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

  return (
    <Tab.Navigator
      tabBar={(props) => <FloatingTabBar {...props} />}
      sceneContainerStyle={{ backgroundColor: theme.background }}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Listings" component={ListingsScreen} />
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
    paddingHorizontal: spacing.lg,
  },
  tabBarOuter: {
    width: '100%',
    borderRadius: 50,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 10,
  },
  tabBarContainer: {
    width: '100%',
    flexDirection: 'row',
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'space-around',
    borderRadius: 50,
  },
  tabButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  iconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  iconWrapperFocused: {
    backgroundColor: '#1A3C34',
  },
});
