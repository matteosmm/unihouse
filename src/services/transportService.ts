import { supabase } from '../config/supabase';

export type TransportProviderType = 'student_driver' | 'taxi_driver' | 'minibus_operator';
export type TransportProviderStatus = 'pending' | 'verified' | 'rejected' | 'suspended';
export type TransportTripStatus = 'open' | 'full' | 'in_progress' | 'completed' | 'cancelled';
export type TransportBookingStatus =
  | 'held'
  | 'payment_pending'
  | 'pending'
  | 'confirmed'
  | 'declined'
  | 'cancelled'
  | 'completed'
  | 'expired';
export type TransportPaymentStatus = 'unpaid' | 'processing' | 'paid' | 'failed' | 'refund_pending' | 'refunded';
export type TransportPaymentMethod = 'airtel' | 'mtn' | 'zamtel';

export interface TransportProvider {
  user_id: string;
  provider_type: TransportProviderType;
  display_name: string;
  status: TransportProviderStatus;
  payment_phone: string | null;
  payment_methods: TransportPaymentMethod[];
  payout_operator: TransportPaymentMethod | null;
  payout_name: string | null;
  payout_verified_at: string | null;
  verification_notes: string | null;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
  verification?: TransportVerification | null;
  vehicles?: TransportVehicle[];
  user?: {
    full_name: string;
    email: string;
    phone: string | null;
    university: string;
  } | null;
}

export interface TransportVerification {
  user_id: string;
  identity_number: string;
  drivers_license_number: string;
  supporting_document_url: string | null;
  submitted_at: string;
}

export interface TransportVehicle {
  id: string;
  provider_id: string;
  make: string;
  model: string;
  color: string;
  registration_number: string;
  capacity: number;
  is_active: boolean;
}

export interface TransportRouteFare {
  id: string;
  provider_id: string;
  pickup_location: string;
  destination: string;
  price_per_seat: number | string;
  currency: 'ZMW';
  estimated_duration_minutes: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  provider?: Pick<TransportProvider, 'user_id' | 'display_name' | 'provider_type' | 'status'> | null;
}

export interface TransportTrip {
  id: string;
  provider_id: string;
  vehicle_id: string;
  origin: string;
  destination: string;
  pickup_area: string;
  departure_at: string;
  arrival_at: string | null;
  price_per_seat: number | string;
  currency: 'ZMW';
  seats_total: number;
  seats_available: number;
  notes: string | null;
  status: TransportTripStatus;
  created_at: string;
  provider?: Pick<
    TransportProvider,
    'user_id' | 'display_name' | 'provider_type' | 'status' | 'payment_methods'
  > | null;
  vehicle?: TransportVehicle | null;
}

export interface TransportBookingSeat {
  id?: string;
  booking_id?: string;
  trip_id?: string;
  seat_number: number;
  status: 'available' | 'held' | 'booked' | 'cancelled' | 'expired';
  hold_expires_at: string | null;
}

export interface TransportBooking {
  id: string;
  trip_id: string;
  student_id: string;
  seats_requested: number;
  passenger_name: string | null;
  student_number: string | null;
  pickup_note: string | null;
  status: TransportBookingStatus;
  payment_status: TransportPaymentStatus;
  cancellation_reason?: string | null;
  refunds?: { id: string; status: string; amount_ngwee: number; reference: string; settled_at: string | null }[];
  payment_method: TransportPaymentMethod | null;
  payment_reference: string | null;
  amount_ngwee: number | null;
  hold_expires_at: string | null;
  paid_at: string | null;
  ticket_number: string | null;
  boarded_at: string | null;
  boarded_by: string | null;
  created_at: string;
  trip?: TransportTrip | null;
  seats?: TransportBookingSeat[];
  student?: {
    full_name: string;
    phone: string | null;
    university: string;
    avatar_url?: string | null;
  } | null;
}

export interface ProviderApplicationInput {
  providerType: TransportProviderType;
  displayName: string;
  identityNumber: string;
  driversLicenseNumber: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleColor: string;
  registrationNumber: string;
  vehicleCapacity: number;
}

export interface TransportSearchInput {
  origin?: string;
  destination?: string;
  travelDate?: string;
}

