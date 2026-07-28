import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, typography, spacing, gradients } from '../theme';

export const PrivacyPolicyScreen = ({ navigation }: any) => {
  const handleEmailPress = () => {
    Linking.openURL('mailto:teamunihouse@gmail.com');
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Privacy Policy</Text>
          <View style={{ width: 24 }} />
        </View>
      </LinearGradient>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <View style={styles.iconHeader}>
            <Ionicons name="shield-checkmark" size={48} color={colors.primary} />
            <Text style={styles.subtitle}>Your Privacy Matters to Us</Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>1.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Information We Collect</Text>
              <Text style={styles.sectionText}>
                We collect information you provide directly to us, such as when you fill out forms,
                contact property owners, or communicate with our team. This may include your name,
                email address, phone number, and any other details you choose to provide.
              </Text>
              <View style={styles.simpleMeaning}>
                <Ionicons name="bulb" size={16} color={colors.warning} />
                <Text style={styles.simpleMeaningText}>
                  Simple Meaning: We only collect what you give us.
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>2.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>How We Use Your Information</Text>
              <Text style={styles.sectionText}>
                • To connect students with property owners.{'\n'}
                • To respond to your inquiries and provide support.{'\n'}
                • To improve our platform and services.
              </Text>
              <View style={styles.simpleMeaning}>
                <Ionicons name="bulb" size={16} color={colors.warning} />
                <Text style={styles.simpleMeaningText}>
                  Simple Meaning: We use your info to help you find housing and make our service
                  better.
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>3.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Sharing of Information</Text>
              <Text style={styles.sectionText}>
                We do not sell your personal information. We may share your details with property
                owners only when you request to contact them or book a viewing.
              </Text>
              <View style={styles.simpleMeaning}>
                <Ionicons name="bulb" size={16} color={colors.warning} />
                <Text style={styles.simpleMeaningText}>
                  Simple Meaning: We don't sell your data. We only share it when you want to
                  contact a landlord.
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>4.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Data Security</Text>
              <Text style={styles.sectionText}>
                We take reasonable measures to protect your information from unauthorized access,
                loss, or misuse. However, no online platform can guarantee absolute security.
              </Text>
              <View style={styles.simpleMeaning}>
                <Ionicons name="bulb" size={16} color={colors.warning} />
                <Text style={styles.simpleMeaningText}>
                  Simple Meaning: We do our best to keep your info safe.
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>5.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Cookies & Tracking</Text>
              <Text style={styles.sectionText}>
                We may use cookies to improve your experience on our site. You can disable cookies
                in your browser settings.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>6.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Your Rights</Text>
              <Text style={styles.sectionText}>
                • You can request to view, update, or delete your personal information at any time.
                {'\n'}• Contact us at{' '}
                <Text style={styles.link} onPress={handleEmailPress}>
                  teamunihouse@gmail.com
                </Text>{' '}
                for any privacy requests.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>7.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Changes to This Policy</Text>
              <Text style={styles.sectionText}>
                We may update this Privacy Policy from time to time. We'll post any changes on this
                page. Continued use of UniHouse means you accept the updated policy.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>8.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Contact Us</Text>
              <Text style={styles.sectionText}>
                If you have questions about this Privacy Policy, please email us at{' '}
                <Text style={styles.link} onPress={handleEmailPress}>
                  teamunihouse@gmail.com
                </Text>
                .
              </Text>
            </View>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Last updated: August 5, 2025</Text>
          </View>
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
    paddingTop: 50,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
  },
  content: {
    flex: 1,
  },
  card: {
    backgroundColor: colors.white,
    margin: spacing.lg,
    borderRadius: 16,
    padding: spacing.lg,
  },
  iconHeader: {
    alignItems: 'center',
    marginBottom: spacing.xl,
  },
  subtitle: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.darkGray,
    marginTop: spacing.sm,
  },
  section: {
    flexDirection: 'row',
    marginBottom: spacing.lg,
  },
  sectionNumber: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.primary,
    marginRight: spacing.sm,
    width: 24,
  },
  sectionContent: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  sectionText: {
    fontSize: typography.sm,
    color: colors.darkGray,
    lineHeight: 22,
    marginBottom: spacing.sm,
  },
  simpleMeaning: {
    flexDirection: 'row',
    backgroundColor: colors.backgroundGray,
    padding: spacing.sm,
    borderRadius: 8,
    gap: spacing.xs,
    alignItems: 'flex-start',
  },
  simpleMeaningText: {
    flex: 1,
    fontSize: typography.sm,
    color: colors.darkGray,
    fontStyle: 'italic',
  },
  link: {
    color: colors.primary,
    textDecorationLine: 'underline',
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.borderGray,
    paddingTop: spacing.md,
    marginTop: spacing.md,
    alignItems: 'center',
  },
  footerText: {
    fontSize: typography.sm,
    color: colors.gray,
    fontStyle: 'italic',
  },
});
