# UniHouse Website Development Specification

## Overview

**UniHouse** is a student housing platform for Zambian universities connecting students with landlords/agents for accommodation. It also includes a marketplace for student items, messaging system, and advertising platform.

**Backend**: Supabase (PostgreSQL, Auth, Storage, Realtime)  
**Target Region**: Zambia  
**Payment Methods**: MTN Money, Airtel Money, Screenshot Verification

---

## 1. User Authentication & Profiles

### 1.1 User Roles

| Role | Description | Capabilities |
|------|-------------|--------------|
| **Student** | Primary users | Browse listings, book accommodations, use marketplace, chat |
| **Agent** | Property owners/managers | List properties, manage bookings, receive payments |
| **Admin** | Platform administrators | Full system access, approvals, support |

### 1.2 Authentication Features

- [x] Email/password registration
- [x] Email confirmation required
- [x] Password strength validation (min 8 chars, uppercase, lowercase, number)
- [x] Rate limiting on registration (3 attempts per 5 minutes)
- [x] Remember me / persistent sessions
- [x] Auto-login with stored sessions
- [x] Password reset via email
- [x] Logout functionality

### 1.3 User Profile Fields

```
- id: UUID (primary key)
- email: string (unique)
- role: 'student' | 'admin' | 'agent'
- full_name: string
- university: string (university code)
- phone: string (optional)
- avatar_url: string (optional)
- can_upload_marketplace: boolean
- marketplace_permission_requested: boolean
- push_token: string
- has_seen_welcome: boolean
- created_at: timestamp
```

### 1.4 Agent-Specific Fields

```
- agent_trial_ends_at: timestamp
- agent_subscription_status: 'trial' | 'active' | 'past_due' | 'inactive'
- agent_subscription_plan: 'weekly' | 'monthly'
```

### 1.5 Seller Rating Fields

```
- seller_rating_average: decimal(3,2)
- seller_rating_count: integer
```

### 1.6 Supported Universities

| Code | University Name |
|------|-----------------|
| CBU | Copperbelt University |
| CBU_MED | CBU School of Medicine |
| NORTHRISE | Northrise University |
| MUKUBA | Mukuba University |
| UNZA | University of Zambia |
| ZOU | Zambian Open University |
| CAVENDISH | Cavendish University |
| UNILUS | University of Lusaka |
| APEX | Lusaka Apex Medical University |
| ZCAS | ZCAS University |

### 1.7 Agent Verification System

Agents must submit verification before accessing platform:

```
Table: agent_verification_requests
- id: UUID
- user_id: UUID
- portal_username: string
- portal_password: string (encrypted)
- status: 'pending' | 'approved' | 'rejected'
- rejection_reason: text
- reviewed_by: UUID
- reviewed_at: timestamp
- created_at: timestamp
```

---

## 2. Property Listings

### 2.1 Listing Types

| Type | Description |
|------|-------------|
| `apartment` | Full apartment rental |
| `room` | Individual room rental |
| `house` | Full house rental |
| `bed_space` | Shared room, individual bed |
| `squatting_space` | Temporary/budget accommodation |

### 2.2 Listing Fields

```
Table: listings
- id: UUID
- title: string
- description: text
- price: decimal (monthly rent in ZMW)
- location: string
- type: 'apartment' | 'room' | 'house' | 'bed_space' | 'squatting_space'
- amenities: string[] (array)
- images: string[] (URLs from storage)
- phone_numbers: string[] (array)
- available: boolean
- bedrooms: integer
- bathrooms: integer
- total_rooms: integer
- available_rooms: integer
- owner_id: UUID (foreign key to users)
- university_proximity: string
- created_at: timestamp
- updated_at: timestamp
```

### 2.3 Amenities Options

- WiFi
- Parking
- Security
- Water (24/7)
- Electricity (prepaid/postpaid)
- Kitchen
- Bathroom (shared/private)
- Furnished
- Air Conditioning
- Laundry
- Study Area
- Generator Backup

### 2.4 Listing Features

- [x] Multi-image upload (up to 10 images)
- [x] Multiple phone numbers per listing
- [x] University proximity tagging
- [x] Room availability tracking
- [x] Availability toggle (on/off)
- [x] Edit listing
- [x] Delete listing
- [x] View count tracking

### 2.5 Search & Filtering

