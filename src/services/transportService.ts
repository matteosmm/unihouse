import { supabase } from '../config/supabase';

export type TransportProviderType = 'student_driver' | 'taxi_driver' | 'minibus_operator';
export type TransportProviderStatus = 'pending' | 'verified' | 'rejected' | 'suspended';
export type TransportTripStatus = 'open' | 'full' | 'in_progress' | 'completed' | 'cancelled';
export type TransportBookingStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'completed';

export interface TransportProvider {
  user_id: string;
  provider_type: TransportProviderType;
  display_name: string;
  status: TransportProviderStatus;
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

export interface TransportTrip {
  id: string;
  provider_id: string;
  vehicle_id: string;
  origin: string;
  destination: string;
  pickup_area: string;
  departure_at: string;
  price_per_seat: number | string;
  currency: 'ZMW';
  seats_total: number;
  seats_available: number;
  notes: string | null;
  status: TransportTripStatus;
  created_at: string;
  provider?: Pick<TransportProvider, 'user_id' | 'display_name' | 'provider_type' | 'status'> | null;
  vehicle?: TransportVehicle | null;
}

export interface TransportBooking {
  id: string;
  trip_id: string;
  student_id: string;
  seats_requested: number;
  pickup_note: string | null;
  status: TransportBookingStatus;
  created_at: string;
  trip?: TransportTrip | null;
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

const TRIP_SELECT = `
  *,
  provider:transport_providers!transport_trips_provider_id_fkey(
    user_id, display_name, provider_type, status
  ),
  vehicle:transport_vehicles!transport_trips_vehicle_id_fkey(*)
`;

export const formatTransportPrice = (amount: number | string): string =>
  `K${Number(amount).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const providerTypeLabel = (type: TransportProviderType): string => ({
  student_driver: 'Student driver',
  taxi_driver: 'Taxi driver',
  minibus_operator: 'Minibus operator',
})[type];

export const getAvailableTransportTrips = async (): Promise<TransportTrip[]> => {
  const { data, error } = await supabase
    .from('transport_trips')
    .select(TRIP_SELECT)
    .in('status', ['open', 'full'])
    .gte('departure_at', new Date().toISOString())
    .order('departure_at', { ascending: true });

  if (error) throw error;
  return (data ?? []) as unknown as TransportTrip[];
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
    .select(`
      *,
      verification:transport_provider_verifications(*),
      vehicles:transport_vehicles(*)
    `)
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
  const { error } = await supabase
    .from('transport_trips')
    .update({ status: 'cancelled' })
    .eq('id', tripId);
  if (error) throw error;
};

export const requestTransportBooking = async (params: {
  trip: TransportTrip;
  studentId: string;
  seatsRequested: number;
  pickupNote?: string;
}): Promise<TransportBooking> => {
  const { data, error } = await supabase
    .from('transport_bookings')
    .insert({
      trip_id: params.trip.id,
      student_id: params.studentId,
      seats_requested: params.seatsRequested,
      pickup_note: params.pickupNote?.trim() || null,
      status: 'pending',
    })
    .select()
    .single();

  if (error) throw error;

  void supabase.rpc('create_notification', {
    p_user_id: params.trip.provider_id,
    p_type: 'booking',
    p_title: 'New transport request',
    p_message: `${params.seatsRequested} seat${params.seatsRequested === 1 ? '' : 's'} requested for ${params.trip.origin} to ${params.trip.destination}.`,
    p_data: { module: 'transport', audience: 'provider', booking_id: data.id, trip_id: params.trip.id },
  });

  return data as TransportBooking;
};

export const getMyTransportBookings = async (studentId: string): Promise<TransportBooking[]> => {
  const { data, error } = await supabase
    .from('transport_bookings')
    .select(`
      *,
      trip:transport_trips!transport_bookings_trip_id_fkey(
        *,
        provider:transport_providers!transport_trips_provider_id_fkey(
          user_id, display_name, provider_type, status
        ),
        vehicle:transport_vehicles!transport_trips_vehicle_id_fkey(*)
      )
    `)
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
      student:users!transport_bookings_student_id_fkey(full_name, phone, university, avatar_url),
      trip:transport_trips!transport_bookings_trip_id_fkey(*)
    `)
    .in('trip_id', trips.map((trip) => trip.id))
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as unknown as TransportBooking[];
};

export const updateTransportBookingStatus = async (
  booking: TransportBooking,
  status: TransportBookingStatus
): Promise<void> => {
  const { error } = await supabase
    .from('transport_bookings')
    .update({ status })
    .eq('id', booking.id);
  if (error) throw error;

  if (status === 'confirmed' || status === 'declined' || status === 'cancelled') {
    void supabase.rpc('create_notification', {
      p_user_id: booking.student_id,
      p_type: 'booking',
      p_title: `Transport request ${status}`,
      p_message: `Your transport booking has been ${status}.`,
      p_data: { module: 'transport', audience: 'student', booking_id: booking.id, trip_id: booking.trip_id },
    });
  }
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
