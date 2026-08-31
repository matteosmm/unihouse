import React, { useState } from 'react';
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
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { sendPushNotification, shouldAppSendPush } from '../../services/pushNotificationService';
import { colors, typography, spacing, gradients } from '../../theme';

export const ApplyAdvertisingScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [durationWeeks, setDurationWeeks] = useState('1');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!durationWeeks || parseInt(durationWeeks) < 1) {
      Alert.alert('Error', 'Please enter a valid duration (minimum 1 week)');
      return;
    }

    setLoading(true);

    try {
      // Create advertising application (FREE - no payment required)
      const { data: applicationData, error: applicationError } = await supabase
        .from('advertising_applications')
        .insert({
          student_id: user?.id,
          duration_weeks: parseInt(durationWeeks),
          amount_paid: 0,
          payment_proof_url: null,
          payment_phone: null,
          status: 'pending',
        })
        .select()
        .single();

      if (applicationError) throw applicationError;

      // Create notification for admins
      const { data: admins } = await supabase
        .from('users')
        .select('id')
        .eq('role', 'admin');

      if (admins) {
        for (const admin of admins) {
          await supabase.rpc('create_notification', {
            p_user_id: admin.id,
            p_type: 'advertising',
            p_title: 'Advertising Application',
            p_message: `${user?.full_name} has applied for advertising (${durationWeeks} week${parseInt(durationWeeks) > 1 ? 's' : ''})`,
            p_data: { application_id: applicationData.id },
          });
          
          if (await shouldAppSendPush()) {
            await sendPushNotification(
              admin.id,
              '📢 New Ad Application',
              `${user?.full_name} has applied for advertising (${durationWeeks} week${parseInt(durationWeeks) > 1 ? 's' : ''})`,
              { type: 'advertising', application_id: applicationData.id }
            );
          }
        }
      }

      Alert.alert(
        'Success',
        'Your advertising application has been submitted! You will be notified once it is approved.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (error: any) {
      console.error('Error submitting application:', error);
      Alert.alert('Error', error.message || 'Failed to submit application');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Apply for Advertising</Text>
          <View style={{ width: 24 }} />
        </View>
      </LinearGradient>

      <ScrollView style={[styles.content, { backgroundColor: theme.background }]} showsVerticalScrollIndicator={false}>
        <View style={styles.infoCard}>
          <LinearGradient colors={gradients.lightBlue} style={styles.infoGradient}>
            <Ionicons name="gift" size={32} color={colors.primary} />
            <Text style={styles.infoTitle}>FREE Advertising!</Text>
            <Text style={[styles.infoText, { color: theme.text }]}>
              • Advertise your business to thousands of students{'\n'}
              • Your ad will be displayed on the home screen{'\n'}
              • Completely FREE - No payment required{'\n'}
              • Admin approval required{'\n'}
              • Ad expires automatically after duration
            </Text>
          </LinearGradient>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Advertising Duration</Text>
          <View style={styles.durationContainer}>
            {[1, 2, 4, 8].map((weeks) => (
              <TouchableOpacity
                key={weeks}
                style={[
                  styles.durationOption,
                  { backgroundColor: theme.card },
                  durationWeeks === weeks.toString() && styles.durationOptionActive,
                ]}
                onPress={() => setDurationWeeks(weeks.toString())}
              >
                <Text
                  style={[
                    styles.durationWeeks,
                    { color: theme.textSecondary },
                    durationWeeks === weeks.toString() && styles.durationWeeksActive,
                  ]}
                >
                  {weeks} {weeks === 1 ? 'Week' : 'Weeks'}
                </Text>
                <Text
                  style={[
                    styles.durationPrice,
                    { color: theme.text },
                    durationWeeks === weeks.toString() && styles.durationPriceActive,
                  ]}
                >
                  FREE
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Input
            label="Custom Duration (weeks)"
            placeholder="Enter number of weeks"
            value={durationWeeks}
            onChangeText={setDurationWeeks}
            keyboardType="numeric"
          />
        </View>

        <View style={[styles.summaryCard, { backgroundColor: theme.card }]}>
          <Text style={[styles.summaryTitle, { color: theme.text }]}>Application Summary</Text>
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Duration:</Text>
            <Text style={[styles.summaryValue, { color: theme.text }]}>{durationWeeks} week(s)</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={[styles.summaryLabel, { color: theme.textSecondary }]}>Cost:</Text>
            <Text style={[styles.summaryValue, { color: colors.success }]}>FREE</Text>
          </View>
        </View>

        <Button
          title="Submit Application"
          onPress={handleSubmit}
          loading={loading}
          style={styles.submitButton}
        />

        <Text style={[styles.disclaimer, { color: theme.textSecondary }]}>
          * Your application will be reviewed by an admin. You will receive a notification once approved.
          After approval, you can create and manage your advertisement.
        </Text>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingTop: spacing['3xl'], paddingBottom: spacing.lg, paddingHorizontal: spacing.lg },
  headerContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold, color: colors.white },
  content: { flex: 1, padding: spacing.lg },
  infoCard: { borderRadius: 16, overflow: 'hidden', marginBottom: spacing.lg },
  infoGradient: { padding: spacing.lg, alignItems: 'center' },
  infoTitle: { fontSize: typography.xl, fontWeight: typography.bold, color: colors.primary, marginTop: spacing.sm, marginBottom: spacing.md },
  infoText: { fontSize: typography.base, lineHeight: 24, textAlign: 'center' },
  section: { marginBottom: spacing.xl },
  sectionTitle: { fontSize: typography.lg, fontWeight: typography.bold, marginBottom: spacing.sm },
  durationContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  durationOption: { flex: 1, minWidth: '45%', borderWidth: 2, borderColor: colors.borderGray, borderRadius: 12, padding: spacing.md, alignItems: 'center' },
  durationOptionActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight + '10' },
  durationWeeks: { fontSize: typography.base, fontWeight: typography.semibold, marginBottom: spacing.xs },
  durationWeeksActive: { color: colors.primary },
  durationPrice: { fontSize: typography.xl, fontWeight: typography.bold },
  durationPriceActive: { color: colors.primary },
  summaryCard: { borderRadius: 12, padding: spacing.lg, marginBottom: spacing.lg },
  summaryTitle: { fontSize: typography.lg, fontWeight: typography.bold, marginBottom: spacing.md },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  summaryLabel: { fontSize: typography.base },
  summaryValue: { fontSize: typography.base, fontWeight: typography.semibold },
  submitButton: { marginBottom: spacing.md },
  disclaimer: { fontSize: typography.sm, textAlign: 'center', lineHeight: 20, marginBottom: spacing.xl },
});
