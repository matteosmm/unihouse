import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { borderRadius, colors, gradients, spacing, typography } from '../../theme';
import {
  confirmTransportBoarding,
  formatTransportNgwee,
  TransportBooking,
  verifyTransportTicketForProvider,
} from '../../services/transportService';
import { TransportHeader } from './TransportComponents';

export const TransportTicketScannerScreen = ({ navigation }: any) => {
  const { theme, isDarkMode } = useTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [scannerPaused, setScannerPaused] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [boarding, setBoarding] = useState(false);
  const [booking, setBooking] = useState<TransportBooking | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const resetScanner = useCallback(() => {
    setBooking(null);
    setScanError(null);
    setScannerPaused(false);
    setVerifying(false);
  }, []);

  const handleScan = useCallback(async ({ data }: BarcodeScanningResult) => {
    if (scannerPaused || verifying) return;
    setScannerPaused(true);
    setVerifying(true);
    setScanError(null);

    try {
      const verifiedBooking = await verifyTransportTicketForProvider(data);
      setBooking(verifiedBooking);
    } catch (error: any) {
      setScanError(error?.message ?? 'This ticket could not be verified.');
    } finally {
      setVerifying(false);
    }
  }, [scannerPaused, verifying]);

  const markBoarded = async () => {
    if (!booking || booking.boarded_at) return;
    setBoarding(true);
    try {
      const boardedAt = await confirmTransportBoarding(booking.id);
      setBooking((current) => current ? {
        ...current,
        boarded_at: boardedAt || new Date().toISOString(),
      } : current);
    } catch (error: any) {
      Alert.alert('Could not confirm boarding', error?.message ?? 'Please try again.');
    } finally {
      setBoarding(false);
    }
  };

  const requestCamera = async () => {
    if (permission?.canAskAgain !== false) {
      await requestPermission();
      return;
    }
    await Linking.openSettings();
  };

  if (!permission) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <TransportHeader title="Scan ticket" onBack={() => navigation.goBack()} />
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <StatusBar style={isDarkMode ? 'light' : 'dark'} />
        <TransportHeader title="Scan ticket" onBack={() => navigation.goBack()} />
        <View style={styles.permissionWrap}>
          <View style={[styles.permissionCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.permissionIcon}>
              <Ionicons name="camera-outline" size={30} color={colors.primary} />
            </View>
            <Text style={[styles.permissionTitle, { color: theme.text }]}>Camera access needed</Text>
            <Text style={[styles.permissionBody, { color: theme.textSecondary }]}>
              Allow camera access so you can scan a passenger's UniHouse ticket at boarding.
            </Text>
            <TouchableOpacity style={styles.primaryButton} onPress={() => void requestCamera()}>
              <Ionicons name="camera" size={19} color={colors.white} />
              <Text style={styles.primaryButtonText}>
                {permission.canAskAgain === false ? 'Open settings' : 'Allow camera'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const trip = booking?.trip;
  const seats = (booking?.seats ?? []).map((seat) => seat.seat_number).sort((a, b) => a - b).join(', ');

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader title="Scan ticket" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.content}>
        {!booking && !scanError ? (
          <>
            <View style={styles.scannerCard}>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                enableTorch={torchEnabled}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={scannerPaused ? undefined : handleScan}
              />
              <LinearGradient colors={['rgba(15,42,36,0.12)', 'rgba(15,42,36,0.58)']} style={StyleSheet.absoluteFill} />
              <View style={styles.scanWindow}>
                <View style={[styles.corner, styles.cornerTopLeft]} />
                <View style={[styles.corner, styles.cornerTopRight]} />
                <View style={[styles.corner, styles.cornerBottomLeft]} />
                <View style={[styles.corner, styles.cornerBottomRight]} />
                {verifying ? (
                  <View style={styles.verifyingPill}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text style={styles.verifyingText}>Checking payment...</Text>
                  </View>
                ) : null}
              </View>
              <TouchableOpacity style={styles.torchButton} onPress={() => setTorchEnabled((current) => !current)}>
                <Ionicons name={torchEnabled ? 'flash' : 'flash-outline'} size={21} color={colors.white} />
              </TouchableOpacity>
              <View style={styles.cameraCaption}>
                <Text style={styles.cameraTitle}>Align the QR code inside the frame</Text>
                <Text style={styles.cameraBody}>UniHouse checks the live booking and payment record.</Text>
              </View>
            </View>

            <View style={[styles.securityNote, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Ionicons name="shield-checkmark-outline" size={22} color={theme.linkColor} />
              <Text style={[styles.securityText, { color: theme.textSecondary }]}>
                A screenshot alone is not accepted. Every scan is verified against the provider's own trip records.
              </Text>
            </View>
          </>
        ) : scanError ? (
          <View style={[styles.resultCard, { backgroundColor: theme.card, borderColor: '#FCA5A5' }]}>
            <View style={[styles.resultIcon, { backgroundColor: '#FEE2E2' }]}>
              <Ionicons name="close-circle" size={34} color={colors.error} />
            </View>
            <Text style={[styles.resultEyebrow, { color: colors.error }]}>TICKET NOT VERIFIED</Text>
            <Text style={[styles.resultTitle, { color: theme.text }]}>Do not allow boarding yet</Text>
            <Text style={[styles.resultBody, { color: theme.textSecondary }]}>{scanError}</Text>
            <TouchableOpacity style={styles.primaryButton} onPress={resetScanner}>
              <Ionicons name="scan-outline" size={20} color={colors.white} />
              <Text style={styles.primaryButtonText}>Scan another ticket</Text>
            </TouchableOpacity>
          </View>
        ) : booking && trip ? (
          <View style={[styles.resultCard, { backgroundColor: theme.card, borderColor: booking.boarded_at ? '#86EFAC' : colors.primary }]}>
            <View style={[styles.resultIcon, { backgroundColor: '#DCFCE7' }]}>
              <Ionicons name={booking.boarded_at ? 'checkmark-done' : 'shield-checkmark'} size={34} color={colors.success} />
            </View>
            <Text style={[styles.resultEyebrow, { color: colors.success }]}>VALID PAID TICKET</Text>
            <Text style={[styles.resultTitle, { color: theme.text }]}>
              {booking.boarded_at ? 'Passenger is checked in' : 'Payment confirmed'}
            </Text>
            <Text style={[styles.resultBody, { color: theme.textSecondary }]}>
              This booking exists in UniHouse, is paid, and belongs to one of your trips.
            </Text>

            <View style={[styles.passengerCard, { backgroundColor: theme.highlightColor }]}>
              <View style={styles.passengerIcon}>
                <Text style={styles.passengerInitial}>{(booking.passenger_name ?? 'S').charAt(0).toUpperCase()}</Text>
              </View>
              <View style={styles.passengerCopy}>
                <Text style={[styles.passengerName, { color: theme.text }]}>{booking.passenger_name ?? 'Student passenger'}</Text>
                <Text style={[styles.passengerMeta, { color: theme.textSecondary }]}>
                  Student ID {booking.student_number ?? 'Not provided'}
                </Text>
              </View>
            </View>

            <View style={styles.detailsGrid}>
              <VerifiedDetail label="Route" value={`${trip.origin} to ${trip.destination}`} />
              <VerifiedDetail label="Departure" value={new Date(trip.departure_at).toLocaleString()} />
              <VerifiedDetail label="Seat" value={seats || 'Not assigned'} />
              <VerifiedDetail label="Amount paid" value={formatTransportNgwee(booking.amount_ngwee)} />
              <VerifiedDetail label="Ticket number" value={booking.ticket_number ?? 'Not issued'} wide />
            </View>

            {booking.boarded_at ? (
              <View style={styles.boardedBanner}>
                <Ionicons name="checkmark-circle" size={20} color="#047857" />
                <Text style={styles.boardedText}>
                  Boarded {new Date(booking.boarded_at).toLocaleString()}
                </Text>
              </View>
            ) : (
              <TouchableOpacity style={styles.primaryButton} onPress={() => void markBoarded()} disabled={boarding}>
                {boarding ? <ActivityIndicator color={colors.white} /> : <Ionicons name="checkmark-done" size={20} color={colors.white} />}
                <Text style={styles.primaryButtonText}>Mark student as boarded</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity style={[styles.secondaryButton, { borderColor: theme.border }]} onPress={resetScanner}>
              <Ionicons name="scan-outline" size={19} color={theme.linkColor} />
              <Text style={[styles.secondaryButtonText, { color: theme.linkColor }]}>Scan another ticket</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
};

const VerifiedDetail = ({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.detail, wide && styles.detailWide]}>
      <Text style={[styles.detailLabel, { color: theme.textSecondary }]}>{label}</Text>
      <Text selectable style={[styles.detailValue, { color: theme.text }]}>{value}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: spacing['3xl'] },
  content: { padding: spacing.lg, paddingBottom: spacing['3xl'], gap: spacing.md },
  permissionWrap: { flex: 1, padding: spacing.lg, justifyContent: 'center' },
  permissionCard: { borderWidth: 1, borderRadius: borderRadius['2xl'], padding: spacing.xl, alignItems: 'center' },
  permissionIcon: { width: 64, height: 64, borderRadius: 22, backgroundColor: colors.primaryMuted, alignItems: 'center', justifyContent: 'center' },
  permissionTitle: { fontSize: typography.xl, fontWeight: typography.bold, marginTop: spacing.lg },
  permissionBody: { fontSize: typography.sm, lineHeight: 21, textAlign: 'center', marginTop: spacing.sm, marginBottom: spacing.lg },
  scannerCard: { height: 470, borderRadius: borderRadius['2xl'], overflow: 'hidden', backgroundColor: colors.primaryDark, borderCurve: 'continuous', boxShadow: '0 18px 42px rgba(15,42,36,0.22)' },
  scanWindow: { position: 'absolute', top: 58, left: 38, right: 38, height: 270, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: 42, height: 42, borderColor: colors.white },
  cornerTopLeft: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 18 },
  cornerTopRight: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 18 },
  cornerBottomLeft: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 18 },
  cornerBottomRight: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 18 },
  verifyingPill: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.white, paddingHorizontal: spacing.md, paddingVertical: 10, borderRadius: borderRadius.full },
  verifyingText: { color: colors.primary, fontSize: typography.sm, fontWeight: typography.bold },
  torchButton: { position: 'absolute', right: spacing.md, top: spacing.md, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15,42,36,0.58)' },
  cameraCaption: { position: 'absolute', left: spacing.lg, right: spacing.lg, bottom: spacing.lg, alignItems: 'center' },
  cameraTitle: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold, textAlign: 'center' },
  cameraBody: { color: '#D1FAE5', fontSize: typography.xs, lineHeight: 18, textAlign: 'center', marginTop: 4 },
  securityNote: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: borderRadius.lg, padding: spacing.md },
  securityText: { flex: 1, fontSize: typography.xs, lineHeight: 18 },
  resultCard: { borderWidth: 1.5, borderRadius: borderRadius['2xl'], padding: spacing.lg, alignItems: 'center', borderCurve: 'continuous', boxShadow: '0 16px 38px rgba(15,42,36,0.12)' },
  resultIcon: { width: 66, height: 66, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  resultEyebrow: { fontSize: 10, fontWeight: typography.bold, letterSpacing: 1.2, marginTop: spacing.md },
  resultTitle: { fontSize: typography['2xl'], fontWeight: typography.bold, textAlign: 'center', marginTop: 5 },
  resultBody: { fontSize: typography.sm, lineHeight: 20, textAlign: 'center', marginTop: spacing.sm, marginBottom: spacing.lg },
  passengerCard: { width: '100%', flexDirection: 'row', alignItems: 'center', borderRadius: borderRadius.lg, padding: spacing.md },
  passengerIcon: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  passengerInitial: { color: colors.white, fontSize: typography.lg, fontWeight: typography.bold },
  passengerCopy: { flex: 1, marginLeft: spacing.sm },
  passengerName: { fontSize: typography.base, fontWeight: typography.bold },
  passengerMeta: { fontSize: typography.xs, marginTop: 3 },
  detailsGrid: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.md },
  detail: { width: '50%', paddingVertical: spacing.sm, paddingRight: spacing.sm },
  detailWide: { width: '100%' },
  detailLabel: { fontSize: 9, fontWeight: typography.bold, letterSpacing: 0.7, textTransform: 'uppercase' },
  detailValue: { fontSize: typography.sm, fontWeight: typography.semibold, marginTop: 4 },
  boardedBanner: { width: '100%', minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: '#ECFDF5', borderRadius: borderRadius.lg, marginTop: spacing.md },
  boardedText: { color: '#047857', fontSize: typography.sm, fontWeight: typography.bold },
  primaryButton: { width: '100%', minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderRadius: borderRadius.lg, backgroundColor: colors.primary, paddingHorizontal: spacing.md, marginTop: spacing.md },
  primaryButtonText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  secondaryButton: { width: '100%', minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: borderRadius.lg, marginTop: spacing.sm },
  secondaryButtonText: { color: colors.primary, fontSize: typography.sm, fontWeight: typography.bold },
});
