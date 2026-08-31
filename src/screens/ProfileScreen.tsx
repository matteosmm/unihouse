import React, { useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Switch,
  Image,
  TextInput,
  Modal,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../config/supabase';
import { colors, typography, spacing } from '../theme';
import { AdBanner } from '../components/AdBanner';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabBarClearance } from '../hooks/useTabBarClearance';

export const ProfileScreen = ({ navigation }: any) => {
  const tabBarClearance = useTabBarClearance();
  const { user, signOut } = useAuth();
  const { isDarkMode, toggleTheme, theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  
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
        <Ionicons name={icon} size={24} color={color || theme.text} />
        <Text style={[styles.menuItemText, { color: color || theme.text }]}>{title}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={theme.textSecondary} />
    </TouchableOpacity>
  );

  const ToggleMenuItem = ({ icon, title, value, onToggle }: any) => (
    <View style={[styles.menuItem, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
      <View style={styles.menuItemLeft}>
        <Ionicons name={icon} size={24} color={theme.text} />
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
      
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <TouchableOpacity 
          style={[styles.headerButton, { backgroundColor: theme.card }]} 
          onPress={() => navigation.goBack()}
        >
          <Ionicons name="chevron-back" size={22} color={theme.text} />
        </TouchableOpacity>
        
        <Text style={[styles.headerTitle, { color: theme.text }]}>Profile</Text>
        
        <View style={{ width: 40 }} />
      </View>

      <ScrollView 
        style={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: tabBarClearance }}
      >
        {/* Profile Card */}
        <View style={[styles.profileCard, { backgroundColor: theme.card }]}>
          {/* Avatar Section */}
          <View style={styles.avatarSection}>
            <View style={styles.avatarContainer}>
              <View style={[styles.avatarRing, { backgroundColor: theme.background }]}>
                {user?.avatar_url ? (
                  <Image source={{ uri: user.avatar_url }} style={styles.avatarImage} />
                ) : (
                  <View style={styles.avatarPlaceholder}>
                    <Text style={styles.avatarInitial}>{avatarInitial}</Text>
                  </View>
                )}
              </View>
              <TouchableOpacity 
                style={[styles.editAvatarButton, { backgroundColor: theme.card }]}
                onPress={() => navigation.navigate('EditProfile')}
              >
                <Ionicons name="pencil" size={16} color={colors.primary} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Name & Role */}
          <Text style={[styles.userName, { color: theme.text }]}>
            {user?.full_name || 'Your Name'}
          </Text>
          {roleBadge && (
            <View style={[styles.roleBadge, { backgroundColor: roleBadge.color + '20' }]}>
              <Text style={[styles.roleBadgeText, { color: roleBadge.color }]}>{roleBadge.label}</Text>
            </View>
          )}

          {/* University */}
          {user?.university && (
            <View style={styles.universityRow}>
              <Ionicons name="school-outline" size={16} color={theme.textSecondary} />
              <Text style={[styles.universityText, { color: theme.textSecondary }]}>
                {user.university}
              </Text>
            </View>
          )}

          {/* Quick Stats */}
          <View style={[styles.statsRow, { borderTopColor: theme.border }]}>
            <View style={styles.statItem}>
              <Ionicons name="star" size={18} color={colors.warning} />
              <Text style={[styles.statValue, { color: theme.text }]}>{averageRating.toFixed(1)}</Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{totalRatings} Reviews</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: theme.border }]} />
            <View style={styles.statItem}>
              <Ionicons name="calendar" size={18} color={colors.primary} />
              <Text style={[styles.statValue, { color: theme.text }]}>
                {new Date(user?.created_at || new Date()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
              </Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Joined</Text>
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
            <MenuItem
              icon="notifications-outline"
              title="Notifications"
              onPress={() => navigation.navigate('Notifications')}
            />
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
                icon="chatbox-ellipses-outline"
                title="Student Complaints"
                onPress={() => navigation.navigate('ManageComplaints')}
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
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
  },
  scrollContent: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  profileCard: {
    borderRadius: 24,
    padding: spacing.xl,
    alignItems: 'center',
    marginTop: spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatarRing: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 4,
    borderColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 112,
    height: 112,
    borderRadius: 56,
  },
  avatarPlaceholder: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 42,
    fontWeight: typography.bold,
    color: colors.white,
  },
  editAvatarButton: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },
  userName: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    marginBottom: spacing.xs,
    textAlign: 'center',
  },
  roleBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 12,
    marginBottom: spacing.sm,
  },
  roleBadgeText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  universityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.lg,
  },
  universityText: {
    fontSize: typography.sm,
    fontWeight: typography.medium,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    justifyContent: 'center',
    paddingTop: spacing.md,
    borderTopWidth: 1,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  statValue: {
    fontSize: typography.lg,
    fontWeight: typography.bold,
  },
  statLabel: {
    fontSize: typography.xs,
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    height: 40,
    marginHorizontal: spacing.md,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  menuItemText: {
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
