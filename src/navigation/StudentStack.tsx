import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { StudentTabs } from './StudentTabs';
import { ListingDetailScreen } from '../screens/student/ListingDetailScreen';
import { MarketplaceDetailScreen } from '../screens/student/MarketplaceDetailScreen';
import { ChatScreen } from '../screens/student/ChatScreen';
import { PaymentScreenshotScreen } from '../screens/student/PaymentScreenshotScreen';
import { ReserveListingScreen } from '../screens/student/ReserveListingScreen';
import { MyReservationsScreen } from '../screens/student/MyReservationsScreen';
import { ReservationPaymentScreen } from '../screens/student/ReservationPaymentScreen';
import { UnlockedListingScreen } from '../screens/student/UnlockedListingScreen';
import { RateExperienceScreen } from '../screens/student/RateExperienceScreen';
import { RequestMarketplaceAccessScreen } from '../screens/student/RequestMarketplaceAccessScreen';
import { AddMarketplaceItemScreen } from '../screens/student/AddMarketplaceItemScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { EditProfileScreen } from '../screens/EditProfileScreen';
import { NotificationScreen } from '../screens/NotificationScreen';
import { ReceiptScreen } from '../screens/ReceiptScreen';
import { MyBookingsScreen } from '../screens/student/MyBookingsScreen';
import { ApplyAdvertisingScreen } from '../screens/student/ApplyAdvertisingScreen';
import { AdvertisingDashboardScreen } from '../screens/student/AdvertisingDashboardScreen';
import { RateSellerScreen } from '../screens/student/RateSellerScreen';
import { StudentSupportChatScreen } from '../screens/student/StudentSupportChatScreen';
import { AdvertisementDetailScreen } from '../screens/student/AdvertisementDetailScreen';
import { SearchScreen } from '../screens/student/SearchScreen';
import { UserReviewsScreen } from '../screens/UserReviewsScreen';
import { RatingsAndReviewsScreen } from '../screens/RatingsAndReviewsScreen';
import { FavoritesScreen } from '../screens/student/FavoritesScreen';
import { TermsConditionsScreen } from '../screens/TermsConditionsScreen';
import { VideoCallScreen } from '../screens/VideoCallScreen';
import { ActiveCallScreen } from '../screens/ActiveCallScreen';
import { IncomingCallScreen } from '../screens/IncomingCallScreen';
import { AgentVerificationFormScreen } from '../screens/auth/AgentVerificationFormScreen';
import { ChangePasswordScreen } from '../screens/ChangePasswordScreen';
import { MyComplaintsScreen } from '../screens/student/MyComplaintsScreen';
import { SubmitComplaintScreen } from '../screens/student/SubmitComplaintScreen';
import { ComplaintDetailScreen } from '../screens/minister/ComplaintDetailScreen';
import { TransportHomeScreen } from '../screens/transport/TransportHomeScreen';
import { TransportTripDetailScreen } from '../screens/transport/TransportTripDetailScreen';
import { TransportBookingsScreen } from '../screens/transport/TransportBookingsScreen';
import { TransportProviderApplicationScreen } from '../screens/transport/TransportProviderApplicationScreen';
import { TransportProviderDashboardScreen } from '../screens/transport/TransportProviderDashboardScreen';
import { TransportCreateTripScreen } from '../screens/transport/TransportCreateTripScreen';
import { TransportSeatSelectionScreen } from '../screens/transport/TransportSeatSelectionScreen';
import { TransportTicketScreen } from '../screens/transport/TransportTicketScreen';

const Stack = createStackNavigator();

export const StudentStack = () => {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="StudentTabs" component={StudentTabs} />
      <Stack.Screen name="ListingDetail" component={ListingDetailScreen} />
      <Stack.Screen name="MarketplaceDetail" component={MarketplaceDetailScreen} />
      <Stack.Screen name="Search" component={SearchScreen} />
      <Stack.Screen name="Chat" component={ChatScreen} />
      <Stack.Screen name="VideoCall" component={VideoCallScreen} />
      <Stack.Screen name="ActiveCall" component={ActiveCallScreen} />
      <Stack.Screen name="IncomingCall" component={IncomingCallScreen} />
      <Stack.Screen name="PaymentScreenshot" component={PaymentScreenshotScreen} />
      <Stack.Screen name="ReserveListing" component={ReserveListingScreen} />
      <Stack.Screen name="MyReservations" component={MyReservationsScreen} />
      <Stack.Screen name="ReservationPayment" component={ReservationPaymentScreen} />
      <Stack.Screen name="UnlockedListing" component={UnlockedListingScreen} />
      <Stack.Screen name="RateExperience" component={RateExperienceScreen} />
      <Stack.Screen name="RequestMarketplaceAccess" component={RequestMarketplaceAccessScreen} />
      <Stack.Screen name="AddMarketplaceItem" component={AddMarketplaceItemScreen} />
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} />
      <Stack.Screen name="Notifications" component={NotificationScreen} />
      <Stack.Screen name="Receipt" component={ReceiptScreen} />
      <Stack.Screen name="MyBookings" component={MyBookingsScreen} />
      <Stack.Screen name="ApplyAdvertising" component={ApplyAdvertisingScreen} />
      <Stack.Screen name="AdvertisingDashboard" component={AdvertisingDashboardScreen} />
      <Stack.Screen name="RateSeller" component={RateSellerScreen} />
      <Stack.Screen name="StudentSupportChat" component={StudentSupportChatScreen} />
      <Stack.Screen name="AdvertisementDetail" component={AdvertisementDetailScreen} />
      <Stack.Screen name="UserReviews" component={UserReviewsScreen} />
      <Stack.Screen name="RatingsAndReviews" component={RatingsAndReviewsScreen} />
      <Stack.Screen name="Favorites" component={FavoritesScreen} />
      <Stack.Screen name="TermsConditions" component={TermsConditionsScreen} />
      <Stack.Screen name="AgentVerification" component={AgentVerificationFormScreen} />
      <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} />
      <Stack.Screen name="MyComplaints" component={MyComplaintsScreen} />
      <Stack.Screen name="SubmitComplaint" component={SubmitComplaintScreen} />
      <Stack.Screen name="ComplaintDetail" component={ComplaintDetailScreen} />
      <Stack.Screen name="TransportHome" component={TransportHomeScreen} />
      <Stack.Screen name="TransportTripDetail" component={TransportTripDetailScreen} />
      <Stack.Screen name="TransportBookings" component={TransportBookingsScreen} />
      <Stack.Screen name="TransportProviderApplication" component={TransportProviderApplicationScreen} />
      <Stack.Screen name="TransportProviderDashboard" component={TransportProviderDashboardScreen} />
      <Stack.Screen name="TransportCreateTrip" component={TransportCreateTripScreen} />
      <Stack.Screen name="TransportSeatSelection" component={TransportSeatSelectionScreen} />
      <Stack.Screen name="TransportTicket" component={TransportTicketScreen} />
    </Stack.Navigator>
  );
};
