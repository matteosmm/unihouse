import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ImageBackground,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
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
import { useFabOffset, useTabBarClearance } from '../../hooks/useTabBarClearance';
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

const PROVIDER_IMAGES = {
  hero: require('../../../assets/admin-dashboard/control-center-hero.jpg'),
  trips: require('../../../assets/admin-dashboard/bookings.jpg'),
  passengers: require('../../../assets/admin-dashboard/students.jpg'),
  boarded: require('../../../assets/admin-dashboard/listings.jpg'),
  settlements: require('../../../assets/admin-dashboard/marketplace.jpg'),
  fares: require('../../../assets/admin-dashboard/messages.jpg'),
  bus: require('../../../assets/transport-provider-bus.png'),
} as const;

export const TransportProviderDashboardScreen = ({ navigation }: any) => {
  const { user, signOut } = useAuth();
  const { theme, isDarkMode } = useTheme();
  const { width } = useWindowDimensions();
  const assistantBottom = useFabOffset(1);
  const tabBarClearance = useTabBarClearance();
  const isCompact = width < 380;
  const horizontalPadding = isCompact ? spacing.md : spacing.lg;
  const gridPadding = isCompact ? spacing.sm : spacing.md;
  const gridGap = isCompact ? spacing.xs : spacing.sm;
  const metricCardWidth = (width - gridPadding * 2 - gridGap) / 2;
  const actionCardWidth = isCompact ? 208 : 236;
  const dashboardBackground = isDarkMode ? theme.background : '#061712';
  const dashboardSurface = isDarkMode ? theme.card : '#0D2822';
  const dashboardText = '#F8FAFC';
  const dashboardMuted = '#A9BDB6';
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
  const settledAmount = useMemo(
    () => payouts.filter((payout) => payout.status === 'settled').reduce((sum, payout) => sum + payout.amount_ngwee, 0),
    [payouts]
  );
  const awaitingAmount = useMemo(
    () => payouts
      .filter((payout) => ['pending', 'processing', 'failed'].includes(payout.status))
      .reduce((sum, payout) => sum + payout.amount_ngwee, 0),
    [payouts]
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
        <AssistantFloatingButton bottom={assistantBottom} onPress={() => navigation.navigate('UniHouseAssistant')} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: dashboardBackground }]} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: tabBarClearance + 72 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(); }} />}
      >
        <ImageBackground
          source={PROVIDER_IMAGES.hero}
          style={[styles.hero, { marginHorizontal: isCompact ? spacing.sm : spacing.md, borderRadius: isCompact ? 22 : 28 }]}
          imageStyle={[styles.heroImage, { borderRadius: isCompact ? 22 : 28 }]}
        >
          <LinearGradient
            colors={['rgba(3,28,23,0.70)', 'rgba(7,71,57,0.78)', 'rgba(5,42,35,0.95)']}
            style={[styles.heroOverlay, { paddingHorizontal: horizontalPadding }]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <View style={styles.heroHeaderRow}>
              <View style={styles.brandRow}>
                <Image source={require('../../../assets/icon.png')} style={styles.brandLogo} />
                <View>
                  <Text style={styles.brandName}>UNIHOUSE</Text>
                  <Text style={styles.brandTagline}>Transport workspace</Text>
                </View>
              </View>
              <View style={styles.headerActions}>
                <TouchableOpacity style={styles.heroCircleButton} onPress={() => navigation.navigate('Notifications')} accessibilityLabel="Open notifications">
                  <Ionicons name="notifications-outline" size={20} color={colors.white} />
                </TouchableOpacity>
                <TouchableOpacity style={styles.heroCircleButton} onPress={() => navigation.navigate('Profile')} accessibilityLabel="Open profile">
                  <Ionicons name="person" size={20} color={colors.white} />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.heroTitleBlock}>
              <View style={styles.verifiedProviderLabel}>
                <Ionicons name="shield-checkmark" size={13} color="#A7F3D0" />
                <Text style={styles.heroEyebrow}>VERIFIED PROVIDER</Text>
              </View>
              <Text style={[styles.heroTitle, isCompact && styles.heroTitleCompact]} numberOfLines={2}>{provider.display_name}</Text>
              <Text style={styles.heroMeta}>Manage routes, fares, passengers and driver settlements.</Text>
            </View>

            <View style={styles.heroMetaRow}>
              <View style={styles.metaPill}>
                <Ionicons name="bus" size={14} color={colors.white} />
                <Text style={styles.metaPillText}>{provider.vehicles?.length ?? 0} vehicles</Text>
              </View>
              <View style={styles.metaPill}>
                <Ionicons name="people" size={14} color={colors.white} />
                <Text style={styles.metaPillText}>{paidBookings.length} paid passengers</Text>
              </View>
            </View>

            <TouchableOpacity style={styles.heroPrimaryAction} onPress={openCreateTrip} activeOpacity={0.88}>
              <View style={styles.heroActionIcon}>
                <Ionicons name="add" size={19} color={colors.primary} />
              </View>
              <View style={styles.heroActionCopy}>
                <Text style={styles.heroPrimaryActionText}>Publish a new trip</Text>
                <Text style={styles.heroPrimaryActionSubtext}>Add a route, time, vehicle and seats</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.white} />
            </TouchableOpacity>
          </LinearGradient>
        </ImageBackground>

        <SectionHeader title="Performance Snapshot" caption="Live totals" color={dashboardText} muted={dashboardMuted} padding={horizontalPadding} />
        <View style={[styles.statsGrid, { paddingHorizontal: gridPadding, gap: gridGap }]}>
          <MetricCard width={metricCardWidth} icon="calendar-clear" label="Upcoming Trips" value={upcomingTrips.length} image={PROVIDER_IMAGES.trips} color="#0EA5E9" />
          <MetricCard width={metricCardWidth} icon="people" label="Paid Passengers" value={paidBookings.length} image={PROVIDER_IMAGES.passengers} color="#22C55E" />
          <MetricCard width={metricCardWidth} icon="checkmark-done" label="Boarded" value={boardedCount} image={PROVIDER_IMAGES.boarded} color="#10B981" />
          <MetricCard width={metricCardWidth} icon="wallet" label="Received" value={formatTransportNgwee(settledAmount)} image={PROVIDER_IMAGES.settlements} color="#14B8A6" />
        </View>

        <SectionHeader title="Primary Actions" caption="Provider tools" color={dashboardText} muted={dashboardMuted} padding={horizontalPadding} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.actionRail, { paddingHorizontal: horizontalPadding }]}>
          <ActionCard width={actionCardWidth} icon="scan" title="Scan Ticket" subtitle="Verify payment and check in a passenger" image={PROVIDER_IMAGES.bus} onPress={() => navigation.navigate('TransportTicketScanner')} />
          <ActionCard width={actionCardWidth} icon="pricetags" title="Set Fares" subtitle="Price every route students can book" image={PROVIDER_IMAGES.fares} onPress={() => navigation.navigate('TransportFareList')} />
          <ActionCard width={actionCardWidth} icon="image" title="Upload Flyer" subtitle="Promote routes on the student advert page" image={PROVIDER_IMAGES.settlements} onPress={() => navigation.navigate('TransportFareFlyer')} />
        </ScrollView>

        <SectionHeader title="Driver Wallet" caption="Direct settlement" color={dashboardText} muted={dashboardMuted} padding={horizontalPadding} />
        <View style={[styles.payoutCard, { backgroundColor: dashboardSurface, borderColor: hasPayoutAccount ? 'rgba(52,211,153,0.45)' : 'rgba(251,191,36,0.55)', marginHorizontal: gridPadding }]}>
          <View style={styles.walletSummaryRow}>
            <View>
              <Text style={[styles.payoutBody, { color: dashboardMuted }]}>Received</Text>
              <Text style={styles.walletAmount}>{formatTransportNgwee(settledAmount)}</Text>
            </View>
            <View style={styles.walletDivider} />
            <View>
              <Text style={[styles.payoutBody, { color: dashboardMuted }]}>Awaiting transfer</Text>
              <Text style={styles.walletPending}>{formatTransportNgwee(awaitingAmount)}</Text>
            </View>
          </View>
          {payouts.filter(p => p.status === 'failed').map(p => (
            <Text key={p.id} selectable style={[styles.payoutBody, { color: '#FCA5A5' }]}>{p.reference}: {p.failure_reason || 'Transfer requires support.'}</Text>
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
            <Text style={{ color: '#6EE7B7', fontWeight: '700' }}>{checkingSettlement ? 'Checking...' : 'Check pending transfers'}</Text>
          </TouchableOpacity>
          <View style={styles.payoutHeading}>
            <View style={[styles.payoutIcon, { backgroundColor: hasPayoutAccount ? '#DCFCE7' : '#FEF3C7' }]}>
              <Ionicons name={hasPayoutAccount ? 'wallet' : 'warning-outline'} size={21} color={hasPayoutAccount ? '#15803D' : '#B45309'} />
            </View>
            <View style={styles.payoutCopy}>
              <Text style={[styles.payoutTitle, { color: dashboardText }]}>{hasPayoutAccount ? 'Direct driver payments' : 'Set up driver payments'}</Text>
              <Text style={[styles.payoutBody, { color: dashboardMuted }]}>
                {hasPayoutAccount
                  ? `The full transport fare goes to ${provider.payout_name} on ${provider.payout_operator?.toUpperCase()} ${provider.payment_phone}. UniHouse takes no transport share.`
                  : 'Verify a mobile money account. Students cannot pay for your trips until this is complete.'}
              </Text>
            </View>
          </View>
          {!hasPayoutAccount ? (
            <View style={[styles.payoutSetup, { backgroundColor: theme.card }]}>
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
                      { borderColor: payoutOperator === operator ? colors.primary : 'rgba(148,163,184,0.28)' },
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
            </View>
          ) : null}
        </View>

        <SectionHeader title="Service Operations" caption="Trips & boarding" color={dashboardText} muted={dashboardMuted} padding={horizontalPadding} />
        <View style={[styles.tabs, { backgroundColor: dashboardSurface, borderColor: 'rgba(148,163,184,0.16)', marginHorizontal: gridPadding }]}>
          {(['schedules', 'manifest'] as ProviderTab[]).map((value) => (
            <TouchableOpacity key={value} style={[styles.tab, tab === value && styles.tabActive]} onPress={() => setTab(value)}>
              <Text style={[styles.tabText, { color: tab === value ? colors.white : dashboardMuted }]}>
                {value === 'schedules' ? 'Bus schedules' : `Passenger list (${paidBookings.length})`}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={[styles.operationsContent, { paddingHorizontal: gridPadding }]}>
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
          )) : <DarkEmpty icon="map-outline" title="No bus schedules" body="Publish a route, travel date, departure and arrival time for students to discover." />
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
            : <DarkEmpty icon="people-outline" title="No paid passengers" body="Paid students appear here automatically with their ticket and seat number." />
        )}
        </View>
      </ScrollView>
      <AssistantFloatingButton bottom={assistantBottom} onPress={() => navigation.navigate('UniHouseAssistant')} />
    </SafeAreaView>
  );
};

