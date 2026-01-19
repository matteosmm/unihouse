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
  const isTrialAgent = user?.role === 'agent' && user.agent_subscription_status === 'trial';

  const isStudentFreeUpload = (() => {
    if (!user || user.role !== 'student') return false;
    const createdAt = user.created_at ? new Date(user.created_at) : null;
    if (!createdAt || Number.isNaN(createdAt.getTime())) return false;
    const diffDays = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60 * 24);
    return diffDays >= 0 && diffDays < 30;
  })();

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

    if (isTrialAgent || isStudentFreeUpload) {
      void proceedWithFreeUpload();
      return;
    }

    // Show payment requirement alert
    Alert.alert(
      'Upload Fee Required',
      'A K5 fee is required to upload items to the marketplace. This helps maintain quality and prevents spam.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Pay Now',
          onPress: () => proceedWithPayment(),
        },
      ]
    );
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
          pending_approval: true,
          payment_required: false,
          payment_status: 'verified',
          payment_amount: 0,
        });

      if (error) throw error;

      setLoading(false);
      Alert.alert('Success', 'Item submitted for approval.');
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

  const proceedWithPayment = async () => {
    setLoading(true);
    try {
      // Validate that we have images to upload
      if (images.length === 0) {
        throw new Error('No images to upload. Please add at least one photo.');
      }

      // First, upload all images to Supabase Storage
      console.log('Uploading images...');
      const uploadedImageUrls = await uploadMultipleImages(images, 'marketplace');

      // Validate that all images were uploaded successfully
      if (!uploadedImageUrls || uploadedImageUrls.length === 0) {
        throw new Error('Failed to upload images. Please try again.');
      }

      if (uploadedImageUrls.length !== images.length) {
        console.warn(`Uploaded ${uploadedImageUrls.length} images but expected ${images.length}`);
      }

      console.log('Images uploaded successfully:', uploadedImageUrls);

      // Use sanitized values
      const sanitizedTitle = sanitizeTitle(title);
      const sanitizedDescription = sanitizeDescription(description);
      const sanitizedPrice = sanitizePrice(price);

      // Create marketplace item with uploaded image URLs
      const { data: newItem, error } = await supabase
        .from('marketplace_items')
        .insert({
          title: sanitizedTitle,
          description: sanitizedDescription,
          price: sanitizedPrice,
          category,
          condition,
          images: uploadedImageUrls, // Use the uploaded URLs instead of local URIs
          seller_id: user?.id,
          sold: false,
          pending_approval: true,
          payment_required: true,
          payment_status: 'unpaid',
          payment_amount: 5,
        })
        .select()
        .single();

      if (error) throw error;

      setLoading(false);

      // Navigate to payment screenshot screen
      navigation.navigate('PaymentScreenshot', {
        referenceType: 'marketplace',
        referenceId: newItem.id,
        amount: 5,
        title: `Marketplace Upload Fee - ${title}`,
      });
    } catch (error: any) {
      setLoading(false);
      console.error('Error creating marketplace item:', error);

      // Provide user-friendly error messages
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
            Your item will be reviewed by an admin before it appears in the marketplace.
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
                <Picker.Item label="📱 Electronics" value="electronics" />
                <Picker.Item label="📚 Books" value="books" />
                <Picker.Item label="🪑 Furniture" value="furniture" />
                <Picker.Item label="👕 Clothing" value="clothing" />
                <Picker.Item label="📦 Other" value="other" />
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
                <Picker.Item label="✨ New" value="new" />
                <Picker.Item label="⭐ Like New" value="like-new" />
                <Picker.Item label="👍 Good" value="good" />
                <Picker.Item label="👌 Fair" value="fair" />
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
            <Text style={[styles.tipsTitle, { color: theme.text }]}>💡 Tips for a great listing:</Text>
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
            title={loading ? "Uploading Images..." : "Submit for Approval"}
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
