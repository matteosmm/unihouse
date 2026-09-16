import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { uploadAdvertisementMediaMultiple } from '../../services/imageUploadService';
import { colors, typography, spacing, gradients } from '../../theme';

interface Application {
  id: string;
  status: string;
  duration_weeks: number;
  amount_paid: number;
  start_date: string;
  end_date: string;
  created_at: string;
}

interface Advertisement {
  id: string;
  title: string;
  description: string;
  images: string[];
  link_url: string;
  contact_info: string;
  views_count: number;
  clicks_count: number;
  likes_count: number;
  comments_count: number;
  shares_count: number;
  is_active: boolean;
  start_date: string;
  end_date: string;
}

export const AdvertisingDashboardScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [application, setApplication] = useState<Application | null>(null);
  const [advertisement, setAdvertisement] = useState<Advertisement | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [videos, setVideos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      // Fetch approved application
      const { data: appData, error: appError } = await supabase
        .from('advertising_applications')
        .select('*')
        .eq('student_id', user?.id)
        .eq('status', 'approved')
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (appError && appError.code !== 'PGRST116') throw appError;
      setApplication(appData);

      if (appData) {
        // Fetch advertisement
        const { data: adData, error: adError } = await supabase
          .from('advertisements')
          .select('*')
          .eq('application_id', appData.id)
          .single();

        if (adError && adError.code !== 'PGRST116') throw adError;
        setAdvertisement(adData);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const pickImages = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: (ImagePicker as any).MediaType?.IMAGE ?? ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets) {
      const newImages = result.assets.map(asset => asset.uri);
      setImages([...images, ...newImages]);
    }
  };

  const pickVideos = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: (ImagePicker as any).MediaType?.VIDEO ?? ImagePicker.MediaTypeOptions.Videos,
      allowsMultipleSelection: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets) {
      const newVideos = result.assets.map(asset => asset.uri);
      setVideos([...videos, ...newVideos]);
    }
  };

  const removeImage = (index: number) => {
    setImages(images.filter((_, i) => i !== index));
  };

  const removeVideo = (index: number) => {
    setVideos(videos.filter((_, i) => i !== index));
  };

  const handleCreateAd = async () => {
    if (!title || !description || !contactInfo) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    if (images.length === 0 && videos.length === 0) {
      Alert.alert('Error', 'Please add at least one image or video');
      return;
    }

    setUploading(true);

    try {
      // Upload all media (images and videos)
      const allMedia = [...images, ...videos];
      const uploadedUrls = await uploadAdvertisementMediaMultiple(allMedia, user?.id || '');

      // Create advertisement
      const { error } = await supabase.from('advertisements').insert({
        application_id: application?.id,
        student_id: user?.id,
        title,
        description,
        images: uploadedUrls,
        link_url: linkUrl,
        contact_info: contactInfo,
        start_date: application?.start_date,
        end_date: application?.end_date,
        is_active: true,
      });

      if (error) throw error;

      Alert.alert('Success', 'Advertisement created successfully!');
      setShowCreateForm(false);
      setImages([]);
      setVideos([]);
      fetchData();
    } catch (error: any) {
      console.error('Error creating advertisement:', error);
      Alert.alert('Error', error.message || 'Failed to create advertisement');
    } finally {
      setUploading(false);
    }
  };

  const handleUpdateAd = async () => {
    if (!advertisement) return;

    setUploading(true);

    try {
      let uploadedUrls = advertisement.images;

      // Upload new media if any
      if (images.length > 0 || videos.length > 0) {
        const allMedia = [...images, ...videos];
        const newUrls = await uploadAdvertisementMediaMultiple(allMedia, user?.id || '');
        uploadedUrls = [...advertisement.images, ...newUrls];
      }

      const { error } = await supabase
        .from('advertisements')
        .update({
          title: title || advertisement.title,
          description: description || advertisement.description,
          images: uploadedUrls,
          link_url: linkUrl || advertisement.link_url,
          contact_info: contactInfo || advertisement.contact_info,
        })
        .eq('id', advertisement.id);

      if (error) throw error;

      Alert.alert('Success', 'Advertisement updated successfully!');
      setShowCreateForm(false);
      setImages([]);
      setVideos([]);
      fetchData();
    } catch (error: any) {
      console.error('Error updating advertisement:', error);
      Alert.alert('Error', error.message || 'Failed to update advertisement');
    } finally {
      setUploading(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!application) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        <LinearGradient colors={gradients.primary} style={styles.header}>
          <View style={styles.headerContent}>
            <TouchableOpacity onPress={() => navigation.goBack()}>
              <Ionicons name="arrow-back" size={24} color={colors.white} />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Advertising Dashboard</Text>
            <View style={{ width: 24 }} />
          </View>
        </LinearGradient>

        <View style={styles.emptyState}>
          <Ionicons name="megaphone-outline" size={80} color={colors.lightGray} />
          <Text style={[styles.emptyTitle, { color: theme.text }]}>No Active Advertising</Text>
          <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
            You don't have an approved advertising application yet.
          </Text>
          <TouchableOpacity
            style={styles.applyButton}
            onPress={() => navigation.navigate('ApplyAdvertising')}
          >
            <LinearGradient colors={gradients.primary} style={styles.applyButtonGradient}>
              <Text style={styles.applyButtonText}>Apply for Advertising</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerContent}>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Ionicons name="arrow-back" size={24} color={colors.white} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Advertising Dashboard</Text>
          <View style={{ width: 24 }} />
        </View>
      </LinearGradient>

      <ScrollView
        style={[styles.content, { backgroundColor: theme.background }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* Stats Card */}
        <View style={[styles.statsCard, { backgroundColor: theme.card, shadowColor: theme.shadowColor }]}>
          <View style={styles.statsRow}>
            <View style={[styles.statItem, { backgroundColor: theme.surface }]}>
              <Ionicons name="eye" size={24} color={colors.primary} />
              <Text style={[styles.statValue, { color: theme.text }]}>{advertisement?.views_count || 0}</Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Views</Text>
            </View>
            <View style={[styles.statItem, { backgroundColor: theme.surface }]}>
              <Ionicons name="hand-left" size={24} color={colors.primary} />
              <Text style={[styles.statValue, { color: theme.text }]}>{advertisement?.clicks_count || 0}</Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Clicks</Text>
            </View>
          </View>

          <View style={styles.statsRow}>
            <View style={[styles.statItem, { backgroundColor: theme.surface }]}>
              <Ionicons name="heart" size={22} color={colors.primary} />
              <Text style={[styles.statValue, { color: theme.text }]}>{advertisement?.likes_count || 0}</Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Likes</Text>
            </View>
            <View style={[styles.statItem, { backgroundColor: theme.surface }]}>
              <Ionicons name="chatbubble" size={22} color={colors.primary} />
              <Text style={[styles.statValue, { color: theme.text }]}>{advertisement?.comments_count || 0}</Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Comments</Text>
            </View>
            <View style={[styles.statItem, { backgroundColor: theme.surface }]}>
              <Ionicons name="share-social" size={22} color={colors.primary} />
              <Text style={[styles.statValue, { color: theme.text }]}>{advertisement?.shares_count || 0}</Text>
              <Text style={[styles.statLabel, { color: theme.textSecondary }]}>Shares</Text>
            </View>
          </View>
        </View>

        {/* Current Advertisement */}
        {advertisement && !showCreateForm ? (
          <View style={[styles.adCard, { backgroundColor: theme.card, shadowColor: theme.shadowColor }]}>
            <View style={styles.adHeader}>
              <Text style={[styles.adTitle, { color: theme.text }]}>{advertisement.title}</Text>
              <View style={[styles.statusBadge, { backgroundColor: advertisement.is_active ? colors.success : colors.gray }]}>
                <Text style={styles.statusText}>{advertisement.is_active ? 'Active' : 'Inactive'}</Text>
              </View>
            </View>

            {advertisement.images.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.adImages}>
                {advertisement.images.map((uri, index) => (
                  <Image key={index} source={{ uri }} style={styles.adImage} />
                ))}
              </ScrollView>
            )}

            <Text style={[styles.adDescription, { color: theme.textSecondary }]}>{advertisement.description}</Text>

            {advertisement.link_url && (
              <View style={styles.adInfoRow}>
                <Ionicons name="link" size={16} color={theme.textSecondary} />
                <Text style={[styles.adInfoText, { color: theme.textSecondary }]}>{advertisement.link_url}</Text>
              </View>
            )}

            <View style={styles.adInfoRow}>
              <Ionicons name="call" size={16} color={theme.textSecondary} />
              <Text style={[styles.adInfoText, { color: theme.textSecondary }]}>{advertisement.contact_info}</Text>
            </View>

            <Button
              title="Edit Advertisement"
              onPress={() => {
                setTitle(advertisement.title);
                setDescription(advertisement.description);
                setLinkUrl(advertisement.link_url);
                setContactInfo(advertisement.contact_info);
                setShowCreateForm(true);
              }}
              style={styles.editButton}
            />
          </View>
        ) : !advertisement && !showCreateForm ? (
          <View style={[styles.createPrompt, { backgroundColor: theme.card }]}>
            <Ionicons name="add-circle" size={64} color={colors.primary} />
            <Text style={[styles.createPromptTitle, { color: theme.text }]}>Create Your Advertisement</Text>
            <Text style={[styles.createPromptText, { color: theme.textSecondary }]}>
              Your application is approved! Create your advertisement now.
            </Text>
            <Button
              title="Create Advertisement"
              onPress={() => setShowCreateForm(true)}
              style={styles.createButton}
            />
          </View>
        ) : null}

        {/* Create/Edit Form */}
        {showCreateForm && (
          <View style={[styles.formCard, { backgroundColor: theme.card }]}>
            <Text style={[styles.formTitle, { color: theme.text }]}>
              {advertisement ? 'Edit' : 'Create'} Advertisement
            </Text>

            <Input
              label="Title *"
              placeholder="e.g., Student Discounts Available"
              value={title}
              onChangeText={setTitle}
            />

            <View style={styles.inputGroup}>
              <Text style={[styles.label, { color: theme.text }]}>Description *</Text>
              <Input
                placeholder="Describe your offer..."
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={4}
                style={styles.textArea}
              />
            </View>

            <Input
              label="Website/Link (optional)"
              placeholder="https://..."
              value={linkUrl}
              onChangeText={setLinkUrl}
            />

            <Input
              label="Contact Information *"
              placeholder="Phone or email"
              value={contactInfo}
              onChangeText={setContactInfo}
            />

            <View style={styles.imagesSection}>
              <Text style={[styles.label, { color: theme.text }]}>Media (Images & Videos) *</Text>
              <View style={styles.mediaButtonsRow}>
                <TouchableOpacity style={styles.addMediaButton} onPress={pickImages}>
                  <Ionicons name="camera" size={28} color={colors.primary} />
                  <Text style={[styles.addImageText, { color: theme.linkColor }]}>Add Photos</Text>
                </TouchableOpacity>
                
                <TouchableOpacity style={styles.addMediaButton} onPress={pickVideos}>
                  <Ionicons name="videocam" size={28} color={colors.secondary} />
                  <Text style={[styles.addImageText, { color: theme.linkColor }]}>Add Videos</Text>
                </TouchableOpacity>
              </View>

              {images.length > 0 && (
                <View>
                  <Text style={[styles.mediaLabel, { color: theme.textSecondary }]}>📷 Images ({images.length})</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagesScroll}>
                    {images.map((uri, index) => (
                      <View key={index} style={styles.imageContainer}>
                        <Image source={{ uri }} style={styles.image} />
                        <TouchableOpacity
                          style={styles.removeImageButton}
                          onPress={() => removeImage(index)}
                        >
                          <Ionicons name="close-circle" size={24} color={colors.error} />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}

              {videos.length > 0 && (
                <View style={{ marginTop: spacing.md }}>
                  <Text style={[styles.mediaLabel, { color: theme.textSecondary }]}>🎥 Videos ({videos.length})</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagesScroll}>
                    {videos.map((uri, index) => (
                      <View key={index} style={styles.imageContainer}>
                        <View style={[styles.image, styles.videoContainer]}>
                          <Ionicons name="videocam" size={48} color={colors.white} />
                        </View>
                        <TouchableOpacity
                          style={styles.removeImageButton}
                          onPress={() => removeVideo(index)}
                        >
                          <Ionicons name="close-circle" size={24} color={colors.error} />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>

            <View style={styles.formActions}>
              <Button
                title="Cancel"
                onPress={() => {
                  setShowCreateForm(false);
                  setTitle('');
                  setDescription('');
                  setLinkUrl('');
                  setContactInfo('');
                  setImages([]);
                }}
                style={styles.cancelButton}
              />
              <Button
                title={advertisement ? 'Update' : 'Create'}
                onPress={advertisement ? handleUpdateAd : handleCreateAd}
                loading={uploading}
                style={styles.submitButton}
              />
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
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
  statsCard: {
    backgroundColor: colors.white,
    marginHorizontal: spacing.lg,
    marginTop: -spacing.xl,
    padding: spacing.lg,
    borderRadius: 24,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 12,
    gap: spacing.lg,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'stretch',
    gap: spacing.md,
  },
  statItem: {
    flex: 1,
    backgroundColor: colors.backgroundGray,
    borderRadius: 18,
    paddingVertical: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
  },
  statValue: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.black,
    marginTop: spacing.xs,
  },
  statLabel: {
    fontSize: typography.sm,
    color: colors.gray,
    marginTop: spacing.xs,
  },
  adCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  adHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  adTitle: {
    flex: 1,
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
    marginRight: spacing.sm,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 12,
  },
  statusText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  adImages: {
    marginBottom: spacing.md,
  },
  adImage: {
    width: 200,
    height: 150,
    borderRadius: 12,
    marginRight: spacing.sm,
  },
  adDescription: {
    fontSize: typography.base,
    color: colors.darkGray,
    lineHeight: 22,
    marginBottom: spacing.md,
  },
  adInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
    gap: spacing.xs,
  },
  adInfoText: {
    fontSize: typography.sm,
    color: colors.darkGray,
    flex: 1,
  },
  editButton: {
    marginTop: spacing.md,
  },
  createPrompt: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.xl,
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  createPromptTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  createPromptText: {
    fontSize: typography.base,
    color: colors.gray,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  createButton: {
    width: '100%',
  },
  formCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  formTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.lg,
  },
  inputGroup: {
    marginBottom: spacing.md,
  },
  label: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  imagesSection: {
    marginBottom: spacing.lg,
  },
  mediaButtonsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  addMediaButton: {
    flex: 1,
    borderWidth: 2,
    borderColor: colors.borderGray,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addImageButton: {
    borderWidth: 2,
    borderColor: colors.borderGray,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  addImageText: {
    fontSize: typography.sm,
    color: colors.primary,
    fontWeight: typography.semibold,
    marginTop: spacing.sm,
  },
  mediaLabel: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.darkGray,
    marginBottom: spacing.sm,
  },
  videoContainer: {
    backgroundColor: colors.darkGray,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imagesScroll: {
    marginTop: spacing.sm,
  },
  imageContainer: {
    marginRight: spacing.sm,
    position: 'relative',
  },
  image: {
    width: 120,
    height: 120,
    borderRadius: 8,
  },
  removeImageButton: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: colors.white,
    borderRadius: 12,
  },
  formActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: colors.gray,
  },
  submitButton: {
    flex: 1,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  emptyTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.black,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  emptyText: {
    fontSize: typography.base,
    color: colors.gray,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  applyButton: {
    borderRadius: 12,
    overflow: 'hidden',
    width: '100%',
  },
  applyButtonGradient: {
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  applyButtonText: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.white,
  },
});
