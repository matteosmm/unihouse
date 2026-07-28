# UniHouse

> Student accommodation and marketplace platform for Zambian university students.

UniHouse lets students browse housing, book accommodations, buy and sell items, and communicate with landlords and agents — all from a single app. It supports **15+ Zambian universities** including Copperbelt University, Northrise University, Mukuba, UNZA, Cavendish, and UNILUS.

- **Currency**: ZMW (Zambian Kwacha)
- **Package**: `com.unihomes.unihouse`
- **Version**: 1.0.0

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | React Native + Expo SDK 54 |
| Language | TypeScript |
| Navigation | React Navigation v6 (Stack + Bottom Tabs) |
| Backend & Database | Supabase (PostgreSQL, Auth, Storage, Realtime) |
| Push Notifications | Firebase Cloud Messaging + Expo Notifications |
| Voice / Video Calls | ZegoCloud (`zego-express-engine-reactnative`) |
| State Management | React Context API (`AuthContext`, `ThemeContext`, `NotificationContext`, `CallContext`) |
| Image Handling | `expo-image-picker`, `expo-file-system` |
| Audio | `expo-av` (voice notes in chat) |
| Secure Storage | `expo-secure-store`, `@react-native-async-storage/async-storage` |
| OTA Updates | `expo-updates` |
| Payments | Lenco service, MTN/Airtel Mobile Money, screenshot verification |

---

## User Roles

### 1. Student

- Browse & filter accommodation listings (university, type, bedrooms, bathrooms, price range)
- View listing details — image gallery, amenities, agent info
- Book accommodations with a configurable reservation fee (default K250, 3-day payment deadline)
- Pay via MTN Money, Airtel Money, or screenshot upload
- Browse & buy marketplace items
- Request permission to sell on marketplace (admin approval required, K5 fee per item)
- Real-time chat with sellers/agents — text, images, voice notes
- Voice & video call agents via ZegoCloud
- Rate sellers (1–5 stars with comments)
- Favorite/bookmark listings
- Apply for home-screen advertising (K15/week) with analytics dashboard (views, clicks, days remaining)
- Push notifications for messages, approvals, bookings, etc.
- Contact admin support via dedicated support chat
- View platform notices/announcements
- Dark mode toggle

### 2. Agent (Landlord / Property Owner)

- Verification required — submit student number, portal password, mobile line; admin approves
- Dashboard with stats: total listings, active listings, pending/confirmed bookings, earnings, unread messages
- Create, edit, toggle availability, and delete own listings
- Manage bookings for own properties
- Chat with students, initiate voice/video calls
- Configure paywall settings: payment phone number, reservation fee amount, accepted methods, custom instructions
- Subscription billing: Weekly Standard (K15), Weekly Premium (K25), Monthly (K80)
- Submit payment proofs for subscriptions
- Browse marketplace, submit ads for approval
- Contact admin support

### 3. Admin

- Full analytics dashboard: listings, bookings, revenue, active students, marketplace items, pending requests, unread support messages
- Full CRUD on all listings across the platform
- Manage all bookings
- Approve/reject marketplace items and marketplace access requests
- Verify/reject agent registration requests
- Approve/reject payment screenshots (booking, marketplace, advertising)
- Manage home-screen advertisements (approve/reject/upload)
- Shared inbox support chat with all students and agents
- Send platform-wide notices with priority levels, images, links, and expiration
- Manage phone book (emergency/landlord contacts)
- Send test push notifications
- Delete user accounts (soft or hard delete)

### Permission Matrix

| Feature | Student | Agent | Admin |
|---|---|---|---|
| View Listings | ✅ | ✅ | ✅ |
| Create / Edit Listings | — | Own only | All |
| View Bookings | Own only | Own listings | All |
| Marketplace Selling | Approved only | Premium | ✅ |
| Approve Items / Ads | — | — | ✅ |
| Verify Agents | — | — | ✅ |
| Voice / Video Calls | ✅ | ✅ | — |
| Support Chat (User) | ✅ | ✅ | — |
| Support Chat (Admin) | — | — | ✅ |
| Billing / Subscriptions | — | ✅ | — |
| Send Notices | — | — | ✅ |

