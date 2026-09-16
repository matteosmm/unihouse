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
import * as ImagePicker from 'expo-image-picker';
import { Picker } from '@react-native-picker/picker';
import { Input } from '../../components/Input';
import { Button } from '../../components/Button';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { supabase } from '../../config/supabase';
import { colors, typography, spacing, borderRadius, shadows } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';

export const AddMarketplaceItemScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState<'electronics' | 'books' | 'furniture' | 'clothing' | 'food' | 'other'>('electronics');
  const [condition, setCondition] = useState<'new' | 'like-new' | 'good' | 'fair'>('good');
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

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
    if (!title || !description || !price) {
      Alert.alert('Error', 'Please fill in all required fields');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.from('marketplace_items').insert({
        title,
        description,
        price: parseFloat(price),
        category,
        condition,
        images: images.length > 0 ? images : ['https://via.placeholder.com/300'],
        seller_id: user?.id,
        sold: false,
        pending_approval: false, // Admin items are auto-approved
      });

      if (error) throw error;

      Alert.alert('Success', 'Marketplace item created successfully!');
      navigation.goBack();
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to create item');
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
        <Text style={[styles.headerTitle, { color: theme.text }]}>Add Marketplace Item</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.infoCard, { backgroundColor: isDarkMode ? theme.card : colors.primaryMuted, borderColor: theme.border }]}> 
          <Ionicons name="pricetag" size={20} color={colors.primary} />
          <Text style={[styles.infoText, { color: theme.text }]}>Add clear product details and quality photos so buyers can decide quickly.</Text>
        </View>

        <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}> 
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Item Basics</Text>
          <Input
            label="Title *"
            placeholder="e.g., iPhone 13 Pro"
            value={title}
            onChangeText={setTitle}
          />

          <View style={styles.inputGroup}>
            <Text style={[styles.label, { color: theme.text }]}>Description *</Text>
            <Input
              placeholder="Describe the item..."
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              style={styles.textArea}
            />
          </View>

          <Input
            label="Price (K) *"
            placeholder="500"
            value={price}
            onChangeText={setPrice}
            keyboardType="numeric"
          />
        </View>

        <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}> 
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Classification</Text>
          <View style={styles.pickerContainer}>
            <Text style={[styles.label, { color: theme.text }]}>Category</Text>
            <View style={[styles.pickerWrapper, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}> 
              <Picker
                selectedValue={category}
                onValueChange={(value: any) => setCategory(value)}
                style={[styles.picker, { color: theme.text }]}
              >
                <Picker.Item label="Electronics" value="electronics" />
                <Picker.Item label="Books" value="books" />
                <Picker.Item label="Furniture" value="furniture" />
                <Picker.Item label="Clothing" value="clothing" />
                <Picker.Item label="Food" value="food" />
                <Picker.Item label="Other" value="other" />
              </Picker>
            </View>
          </View>

          <View style={styles.pickerContainer}>
            <Text style={[styles.label, { color: theme.text }]}>Condition</Text>
            <View style={[styles.pickerWrapper, { backgroundColor: theme.inputBackground, borderColor: theme.border }]}> 
              <Picker
                selectedValue={condition}
                onValueChange={(value: any) => setCondition(value)}
                style={[styles.picker, { color: theme.text }]}
              >
                <Picker.Item label="New" value="new" />
                <Picker.Item label="Like New" value="like-new" />
                <Picker.Item label="Good" value="good" />
                <Picker.Item label="Fair" value="fair" />
              </Picker>
            </View>
          </View>
        </View>

        <View style={[styles.sectionCard, shadows.card, { backgroundColor: theme.card, borderColor: theme.border }]}> 
          <View style={styles.mediaHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Photos</Text>
            {images.length > 0 && (
              <View style={styles.imageCountBadge}>
              <Text style={[styles.imageCountText, { color: theme.linkColor }]}>{images.length}</Text>
              </View>
            )}
          </View>

          <TouchableOpacity style={[styles.addImageButton, { borderColor: theme.border }]} onPress={pickImage}>
            <Ionicons name="camera" size={32} color={colors.primary} />
            <Text style={[styles.addImageText, { color: theme.linkColor }]}>Add Photos</Text>
            <Text style={[styles.addImageHint, { color: theme.textSecondary }]}>Highlight product condition clearly</Text>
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

        <Button
          title="Create Item"
          onPress={handleSubmit}
          loading={loading}
          style={styles.submitButton}
        />
      </ScrollView>
    </AdminScreenLayout>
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
  pickerContainer: {
    marginBottom: spacing.md,
  },
  pickerWrapper: {
    borderWidth: 1,
    borderColor: colors.borderGray,
    borderRadius: borderRadius.md,
    backgroundColor: colors.white,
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
  submitButton: {
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
});



