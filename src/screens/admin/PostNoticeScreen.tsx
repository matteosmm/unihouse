import React, { useState } from 'react';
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
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { uploadImage } from '../../services/imageUploadService';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { colors, typography, spacing, gradients } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';

const PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low', color: colors.gray, icon: 'information-circle' },
  { value: 'normal', label: 'Normal', color: colors.info, icon: 'notifications' },
  { value: 'high', label: 'High', color: colors.warning, icon: 'warning' },
  { value: 'urgent', label: 'Urgent', color: colors.error, icon: 'alert-circle' },
];

export const PostNoticeScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [priority, setPriority] = useState<'low' | 'normal' | 'high' | 'urgent'>('normal');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.9,
    });

    if (!result.canceled && result.assets[0]) {
      setImageUri(result.assets[0].uri);
    }
  };

  const handleSubmit = async () => {
    if (!user) {
      Alert.alert('Error', 'You must be logged in to post a notice');
      return;
    }

    if (!title.trim()) {
      Alert.alert('Error', 'Please enter a title for the notice');
      return;
    }

    if (!content.trim()) {
      Alert.alert('Error', 'Please enter the notice content');
      return;
    }

    setLoading(true);
    setUploading(true);

    try {
      let uploadedImageUrl: string | null = null;

      if (imageUri) {
        uploadedImageUrl = await uploadImage(imageUri, 'listings');
      }

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 3); // 3 days from now

      const { error } = await supabase.from('admin_notices').insert({
        admin_id: user.id,
        title: title.trim(),
        content: content.trim(),
        priority,
        image_url: uploadedImageUrl,
        link_url: linkUrl.trim() || null,
        is_active: true,
        expires_at: expiresAt.toISOString(),
      });

      if (error) throw error;

      Alert.alert('Success', 'Notice posted successfully! It will be visible for 3 days.', [
        {
          text: 'OK',
          onPress: () => navigation.goBack(),
        },
      ]);
    } catch (error: any) {
      console.error('Error posting notice:', error);
      Alert.alert('Error', error.message || 'Failed to post notice');
    } finally {
      setUploading(false);
      setLoading(false);
    }
  };

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Post Notice</Text>
          <View style={{ width: 24 }} />
        </View>
      </LinearGradient>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.infoCard, { backgroundColor: theme.card }]}>
          <Ionicons name="information-circle" size={24} color={colors.primary} />
          <Text style={[styles.infoText, { color: theme.text }]}>
            Post important announcements to all students. Notices will be visible on the home
            screen for 3 days.
          </Text>
        </View>

        <Input
          label="Title *"
          placeholder="e.g., Campus Closure Notice"
          value={title}
          onChangeText={setTitle}
        />

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: theme.text }]}>Content *</Text>
          <Input
            placeholder="Enter the full notice details..."
            value={content}
            onChangeText={setContent}
            multiline
            numberOfLines={6}
            style={styles.textArea}
          />
        </View>

        <View style={styles.prioritySection}>
          <Text style={[styles.label, { color: theme.text }]}>Priority Level</Text>
          <View style={styles.priorityOptions}>
            {PRIORITY_OPTIONS.map((option) => (
              <TouchableOpacity
                key={option.value}
                style={[
                  styles.priorityCard,
                  priority === option.value && {
                    backgroundColor: option.color,
                    borderColor: option.color,
                  },
                ]}
                onPress={() => setPriority(option.value as any)}
              >
                <Ionicons
                  name={option.icon as any}
                  size={24}
                  color={priority === option.value ? colors.white : option.color}
                />
                <Text
                  style={[
                    styles.priorityText,
                    { color: priority === option.value ? colors.white : colors.darkGray },
                  ]}
                >
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <Input
          label="Link (optional)"
          placeholder="https://..."
          value={linkUrl}
          onChangeText={setLinkUrl}
        />

        <View style={styles.imageSection}>
            <Text style={[styles.label, { color: theme.text }]}>Image (optional)</Text>

          {imageUri ? (
            <View style={styles.imagePreview}>
              <Image source={{ uri: imageUri }} style={styles.previewImage} />
              <TouchableOpacity
                style={styles.removeButton}
                onPress={() => setImageUri(null)}
              >
                <Ionicons name="close-circle" size={28} color={colors.error} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.uploadButton} onPress={pickImage}>
              <Ionicons name="cloud-upload" size={48} color={colors.primary} />
              <Text style={[styles.uploadText, { color: theme.linkColor }]}>Select Image</Text>
              <Text style={[styles.uploadHint, { color: theme.textSecondary }]}>PNG, JPG, or WebP</Text>
            </TouchableOpacity>
          )}
        </View>

        {uploading && (
          <View style={styles.uploadingIndicator}>
            <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[styles.uploadingText, { color: theme.textSecondary }]}>Uploading notice...</Text>
          </View>
        )}

        <Button
          title="Post Notice"
          onPress={handleSubmit}
          loading={loading}
          disabled={loading}
          style={styles.submitButton}
        />
      </ScrollView>
    </AdminScreenLayout>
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
    padding: spacing.lg,
  },
  infoCard: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },
  infoText: {
    flex: 1,
    fontSize: typography.sm,
    color: colors.darkGray,
    lineHeight: 20,
  },
  inputGroup: {
    marginBottom: spacing.lg,
  },
  label: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.sm,
  },
  textArea: {
    height: 120,
    textAlignVertical: 'top',
  },
  prioritySection: {
    marginBottom: spacing.lg,
  },
  priorityOptions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  priorityCard: {
    flex: 1,
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.borderGray,
    borderRadius: 12,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
  },
  priorityText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
  },
  imageSection: {
    marginBottom: spacing.lg,
  },
  uploadButton: {
    backgroundColor: colors.white,
    borderWidth: 2,
    borderColor: colors.borderGray,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  uploadText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.primary,
  },
  uploadHint: {
    fontSize: typography.xs,
    color: colors.gray,
  },
  imagePreview: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: 200,
    borderRadius: 12,
  },
  removeButton: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: 14,
  },
  uploadingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  uploadingText: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  submitButton: {
    marginBottom: spacing.xl,
  },
});



