import { supabase } from '../config/supabase';

export type AnalyticsRangeDays = 7 | 30 | 90;

export interface TrendPoint {
  dateKey: string;
  label: string;
  users: number;
  listings: number;
  bookings: number;
  revenue: number;
}

export interface DistributionPoint {
  label: string;
  value: number;
  color: string;
}

export interface AdminAnalyticsData {
  totals: {
    users: number;
    listings: number;
    bookings: number;
    revenue: number;
  };
  trend: TrendPoint[];
  bookingStatus: DistributionPoint[];
  listingTypes: DistributionPoint[];
  universityDistribution: DistributionPoint[];
}

const typeColors: Record<string, string> = {
  apartment: '#0EA5E9',
  room: '#22C55E',
  house: '#F97316',
  bed_space: '#8B5CF6',
  squatting_space: '#64748B',
  other: '#94A3B8',
};

const universityColors: string[] = ['#0EA5E9', '#14B8A6', '#22C55E', '#6366F1', '#F59E0B', '#F97316', '#A855F7'];

const statusColors: Record<string, string> = {
  paid: '#22C55E',
  pending: '#F59E0B',
  cancelled: '#EF4444',
};

const toDateKey = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const makeDateBuckets = (rangeDays: AnalyticsRangeDays) => {
  const buckets: TrendPoint[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let offset = rangeDays - 1; offset >= 0; offset -= 1) {
    const date = new Date(today);
    date.setDate(today.getDate() - offset);
    buckets.push({
      dateKey: toDateKey(date),
      label: `${date.getMonth() + 1}/${date.getDate()}`,
      users: 0,
      listings: 0,
      bookings: 0,
      revenue: 0,
    });
  }

  return buckets;
};

export const fetchAdminAnalyticsData = async (
  rangeDays: AnalyticsRangeDays = 30
): Promise<AdminAnalyticsData> => {
  const trend = makeDateBuckets(rangeDays);
  const bucketMap = new Map(trend.map((point) => [point.dateKey, point]));

  const startDate = new Date();
  startDate.setHours(0, 0, 0, 0);
  startDate.setDate(startDate.getDate() - (rangeDays - 1));
  const startIso = startDate.toISOString();

  const [
    usersTrendRes,
    listingsTrendRes,
    bookingsTrendRes,
    bookingStatusRes,
    listingDistributionRes,
    totalUsersRes,
    totalListingsRes,
    totalBookingsRes,
    paidBookingsRes,
  ] = await Promise.all([
    supabase
      .from('users')
      .select('created_at')
      .eq('role', 'student')
      .gte('created_at', startIso),
    supabase
      .from('listings')
      .select('created_at')
      .gte('created_at', startIso),
    supabase
      .from('bookings')
      .select('created_at, reservation_fee, payment_status, status')
      .gte('created_at', startIso),
    supabase
      .from('bookings')
      .select('status')
      .gte('created_at', startIso),
    supabase
      .from('listings')
      .select('type, university_proximity')
      .eq('available', true),
    supabase
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('role', 'student'),
    supabase
      .from('listings')
      .select('*', { count: 'exact', head: true }),
    supabase
      .from('bookings')
      .select('*', { count: 'exact', head: true }),
    supabase
      .from('bookings')
      .select('reservation_fee')
      .eq('payment_status', 'paid'),
  ]);

  if (usersTrendRes.error) throw usersTrendRes.error;
  if (listingsTrendRes.error) throw listingsTrendRes.error;
  if (bookingsTrendRes.error) throw bookingsTrendRes.error;
  if (bookingStatusRes.error) throw bookingStatusRes.error;
  if (listingDistributionRes.error) throw listingDistributionRes.error;
  if (totalUsersRes.error) throw totalUsersRes.error;
  if (totalListingsRes.error) throw totalListingsRes.error;
  if (totalBookingsRes.error) throw totalBookingsRes.error;
  if (paidBookingsRes.error) throw paidBookingsRes.error;

  (usersTrendRes.data || []).forEach((item) => {
    const key = toDateKey(new Date(item.created_at));
    const bucket = bucketMap.get(key);
    if (bucket) bucket.users += 1;
  });

  (listingsTrendRes.data || []).forEach((item) => {
    const key = toDateKey(new Date(item.created_at));
    const bucket = bucketMap.get(key);
    if (bucket) bucket.listings += 1;
  });

  (bookingsTrendRes.data || []).forEach((item) => {
    const key = toDateKey(new Date(item.created_at));
    const bucket = bucketMap.get(key);
    if (!bucket) return;

    bucket.bookings += 1;
    if (item.payment_status === 'paid') {
      bucket.revenue += Number(item.reservation_fee || 0);
    }
  });

  const bookingStatusCounts: Record<string, number> = { paid: 0, pending: 0, cancelled: 0 };
  (bookingStatusRes.data || []).forEach((item) => {
    const status = item.status || 'pending';
    if (bookingStatusCounts[status] !== undefined) {
      bookingStatusCounts[status] += 1;
    }
  });

  const bookingStatus: DistributionPoint[] = [
    { label: 'Paid', value: bookingStatusCounts.paid, color: statusColors.paid },
    { label: 'Pending', value: bookingStatusCounts.pending, color: statusColors.pending },
    { label: 'Cancelled', value: bookingStatusCounts.cancelled, color: statusColors.cancelled },
  ];

  const typeCounts: Record<string, number> = {};
  const universityCounts: Record<string, number> = {};
  (listingDistributionRes.data || []).forEach((item) => {
    const typeKey = item.type || 'other';
    const uniKey = item.university_proximity || 'Unknown';
    typeCounts[typeKey] = (typeCounts[typeKey] || 0) + 1;
    universityCounts[uniKey] = (universityCounts[uniKey] || 0) + 1;
  });

  const listingTypes: DistributionPoint[] = Object.entries(typeCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value]) => ({
      label: label.replace(/_/g, ' '),
      value,
      color: typeColors[label] || typeColors.other,
    }));

  const universityDistribution: DistributionPoint[] = Object.entries(universityCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value], index) => ({
      label,
      value,
      color: universityColors[index % universityColors.length],
    }));

  const totalRevenue = (paidBookingsRes.data || []).reduce(
    (sum, booking) => sum + Number(booking.reservation_fee || 0),
    0
  );

  return {
    totals: {
      users: totalUsersRes.count || 0,
      listings: totalListingsRes.count || 0,
      bookings: totalBookingsRes.count || 0,
      revenue: totalRevenue,
    },
    trend,
    bookingStatus,
    listingTypes,
    universityDistribution,
  };
};