- [x] Text search (title, description, location)
- [x] Filter by property type
- [x] Filter by price range (min/max)
- [x] Filter by location
- [x] Sort by: newest, price low-high, price high-low
- [x] Rate limiting (30 searches per minute)

### 2.6 Storage

**Bucket**: `listing-images`  
**Access**: Public  
**Formats**: JPEG, PNG, GIF, WebP

---

## 3. Booking System

### 3.1 Booking Fields

```
Table: bookings
- id: UUID
- listing_id: UUID
- student_id: UUID
- start_date: date (reporting date)
- end_date: date (optional)
- status: 'pending' | 'confirmed' | 'cancelled' | 'completed'
- total_price: decimal
- notes: text
- payment_status: 'unpaid' | 'paid' | 'expired'
- payment_reference: string
- payment_method: 'mtn_money' | 'airtel_money' | 'screenshot'
- payment_screenshot: string (URL)
- screenshot_verified: boolean
- reservation_fee: decimal (default: 250 ZMW)
- payment_deadline: timestamp (3 days from booking)
- paid_at: timestamp
- created_at: timestamp
```

### 3.2 Booking Flow

```
1. Student views listing
2. Student clicks "Book Now"
3. Student selects reporting date
4. System creates booking (status: 'pending')
5. Room availability is decremented
6. 3-day payment deadline is set
7. Student receives payment instructions
8. Student pays reservation fee
9. Student uploads payment proof
10. Admin verifies payment
11. Booking status changes to 'confirmed'
12. Both parties notified
```

### 3.3 Booking Statuses

| Status | Description |
|--------|-------------|
| `pending` | Awaiting payment |
| `confirmed` | Payment verified, booking active |
| `cancelled` | Cancelled by student or expired |
| `completed` | Stay completed |

### 3.4 Payment Deadline Logic

- Deadline: 3 days from booking creation
- If payment not received: booking auto-cancelled
- Room availability restored on cancellation

---

## 4. Payment System

### 4.1 Payment Methods

| Method | Description |
|--------|-------------|
| `mtn_money` | MTN Mobile Money |
| `airtel_money` | Airtel Money |
| `screenshot` | Manual screenshot verification |

### 4.2 Payment Records

```
Table: payment_records
- id: UUID
- user_id: UUID
- booking_id: UUID (optional)
- advertising_application_id: UUID (optional)
- amount: decimal
- payment_type: string
- payment_method: string
- payment_phone: string
- payment_proof_url: string
- status: 'pending' | 'approved' | 'rejected'
- approved_by: UUID
- approved_at: timestamp
- rejection_reason: text
- created_at: timestamp
```

### 4.3 Payment Screenshots

```
Table: payment_screenshots
- id: UUID
- user_id: UUID
- reference_type: 'booking' | 'marketplace' | 'home_ad' | 'advertising'
- reference_id: UUID
- amount: decimal
- screenshot_url: string
- payment_method: string
- transaction_id: string
- status: 'pending' | 'approved' | 'rejected'
- admin_notes: text
- verified_by: UUID
- verified_at: timestamp
- created_at: timestamp
```

### 4.4 Agent Paywall Settings

```
Table: agent_paywall_settings
- agent_id: UUID (primary key)
- payment_phone: string
- reservation_fee: decimal (default: 250)
- instructions: text
- accepted_methods: string[] ('mtn_money', 'airtel_money')
- created_at: timestamp
- updated_at: timestamp
```

### 4.5 Storage

**Buckets**: 
- `payment-proofs` - Payment verification images
- `payment-screenshots` - Screenshot uploads

---

## 5. Messaging / Chat System

### 5.1 Chat Structure

```
Table: chats
- id: UUID
- marketplace_item_id: UUID (optional)
- listing_id: UUID (optional)
- buyer_id: UUID
- seller_id: UUID
- last_message: text
- last_message_at: timestamp
- last_message_sender_id: UUID
- last_message_read: boolean
- last_message_delivered: boolean
- created_at: timestamp
```

### 5.2 Messages

```
Table: chat_messages
- id: UUID
- chat_id: UUID
- sender_id: UUID
- message: text
- image_url: string (optional)
- delivered: boolean
- read: boolean
- created_at: timestamp
```

### 5.3 Chat Features

