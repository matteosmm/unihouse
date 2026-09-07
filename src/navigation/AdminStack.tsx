import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { AdminTabs } from './AdminTabs';
import { ManageListingsScreen } from '../screens/admin/ManageListingsScreen';
import { ManageBookingsScreen } from '../screens/admin/ManageBookingsScreen';
import { ManageMarketplaceScreen } from '../screens/admin/ManageMarketplaceScreen';
import { ManageStudentsScreen } from '../screens/admin/ManageStudentsScreen';
import { AddListingScreen } from '../screens/admin/AddListingScreen';
import { AddMarketplaceItemScreen } from '../screens/admin/AddMarketplaceItemScreen';
import { ManagePaymentsScreen } from '../screens/admin/ManagePaymentsScreen';
import { AdminSupportDashboardScreen } from '../screens/admin/AdminSupportDashboardScreen';
import { AdminSupportChatScreen } from '../screens/admin/AdminSupportChatScreen';
import { AdminNoticeScreen } from '../screens/admin/AdminNoticeScreen';
import { EditListingScreen } from '../screens/admin/EditListingScreen';
import { UploadAdScreen } from '../screens/admin/UploadAdScreen';
import { ManageHomeAdsScreen } from '../screens/admin/ManageHomeAdsScreen';
import { NotificationScreen } from '../screens/NotificationScreen';
import { ReceiptScreen } from '../screens/ReceiptScreen';
import { AdminUnansweredScreen } from '../screens/admin/AdminUnansweredScreen';
import { ChatScreen } from '../screens/student/ChatScreen';
import { AdminPhoneBookScreen } from '../screens/admin/AdminPhoneBookScreen';
import { TestNotificationsScreen } from '../screens/admin/TestNotificationsScreen';
import { EditProfileScreen } from '../screens/EditProfileScreen';
import { ManageAgentVerificationsScreen } from '../screens/admin/ManageAgentVerificationsScreen';
import { TermsConditionsScreen } from '../screens/TermsConditionsScreen';
import { ChangePasswordScreen } from '../screens/ChangePasswordScreen';
import { AdminAnalyticsScreen } from '../screens/admin/AdminAnalyticsScreen';
import { AddAgentScreen } from '../screens/minister/AddAgentScreen';
import { AdminListingsMapScreen } from '../screens/admin/AdminListingsMapScreen';
import { ManageUnionLeadersScreen } from '../screens/admin/ManageUnionLeadersScreen';
import { ManageAgentsScreen } from '../screens/minister/ManageAgentsScreen';
import { AgentDetailScreen } from '../screens/minister/AgentDetailScreen';
import { ManageComplaintsScreen } from '../screens/minister/ManageComplaintsScreen';
import { ComplaintDetailScreen } from '../screens/minister/ComplaintDetailScreen';
import { ManageTransportProvidersScreen } from '../screens/transport/ManageTransportProvidersScreen';
import { UniHouseAssistantScreen } from '../screens/assistant/UniHouseAssistantScreen';
import { StaffReceiptsScreen } from '../screens/staff/StaffReceiptsScreen';

const Stack = createStackNavigator();

export const AdminStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AdminTabs" component={AdminTabs} />
      <Stack.Screen name="ManageListings" component={ManageListingsScreen} />
      <Stack.Screen name="ManageBookings" component={ManageBookingsScreen} />
      <Stack.Screen name="ManageMarketplace" component={ManageMarketplaceScreen} />
      <Stack.Screen name="ManageStudents" component={ManageStudentsScreen} />
      <Stack.Screen name="AddListing" component={AddListingScreen} />
      <Stack.Screen name="EditListing" component={EditListingScreen} />
      <Stack.Screen name="AddMarketplaceItem" component={AddMarketplaceItemScreen} />
      <Stack.Screen name="ManagePayments" component={ManagePaymentsScreen} />
      <Stack.Screen name="AdminSupportDashboard" component={AdminSupportDashboardScreen} />
      <Stack.Screen name="UniHouseAssistant" component={UniHouseAssistantScreen} />
      <Stack.Screen name="AdminSupportChat" component={AdminSupportChatScreen} />
      <Stack.Screen name="AdminNotice" component={AdminNoticeScreen} />
      <Stack.Screen name="UploadAd" component={UploadAdScreen} />
      <Stack.Screen name="ManageHomeAds" component={ManageHomeAdsScreen} />
      <Stack.Screen name="Notifications" component={NotificationScreen} />
      <Stack.Screen name="Receipt" component={ReceiptScreen} />
      <Stack.Screen name="StaffReceipts" component={StaffReceiptsScreen} />
      <Stack.Screen name="AdminUnanswered" component={AdminUnansweredScreen} />
      {/* Staff need a real chat screen to message an assistance; it was only
          ever registered on the student and assistance stacks. */}
      <Stack.Screen name="Chat" component={ChatScreen} />
      <Stack.Screen name="AdminPhoneBook" component={AdminPhoneBookScreen} />
      <Stack.Screen name="TestNotifications" component={TestNotificationsScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="ManageAgentVerifications" component={ManageAgentVerificationsScreen} />
      <Stack.Screen name="AddAgent" component={AddAgentScreen} />
      <Stack.Screen
        name="AddMinister"
        component={AddAgentScreen}
        initialParams={{ lockedRole: 'minister' }}
      />
      <Stack.Screen name="ManageUnionLeaders" component={ManageUnionLeadersScreen} />
      <Stack.Screen name="AdminListingsMap" component={AdminListingsMapScreen} />
      <Stack.Screen name="ManageAgents" component={ManageAgentsScreen} />
      <Stack.Screen name="AgentDetail" component={AgentDetailScreen} />
      <Stack.Screen name="ManageComplaints" component={ManageComplaintsScreen} />
      <Stack.Screen name="ComplaintDetail" component={ComplaintDetailScreen} />
      <Stack.Screen name="ManageTransportProviders" component={ManageTransportProvidersScreen} />
      <Stack.Screen name="AdminAnalytics" component={AdminAnalyticsScreen} />
      <Stack.Screen name="TermsConditions" component={TermsConditionsScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
    </Stack.Navigator>
  );
};