export interface TransportPaymentResult {
  status: string;
  reference?: string;
  payment_id?: string;
  amount_kwacha?: number;
  message?: string;
  sandbox?: boolean;
  settled?: boolean;
}

export interface TransportPayoutAccountResult {
  account_name: string;
  phone: string;
  operator: TransportPaymentMethod;
  verified: boolean;
}

export interface TransportTicketReference {
  bookingId: string;
  ticketNumber: string;
  version: 1;
}

const TRIP_SELECT = `
  *,
  provider:transport_providers!transport_trips_provider_id_fkey(
    user_id, display_name, provider_type, status, payment_methods
  ),
  vehicle:transport_vehicles!transport_trips_vehicle_id_fkey(*)
`;

const BOOKING_SELECT = `
  *,
  refunds:transport_refunds(id,status,amount_ngwee,reference,settled_at),
  seats:transport_booking_seats(*),
  trip:transport_trips!transport_bookings_trip_id_fkey(
    *,
    provider:transport_providers!transport_trips_provider_id_fkey(
      user_id, display_name, provider_type, status, payment_methods
    ),
    vehicle:transport_vehicles!transport_trips_vehicle_id_fkey(*)
  )
`;

export const formatTransportPrice = (amount: number | string): string =>
  `K${Number(amount).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const formatTransportNgwee = (amount: number | null): string =>
  formatTransportPrice((amount ?? 0) / 100);

const TRANSPORT_TICKET_PROTOCOL = 'unihouse:';
const TRANSPORT_TICKET_HOST = 'transport';
const TRANSPORT_TICKET_PATH = '/ticket';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const buildTransportTicketQrValue = (
  booking: Pick<TransportBooking, 'id' | 'ticket_number'>
): string => {
  if (!UUID_PATTERN.test(booking.id) || !booking.ticket_number) {
    throw new Error('A verified ticket is required before a QR code can be created.');
  }

  return `unihouse://transport/ticket?v=1&booking=${encodeURIComponent(booking.id)}&ticket=${encodeURIComponent(booking.ticket_number)}`;
};

export const parseTransportTicketQrValue = (rawValue: string): TransportTicketReference => {
  let parsed: URL;
  try {
    parsed = new URL(rawValue.trim());
  } catch {
    throw new Error('This is not a UniHouse transport ticket.');
  }

  const bookingId = parsed.searchParams.get('booking')?.trim() ?? '';
  const ticketNumber = parsed.searchParams.get('ticket')?.trim() ?? '';
  const version = parsed.searchParams.get('v');
  if (
    parsed.protocol !== TRANSPORT_TICKET_PROTOCOL
    || parsed.hostname !== TRANSPORT_TICKET_HOST
    || parsed.pathname !== TRANSPORT_TICKET_PATH
    || version !== '1'
    || !UUID_PATTERN.test(bookingId)
    || !ticketNumber
    || ticketNumber.length > 100
  ) {
    throw new Error('This is not a valid UniHouse transport ticket.');
  }

  return { bookingId, ticketNumber, version: 1 };
};

export const providerTypeLabel = (type: TransportProviderType): string => ({
  student_driver: 'Student driver',
  taxi_driver: 'Taxi driver',
  minibus_operator: 'Bus operator',
})[type];