- [x] 1-on-1 messaging
- [x] Linked to marketplace items or listings
- [x] Image sharing in chat
- [x] Read receipts (double tick)
- [x] Delivered receipts (single tick)
- [x] Real-time updates (Supabase Realtime)
- [x] Message sanitization (XSS prevention)
- [x] Message length limit (10,000 characters)
- [x] Typing indicators
- [x] Unread count badge

### 5.4 Favorite Chats

```
Table: favorite_chats
- id: UUID
- user_id: UUID
- chat_id: UUID
- created_at: timestamp
UNIQUE(user_id, chat_id)
```

### 5.5 Storage

**Bucket**: `chat-images`  
**Access**: Public  
**Formats**: JPEG, PNG, GIF, WebP

---

## 6. Admin Support Chat

### 6.1 Structure

```
Table: admin_messages
- id: UUID
- conversation_id: UUID (uses student's user_id)
- sender_id: UUID
- receiver_id: UUID
- message: text
- attachments: string[]
- read: boolean
- read_by: string[] (tracks which admins have read)
- read_at: timestamp
- created_at: timestamp
```

### 6.2 Features

- [x] Students initiate support conversations
- [x] Shared inbox for all admins
- [x] Any admin can respond
- [x] Read receipts per admin
- [x] Attachment support
- [x] Real-time notifications

---

## 7. Calling Features

### 7.1 Call Logs

```
Table: call_logs
- id: UUID
- chat_id: UUID
- caller_id: UUID
- receiver_id: UUID
- call_type: 'voice' | 'video'
- status: 'initiated' | 'ringing' | 'answered' | 'missed' | 'declined' | 'ended'
- started_at: timestamp
- answered_at: timestamp
- ended_at: timestamp
- duration_seconds: integer
```

### 7.2 Call Sessions (Real-time)

```
Table: call_sessions
- id: string
- caller_id: UUID
- caller_name: string
- receiver_id: UUID
- receiver_name: string
- call_type: 'voice' | 'video'
- status: 'initiating' | 'ringing' | 'active' | 'ended'
- channel_id: string
- started_at: timestamp
- answered_at: timestamp
- ended_at: timestamp
```

### 7.3 Website Implementation Options

1. **Click-to-Call**: `<a href="tel:+260XXXXXXXXX">Call</a>`
2. **WhatsApp Link**: `https://wa.me/260XXXXXXXXX`
3. **WebRTC Video**: Using ZegoCloud or Agora SDK

---

## 8. Favorites / Bookmarks

### 8.1 Structure

```
Table: favorites
- id: UUID
- user_id: UUID
- listing_id: UUID
- created_at: timestamp
UNIQUE(user_id, listing_id)
```

### 8.2 Features

- [x] Add listing to favorites
- [x] Remove from favorites
- [x] Toggle favorite status
- [x] View all favorites
- [x] Favorites count on listing
- [x] Heart icon indicator

---

## 9. Notifications System

### 9.1 Structure

```
Table: notifications
- id: UUID
- user_id: UUID
- type: string
- title: string
- message: text
- data: JSONB (additional data)
- read: boolean
- read_at: timestamp
- created_at: timestamp
```

### 9.2 Notification Types

| Type | Trigger |
|------|---------|
| `message` | New chat message |
| `approval` | Payment/application approved |
| `rejection` | Payment/application rejected |
| `review` | New rating received |
| `listing` | New listing in area |
| `marketplace` | Marketplace activity |
| `advertising` | Ad status change |
| `booking` | Booking status change |
| `system` | System announcements |
| `reminder` | Payment reminders |
| `update` | General updates |

### 9.3 Push Token Storage

```
Table: user_push_tokens
- user_id: UUID
- push_token: string
- active: boolean
- last_used_at: timestamp
- created_at: timestamp
```

### 9.4 Website Notification Features

- [x] In-app notification bell icon
- [x] Unread count badge
- [x] Notification dropdown/panel
- [x] Mark as read (single/all)
- [x] Real-time via Supabase subscription
- [ ] Browser push notifications (Web Push API)
- [ ] Email notifications (optional)

---

## 10. Marketplace

### 10.1 Structure

