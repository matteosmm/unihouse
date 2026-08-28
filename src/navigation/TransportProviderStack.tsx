import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { TransportProviderDashboardScreen } from '../screens/transport/TransportProviderDashboardScreen';
import { TransportProviderApplicationScreen } from '../screens/transport/TransportProviderApplicationScreen';
import { TransportCreateTripScreen } from '../screens/transport/TransportCreateTripScreen';
import { TransportTripDetailScreen } from '../screens/transport/TransportTripDetailScreen';
import { NotificationScreen } from '../screens/NotificationScreen';

const Stack = createStackNavigator();

export const TransportProviderStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="TransportProviderDashboard" component={TransportProviderDashboardScreen} />
    <Stack.Screen name="TransportProviderApplication" component={TransportProviderApplicationScreen} />
    <Stack.Screen name="TransportCreateTrip" component={TransportCreateTripScreen} />
    <Stack.Screen name="TransportTripDetail" component={TransportTripDetailScreen} />
    <Stack.Screen name="Notifications" component={NotificationScreen} />
  </Stack.Navigator>
);