---

## Navigation Structure

The **RootNavigator** switches between `AuthStack`, `StudentStack`, `AdminStack`, or `AgentStack` based on `user.role`. Agents with an unverified status see a verification pending/rejected screen.

### Auth Stack

| Screen | Description |
|---|---|
| LoginScreen | Email/password with remember-me |
| RegisterScreen | Role selection, university picker, email confirmation |
| ForgotPasswordScreen | Password reset flow |
| AgentVerificationFormScreen | Agent credential submission |

### Student Tabs (5 bottom tabs)

| Tab | Screen | Description |
|---|---|---|
| Home | HomeScreen | Ads carousel, notices, recent listings |
| Listings | ListingsScreen | Filterable property grid |
| Marketplace | MarketplaceScreen | Buy/sell items |
| Chats | ChatsListScreen | Conversations with unread badges |
| Profile | ProfileScreen | User settings |

**Additional stack screens**: ListingDetail, MarketplaceDetail, Search, Chat, VideoCall, ActiveCall, IncomingCall, ZegoCall, Payment, PaymentScreenshot, RequestMarketplaceAccess, AddMarketplaceItem, EditProfile, Notifications, MyBookings, ApplyAdvertising, AdvertisingDashboard, RateSeller, StudentSupportChat, AdvertisementDetail, UserReviews, RatingsAndReviews, Favorites, TermsConditions, ChangePassword

### Agent Tabs (6 bottom tabs)

| Tab | Screen | Description |
|---|---|---|
| Dashboard | AgentDashboardScreen | Stats overview |
| Chats | AgentChatsScreen | Messages |
| Listings | AgentManageListingsScreen | Own properties |
| Marketplace | AgentMarketplaceScreen | Browse/sell items |
| Advertisements | AgentAdvertisementsScreen | Manage ads |
| Profile | ProfileScreen | User settings |

**Additional stack screens**: AgentAddListing, AgentPaywallSettings, AgentBilling, Chat, VideoCall, ActiveCall, IncomingCall, ZegoCall, EditProfile, RateSeller, UserReviews, TermsConditions, ChangePassword

### Admin Tabs (4 bottom tabs)

| Tab | Screen | Description |
|---|---|---|
| Dashboard | DashboardScreen | Platform analytics |
| Add Listing | AddListingScreen | Create new property |
| Manage | Management hub | All management screens |
| Profile | ProfileScreen | User settings |

**Additional stack screens**: ManageListings, ManageBookings, ManageMarketplace, ManageStudents, EditListing, AddMarketplaceItem, ManagePayments, AdminSupportDashboard, AdminSupportChat, AdminNotice, UploadAd, ManageHomeAds, Notifications, AdminPhoneBook, TestNotifications, EditProfile, ManageAgentVerifications, TermsConditions, ChangePassword

---

## Project Structure

