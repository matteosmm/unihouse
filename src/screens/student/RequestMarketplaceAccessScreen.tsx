import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabase';
import { sendBulkPushNotifications } from '../../services/pushNotificationService';
import { colors, typography, spacing, gradients } from '../../theme';
import { Button } from '../../components/Button';

export const RequestMarketplaceAccessScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [hasRequested, setHasRequested] = useState(false);
  const [hasAccess, setHasAccess] = useState(false);

  useEffect(() => {
    checkPermissionStatus();
  }, []);

  const checkPermissionStatus = async () => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('can_upload_marketplace, marketplace_permission_requested')
        .eq('id', user?.id)
        .single();

      if (error) throw error;
      
      setHasAccess(data?.can_upload_marketplace || false);
      setHasRequested(data?.marketplace_permission_requested || false);
    } catch (error) {
      console.error('Error checking permission:', error);
    }
  };

  const requestAccess = async () => {
    setLoading(true);
    try {
      const { error } = await supabase
        .from('users')
        .update({ marketplace_permission_requested: true })
        .eq('id', user?.id);

      if (error) throw error;

      // Notify all admins and ministers
      const { data: admins } = await supabase
        .from('users')
        .select('id')
        .in('role', ['admin', 'minister']);

      if (admins) {
        const title = 'Marketplace Access Request';
        const message = `${user?.full_name} has requested permission to upload items to the marketplace.`;
        const payload = { student_id: user?.id };

        const notifications = admins.map(admin => ({
          user_id: admin.id,
          type: 'marketplace',
          title,
          message,
          data: payload,
          read: false,
        }));

        await supabase.from('notifications').insert(notifications);

        // The row alone only shows in-app; push is what makes it pop.
        await sendBulkPushNotifications(
          admins.map(a => a.id),
          title,
          message,
          { type: 'marketplace', ...payload }
        );
      }

      Alert.alert(
        'Request Sent!',
        'Your request has been sent to the admins. You will be notified once approved.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (error: any) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  if (hasAccess) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <LinearGradient colors={gradients.primary} style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Marketplace Access</Text>
          <View style={{ width: 24 }} />
        </LinearGradient>

        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          <View style={styles.successCard}>
            <View style={styles.successIcon}>
              <Ionicons name="checkmark-circle" size={80} color={colors.success} />
            </View>
            <Text style={styles.successTitle}>Access Granted!</Text>
            <Text style={styles.successMessage}>
              You have permission to upload items to the marketplace.
            </Text>
            <Button
              title="Go to Marketplace"
              onPress={() => navigation.navigate('Marketplace')}
              style={styles.button}
            />
          </View>
        </ScrollView>
      </View>
    );
  }

  if (hasRequested) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <LinearGradient colors={gradients.primary} style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Marketplace Access</Text>
          <View style={{ width: 24 }} />
        </LinearGradient>

        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          <View style={styles.pendingCard}>
            <View style={styles.pendingIcon}>
              <Ionicons name="time" size={80} color={colors.warning} />
            </View>
            <Text style={styles.pendingTitle}>Request Pending</Text>
            <Text style={styles.pendingMessage}>
              Your request is being reviewed by the admins. You will receive a notification once approved.
            </Text>
            <Button
              title="Go Back"
              onPress={() => navigation.goBack()}
              style={styles.button}
            />
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Marketplace Access</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
        <View style={styles.infoCard}>
          <Ionicons name="cart" size={64} color={colors.primary} />
          <Text style={styles.title}>Request Marketplace Upload Access</Text>
          <Text style={styles.description}>
            To upload items to the marketplace, you need permission from an admin. This helps maintain quality and prevent spam.
          </Text>

          <View style={styles.benefitsSection}>
            <Text style={styles.benefitsTitle}>Benefits:</Text>
            <View style={styles.benefit}>
              <Ionicons name="checkmark-circle" size={20} color={colors.success} />
              <Text style={styles.benefitText}>Sell your items to other students</Text>
            </View>
            <View style={styles.benefit}>
              <Ionicons name="checkmark-circle" size={20} color={colors.success} />
              <Text style={styles.benefitText}>Reach a wider audience</Text>
            </View>
            <View style={styles.benefit}>
              <Ionicons name="checkmark-circle" size={20} color={colors.success} />
              <Text style={styles.benefitText}>Safe and verified platform</Text>
            </View>
          </View>

          <View style={styles.requirementsSection}>
            <Text style={styles.requirementsTitle}>Requirements:</Text>
            <View style={styles.requirement}>
              <Ionicons name="person" size={20} color={colors.primary} />
              <Text style={styles.requirementText}>Valid student account</Text>
            </View>
            <View style={styles.requirement}>
              <Ionicons name="shield-checkmark" size={20} color={colors.primary} />
              <Text style={styles.requirementText}>Admin approval required</Text>
            </View>
          </View>

          <Button
            title="Request Access"
            onPress={requestAccess}
            loading={loading}
            style={styles.requestButton}
          />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.lg,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: spacing.lg,
  },
  infoCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.xl,
    alignItems: 'center',
  },
  title: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.black,
    textAlign: 'center',
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  description: {
    fontSize: typography.base,
    color: colors.darkGray,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: spacing.xl,
  },
  benefitsSection: {
    width: '100%',
    marginBottom: spacing.xl,
  },
  benefitsTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.md,
  },
  benefit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  benefitText: {
    fontSize: typography.base,
    color: colors.darkGray,
  },
  requirementsSection: {
    width: '100%',
    marginBottom: spacing.xl,
  },
  requirementsTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.md,
  },
  requirement: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  requirementText: {
    fontSize: typography.base,
    color: colors.darkGray,
  },
  requestButton: {
    width: '100%',
  },
  button: {
    width: '100%',
  },
  successCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.xl,
    alignItems: 'center',
  },
  successIcon: {
    marginBottom: spacing.lg,
  },
  successTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.success,
    marginBottom: spacing.md,
  },
  successMessage: {
    fontSize: typography.base,
    color: colors.darkGray,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  pendingCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.xl,
    alignItems: 'center',
  },
  pendingIcon: {
    marginBottom: spacing.lg,
  },
  pendingTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.warning,
    marginBottom: spacing.md,
  },
  pendingMessage: {
    fontSize: typography.base,
    color: colors.darkGray,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
});