```
Table: marketplace_items
- id: UUID
- title: string
- description: text
- price: decimal (in ZMW)
- category: string
- images: string[]
- condition: 'new' | 'like-new' | 'good' | 'fair'
- seller_id: UUID
- sold: boolean
- pending_approval: boolean
- approved_by: UUID
- approved_at: timestamp
- payment_required: boolean
- payment_status: 'unpaid' | 'paid' | 'verified'
- payment_amount: decimal (default: 5 ZMW)
- payment_screenshot: string
- payment_verified_at: timestamp
- created_at: timestamp
```

### 10.2 Categories

| Category | Icon Suggestion |
|----------|-----------------|
| `electronics` | 📱 |
| `books` | 📚 |
| `furniture` | 🪑 |
| `clothing` | 👕 |
| `headphones` | 🎧 |
| `other` | 📦 |

### 10.3 Item Conditions

| Condition | Description |
|-----------|-------------|
| `new` | Brand new, never used |
| `like-new` | Barely used, excellent condition |
| `good` | Used but works perfectly |
| `fair` | Shows wear, fully functional |

### 10.4 Features

- [x] List items for sale
- [x] Upload multiple images
- [x] Set price and category
- [x] Edit/delete listings
- [x] Mark as sold
- [x] Search and filter
- [x] Category filtering
- [x] Contact seller via chat

### 10.5 Permission System

Students must request permission before listing:
1. Student requests marketplace permission
2. Admin reviews and approves
3. Student can now list items
4. Each item requires K5 listing fee
5. Admin approves item after payment verification

### 10.6 Seller Ratings

```
Table: seller_ratings
- id: UUID
- seller_id: UUID
- buyer_id: UUID
- marketplace_item_id: UUID
- rating: integer (1-5)
- comment: text
- created_at: timestamp
UNIQUE(seller_id, buyer_id, marketplace_item_id)
```

```
Table: seller_rating_replies
- id: UUID
- rating_id: UUID
- seller_id: UUID
- reply: text
- created_at: timestamp
```

### 10.7 Rating Display

- Star rating (1-5)
- Average rating badge
- Total review count
- Individual reviews with comments
- Seller can reply to reviews

---

## 11. Advertising System

### 11.1 Advertising Applications

```
Table: advertising_applications
- id: UUID
- student_id: UUID
- duration_weeks: integer
- amount_paid: decimal
- payment_proof_url: string
- payment_phone: string
- status: 'pending' | 'approved' | 'rejected'
- approved_by: UUID
- approved_at: timestamp
- rejection_reason: text
- start_date: date
- end_date: date
- created_at: timestamp
```

### 11.2 Advertisements

```
Table: advertisements
- id: UUID
- application_id: UUID
- student_id: UUID
- title: string
- description: text
- images: string[]
- link_url: string (optional)
- contact_info: string
- views_count: integer
- clicks_count: integer
- is_active: boolean
- start_date: date
- end_date: date
- created_at: timestamp
```

### 11.3 Home Ads (Featured Carousel)

```
Table: home_ads
- id: UUID
- user_id: UUID
- title: string
- description: text
- media_url: string
- media_type: 'image' | 'video'
- link_url: string
- status: 'pending' | 'approved' | 'rejected'
- payment_status: 'unpaid' | 'paid' | 'verified'
- payment_amount: decimal (default: 15 ZMW)
- views: integer
- clicks: integer
- expires_at: timestamp (30 days from approval)
- admin_notes: text
- approved_by: UUID
- approved_at: timestamp
- created_at: timestamp
```

### 11.4 Pricing

| Ad Type | Price | Duration |
|---------|-------|----------|
| Home Ad | K15 | 30 days |
| Marketplace Listing Fee | K5 | Until sold |
| Featured Ad (weekly) | Variable | 1-4 weeks |

### 11.5 Analytics Tracked

- Views count
- Clicks count
- CTR (Click-through rate)
- Active duration

### 11.6 Storage

**Bucket**: `advertisements`  
**Formats**: JPEG, PNG, GIF, WebP, MP4, MOV

---

## 12. Social Features

### 12.1 Comments

```
Table: comments
- id: UUID
- user_id: UUID
- target_type: 'marketplace_item' | 'listing'
- target_id: UUID
- content: text
- created_at: timestamp
```

### 12.2 Likes

```
Table: likes
- id: UUID
- user_id: UUID
- target_type: 'marketplace_item' | 'listing'
- target_id: UUID
- created_at: timestamp
UNIQUE(user_id, target_type, target_id)
```