```
unihouse/
├── App.tsx                          # Root component
├── app.json                         # Expo configuration
├── package.json
├── tsconfig.json
├── eas.json                         # EAS Build configuration
├── google-services.json             # Firebase config (Android)
├── assets/                          # Icons, splash screen, images
├── supabase/                        # SQL migration scripts
└── src/
    ├── components/                  # Reusable UI components
    │   ├── Button.tsx               #   3 variants × 3 sizes
    │   ├── Input.tsx                #   With icons, validation, password toggle
    │   ├── Card.tsx
    │   ├── StarRating.tsx
    │   ├── UpdateBanner.tsx
    │   ├── WelcomeModal.tsx
    │   └── AnimatedLoader.tsx
    ├── config/
    │   └── supabase.ts              # Supabase client initialization
    ├── constants/                   # App-wide constants
    ├── context/
    │   ├── AuthContext.tsx           # Authentication state & session
    │   ├── ThemeContext.tsx          # Light/dark mode toggle
    │   ├── NotificationContext.tsx   # Notifications state & unread count
    │   └── CallContext.tsx          # Voice/video call state
    ├── hooks/                       # Custom React hooks
    ├── navigation/
    │   ├── RootNavigator.tsx        # Auth → Student / Agent / Admin routing
    │   ├── AuthStack.tsx
    │   ├── StudentTabs.tsx
    │   ├── AdminTabs.tsx
    │   └── AgentTabs.tsx
    ├── screens/
    │   ├── auth/                    # Login, Register, ForgotPassword, AgentVerification
    │   ├── student/                 # 20+ student screens
    │   ├── admin/                   # 18+ admin screens
    │   └── agent/                   # 10+ agent screens
    ├── services/                    # 22 service modules (see below)
    ├── theme/
    │   ├── colors.ts                # Color palette (light & dark)
    │   ├── typography.ts            # 8 font sizes, 5 weights
    │   ├── spacing.ts              # 4px base unit, 7 scales
    │   └── index.ts
    ├── types/
    │   └── index.ts                 # TypeScript interfaces & types
    └── utils/
        ├── security.ts              # Input sanitization & XSS prevention
        ├── themeHelpers.ts
        ├── agentUtils.ts
        └── notificationDiagnostics.ts
```

---

## Services

| Service | Purpose |
|---|---|
| `chatService` | Create/get chats, send/receive messages, mark as read, realtime subscriptions |
| `searchService` | Search listings & marketplace with sanitization, rate limiting (30/min), filters |
| `favoritesService` | Add/remove/toggle favorite listings |
| `imageUploadService` | Upload images to Supabase Storage |
| `supportChatService` | Student-to-admin messaging, shared admin inbox |
| `pushNotificationService` | Register/unregister push tokens, send push, badge counts |
| `realtimeNotificationService` | Supabase Realtime subscriptions, offline queue processing |
| `firebaseNotificationService` | Firebase Cloud Messaging integration |
| `incomingCallService` | Listen for incoming call sessions |
| `callService` | Initiate voice/video calls |
| `videoCallService` | ZegoCloud video call management |
| `webrtcCallService` | WebRTC call handling |
| `agentPaywallService` | Resolve paywall settings per agent (phone, fee, methods) |
| `agentBillingService` | Subscription invoices, payments, plan management |
| `homeAdService` | CRUD for home screen advertisements |
| `paymentScreenshotService` | Upload/manage payment proof screenshots |
| `noticeService` | Create/fetch admin notices and announcements |
| `socialFeaturesService` | Social interactions (likes, shares for ads) |
| `advertisementSocialService` | Advertisement social interactions |
| `landlordContactsService` | Admin phone book management |
| `lencoService` | Payment processing integration |
| `videoUploadService` | Upload video content for ads |

---

## Database Schema

### Core Tables

| Table | Purpose |
|---|---|
| `users` | Profiles, roles, subscription status, marketplace permissions, push tokens, seller ratings |
| `listings` | Properties — title, price, location, type, images, amenities, owner, availability, room counts |
| `bookings` | Reservations linking students to listings with payment status, dates, and fees |
| `marketplace_items` | Items for sale — title, price, category, condition, images, approval/payment status |

### Chat & Communication

| Table | Purpose |
|---|---|
| `chats` | Conversations between buyers/sellers linked to items or listings |
| `chat_messages` | Individual messages (text, images, voice notes) with read/delivered status |
| `favorite_chats` | Bookmarked conversations |
| `admin_messages` | Support chat messages (shared inbox between users and admins) |
| `call_logs` | Voice/video call history (type, status, duration) |
| `call_sessions` | Active call session state for realtime signaling |

### Payments & Billing

