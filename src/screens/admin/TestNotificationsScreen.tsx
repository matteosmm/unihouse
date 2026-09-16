import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { sendInstantNotification } from '../../services/realtimeNotificationService';
import { sendPushNotification } from '../../services/pushNotificationService';
import { colors, spacing, typography, gradients } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';

export const TestNotificationsScreen = () => {
  const navigation = useNavigation();
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [loading, setLoading] = useState<string | null>(null);

  const testNotifications = [
    {
      type: 'approval',
      title: 'Payment Approved',
      message: 'Your payment of K150.00 has been approved!',
      data: { payment_id: 'test-payment-id', amount: 150.00 },
      icon: 'checkmark-circle',
      color: colors.success,
    },
    {
      type: 'rejection',
      title: 'Payment Rejected',
      message: 'Your payment has been rejected. Please check the details.',
      data: { payment_id: 'test-payment-id' },
      icon: 'close-circle',
      color: colors.error,
    },
    {
      type: 'booking',
      title: 'New Booking Request',
      message: 'John Doe wants to book your listing: Downtown Apartment',
      data: {
        booking_id: 'test-booking-id',
        student_name: 'John Doe',
        listing_title: 'Downtown Apartment',
        reservation_fee: 50,
      },
      icon: 'calendar',
      color: colors.secondary,
    },
    {
      type: 'listing',
      title: 'New Listing Available',
      message: 'A new 2-bedroom CBU apartment is now available',
      data: {
        listing_id: 'test-listing-id',
        title: '2-Bedroom Apartment',
        location: 'CBU',
        type: 'apartment',
        price: 250,
      },
      icon: 'home',
      color: colors.primary,
    },
    {
      type: 'marketplace',
      title: 'Marketplace Update',
      message: 'Your marketplace item has been approved',
      data: { item_id: 'test-item-id', status: 'approved' },
      icon: 'cart',
      color: colors.accent,
    },
    {
      type: 'comment',
      title: 'New Comment',
      message: 'Someone commented on your marketplace item',
      data: {
        target_type: 'marketplace_item',
        target_id: 'test-item-id',
        comment_id: 'test-comment-id',
        commenter_name: 'Jane Smith',
      },
      icon: 'chatbubble',
      color: '#FF9800',
    },
    {
      type: 'like',
      title: 'New Like',
      message: 'Someone liked your listing',
      data: {
        target_type: 'listing',
        target_id: 'test-listing-id',
        liker_name: 'Bob Wilson',
      },
      icon: 'heart',
      color: '#E91E63',
    },
    {
      type: 'share',
      title: 'Item Shared',
      message: 'Someone shared your marketplace item',
      data: {
        target_type: 'marketplace_item',
        target_id: 'test-item-id',
        sharer_name: 'Alice Brown',
      },
      icon: 'share',
      color: '#9C27B0',
    },
    {
      type: 'payment_approval',
      title: 'Payment Requires Approval',
      message: 'A new payment requires your approval',
      data: {
        payment_id: 'test-payment-id',
        payer_name: 'Test User',
        amount: 100,
        payment_type: 'booking payment',
      },
      icon: 'card',
      color: '#4CAF50',
    },
  ];

  const sendTestNotification = async (notification: typeof testNotifications[0]) => {
    if (!user?.id) {
      Alert.alert('Error', 'User not logged in');
      return;
    }

    setLoading(notification.type);

    try {
      const success = await sendInstantNotification(
        user.id,
        notification.type,
        notification.title,
        notification.message,
        notification.data
      );

      if (success) {
        Alert.alert('Success', `Test ${notification.type} notification sent! Check your notifications.`);
      } else {
        Alert.alert('Warning', 'Notification may have been sent to offline queue.');
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to send notification');
      console.error('Test notification error:', error);
    } finally {
      setLoading(null);
    }
  };

  const renderNotificationButton = (notification: typeof testNotifications[0]) => (
    <TouchableOpacity
      key={notification.type}
      style={[styles.notificationCard, { backgroundColor: theme.card }]}
      onPress={() => sendTestNotification(notification)}
      disabled={loading === notification.type}
    >
      <View style={[styles.iconContainer, { backgroundColor: notification.color }]}>
        <Ionicons name={notification.icon as any} size={24} color={colors.white} />
      </View>
      <View style={styles.cardContent}>
        <Text style={[styles.notificationTitle, { color: theme.text }]}>{notification.title}</Text>
        <Text style={[styles.notificationMessage, { color: theme.textSecondary }]} numberOfLines={2}>
          {notification.message}
        </Text>
        <Text style={[styles.notificationType, { color: theme.textTertiary }]}>Type: {notification.type}</Text>
      </View>
      {loading === notification.type && (
        <View style={styles.loadingIndicator}>
          <Ionicons name="sync" size={20} color={colors.primary} />
        </View>
      )}
    </TouchableOpacity>
  );

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <View style={styles.headerTextGroup}>
            <Text style={styles.headerTitle}>Test Notifications</Text>
            <Text style={styles.headerSubtitle}>Send test notifications to yourself</Text>
          </View>
        </View>
      </LinearGradient>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.instructions, { backgroundColor: theme.card }]}>
          <Ionicons name="information-circle" size={24} color={colors.primary} />
          <Text style={[styles.instructionsText, { color: theme.text }]}>
            Tap any notification type below to send a test notification to yourself.
            Make sure push notifications are enabled and you're logged in.
          </Text>
        </View>

        {/* Quick Test Buttons */}
        <View style={styles.quickTestSection}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Quick Tests</Text>
          
          <TouchableOpacity
            style={[styles.quickTestButton, { backgroundColor: colors.success }]}
            onPress={async () => {
              try {
                await Notifications.scheduleNotificationAsync({
                  content: {
                    title: "🔔 Local Test Notification",
                    body: "This is a local popup notification test!",
                    sound: 'default',
                  },
                  trigger: null,
                });
                Alert.alert('Success', 'Local notification sent! Check your notification bar.');
              } catch (error) {
                Alert.alert('Error', 'Failed to send local notification');
              }
            }}
          >
            <Ionicons name="notifications" size={20} color={colors.white} />
            <Text style={styles.quickTestButtonText}>Test Local Popup</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.quickTestButton, { backgroundColor: colors.primary }]}
            onPress={async () => {
              if (!user?.id) {
                Alert.alert('Error', 'Not logged in');
                return;
              }
              try {
                const success = await sendPushNotification(
                  user.id,
                  '📱 Push Test',
                  'This is a push notification test!',
                  { type: 'test' }
                );
                Alert.alert(success ? 'Success' : 'Warning', 
                  success ? 'Push notification sent!' : 'Push may have failed - check console');
              } catch (error) {
                Alert.alert('Error', 'Failed to send push notification');
              }
            }}
          >
            <Ionicons name="send" size={20} color={colors.white} />
            <Text style={styles.quickTestButtonText}>Test Push Notification</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.quickTestButton, { backgroundColor: colors.secondary }]}
            onPress={async () => {
              try {
                await Notifications.scheduleNotificationAsync({
                  content: {
                    title: "📞 Incoming Call Test",
                    body: "Test User is calling you...",
                    sound: 'default',
                    data: { type: 'incoming_call', call_id: 'test', caller_name: 'Test User' },
                  },
                  trigger: null,
                });
                Alert.alert('Success', 'Call notification sent!');
              } catch (error) {
                Alert.alert('Error', 'Failed to send call notification');
              }
            }}
          >
            <Ionicons name="call" size={20} color={colors.white} />
            <Text style={styles.quickTestButtonText}>Test Call Notification</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.notificationsGrid}>
          {testNotifications.map(renderNotificationButton)}
        </View>

        <View style={styles.note}>
          <Text style={[styles.noteTitle, { color: theme.text }]}>Note:</Text>
          <Text style={[styles.noteText, { color: theme.textSecondary }]}>
            • Notifications appear instantly in-app{'\n'}
            • Push notifications work on physical devices only{'\n'}
            • Check your notification center/badge for push notifications{'\n'}
            • Social notifications (comment/like/share) require the enhanced database schema
          </Text>
        </View>
      </ScrollView>
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.white,
  },
  header: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  backButton: {
    padding: spacing.xs,
  },
  headerTextGroup: {
    flex: 1,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
  },
  headerSubtitle: {
    fontSize: typography.sm,
    color: colors.white,
    opacity: 0.9,
    marginTop: spacing.xs,
  },
  content: {
    flex: 1,
    backgroundColor: colors.white,
  },
  instructions: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.lightGray,
    margin: spacing.lg,
    padding: spacing.lg,
    borderRadius: 12,
    alignItems: 'flex-start',
  },
  instructionsText: {
    flex: 1,
    fontSize: typography.sm,
    color: colors.darkGray,
    lineHeight: 20,
  },
  notificationsGrid: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  notificationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
    borderColor: colors.borderGray,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  cardContent: {
    flex: 1,
  },
  notificationTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  notificationMessage: {
    fontSize: typography.sm,
    color: colors.gray,
    lineHeight: 18,
    marginBottom: spacing.xs,
  },
  notificationType: {
    fontSize: typography.xs,
    color: colors.primary,
    fontWeight: typography.medium,
  },
  loadingIndicator: {
    padding: spacing.sm,
  },
  note: {
    backgroundColor: colors.lightGray,
    margin: spacing.lg,
    padding: spacing.lg,
    borderRadius: 12,
  },
  noteTitle: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  noteText: {
    fontSize: typography.xs,
    color: colors.gray,
    lineHeight: 18,
  },
  quickTestSection: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.sm,
  },
  quickTestButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    borderRadius: 12,
    gap: spacing.sm,
  },
  quickTestButtonText: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
});
