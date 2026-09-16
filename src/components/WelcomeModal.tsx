import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  useWindowDimensions,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import { colors, typography, spacing, gradients } from '../theme';
import { useTheme } from '../context/ThemeContext';

interface WelcomeModalProps {
  visible: boolean;
  userName: string;
  onClose: () => void;
}

const features = [
  {
    icon: 'home',
    title: 'Find Your Perfect Home',
    description: 'Browse verified CBU listings for rooms, apartments, and houses. Filter by price, location, and amenities.',
    color: colors.primary,
    badge: 'Popular',
  },
  {
    icon: 'cart',
    title: 'Student Marketplace',
    description: 'Buy and sell textbooks, electronics, furniture, and more. Connect directly with fellow CBU students.',
    color: colors.secondary,
    badge: 'New',
  },
  {
    icon: 'megaphone',
    title: 'Advertise Your Business',
    description: 'Reach 1000+ active students! Affordable advertising packages starting at just K5/week.',
    color: '#9B59B6',
    badge: 'Starting K5',
  },
  {
    icon: 'star',
    title: 'Rate & Review',
    description: 'Share honest reviews and ratings to help the community make informed decisions.',
    color: colors.warning,
    badge: null,
  },
  {
    icon: 'shield-checkmark',
    title: 'Secure Payments',
    description: 'All payments are verified and approved by admin. Your money is safe with escrow protection.',
    color: colors.success,
    badge: 'Verified',
  },
  {
    icon: 'chatbubbles',
    title: '24/7 Support',
    description: 'Need help? Our dedicated support team is available around the clock to assist you.',
    color: colors.info,
    badge: null,
  },
];

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  visible,
  userName,
  onClose,
}) => {
  const { width, height } = useWindowDimensions();
  const { theme, isDarkMode } = useTheme();
  const [currentPage, setCurrentPage] = useState(0);
  
  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const iconRotateAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Animate on page change
  useEffect(() => {
    if (visible) {
      // Reset animations
      fadeAnim.setValue(0);
      slideAnim.setValue(50);
      scaleAnim.setValue(0.8);
      iconRotateAnim.setValue(0);

      // Start animations
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
          easing: Easing.out(Easing.cubic),
        }),
        Animated.spring(slideAnim, {
          toValue: 0,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.timing(iconRotateAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
          easing: Easing.out(Easing.back(1.5)),
        }),
      ]).start();

      // Continuous pulse animation for hero icon
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.1,
            duration: 1500,
            useNativeDriver: true,
            easing: Easing.inOut(Easing.ease),
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1500,
            useNativeDriver: true,
            easing: Easing.inOut(Easing.ease),
          }),
        ])
      ).start();
    }
  }, [visible, currentPage]);

  const handleNext = () => {
    if (currentPage < 2) {
      setCurrentPage(currentPage + 1);
    } else {
      onClose();
    }
  };

  const handleSkip = () => {
    onClose();
  };

  const iconRotate = iconRotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const renderPage = () => {
    switch (currentPage) {
      case 0:
        return (
          <Animated.View 
            style={[
              styles.pageContent,
              {
                opacity: fadeAnim,
                transform: [
                  { translateY: slideAnim },
                  { scale: scaleAnim }
                ]
              }
            ]}
          >
            <Animated.View 
              style={[
                styles.heroSection,
                {
                  transform: [
                    { rotate: iconRotate },
                    { scale: pulseAnim }
                  ]
                }
              ]}
            >
              <LinearGradient
                colors={gradients.primary}
                style={styles.heroGradient}
              >
                <Ionicons name="home-sharp" size={80} color={colors.white} />
              </LinearGradient>
            </Animated.View>

            <Text style={[styles.welcomeTitle, { color: theme.text }]}>
              Welcome to UniHouse! 🎉
            </Text>
            <Text style={[styles.welcomeSubtitle, { color: theme.text }]}>
              Hi {userName}! 👋
            </Text>
            <Text style={[styles.welcomeText, { color: theme.textSecondary }]}>
              Your all-in-one platform for student accommodation, marketplace, and campus life at Copperbelt University.
            </Text>
            <View style={[styles.highlightBox, { backgroundColor: colors.primary + '10', borderColor: colors.primary + '30' }]}>
              <Text style={[styles.highlightText, { color: colors.primary }]}>
                🏠 Find housing • 🛍️ Buy & Sell • 📢 Advertise • 💬 Connect
              </Text>
            </View>

            <View style={styles.statsContainer}>
              <View style={styles.statItem}>
                <Ionicons name="home" size={24} color={colors.primary} />
                <Text style={[styles.statNumber, { color: theme.linkColor }]}>500+</Text>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                  Verified Listings
                </Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Ionicons name="people" size={24} color={colors.secondary} />
                <Text style={[styles.statNumber, { color: theme.linkColor }]}>1000+</Text>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                  Active Students
                </Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Ionicons name="flash" size={24} color={colors.success} />
                <Text style={[styles.statNumber, { color: theme.linkColor }]}>24/7</Text>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]}>
                  Live Support
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.guideCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.guideTitle, { color: theme.text }]}>Quick start tips</Text>
              <View style={styles.guideList}>
                <Text style={[styles.guideItem, { color: theme.textSecondary }]}>• Save favourite listings so agents can reach out faster.</Text>
                <Text style={[styles.guideItem, { color: theme.textSecondary }]}>• Turn on notifications to lock bookings before they expire.</Text>
                <Text style={[styles.guideItem, { color: theme.textSecondary }]}>• Visit the Support tab anytime you need help from our team.</Text>
              </View>
            </View>
          </Animated.View>
        );

      case 1:
        return (
          <Animated.View 
            style={[
              styles.pageContent,
              {
                opacity: fadeAnim,
                transform: [
                  { translateY: slideAnim },
                  { scale: scaleAnim }
                ]
              }
            ]}
          >
            <Text style={[styles.pageTitle, { color: theme.text }]}>
              Discover What You Can Do 💡
            </Text>
            <Text style={[styles.pageSubtitle, { color: theme.textSecondary }]}>
              Everything you need in one powerful app
            </Text>

            <ScrollView
              style={styles.featuresList}
              showsVerticalScrollIndicator={false}
            >
              {features.map((feature, index) => (
                <Animated.View
                  key={index}
                  style={[
                    styles.featureCard,
                    { 
                      backgroundColor: theme.card, 
                      borderColor: theme.border,
                      opacity: fadeAnim,
                      transform: [{
                        translateX: slideAnim.interpolate({
                          inputRange: [0, 50],
                          outputRange: [0, index % 2 === 0 ? -30 : 30],
                        })
                      }]
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.featureIconContainer,
                      { backgroundColor: feature.color + '20' },
                    ]}
                  >
                    <Ionicons
                      name={feature.icon as any}
                      size={28}
                      color={feature.color}
                    />
                  </View>
                  <View style={styles.featureContent}>
                    <View style={styles.featureTitleRow}>
                      <Text style={[styles.featureTitle, { color: theme.text }]}>
                        {feature.title}
                      </Text>
                      {feature.badge && (
                        <View style={[styles.badge, { backgroundColor: feature.color }]}>
                          <Text style={styles.badgeText}>{feature.badge}</Text>
                        </View>
                      )}
                    </View>
                    <Text
                      style={[
                        styles.featureDescription,
                        { color: theme.textSecondary },
                      ]}
                    >
                      {feature.description}
                    </Text>
                  </View>
                </Animated.View>
              ))}
            </ScrollView>

            <View
              style={[
                styles.guideCard,
                { backgroundColor: colors.primary + '10', borderColor: colors.primary + '25' },
              ]}
            >
              <Text style={[styles.guideTitle, { color: colors.primaryDark }]}>Need inspiration?</Text>
              <Text style={[styles.guideItem, { color: colors.primaryDark }]}>Browse the Discover tab daily to catch fresh housing drops and trending marketplace deals curated for you.</Text>
            </View>
          </Animated.View>
        );

      case 2:
        return (
          <Animated.View 
            style={[
              styles.pageContent,
              {
                opacity: fadeAnim,
                transform: [
                  { translateY: slideAnim },
                  { scale: scaleAnim }
                ]
              }
            ]}
          >
            <Animated.View 
              style={[
                styles.heroSection,
                {
                  transform: [
                    { scale: pulseAnim }
                  ]
                }
              ]}
            >
              <LinearGradient
                colors={gradients.lightBlue}
                style={styles.heroGradient}
              >
                <Ionicons name="rocket" size={80} color={colors.primary} />
              </LinearGradient>
            </Animated.View>

            <Text style={[styles.pageTitle, { color: theme.text }]}>
              You're All Set! 🚀
            </Text>
            <Text style={[styles.pageSubtitle, { color: theme.textSecondary }]}>
              Follow these simple steps to get started
            </Text>

            <View style={styles.stepsList}>
              <Animated.View 
                style={[
                  styles.stepItem,
                  {
                    opacity: fadeAnim,
                    transform: [{ translateX: slideAnim }]
                  }
                ]}
              >
                <LinearGradient
                  colors={[colors.primary, colors.secondary]}
                  style={styles.stepNumber}
                >
                  <Text style={styles.stepNumberText}>1</Text>
                </LinearGradient>
                <View style={styles.stepContent}>
                  <Text style={[styles.stepTitle, { color: theme.text }]}>
                    Complete Your Profile 👤
                  </Text>
                  <Text
                    style={[styles.stepDescription, { color: theme.textSecondary }]}
                  >
                    Add your photo, contact info, and verify your CBU student ID to build trust
                  </Text>
                </View>
              </Animated.View>

              <Animated.View 
                style={[
                  styles.stepItem,
                  {
                    opacity: fadeAnim,
                    transform: [{ translateX: slideAnim }]
                  }
                ]}
              >
                <LinearGradient
                  colors={[colors.secondary, '#9B59B6']}
                  style={styles.stepNumber}
                >
                  <Text style={styles.stepNumberText}>2</Text>
                </LinearGradient>
                <View style={styles.stepContent}>
                  <Text style={[styles.stepTitle, { color: theme.text }]}>
                    Explore & Discover 🔍
                  </Text>
                  <Text
                    style={[styles.stepDescription, { color: theme.textSecondary }]}
                  >
                    Browse accommodation, marketplace items, and campus ads. Use filters to find exactly what you need
                  </Text>
                </View>
              </Animated.View>

              <Animated.View 
                style={[
                  styles.stepItem,
                  {
                    opacity: fadeAnim,
                    transform: [{ translateX: slideAnim }]
                  }
                ]}
              >
                <LinearGradient
                  colors={['#9B59B6', colors.success]}
                  style={styles.stepNumber}
                >
                  <Text style={styles.stepNumberText}>3</Text>
                </LinearGradient>
                <View style={styles.stepContent}>
                  <Text style={[styles.stepTitle, { color: theme.text }]}>
                    Connect & Book 💰
                  </Text>
                  <Text
                    style={[styles.stepDescription, { color: theme.textSecondary }]}
                  >
                    Chat with landlords or sellers, make secure payments, and enjoy admin-verified transactions
                  </Text>
                </View>
              </Animated.View>
            </View>

            <View
              style={[
                styles.tipCard,
                { backgroundColor: colors.success + '15', borderColor: colors.success + '30' },
              ]}
            >
              <Ionicons name="notifications" size={24} color={colors.success} />
              <Text style={[styles.tipText, { color: colors.success }]}>
                💡 Enable push notifications to never miss important messages, booking updates, or new listings!
              </Text>
            </View>
          </Animated.View>
        );

      default:
        return null;
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={onClose}
    >
      <BlurView intensity={isDarkMode ? 40 : 20} style={styles.modalOverlay}>
        <View
          style={[
            styles.modalContainer,
            { width: Math.min(500, Math.max(280, width - spacing.xl)), maxHeight: height * 0.85 },
            { backgroundColor: theme.background },
          ]}
        >
          {/* Close Button */}
          <TouchableOpacity style={styles.closeButton} onPress={handleSkip}>
            <Ionicons name="close" size={24} color={theme.textSecondary} />
          </TouchableOpacity>

          {/* Content */}
          {renderPage()}

          {/* Pagination Dots */}
          <View style={styles.pagination}>
            {[0, 1, 2].map((index) => (
              <View
                key={index}
                style={[
                  styles.paginationDot,
                  currentPage === index
                    ? styles.paginationDotActive
                    : { backgroundColor: theme.border },
                ]}
              />
            ))}
          </View>

          {/* Action Buttons */}
          <View style={styles.actionButtons}>
            {currentPage < 2 && (
              <TouchableOpacity
                style={styles.skipButton}
                onPress={handleSkip}
              >
                <Text style={[styles.skipButtonText, { color: theme.textSecondary }]}>
                  Skip
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[
                styles.nextButton,
                currentPage < 2 ? styles.nextButtonSmall : styles.nextButtonFull,
              ]}
              onPress={handleNext}
            >
              <LinearGradient
                colors={gradients.primary}
                style={styles.nextButtonGradient}
              >
                <Text style={styles.nextButtonText}>
                  {currentPage < 2 ? 'Next' : 'Get Started'}
                </Text>
                <Ionicons
                  name={currentPage < 2 ? 'arrow-forward' : 'checkmark'}
                  size={20}
                  color={colors.white}
                />
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </BlurView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  modalContainer: {
    maxWidth: 500,
    borderRadius: 24,
    padding: spacing.xl,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },
  closeButton: {
    position: 'absolute',
    top: spacing.lg,
    right: spacing.lg,
    zIndex: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageContent: {
    flex: 1,
    alignItems: 'center',
    paddingTop: spacing.md,
  },
  heroSection: {
    marginBottom: spacing.xl,
  },
  heroGradient: {
    width: 140,
    height: 140,
    borderRadius: 70,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
  welcomeTitle: {
    fontSize: typography['3xl'],
    fontWeight: typography.bold,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  welcomeSubtitle: {
    fontSize: typography.xl,
    fontWeight: typography.semibold,
    textAlign: 'center',
    marginBottom: spacing.md,
  },
  welcomeText: {
    fontSize: typography.base,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: spacing.xl,
    paddingHorizontal: spacing.md,
  },
  statsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    paddingVertical: spacing.lg,
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  statLabel: {
    fontSize: typography.sm,
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: colors.lightGray,
  },
  pageTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  pageSubtitle: {
    fontSize: typography.base,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  featuresList: {
    width: '100%',
    maxHeight: 380,
  },
  featureCard: {
    flexDirection: 'row',
    padding: spacing.md,
    borderRadius: 16,
    marginBottom: spacing.md,
    borderWidth: 1,
    gap: spacing.md,
  },
  featureIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureContent: {
    flex: 1,
    justifyContent: 'center',
  },
  featureTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    marginBottom: spacing.xs,
  },
  featureDescription: {
    fontSize: typography.sm,
    lineHeight: 18,
  },
  stepsList: {
    width: '100%',
    gap: spacing.lg,
    marginBottom: spacing.xl,
  },
  stepItem: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  stepNumber: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.white,
  },
  stepContent: {
    flex: 1,
  },
  stepTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    marginBottom: spacing.xs,
  },
  stepDescription: {
    fontSize: typography.sm,
    lineHeight: 20,
  },
  tipCard: {
    flexDirection: 'row',
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    gap: spacing.sm,
    alignItems: 'center',
  },
  tipText: {
    flex: 1,
    fontSize: typography.sm,
    fontWeight: typography.medium,
    lineHeight: 18,
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    marginVertical: spacing.lg,
  },
  paginationDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  paginationDotActive: {
    width: 24,
    backgroundColor: colors.primary,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  skipButton: {
    flex: 1,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipButtonText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  nextButton: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  nextButtonSmall: {
    flex: 2,
  },
  nextButtonFull: {
    flex: 1,
  },
  nextButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  nextButtonText: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.white,
  },
  highlightBox: {
    padding: spacing.md,
    borderRadius: 12,
    borderWidth: 1,
    marginVertical: spacing.md,
    width: '100%',
  },
  highlightText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    textAlign: 'center',
    lineHeight: 20,
  },
  featureTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
    flexWrap: 'wrap',
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs / 2,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: typography.xs,
    fontWeight: typography.bold,
    color: colors.white,
  },
});