### 12.3 Shares

```
Table: shares
- id: UUID
- user_id: UUID
- target_type: 'marketplace_item' | 'listing'
- target_id: UUID
- created_at: timestamp
```

### 12.4 Features

- [x] Like/unlike items and listings
- [x] Comment on items and listings
- [x] Share tracking
- [x] Display like count
- [x] Display comment count

---

## 13. Admin Dashboard

### 13.1 Dashboard Metrics

- Total listings (active/inactive)
- Total bookings (by status)
- Total revenue (from fees)
- Active students count
- Active agents count
- Marketplace items count
- Pending approvals count
- Unread support messages

### 13.2 Admin Capabilities

| Feature | Description |
|---------|-------------|
| **Manage Listings** | View, edit, delete any listing |
| **Manage Bookings** | View all bookings, update status |
| **Manage Students** | View users, change roles, suspend |
| **Manage Marketplace** | Approve/reject items |
| **Manage Home Ads** | Approve/reject advertisements |
| **Manage Payments** | Verify payment screenshots |
| **Post Notices** | Create system announcements |
| **Agent Verifications** | Approve/reject agent applications |
| **Support Chat** | Respond to student inquiries |
| **Phone Book** | Manage landlord contacts |
| **Test Notifications** | Send test push notifications |

### 13.3 Admin Notices

```
Table: admin_notices
- id: UUID
- admin_id: UUID
- admin_name: string
- title: string
- content: text
- priority: 'low' | 'normal' | 'high' | 'urgent'
- image_url: string (optional)
- link_url: string (optional)
- views_count: integer
- expires_at: timestamp
- created_at: timestamp
```

### 13.4 Priority Styling

| Priority | Color | Display |
|----------|-------|---------|
| `low` | Gray | Normal |
| `normal` | Blue | Normal |
| `high` | Orange | Highlighted |
| `urgent` | Red | Pinned top |

### 13.5 Landlord Phone Book

```
Table: landlord_contacts
- id: UUID
- name: string
- phone_numbers: string[]
- email: string (optional)
- location: string
- property_count: integer
- notes: text
- created_by: UUID
- created_at: timestamp
- updated_at: timestamp
```

### 13.6 Admin Settings

```
Table: admin_settings
- setting_key: string (primary key)
- setting_value: JSONB
- updated_at: timestamp
```

---

## 14. Agent Features

### 14.1 Agent Subscription System

```
Table: agent_subscription_invoices
- id: UUID
- agent_id: UUID
- plan: 'weekly' | 'monthly'
- amount: decimal
- currency: string (default: 'ZMW')
- period_start: timestamp
- period_end: timestamp
- due_at: timestamp
- status: 'due' | 'paid' | 'forgiven' | 'void' | 'cancelled'
- paid_at: timestamp
- notes: text
- created_at: timestamp
```

```
Table: agent_subscription_payments
- id: UUID
- agent_id: UUID
- invoice_id: UUID
- plan: 'weekly' | 'monthly'
- amount: decimal
- currency: string
- status: 'pending' | 'verified' | 'rejected'
- proof_url: string
- reference: string
- notes: text
- submitted_at: timestamp
- verified_at: timestamp
- verified_by: UUID
```

### 14.2 Subscription Pricing

| Plan | Price | Features |
|------|-------|----------|
| Weekly | TBD | All features |
| Monthly | TBD | All features, discount |

### 14.3 Agent Dashboard Metrics

- Total listings
- Active listings
- Pending bookings
- Confirmed bookings
- Total earnings (reservation fees)
- Unread messages
- Subscription status
- Next payment due

### 14.4 Agent Screens/Pages

1. Dashboard (overview)
2. Add Listing (create new)
3. Manage Listings (edit/delete)
4. Chats (seller inbox)
5. Advertisements (promote listings)
6. Billing (subscription management)
7. Paywall Settings (payment config)
8. Support Chat (contact admin)

---

## 15. Storage Buckets Summary

