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

export const TermsConditionsScreen = ({ navigation }: any) => {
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
          <Text style={styles.headerTitle}>Terms & Privacy Policy</Text>
          <View style={{ width: 24 }} />
        </View>
      </LinearGradient>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <View style={styles.iconHeader}>
            <Ionicons name="document-text" size={48} color={colors.primary} />
            <Text style={styles.subtitle}>UniHouse Terms and Conditions</Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>1.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Acceptance of Terms</Text>
              <Text style={styles.sectionText}>
                By accessing and using the UniHouse platform, you agree to comply with and be bound
                by these Terms and Conditions.
              </Text>
              <View style={styles.simpleMeaning}>
                <Ionicons name="bulb" size={16} color={colors.warning} />
                <Text style={styles.simpleMeaningText}>
                  Simple Meaning: If you use UniHouse, you accept these rules.
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>2.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Platform Purpose</Text>
              <Text style={styles.sectionText}>
                UniHouse is a digital platform for displaying, browsing, and managing student
                accommodation listings. UniHouse does not own or manage any of the properties
                listed.
              </Text>
              <View style={styles.simpleMeaning}>
                <Ionicons name="bulb" size={16} color={colors.warning} />
                <Text style={styles.simpleMeaningText}>
                  Simple Meaning: UniHouse helps students find housing, but it doesn't own or run
                  the boarding houses.
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>3.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>User Responsibilities</Text>
              <Text style={styles.subsectionTitle}>For Students:</Text>
              <Text style={styles.sectionText}>
                • Provide accurate information when contacting property owners.{'\n'}
                • Communicate respectfully with landlords.{'\n'}
                • Report suspicious or fake listings.
              </Text>
              <Text style={styles.subsectionTitle}>For Property Owners:</Text>
              <Text style={styles.sectionText}>
                • Upload honest and accurate property details.{'\n'}
                • Update availability regularly.{'\n'}
                • Do not upload misleading photos or prices.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>4.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Content and Listings</Text>
              <Text style={styles.sectionText}>
                Users may submit images, descriptions, and contact details. UniHouse reserves the
                right to review, edit, or remove any content that violates our policies.
              </Text>
              <View style={styles.simpleMeaning}>
                <Ionicons name="bulb" size={16} color={colors.warning} />
                <Text style={styles.simpleMeaningText}>
                  Simple Meaning: Keep your content honest. UniHouse can delete anything that's
                  misleading or inappropriate.
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>5.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Prohibited Conduct</Text>
              <Text style={styles.sectionText}>
                • No fake listings or scams.{'\n'}
                • No illegal activities.{'\n'}
                • No harassment or spam.{'\n'}
                • No stolen or copyrighted content.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>6.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Limitation of Liability</Text>
              <Text style={styles.sectionText}>
                UniHouse is not responsible for disputes, fraud, or loss resulting from user
                interactions.
              </Text>
              <View style={styles.simpleMeaning}>
                <Ionicons name="bulb" size={16} color={colors.warning} />
                <Text style={styles.simpleMeaningText}>
                  Simple Meaning: We provide the platform, but we're not part of your rental
                  agreements.
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>7.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Account Suspension or Removal</Text>
              <Text style={styles.sectionText}>
                We may remove or suspend accounts that violate these Terms — with or without
                warning.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>8.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Privacy Policy</Text>
              <Text style={styles.sectionText}>
                We respect your privacy. Any personal information is handled according to our
                Privacy Policy. We don't sell your data.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>9.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Modifications to Terms</Text>
              <Text style={styles.sectionText}>
                UniHouse may change these Terms at any time. Continued use means you accept the new
                version.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>10.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Governing Law</Text>
              <Text style={styles.sectionText}>
                These Terms are governed by the laws of Zambia. Disputes will follow local legal
                procedures.
              </Text>
            </View>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Last updated: August 5, 2025</Text>
          </View>
        </View>

        {/* Privacy Policy Section */}
        <View style={[styles.card, { marginTop: 0 }]}>
          <View style={styles.iconHeader}>
            <Ionicons name="shield-checkmark" size={48} color={colors.success} />
            <Text style={styles.subtitle}>Privacy Policy</Text>
            <Text style={styles.lastUpdated}>Last Updated: 25 November 2025</Text>
          </View>

          <Text style={styles.introText}>
            Unihouse ("we", "our", or "us") is committed to protecting your privacy. This Privacy Policy explains how we collect, use, store, and protect your information when you use the Unihouse application ("App"), including all related services offered to students, agents, landlords, and business owners at CBU and Northrise University.
          </Text>

          <View style={styles.contactBox}>
            <Text style={styles.contactTitle}>Have questions?</Text>
            <TouchableOpacity onPress={handleEmailPress}>
              <Text style={styles.contactLink}>teamunihouse@gmail.com</Text>
            </TouchableOpacity>
            <Text style={styles.contactPhone}>0777920595</Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>1.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Information We Collect</Text>
              
              <Text style={styles.subsectionTitle}>1.1 Personal Information</Text>
              <Text style={styles.sectionText}>
                We collect the following information during account registration and app usage:{'\n'}
                • Full name{'\n'}
                • Phone number{'\n'}
                • Email address{'\n'}
                • University or affiliation (e.g., CBU, Northrise){'\n'}
                • Profile details you choose to add
              </Text>

              <Text style={styles.subsectionTitle}>1.2 Device & Security Information</Text>
              <Text style={styles.sectionText}>
                To maintain a safe platform and prevent multiple fraudulent accounts, we may collect:{'\n'}
                • IP address{'\n'}
                • Device information (such as phone model or device identifier){'\n\n'}
                This helps us detect suspicious activities, such as creating multiple accounts using the same device.
              </Text>

              <Text style={styles.subsectionTitle}>1.3 Location Information</Text>
              <Text style={styles.sectionText}>
                We may collect general location data (e.g., city or district) to improve search results and user experience. We do not collect precise GPS location unless you give permission.
              </Text>

              <Text style={styles.subsectionTitle}>1.4 Listings & Transaction Information</Text>
              <Text style={styles.sectionText}>
                If you post or interact with:{'\n'}
                • Boarding house listings{'\n'}
                • Bed space{'\n'}
                • Squatting options{'\n'}
                • Business adverts{'\n\n'}
                We may store related images, descriptions, and communications.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>2.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>How We Use Your Information</Text>
              <Text style={styles.sectionText}>
                We use collected information to:{'\n'}
                • Create and manage user accounts{'\n'}
                • Prevent scams, fake listings, and duplicate accounts{'\n'}
                • Facilitate communication between students and landlords/agents{'\n'}
                • Improve app features and user experience{'\n'}
                • Provide customer support{'\n'}
                • Enforce our Terms and Conditions{'\n'}
                • Maintain the security and integrity of the platform{'\n\n'}
                We never sell your personal information.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>3.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Sharing Your Information</Text>
              <Text style={styles.sectionText}>
                We may share your information only with:{'\n'}
                • Service providers who help us operate the app (e.g., cloud hosting, verification services){'\n'}
                • Law enforcement, if required by law or to protect users' safety{'\n'}
                • Other users, but only limited information such as your name or contact number for legitimate app transactions{'\n\n'}
                We do not share sensitive or unnecessary data with third parties.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>4.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Data Security</Text>
              <Text style={styles.sectionText}>
                We use reasonable technical and administrative measures to protect your information, including:{'\n'}
                • Encryption{'\n'}
                • Secure servers{'\n'}
                • Device/IP monitoring for fraud detection{'\n\n'}
                However, no online platform is 100% secure, so we encourage users to be cautious with the information they share.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>5.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Your Rights</Text>
              <Text style={styles.sectionText}>
                Depending on your location, you may have the right to:{'\n'}
                • Access your personal information{'\n'}
                • Edit or update your details{'\n'}
                • Request deletion of your account{'\n'}
                • Withdraw consent where applicable{'\n\n'}
                To exercise these rights, contact us at teamunihouse@gmail.com or 0777920595.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>6.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Children's Privacy</Text>
              <Text style={styles.sectionText}>
                Unihouse is intended for users 18 years and older. We do not knowingly collect information from minors without consent.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>7.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Updates to This Policy</Text>
              <Text style={styles.sectionText}>
                We may update this Privacy Policy from time to time. The updated version will have a new "Last Updated" date and will become effective as soon as it is posted in the app.
              </Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionNumber}>8.</Text>
            <View style={styles.sectionContent}>
              <Text style={styles.sectionTitle}>Contact Us</Text>
              <Text style={styles.sectionText}>
                If you have any questions or concerns about this Privacy Policy, please contact:
              </Text>
              <View style={styles.contactBox}>
                <TouchableOpacity onPress={handleEmailPress}>
                  <Text style={styles.contactLink}>teamunihouse@gmail.com</Text>
                </TouchableOpacity>
                <Text style={styles.contactPhone}>0777920595</Text>
              </View>
            </View>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Last updated: 25 November 2025</Text>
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
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.darkGray,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  lastUpdated: {
    fontSize: typography.sm,
    color: colors.gray,
    marginTop: spacing.xs,
    fontStyle: 'italic',
  },
  introText: {
    fontSize: typography.sm,
    color: colors.darkGray,
    lineHeight: 22,
    marginBottom: spacing.lg,
  },
  contactBox: {
    backgroundColor: colors.primarySoft,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.lg,
    alignItems: 'center',
  },
  contactTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  contactLink: {
    fontSize: typography.base,
    color: colors.primary,
    fontWeight: typography.semibold,
    textDecorationLine: 'underline',
  },
  contactPhone: {
    fontSize: typography.base,
    color: colors.darkGray,
    marginTop: spacing.xs,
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
  subsectionTitle: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.darkGray,
    marginTop: spacing.xs,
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
