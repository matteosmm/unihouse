import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { MinisterTabs } from './MinisterTabs';
import { ManageAgentsScreen } from '../screens/minister/ManageAgentsScreen';
import { AgentDetailScreen } from '../screens/minister/AgentDetailScreen';
import { AddAgentScreen } from '../screens/minister/AddAgentScreen';
import { ManageAgentVerificationsScreen } from '../screens/admin/ManageAgentVerificationsScreen';
import { ReceiptScreen } from '../screens/ReceiptScreen';
import { ChatScreen } from '../screens/student/ChatScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { EditProfileScreen } from '../screens/EditProfileScreen';
import { ChangePasswordScreen } from '../screens/ChangePasswordScreen';
import { TermsConditionsScreen } from '../screens/TermsConditionsScreen';
import { UniHouseAssistantScreen } from '../screens/assistant/UniHouseAssistantScreen';
import { StaffReceiptsScreen } from '../screens/staff/StaffReceiptsScreen';
import { ManageComplaintsScreen } from '../screens/minister/ManageComplaintsScreen';
import { ComplaintDetailScreen } from '../screens/minister/ComplaintDetailScreen';
import { AdminListingsMapScreen } from '../screens/admin/AdminListingsMapScreen';

const Stack = createStackNavigator();

export const MinisterStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="MinisterTabs" component={MinisterTabs} />
      <Stack.Screen name="ManageAgents" component={ManageAgentsScreen} />
      <Stack.Screen name="AgentDetail" component={AgentDetailScreen} />
      <Stack.Screen name="AddAgent" component={AddAgentScreen} />
      <Stack.Screen name="UniHouseAssistant" component={UniHouseAssistantScreen} />
      <Stack.Screen name="ManageAgentVerifications" component={ManageAgentVerificationsScreen} />
      <Stack.Screen name="Receipt" component={ReceiptScreen} />
      <Stack.Screen name="StaffReceipts" component={StaffReceiptsScreen} />
      <Stack.Screen name="ManageComplaints" component={ManageComplaintsScreen} />
      <Stack.Screen name="ComplaintDetail" component={ComplaintDetailScreen} />
      <Stack.Screen name="AdminListingsMap" component={AdminListingsMapScreen} />
      {/* Staff need a real chat screen to message an assistance; it was only
          ever registered on the student and assistance stacks. */}
      <Stack.Screen name="Chat" component={ChatScreen} />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="TermsConditions" component={TermsConditionsScreen} />
    </Stack.Navigator>
  );
};
