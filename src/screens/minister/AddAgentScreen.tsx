import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { Picker } from '@react-native-picker/picker';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { colors, typography, spacing } from '../../theme';
import { AdminScreenLayout } from '../../components/admin/AdminScreenLayout';
import { createVerifiedAgent } from '../../services/agentAdminService';
import { isValidEmail, sanitizeEmail, sanitizeFullName } from '../../utils/security';

const UNIVERSITY_OPTIONS = [
  { label: 'Copperbelt University (CBU)', value: 'CBU' },
  { label: 'CBU School of Medicine', value: 'CBU-SOM' },
  { label: 'Northrise University', value: 'Northrise' },
  { label: 'Mukuba University', value: 'Mukuba' },
  { label: 'University of Zambia (UNZA)', value: 'UNZA' },
  { label: 'Other University', value: 'Other' },
];

export const AddAgentScreen = ({ route, navigation }: any) => {
  const { user } = useAuth();
  const { theme, isDarkMode } = useTheme();

  const isAdmin = user?.role === 'admin';
  // When opened via the dedicated "Add Union Leader" entry point the role is
  // fixed, so the account-type picker is hidden.
  const lockedRole: 'agent' | 'minister' | undefined = route?.params?.lockedRole;
  const screenTitle = lockedRole === 'minister' ? 'Add Union Leader' : 'Add BH Assistance';

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [university, setUniversity] = useState('CBU');
  const [role, setRole] = useState<'agent' | 'minister'>(lockedRole ?? 'agent');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    const cleanEmail = sanitizeEmail(email);
    const cleanName = sanitizeFullName(fullName);

    if (!cleanName || !cleanEmail || !password) {
      Alert.alert('Missing details', 'Full name, email and a temporary password are required.');
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      Alert.alert('Invalid email', 'Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      Alert.alert('Weak password', 'Temporary password must be at least 6 characters.');
      return;
    }

    const selectedRole = lockedRole ?? (isAdmin ? role : 'agent');

    setLoading(true);
    try {
      const result = await createVerifiedAgent({
        email: cleanEmail,
        password,
        fullName: cleanName,
        university: isAdmin ? university : 'CBU',
        phone: phone.trim() || null,
        role: selectedRole,
      });

      const label = selectedRole === 'minister' ? 'Union leader' : 'BH Assistance';
      const confirmationNote = result.needsEmailConfirmation
        ? `\n\nNote: email confirmation is enabled on this project, so ${cleanName} must confirm their email before the first login.`
        : '';

      Alert.alert(
        `${label} added`,
        `${cleanName} can now sign in with:\n\nEmail: ${cleanEmail}\nPassword: ${password}\n\nPlease share these credentials securely and ask them to change the password after logging in.${confirmationNote}`,
        [{ text: 'Done', onPress: () => navigation.goBack() }]
      );

      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
    } catch (error: any) {
      Alert.alert('Could not add', error.message || 'Failed to create the account.');
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = [
    styles.input,
    { backgroundColor: isDarkMode ? theme.inputBackground : '#F5F7FA', color: theme.text, borderColor: theme.border },
  ];

  return (
    <AdminScreenLayout backgroundColor={theme.background}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <View style={[styles.header, { backgroundColor: theme.card, borderBottomColor: theme.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]}>{screenTitle}</Text>
        <View style={{ width: 24 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={[styles.infoBanner, { backgroundColor: colors.primary + '15' }]}>
            <Ionicons name="shield-checkmark" size={18} color={colors.primary} />
            <Text style={[styles.infoText, { color: theme.textSecondary }]}>
              {lockedRole === 'minister'
                ? 'Union leader (minister) accounts are created as verified — they can sign in and use the union leader tools immediately.'
                : 'Accounts you add here are created as verified — they can sign in and use agent tools immediately.'}
            </Text>
          </View>

          {isAdmin && !lockedRole && (
            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>Account Type</Text>
              <View style={[styles.pickerWrap, { backgroundColor: isDarkMode ? theme.inputBackground : '#F5F7FA', borderColor: theme.border }]}>
                <Picker
                  selectedValue={role}
                  onValueChange={(v) => setRole(v as 'agent' | 'minister')}
                  style={{ color: theme.text }}
                >
                  <Picker.Item label="BH Assistance (landlord)" value="agent" />
                  <Picker.Item label="Minister (union leader)" value="minister" />
                </Picker>
              </View>
            </View>
          )}

          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Full Name</Text>
            <TextInput
              style={inputStyle}
              placeholder="e.g. John Banda"
              placeholderTextColor={theme.placeholderText}
              value={fullName}
              onChangeText={setFullName}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Email</Text>
            <TextInput
              style={inputStyle}
              placeholder="agent@example.com"
              placeholderTextColor={theme.placeholderText}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Phone (optional)</Text>
            <TextInput
              style={inputStyle}
              placeholder="+260 ..."
              placeholderTextColor={theme.placeholderText}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>University</Text>
            {isAdmin ? (
              <View style={[styles.pickerWrap, { backgroundColor: isDarkMode ? theme.inputBackground : '#F5F7FA', borderColor: theme.border }]}>
                <Picker
                  selectedValue={university}
                  onValueChange={(v) => setUniversity(v as string)}
                  style={{ color: theme.text }}
                >
                  {UNIVERSITY_OPTIONS.map((o) => (
                    <Picker.Item key={o.value} label={o.label} value={o.value} />
                  ))}
                </Picker>
              </View>
            ) : (
              <View style={[styles.input, styles.lockedField, { backgroundColor: isDarkMode ? theme.inputBackground : '#F5F7FA', borderColor: theme.border }]}>
                <Ionicons name="lock-closed" size={16} color={colors.primary} />
                <Text style={[styles.lockedFieldText, { color: theme.text }]}>Copperbelt University (CBU)</Text>
              </View>
            )}
          </View>

          <View style={styles.field}>
            <Text style={[styles.label, { color: theme.textSecondary }]}>Temporary Password</Text>
            <View style={[styles.passwordRow, { backgroundColor: isDarkMode ? theme.inputBackground : '#F5F7FA', borderColor: theme.border }]}>
              <TextInput
                style={[styles.passwordInput, { color: theme.text }]}
                placeholder="At least 6 characters"
                placeholderTextColor={theme.placeholderText}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.gray} />
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.submitButton, loading && { opacity: 0.6 }]}
            onPress={handleSubmit}
            disabled={loading}
          >
            <Ionicons name="person-add" size={18} color={colors.white} />
            <Text style={styles.submitText}>{loading ? 'Adding...' : 'Add Account'}</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </AdminScreenLayout>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: typography.xl, fontWeight: typography.bold },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'] },
  infoBanner: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 12,
    marginBottom: spacing.lg,
    alignItems: 'flex-start',
  },
  infoText: { flex: 1, fontSize: typography.sm, lineHeight: 18 },
  field: { marginBottom: spacing.md },
  label: { fontSize: typography.sm, fontWeight: typography.semibold, marginBottom: spacing.xs },
  input: {
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    fontSize: typography.base,
  },
  pickerWrap: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  lockedField: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  lockedFieldText: { fontSize: typography.base, fontWeight: typography.semibold },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
  passwordInput: { flex: 1, fontSize: typography.base },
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
