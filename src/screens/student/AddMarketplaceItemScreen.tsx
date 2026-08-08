import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { Picker } from '@react-native-picker/picker';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { uploadMultipleImages } from '../../services/imageUploadService';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { colors, gradients, spacing, typography } from '../../theme';
import { canAgentUpload, getTrialStatusInfo } from '../../utils/agentUtils';
import { getMarketplaceAccess } from '../../services/marketplaceSubscriptionService';
import {
  sanitizeTitle,
  sanitizeDescription,
  sanitizePrice,
  checkRateLimit,
} from '../../utils/security';

export const AddMarketplaceItemScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState<'electronics' | 'books' | 'furniture' | 'clothing' | 'other'>('electronics');
  const [condition, setCondition] = useState<'new' | 'like-new' | 'good' | 'fair'>('good');
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const canUpload = canAgentUpload(user);
  const trialStatus = getTrialStatusInfo(user);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets) {
      const newImages = result.assets.map(asset => asset.uri);
      setImages([...images, ...newImages]);
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    
    if (status !== 'granted') {
      Alert.alert('Permission Required', 'Camera permission is needed to take photos');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      quality: 0.8,
      allowsEditing: true,
    });

    if (!result.canceled && result.assets) {
      setImages([...images, result.assets[0].uri]);
    }
  };

  const removeImage = (index: number) => {
    setImages(images.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    // Rate limiting - prevent spam uploads
    const rateLimit = checkRateLimit('marketplace_upload', 5, 3600000); // 5 uploads per hour
    if (!rateLimit.allowed) {
      Alert.alert(
        'Upload Limit Reached',
        'You have reached the upload limit. Please try again later.'
      );
      return;
    }

    // Students pay K5 a week for upload access. The marketplace screen hides
    // the add button without it, but this screen is reachable by other routes,
    // so the check is repeated where it actually matters. Re-read rather than
    // trusting the cached profile: a subscription can lapse mid-session, and
    // getMarketplaceAccess sweeps expiry before answering.
    if (user?.role === 'student' && user?.id) {
      const access = await getMarketplaceAccess(user.id);
      if (!access.canUpload) {
        Alert.alert(
          'Marketplace access needed',
          'Selling on the marketplace costs K5 a week. Buy a week to start posting.',
          [
            { text: 'Not now', style: 'cancel' },
            {
              text: 'Get access',
              onPress: () => navigation.navigate('RequestMarketplaceAccess'),
            },
          ]
        );
        return;
      }
    }

    // Check if agent can upload (only applies to agents, students are not affected)
    if (user?.role === 'agent' && !canUpload) {
      if (trialStatus.trialEnded) {
        Alert.alert(
          'Trial Ended',
          trialStatus.message,
          [
            {
              text: 'Cancel',
              style: 'cancel',
            },
            {
              text: 'Subscribe',
              onPress: () => navigation.navigate('AgentBilling'),
            },
          ]
        );
      } else {
        Alert.alert(
          'Upload Restricted',
          'Your account does not have permission to upload marketplace items. Contact support for assistance.'
        );
      }
      return;
    }

    // Sanitize inputs
    const sanitizedTitle = sanitizeTitle(title);
    const sanitizedDescription = sanitizeDescription(description);
    const sanitizedPrice = sanitizePrice(price);

    // Validate sanitized inputs
    if (!sanitizedTitle || sanitizedTitle.length < 3) {
      Alert.alert('Error', 'Please enter a valid title (at least 3 characters)');
      return;
    }

    if (!sanitizedDescription || sanitizedDescription.length < 10) {
      Alert.alert('Error', 'Please enter a valid description (at least 10 characters)');
      return;
    }

    if (sanitizedPrice === null || sanitizedPrice <= 0) {
      Alert.alert('Error', 'Please enter a valid price');
      return;
    }

    // Validate category
    const validCategories = ['electronics', 'books', 'furniture', 'clothing', 'other'];
    if (!validCategories.includes(category)) {
      Alert.alert('Error', 'Please select a valid category');
      return;
    }

    // Validate condition
    const validConditions = ['new', 'like-new', 'good', 'fair'];
    if (!validConditions.includes(condition)) {
      Alert.alert('Error', 'Please select a valid condition');
      return;
    }

    if (images.length === 0) {
      Alert.alert('Error', 'Please add at least one photo of your item');
      return;
    }

    // Limit number of images
    if (images.length > 10) {
      Alert.alert('Error', 'Maximum 10 images allowed');
      return;
    }

    // No per-upload fee any more. The K5 is a weekly subscription bought once
    // on the access screen and checked above, so charging again here would bill
    // the same access twice - and the old per-upload flow collected it through
    // the manual payment-screenshot gateway, which is gone.
    void proceedWithFreeUpload();
  };

  const proceedWithFreeUpload = async () => {
    setLoading(true);
    try {
      if (images.length === 0) {
        throw new Error('No images to upload. Please add at least one photo.');
      }

      const uploadedImageUrls = await uploadMultipleImages(images, 'marketplace');
      if (!uploadedImageUrls || uploadedImageUrls.length === 0) {
        throw new Error('Failed to upload images. Please try again.');
      }

      // Use sanitized values
      const sanitizedTitle = sanitizeTitle(title);
      const sanitizedDescription = sanitizeDescription(description);
      const sanitizedPrice = sanitizePrice(price);

      const { error } = await supabase
        .from('marketplace_items')
        .insert({
          title: sanitizedTitle,
          description: sanitizedDescription,
          price: sanitizedPrice,
          category,
          condition,
          images: uploadedImageUrls,
          seller_id: user?.id,
          sold: false,
          // Live immediately. The seller has already paid for the week, and
          // that payment is confirmed by Bila, not by a person - asking an
          // admin to re-confirm it afterwards left paid listings invisible
          // until someone happened to open the queue.
          pending_approval: false,
          payment_required: false,
          payment_status: 'verified',
          payment_amount: 0,
        });

      if (error) throw error;

      setLoading(false);
      Alert.alert('Listed', 'Your item is live on the marketplace.');
      navigation.goBack();
    } catch (error: any) {
      setLoading(false);

      let errorMessage = 'Failed to create item. Please try again.';
      if (error.message?.includes('memory') || error.message?.includes('OOM')) {
        errorMessage = 'Images are too large. Please select smaller photos (under 5MB each).';
      } else if (error.message?.includes('network') || error.message?.includes('fetch')) {
        errorMessage = 'Network error. Please check your connection and try again.';
      } else if (error.message) {
        errorMessage = error.message;
      }

      Alert.alert('Error', errorMessage);
    }
  };


  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Upload Item</Text>
        <View style={{ width: 24 }} />
      </LinearGradient>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.infoCard, { backgroundColor: theme.highlightColor }]}>
          <Ionicons name="information-circle" size={20} color={colors.primary} />
          <Text style={[styles.infoText, { color: theme.text }]}>
            Your item goes live on the marketplace as soon as you post it.
          </Text>
        </View>

        <View style={[styles.formCard, { backgroundColor: theme.card }]}>
          <Input
            label="Item Title *"
            placeholder="e.g., iPhone 13 Pro Max"
            value={title}
            onChangeText={setTitle}
          />

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.text }]}>Description *</Text>
            <Input
              placeholder="Describe your item in detail..."
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              style={styles.textArea}
            />
          </View>

          <Input
            label="Price (K) *"
            placeholder="e.g., 5000"
            value={price}
            onChangeText={setPrice}
            keyboardType="numeric"
          />

          <View style={styles.pickerContainer}>
            <Text style={[styles.label, { color: theme.text }]}>Category</Text>
            <View style={[styles.pickerWrapper, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Picker
                selectedValue={category}
                onValueChange={(value: any) => setCategory(value)}
                style={styles.picker}
              >
                <Picker.Item label="ðŸ“± Electronics" value="electronics" />
                <Picker.Item label="ðŸ“š Books" value="books" />
                <Picker.Item label="ðŸª‘ Furniture" value="furniture" />
                <Picker.Item label="ðŸ‘• Clothing" value="clothing" />
                <Picker.Item label="ðŸ“¦ Other" value="other" />
              </Picker>
            </View>
          </View>

          <View style={styles.pickerContainer}>
            <Text style={[styles.label, { color: theme.text }]}>Condition</Text>
            <View style={[styles.pickerWrapper, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Picker
                selectedValue={condition}
                onValueChange={(value: any) => setCondition(value)}
                style={styles.picker}
              >
                <Picker.Item label="âœ¨ New" value="new" />
                <Picker.Item label="â­ Like New" value="like-new" />
                <Picker.Item label="ðŸ‘ Good" value="good" />
                <Picker.Item label="ðŸ‘Œ Fair" value="fair" />
              </Picker>
            </View>
          </View>

          <View style={styles.imagesSection}>
            <Text style={[styles.label, { color: theme.text }]}>Photos * (Add at least 1)</Text>
            
            <View style={styles.imageButtonsRow}>
              <TouchableOpacity style={styles.imageButton} onPress={pickImage}>
                <Ionicons name="images" size={28} color={colors.primary} />
                <Text style={styles.imageButtonText}>Gallery</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.imageButton} onPress={takePhoto}>
                <Ionicons name="camera" size={28} color={colors.primary} />
                <Text style={styles.imageButtonText}>Camera</Text>
              </TouchableOpacity>
            </View>

            {images.length > 0 && (
              <View style={styles.imagesGrid}>
                {images.map((uri, index) => (
                  <View key={index} style={styles.imageContainer}>
                    <Image source={{ uri }} style={styles.image} />
                    <TouchableOpacity
                      style={styles.removeImageButton}
                      onPress={() => removeImage(index)}
                    >
                      <Ionicons name="close-circle" size={24} color={colors.error} />
                    </TouchableOpacity>
                    {index === 0 && (
                      <View style={styles.primaryBadge}>
                        <Text style={styles.primaryBadgeText}>Main</Text>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}

            {images.length === 0 && (
              <View style={styles.noImagesPlaceholder}>
                <Ionicons name="image-outline" size={48} color={colors.lightGray} />
                <Text style={[styles.noImagesText, { color: theme.text }]}>No photos added yet</Text>
                <Text style={[styles.noImagesSubtext, { color: theme.textSecondary }]}>Add photos to showcase your item</Text>
              </View>
            )}
          </View>

          <View style={[styles.tipsCard, { backgroundColor: theme.surface }]}
          >
            <Text style={[styles.tipsTitle, { color: theme.text }]}>ðŸ’¡ Tips for a great listing:</Text>
            <View style={styles.tip}>
              <Ionicons name="checkmark-circle" size={16} color={colors.success} />
              <Text style={[styles.tipText, { color: theme.textSecondary }]}>Use clear, well-lit photos</Text>
            </View>
            <View style={styles.tip}>
              <Ionicons name="checkmark-circle" size={16} color={colors.success} />
              <Text style={[styles.tipText, { color: theme.textSecondary }]}>Write a detailed description</Text>
            </View>
            <View style={styles.tip}>
              <Ionicons name="checkmark-circle" size={16} color={colors.success} />
              <Text style={[styles.tipText, { color: theme.textSecondary }]}>Set a fair, competitive price</Text>
            </View>
            <View style={styles.tip}>
              <Ionicons name="checkmark-circle" size={16} color={colors.success} />
              <Text style={[styles.tipText, { color: theme.textSecondary }]}>Be honest about the condition</Text>
            </View>
          </View>

          <Button
            title={loading ? "Uploading Images..." : "Post Item"}
            onPress={handleSubmit}
            loading={loading}
            disabled={loading}
            style={styles.submitButton}
          />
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.lg,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
  },
  content: {
    flex: 1,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary + '15',
    margin: spacing.lg,
    padding: spacing.md,
    borderRadius: 12,
    gap: spacing.sm,
  },
  infoText: {
    flex: 1,
    fontSize: typography.sm,
    color: colors.primary,
    lineHeight: 20,
  },
  formCard: {
    backgroundColor: colors.white,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    padding: spacing.lg,
    borderRadius: 16,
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
  pickerContainer: {
    marginBottom: spacing.md,
  },
  pickerWrapper: {
    borderWidth: 1,
    borderColor: colors.borderGray,
    borderRadius: 8,
    backgroundColor: colors.white,
  },
  picker: {
    height: 50,
  },
  imagesSection: {
    marginBottom: spacing.lg,
  },
  imageButtonsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  imageButton: {
    flex: 1,
    borderWidth: 2,
    borderColor: colors.primary,
    borderStyle: 'dashed',
    borderRadius: 12,
    padding: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary + '05',
  },
  imageButtonText: {
    fontSize: typography.sm,
    color: colors.primary,
    fontWeight: typography.semibold,
    marginTop: spacing.xs,
  },
  imagesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  imageContainer: {
    width: '31%',
    aspectRatio: 1,
    position: 'relative',
    borderRadius: 8,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  removeImageButton: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: colors.white,
    borderRadius: 12,
  },
  primaryBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    borderRadius: 4,
  },
  primaryBadgeText: {
    fontSize: typography.xs,
    color: colors.white,
    fontWeight: typography.bold,
  },
  noImagesPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    backgroundColor: colors.backgroundGray,
    borderRadius: 12,
  },
  noImagesText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.darkGray,
    marginTop: spacing.sm,
  },
  noImagesSubtext: {
    fontSize: typography.sm,
    color: colors.gray,
    marginTop: spacing.xs,
  },
  tipsCard: {
    backgroundColor: colors.backgroundGray,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.lg,
  },
  tipsTitle: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.black,
    marginBottom: spacing.sm,
  },
  tip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  tipText: {
    fontSize: typography.sm,
    color: colors.darkGray,
  },
  submitButton: {
    marginBottom: spacing.md,
  },
});