const SectionHeader = ({ title, caption, color, muted, padding }: { title: string; caption: string; color: string; muted: string; padding: number }) => (
  <View style={[styles.sectionHeaderRow, { paddingHorizontal: padding }]}>
    <Text style={[styles.sectionTitle, { color }]}>{title}</Text>
    <Text style={[styles.sectionCaption, { color: muted }]}>{caption}</Text>
  </View>
);

const MetricCard = ({ width, icon, label, value, image, color }: {
  width: number;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value: string | number;
  image: any;
  color: string;
}) => (
  <View style={[styles.statCard, { width }]}>
    <ImageBackground source={image} style={styles.statImage} imageStyle={styles.statImageRadius}>
      <LinearGradient colors={['rgba(3,28,23,0.18)', 'rgba(3,28,23,0.93)']} style={styles.statGradient}>
        <View style={[styles.statIcon, { backgroundColor: color }]}>
          <Ionicons name={icon} size={18} color={colors.white} />
        </View>
        <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </LinearGradient>
    </ImageBackground>
  </View>
);

const ActionCard = ({ width, icon, title, subtitle, image, onPress }: {
  width: number;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  subtitle: string;
  image: any;
  onPress: () => void;
}) => (
  <TouchableOpacity style={[styles.actionCard, { width }]} onPress={onPress} activeOpacity={0.9}>
    <ImageBackground source={image} style={styles.actionImage} imageStyle={styles.actionImageRadius}>
      <LinearGradient colors={['rgba(3,28,23,0.24)', 'rgba(3,28,23,0.95)']} style={styles.actionGradient}>
        <View style={styles.actionIcon}><Ionicons name={icon} size={22} color={colors.white} /></View>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionSubtitle}>{subtitle}</Text>
      </LinearGradient>
    </ImageBackground>
  </TouchableOpacity>
);

