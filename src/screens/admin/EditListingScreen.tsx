import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { Picker } from '@react-native-picker/picker';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { supabase } from '../../config/supabase';
import { useTheme } from '../../context/ThemeContext';
import { uploadMultipleImages } from '../../services/imageUploadService';
import { Listing } from '../../types';
import { colors, typography, spacing } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';

interface ListingImageItem {
  uri: string;
  isLocal: boolean;
}

export const EditListingScreen = ({ navigation, route }: any) => {
  const { listingId } = route.params;
  const { theme, isDarkMode } = useTheme();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [listing, setListing] = useState<Listing | null>(null);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [location, setLocation] = useState('');
  const [type, setType] = useState<'apartment' | 'room' | 'house' | 'bed_space' | 'squatting_space'>('apartment');
  const [bedrooms, setBedrooms] = useState('1');
  const [bathrooms, setBathrooms] = useState('1');
  const [totalRooms, setTotalRooms] = useState('1');
  const [amenities, setAmenities] = useState('');
  const [phoneNumbers, setPhoneNumbers] = useState('');
  const [university, setUniversity] = useState<'CBU' | 'Northrise' | 'Ndola' | 'ZUT' | 'Both'>('Both');
  const [images, setImages] = useState<ListingImageItem[]>([]);
  const [uploadingImages, setUploadingImages] = useState(false);

  useEffect(() => {
    fetchListing();
  }, [listingId]);

  const fetchListing = async () => {
    try {
      const { data, error } = await supabase
        .from('listings')
        .select('*')
        .eq('id', listingId)
        .single();

      if (error) throw error;

      setListing(data as Listing);
      populateForm(data as Listing);
    } catch (error: any) {
      console.error('Error loading listing:', error);
      Alert.alert('Error', 'Failed to load listing details.');
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const populateForm = (data: Listing) => {
    setTitle(data.title);
    setDescription(data.description);
    setPrice(String(data.price));
    setLocation(data.location);
    setType(data.type);
    setBedrooms(String(data.bedrooms));
    setBathrooms(String(data.bathrooms));
    setTotalRooms(String(data.total_rooms));
    setAmenities(data.amenities?.join(', ') || '');
    setPhoneNumbers(data.phone_numbers?.join(', ') || '');
    setUniversity((data.university_proximity as 'CBU' | 'Northrise' | 'Ndola' | 'ZUT' | 'Both') ?? 'Both');
    setImages((data.images || []).map((uri) => ({ uri, isLocal: false })));
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets) {
      const newImages = result.assets.map((asset) => ({ uri: asset.uri, isLocal: true }));
      setImages((prev) => [...prev, ...newImages]);
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const disableSubmit = useMemo(() => {
    return !title.trim() || !description.trim() || !price.trim() || !location.trim() || images.length === 0 || submitting;
  }, [title, description, price, location, images.length, submitting]);

  const handleSubmit = async () => {
    if (disableSubmit || !listing) return;

    setSubmitting(true);
    setUploadingImages(true);

    try {
      const amenitiesArray = amenities
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

      const phoneNumbersArray = phoneNumbers
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

      const localImages = images.filter((img) => img.isLocal).map((img) => img.uri);
      const remoteImages = images.filter((img) => !img.isLocal).map((img) => img.uri);

      let uploadedImageUrls: string[] = [];
      if (localImages.length > 0) {
        uploadedImageUrls = await uploadMultipleImages(localImages);
      }

      setUploadingImages(false);

      const updatedImages = [...remoteImages, ...uploadedImageUrls];

      const totalRoomsValue = parseInt(totalRooms, 10) || 0;
      const availableRooms = listing.available_rooms || 0;
      const newAvailableRooms = Math.min(availableRooms, totalRoomsValue);

      const { error } = await supabase
        .from('listings')
        .update({
          title: title.trim(),
          description: description.trim(),
          price: parseFloat(price),
          location: location.trim(),
          type,
          bedrooms: parseInt(bedrooms, 10) || 0,
          bathrooms: parseInt(bathrooms, 10) || 0,
          total_rooms: totalRoomsValue,
          available_rooms: newAvailableRooms,
          amenities: amenitiesArray,
          phone_numbers: phoneNumbersArray,
          images: updatedImages,
          university_proximity: university,
        })
        .eq('id', listingId);

      if (error) throw error;

      Alert.alert('Success', 'Listing updated successfully.');
      navigation.goBack();
    } catch (error: any) {
      console.error('Error updating listing:', error);
      Alert.alert('Error', error.message || 'Failed to update listing');
      setUploadingImages(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.loadingText, { color: theme.textSecondary }]}>Loading listing...</Text>
      </View>
    );
  }

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Edit Listing</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Input label="Title *" value={title} onChangeText={setTitle} />

        <View style={styles.inputGroup}>
          <Text style={[styles.label, { color: theme.text }]}>Description *</Text>
          <Input
            placeholder="Describe the property..."
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={4}
            style={styles.textArea}
          />
        </View>

        <View style={styles.row}>
          <View style={styles.halfInput}>
            <Input
              label="Price (K/month) *"
              placeholder="2000"
              value={price}
              onChangeText={setPrice}
              keyboardType="numeric"
            />
          </View>
          <View style={styles.halfInput}>
            <Input
              label="Location *"
              placeholder="e.g., Riverside"
              value={location}
              onChangeText={setLocation}
            />
          </View>
        </View>

        <View style={styles.pickerContainer}>
          <Text style={[styles.label, { color: theme.text }]}>Property Type</Text>
          <View style={[styles.pickerWrapper, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}>
            <Picker selectedValue={type} onValueChange={(value: any) => setType(value)} style={styles.picker}>
              <Picker.Item label="Apartment" value="apartment" />
              <Picker.Item label="Room" value="room" />
              <Picker.Item label="House" value="house" />
            </Picker>
          </View>
        </View>

        <View style={styles.row}>
          <View style={styles.halfInput}>
            <Input
              label="Bedrooms"
              placeholder="1"
              value={bedrooms}
              onChangeText={setBedrooms}
              keyboardType="numeric"
            />
          </View>
          <View style={styles.halfInput}>
            <Input
              label="Bathrooms"
              placeholder="1"
              value={bathrooms}
              onChangeText={setBathrooms}
              keyboardType="numeric"
            />
          </View>
        </View>

        <Input
          label="Total Rooms Available"
          placeholder="How many rooms can be booked?"
          value={totalRooms}
          onChangeText={setTotalRooms}
          keyboardType="numeric"
        />

        <View style={styles.pickerContainer}>
          <Text style={[styles.label, { color: theme.text }]}>University Proximity</Text>
          <View style={styles.pickerWrapper}>
            <Picker
              selectedValue={university}
              onValueChange={(value: any) => setUniversity(value)}
              style={styles.picker}
            >
              <Picker.Item label="All Campuses" value="Both" />
              <Picker.Item label="CBU (Copperbelt University)" value="CBU" />
              <Picker.Item label="Northrise University" value="Northrise" />
              <Picker.Item label="Zambia University College of Technology (ZUT)" value="ZUT" />
              <Picker.Item label="Ndola Campus" value="Ndola" />
            </Picker>
          </View>
        </View>

        <Input
          label="Amenities (comma separated)"
          placeholder="WiFi, Parking, Security, etc."
          value={amenities}
          onChangeText={setAmenities}
        />

        <Input
          label="Contact Phone Numbers (comma separated)"
          placeholder="+260 XXX XXXXXX, +260 XXX XXXXXX"
          value={phoneNumbers}
          onChangeText={setPhoneNumbers}
        />

        <View style={styles.imagesSection}>
          <Text style={[styles.label, { color: theme.text }]}>Images *</Text>
          <TouchableOpacity style={styles.addImageButton} onPress={pickImage} disabled={submitting}>
            <Ionicons name="camera" size={32} color={colors.primary} />
              <Text style={[styles.addImageText, { color: theme.linkColor }]}>Add Photos</Text>
          </TouchableOpacity>

          {images.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagesScroll}>
              {images.map((item, index) => (
                <View key={`${item.uri}-${index}`} style={styles.imageContainer}>
                  <Image source={{ uri: item.uri }} style={styles.image} />
                  <TouchableOpacity
                    style={styles.removeImageButton}
                    onPress={() => removeImage(index)}
                    disabled={submitting}
                  >
                    <Ionicons name="close-circle" size={24} color={colors.error} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          )}
        </View>

        {uploadingImages && (
          <View style={styles.uploadingContainer}>
            <ActivityIndicator size="small" color={colors.primary} />
              <Text style={[styles.uploadingText, { color: theme.textSecondary }]}>Processing images...</Text>
          </View>
        )}

        <Button
          title={submitting ? 'Updating Listing...' : 'Save Changes'}
          onPress={handleSubmit}
          loading={submitting}
          disabled={disableSubmit}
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
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.backgroundGray,
    padding: spacing.lg,
    gap: spacing.md,
  },
  loadingText: {
    fontSize: typography.base,
    color: colors.gray,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['3xl'],
    paddingBottom: spacing.md,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  headerTitle: {
    fontSize: typography['2xl'],
    fontWeight: typography.bold,
    color: colors.black,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  inputGroup: {
    marginBottom: spacing.md,
  },
  label: {
    fontSize: typography.sm,
    fontWeight: typography.semibold,
    color: colors.darkGray,
    marginBottom: spacing.xs,
  },
  textArea: {
    minHeight: 120,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  halfInput: {
    flex: 1,
  },
  pickerContainer: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  pickerWrapper: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderGray,
    backgroundColor: colors.white,
    overflow: 'hidden',
  },
  picker: {
    height: 48,
  },
  imagesSection: {
    marginTop: spacing.md,
  },
  addImageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    borderWidth: 2,
    borderColor: colors.primary,
    borderRadius: 12,
    borderStyle: 'dashed',
    backgroundColor: colors.white,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  addImageText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.primary,
  },
  imagesScroll: {
    marginBottom: spacing.md,
  },
  imageContainer: {
    position: 'relative',
    marginRight: spacing.md,
  },
  image: {
    width: 120,
    height: 120,
    borderRadius: 12,
  },
  removeImageButton: {
    position: 'absolute',
    top: -spacing.xs,
    right: -spacing.xs,
    backgroundColor: colors.white,
    borderRadius: 12,
  },
  uploadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  uploadingText: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  submitButton: {
    marginBottom: spacing['3xl'],
  },
});



