import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../config/supabase';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { AssistantFloatingButton } from '../../components/AssistantFloatingButton';
import { borderRadius, colors, spacing, typography } from '../../theme';
import {
  cancelTransportTrip,
  configureTransportPayoutAccount,
  confirmTransportBoarding,
  formatTransportNgwee,
  getBookingsForProvider,
  getProviderTransportTrips,
  getTransportProvider,
  getTransportPayouts,
  checkTransportSettlements,
  TransportPayoutSummary,
  TransportBooking,
  TransportPaymentMethod,
  TransportProvider,
  TransportTrip,
} from '../../services/transportService';
import {
  printTransportManifest,
  saveTransportManifestPdf,
} from '../../services/transportManifestService';
import { TransportEmpty, TransportField, TransportHeader, TransportStatusBadge, TransportTripCard } from './TransportComponents';

type ProviderTab = 'schedules' | 'manifest';

export const TransportProviderDashboardScreen = ({ navigation }: any) => {
  const { user, signOut } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const [provider, setProvider] = useState<TransportProvider | null>(null);
  const [trips, setTrips] = useState<TransportTrip[]>([]);
  const [bookings, setBookings] = useState<TransportBooking[]>([]);
  const [payouts, setPayouts] = useState<TransportPayoutSummary[]>([]);
  const [checkingSettlement, setCheckingSettlement] = useState(false);
  const [tab, setTab] = useState<ProviderTab>('schedules');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [payoutPhone, setPayoutPhone] = useState('');
  const [payoutOperator, setPayoutOperator] = useState<TransportPaymentMethod>('airtel');
  const [savingPayout, setSavingPayout] = useState(false);
  const [boardingBookingId, setBoardingBookingId] = useState<string | null>(null);
  const [exportingTripId, setExportingTripId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const nextProvider = await getTransportProvider(user.id);
      setProvider(nextProvider);
      setPayoutPhone((current) => nextProvider?.payment_phone ?? current);
      setPayoutOperator(nextProvider?.payout_operator ?? 'airtel');
      if (nextProvider?.status === 'verified') {
        const [nextTrips, nextBookings, nextPayouts] = await Promise.all([
          getProviderTransportTrips(user.id),
          getBookingsForProvider(user.id),
          getTransportPayouts(user.id),
        ]);
        setTrips(nextTrips);
        setBookings(nextBookings);
        setPayouts(nextPayouts);
      }
    } catch (error) {
      console.error('Could not load transport provider dashboard:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  useEffect(() => {
    if (!user?.id || provider?.status !== 'verified') return;

    const channel = supabase
      .channel(`transport-provider-bookings-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'transport_bookings' },
        () => { void load(); }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [load, provider?.status, user?.id]);

  const paidBookings = useMemo(
    () => bookings.filter((booking) => booking.status === 'confirmed' && booking.payment_status === 'paid'),
    [bookings]
  );
  const upcomingTrips = useMemo(
    () => trips.filter((trip) => !['cancelled', 'completed'].includes(trip.status) && new Date(trip.departure_at).getTime() > Date.now()),
    [trips]
  );
  const boardedCount = useMemo(() => paidBookings.filter((booking) => booking.boarded_at).length, [paidBookings]);
  const manifestTrips = useMemo(
    () => trips
      .map((trip) => ({
        trip,
        bookings: paidBookings.filter((booking) => booking.trip_id === trip.id),
      }))
      .filter((group) => group.bookings.length > 0)
      .sort((left, right) => new Date(right.trip.departure_at).getTime() - new Date(left.trip.departure_at).getTime()),
    [paidBookings, trips]
  );
  const hasPayoutAccount = Boolean(
    provider?.payment_phone && provider?.payout_operator && provider?.payout_name && provider?.payout_verified_at
  );

  const openCreateTrip = () => {
    if (!hasPayoutAccount) {
      Alert.alert(
        'Set up driver payments first',
        'Verify the mobile money account that should receive student transport fares before publishing a trip.'
      );
      return;
    }
    navigation.navigate('TransportCreateTrip');
  };

  const savePayoutAccount = async () => {
    if (!payoutPhone.trim()) {
      Alert.alert('Mobile money number required', 'Enter the driver number that should receive transport fares.');
      return;
    }

    setSavingPayout(true);
    try {
      const result = await configureTransportPayoutAccount({ phone: payoutPhone, operator: payoutOperator });
      Alert.alert('Driver payments ready', `Future transport fares will be sent in full to ${result.account_name}.`);
      await load();
    } catch (error: any) {
      Alert.alert('Could not verify payout account', error?.message ?? 'Check the number and network, then try again.');
    } finally {
      setSavingPayout(false);
    }
  };

  const cancelTrip = (trip: TransportTrip) => {
    Alert.alert('Cancel this schedule?', 'Passenger bookings will be cancelled. Every paid passenger qualifies for a full-fare refund. Money already sent to your wallet must be reconciled with support before it can be refunded.', [
      { text: 'Keep schedule', style: 'cancel' },
      {
        text: 'Cancel schedule',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelTransportTrip(trip.id);
            await load();
          } catch (error: any) {
            Alert.alert('Could not cancel schedule', error?.message ?? 'Please try again.');
          }
        },
      },
    ]);
  };

  const confirmBoarding = async (booking: TransportBooking) => {
    const passenger = booking.passenger_name ?? booking.student?.full_name ?? 'this passenger';
    Alert.alert(
      'Confirm boarding?',
      `Mark ${passenger} as boarded? This records the check-in time on their ticket.`,
      [
        { text: 'Not yet', style: 'cancel' },
        {
          text: 'Mark boarded',
          onPress: async () => {
            setBoardingBookingId(booking.id);
            try {
              await confirmTransportBoarding(booking.id);
              await load();
            } catch (error: any) {
              Alert.alert('Could not mark passenger as boarded', error?.message ?? 'Please try again.');
            } finally {
              setBoardingBookingId(null);
            }
          },
        },
      ]
    );
  };

  const saveManifest = async (trip: TransportTrip, tripBookings: TransportBooking[]) => {
    setExportingTripId(trip.id);
    try {
      await saveTransportManifestPdf(provider, trip, tripBookings);
    } finally {
      setExportingTripId(null);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <TransportHeader title="Provider dashboard" onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined} />
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      </SafeAreaView>
    );
  }

  if (!provider || provider.status !== 'verified') {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <TransportHeader
          title="Provider account"
          onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
          right={
            <View style={styles.headerActions}>
              {user?.role === 'transport_provider' && <TouchableOpacity onPress={signOut}><Ionicons name="log-out-outline" size={24} color={colors.error} /></TouchableOpacity>}
            </View>
          }
        />
        <View style={styles.gate}>
          <TransportEmpty
            icon="shield-outline"
            title={provider ? `Application ${provider.status}` : 'Complete provider registration'}
            body="Register your operator and vehicle details. UniHouse verifies the account before its buses appear to students."
          />
          <TouchableOpacity style={styles.primaryBtn} onPress={() => navigation.navigate('TransportProviderApplication')}>
            <Text style={styles.primaryBtnText}>{provider ? 'View application' : 'Register provider account'}</Text>
          </TouchableOpacity>
        </View>
        <AssistantFloatingButton onPress={() => navigation.navigate('UniHouseAssistant')} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <TransportHeader
        title="Provider dashboard"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        right={
          <View style={styles.headerActions}>
            <TouchableOpacity onPress={openCreateTrip}><Ionicons name="add-circle" size={28} color={colors.primary} /></TouchableOpacity>
            {user?.role === 'transport_provider' && <TouchableOpacity onPress={signOut}><Ionicons name="log-out-outline" size={24} color={colors.error} /></TouchableOpacity>}
          </View>
        }
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
      >
        <LinearGradient colors={['#071C17', '#123A30', '#1A3C34']} style={styles.hero}>
          <Image
            source={require('../../../assets/transport-provider-bus.png')}
            style={styles.heroBusArtwork}
            resizeMode="cover"
            accessibilityLabel="Green UniHouse shuttle bus"
          />
          <LinearGradient
            colors={['rgba(7,28,23,0.98)', 'rgba(7,28,23,0.76)', 'rgba(7,28,23,0.08)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.heroShade}
          />
          <View style={styles.heroCopy}>
            <View style={styles.verifiedProviderLabel}>
              <Ionicons name="shield-checkmark" size={13} color="#A7F3D0" />
              <Text style={styles.heroEyebrow}>VERIFIED PROVIDER</Text>
            </View>
            <Text style={styles.heroTitle} numberOfLines={2}>{provider.display_name}</Text>
            <Text style={styles.heroMeta}>{provider.vehicles?.length ?? 0} registered vehicle(s) · ready for bookings</Text>
            <TouchableOpacity style={styles.heroPrimaryAction} onPress={openCreateTrip} activeOpacity={0.88}>
              <Ionicons name="add" size={17} color={colors.primary} />
              <Text style={styles.heroPrimaryActionText}>New trip</Text>
            </TouchableOpacity>
          </View>
        </LinearGradient>

        <View style={styles.stats}>
          <Stat icon="calendar-clear-outline" label="Upcoming" value={upcomingTrips.length} tint="#E0F2FE" iconColor="#0369A1" />
          <Stat icon="people-outline" label="Passengers" value={paidBookings.length} tint="#FEF3C7" iconColor="#B45309" />
          <Stat icon="checkmark-done-outline" label="Boarded" value={boardedCount} tint="#DCFCE7" iconColor="#15803D" />
        </View>

        <TouchableOpacity
          style={styles.scannerAction}
          activeOpacity={0.9}
          onPress={() => navigation.navigate('TransportTicketScanner')}
        >
          <LinearGradient colors={['#0F2A24', '#1A3C34', '#2D5A4E']} style={styles.scannerGradient}>
            <View style={styles.scannerIcon}>
              <Ionicons name="scan" size={25} color={colors.primary} />
            </View>
            <View style={styles.scannerCopy}>
              <View style={styles.liveCheckRow}>
                <View style={styles.liveDot} />
                <Text style={styles.scannerEyebrow}>LIVE PAYMENT CHECK</Text>
              </View>
              <Text style={styles.scannerTitle}>Scan passenger ticket</Text>
              <Text style={styles.scannerBody}>Verify payment and check in a student at boarding.</Text>
            </View>
            <Ionicons name="chevron-forward" size={22} color="#A7F3D0" />
          </LinearGradient>
        </TouchableOpacity>

        <View style={[styles.payoutCard, { backgroundColor: theme.card, borderColor: hasPayoutAccount ? '#86EFAC' : '#FCD34D' }]}>
          <Text style={[styles.payoutTitle, { color: theme.text }]}>Wallet settlement</Text>
          <Text style={[styles.payoutBody, { color: theme.textSecondary }]}>Received: {formatTransportNgwee(payouts.filter(p => p.status === 'settled').reduce((sum, p) => sum + p.amount_ngwee, 0))}</Text>
          <Text style={[styles.payoutBody, { color: theme.textSecondary }]}>Awaiting transfer: {formatTransportNgwee(payouts.filter(p => ['pending', 'processing', 'failed'].includes(p.status)).reduce((sum, p) => sum + p.amount_ngwee, 0))}</Text>
          {payouts.filter(p => p.status === 'failed').map(p => (
            <Text key={p.id} selectable style={[styles.payoutBody, { color: theme.textSecondary }]}>{p.reference}: {p.failure_reason || 'Transfer requires support.'}</Text>
          ))}
          <TouchableOpacity disabled={checkingSettlement} onPress={async () => {
            setCheckingSettlement(true);
            try {
              const result = await checkTransportSettlements();
              Alert.alert('Wallet settlement', result.message);
              await load();
            } catch (error: any) { Alert.alert('Could not check settlement', error?.message ?? 'Please try again.'); }
            finally { setCheckingSettlement(false); }
          }} style={{ paddingVertical: spacing.md }}>
            <Text style={{ color: colors.primary, fontWeight: '700' }}>{checkingSettlement ? 'Checking...' : 'Check pending transfers'}</Text>
          </TouchableOpacity>
          <View style={styles.payoutHeading}>
            <View style={[styles.payoutIcon, { backgroundColor: hasPayoutAccount ? '#DCFCE7' : '#FEF3C7' }]}>
              <Ionicons name={hasPayoutAccount ? 'wallet' : 'warning-outline'} size={21} color={hasPayoutAccount ? '#15803D' : '#B45309'} />
            </View>
            <View style={styles.payoutCopy}>
              <Text style={[styles.payoutTitle, { color: theme.text }]}>{hasPayoutAccount ? 'Direct driver payments' : 'Set up driver payments'}</Text>
              <Text style={[styles.payoutBody, { color: theme.textSecondary }]}>
                {hasPayoutAccount
                  ? `The full transport fare goes to ${provider.payout_name} on ${provider.payout_operator?.toUpperCase()} ${provider.payment_phone}. UniHouse takes no transport share.`
                  : 'Verify a mobile money account. Students cannot pay for your trips until this is complete.'}
              </Text>
            </View>
          </View>
          {!hasPayoutAccount ? (
            <>
              <TransportField
                label="Driver mobile money number"
                value={payoutPhone}
                onChangeText={setPayoutPhone}
                placeholder="097 000 0000"
                keyboardType="phone-pad"
              />
              <View style={styles.operatorRow}>
                {(['airtel', 'mtn', 'zamtel'] as TransportPaymentMethod[]).map((operator) => (
                  <TouchableOpacity
                    key={operator}
                    style={[
                      styles.operatorChip,
                      { borderColor: payoutOperator === operator ? colors.primary : theme.border },
                      payoutOperator === operator && styles.operatorChipActive,
                    ]}
                    onPress={() => setPayoutOperator(operator)}
                  >
                    <Text style={[styles.operatorText, { color: payoutOperator === operator ? colors.white : theme.text }]}>{operator.toUpperCase()}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <TouchableOpacity style={[styles.verifyPayoutBtn, savingPayout && styles.disabled]} onPress={savePayoutAccount} disabled={savingPayout}>
                {savingPayout ? <ActivityIndicator color={colors.white} /> : (
                  <>
                    <Ionicons name="shield-checkmark-outline" size={18} color={colors.white} />
                    <Text style={styles.verifyPayoutText}>Verify payout account</Text>
                  </>
                )}
              </TouchableOpacity>
            </>
          ) : null}
        </View>

        <View style={styles.toolsSection}>
          <View style={styles.toolsHeading}>
            <View>
              <Text style={[styles.toolsEyebrow, { color: colors.success }]}>RUN YOUR SERVICE</Text>
              <Text style={[styles.toolsTitle, { color: theme.text }]}>Provider tools</Text>
            </View>
            <Text style={[styles.toolsHint, { color: theme.textSecondary }]}>Prices appear to students</Text>
          </View>
          <View style={styles.toolsGrid}>
            <ProviderTool
              icon="calendar-outline"
              label="Publish trip"
              caption="Add a schedule"
              tint="#E0F2FE"
              iconColor="#0369A1"
              background={theme.card}
              borderColor={theme.border}
              textColor={theme.text}
              subTextColor={theme.textSecondary}
              onPress={openCreateTrip}
            />
            <ProviderTool
              icon="pricetags-outline"
              label="Set fares"
              caption="Price each route"
              tint="#DCFCE7"
              iconColor="#15803D"
              background={theme.card}
              borderColor={theme.border}
              textColor={theme.text}
              subTextColor={theme.textSecondary}
              onPress={() => navigation.navigate('TransportFareList')}
            />
            <ProviderTool
              icon="image-outline"
              label="Upload flyer"
              caption="Promote your fares"
              tint="#FEF3C7"
              iconColor="#B45309"
              background={theme.card}
              borderColor={theme.border}
              textColor={theme.text}
              subTextColor={theme.textSecondary}
              onPress={() => navigation.navigate('TransportFareFlyer')}
            />
          </View>
        </View>

        <View style={[styles.tabs, { backgroundColor: theme.card, borderColor: theme.border }]}>
          {(['schedules', 'manifest'] as ProviderTab[]).map((value) => (
            <TouchableOpacity key={value} style={[styles.tab, tab === value && styles.tabActive]} onPress={() => setTab(value)}>
              <Text style={[styles.tabText, { color: tab === value ? colors.white : theme.textSecondary }]}>
                {value === 'schedules' ? 'Bus schedules' : `Passenger list (${paidBookings.length})`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {tab === 'schedules' ? (
          trips.length ? trips.map((trip) => (
            <View key={trip.id}>
              <TransportTripCard trip={trip} onPress={() => navigation.navigate('TransportTripDetail', { tripId: trip.id })} />
              {!['cancelled', 'completed'].includes(trip.status) && (
                <TouchableOpacity style={styles.cancelTripBtn} onPress={() => cancelTrip(trip)}>
                  <Text style={styles.cancelTripText}>Cancel schedule</Text>
                </TouchableOpacity>
              )}
            </View>
          )) : <TransportEmpty icon="map-outline" title="No bus schedules" body="Publish a route, travel date, departure and arrival time for students to discover." />
        ) : (
          manifestTrips.length
            ? manifestTrips.map(({ trip, bookings: tripBookings }) => {
                const boarded = tripBookings.filter((booking) => booking.boarded_at).length;
                const departure = new Date(trip.departure_at);
                return (
                  <View key={trip.id} style={styles.manifestGroup}>
                    <View style={[styles.manifestHeader, { backgroundColor: theme.card, borderColor: theme.border }]}>
                      <View style={styles.manifestHeaderTop}>
                        <View style={styles.routeIcon}><Ionicons name="bus-outline" size={20} color={colors.primary} /></View>
                        <View style={styles.manifestHeaderCopy}>
                          <Text style={[styles.manifestHeaderRoute, { color: theme.text }]}>{trip.origin} → {trip.destination}</Text>
                          <Text style={[styles.manifestMeta, { color: theme.textSecondary }]}>{departure.toLocaleDateString()} · {departure.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {trip.vehicle?.registration_number ?? 'Vehicle pending'}</Text>
                        </View>
                        <View style={styles.boardingCount}>
                          <Text style={styles.boardingCountValue}>{boarded}/{tripBookings.length}</Text>
                          <Text style={styles.boardingCountLabel}>BOARDED</Text>
                        </View>
                      </View>
                      <View style={styles.manifestActions}>
                        <TouchableOpacity
                          style={[styles.manifestActionBtn, { borderColor: theme.border }]}
                          onPress={() => printTransportManifest(provider, trip, tripBookings)}
                        >
                          <Ionicons name="print-outline" size={17} color={theme.text} />
                          <Text style={[styles.manifestActionText, { color: theme.text }]}>Print</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.downloadManifestBtn}
                          onPress={() => void saveManifest(trip, tripBookings)}
                          disabled={exportingTripId === trip.id}
                        >
                          {exportingTripId === trip.id ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="download-outline" size={17} color={colors.white} />}
                          <Text style={styles.downloadManifestText}>Save PDF list</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                    {tripBookings.map((booking) => (
                      <ManifestRow
                        key={booking.id}
                        booking={booking}
                        confirming={boardingBookingId === booking.id}
                        onConfirm={confirmBoarding}
                      />
                    ))}
                  </View>
                );
              })
            : <TransportEmpty icon="people-outline" title="No paid passengers" body="Paid students appear here automatically with their ticket and seat number." />
        )}
      </ScrollView>
      <AssistantFloatingButton onPress={() => navigation.navigate('UniHouseAssistant')} />
    </SafeAreaView>
  );
};

const Stat = ({ icon, label, value, tint, iconColor }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; value: number; tint: string; iconColor: string }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={[styles.statIcon, { backgroundColor: tint }]}><Ionicons name={icon} size={17} color={iconColor} /></View>
      <Text style={[styles.statValue, { color: theme.text }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{label}</Text>
    </View>
  );
};

const ProviderTool = ({
  icon,
  label,
  caption,
  tint,
  iconColor,
  background,
  borderColor,
  textColor,
  subTextColor,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  caption: string;
  tint: string;
  iconColor: string;
  background: string;
  borderColor: string;
  textColor: string;
  subTextColor: string;
  onPress: () => void;
}) => (
  <TouchableOpacity
    style={[styles.toolCard, { backgroundColor: background, borderColor }]}
    onPress={onPress}
    activeOpacity={0.82}
  >
    <View style={[styles.toolIcon, { backgroundColor: tint }]}>
      <Ionicons name={icon} size={21} color={iconColor} />
    </View>
    <Text style={[styles.toolLabel, { color: textColor }]} numberOfLines={1}>{label}</Text>
    <Text style={[styles.toolCaption, { color: subTextColor }]} numberOfLines={2}>{caption}</Text>
  </TouchableOpacity>
);

const ManifestRow = ({ booking, confirming, onConfirm }: { booking: TransportBooking; confirming: boolean; onConfirm: (booking: TransportBooking) => void }) => {
  const { theme } = useTheme();
  const seatNumbers = (booking.seats ?? []).map((seat) => seat.seat_number).sort((a, b) => a - b);
  const departure = booking.trip ? new Date(booking.trip.departure_at) : null;
  return (
    <View style={[styles.manifestCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <View style={styles.manifestTop}>
        <View style={styles.studentIcon}><Text style={styles.studentInitial}>{(booking.passenger_name ?? booking.student?.full_name ?? 'S').charAt(0).toUpperCase()}</Text></View>
        <View style={styles.manifestCopy}>
          <Text style={[styles.studentName, { color: theme.text }]}>{booking.passenger_name ?? booking.student?.full_name ?? 'Student'}</Text>
          <Text style={[styles.manifestMeta, { color: theme.textSecondary }]}>Student ID: {booking.student_number ?? '—'} · Seat {seatNumbers.join(', ') || '—'}</Text>
          <Text style={[styles.manifestMeta, { color: theme.textSecondary }]}>{booking.student?.phone ?? 'Phone not provided'}</Text>
        </View>
        <TransportStatusBadge status={booking.status} />
      </View>
      <View style={styles.manifestDetails}>
        <Text style={[styles.manifestRoute, { color: theme.text }]}>{booking.trip?.origin} → {booking.trip?.destination}</Text>
        <Text style={[styles.manifestMeta, { color: theme.textSecondary }]}>
          {departure ? `${departure.toLocaleDateString()} · ${departure.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Schedule unavailable'}
        </Text>
        <Text selectable style={[styles.manifestMeta, { color: theme.textSecondary }]}>Ticket: {booking.ticket_number}</Text>
        <Text style={styles.paidText}>Paid {formatTransportNgwee(booking.amount_ngwee)}</Text>
      </View>
      {booking.boarded_at ? (
        <View style={styles.boardedBox}>
          <Ionicons name="checkmark-circle" size={19} color={colors.success} />
          <Text style={styles.boardedText}>On passenger list · boarded {new Date(booking.boarded_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
        </View>
      ) : (
        <TouchableOpacity style={[styles.confirmBtn, confirming && styles.disabled]} onPress={() => onConfirm(booking)} disabled={confirming}>
          {confirming ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="enter-outline" size={19} color={colors.white} />}
          <Text style={styles.confirmBtnText}>{confirming ? 'Recording check-in...' : 'Mark as boarded'}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  loader: { marginTop: spacing['3xl'] },
  content: { padding: spacing.lg, paddingBottom: 120 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hero: { minHeight: 198, overflow: 'hidden', borderRadius: borderRadius['2xl'], padding: spacing.lg, justifyContent: 'center', borderCurve: 'continuous', boxShadow: '0 16px 36px rgba(15,42,36,0.18)' },
  heroBusArtwork: { position: 'absolute', right: -36, top: 0, width: 286, height: 198, opacity: 0.92 },
  heroShade: { ...StyleSheet.absoluteFillObject },
  heroCopy: { width: '59%', zIndex: 2 },
  verifiedProviderLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroEyebrow: { color: '#A7F3D0', fontSize: 9, fontWeight: typography.bold, letterSpacing: 1 },
  heroTitle: { color: colors.white, fontSize: 23, lineHeight: 27, fontWeight: typography.bold, marginTop: spacing.xs },
  heroMeta: { color: 'rgba(255,255,255,0.76)', fontSize: 10, lineHeight: 15, marginTop: 5 },
  heroPrimaryAction: { alignSelf: 'flex-start', minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: spacing.md, paddingHorizontal: spacing.md, borderRadius: borderRadius.full, backgroundColor: colors.white },
  heroPrimaryActionText: { color: colors.primary, fontSize: typography.xs, fontWeight: typography.bold },
  stats: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  scannerAction: { borderRadius: borderRadius.xl, overflow: 'hidden', marginTop: spacing.md, boxShadow: '0 14px 32px rgba(15,42,36,0.2)' },
  scannerGradient: { minHeight: 104, flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.md },
  scannerIcon: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  scannerCopy: { flex: 1 },
  liveCheckRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#34D399' },
  scannerEyebrow: { color: '#A7F3D0', fontSize: 9, fontWeight: typography.bold, letterSpacing: 0.8 },
  scannerTitle: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold, marginTop: 4 },
  scannerBody: { color: '#D1FAE5', fontSize: typography.xs, lineHeight: 17, marginTop: 3 },
  stat: { flex: 1, minHeight: 116, borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.sm, alignItems: 'center', justifyContent: 'center', borderCurve: 'continuous' },
  statIcon: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginBottom: 5 },
  statValue: { fontSize: typography.xl, fontWeight: typography.bold, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 10, textAlign: 'center', marginTop: 2 },
  payoutCard: { borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, marginTop: spacing.md, borderCurve: 'continuous' },
  payoutHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  payoutIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  payoutCopy: { flex: 1 },
  payoutTitle: { fontSize: typography.base, fontWeight: typography.bold },
  payoutBody: { fontSize: typography.xs, lineHeight: 18, marginTop: 3 },
  operatorRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  operatorChip: { flex: 1, minHeight: 42, borderWidth: 1, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center' },
  operatorChipActive: { backgroundColor: colors.primary },
  operatorText: { fontSize: typography.xs, fontWeight: typography.bold },
  verifyPayoutBtn: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, borderRadius: borderRadius.lg, backgroundColor: colors.primary },
  verifyPayoutText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  toolsSection: { marginTop: spacing.xl },
  toolsHeading: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: spacing.md },
  toolsEyebrow: { fontSize: 9, fontWeight: typography.bold, letterSpacing: 1 },
  toolsTitle: { fontSize: typography.xl, fontWeight: typography.bold, marginTop: 2 },
  toolsHint: { maxWidth: 110, fontSize: 10, textAlign: 'right' },
  toolsGrid: { flexDirection: 'row', gap: spacing.sm },
  toolCard: { flex: 1, minHeight: 126, borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.sm, borderCurve: 'continuous', boxShadow: '0 7px 20px rgba(15,42,36,0.06)' },
  toolIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sm },
  toolLabel: { fontSize: 12, fontWeight: typography.bold },
  toolCaption: { fontSize: 9, lineHeight: 13, marginTop: 3 },
  tabs: { flexDirection: 'row', borderWidth: 1, borderRadius: borderRadius.lg, padding: 4, marginVertical: spacing.lg },
  tab: { flex: 1, minHeight: 40, justifyContent: 'center', paddingVertical: spacing.sm, borderRadius: 13, alignItems: 'center' },
  tabActive: { backgroundColor: colors.primary, boxShadow: '0 4px 10px rgba(26,60,52,0.16)' },
  tabText: { fontSize: typography.sm, fontWeight: typography.semibold },
  cancelTripBtn: { alignSelf: 'flex-end', marginTop: -8, marginBottom: spacing.md, padding: spacing.sm },
  cancelTripText: { color: colors.error, fontSize: typography.sm, fontWeight: typography.semibold },
  gate: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  primaryBtn: { minHeight: 50, paddingHorizontal: spacing.lg, borderRadius: borderRadius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary },
  primaryBtnText: { color: colors.white, fontWeight: typography.bold },
  manifestCard: { borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, marginBottom: spacing.md, borderCurve: 'continuous', boxShadow: '0 6px 20px rgba(15,42,36,0.05)' },
  manifestGroup: { marginBottom: spacing.lg },
  manifestHeader: { borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, marginBottom: spacing.sm, borderCurve: 'continuous' },
  manifestHeaderTop: { flexDirection: 'row', alignItems: 'center' },
  routeIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#D1FAE5' },
  manifestHeaderCopy: { flex: 1, marginHorizontal: spacing.sm },
  manifestHeaderRoute: { fontSize: typography.base, fontWeight: typography.bold },
  boardingCount: { minWidth: 60, alignItems: 'center', paddingVertical: 7, paddingHorizontal: 8, borderRadius: borderRadius.md, backgroundColor: '#ECFDF5' },
  boardingCountValue: { color: '#047857', fontSize: typography.base, fontWeight: typography.bold, fontVariant: ['tabular-nums'] },
  boardingCountLabel: { color: '#047857', fontSize: 7, fontWeight: typography.bold, letterSpacing: 0.7, marginTop: 1 },
  manifestActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  manifestActionBtn: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderWidth: 1, borderRadius: borderRadius.md },
  manifestActionText: { fontSize: typography.sm, fontWeight: typography.semibold },
  downloadManifestBtn: { flex: 1.4, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: borderRadius.md, backgroundColor: colors.primary },
  downloadManifestText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  manifestTop: { flexDirection: 'row', alignItems: 'center' },
  studentIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.secondary },
  studentInitial: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold },
  manifestCopy: { flex: 1, marginHorizontal: spacing.sm },
  studentName: { fontSize: typography.base, fontWeight: typography.bold },
  manifestMeta: { fontSize: typography.xs, marginTop: 3 },
  manifestDetails: { paddingVertical: spacing.md, gap: 2 },
  manifestRoute: { fontSize: typography.sm, fontWeight: typography.semibold },
  paidText: { color: colors.success, fontSize: typography.sm, fontWeight: typography.bold, marginTop: spacing.xs },
  confirmBtn: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.primary, borderRadius: borderRadius.lg },
  confirmBtnText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  boardedBox: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: '#ECFDF5', borderRadius: borderRadius.md },
  boardedText: { color: '#047857', fontSize: typography.xs, fontWeight: typography.semibold },
  disabled: { opacity: 0.55 },
});
