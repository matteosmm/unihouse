import React, { useState } from 'react';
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
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { uploadMultipleImages } from '../../services/imageUploadService';
import { colors, typography, spacing } from '../../theme';
import { notifyStudentsOfNewListing } from '../../services/socialFeaturesService';

export const AddListingScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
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
  const [university, setUniversity] = useState<'CBU' | 'Northrise' | 'CBU-SOM' | 'Both'>('Both');
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);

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

  const removeImage = (index: number) => {
    setImages(images.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    if (!title || !description || !price || !location) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    if (images.length === 0) {
      Alert.alert('Error', 'Please add at least one image');
      return;
    }

    setLoading(true);
    setUploadingImages(true);
    
    try {
      const amenitiesArray = amenities.split(',').map(a => a.trim()).filter(a => a);
      const phoneNumbersArray = phoneNumbers.split(',').map(p => p.trim()).filter(p => p);

      // Upload images to Supabase Storage
      console.log('Uploading images to storage...');
      const uploadedImageUrls = await uploadMultipleImages(images);
      console.log('Images uploaded successfully:', uploadedImageUrls.length);

      setUploadingImages(false);

      // Create listing with uploaded image URLs
      const totalRoomsNum = parseInt(totalRooms);
      const { data: insertedListing, error } = await supabase
        .from('listings')
        .insert({
          title,
          description,
          price: parseFloat(price),
          location,
          type,
          bedrooms: parseInt(bedrooms),
          bathrooms: parseInt(bathrooms),
          total_rooms: totalRoomsNum,
          available_rooms: totalRoomsNum,
          amenities: amenitiesArray,
          phone_numbers: phoneNumbersArray,
          images: uploadedImageUrls,
          available: true,
          owner_id: user?.id,
          university_proximity: university,
        })
        .select('id')
        .single();

      if (error) throw error;

      // Fire new listing notifications to students (ignore failures)
      try {
        if (insertedListing && user?.id) {
          await notifyStudentsOfNewListing(
            {
              listing_id: insertedListing.id,
              title,
              location,
              type,
              price: parseFloat(price),
            },
            user.id,
          );
        }
      } catch (notifyError) {
        console.error('Error notifying students of new listing (admin):', notifyError);
      }

      Alert.alert('Success', 'Listing created successfully!');
      navigation.goBack();
    } catch (error: any) {
      console.error('Error creating listing:', error);
      Alert.alert('Error', error.message || 'Failed to create listing');
      setUploadingImages(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Add Listing</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <Input
          label="Title *"
          placeholder="e.g., Modern 2-Bedroom Apartment"
          value={title}
          onChangeText={setTitle}
        />

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Description *</Text>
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
          <Text style={styles.label}>Property Type</Text>
          <View style={styles.pickerWrapper}>
            <Picker
              selectedValue={type}
              onValueChange={(value: any) => setType(value)}
              style={styles.picker}
            >
              <Picker.Item label="Apartment" value="apartment" />
              <Picker.Item label="Room" value="room" />
              <Picker.Item label="House" value="house" />
              <Picker.Item label="Bed Space" value="bed_space" />
              <Picker.Item label="Squatting Space" value="squatting_space" />
            </Picker>
          </View>
        </View>

        <View style={styles.row}>
          <View style={styles.halfInput}>
            <Input
              label="Bedspaces"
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
          <Text style={styles.label}>University Proximity</Text>
          <View style={styles.pickerWrapper}>
            <Picker
              selectedValue={university}
              onValueChange={(value: any) => setUniversity(value)}
              style={styles.picker}
            >
              <Picker.Item label="All Campuses" value="Both" />
              <Picker.Item label="CBU (Copperbelt University)" value="CBU" />
              <Picker.Item label="Northrise University" value="Northrise" />
              <Picker.Item label="CBU School of Medicine" value="CBU-SOM" />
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
          <Text style={styles.label}>Images</Text>
          <TouchableOpacity style={styles.addImageButton} onPress={pickImage}>
            <Ionicons name="camera" size={32} color={colors.primary} />
            <Text style={styles.addImageText}>Add Photos</Text>
          </TouchableOpacity>

          {images.length > 0 && (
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
          )}
        </View>

        {uploadingImages && (
          <View style={styles.uploadingContainer}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.uploadingText}>Uploading images...</Text>
          </View>
        )}

        <Button
          title={uploadingImages ? "Uploading Images..." : "Create Listing"}
          onPress={handleSubmit}
          loading={loading}
          disabled={uploadingImages}
          style={styles.submitButton}
        />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.white,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
  },
  content: {
    flex: 1,
    padding: spacing.lg,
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
  row: {
    flexDirection: 'row',
    marginHorizontal: -spacing.xs,
  },
  halfInput: {
    flex: 1,
    paddingHorizontal: spacing.xs,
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
    fontSize: typography.base,
    color: colors.primary,
    fontWeight: typography.semibold,
    marginTop: spacing.sm,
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
  uploadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    backgroundColor: colors.backgroundGray,
    borderRadius: 8,
    marginBottom: spacing.md,
  },
  uploadingText: {
    fontSize: typography.base,
    color: colors.darkGray,
    marginLeft: spacing.sm,
  },
  submitButton: {
    marginTop: spacing.xl,
    marginBottom: spacing['2xl'],
  },
});
