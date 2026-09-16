import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { Picker } from '@react-native-picker/picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { colors, typography, spacing } from '../../theme';
import { submitComplaint } from '../../services/complaintService';
import { uploadMultipleImages } from '../../services/imageUploadService';
import { ComplaintCategory } from '../../types';

const CATEGORIES: { label: string; value: ComplaintCategory }[] = [
  { label: 'Housing / Accommodation', value: 'housing' },
  { label: 'BH Assistance / Landlord', value: 'agent' },
  { label: 'Payment', value: 'payment' },
  { label: 'Safety', value: 'safety' },
  { label: 'Harassment', value: 'harassment' },
  { label: 'Other', value: 'other' },
];

export const SubmitComplaintScreen = ({ navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('housing');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });
    if (!result.canceled && result.assets) {
      setImages([...images, ...result.assets.map((a) => a.uri)]);
    }
  };

  const removeImage = (index: number) => setImages(images.filter((_, i) => i !== index));

  const handleSubmit = async () => {
    if (!user) return;
    if (!subject.trim() || !description.trim()) {
      Alert.alert('Missing details', 'Please add a subject and describe your complaint.');
      return;
    }

    setLoading(true);
    try {
      let uploaded: string[] = [];
      if (images.length > 0) {
        uploaded = await uploadMultipleImages(images, 'complaint-images');
      }

      await submitComplaint({
        studentId: user.id,
        subject,
        description,
        category,
        images: uploaded,
      });

      Alert.alert(
        'Complaint submitted',
        'Your complaint has been sent to the off-campus minister. You can track responses under My Complaints.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Could not submit your complaint.');
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: isDarkMode ? theme.inputBackground : '#F5F7FA', color: theme.text, borderColor: theme.border },
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>New Complaint</Text>
        <View style={{ width: 24 }} />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Subject</Text>
            <TextInput
              style={inputStyle}
              placeholder="Brief summary"
              placeholderTextColor={theme.placeholderText}
              value={subject}
              onChangeText={setSubject}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Category</Text>
            <View style={[styles.pickerWrap, { backgroundColor: isDarkMode ? theme.inputBackground : '#F5F7FA', borderColor: theme.border }]}>
              <Picker
                selectedValue={category}
                onValueChange={(v) => setCategory(v as ComplaintCategory)}
                style={{ color: theme.text }}
              >
                {CATEGORIES.map((c) => (
                  <Picker.Item key={c.value} label={c.label} value={c.value} />
                ))}
              </Picker>
            </View>
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Description</Text>
            <TextInput
              style={[inputStyle, styles.textArea]}
              placeholder="Describe what happened..."
              placeholderTextColor={theme.placeholderText}
              value={description}
              onChangeText={setDescription}
              multiline
              textAlignVertical="top"
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Photos (optional)</Text>
            <View style={styles.imagesRow}>
              {images.map((uri, index) => (
                <View key={uri} style={styles.imageWrap}>
                  <Image source={{ uri }} style={styles.image} />
                  <TouchableOpacity style={styles.removeBtn} onPress={() => removeImage(index)}>
                    <Ionicons name="close-circle" size={22} color={colors.error} />
                  </TouchableOpacity>
                </View>
              ))}
              <TouchableOpacity
                style={[styles.addImage, { borderColor: theme.border }]}
                onPress={pickImage}
              >
                <Ionicons name="camera" size={24} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.submitButton, loading && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={loading}
          >
            <Ionicons name="send" size={18} color={colors.white} />
            <Text style={styles.submitText}>{loading ? 'Submitting...' : 'Submit Complaint'}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  field: { marginBottom: spacing.md },
  label: { fontSize: typography.sm, fontWeight: typography.semibold, marginBottom: spacing.xs },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: typography.base,
    minHeight: 50,
  },
  textArea: { minHeight: 130 },
  pickerWrap: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  imagesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  imageWrap: { position: 'relative' },
  image: { width: 80, height: 80, borderRadius: 10 },
  removeBtn: { position: 'absolute', top: -8, right: -8, backgroundColor: colors.white, borderRadius: 11 },
  addImage: {
    width: 80,
    height: 80,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primary,
    borderRadius: 28,
    paddingVertical: 16,
    marginTop: spacing.md,
  },
  submitText: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
});
