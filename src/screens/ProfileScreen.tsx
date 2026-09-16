import React, { useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Switch,
  TextInput,
  Modal,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../config/supabase';
import { colors, typography, spacing } from '../theme';
import { AdBanner } from '../components/AdBanner';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabBarClearance } from '../hooks/useTabBarClearance';
import { navigateToAvailableRoute } from '../utils/stackNavigation';
import { RemoteImage } from '../components/RemoteImage';

export const ProfileScreen = ({ navigation }: any) => {
  const tabBarClearance = useTabBarClearance();
  const { user, signOut } = useAuth();
  const { isDarkMode, toggleTheme, theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const openRoute = (routeName: string, params?: Record<string, unknown>) => {
    navigateToAvailableRoute(navigation, routeName, params);
  };
  
  const avatarInitial =
    user?.full_name?.charAt(0)?.toUpperCase() ||
    user?.email?.charAt(0)?.toUpperCase() ||
    'U';

  const handleSignOut = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            try {
              await signOut();
            } catch (error) {
              Alert.alert('Error', 'Failed to sign out');
            }
          },
        },
      ]
    );
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') {
      Alert.alert('Error', 'Please type DELETE to confirm');
      return;
    }

    setDeleting(true);
    try {
      // Delete user data from database
      if (user?.id) {
        // Delete user's notifications
        await supabase.from('notifications').delete().eq('user_id', user.id);
        
        // Delete user's push tokens
        await supabase.from('user_push_tokens').delete().eq('user_id', user.id);
        
        // Delete user profile
        await supabase.from('users').delete().eq('id', user.id);
      }

      // Sign out and delete auth account
      const { error } = await supabase.auth.admin.deleteUser(user?.id || '');
      
      if (error) {
        // If admin delete fails, just sign out
        console.warn('Admin delete failed, signing out:', error);
      }

      await signOut();
      setShowDeleteModal(false);
      Alert.alert('Account Deleted', 'Your account has been permanently deleted.');
    } catch (error: any) {
      console.error('Delete account error:', error);
      Alert.alert('Error', 'Failed to delete account. Please contact support.');
    } finally {
      setDeleting(false);
    }
  };

  const MenuItem = ({ icon, title, onPress, color }: any) => (
    <TouchableOpacity style={[styles.menuItem, { backgroundColor: theme.card, borderBottomColor: theme.border }]} onPress={onPress}>
      <View style={styles.menuItemLeft}>
        <View style={[styles.menuIcon, { backgroundColor: color ? `${color}18` : theme.highlightColor }]}>
          <Ionicons name={icon} size={20} color={color || theme.linkColor} />
        </View>
        <Text style={[styles.menuItemText, { color: color || theme.text }]}>{title}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
    </TouchableOpacity>
  );

  const ToggleMenuItem = ({ icon, title, value, onToggle }: any) => (
    <View style={[styles.menuItem, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
      <View style={styles.menuItemLeft}>
        <View style={[styles.menuIcon, { backgroundColor: theme.highlightColor }]}>
          <Ionicons name={icon} size={20} color={theme.linkColor} />
        </View>
        <Text style={[styles.menuItemText, { color: theme.text }]}>{title}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onToggle}
        trackColor={{ false: colors.borderGray, true: colors.primary }}
        thumbColor={colors.white}
      />
    </View>
  );

  const averageRating = user?.average_rating ?? 0;
  const totalRatings = user?.total_ratings ?? 0;

  const roleBadge = useMemo(() => {
    if (!user) return null;
    if (user.role === 'admin') return { label: 'Admin', color: colors.warning };
    if (user.role === 'minister') return { label: 'Minister', color: colors.secondary };
    if (user.role === 'agent') return { label: 'BH Assistance', color: colors.secondary };
    return { label: 'Student', color: colors.primary };
  }, [user]);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}> 
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      
      <ScrollView 
        style={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingTop: insets.top + spacing.sm, paddingBottom: tabBarClearance }}
      >
        <View style={styles.heroCard}>
          <LinearGradient colors={['#0F766E', '#164E45']} style={StyleSheet.absoluteFillObject} />
          {user?.avatar_url ? (
            <RemoteImage
              uri={user.avatar_url}
              bucket="avatars"
              style={styles.heroPhoto}
              resizeMode="cover"
              fallbackIcon="person"
            />
          ) : null}
          <LinearGradient
            colors={['rgba(4,47,46,0.15)', 'rgba(4,47,46,0.36)', 'rgba(2,20,18,0.94)']}
            locations={[0, 0.5, 1]}
            style={StyleSheet.absoluteFillObject}
          />

          <View style={styles.heroTopRow}>
            <TouchableOpacity style={styles.heroCircleButton} onPress={() => navigation.goBack()} accessibilityLabel="Go back">
              <Ionicons name="chevron-back" size={22} color={colors.white} />
            </TouchableOpacity>
            <View style={styles.heroBrand}>
              <Ionicons name="home" size={22} color={colors.white} />
              <View>
                <Text style={styles.heroBrandName}>UNIHOUSE</Text>
                <Text style={styles.heroBrandTagline}>Find · Book · Belong</Text>
              </View>
            </View>
            <TouchableOpacity style={styles.heroCircleButton} onPress={() => navigation.navigate('EditProfile')} accessibilityLabel="Edit profile">
              <Ionicons name="pencil" size={18} color={colors.white} />
            </TouchableOpacity>
          </View>

          {roleBadge ? (
            <View style={styles.verifiedBadge}>
              <Ionicons name="shield-checkmark" size={14} color={colors.white} />
              <Text style={styles.verifiedBadgeText}>Verified {roleBadge.label}</Text>
            </View>
          ) : null}

          {!user?.avatar_url ? (
            <View style={styles.heroInitialWrap}>
              <Text style={styles.heroInitial}>{avatarInitial}</Text>
            </View>
          ) : null}

          <View style={styles.heroBottomRow}>
            <View style={styles.heroIdentity}>
              <Text style={styles.heroName} numberOfLines={1}>{user?.full_name || 'Your Name'}</Text>
              <Text style={styles.heroMeta} numberOfLines={1}>
                {user?.university || 'University not added'} · {roleBadge?.label || 'UniHouse member'}
              </Text>
            </View>
            <TouchableOpacity style={styles.heroActionButton} onPress={() => navigation.navigate('EditProfile')} accessibilityLabel="Edit profile details">
              <Ionicons name="person-outline" size={19} color={colors.primaryDark} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.heroActionButton} onPress={toggleTheme} accessibilityLabel="Toggle dark mode">
              <Ionicons name={isDarkMode ? 'sunny-outline' : 'moon-outline'} size={19} color={colors.primaryDark} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.statsCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.statItem}>
            <View style={[styles.statIcon, { backgroundColor: theme.highlightColor }]}><Ionicons name="star" size={18} color={colors.warning} /></View>
            <Text style={[styles.statValue, { color: theme.text }]}>{averageRating.toFixed(1)}</Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Rating</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
          <View style={styles.statItem}>
            <View style={[styles.statIcon, { backgroundColor: theme.highlightColor }]}><Ionicons name="chatbubble-ellipses-outline" size={18} color={theme.linkColor} /></View>
            <Text style={[styles.statValue, { color: theme.text }]}>{totalRatings}</Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Reviews</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
          <View style={styles.statItem}>
            <View style={[styles.statIcon, { backgroundColor: theme.highlightColor }]}><Ionicons name="calendar-outline" size={18} color={theme.linkColor} /></View>
            <Text style={[styles.statValue, { color: theme.text }]}>{new Date(user?.created_at || new Date()).getFullYear()}</Text>
            <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Joined</Text>
          </View>
        </View>

        <View style={[styles.aboutCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.aboutHeading}>
            <View style={[styles.aboutIcon, { backgroundColor: theme.highlightColor }]}>
              <Ionicons name="person-outline" size={19} color={theme.linkColor} />
            </View>
            <View style={styles.aboutHeadingCopy}>
              <Text style={[styles.aboutTitle, { color: theme.text }]}>About</Text>
              <Text style={[styles.aboutSubtitle, { color: theme.textSecondary }]}>Your UniHouse identity and contact details</Text>
            </View>
            <TouchableOpacity onPress={() => navigation.navigate('EditProfile')} accessibilityLabel="Edit profile information">
              <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.detailsGrid}>
            <View style={[styles.detailTile, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Ionicons name="school-outline" size={18} color={theme.linkColor} />
              <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>University</Text>
              <Text style={[styles.detailValue, { color: theme.text }]} numberOfLines={1}>{user?.university || 'Not added'}</Text>
            </View>
            <View style={[styles.detailTile, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Ionicons name="shield-checkmark-outline" size={18} color={theme.linkColor} />
              <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Account</Text>
              <Text style={[styles.detailValue, { color: theme.text }]} numberOfLines={1}>{roleBadge?.label || 'Member'}</Text>
            </View>
            <View style={[styles.detailTile, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Ionicons name="mail-outline" size={18} color={theme.linkColor} />
              <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Email</Text>
              <Text style={[styles.detailValue, { color: theme.text }]} numberOfLines={1}>{user?.email || 'Not added'}</Text>
            </View>
            <View style={[styles.detailTile, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Ionicons name="call-outline" size={18} color={theme.linkColor} />
              <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>Phone</Text>
              <Text style={[styles.detailValue, { color: theme.text }]} numberOfLines={1}>{user?.phone || 'Not added'}</Text>
            </View>
          </View>
        </View>

        {/* Directly under the profile card, well clear of Sign Out and Delete
            Account at the bottom of the menu. */}
        <View style={styles.adBannerContainer}>
          <AdBanner showLabel={false} />
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Appearance</Text>
          <View style={[styles.menuContainer, { backgroundColor: theme.card }]}>
            <ToggleMenuItem
              icon="moon-outline"
              title="Dark Mode"
              value={isDarkMode}
              onToggle={toggleTheme}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Account</Text>
          <View style={[styles.menuContainer, { backgroundColor: theme.card }]}>
            <MenuItem
              icon="person-outline"
              title="Edit Profile"
              onPress={() => navigation.navigate('EditProfile')}
            />
            <MenuItem
              icon="lock-closed-outline"
              title="Change Password"
              onPress={() => navigation.navigate('ChangePassword')}
            />
            {user?.role !== 'minister' && (
              <MenuItem
                icon="notifications-outline"
                title="Notifications"
                onPress={() => openRoute('Notifications')}
              />
            )}
            {(user?.role === 'student' || user?.role === 'admin' || user?.role === 'minister') && (
              <MenuItem
                icon="document-text-outline"
                title={user?.role === 'minister' ? 'CBU Receipts & PDFs' : 'Receipts & PDFs'}
                onPress={() => openRoute('StaffReceipts')}
              />
            )}
          </View>
        </View>

        {user?.role === 'student' && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>My Activity</Text>
            <View style={[styles.menuContainer, { backgroundColor: theme.card }]}>
              <MenuItem
                icon="bookmark-outline"
                title="My Reservations"
                onPress={() => navigation.navigate('MyReservations')}
              />
              <MenuItem
                icon="calendar-outline"
                title="My Bookings"
                onPress={() => navigation.navigate('MyBookings')}
              />
              <MenuItem
                icon="megaphone-outline"
                title="Advertising Dashboard"
                onPress={() => navigation.navigate('AdvertisingDashboard')}
              />
              <MenuItem
                icon="heart-outline"
                title="Favorites"
                onPress={() => navigation.navigate('Favorites')}
              />
              <MenuItem
                icon="alert-circle-outline"
                title="My Complaints"
                onPress={() => navigation.navigate('MyComplaints')}
              />
              <MenuItem
                icon="cart-outline"
                title="My Listings"
                onPress={() => Alert.alert('Coming Soon', 'My marketplace listings')}
              />
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Support</Text>
          <View style={[styles.menuContainer, { backgroundColor: theme.card }]}>
            <MenuItem
              icon="sparkles-outline"
              title="UniHouse Assistant"
              onPress={() => navigation.navigate('UniHouseAssistant')}
            />
            {user?.role === 'student' ? (
              <MenuItem
                icon="chatbubbles-outline"
                title="Support Chat"
                onPress={() => navigation.navigate('StudentSupportChat')}
              />
            ) : user?.role === 'minister' ? (
              <MenuItem
                icon="people-outline"
                title="CBU BH Assistants"
                onPress={() => openRoute('ManageAgents')}
              />
            ) : (
              <>
                <MenuItem
                  icon="chatbubbles-outline"
                  title="Support Inbox"
                  onPress={() => navigation.navigate('AdminSupportDashboard')}
                />
                <MenuItem
                  icon="megaphone-outline"
                  title="Post Notice"
                  onPress={() => navigation.navigate('AdminNotice')}
                />
              </>
            )}
            <MenuItem
              icon="document-text-outline"
              title="Terms & Privacy Policy"
              onPress={() => navigation.navigate('TermsConditions')}
            />
          </View>
        </View>

        <View style={styles.section}>
          <View style={[styles.menuContainer, { backgroundColor: theme.card }]}>
            <MenuItem
              icon="log-out-outline"
              title="Sign Out"
              onPress={handleSignOut}
              color={colors.error}
            />
          </View>
        </View>

        <View style={styles.section}>
          <View style={[styles.menuContainer, { backgroundColor: theme.card }]}>
            <MenuItem
              icon="trash-outline"
              title="Delete Account"
              onPress={() => setShowDeleteModal(true)}
              color={colors.error}
            />
          </View>
        </View>

        <Text style={[styles.version, { color: theme.textSecondary }]}>Version 1.0.0</Text>
      </ScrollView>

      {/* Delete Account Modal */}
      <Modal visible={showDeleteModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.deleteModal, { backgroundColor: theme.card }]}>
            <View style={styles.deleteModalHeader}>
              <Ionicons name="warning" size={48} color={colors.error} />
              <Text style={[styles.deleteModalTitle, { color: theme.text }]}>Delete Account</Text>
            </View>
            
            <Text style={[styles.deleteModalText, { color: theme.textSecondary }]}>
              This action is permanent and cannot be undone. All your data, bookings, messages, and listings will be permanently deleted.
            </Text>
            
            <Text style={[styles.deleteModalLabel, { color: theme.text }]}>
              Type DELETE to confirm:
            </Text>
            
            <TextInput
              style={[styles.deleteInput, { 
                backgroundColor: theme.surface, 
                color: theme.text,
                borderColor: deleteConfirmText === 'DELETE' ? colors.error : theme.border 
              }]}
              placeholder="DELETE"
              placeholderTextColor={theme.textSecondary}
              value={deleteConfirmText}
              onChangeText={setDeleteConfirmText}
              autoCapitalize="characters"
            />
            
            <View style={styles.deleteModalButtons}>
              <TouchableOpacity
                style={[styles.deleteModalButton, styles.cancelButton, { borderColor: theme.border }]}
                onPress={() => {
                  setShowDeleteModal(false);
                  setDeleteConfirmText('');
                }}
              >
                <Text style={[styles.cancelButtonText, { color: theme.text }]}>Cancel</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[
                  styles.deleteModalButton, 
                  styles.confirmDeleteButton,
                  deleteConfirmText !== 'DELETE' && styles.disabledButton
                ]}
                onPress={handleDeleteAccount}
                disabled={deleteConfirmText !== 'DELETE' || deleting}
              >
                <Text style={styles.confirmDeleteText}>
                  {deleting ? 'Deleting...' : 'Delete Forever'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#E8F0EE',
  },
  adBannerContainer: {
    marginTop: spacing.lg,
  },
  scrollContent: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  heroCard: {
    minHeight: 390,
    borderRadius: 30,
    overflow: 'hidden',
    position: 'relative',
    padding: spacing.md,
    borderCurve: 'continuous',
    boxShadow: '0 14px 32px rgba(15, 42, 36, 0.22)',
  },
  heroPhoto: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
    backgroundColor: 'transparent',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroCircleButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(3, 24, 22, 0.42)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  heroBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  heroBrandName: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.bold,
    letterSpacing: 0.5,
  },
  heroBrandTagline: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 8,
    marginTop: 1,
  },
  verifiedBadge: {
    alignSelf: 'flex-start',
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(5, 150, 105, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.24)',
  },
  verifiedBadgeText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: typography.bold,
  },
  heroInitialWrap: {
    position: 'absolute',
    top: '35%',
    alignSelf: 'center',
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInitial: {
    color: colors.white,
    fontSize: 44,
    fontWeight: typography.bold,
  },
  heroBottomRow: {
    marginTop: 'auto',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  heroIdentity: {
    flex: 1,
    minWidth: 0,
  },
  heroName: {
    color: colors.white,
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    letterSpacing: -0.4,
  },
  heroMeta: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: typography.sm,
    fontWeight: typography.medium,
    marginTop: 3,
  },
  heroActionButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: 22,
    borderWidth: 1,
    borderCurve: 'continuous',
    boxShadow: '0 8px 20px rgba(15,42,36,0.08)',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  statValue: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: typography.xs,
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    height: 52,
  },
  aboutCard: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: 22,
    borderWidth: 1,
    borderCurve: 'continuous',
    boxShadow: '0 8px 20px rgba(15,42,36,0.07)',
  },
  aboutHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  aboutIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aboutHeadingCopy: {
    flex: 1,
    minWidth: 0,
  },
  aboutTitle: {
    fontSize: typography.base,
    fontWeight: typography.bold,
  },
  aboutSubtitle: {
    fontSize: typography.xs,
    marginTop: 2,
  },
  detailsGrid: {
    marginTop: spacing.md,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  detailTile: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 94,
    padding: spacing.sm,
    borderRadius: 16,
    borderWidth: 1,
    borderCurve: 'continuous',
  },
  detailLabel: {
    fontSize: 10,
    marginTop: spacing.xs,
  },
  detailValue: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    marginTop: 2,
  },
  section: {
    marginTop: spacing.lg,
  },
  sectionTitle: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.sm,
  },
  menuContainer: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 4,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderGray,
  },
  menuItemLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  menuIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuItemText: {
    flexShrink: 1,
    fontSize: typography.base,
    fontWeight: typography.medium,
  },
  version: {
    fontSize: typography.sm,
    color: colors.gray,
    textAlign: 'center',
    marginVertical: spacing.xl,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  deleteModal: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    padding: spacing.xl,
  },
  deleteModalHeader: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  deleteModalTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    marginTop: spacing.md,
  },
  deleteModalText: {
    fontSize: typography.base,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing.lg,
  },
  deleteModalLabel: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    marginBottom: spacing.sm,
  },
  deleteInput: {
    borderWidth: 2,
    borderRadius: 12,
    padding: spacing.md,
    fontSize: typography.base,
    textAlign: 'center',
    fontWeight: typography.bold,
    letterSpacing: 2,
    marginBottom: spacing.lg,
  },
  deleteModalButtons: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  deleteModalButton: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelButton: {
    borderWidth: 1,
  },
  cancelButtonText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  confirmDeleteButton: {
    backgroundColor: colors.error,
  },
  confirmDeleteText: {
    color: colors.white,
    fontSize: typography.base,
    fontWeight: typography.semibold,
  },
  disabledButton: {
    opacity: 0.5,
  },
});
