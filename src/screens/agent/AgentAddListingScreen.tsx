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
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { Picker } from '@react-native-picker/picker';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../config/supabase';
import { uploadMultipleImages } from '../../services/imageUploadService';
import { colors, typography, spacing } from '../../theme';
import { AgentScreenLayout } from '../../components/agent/AgentScreenLayout';
import { notifyStudentsOfNewListing } from '../../services/socialFeaturesService';
import { canAgentUpload, getTrialStatusInfo } from '../../utils/agentUtils';
import { captureCurrentLocation, hasValidCoords } from '../../services/locationService';
import { MapboxWebMap } from '../../components/MapboxWebMap';

export const AgentAddListingScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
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
  const [landlordPhone, setLandlordPhone] = useState('');
  const [university, setUniversity] = useState<'CBU' | 'Northrise' | 'Ndola' | 'ZUT' | 'Both'>('Both');
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [capturingLocation, setCapturingLocation] = useState(false);
  const [mapVisible, setMapVisible] = useState(false);

  const useCurrentLocation = async () => {
    setCapturingLocation(true);
    try {
      const loc = await captureCurrentLocation();
      if (!loc) {
        Alert.alert(
          'Location unavailable',
          'Could not get your location. Please enable location permission, or pin it on the map instead.'
        );
        return;
      }
      setLatitude(loc.latitude);
      setLongitude(loc.longitude);
    } finally {
      setCapturingLocation(false);
    }
  };

  const canUpload = canAgentUpload(user);
  const trialStatus = getTrialStatusInfo(user);

  const pickImages = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });

    if (!result.canceled && result.assets) {
      const newImages = result.assets.map((asset) => asset.uri);

      setImages((prev) => [...prev, ...newImages]);
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    // Check if agent can upload
    if (!canUpload) {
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
          'Your account does not have permission to upload listings. Contact support for assistance.'
        );
      }
      return;
    }

    if (!title || !description || !price || !location) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    if (images.length === 0) {
      Alert.alert('Error', 'Please add at least one image');
      return;
    }

    // Guard the numeric columns so a bad value surfaces as a readable message
    // instead of a Postgres "numeric field overflow".
    const priceValue = parseFloat(price);
    if (!Number.isFinite(priceValue) || priceValue < 0) {
      Alert.alert('Error', 'Enter a valid price.');
      return;
    }
    if (priceValue > 9_999_999_999) {
      Alert.alert('Error', 'That price is too large. Enter the monthly rent in Kwacha.');
      return;
    }

    if (!hasValidCoords(latitude, longitude)) {
      Alert.alert(
        'Location Required',
        'Pin the boarding house on the map, or use "Use my location" while you are there. Students rely on this to find and get directions to the house.'
      );
      return;
    }

    setLoading(true);
    setUploadingImages(true);

    try {
      const amenitiesArray = amenities.split(',').map((item) => item.trim()).filter(Boolean);
      const phoneNumbersArray = phoneNumbers.split(',').map((item) => item.trim()).filter(Boolean);

      const uploadedImageUrls = await uploadMultipleImages(images);
      setUploadingImages(false);

      const totalRoomsValue = parseInt(totalRooms, 10);

      const { data: insertedListing, error } = await supabase
        .from('listings')
        .insert({
          title,
          description,
          price: parseFloat(price),
          location,
          type,
          bedrooms: parseInt(bedrooms, 10) || 0,
          bathrooms: parseInt(bathrooms, 10) || 0,
          total_rooms: totalRoomsValue,
          available_rooms: totalRoomsValue,
          amenities: amenitiesArray,
          phone_numbers: phoneNumbersArray,
          images: uploadedImageUrls,
          available: true,
          occupancy_status: 'available',
          owner_id: user?.id,
          university_proximity: university,
          landlord_phone: landlordPhone.trim() || null,
          latitude,
          longitude,
        })
        .select('id')
        .single();

      if (error) throw error;

      // Announce it to students, but do NOT hold the screen on it. The listing
      // is saved by this point; the broadcast is a fan-out across the whole
      // student body and awaiting it left the uploader on a spinner for it.
      if (insertedListing && user?.id) {
        void notifyStudentsOfNewListing(
          {
            listing_id: insertedListing.id,
            title,
            location,
            type,
            price: parseFloat(price),
          },
          user.id,
        ).catch((notifyError) =>
          console.error('Error notifying students of new listing (agent):', notifyError)
        );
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
    <AgentScreenLayout backgroundColor={colors.surface}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.black} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Add Listing</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={[
          styles.contentContainer,
          { paddingBottom: insets.bottom + spacing['3xl'] },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Input label="Title *" placeholder="e.g., Modern Apartment" value={title} onChangeText={setTitle} />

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
              placeholder="2500"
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
            <Picker selectedValue={type} onValueChange={(value: any) => setType(value)} style={styles.picker} mode="dropdown">
              <Picker.Item label="Apartment" value="apartment" color={colors.primary} style={styles.pickerItem} />
              <Picker.Item label="Room" value="room" color={colors.primary} style={styles.pickerItem} />
              <Picker.Item label="House" value="house" color={colors.primary} style={styles.pickerItem} />
              <Picker.Item label="Bed Space" value="bed_space" color={colors.primary} style={styles.pickerItem} />
              <Picker.Item label="Squatting Space" value="squatting_space" color={colors.primary} style={styles.pickerItem} />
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
          label="Total Rooms"
          placeholder="How many rooms can be booked?"
          value={totalRooms}
          onChangeText={setTotalRooms}
          keyboardType="numeric"
        />

        <View style={styles.pickerContainer}>
          <Text style={styles.label}>University Proximity</Text>
          <View style={styles.pickerWrapper}>
            <Picker selectedValue={university} onValueChange={(value: any) => setUniversity(value)} style={styles.picker} mode="dropdown">
              <Picker.Item label="All Campuses" value="Both" color={colors.primary} style={styles.pickerItem} />
              <Picker.Item label="CBU (Copperbelt University)" value="CBU" color={colors.primary} style={styles.pickerItem} />
              <Picker.Item label="Northrise University" value="Northrise" color={colors.primary} style={styles.pickerItem} />
              <Picker.Item label="Zambia University College of Technology (ZUT)" value="ZUT" color={colors.primary} style={styles.pickerItem} />
              <Picker.Item label="Ndola Campus" value="Ndola" color={colors.primary} style={styles.pickerItem} />
            </Picker>
          </View>
        </View>

        <Input
          label="Amenities (comma separated)"
          placeholder="WiFi, Parking, Security"
          value={amenities}
          onChangeText={setAmenities}
        />

        <Input
          label="Contact Phone Numbers (comma separated)"
          placeholder="+260 XXX XXXXXX, +260 XXX XXXXXX"
          value={phoneNumbers}
          onChangeText={setPhoneNumbers}
        />

        <Input
          label="Landlord's Phone Line"
          placeholder="+260 XXX XXXXXX — used to confirm bookings"
          value={landlordPhone}
          onChangeText={setLandlordPhone}
          keyboardType="phone-pad"
        />

        {/* Boarding house location */}
        <View style={styles.locationSection}>
          <Text style={styles.label}>Boarding House Location *</Text>
          <Text style={styles.locationHint}>
            Required. Capture the exact spot with GPS if you're there, or pin it on the map.
          </Text>
          <View style={styles.locationButtons}>
            <TouchableOpacity
              style={[styles.locationBtn, { backgroundColor: colors.primary }]}
              onPress={useCurrentLocation}
              disabled={capturingLocation}
            >
              {capturingLocation ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Ionicons name="locate" size={18} color={colors.white} />
              )}
              <Text style={styles.locationBtnText}>Use my location</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.locationBtn, { backgroundColor: colors.secondary }]}
              onPress={() => setMapVisible(true)}
            >
              <Ionicons name="map" size={18} color={colors.white} />
              <Text style={styles.locationBtnText}>Pin on map</Text>
            </TouchableOpacity>
          </View>
          {hasValidCoords(latitude, longitude) ? (
            <View style={styles.coordsRow}>
              <Ionicons name="checkmark-circle" size={16} color={colors.success} />
              <Text style={styles.coordsText}>
                Pinned: {latitude?.toFixed(5)}, {longitude?.toFixed(5)}
              </Text>
            </View>
          ) : (
            <View style={styles.coordsRow}>
              <Ionicons name="alert-circle" size={16} color={colors.error} />
              <Text style={styles.coordsRequired}>
                Location required — pin the house before saving
              </Text>
            </View>
          )}
        </View>

        <View style={styles.imagesSection}>
          <Text style={styles.label}>Images *</Text>
          <TouchableOpacity style={styles.addImageButton} onPress={pickImages}>
            <Ionicons name="camera" size={32} color={colors.primary} />
            <Text style={styles.addImageText}>Add Photos</Text>
          </TouchableOpacity>

          {images.length > 0 && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagesScroll}>
              {images.map((uri, index) => (
                <View key={index} style={styles.imageContainer}>
                  <Image source={{ uri }} style={styles.imagePreview} />
                  <TouchableOpacity style={styles.removeImageButton} onPress={() => removeImage(index)}>
                    <Ionicons name="close-circle" size={24} color={colors.error} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          )}

          {images.length === 0 && (
            <View style={styles.noImagesPlaceholder}>
              <Ionicons name="image-outline" size={48} color={colors.lightGray} />
              <Text style={styles.noImagesText}>No photos added yet</Text>
              <Text style={styles.noImagesSubtext}>Add photos to showcase your listing</Text>
            </View>
          )}
        </View>

        {uploadingImages && (
          <View style={styles.uploadIndicator}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.uploadText}>Uploading images...</Text>
          </View>
        )}

        <Button
          title={uploadingImages ? 'Uploading Images...' : 'Create Listing'}
          onPress={handleSubmit}
          loading={loading}
          disabled={uploadingImages}
          style={styles.submitButton}
        />
      </ScrollView>

      {/* Map picker modal */}
      <Modal visible={mapVisible} animationType="slide" onRequestClose={() => setMapVisible(false)}>
        <View style={styles.mapModal}>
          <View style={styles.mapModalHeader}>
            <TouchableOpacity onPress={() => setMapVisible(false)}>
              <Ionicons name="close" size={26} color={colors.black} />
            </TouchableOpacity>
            <Text style={styles.mapModalTitle}>Pin the boarding house</Text>
            <TouchableOpacity onPress={() => setMapVisible(false)}>
              <Text style={styles.mapDone}>Done</Text>
            </TouchableOpacity>
          </View>
          <MapboxWebMap
            mode="pick"
            center={
              hasValidCoords(latitude, longitude)
                ? { latitude: latitude as number, longitude: longitude as number }
                : undefined
            }
            onPick={(c) => {
              setLatitude(c.latitude);
              setLongitude(c.longitude);
            }}
          />
        </View>
      </Modal>
    </AgentScreenLayout>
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
  contentContainer: {
    paddingBottom: spacing['2xl'],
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
    color: colors.primary,
  },
  pickerItem: {
    backgroundColor: colors.white,
    color: colors.primary,
    fontSize: 16,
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
  imagePreview: {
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
  noImagesPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    backgroundColor: colors.backgroundGray,
    borderRadius: 12,
  },
  noImagesText: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.gray,
    marginTop: spacing.md,
  },
  noImagesSubtext: {
    fontSize: typography.sm,
    color: colors.lightGray,
    marginTop: spacing.xs,
  },
  uploadIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    backgroundColor: colors.backgroundGray,
    borderRadius: 8,
    marginBottom: spacing.md,
  },
  uploadText: {
    fontSize: typography.base,
    color: colors.darkGray,
    marginLeft: spacing.sm,
  },
  submitButton: {
    marginTop: spacing.xl,
    marginBottom: 0,
  },
  locationSection: {
    marginBottom: spacing.lg,
  },
  locationHint: {
    fontSize: typography.xs,
    color: colors.gray,
    marginBottom: spacing.sm,
  },
  locationButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  locationBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: 12,
  },
  locationBtnText: {
    color: colors.white,
    fontSize: typography.sm,
    fontWeight: typography.semibold,
  },
  coordsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  coordsText: {
    fontSize: typography.sm,
    color: colors.darkGray,
    fontWeight: typography.semibold,
  },
  coordsRequired: {
    fontSize: typography.sm,
    color: colors.error,
    fontWeight: typography.semibold,
  },
  mapModal: {
    flex: 1,
    backgroundColor: colors.white,
  },
  mapModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  mapModalTitle: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.black,
  },
  mapDone: {
    fontSize: typography.base,
    fontWeight: typography.bold,
    color: colors.primary,
  },
});


