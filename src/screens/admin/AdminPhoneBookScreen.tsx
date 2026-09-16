import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { LandlordContact } from '../../types';
import {
  getLandlordContacts,
  createLandlordContact,
  updateLandlordContact,
  deleteLandlordContact,
  searchLandlordContacts,
} from '../../services/landlordContactsService';
import { colors, gradients, spacing, typography } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';

export const AdminPhoneBookScreen = () => {
  const navigation = useNavigation();
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [contacts, setContacts] = useState<LandlordContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingContact, setEditingContact] = useState<LandlordContact | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    phone_numbers: [''],
    email: '',
    location: '',
    property_count: 0,
    notes: '',
  });

  const fetchContacts = useCallback(async () => {
    if (user?.role !== 'admin') return;

    try {
      setLoading(true);
      const data = await getLandlordContacts();
      setContacts(data);
    } catch (error) {
      console.error('Failed to fetch landlord contacts:', error);
      Alert.alert('Error', 'Failed to load contacts');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void fetchContacts();
  }, [fetchContacts]);

  const handleSearch = useCallback(async (query: string) => {
    if (!query.trim()) {
      await fetchContacts();
      return;
    }

    try {
      const results = await searchLandlordContacts(query);
      setContacts(results);
    } catch (error) {
      console.error('Search failed:', error);
    }
  }, [fetchContacts]);

  const resetForm = () => {
    setFormData({
      name: '',
      phone_numbers: [''],
      email: '',
      location: '',
      property_count: 0,
      notes: '',
    });
    setEditingContact(null);
    setShowAddForm(false);
  };

  const startEditing = (contact: LandlordContact) => {
    setFormData({
      name: contact.name,
      phone_numbers: contact.phone_numbers.length > 0 ? contact.phone_numbers : [''],
      email: contact.email || '',
      location: contact.location || '',
      property_count: contact.property_count,
      notes: contact.notes || '',
    });
    setEditingContact(contact);
    setShowAddForm(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim()) {
      Alert.alert('Error', 'Please enter a contact name');
      return;
    }

    const validPhones = formData.phone_numbers.filter(phone => phone.trim());
    if (validPhones.length === 0) {
      Alert.alert('Error', 'Please enter at least one phone number');
      return;
    }

    setSaving(true);
    
    try {
      const contactData = {
        name: formData.name.trim(),
        phone_numbers: validPhones,
        email: formData.email.trim() || undefined,
        location: formData.location.trim() || undefined,
        property_count: formData.property_count || 0,
        notes: formData.notes.trim() || undefined,
        created_by: user?.id,
      };

      console.log('[CONTACTS] Saving contact:', contactData);

      if (editingContact) {
        const success = await updateLandlordContact(editingContact.id, contactData);
        if (success) {
          Alert.alert('Success', 'Contact updated successfully');
          resetForm();
          await fetchContacts();
        } else {
          Alert.alert('Error', 'Failed to update contact. Please try again.');
        }
      } else {
        const newContact = await createLandlordContact(contactData);
        if (newContact) {
          Alert.alert('Success', 'Contact added successfully');
          resetForm();
          await fetchContacts();
        } else {
          Alert.alert('Error', 'Failed to save contact. Please try again.');
        }
      }
    } catch (error) {
      console.error('[CONTACTS] Save error:', error);
      Alert.alert('Error', 'Failed to save contact. Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (contact: LandlordContact) => {
    Alert.alert(
      'Delete Contact',
      `Are you sure you want to delete ${contact.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const success = await deleteLandlordContact(contact.id);
              if (success) {
                Alert.alert('Success', 'Contact deleted');
                await fetchContacts();
              }
            } catch (error) {
              Alert.alert('Error', 'Failed to delete contact');
            }
          },
        },
      ]
    );
  };

  const addPhoneNumber = () => {
    setFormData(prev => ({
      ...prev,
      phone_numbers: [...prev.phone_numbers, ''],
    }));
  };

  const updatePhoneNumber = (index: number, value: string) => {
    setFormData(prev => ({
      ...prev,
      phone_numbers: prev.phone_numbers.map((phone, i) => i === index ? value : phone),
    }));
  };

  const removePhoneNumber = (index: number) => {
    if (formData.phone_numbers.length > 1) {
      setFormData(prev => ({
        ...prev,
        phone_numbers: prev.phone_numbers.filter((_, i) => i !== index),
      }));
    }
  };

  const renderContact = ({ item }: { item: LandlordContact }) => (
    <View style={[styles.contactCard, { backgroundColor: theme.card }]}>
      <View style={styles.contactHeader}>
        <View style={styles.contactInfo}>
          <Text style={[styles.contactName, { color: theme.text }]}>{item.name}</Text>
          {item.location && (
            <Text style={[styles.contactLocation, { color: theme.textSecondary }]}>{item.location}</Text>
          )}
        </View>
        <View style={styles.contactActions}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={() => startEditing(item)}
          >
            <Ionicons name="pencil" size={20} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionButton, { marginLeft: spacing.sm }]}
            onPress={() => handleDelete(item)}
          >
            <Ionicons name="trash" size={20} color={colors.error} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.contactDetails}>
        {item.phone_numbers.map((phone, index) => (
          <View key={index} style={styles.phoneRow}>
            <Ionicons name="call" size={16} color={colors.primary} />
            <Text style={[styles.phoneNumber, { color: theme.text }]}>{phone}</Text>
          </View>
        ))}

        {item.email && (
          <View style={styles.detailRow}>
            <Ionicons name="mail" size={16} color={colors.primary} />
            <Text style={[styles.detailText, { color: theme.textSecondary }]}>{item.email}</Text>
          </View>
        )}

        {item.property_count > 0 && (
          <View style={styles.detailRow}>
            <Ionicons name="home" size={16} color={colors.primary} />
            <Text style={[styles.detailText, { color: theme.textSecondary }]}>{item.property_count} properties</Text>
          </View>
        )}

        {item.notes && (
          <View style={styles.notesRow}>
            <Ionicons name="document-text" size={16} color={colors.primary} />
            <Text style={[styles.notesText, { color: theme.textSecondary }]} numberOfLines={2}>{item.notes}</Text>
          </View>
        )}
      </View>
    </View>
  );

  const renderAddForm = () => (
    <KeyboardAvoidingView 
      style={[styles.formContainer, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={[styles.formHeader, { borderBottomColor: theme.border }]}>
        <Text style={[styles.formTitle, { color: theme.text }]}>
          {editingContact ? 'Edit Contact' : 'Add New Contact'}
        </Text>
        <TouchableOpacity onPress={resetForm} disabled={saving}>
          <Ionicons name="close" size={24} color={theme.text} />
        </TouchableOpacity>
      </View>

      <ScrollView 
        style={styles.formScrollView}
        contentContainerStyle={styles.formContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.inputLabel, { color: theme.text }]}>Full Name *</Text>
        <TextInput
          style={[styles.input, { 
            backgroundColor: theme.card, 
            borderColor: theme.border,
            color: theme.text 
          }]}
          placeholder="Enter landlord's full name"
          placeholderTextColor={theme.textSecondary}
          value={formData.name}
          onChangeText={(value) => setFormData(prev => ({ ...prev, name: value }))}
          editable={!saving}
        />

        <Text style={[styles.inputLabel, { color: theme.text }]}>Phone Numbers *</Text>
        {formData.phone_numbers.map((phone, index) => (
          <View key={index} style={styles.phoneInputRow}>
            <TextInput
              style={[styles.input, { 
                flex: 1, 
                backgroundColor: theme.card, 
                borderColor: theme.border,
                color: theme.text 
              }]}
              placeholder={`Phone Number ${index + 1}`}
              placeholderTextColor={theme.textSecondary}
              value={phone}
              onChangeText={(value) => updatePhoneNumber(index, value)}
              keyboardType="phone-pad"
              editable={!saving}
            />
            {formData.phone_numbers.length > 1 && (
              <TouchableOpacity
                style={styles.removePhoneButton}
                onPress={() => removePhoneNumber(index)}
                disabled={saving}
              >
                <Ionicons name="remove-circle" size={24} color={colors.error} />
              </TouchableOpacity>
            )}
          </View>
        ))}

        <TouchableOpacity 
          style={styles.addPhoneButton} 
          onPress={addPhoneNumber}
          disabled={saving}
        >
          <Ionicons name="add-circle" size={20} color={colors.primary} />
          <Text style={[styles.addPhoneText, { color: theme.linkColor }]}>Add another phone number</Text>
        </TouchableOpacity>

        <Text style={[styles.inputLabel, { color: theme.text }]}>Email (optional)</Text>
        <TextInput
          style={[styles.input, { 
            backgroundColor: theme.card, 
            borderColor: theme.border,
            color: theme.text 
          }]}
          placeholder="email@example.com"
          placeholderTextColor={theme.textSecondary}
          value={formData.email}
          onChangeText={(value) => setFormData(prev => ({ ...prev, email: value }))}
          keyboardType="email-address"
          autoCapitalize="none"
          editable={!saving}
        />

        <Text style={[styles.inputLabel, { color: theme.text }]}>Location (optional)</Text>
        <TextInput
          style={[styles.input, { 
            backgroundColor: theme.card, 
            borderColor: theme.border,
            color: theme.text 
          }]}
          placeholder="e.g., Lusaka, Ndola"
          placeholderTextColor={theme.textSecondary}
          value={formData.location}
          onChangeText={(value) => setFormData(prev => ({ ...prev, location: value }))}
          editable={!saving}
        />

        <Text style={[styles.inputLabel, { color: theme.text }]}>Number of Properties</Text>
        <TextInput
          style={[styles.input, { 
            backgroundColor: theme.card, 
            borderColor: theme.border,
            color: theme.text 
          }]}
          placeholder="0"
          placeholderTextColor={theme.textSecondary}
          value={formData.property_count > 0 ? formData.property_count.toString() : ''}
          onChangeText={(value) => setFormData(prev => ({
            ...prev,
            property_count: parseInt(value) || 0
          }))}
          keyboardType="numeric"
          editable={!saving}
        />

        <Text style={[styles.inputLabel, { color: theme.text }]}>Notes (optional)</Text>
        <TextInput
          style={[styles.input, styles.textArea, { 
            backgroundColor: theme.card, 
            borderColor: theme.border,
            color: theme.text 
          }]}
          placeholder="Any additional notes about this contact"
          placeholderTextColor={theme.textSecondary}
          value={formData.notes}
          onChangeText={(value) => setFormData(prev => ({ ...prev, notes: value }))}
          multiline
          numberOfLines={3}
          editable={!saving}
        />

        <TouchableOpacity 
          style={[styles.saveButton, saving && styles.saveButtonDisabled]} 
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.white} />
          ) : (
            <Text style={styles.saveButtonText}>
              {editingContact ? 'Update Contact' : 'Save Contact'}
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style="light" />
      <LinearGradient colors={gradients.primary} style={styles.header}>
        <View style={styles.headerRow}>
          <View style={styles.headerTextGroup}>
            <Text style={styles.headerTitle}>Landlord Phone Book</Text>
            <Text style={styles.headerSubtitle}>Manage landlord contact information</Text>
          </View>
          <View style={styles.headerIcon}>
            <Ionicons name="call" size={22} color={colors.white} />
          </View>
        </View>
      </LinearGradient>

      <View style={[styles.content, { backgroundColor: theme.background }]}>
        {!showAddForm && (
          <>
            <View style={[styles.searchContainer, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Ionicons name="search" size={20} color={theme.textSecondary} style={styles.searchIcon} />
              <TextInput
                style={[styles.searchInput, { color: theme.text }]}
                placeholder="Search contacts..."
                placeholderTextColor={theme.textSecondary}
                value={searchQuery}
                onChangeText={(value) => {
                  setSearchQuery(value);
                  handleSearch(value);
                }}
              />
            </View>

            <TouchableOpacity
              style={styles.addButton}
              onPress={() => setShowAddForm(true)}
            >
              <Ionicons name="add" size={20} color={colors.white} />
              <Text style={styles.addButtonText}>Add New Contact</Text>
            </TouchableOpacity>
          </>
        )}

        {showAddForm ? (
          renderAddForm()
        ) : loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <FlatList
            data={contacts}
            keyExtractor={(item) => item.id}
            renderItem={renderContact}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Ionicons name="people-outline" size={56} color={theme.textTertiary} />
                <Text style={[styles.emptyTitle, { color: theme.text }]}>No contacts yet</Text>
                <Text style={[styles.emptyMessage, { color: theme.textSecondary }]}>
                  Add landlord contacts to build your phone book database.
                </Text>
              </View>
            }
          />
        )}
      </View>
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.white,
  },
  header: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTextGroup: {
    flex: 1,
  },
  headerTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.white,
  },
  headerSubtitle: {
    fontSize: typography.sm,
    color: colors.white,
    opacity: 0.9,
    marginTop: spacing.xs,
  },
  headerIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    backgroundColor: colors.white,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.lightGray,
    margin: spacing.lg,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
    height: 48,
  },
  searchIcon: {
    marginRight: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.base,
    color: colors.black,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: 12,
    gap: spacing.sm,
  },
  addButtonText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  listContent: {
    padding: spacing.lg,
  },
  contactCard: {
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: spacing.lg,
    marginBottom: spacing.md,
    shadowColor: colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    borderWidth: 1,
    borderColor: colors.borderGray,
  },
  contactHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.md,
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    fontSize: typography.lg,
    fontWeight: typography.semibold,
    color: colors.black,
    marginBottom: spacing.xs,
  },
  contactLocation: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  contactActions: {
    flexDirection: 'row',
  },
  actionButton: {
    padding: spacing.xs,
  },
  contactDetails: {
    gap: spacing.sm,
  },
  phoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  phoneNumber: {
    fontSize: typography.base,
    color: colors.black,
    fontWeight: typography.medium,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  detailText: {
    fontSize: typography.sm,
    color: colors.gray,
  },
  notesRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  notesText: {
    fontSize: typography.sm,
    color: colors.gray,
    flex: 1,
    lineHeight: 18,
  },
  formContainer: {
    flex: 1,
    backgroundColor: colors.white,
  },
  formHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderGray,
  },
  formTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
  },
  formScrollView: {
    flex: 1,
  },
  formContent: {
    padding: spacing.lg,
    gap: spacing.sm,
    paddingBottom: spacing['3xl'],
  },
  inputLabel: {
    fontSize: typography.sm,
    fontWeight: typography.medium,
    color: colors.black,
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.borderGray,
    borderRadius: 8,
    padding: spacing.md,
    fontSize: typography.base,
    color: colors.black,
    backgroundColor: colors.white,
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  phoneInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  removePhoneButton: {
    padding: spacing.sm,
  },
  addPhoneButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  addPhoneText: {
    fontSize: typography.sm,
    color: colors.primary,
    fontWeight: typography.medium,
  },
  saveButton: {
    backgroundColor: colors.primary,
    paddingVertical: spacing.md,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.lg,
    minHeight: 48,
  },
  saveButtonDisabled: {
    backgroundColor: colors.gray,
    opacity: 0.7,
  },
  saveButtonText: {
    fontSize: typography.base,
    fontWeight: typography.semibold,
    color: colors.white,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing['3xl'],
    paddingHorizontal: spacing.xl,
  },
  emptyTitle: {
    fontSize: typography.xl,
    fontWeight: typography.bold,
    color: colors.black,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  emptyMessage: {
    fontSize: typography.base,
    color: colors.gray,
    textAlign: 'center',
    lineHeight: 22,
  },
});
