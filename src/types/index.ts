export type UserRole = 'student' | 'admin' | 'agent' | 'minister' | 'transport_provider';

export type ComplaintStatus = 'open' | 'in_progress' | 'resolved' | 'closed';
export type ComplaintCategory =
  | 'housing'
  | 'agent'
  | 'payment'
  | 'safety'
  | 'harassment'
  | 'other';
export type ComplaintPriority = 'low' | 'normal' | 'high';

export interface Complaint {
  id: string;
  student_id: string;
  student?: Pick<User, 'id' | 'full_name' | 'email' | 'avatar_url' | 'university' | 'phone'>;
  subject: string;
  description: string;
  category: ComplaintCategory;
  images: string[];
  status: ComplaintStatus;
  priority: ComplaintPriority;
  assigned_to?: string | null;
  created_at: string;
  updated_at: string;
  responses?: ComplaintResponse[];
  response_count?: number;
}

export interface ComplaintResponse {
  id: string;
  complaint_id: string;
  sender_id: string;
  sender?: Pick<User, 'id' | 'full_name' | 'avatar_url' | 'role'>;
  message: string;
  created_at: string;
}

export interface User {
  id: string;
  email: string;
  role: UserRole;
  full_name: string;
  university: string;
  phone?: string;
  avatar_url?: string;
  can_upload_marketplace: boolean;
  marketplace_permission_requested: boolean;
  marketplace_approved_by?: string;
  marketplace_approved_at?: string;
  push_token?: string | null;
  has_seen_welcome?: boolean;
  agent_trial_ends_at?: string | null;
  agent_subscription_status?: 'trial' | 'active' | 'past_due' | 'inactive' | null;
  agent_subscription_plan?: 'weekly' | 'monthly' | null;
  agent_subscription_renew_at?: string | null;
  average_rating?: number;
  total_ratings?: number;
  is_active?: boolean;
  created_at: string;
}

export interface SellerRatingReply {
  id: string;
  rating_id: string;
  commenter_id: string;
  comment: string;
  created_at: string;
  commenter?: Pick<User, 'full_name' | 'avatar_url'>;
}

export interface SellerRating {
  id: string;
  seller_id: string;
  buyer_id: string;
  marketplace_item_id?: string | null;
  rating: number;
  comment?: string | null;
  created_at: string;
  updated_at?: string;
  buyer?: Pick<User, 'full_name' | 'avatar_url'>;
  replies?: SellerRatingReply[];
}

export interface AgentSubscriptionPlan {
  plan: 'weekly' | 'monthly';
  amount: number;
  currency: string;
  duration_days: number;
  description?: string | null;
  created_at?: string;
}

