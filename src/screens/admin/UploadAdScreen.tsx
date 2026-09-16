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
import { uploadAdvertisementMedia } from '../../services/imageUploadService';
import { uploadAdvertisementVideo } from '../../services/videoUploadService';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { colors, typography, spacing, gradients } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { canAgentUpload } from '../../utils/agentUtils';

// Lazy load Video component to avoid crashes
let Video: any = null;
try {
  const ExpoAV = require('expo-av');
  Video = ExpoAV.Video;
} catch (error) {
  console.warn('expo-av Video component not available:', error);
}

export const UploadAdScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [mediaUri, setMediaUri] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  const canUpload = canAgentUpload(user);
  const isAdmin = user?.role === 'admin';
  const isTransportProvider = user?.role === 'transport_provider';

  const pickMedia = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: isTransportProvider
          ? ImagePicker.MediaTypeOptions.Images
          : ImagePicker.MediaTypeOptions.All,
        allowsEditing: false,
        quality: 0.7,
        videoMaxDuration: 420, // 7 minutes max
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        
        // Determine media type
        const isVideo = asset.type === 'video' || asset.uri.includes('.mp4') || asset.uri.includes('.mov');
        
        if (isVideo) {
          // Check video duration (max 7 minutes = 420 seconds)
          const duration = asset.duration || 0;
          if (duration > 420) {
            Alert.alert(
              'Video Too Long',
              'Please select a video that is 7 minutes or shorter.',
              [{ text: 'OK' }]
            );
            return;
          }
          
          // Check file size (max 500MB for videos)
          if (asset.fileSize && asset.fileSize > 500 * 1024 * 1024) {
            Alert.alert(
              'File Too Large',
              'Video file must be smaller than 500MB. Please select a shorter video or compress it.',
              [{ text: 'OK' }]
            );
            return;
          }
          
          setMediaType('video');
          setVideoDuration(duration / 1000); // Convert to seconds
        } else {
          // The advertisements storage bucket accepts files up to 15 MB.
          if (asset.fileSize && asset.fileSize > 15 * 1024 * 1024) {
            Alert.alert(
              'File Too Large',
              'Image file must be smaller than 15MB.',
              [{ text: 'OK' }]
            );
            return;
          }
          
          setMediaType('image');
        }
        
        setMediaUri(asset.uri);
      }
    } catch (error: any) {
      console.error('Error picking media:', error);
      Alert.alert('Error', 'Failed to select media. Please try again.');
    }
  };

  const handleSubmit = async () => {
    if (!user) {
      Alert.alert('Error', 'You must be logged in to upload an advertisement');
      return;
    }

    // Check if agent can upload (only applies to agents, admins are not affected)
    if (user.role === 'agent' && !canUpload) {
      Alert.alert(
        'Upload Restricted',
        'Your account does not have permission to upload advertisements. Contact support for assistance.'
      );
      return;
    }

    if (!title.trim()) {
      Alert.alert('Error', 'Please enter a title for the advertisement');
      return;
    }

    if (!mediaUri) {
      Alert.alert(
        'Error',
        isTransportProvider
          ? 'Please select a fare flyer image to upload'
          : 'Please select an image or video to upload'
      );
      return;
    }

    setLoading(true);
    setUploading(true);

    try {
      let uploadedUrl: string;
      
      // Upload based on media type
      if (mediaType === 'video') {
        // Upload video to one of 100 buckets
        const videoResult = await uploadAdvertisementVideo(mediaUri, user.id, videoDuration);
        uploadedUrl = videoResult.publicUrl;
      } else {
        // Upload image to advertisements bucket
        uploadedUrl = await uploadAdvertisementMedia(mediaUri, user.id);
      }
      
      if (!uploadedUrl) {
        throw new Error('Upload failed - no URL returned');
      }

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 30);

      const { error } = await supabase.from('home_ads').insert({
        user_id: user.id,
        title: title.trim(),
        description: description.trim() || null,
        media_url: uploadedUrl,
        media_type: mediaType,
        link_url: linkUrl.trim() || null,
        status: isAdmin ? 'approved' : 'pending',
        payment_status: 'verified',
        payment_amount: 0,
        approved_by: isAdmin ? user.id : null,
        approved_at: isAdmin ? new Date().toISOString() : null,
        expires_at: expiresAt.toISOString(),
        views: 0,
        clicks: 0,
      });

      if (error) throw error;

      Alert.alert(
        isAdmin ? 'Advertisement published' : isTransportProvider ? 'Fare flyer sent for review' : 'Sent for review',
        isAdmin
          ? 'The advertisement is live on the home screen.'
          : isTransportProvider
            ? 'An administrator will review your fare flyer before it appears in Featured Ads.'
          : 'An administrator will review the advertisement before it goes live.',
        [
        {
          text: 'OK',
          onPress: () => navigation.goBack(),
        },
        ]
      );
    } catch (error: any) {
      console.error('Error uploading advertisement:', error);
      Alert.alert('Error', error.message || 'Failed to upload advertisement');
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
          <Text style={styles.headerTitle}>
            {isTransportProvider ? 'Upload Fare Flyer' : 'Upload Home Ad'}
          </Text>
          <View style={{ width: 24 }} />
        </View>
      </LinearGradient>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.infoCard, { backgroundColor: theme.card }]}>
          <Ionicons name="information-circle" size={24} color={colors.primary} />
          <Text style={[styles.infoText, { color: theme.text }]}>
            {isAdmin
              ? 'Publish an advertisement to the home screen. Ads remain active for 30 days.'
              : isTransportProvider
                ? 'Promote your routes with a fare flyer. Your flyer appears in Featured Ads after administrator review; set bookable prices separately under Set fares.'
              : 'Submit an advertisement for administrator review. Approved ads remain active for 30 days.'}
          </Text>
        </View>

        <Input
          label={isTransportProvider ? 'Flyer title *' : 'Title *'}
          placeholder={isTransportProvider ? 'e.g., CBU to Ndola from K50' : 'e.g., Student Discount Week'}
          value={title}
          onChangeText={setTitle}
        />

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: theme.text }]}>Description</Text>
          <Input
            placeholder={isTransportProvider
              ? 'Add the route, fare, travel dates and contact details...'
              : 'Describe the promotion or advert details...'}
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
            style={styles.textArea}
          />
        </View>

        <Input
          label="Link (optional)"
          placeholder="https://..."
          value={linkUrl}
          onChangeText={setLinkUrl}
        />

        <View style={styles.mediaSection}>
          <Text style={[styles.label, { color: theme.text }]}>
            {isTransportProvider ? 'Fare flyer image *' : 'Advertisement Media (Image or Video) *'}
          </Text>

          {mediaUri ? (
            <View style={styles.mediaPreview}>
              {mediaType === 'video' && Video ? (
                <View style={styles.videoContainer}>
                  <Video
                    source={{ uri: mediaUri }}
                    style={styles.previewImage}
                    useNativeControls
                    resizeMode="contain"
                    isLooping
                  />
                  <View style={styles.videoDurationBadge}>
                    <Ionicons name="videocam" size={16} color={colors.white} />
                    <Text style={styles.videoDurationText}>
                      {Math.floor(videoDuration / 60)}:{(videoDuration % 60).toFixed(0).padStart(2, '0')}
                    </Text>
                  </View>
                </View>
              ) : mediaType === 'video' && !Video ? (
                <View style={[styles.previewImage, { backgroundColor: colors.darkGray, justifyContent: 'center', alignItems: 'center' }]}>
                  <Ionicons name="videocam" size={64} color={colors.white} />
                  <Text style={{ color: colors.white, marginTop: spacing.sm }}>Video Selected</Text>
                </View>
              ) : (
                <Image source={{ uri: mediaUri }} style={styles.previewImage} />
              )}
              <TouchableOpacity
                style={styles.removeButton}
                onPress={() => {
                  setMediaUri(null);
                  setMediaType('image');
                  setVideoDuration(0);
                }}
              >
                <Ionicons name="close-circle" size={28} color={colors.error} />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity style={styles.uploadButton} onPress={pickMedia}>
              <Ionicons name="cloud-upload" size={48} color={colors.primary} />
              <Text style={[styles.uploadText, { color: theme.linkColor }]}>
                {isTransportProvider ? 'Select fare flyer' : 'Select Image or Video'}
              </Text>
              <Text style={[styles.uploadHint, { color: theme.textSecondary }]}>Images: PNG/JPG (Max 15MB)</Text>
              {!isTransportProvider && (
              <Text style={[styles.uploadHint, { color: theme.textSecondary }]}>Videos: MP4/MOV (Max 7 minutes, 500MB)</Text>
              )}
            </TouchableOpacity>
          )}
        </View>

        {uploading && (
          <View style={styles.uploadingIndicator}>
            <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[styles.uploadingText, { color: theme.textSecondary }]}>Uploading advertisement...</Text>
          </View>
        )}

        <Button
          title={isAdmin
            ? 'Publish Advertisement'
            : isTransportProvider
              ? 'Submit Fare Flyer for Review'
              : 'Submit for Admin Review'}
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
    flex: 1,
    padding: spacing.lg,
  },
  infoCard: {
    flexDirection: 'row',
    gap: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
    alignItems: 'center',
  },
  infoText: {
    flex: 1,
    fontSize: typography.sm,
    color: colors.gray,
    lineHeight: 20,
  },
  inputGroup: {
    marginVertical: spacing.md,
  },
  label: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  textArea: {
    height: 120,
    textAlignVertical: 'top',
  },
  mediaSection: {
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  uploadButton: {
    height: 220,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  uploadText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.primary,
    marginTop: spacing.md,
  },
  uploadHint: {
    fontSize: typography.sm,
    color: colors.gray,
    marginTop: spacing.xs,
  },
  mediaPreview: {
    position: 'relative',
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.white,
  },
  previewImage: {
    width: '100%',
    height: 260,
  },
  removeButton: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    backgroundColor: colors.white,
    borderRadius: 16,
  },
  uploadingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.md,
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },
  uploadingText: {
    fontSize: typography.base,
    color: colors.darkGray,
  },
  submitButton: {
    marginBottom: spacing['2xl'],
  },
  videoContainer: {
    position: 'relative',
    width: '100%',
    height: 260,
  },
  videoDurationBadge: {
    position: 'absolute',
    bottom: spacing.sm,
    left: spacing.sm,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  videoDurationText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
});