| Table | Purpose |
|---|---|
| `payment_records` | All payment transactions with approval workflow |
| `payment_screenshots` | Screenshot-based payment proofs for admin verification |
| `agent_paywall_settings` | Per-agent payment config (phone, fee, methods, instructions) |
| `agent_subscription_plans` | Plan definitions (weekly/monthly with pricing) |
| `agent_subscription_invoices` | Billing invoices for agent subscriptions |
| `agent_subscription_payments` | Agent payment proofs for subscriptions |

### Advertising & Content

| Table | Purpose |
|---|---|
| `home_ads` | Home screen ad carousel (media, status, payment, views/clicks, expiry) |
| `advertising_applications` | Applications for paid ads with duration, payment proof, approval status |
| `advertisements` | Active advertisements created after approval |
| `admin_notices` | Platform-wide announcements with priority, images, links, expiration |

### Notifications & Tokens

| Table | Purpose |
|---|---|
| `notifications` | In-app notifications (type, title, message, read status, metadata) |
| `user_push_tokens` | FCM push tokens per device |
| `push_notification_logs` | Push delivery attempt logs |

### Other

| Table | Purpose |
|---|---|
| `favorites` | User-favorited listings |
| `seller_ratings` | Buyer ratings of sellers (1–5 stars, comments) |
| `seller_rating_replies` | Seller replies to ratings |
| `agent_verification_requests` | Agent verification submissions (credentials, approval status) |
| `landlord_contacts` | Admin-managed phone book of landlord contacts |

### Storage Buckets (Supabase)

| Bucket | Content |
|---|---|
| `listing-images` | Property photos |
| `marketplace` | Marketplace item images |
| `avatars` | Profile pictures |
| `chat-images` | Images shared in chat |
| `voice-notes` | Voice messages |
| `payment-proofs` / `payment-screenshots` | Payment verification images |
| `ad-videos` | Advertising video content |

---

## Feature Details

### Payment System

- **Methods**: MTN Mobile Money, Airtel Mobile Money, Screenshot verification
- **Booking reservation fee**: Configurable per agent (default K250 ZMW), 3-day payment deadline
- **Marketplace listing fee**: K5 per item
- **Advertising fee**: K15 per week
- **Agent subscriptions**: Weekly Standard K15 | Weekly Premium K25 | Monthly K80
- **Flow**: User pays → uploads screenshot proof → admin reviews → approves/rejects → notification sent → booking/item/ad activated

### Chat System

- Real-time 1-on-1 messaging via Supabase Realtime subscriptions
- Chats linked to marketplace items or property listings
- Text messages, image sharing (via `chat-images` bucket), voice notes (via `expo-av`)
- Read receipts (double tick) and delivered receipts (single tick)
- Message sanitization (XSS prevention), 10,000-character limit
- Emoji picker, attachment menu, favorite chats
- Unread count badges on navigation tabs
- Separate admin support chat with shared inbox for admins

### Notification System

- **In-app**: Types — message, approval, rejection, review, listing, marketplace, advertising, booking, system, reminder
- **Push**: Firebase Cloud Messaging + Expo Notifications
- **Realtime**: Supabase Realtime subscriptions for instant updates
- Unread badge count, mark as read (single/all), filter by all/unread, auto-delete after 30 days

### Advertising System

- Apply → select duration (1–8 weeks) → pay K15/week → upload proof
- Admin approves → ad appears in home screen carousel for all students
- Tracks views & clicks with analytics dashboard
- Automatic expiry via database function `deactivate_expired_advertisements()`

### Marketplace

- **Categories**: Electronics, Books, Furniture, Clothing, Headphones, Other
- **Conditions**: New, Like-New, Good, Fair
- **Pipeline**: request access → admin approves → list item → pay K5 → admin verifies → item goes live
- Grid/list view toggle, category filtering, text search
- Seller ratings with replies and cached averages

### Search

- Text search across listing titles, descriptions, locations
- Marketplace item search with category filtering
- **Filters**: property type, price range (min/max), location, university proximity, bedrooms, bathrooms
- **Sort**: newest, price low-to-high, price high-to-low
- Rate limited: 30 searches per minute
- Input sanitization to prevent injection

