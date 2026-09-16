import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { TransportProviderTabs } from './TransportProviderTabs';
import { TransportProviderApplicationScreen } from '../screens/transport/TransportProviderApplicationScreen';
import { TransportCreateTripScreen } from '../screens/transport/TransportCreateTripScreen';
import { TransportTripDetailScreen } from '../screens/transport/TransportTripDetailScreen';
import { TransportTicketScannerScreen } from '../screens/transport/TransportTicketScannerScreen';
import { UniHouseAssistantScreen } from '../screens/assistant/UniHouseAssistantScreen';
import { UploadAdScreen } from '../screens/admin/UploadAdScreen';

const Stack = createStackNavigator();

export const TransportProviderStack = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="TransportProviderDashboard" component={TransportProviderTabs} />
    <Stack.Screen name="TransportProviderApplication" component={TransportProviderApplicationScreen} />
    <Stack.Screen name="TransportCreateTrip" component={TransportCreateTripScreen} />
    <Stack.Screen name="TransportTripDetail" component={TransportTripDetailScreen} />
    <Stack.Screen name="TransportTicketScanner" component={TransportTicketScannerScreen} />
    <Stack.Screen name="TransportFareFlyer" component={UploadAdScreen} />
    <Stack.Screen name="UniHouseAssistant" component={UniHouseAssistantScreen} />
  </Stack.Navigator>
);