| Bucket | Purpose | Access | Formats |
|--------|---------|--------|---------|
| `listing-images` | Property photos | Public | JPEG, PNG, GIF, WebP |
| `chat-images` | Chat attachments | Public | JPEG, PNG, GIF, WebP |
| `voice-messages` | Audio messages | Public | MP3, WAV, M4A |
| `payment-proofs` | Payment verification | Public | JPEG, PNG |
| `payment-screenshots` | Screenshot uploads | Public | JPEG, PNG |
| `advertisements` | Ad media | Public | JPEG, PNG, MP4, MOV |
| `avatars` | User profile pictures | Public | JPEG, PNG |

---

## 16. Real-time Features (Supabase Realtime)

### 16.1 Channels to Subscribe

```javascript
// Notifications
supabase.channel('notifications:user_id')
  .on('postgres_changes', { 
    event: 'INSERT', 
    schema: 'public', 
    table: 'notifications',
    filter: `user_id=eq.${userId}`
  }, handleNotification)
  .subscribe()

// Chat Messages
supabase.channel('messages:chat_id')
  .on('postgres_changes', {
    event: 'INSERT',
    schema: 'public',
    table: 'chat_messages',
    filter: `chat_id=eq.${chatId}`
  }, handleMessage)
  .subscribe()

// Typing Indicators
supabase.channel('typing:chat_id')
  .on('broadcast', { event: 'typing' }, handleTyping)
  .subscribe()
```

### 16.2 Events to Handle

- New notification → Show toast, update badge
- New message → Update chat, show preview
- Message read → Update read receipts
- Typing start/stop → Show/hide indicator
- Profile update → Refresh user data

---

## 17. RPC Functions

### 17.1 Available Functions

```sql
-- Get user's push token
SELECT get_user_push_token(user_id UUID);

-- Get active admin notices
SELECT * FROM get_active_notices();

-- Track ad views
SELECT increment_home_ad_views(ad_id UUID);

-- Track ad clicks
SELECT increment_home_ad_clicks(ad_id UUID);

-- Track notice views
SELECT increment_notice_views(notice_id UUID);

-- Get unread notification count
SELECT get_unread_notification_count(user_id UUID);

-- Clear all notifications
SELECT clear_all_notifications(user_id UUID);

-- Create notification (secure)
SELECT create_notification(
  p_user_id UUID,
  p_type TEXT,
  p_title TEXT,
  p_message TEXT,
  p_data JSONB
);

-- Get seller rating stats
SELECT * FROM get_seller_rating_stats(seller_id UUID);

-- Check if user can rate seller
SELECT can_rate_seller(buyer_id UUID, seller_id UUID, item_id UUID);
```

---

## 18. Security Considerations

### 18.1 Row Level Security (RLS)

All tables have RLS enabled:
- Users can only read/write their own data
- Admins have elevated access
- Public data (listings, marketplace) readable by all authenticated users

### 18.2 Input Validation

- Sanitize all user inputs (XSS prevention)
- Validate email formats
- Validate phone number formats
- Limit text field lengths
- Validate file types and sizes

### 18.3 Rate Limiting

| Action | Limit |
|--------|-------|
| Search | 30 requests/minute |
| Registration | 3 attempts/5 minutes |
| Login | 5 attempts/5 minutes |
| Message send | 60 messages/minute |
| Image upload | 10 uploads/minute |

### 18.4 Authentication

- PKCE flow for secure auth
- Session refresh tokens
- Secure cookie storage (httpOnly, secure)
- CSRF protection

---

## 19. Website Pages Structure

### 19.1 Public Pages (No Auth Required)

```
/                     - Landing page
/login                - Login page
/register             - Registration page
/forgot-password      - Password reset
/terms                - Terms & Conditions
/privacy              - Privacy Policy
```

### 19.2 Student Pages

```
/home                 - Home feed (listings + ads)
/listings             - Browse all listings
/listings/:id         - Listing detail
/search               - Search results
/marketplace          - Browse marketplace
/marketplace/:id      - Item detail
/favorites            - Saved listings
/chats                - Chat list
/chats/:id            - Chat conversation
/bookings             - My bookings
/bookings/:id         - Booking detail
/payment/:bookingId   - Payment page
/profile              - My profile
/profile/edit         - Edit profile
/notifications        - All notifications
/support              - Support chat
/advertising          - My ads
/advertising/apply    - Apply for ad
```

### 19.3 Agent Pages

