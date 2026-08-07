import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
  Modal,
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
import { captureCurrentLocation, hasValidCoords } from '../../services/locationService';
import { MapboxWebMap } from '../../components/MapboxWebMap';
import { uploadMultipleImages } from '../../services/imageUploadService';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { notifyStudentsOfNewListing } from '../../services/socialFeaturesService';

// Helper function to get full university name from code
const getUniversityLabel = (code: string): string => {
  const universities: Record<string, string> = {
    'CBU': 'Copperbelt University (CBU)',
    'CBU-SOM': 'CBU School of Medicine',
    'Northrise': 'Northrise University',
    'Mukuba': 'Mukuba University',
    'UNZA': 'University of Zambia (UNZA)',
    'ZAOU': 'Zambian Open University',
    'Cavendish': 'Cavendish University Zambia',
    'UNILUS': 'University of Lusaka',
    'LAMU': 'Lusaka Apex Medical University',
    'ZCAS': 'ZCAS University',
    'Chalimbana': 'Chalimbana University',
    'LMMU': 'Levy Mwanawasa Medical University',
    'DMI': 'DMI - St. Eugene University',
    'Texila': 'Texila American University',
    'Mulungushi': 'Mulungushi University',
    'VFUT': 'Victoria Falls University of Technology',
    'KNU': 'Kwame Nkrumah University',
    'Mansa': 'Mansa University',
    'ZCU': 'Zambia Catholic University',
    'ICU': 'Information & Communications University',
    'ZUT': 'Zambia University College of Technology (ZUT)',
    'ZESCO': 'ZESCO Training Centre',
    'Both': 'All Campuses',
  };
  return universities[code] || code;
};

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
  // Agents can only list for their registered university, admins can choose any
  const isAdmin = user?.role === 'admin';
  const agentUniversity = user?.university || 'CBU';
  const [university, setUniversity] = useState<string>(isAdmin ? 'Both' : agentUniversity);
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
          'Could not get your location. Enable location permission, or pin it on the map instead.'
        );
        return;
      }
      setLatitude(loc.latitude);
      setLongitude(loc.longitude);
    } finally {
      setCapturingLocation(false);
    }
  };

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

    // Required for the same reason as on the assistance screen: without a pin
    // the listing never appears on the map and a student who pays to unlock
    // the location gets nothing.
    if (!hasValidCoords(latitude, longitude)) {
      Alert.alert(
        'Location Required',
        'Pin the boarding house on the map, or use "Use my location" while you are there.'
      );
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
          console.error('Error notifying students of new listing (admin):', notifyError)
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
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Add Listing</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.infoCard, { backgroundColor: isDarkMode ? theme.card : colors.primaryMuted, borderColor: theme.border }]}> 
          <Ionicons name="information-circle" size={20} color={colors.primary} />
          <Text style={[styles.infoText, { color: theme.text }]}>Create a complete listing with clear details and quality photos to improve student trust.</Text>
        </View>

        <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}> 
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Basic Information</Text>
          <Input
            label="Title *"
            placeholder="e.g., Modern 2-Bedroom Apartment"
            value={title}
            onChangeText={setTitle}
          />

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
        </View>

        <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}> 
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Property Details</Text>
          <View style={styles.pickerContainer}>
            <Text style={[styles.label, { color: theme.text }]}>Property Type</Text>
            <View style={[styles.pickerWrapper, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}> 
              <Picker
                selectedValue={type}
                onValueChange={(value: any) => setType(value)}
                style={[styles.picker, { color: theme.text }]}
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
        </View>

        <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}> 
          <Text style={[styles.sectionTitle, { color: theme.text }]}>University and Contact</Text>
          <View style={styles.pickerContainer}>
            <Text style={[styles.label, { color: theme.text }]}>University Proximity</Text>
            {isAdmin ? (
              <View style={[styles.pickerWrapper, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}> 
                <Picker
                  selectedValue={university}
                  onValueChange={(value: any) => setUniversity(value)}
                  style={[styles.picker, { color: theme.text }]}
                >
                  <Picker.Item label="All Campuses" value="Both" />
                  <Picker.Item label="Copperbelt University (CBU)" value="CBU" />
                  <Picker.Item label="CBU School of Medicine" value="CBU-SOM" />
                  <Picker.Item label="Northrise University" value="Northrise" />
                  <Picker.Item label="Mukuba University" value="Mukuba" />
                  <Picker.Item label="University of Zambia (UNZA)" value="UNZA" />
                  <Picker.Item label="Zambian Open University (ZAOU)" value="ZAOU" />
                  <Picker.Item label="Cavendish University" value="Cavendish" />
                  <Picker.Item label="University of Lusaka (UNILUS)" value="UNILUS" />
                  <Picker.Item label="Lusaka Apex Medical University" value="LAMU" />
                  <Picker.Item label="ZCAS University" value="ZCAS" />
                  <Picker.Item label="Chalimbana University" value="Chalimbana" />
                  <Picker.Item label="Levy Mwanawasa Medical University" value="LMMU" />
                  <Picker.Item label="DMI - St. Eugene University" value="DMI" />
                  <Picker.Item label="Texila American University" value="Texila" />
                  <Picker.Item label="Mulungushi University" value="Mulungushi" />
                  <Picker.Item label="Victoria Falls University of Technology" value="VFUT" />
                  <Picker.Item label="Kwame Nkrumah University" value="KNU" />
                  <Picker.Item label="Mansa University" value="Mansa" />
                  <Picker.Item label="Zambia Catholic University" value="ZCU" />
                  <Picker.Item label="ICU" value="ICU" />
                  <Picker.Item label="Zambia University College of Technology (ZUT)" value="ZUT" />
                </Picker>
              </View>
            ) : (
              <View style={[styles.pickerWrapper, styles.disabledPicker, { borderColor: theme.border }]}> 
                <View style={styles.lockedUniversity}>
                  <Ionicons name="lock-closed" size={16} color={colors.gray} style={{ marginRight: spacing.xs }} />
                  <Text style={[styles.lockedUniversityText, { color: theme.text }]}>
                    {getUniversityLabel(agentUniversity)}
                  </Text>
                </View>
                <Text style={styles.lockedHint}>
                  Agents can only list properties near their registered university
                </Text>
              </View>
            )}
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
        </View>

        {/* Boarding house location */}
        <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Boarding House Location *</Text>
          <Text style={[styles.locationHint, { color: theme.textSecondary }]}>
            Required. Capture the exact spot with GPS if you are there, or pin it on the map.
            Students unlock this after paying the reservation fee.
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
              <Text style={[styles.coordsText, { color: theme.text }]}>
                Pinned: {latitude?.toFixed(5)}, {longitude?.toFixed(5)}
              </Text>
            </View>
          ) : (
            <View style={styles.coordsRow}>
              <Ionicons name="alert-circle" size={16} color={colors.error} />
              <Text style={styles.coordsRequired}>
                Location required - pin the house before saving
              </Text>
            </View>
          )}
        </View>
        <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}> 
          <View style={styles.mediaHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Photos</Text>
            {images.length > 0 && (
              <View style={styles.imageCountBadge}>
                <Text style={styles.imageCountText}>{images.length}</Text>
              </View>
            )}
          </View>

          <TouchableOpacity style={[styles.addImageButton, { borderColor: theme.border }]} onPress={pickImage}>
            <Ionicons name="camera" size={32} color={colors.primary} />
            <Text style={styles.addImageText}>Add Photos</Text>
            <Text style={styles.addImageHint}>Use bright and clear room photos</Text>
          </TouchableOpacity>

          {images.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imagesScroll}>
              {images.map((uri, index) => (
                <View key={index} style={styles.imageContainer}>
                  <Image source={{ uri }} style={styles.image} />
                  <TouchableOpacity
                    style={styles.removeImageButton}
                    onPress={() => removeImage(index)}
                  >
                    <Ionicons name="close-circle" size={22} color={colors.error} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          ) : (
            <Text style={[styles.emptyMediaText, { color: theme.textSecondary }]}>No photos selected yet.</Text>
          )}
        </View>

        {uploadingImages && (
          <View style={styles.uploadingContainer}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.uploadingText}>Uploading images...</Text>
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

      {/* Map picker */}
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
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  locationHint: { fontSize: typography.sm, lineHeight: 19, marginBottom: spacing.md },
  locationButtons: { flexDirection: 'row', gap: spacing.sm },
  locationBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 12,
  },
  locationBtnText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.semibold },
  coordsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.sm },
  coordsText: { fontSize: typography.sm, fontWeight: typography.semibold },
  coordsRequired: { fontSize: typography.sm, color: colors.error, fontWeight: typography.semibold },
  mapModal: { flex: 1, backgroundColor: colors.white },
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
  mapModalTitle: { fontSize: typography.base, fontWeight: typography.bold, color: colors.black },
  mapDone: { fontSize: typography.base, fontWeight: typography.bold, color: colors.primary },
  container: {
    flex: 1,
    backgroundColor: colors.white,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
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
  },
  contentContainer: {
    padding: spacing.lg,
    paddingBottom: spacing['3xl'],
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  infoText: {
    flex: 1,
    fontSize: typography.sm,
    lineHeight: 20,
  },
  sectionCard: {
    borderRadius: borderRadius.lg,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    marginBottom: spacing.sm,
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
    borderRadius: borderRadius.md,
    backgroundColor: colors.white,
  },
  disabledPicker: {
    backgroundColor: colors.backgroundGray,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  lockedUniversity: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lockedUniversityText: {
    fontSize: typography.base,
    color: colors.black,
    fontWeight: typography.semibold,
  },
  lockedHint: {
    fontSize: typography.xs,
    color: colors.gray,
    marginTop: spacing.xs,
    lineHeight: 18,
  },
  picker: {
    height: 50,
  },
  imagesSection: {
    marginBottom: spacing.lg,
  },
  mediaHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  imageCountBadge: {
    minWidth: 26,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.full,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
  },
  imageCountText: {
    fontSize: typography.xs,
    fontWeight: typography.semibold,
    color: colors.primary,
  },
  addImageButton: {
    borderWidth: 2,
    borderColor: colors.borderGray,
    borderStyle: 'dashed',
    borderRadius: borderRadius.lg,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addImageText: {
    fontSize: typography.base,
    color: colors.primary,
    fontWeight: typography.semibold,
    marginTop: spacing.sm,
  },
  addImageHint: {
    fontSize: typography.sm,
    color: colors.darkGray,
    marginTop: spacing.xs,
  },
  emptyMediaText: {
    marginTop: spacing.sm,
    fontSize: typography.sm,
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
    borderRadius: borderRadius.md,
  },
  removeImageButton: {
    position: 'absolute',
    top: -6,
    right: -6,
    backgroundColor: colors.white,
    borderRadius: borderRadius.full,
  },
  uploadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
    backgroundColor: colors.backgroundGray,
    borderRadius: borderRadius.md,
    marginBottom: spacing.md,
  },
  uploadingText: {
    fontSize: typography.base,
    color: colors.darkGray,
    marginLeft: spacing.sm,
  },
  submitButton: {
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
});



