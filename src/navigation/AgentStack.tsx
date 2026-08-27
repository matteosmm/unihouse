import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { AgentTabs } from './AgentTabs';
import { AgentAddListingScreen } from '../screens/agent/AgentAddListingScreen';
import { AgentManageListingsScreen } from '../screens/agent/AgentManageListingsScreen';
import { AgentManageUploadsScreen } from '../screens/agent/AgentManageUploadsScreen';
import { BoardingHouseMapScreen } from '../screens/agent/BoardingHouseMapScreen';
import { AgentMarketplaceScreen } from '../screens/agent/AgentMarketplaceScreen';
import { AgentPaywallSettingsScreen } from '../screens/agent/AgentPaywallSettingsScreen';
import { AgentEarningsScreen } from '../screens/agent/AgentEarningsScreen';
import { AgentReviewsScreen } from '../screens/agent/AgentReviewsScreen';
import { AgentAdvertisementsScreen } from '../screens/agent/AgentAdvertisementsScreen';
import { AgentSupportChatScreen } from '../screens/agent/AgentSupportChatScreen';
import { ManageBookingsScreen } from '../screens/admin/ManageBookingsScreen';
import { EditListingScreen } from '../screens/admin/EditListingScreen';
import { AddMarketplaceItemScreen } from '../screens/student/AddMarketplaceItemScreen';
import { ApplyAdvertisingScreen } from '../screens/student/ApplyAdvertisingScreen';
import { NotificationScreen } from '../screens/NotificationScreen';
import { ReceiptScreen } from '../screens/ReceiptScreen';
import { MarketplaceDetailScreen } from '../screens/student/MarketplaceDetailScreen';
import { AdvertisementDetailScreen } from '../screens/student/AdvertisementDetailScreen';
import { UploadAdScreen } from '../screens/admin/UploadAdScreen';
import { ChatScreen } from '../screens/student/ChatScreen';
import { EditProfileScreen } from '../screens/EditProfileScreen';
import { UserReviewsScreen } from '../screens/UserReviewsScreen';
import { RateSellerScreen } from '../screens/student/RateSellerScreen';
import { TermsConditionsScreen } from '../screens/TermsConditionsScreen';
import { VideoCallScreen } from '../screens/VideoCallScreen';
import { ActiveCallScreen } from '../screens/ActiveCallScreen';
import { IncomingCallScreen } from '../screens/IncomingCallScreen';
import { ChangePasswordScreen } from '../screens/ChangePasswordScreen';
import { TransportTripDetailScreen } from '../screens/transport/TransportTripDetailScreen';
import { TransportProviderApplicationScreen } from '../screens/transport/TransportProviderApplicationScreen';
import { TransportProviderDashboardScreen } from '../screens/transport/TransportProviderDashboardScreen';
import { TransportCreateTripScreen } from '../screens/transport/TransportCreateTripScreen';

const Stack = createStackNavigator();

export const AgentStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AgentTabs" component={AgentTabs} />
      <Stack.Screen name="AgentManageListings" component={AgentManageListingsScreen} />
      <Stack.Screen name="AgentManageUploads" component={AgentManageUploadsScreen} />
      <Stack.Screen name="BoardingHouseMap" component={BoardingHouseMapScreen} />
      <Stack.Screen name="AgentAddListing" component={AgentAddListingScreen} />
      <Stack.Screen name="AgentSupportChat" component={AgentSupportChatScreen} />
      <Stack.Screen name="AgentPaywallSettings" component={AgentPaywallSettingsScreen} />
      <Stack.Screen name="AgentEarnings" component={AgentEarningsScreen} />
      <Stack.Screen name="AgentReviews" component={AgentReviewsScreen} />
      {/* TODO: replace admin screens with agent-specific variants */}
      <Stack.Screen name="AgentMarketplace" component={AgentMarketplaceScreen} />
      <Stack.Screen name="AgentAdvertisements" component={AgentAdvertisementsScreen} />
      <Stack.Screen name="UploadAd" component={UploadAdScreen} />
      <Stack.Screen name="AgentAddMarketplaceItem" component={AddMarketplaceItemScreen} />
      <Stack.Screen name="ApplyAdvertising" component={ApplyAdvertisingScreen} />
      <Stack.Screen name="AgentManageBookings" component={ManageBookingsScreen} />
      <Stack.Screen name="AgentEditListing" component={EditListingScreen} />
      <Stack.Screen name="Notifications" component={NotificationScreen} />
      <Stack.Screen name="Receipt" component={ReceiptScreen} />
      <Stack.Screen name="AgentMarketplaceDetail" component={MarketplaceDetailScreen} />
      <Stack.Screen name="AgentAdvertisementDetail" component={AdvertisementDetailScreen} />
      <Stack.Screen name="Chat" component={ChatScreen} />
      <Stack.Screen name="VideoCall" component={VideoCallScreen} />
      <Stack.Screen name="ActiveCall" component={ActiveCallScreen} />
      <Stack.Screen name="IncomingCall" component={IncomingCallScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="RateSeller" component={RateSellerScreen} />
      <Stack.Screen name="UserReviews" component={UserReviewsScreen} />
      <Stack.Screen name="TermsConditions" component={TermsConditionsScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="TransportTripDetail" component={TransportTripDetailScreen} />
      <Stack.Screen name="TransportProviderApplication" component={TransportProviderApplicationScreen} />
      <Stack.Screen name="TransportProviderDashboard" component={TransportProviderDashboardScreen} />
      <Stack.Screen name="TransportCreateTrip" component={TransportCreateTripScreen} />
    </Stack.Navigator>
  );
};