```
/agent/dashboard      - Agent dashboard
/agent/listings       - Manage listings
/agent/listings/new   - Add listing
/agent/listings/:id   - Edit listing
/agent/chats          - Seller inbox
/agent/bookings       - Manage bookings
/agent/billing        - Subscription
/agent/paywall        - Payment settings
/agent/support        - Support chat
```

### 19.4 Admin Pages

```
/admin/dashboard      - Admin dashboard
/admin/listings       - Manage all listings
/admin/bookings       - Manage all bookings
/admin/students       - Manage users
/admin/marketplace    - Approve items
/admin/home-ads       - Approve ads
/admin/payments       - Verify payments
/admin/notices        - Post notices
/admin/verifications  - Agent approvals
/admin/phonebook      - Landlord contacts
/admin/support        - Support inbox
```

---

## 20. API Endpoints Reference

### 20.1 Supabase Tables

All data access is through Supabase client:

```javascript
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)

// Example: Fetch listings
const { data, error } = await supabase
  .from('listings')
  .select('*')
  .eq('available', true)
  .order('created_at', { ascending: false })
```

### 20.2 Storage Operations

```javascript
// Upload image
const { data, error } = await supabase.storage
  .from('listing-images')
  .upload(`${userId}/${filename}`, file)

// Get public URL
const { data } = supabase.storage
  .from('listing-images')
  .getPublicUrl(filePath)
```

---

## 21. Environment Variables

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key

# Optional: For server-side operations
SUPABASE_SERVICE_ROLE_KEY=your_service_key

# Optional: Payment providers
LENCO_API_KEY=your_lenco_key

# Optional: Video calling
ZEGOCLOUD_APP_ID=your_app_id
ZEGOCLOUD_SERVER_SECRET=your_secret
```

---

## 22. Recommended Tech Stack for Website

### 22.1 Frontend

| Technology | Purpose |
|------------|---------|
| **Next.js 14+** | React framework with SSR |
| **TypeScript** | Type safety |
| **Tailwind CSS** | Styling |
| **shadcn/ui** | UI components |
| **React Query** | Data fetching/caching |
| **Zustand** | State management |

### 22.2 Backend (Already exists)

| Technology | Purpose |
|------------|---------|
| **Supabase** | Database, Auth, Storage, Realtime |
| **PostgreSQL** | Database |
| **Supabase Auth** | Authentication |
| **Supabase Storage** | File storage |
| **Supabase Realtime** | WebSocket subscriptions |

### 22.3 Additional Services

| Service | Purpose |
|---------|---------|
| **Vercel** | Hosting (recommended for Next.js) |
| **Resend/SendGrid** | Email notifications |
| **ZegoCloud/Agora** | Video calling |

---

## 23. Quick Start Code

### 23.1 Supabase Client Setup

```typescript
// lib/supabase.ts
import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}
```

### 23.2 Auth Hook

```typescript
// hooks/useAuth.ts
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { User } from '@supabase/supabase-js'

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const supabase = createClient()

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setUser(session?.user ?? null)
        setLoading(false)
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  return { user, loading }
}
```

### 23.3 Listings Hook

```typescript
// hooks/useListings.ts
import { useQuery } from '@tanstack/react-query'
import { createClient } from '@/lib/supabase'

export function useListings(filters?: {
  type?: string
  minPrice?: number
  maxPrice?: number
  search?: string
}) {
  const supabase = createClient()

  return useQuery({
    queryKey: ['listings', filters],
    queryFn: async () => {
      let query = supabase
        .from('listings')
        .select('*, users(full_name, avatar_url)')
        .eq('available', true)
        .order('created_at', { ascending: false })

      if (filters?.type) {
        query = query.eq('type', filters.type)
      }
      if (filters?.minPrice) {
        query = query.gte('price', filters.minPrice)
      }
      if (filters?.maxPrice) {
        query = query.lte('price', filters.maxPrice)
      }
      if (filters?.search) {
        query = query.or(`title.ilike.%${filters.search}%,description.ilike.%${filters.search}%,location.ilike.%${filters.search}%`)
      }

      const { data, error } = await query
      if (error) throw error
      return data
    }
  })
}
```

---

## 24. Contact & Support

For questions about this specification or the UniHouse platform:

- **Support Chat**: Available in-app
- **Email**: [Your email]

---

*This document was generated from the UniHouse mobile app codebase for website development compatibility.*