const DarkEmpty = ({ icon, title, body }: { icon: React.ComponentProps<typeof Ionicons>['name']; title: string; body: string }) => (
  <View style={styles.darkEmpty}>
    <View style={styles.darkEmptyIcon}><Ionicons name={icon} size={28} color="#6EE7B7" /></View>
    <Text style={styles.darkEmptyTitle}>{title}</Text>
    <Text style={styles.darkEmptyBody}>{body}</Text>
  </View>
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
  content: { paddingTop: spacing.sm, paddingBottom: 120 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hero: { marginTop: spacing.sm, overflow: 'hidden', boxShadow: '0 16px 36px rgba(1,18,14,0.28)' },
  heroImage: { resizeMode: 'cover' },
  heroOverlay: { minHeight: 320, paddingTop: spacing.md, paddingBottom: spacing.lg },
  heroHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandLogo: { width: 42, height: 42, borderRadius: 12 },
  brandName: { color: colors.white, fontSize: typography.lg, fontWeight: typography.bold, letterSpacing: 0.4 },
  brandTagline: { color: 'rgba(255,255,255,0.76)', fontSize: 10, marginTop: 1 },
  heroCircleButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  heroTitleBlock: { marginTop: spacing.lg },
  verifiedProviderLabel: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heroEyebrow: { color: '#A7F3D0', fontSize: 9, fontWeight: typography.bold, letterSpacing: 1 },
  heroTitle: { color: colors.white, fontSize: typography['2xl'], lineHeight: 30, fontWeight: typography.bold, marginTop: spacing.xs },
  heroTitleCompact: { fontSize: typography.xl, lineHeight: 26 },
  heroMeta: { color: 'rgba(255,255,255,0.82)', fontSize: typography.xs, lineHeight: 17, marginTop: 5 },
  heroMetaRow: { marginTop: spacing.md, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  metaPill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: 999, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.23)' },
  metaPillText: { color: colors.white, fontSize: typography.xs, fontWeight: typography.semibold },
  heroPrimaryAction: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, paddingHorizontal: spacing.sm, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)' },
  heroActionIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.white },
  heroActionCopy: { flex: 1 },
  heroPrimaryActionText: { color: colors.white, fontSize: typography.sm, fontWeight: typography.bold },
  heroPrimaryActionSubtext: { color: 'rgba(255,255,255,0.74)', fontSize: 10, marginTop: 2 },
  sectionHeaderRow: { marginTop: spacing.lg, marginBottom: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: typography.lg, fontWeight: typography.bold },
  sectionCaption: { fontSize: typography.xs, fontWeight: typography.medium, textTransform: 'uppercase', letterSpacing: 0.8 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  statCard: { minHeight: 148, borderRadius: 20, overflow: 'hidden' },
  statImage: { flex: 1, minHeight: 148 },
  statImageRadius: { borderRadius: 20 },
  statGradient: { minHeight: 148, borderRadius: 20, paddingHorizontal: spacing.md, paddingVertical: spacing.md, justifyContent: 'space-between' },
  statIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  statValue: { color: colors.white, fontSize: typography['2xl'], fontWeight: typography.bold, fontVariant: ['tabular-nums'], marginTop: spacing.md },
  statLabel: { color: 'rgba(255,255,255,0.9)', fontSize: typography.xs, fontWeight: typography.medium, marginTop: spacing.xs },
  actionRail: { gap: spacing.md },
  actionCard: { minHeight: 164, borderRadius: 22, overflow: 'hidden' },
  actionImage: { flex: 1, minHeight: 164 },
  actionImageRadius: { borderRadius: 22 },
  actionGradient: { minHeight: 164, borderRadius: 22, padding: spacing.lg, justifyContent: 'space-between' },
  actionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.22)' },
  actionTitle: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold, marginTop: spacing.lg },
  actionSubtitle: { color: 'rgba(255,255,255,0.86)', fontSize: typography.sm, marginTop: spacing.xs },
  payoutCard: { borderWidth: 1, borderRadius: borderRadius.xl, padding: spacing.md, borderCurve: 'continuous' },
  walletSummaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingBottom: spacing.md, marginBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: 'rgba(148,163,184,0.16)' },
  walletDivider: { width: 1, alignSelf: 'stretch', backgroundColor: 'rgba(148,163,184,0.16)' },
  walletAmount: { color: colors.white, fontSize: typography.xl, fontWeight: typography.bold, marginTop: 2 },
  walletPending: { color: '#FCD34D', fontSize: typography.lg, fontWeight: typography.bold, marginTop: 2 },
  payoutSetup: { marginTop: spacing.md, padding: spacing.md, borderRadius: borderRadius.lg },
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
  tabs: { flexDirection: 'row', borderWidth: 1, borderRadius: borderRadius.lg, padding: 4, marginVertical: spacing.lg },
  operationsContent: { paddingBottom: spacing.sm },
  darkEmpty: { minHeight: 190, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, borderRadius: borderRadius.xl, backgroundColor: '#0D2822', borderWidth: 1, borderColor: 'rgba(148,163,184,0.16)' },
  darkEmptyIcon: { width: 54, height: 54, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(16,185,129,0.16)' },
  darkEmptyTitle: { color: colors.white, fontSize: typography.base, fontWeight: typography.bold, marginTop: spacing.md },
  darkEmptyBody: { color: '#A9BDB6', fontSize: typography.sm, lineHeight: 20, textAlign: 'center', marginTop: spacing.xs },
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