export interface AgentSubscriptionInvoice {
  id: string;
  agent_id: string;
  plan: 'weekly' | 'monthly';
  amount: number;
  currency: string;
  period_start: string;
  period_end: string;
  due_at: string;
  status: 'due' | 'paid' | 'forgiven' | 'void' | 'cancelled';
  paid_at?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgentSubscriptionPayment {
  id: string;
  agent_id: string;
  invoice_id?: string | null;
  plan?: 'weekly' | 'monthly' | null;
  amount: number;
  currency: string;
  status: 'pending' | 'verified' | 'rejected';
  proof_url?: string | null;
  reference?: string | null;
  notes?: string | null;
  submitted_at: string;
  verified_at?: string | null;
  verified_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgentStudentPayment {
  booking_id: string;
  listing_id: string;
  listing_title?: string | null;
  reservation_fee: number;
  payment_method?: string | null;
  paid_at?: string | null;
  student_name?: string | null;
  student_phone?: string | null;
}

export interface LandlordContact {
  id: string;
  name: string;
  phone_numbers: string[];
  email?: string;
  location?: string;
  property_count: number;
  notes?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface AgentStudentPayment {
  booking_id: string;
  listing_id: string;
  listing_title?: string | null;
  reservation_fee: number;
  payment_method?: string | null;
  paid_at?: string | null;
  student_name?: string | null;
  student_phone?: string | null;
}

export interface Listing {
  id: string;
  title: string;
  description: string;
  price: number;
  location: string;
  type: 'apartment' | 'room' | 'house' | 'bed_space' | 'squatting_space';
  amenities: string[];
  images: string[];
  phone_numbers: string[];
  available: boolean;
  bedrooms: number;
  bathrooms: number;
  total_rooms: number;
  available_rooms: number;
  owner_id: string;
  created_at: string;
  university_proximity: string;
  latitude?: number | null;
  longitude?: number | null;
  /** Reverse-geocoded address for the pin. Display only - routing uses the coords. */
  pinned_address?: string | null;
  landlord_phone?: string | null;
  occupancy_status?: 'available' | 'booked' | 'occupied';
  occupied_until?: string | null;
  booked_at?: string | null;
}

export type OccupancyStatus = 'available' | 'booked' | 'occupied';

export interface MarketplaceItem {
  id: string;
  title: string;
  description: string;
  price: number;
  category: 'electronics' | 'books' | 'furniture' | 'clothing' | 'food' | 'other';
  images: string[];
  condition: 'new' | 'like-new' | 'good' | 'fair';
  seller_id: string;
  seller?: User;
  sold: boolean;
  sold_at?: string | null;
  negotiable?: boolean;
  delivery_available?: boolean;
  location?: string | null;
  views_count?: number;
  favorites_count?: number;
  comment_count?: number;
  like_count?: number;
  share_count?: number;
  pending_approval: boolean;
  approved_by?: string;
  approved_at?: string;
  payment_required: boolean;
  payment_status: 'unpaid' | 'paid' | 'verified';
  payment_reference?: string;
  payment_amount: number;
  payment_screenshot?: string;
  payment_verified_at?: string;
  created_at: string;
  updated_at?: string;
}

export interface Booking {
  id: string;
  listing_id: string;
  listing?: Listing;
  student_id: string;
  student?: User;
  start_date: string;
  end_date: string;
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed';
  total_price: number;
  notes?: string;
  payment_status: 'unpaid' | 'paid' | 'expired';
  payment_reference?: string;
  payment_method?: 'mtn_money' | 'airtel_money' | 'screenshot';
  payment_screenshot?: string;
  screenshot_verified: boolean;
  reservation_fee: number;
  payment_deadline: string;
  paid_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Chat {
  id: string;
  marketplace_item_id?: string | null;
  listing_id?: string | null;
  marketplace_item?: MarketplaceItem;
  listing?: Listing;
  buyer_id: string;
  buyer?: User;
  seller_id: string;
  seller?: User;
  last_message?: string;
  last_message_at: string;
  last_message_sender_id?: string;
  last_message_read?: boolean;
  last_message_delivered?: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  chat_id: string;
  sender_id: string;
  sender?: User;
  message: string;
  image_url?: string;
  delivered: boolean;
  read: boolean;
  created_at: string;
}

export interface HomeAd {
  id: string;
  user_id: string;
  user?: User;
  title: string;
  description?: string;
  media_url: string;
  media_type: 'image' | 'video';
  link_url?: string;
  status: 'pending' | 'approved' | 'rejected';
  payment_status: 'unpaid' | 'paid' | 'verified';
  payment_reference?: string;
  payment_screenshot?: string;
  payment_amount: number;
  views: number;
  clicks: number;
  admin_notes?: string;
  approved_by?: string;
  approved_at?: string;
  expires_at?: string;
  created_at: string;
  updated_at: string;
}

export interface PaymentScreenshot {
  id: string;
  user_id: string;
  user?: User;
  reference_type: 'booking' | 'marketplace' | 'home_ad';
  reference_id: string;
  amount: number;
  screenshot_url: string;
  payment_method?: string;
  transaction_id?: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_notes?: string;
  verified_by?: string;
  verified_at?: string;
  created_at: string;
  updated_at: string;
}

export interface Analytics {
  total_listings: number;
  total_bookings: number;
  total_revenue: number;
  active_students: number;
  marketplace_items: number;
  pending_requests: number;
  unread_messages?: number;
  monthly_bookings: { month: string; count: number }[];
  university_distribution: { university: string; count: number }[];
}