export const getAvailableTransportTrips = async (
  filters: TransportSearchInput = {}
): Promise<TransportTrip[]> => {
  let query = supabase
    .from('transport_trips')
    .select(TRIP_SELECT)
    .eq('status', 'open')
    .gt('seats_available', 0)
    .gte('departure_at', new Date().toISOString());

  if (filters.origin?.trim()) query = query.ilike('origin', `%${filters.origin.trim()}%`);
  if (filters.destination?.trim()) query = query.ilike('destination', `%${filters.destination.trim()}%`);
  if (filters.travelDate) {
    const start = new Date(`${filters.travelDate}T00:00:00`);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    query = query.gte('departure_at', start.toISOString()).lt('departure_at', end.toISOString());
  }

  const { data, error } = await query.order('departure_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as unknown as TransportTrip[];
};

export const getVerifiedTransportProviders = async (): Promise<TransportProvider[]> => {
  const { data, error } = await supabase
    .from('transport_providers')
    .select('user_id, provider_type, display_name, status, payment_methods, verified_at, created_at, vehicles:transport_vehicles(*)')
    .eq('status', 'verified')
    .order('display_name');
  if (error) throw error;
  return (data ?? []) as unknown as TransportProvider[];
};

export const getActiveTransportRouteFares = async (): Promise<TransportRouteFare[]> => {
  const { data, error } = await supabase
    .from('transport_route_fares')
    .select(`
      *,
      provider:transport_providers!transport_route_fares_provider_id_fkey(
        user_id, display_name, provider_type, status
      )
    `)
    .eq('is_active', true)
    .order('pickup_location')
    .order('destination');
  if (error) throw error;
  return (data ?? []) as unknown as TransportRouteFare[];
};

export const getProviderTransportRouteFares = async (
  providerId: string
): Promise<TransportRouteFare[]> => {
  const { data, error } = await supabase
    .from('transport_route_fares')
    .select('*')
    .eq('provider_id', providerId)
    .order('is_active', { ascending: false })
    .order('pickup_location');
  if (error) throw error;
  return (data ?? []) as unknown as TransportRouteFare[];
};

export const createTransportRouteFare = async (params: {
  providerId: string;
  pickupLocation: string;
  destination: string;
  pricePerSeat: number;
  estimatedDurationMinutes?: number | null;
}): Promise<TransportRouteFare> => {
  const { data, error } = await supabase
    .from('transport_route_fares')
    .insert({
      provider_id: params.providerId,
      pickup_location: params.pickupLocation.trim(),
      destination: params.destination.trim(),
      price_per_seat: params.pricePerSeat,
      estimated_duration_minutes: params.estimatedDurationMinutes ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as unknown as TransportRouteFare;
};

export const updateTransportRouteFare = async (params: {
  id: string;
  pickupLocation: string;
  destination: string;
  pricePerSeat: number;
  estimatedDurationMinutes?: number | null;
  isActive: boolean;
}): Promise<TransportRouteFare> => {
  const { data, error } = await supabase
    .from('transport_route_fares')
    .update({
      pickup_location: params.pickupLocation.trim(),
      destination: params.destination.trim(),
      price_per_seat: params.pricePerSeat,
      estimated_duration_minutes: params.estimatedDurationMinutes ?? null,
      is_active: params.isActive,
    })
    .eq('id', params.id)
    .select('*')
    .single();
  if (error) throw error;
  return data as unknown as TransportRouteFare;
};

export const deleteTransportRouteFare = async (fareId: string): Promise<void> => {
  const { error } = await supabase.from('transport_route_fares').delete().eq('id', fareId);
  if (error) throw error;
};

export const getTransportTrip = async (tripId: string): Promise<TransportTrip> => {
  const { data, error } = await supabase
    .from('transport_trips')
    .select(TRIP_SELECT)
    .eq('id', tripId)
    .single();
  if (error) throw error;
  return data as unknown as TransportTrip;
};

export const getTransportProvider = async (userId: string): Promise<TransportProvider | null> => {
  const { data, error } = await supabase
    .from('transport_providers')
    .select(`*, verification:transport_provider_verifications(*), vehicles:transport_vehicles(*)`)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as TransportProvider) ?? null;
};

export const submitTransportProviderApplication = async (
  input: ProviderApplicationInput
): Promise<string> => {
  const { data, error } = await supabase.rpc('submit_transport_provider_application', {
    p_provider_type: input.providerType,
    p_display_name: input.displayName,
    p_identity_number: input.identityNumber,
    p_drivers_license_number: input.driversLicenseNumber,
    p_vehicle_make: input.vehicleMake,
    p_vehicle_model: input.vehicleModel,
    p_vehicle_color: input.vehicleColor,
    p_registration_number: input.registrationNumber,
    p_vehicle_capacity: input.vehicleCapacity,
  });
  if (error) throw error;
  return data as string;
};

export const createTransportTrip = async (params: {
  providerId: string;
  vehicleId: string;
  origin: string;
  destination: string;
  pickupArea: string;
  departureAt: string;
  arrivalAt: string;
  pricePerSeat: number;
  seatsTotal: number;
  notes?: string;
}): Promise<TransportTrip> => {
  const { data, error } = await supabase
    .from('transport_trips')
    .insert({
      provider_id: params.providerId,
      vehicle_id: params.vehicleId,
      origin: params.origin.trim(),
      destination: params.destination.trim(),
      pickup_area: params.pickupArea.trim(),
      departure_at: params.departureAt,
      arrival_at: params.arrivalAt,
      price_per_seat: params.pricePerSeat,
      seats_total: params.seatsTotal,
      seats_available: params.seatsTotal,
      notes: params.notes?.trim() || null,
      status: 'open',
    })
    .select(TRIP_SELECT)
    .single();
  if (error) throw error;
  return data as unknown as TransportTrip;
};

export const getProviderTransportTrips = async (providerId: string): Promise<TransportTrip[]> => {
  const { data, error } = await supabase
    .from('transport_trips')
    .select(TRIP_SELECT)
    .eq('provider_id', providerId)
    .order('departure_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as TransportTrip[];
};

export const cancelTransportTrip = async (tripId: string): Promise<void> => {
  await invokeTransportPayment({ action: 'cancel_transport', trip_id: tripId });
};

export interface TransportPayoutSummary {
  id: string; booking_id: string; amount_ngwee: number;
  status: 'pending' | 'processing' | 'settled' | 'failed' | 'cancelled';
  reference: string; failure_reason: string | null;
}

export const getTransportPayouts = async (providerId: string): Promise<TransportPayoutSummary[]> => {
  const { data, error } = await supabase.from('transport_payouts')
    .select('id,booking_id,amount_ngwee,status,reference,failure_reason').eq('provider_id', providerId);
  if (error) throw error;
  return data ?? [];
};

export const checkTransportSettlements = async (): Promise<{ message: string; paused?: boolean }> =>
  invokeTransportPayment({ action: 'process_transport_settlements' });

export const getTransportSeatMap = async (tripId: string): Promise<TransportBookingSeat[]> => {
  const { data, error } = await supabase.rpc('get_transport_seat_map', { p_trip_id: tripId });
  if (error) throw error;
  return ((data ?? []) as any[]).map((seat) => ({
    seat_number: Number(seat.seat_number),
    status: seat.seat_status,
    hold_expires_at: seat.hold_expires_at,
  }));
};

export const holdTransportSeats = async (params: {
  tripId: string;
  seatNumbers: number[];
  passengerName: string;
  studentNumber: string;
  paymentMethod: TransportPaymentMethod;
}): Promise<TransportBooking> => {
  const { data, error } = await supabase.rpc('hold_transport_seats', {
    p_trip_id: params.tripId,
    p_seat_numbers: params.seatNumbers,
    p_passenger_name: params.passengerName.trim(),
    p_student_number: params.studentNumber.trim(),
    p_payment_method: params.paymentMethod,
  });
  if (error) throw error;
  return data as TransportBooking;
};

const invokeTransportPayment = async <T = TransportPaymentResult>(body: Record<string, unknown>): Promise<T> => {
  const { data, error } = await supabase.functions.invoke('bila-payments', { body });
  if (error) {
    const response = (error as any)?.context;
    try {
      const detail = typeof response?.json === 'function' ? await response.json() : null;
      if (detail?.error) throw new Error(detail.error);
    } catch (parsed: any) {
      if (parsed?.message) throw parsed;
    }
    throw new Error(response?.status === 404
      ? 'The transport payment service has not been deployed yet.'
      : error.message || 'Could not contact the payment service.');
  }
  if ((data as any)?.error) throw new Error((data as any).error);
  return data as T;
};

export const configureTransportPayoutAccount = async (params: {
  phone: string;
  operator: TransportPaymentMethod;
}): Promise<TransportPayoutAccountResult> => invokeTransportPayment<TransportPayoutAccountResult>({
  action: 'configure_transport_payout',
  phone: params.phone,
  operator: params.operator,
});

export const initiateTransportPayment = async (params: {
  bookingId: string;
  msisdn: string;
  network: TransportPaymentMethod;
}): Promise<TransportPaymentResult> => invokeTransportPayment({
  action: 'initiate_transport',
  booking_id: params.bookingId,
  msisdn: params.msisdn,
  network: params.network,
});

export const verifyTransportPayment = async (bookingId: string): Promise<TransportPaymentResult> =>
  invokeTransportPayment({ action: 'verify_transport', booking_id: bookingId });

export const getTransportBooking = async (bookingId: string): Promise<TransportBooking> => {
  const { data, error } = await supabase
    .from('transport_bookings')
    .select(BOOKING_SELECT)
    .eq('id', bookingId)
    .single();
  if (error) throw error;
  return data as unknown as TransportBooking;
};

export const verifyTransportTicketForProvider = async (
  qrValue: string
): Promise<TransportBooking> => {
  const reference = parseTransportTicketQrValue(qrValue);
  let booking: TransportBooking;

  try {
    // Row-level security only lets a provider read bookings for their own trips.
    booking = await getTransportBooking(reference.bookingId);
  } catch (error: any) {
    if (error?.code === 'PGRST116') {
      throw new Error('This ticket is not for one of your trips or no longer exists.');
    }
    throw error;
  }

  if (!booking.ticket_number || booking.ticket_number !== reference.ticketNumber) {
    throw new Error('The ticket number does not match the booking in UniHouse.');
  }
  if (booking.status !== 'confirmed' || booking.payment_status !== 'paid') {
    throw new Error('This booking has not been confirmed as paid.');
  }
  if (!booking.trip) {
    throw new Error('The trip attached to this ticket could not be verified.');
  }

  return booking;
};

export const getMyTransportBookings = async (studentId: string): Promise<TransportBooking[]> => {
  const { data, error } = await supabase
    .from('transport_bookings')
    .select(BOOKING_SELECT)
    .eq('student_id', studentId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as TransportBooking[];
};

export const getBookingsForProvider = async (providerId: string): Promise<TransportBooking[]> => {
  const trips = await getProviderTransportTrips(providerId);
  if (!trips.length) return [];

  const { data, error } = await supabase
    .from('transport_bookings')
    .select(`
      *,
      seats:transport_booking_seats(*),
      student:users!transport_bookings_student_id_fkey(full_name, phone, university, avatar_url),
      trip:transport_trips!transport_bookings_trip_id_fkey(*)
    `)
    .in('trip_id', trips.map((trip) => trip.id))
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as TransportBooking[];
};

export const cancelTransportBooking = async (bookingId: string): Promise<void> => {
  await invokeTransportPayment({ action: 'cancel_transport', booking_id: bookingId });
};

export const confirmTransportBoarding = async (bookingId: string): Promise<string> => {
  const { data, error } = await supabase.rpc('confirm_transport_boarding', { p_booking_id: bookingId });
  if (error) throw error;
  return data as string;
};

// Kept for staff tools handling bookings created before the ticket migration.
export const updateTransportBookingStatus = async (
  booking: TransportBooking,
  status: TransportBookingStatus
): Promise<void> => {
  if (status === 'cancelled') return cancelTransportBooking(booking.id);
  throw new Error('Booking status now changes automatically after verified payment.');
};

export const getPendingTransportProviders = async (): Promise<TransportProvider[]> => {
  const { data, error } = await supabase
    .from('transport_providers')
    .select(`
      *,
      user:users!transport_providers_user_id_fkey(full_name, email, phone, university),
      verification:transport_provider_verifications(*),
      vehicles:transport_vehicles(*)
    `)
    .in('status', ['pending', 'verified', 'rejected', 'suspended'])
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as TransportProvider[];
};

export const reviewTransportProvider = async (params: {
  providerId: string;
  staffId: string;
  status: 'verified' | 'rejected' | 'suspended';
  notes?: string;
}): Promise<void> => {
  const verified = params.status === 'verified';
  const { error } = await supabase
    .from('transport_providers')
    .update({
      status: params.status,
      verification_notes: params.notes?.trim() || null,
      verified_by: verified ? params.staffId : null,
      verified_at: verified ? new Date().toISOString() : null,
    })
    .eq('user_id', params.providerId);
  if (error) throw error;

  void supabase.rpc('create_notification', {
    p_user_id: params.providerId,
    p_type: 'booking',
    p_title: `Transport application ${params.status}`,
    p_message: verified
      ? 'You are verified and can now publish transport trips.'
      : `Your transport provider application was ${params.status}.`,
    p_data: { module: 'transport', audience: 'provider', provider_status: params.status },
  });
};