### Voice & Video Calling

- ZegoCloud integration for real-time voice and video calls
- Incoming call screen with accept/reject
- Active call screen with mute, speaker, camera toggle
- Call logs with duration tracking
- WebRTC fallback support

---

## Design System

| Property | Value |
|---|---|
| Primary Color | `#1A3C34` (Dark Teal) |
| Accent Color | `#10B981` (Emerald) |
| Dark Mode | Full support, persisted via `expo-secure-store` |
| Typography | 8 sizes (xs–4xl), 5 weights |
| Spacing | 4px base unit, 7 scales |
| Tab Bar | Custom floating pill-shaped with active state animations |

Custom components: `Button` (3 variants × 3 sizes), `Input` (with icons, validation, password toggle), `Card`, `StarRating`, `UpdateBanner`, `WelcomeModal`, `AnimatedLoader`

---

## Authentication Flow

1. App opens → `RootNavigator` checks `AuthContext` for existing session
2. If session found in `AsyncStorage` → auto-refresh JWT → auto-login
3. If no session → show Auth Stack (Login / Register)
4. **Registration**: email + password + full name + university + role (student/agent)
   - Password validation: min 8 chars, uppercase, lowercase, number
   - Rate limited: 3 attempts per 5 minutes
   - Email confirmation required
   - Agents additionally submit verification credentials
5. **Login**: email + password with optional "Remember Me"
6. On auth → store session, register push token, initialize notifications & call listener
7. **Agent flow**: system checks `agent_verification_requests` — if not approved, user sees a pending/rejected screen
8. **Logout**: clears session, push tokens, realtime subscriptions

---

## Security

- **Row Level Security (RLS)** on all Supabase tables
- **PKCE auth flow** to prevent URL-based session hijacking
- **Input sanitization**: `sanitizeSearchTerm`, `sanitizeId`, `sanitizeUrl`, `sanitizeMessage`, `escapeHtml`, `sanitizePrice`
- **Rate limiting**: registration (3 attempts / 5 min), search (30 / min)
- **Agent verification** before accessing agent features
- **Admin payment verification** for all transactions
- **JWT auto-refresh** with persistent sessions

---

## Third-Party Integrations

| Service | Purpose |
|---|---|
| **Supabase** | PostgreSQL database, JWT/PKCE authentication, realtime subscriptions, storage buckets, RLS, database functions/triggers |
| **Firebase** | Push notifications via FCM |
| **ZegoCloud** | Voice and video calling |
| **Expo** | Build system (EAS), OTA updates, image picker, AV, notifications, splash screen, file system, clipboard, contacts, device info |
| **Lenco** | Payment processing |

---

## Getting Started

### Prerequisites

- Node.js v14+
- npm or yarn
- Expo CLI (`npm install -g expo-cli`)
- Expo Go app (for testing on a physical device)
- Supabase project (credentials in `src/config/supabase.ts`)
- Firebase project (for push notifications)

### Installation

```bash
# Clone the repository
git clone https://github.com/matteosmm/unihouse.git
cd unihouse

# Install dependencies
npm install --legacy-peer-deps

# Start development server
npm start
```

### Running on Device

- Scan the QR code with Expo Go (Android) or Camera (iOS)
- Press `a` for Android emulator, `i` for iOS simulator

### Database Setup

1. Go to your [Supabase Dashboard](https://supabase.com/dashboard) → SQL Editor
2. Run the migration scripts in the `supabase/` folder in order
3. See `SUPABASE_SETUP.md` for detailed instructions

### Building for Production

```bash
# Android (AAB for Play Store)
eas build --platform android --profile production

# iOS
eas build --platform ios --profile production

# OTA Update
eas update --branch production
```

---

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/YourFeature`)
3. Commit your changes (`git commit -m 'Add YourFeature'`)
4. Push to the branch (`git push origin feature/YourFeature`)
5. Open a Pull Request

---

## License

This project is licensed under the MIT License.
