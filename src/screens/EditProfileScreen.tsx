import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Input } from '../components/Input';
import { Button } from '../components/Button';
import { uploadImage } from '../services/imageUploadService';
import { colors, typography, spacing, gradients } from '../theme';
import { sanitizeFullName, sanitizePhone, isValidFullName, isValidPhone, formatZambianPhone } from '../utils/security';

const UNIVERSITY_OPTIONS: string[] = [
  'CBU', 'CBU-SOM', 'Northrise', 'Mukuba',
  'UNZA', 'ZAOU', 'Cavendish', 'UNILUS', 'LAMU', 'ZCAS', 'Chalimbana', 'LMMU', 'DMI', 'Texila',
  'Mulungushi', 'VFUT', 'KNU', 'Mansa', 'ZCU', 'ICU', 'ZUT', 'ZESCO', 'Other'
];

export const EditProfileScreen = ({ navigation }: any) => {
  const { user, updateProfile, refreshUserProfile } = useAuth();
  const { theme, isDarkMode } = useTheme();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [university, setUniversity] = useState<string>('CBU');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || '');
      setPhone(user.phone || '');
      setUniversity(user.university || 'CBU');
      setAvatarUri(user.avatar_url || null);
    }
  }, [user]);

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission required', 'Please grant photo access to update your avatar.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.9,
    });

    if (!result.canceled && result.assets[0]) {
      setAvatarUri(result.assets[0].uri);
    }
  };

  const handleSave = async () => {
    // Sanitize inputs
    const sanitizedFullName = sanitizeFullName(fullName);
    const sanitizedPhone = sanitizePhone(phone);

    // Validate full name
    if (!sanitizedFullName || !isValidFullName(sanitizedFullName)) {
      Alert.alert('Validation', 'Please enter a valid full name (2-100 characters).');
      return;
    }

    // Validate phone if provided (Zambian format)
    if (sanitizedPhone && !isValidPhone(sanitizedPhone)) {
      Alert.alert(
        'Invalid Phone Number',
        'Please enter a valid Zambian phone number.\n\nValid formats:\n• +260971234567\n• 0971234567\n\nMust start with 09 or 07 (MTN, Airtel, Zamtel)'
      );
      return;
    }

    // Validate university
    if (!university || !UNIVERSITY_OPTIONS.includes(university)) {
      Alert.alert('Validation', 'Please select a valid university.');
      return;
    }

    setSaving(true);
    let uploadedAvatarUrl: string | null = avatarUri || null;

    try {
      if (avatarUri && avatarUri.startsWith('file')) {
        setUploading(true);
        uploadedAvatarUrl = await uploadImage(avatarUri, 'avatars');
      }

      await updateProfile({
        full_name: sanitizedFullName,
        phone: sanitizedPhone || null,
        university,
        avatar_url: uploadedAvatarUrl,
      });

      await refreshUserProfile();

      Alert.alert('Profile Updated', 'Your profile changes have been saved.', [
        {
          text: 'OK',
          onPress: () => navigation.goBack(),
        },
      ]);
    } catch (error: any) {
      console.error('Error updating profile:', error);
      Alert.alert('Update Failed', error.message || 'Unable to update profile. Please try again.');
    } finally {
      setUploading(false);
      setSaving(false);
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
          <Text style={styles.headerTitle}>Edit Profile</Text>
          <View style={{ width: 24 }} />
        </View>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={[styles.content, { backgroundColor: theme.background }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.avatarContainer, { backgroundColor: theme.card }]}> 
          <TouchableOpacity style={styles.avatarWrapper} onPress={pickImage}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatarPlaceholder, { backgroundColor: theme.surface }]}> 
                <Ionicons name="person" size={48} color={colors.primary} />
              </View>
            )}
            <View style={styles.avatarEditBadge}>
              <Ionicons name="camera" size={18} color={colors.white} />
            </View>
          </TouchableOpacity>
          <Text style={[styles.avatarHint, { color: theme.textSecondary }]}>Tap to change profile photo</Text>
          {uploading && (
            <View style={styles.uploadingRow}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[styles.uploadingText, { color: theme.textSecondary }]}>Uploading image...</Text>
            </View>
          )}
        </View>

        <View style={[styles.formCard, { backgroundColor: theme.card }]}> 
          <Input
            label="Full Name"
            placeholder="Enter your full name"
            value={fullName}
            onChangeText={setFullName}
          />

          <Input
            label="Phone Number"
            placeholder="e.g., 0977 123 456"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />

          <View style={styles.universitySection}>
            <Text style={[styles.universityLabel, { color: theme.text }]}>University</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.universityScroll}>
              <View style={styles.universityOptions}>
                {UNIVERSITY_OPTIONS.map((option) => (
                  <TouchableOpacity
                    key={option}
                    style={[
                      styles.universityPill,
                      option === university && { backgroundColor: colors.primary },
                    ]}
                    onPress={() => setUniversity(option)}
                  >
                    <Text
                      style={[
                        styles.universityText,
                        { color: option === university ? colors.white : theme.textSecondary },
                      ]}
                    >
                      {option}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>

        <Button
          title="Save Changes"
          onPress={handleSave}
          loading={saving}
          disabled={saving}
          style={styles.saveButton}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
  },
  content: {
    padding: spacing.lg,
  },
  avatarContainer: {
    alignItems: 'center',
    borderRadius: 16,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  avatarWrapper: {
    position: 'relative',
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEditBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
  },
  avatarHint: {
    fontSize: typography.sm,
    marginTop: spacing.sm,
  },
  uploadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  uploadingText: {
    fontSize: typography.sm,
  },
  formCard: {
    borderRadius: 16,
    padding: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  universitySection: {
    marginTop: spacing.md,
  },
  universityLabel: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    marginBottom: spacing.sm,
  },
  universityScroll: {
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  universityOptions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingRight: spacing.lg,
  },
  universityPill: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  universityText: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  saveButton: {
    marginTop: spacing.lg,
  },
});
