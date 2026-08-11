# UniHouse — Architecture & Logic Review

A detailed technical review of how every part of the UniHouse app communicates, from boot to runtime.

---

## 1. Boot Sequence & Provider Hierarchy

When the app launches, the component tree is assembled in this exact order:

```
App()
 └─ AuthProvider            ← manages session, user profile, push tokens
     └─ ThemeProvider        ← manages light/dark mode, persisted to SecureStore
         └─ NotificationProvider  ← manages in-app notification state, realtime subscription
             └─ GlobalErrorBoundary  ← catches uncaught React errors
                 └─ AppContent       ← sets up notification listeners, renders NavigationContainer
                     ├─ RootNavigator       ← routes to Auth / Student / Agent / Admin stack
                     ├─ UpdateBanner        ← checks for OTA updates via expo-updates
                     └─ InAppNotificationToast  ← foreground push notification popup
```

### What happens during boot:

1. **App()** loads Ionicons font via `useFonts()`. While loading, a centered spinner is shown.
2. Once ready, the native Expo splash screen is hidden (`SplashScreenNative.hideAsync()`).
3. **AuthProvider** mounts and runs `initializeAuth()`:
   - Reads `user_session` from `AsyncStorage`
   - If found and `remember_me !== 'false'`, calls `supabase.auth.setSession()` to restore the JWT
   - On success, calls `fetchUserProfile(userId)` which:
     - Queries `users` table from Supabase
     - Subscribes to realtime profile changes via `supabase.channel()`
     - Registers push token via `registerForPushNotifications()`
     - Initializes the notification system (`initializeNotificationSystem()`)
     - Initializes the incoming call listener (`initializeIncomingCallListener()`)
   - If no stored session, falls back to `supabase.auth.getSession()`
   - Has a 10-second timeout to prevent indefinite hanging
4. **ThemeProvider** loads saved theme preference from `expo-secure-store`.
5. **NotificationProvider** fetches all notifications from the `notifications` table and sets up a realtime subscription for INSERT/UPDATE/DELETE events.
6. **AppContent** renders a custom `SplashScreen` component first. Once the splash animation finishes, it:
   - Sets up Expo `NotificationResponseReceived` listener (tapping on notifications)
   - Sets up Expo `NotificationReceived` listener (foreground notifications → shows toast)
   - Lazily imports and initializes Firebase message handlers
   - Renders `NavigationContainer` with `RootNavigator`

---

## 2. Authentication Flow

### Sign Up

```
RegisterScreen
  │
  ├─ User fills: email, password, full_name, university, role (student/agent)
  │   └─ Password validation: min 8 chars, 1 uppercase, 1 lowercase, 1 number
  │   └─ Rate limited: 3 attempts per 5 minutes
  │
  ├─ If role === 'agent':
  │   └─ Additional fields: studentNumber, portalPassword, mobileLine
  │
  ▼
AuthContext.signUp()
  │
  ├─ supabase.auth.signUp({ email, password, options: { data: metadata } })
  │   └─ metadata includes: role, university, subscription defaults for agents
  │
  ├─ supabase.from('users').insert({ ... })  ← creates profile row
  │
  ├─ If agent: supabase.from('agent_verification_requests').insert({ ... })
  │
  └─ Notify all admins:
      ├─ supabase.rpc('create_notification')  ← in-app notification
      └─ sendPushNotification()               ← push notification
```

### Sign In

```
LoginScreen
  ▼
AuthContext.signIn(email, password, rememberMe)
  │
  ├─ supabase.auth.signInWithPassword({ email, password })
  ├─ Store session tokens in AsyncStorage
  ├─ Store remember_me preference
  └─ Store user_id for push routing when app is closed
      │
      ▼
  onAuthStateChange fires → fetchUserProfile(userId)
      │
      ├─ Query users table
      ├─ Subscribe to profile realtime changes
      ├─ Register push token
      ├─ Initialize notification system
      └─ Initialize incoming call listener
```

### Sign Out

```
AuthContext.signOut()
  │
  ├─ cleanupRealtimeSubscriptions()     ← removes all Supabase channels
  ├─ cleanupIncomingCallListener()      ← removes call session listener
  ├─ unregisterPushNotifications()      ← deactivates push token in DB
  ├─ supabase.auth.signOut()
  └─ AsyncStorage.removeItem() × 3     ← clears session, remember_me, user_id
```

### Auto-Login

```
App opens → AuthProvider.initializeAuth()
  │
  ├─ Check AsyncStorage for 'user_session'
  ├─ Check 'remember_me' flag
  │
  ├─ If session exists AND remember_me !== 'false':
  │   └─ supabase.auth.setSession({ access_token, refresh_token })
  │       └─ Supabase auto-refreshes expired JWTs
  │
  └─ If no session or remember_me === 'false':
      └─ Show AuthStack (login/register)
```

---

## 3. Routing & Navigation Logic

### RootNavigator Decision Tree

```
RootNavigator checks AuthContext.user
  │
  ├─ user === null → AuthStack
  │   └─ IntroScreen → LoginScreen → RegisterScreen
  │                  → ForgotPasswordScreen
  │                  → AgentVerificationFormScreen
  │
  ├─ user.role === 'admin' → AdminStack → AdminTabs
  │
  ├─ user.role === 'agent':
  │   ├─ Query agent_verification_requests table
  │   ├─ If status === 'approved' → AgentStack → AgentTabs
  │   └─ If status === 'pending'|'rejected'|'none' → AgentVerificationPendingScreen
  │
  └─ user.role === 'student' → StudentStack → StudentTabs
```

### How Stacks & Tabs Relate

Each role has a **Stack Navigator** wrapping a **Bottom Tab Navigator**:

```
StudentStack (Stack Navigator)
  ├─ StudentTabs (Tab Navigator)     ← 5 tabs: Home, Listings, Marketplace, Chats, Profile
  ├─ ListingDetail                   ← pushed when tapping a listing card
  ├─ Chat                           ← pushed when opening a conversation
  ├─ Payment                        ← pushed from booking flow
  ├─ VideoCall / ActiveCall / IncomingCall / ZegoCall  ← call screens
  ├─ Search                         ← pushed from home/listings
  ├─ MyBookings                     ← pushed from profile
  ├─ ... (20+ more stack screens)
  └─ All stack screens overlay the tabs (tabs hidden)
```

The same pattern applies to `AgentStack` and `AdminStack`.

### Navigation Between Roles

Navigation never crosses role boundaries. Each role has its own isolated stack. The only shared screens are:
- `ProfileScreen` — used by all three roles  
- `EditProfileScreen`, `ChangePasswordScreen`, `TermsConditionsScreen`
- `NotificationScreen`

---

## 4. Supabase Client — The Central Hub

All backend communication goes through a single Supabase client instance (`src/config/supabase.ts`):

```
supabase client
  │
  ├─ Auth         ← JWT/PKCE authentication, token refresh
  ├─ Database     ← PostgreSQL queries via .from().select/insert/update/delete
  ├─ Storage      ← File uploads to buckets (images, voice notes, videos)
  ├─ Realtime     ← WebSocket channels for live data
  └─ RPC          ← Server-side function calls (create_notification, etc.)
```

**Configuration:**
- `autoRefreshToken: true` — JWT auto-refresh
- `persistSession: true` — session stored in AsyncStorage
- `detectSessionInUrl: false` — prevents URL hijacking
- `flowType: 'pkce'` — secure auth flow
- `eventsPerSecond: 10` — realtime throttle

Every service file imports `supabase` from this config and uses it for all operations. No service talks directly to another service's data — they all go through Supabase.

---

## 5. Data Flow Patterns

### Pattern 1: Screen → Supabase (Direct Query)

Most screens query Supabase directly for simple reads:

```
HomeScreen
  ├─ supabase.from('listings').select('*').eq('available', true).limit(10)
  ├─ supabase.rpc('get_active_notices')
  ├─ supabase.from('home_ads').select('*').eq('status', 'approved')
  └─ supabase.from('notifications').select('*', { count: 'exact' }).eq('read', false)
```

This is used for:
- Fetching listings, marketplace items, bookings
- Loading admin dashboard stats
- Reading agent verification status

### Pattern 2: Screen → Service → Supabase

For complex operations, screens call service functions:

```
ListingDetailScreen
  ├─ Import: chatService, agentPaywallService
  │
  ├─ "Chat with Agent" button pressed:
  │   └─ chatService.getOrCreateChat({ listingId, buyerId, sellerId })
  │       ├─ chatService.checkChatExists()  ← Supabase query
  │       └─ chatService.createChat()       ← Supabase insert
  │           └─ Navigate to Chat screen with chatId
  │
  └─ Booking created:
      └─ agentPaywallService.resolvePaywallForBooking(bookingId)
          ├─ Query bookings → listings → owner_id
          ├─ Query agent_paywall_settings for the agent
          └─ Return resolved fee, phone, methods
              └─ Navigate to Payment screen
```

### Pattern 3: Service → Service Chain

Some services call other services:

```
chatService.sendMessage()
  ├─ sanitizeMessage(), sanitizeId()         ← security utils
  ├─ supabase.from('chat_messages').insert() ← store message
  ├─ getChatById()                           ← get chat details
  └─ pushNotificationService.sendPushNotification()  ← notify receiver
      ├─ getUserPushTokenBestEffort()        ← find receiver's token
      └─ Send via Expo Push API or FCM
```

```
realtimeNotificationService.sendInstantNotification()
  ├─ supabase.rpc('create_notification')     ← in-app notification (triggers realtime)
  └─ pushNotificationService.sendPushNotification()  ← push backup
      └─ On failure → add to offlineQueue
```

### Pattern 4: Context as State Bridge

Contexts bridge data from services to screens without prop drilling:

```
AuthContext
  ├─ Provides: user, session, signIn, signUp, signOut, updateProfile
  ├─ Used by: every screen (via useAuth() hook)
  └─ Triggers: notification system init, push token registration

ThemeContext
  ├─ Provides: theme, isDarkMode, toggleTheme
  ├─ Used by: every screen for styling
  └─ Persisted to: expo-secure-store

NotificationContext
  ├─ Provides: notifications[], unreadCount, markAsRead, markAllAsRead
  ├─ Used by: NotificationScreen, tab badges, profile screen
  ├─ Data source: supabase.from('notifications')
  └─ Live updates: supabase.channel() realtime subscription
```

---

## 6. Realtime Communication Architecture

UniHouse uses three types of realtime channels, all via Supabase WebSockets:

### Channel 1: Profile Changes

```
AuthContext → supabase.channel('users:profile:{userId}')
  └─ postgres_changes: UPDATE on users table, filter by user ID
  └─ On change → setUser(payload.new)
      → UI updates automatically (role changes, subscription status, etc.)
```

### Channel 2: Notifications

```
NotificationContext → supabase.channel('user-notifications-{userId}')
  └─ postgres_changes: INSERT/UPDATE/DELETE on notifications table
  └─ INSERT → prepend to notifications array, increment unread badge
  └─ UPDATE → update in place (e.g., mark as read)
  └─ DELETE → remove from array
```

### Channel 3: Chat Messages

```
ChatScreen → chatService.subscribeToMessages(chatId, callback)
  └─ supabase.channel('chat:{chatId}')
  └─ postgres_changes: INSERT on chat_messages, filter by chat_id
  └─ On new message → fetch full message with sender info → callback
      → Message appears instantly in chat UI
```

### Channel 4: Incoming Calls

```
incomingCallService → supabase.channel('incoming_calls:{userId}')
  └─ postgres_changes: INSERT on call_sessions, filter receiver_id
  └─ On new call → handleIncomingCall()
      ├─ Start vibration pattern
      ├─ Play ringtone (expo-av)
      └─ Navigate to IncomingCallScreen
  └─ postgres_changes: UPDATE on call_sessions
  └─ If status === 'ended'|'cancelled'|'missed' → stop ringing, dismiss screen
```

### Channel 5: Typing Indicators

```
realtimeNotificationService → supabase.channel('typing:{chatId}')
  └─ Presence channel (not postgres_changes)
  └─ Users broadcast typing state via channel.track()
  └─ On presence sync → callback with (userId, isTyping)
```

### Channel 6: Online Status

```
realtimeNotificationService → supabase.channel('online:{userId}')
  └─ Presence channel
  └─ On subscribe → track user as online
  └─ On presence sync → callback with isOnline boolean
```

---

## 7. Notification System — Full Pipeline

Notifications travel through multiple layers:

### Creating a Notification

```
[Trigger Event]
  │  (e.g., new message, booking created, payment approved)
  │
  ▼
sendInstantNotification(userId, type, title, message, data)
  │
  ├─ 1. supabase.rpc('create_notification', { ... })
  │      └─ Inserts into notifications table
  │      └─ This triggers realtime channel → NotificationContext updates instantly
  │
  └─ 2. sendPushNotification(userId, title, message, data)
         │
         ├─ getUserPushTokenBestEffort(userId)
         │   ├─ Try: supabase.rpc('get_user_push_token')
         │   ├─ Try: user_push_tokens table (newest active token)
         │   └─ Try: users.push_token column (legacy)
         │
         ├─ If token is Expo token → POST to Expo Push API
         ├─ If token is FCM token → POST to FCM v1 API
         └─ Log attempt in push_notification_logs table
```

### Receiving a Notification

```
[Push arrives on device]
  │
  ├─ App in foreground:
  │   └─ Expo NotificationReceived listener (AppContent)
  │       ├─ Show InAppNotificationToast
  │       └─ If type === 'incoming_call' → auto-navigate to IncomingCallScreen
  │
  ├─ App in background / closed:
  │   └─ System notification tray shows the notification
  │       └─ User taps → Expo NotificationResponseReceived listener
  │           ├─ Check notification type
  │           ├─ 'incoming_call' → handleIncomingCallNotification()
  │           ├─ 'message' → navigate('Chat', { chatId })
  │           └─ default → navigate('Notifications')
  │
  └─ Realtime channel (if app is open):
      └─ NotificationContext subscription fires
          └─ notifications[] state updates → badge count updates → UI re-renders
```

---

## 8. Chat System — Message Lifecycle

```
[Student taps "Chat with Seller" on MarketplaceDetailScreen]
  │
  ▼
chatService.getOrCreateChat({ marketplaceItemId, buyerId, sellerId })
  │
  ├─ checkChatExists() → query chats table
  ├─ If exists → return existing chat
  └─ If not → createChat() → insert into chats table → return new chat
      │
      ▼
Navigate to ChatScreen with chatId
      │
      ▼
ChatScreen mounts:
  ├─ getChatMessages(chatId)        ← load history from chat_messages
  ├─ markMessagesAsRead(chatId)     ← mark opponent's messages as read
  ├─ subscribeToMessages(chatId)    ← realtime subscription for new messages
  │
  ▼
[User types and sends a message]
  │
  ├─ sanitizeMessage(text)          ← XSS prevention, 10000 char limit
  ├─ supabase.insert into chat_messages
  ├─ getChatById() to find receiver
  └─ sendPushNotification(receiverId, senderName, messagePreview)
      │
      ▼
[Receiver side — realtime channel fires]
  ├─ New message appears in ChatScreen instantly
  ├─ If receiver is on ChatsListScreen → last_message updates
  └─ If app closed → push notification → tap → navigate to ChatScreen
```

### Image & Voice Messages

```
[User picks image from gallery]
  ├─ expo-image-picker
  ├─ imageUploadService → supabase.storage.upload('chat-images', file)
  └─ sendMessage(chatId, senderId, 'Sent an image', imageUrl)

[User records voice note]
  ├─ expo-av Audio.Recording
  ├─ Upload to supabase.storage ('voice-notes' bucket)
  └─ sendMessage(chatId, senderId, 'Voice note', voiceUrl)
```

---

## 9. Payment Flow — End to End

```
[Student books accommodation on ListingDetailScreen]
  │
  ├─ Insert into bookings table (status: pending, payment_status: unpaid)
  ├─ Decrease available_rooms on listing
  ├─ resolvePaywallForBooking(bookingId)
  │   ├─ Lookup listing → owner_id
  │   ├─ Lookup agent_paywall_settings for owner
  │   └─ Return: paymentPhone, reservationFee, acceptedMethods, instructions
  │
  ▼
Navigate to PaymentScreen
  │
  ├─ Show agent's payment phone number and reservation fee
  ├─ User pays via MTN/Airtel mobile money (external)
  │
  ▼
Navigate to PaymentScreenshotScreen
  │
  ├─ Student takes screenshot of payment confirmation
  ├─ paymentScreenshotService uploads to 'payment-screenshots' bucket
  ├─ Insert into payment_screenshots table (status: pending)
  ├─ Notify all admins via sendInstantNotification()
  │
  ▼
[Admin side — ManagePaymentsScreen]
  │
  ├─ Admin sees pending payment screenshots
  ├─ Admin reviews and approves/rejects
  │
  ├─ If approved:
  │   ├─ Update bookings.payment_status = 'paid'
  │   ├─ Notify student: "Payment approved! Booking confirmed."
  │   └─ Notify agent: "New confirmed booking for {listing}"
  │
  └─ If rejected:
      ├─ Update payment_screenshots.status = 'rejected'
      └─ Notify student: "Payment rejected. Please resubmit."
```

The same pattern applies to marketplace item fees (K5) and advertising fees (K15/week).

---

## 10. Calling System — Voice & Video

```
[Student on ListingDetailScreen or ChatScreen taps Call button]
  │
  ▼
callService.showCallOptions(agent)
  ├─ Present: "Voice Call" | "Video Call" | "WhatsApp"
  │
  ├─ Voice Call → initiatePhoneCall(phoneNumber)
  │   └─ Linking.openURL('tel:+260...')  ← native phone dialer
  │
  ├─ WhatsApp → initiateWhatsAppCall(phoneNumber, type)
  │   └─ Linking.openURL('whatsapp://...')
  │
  └─ In-App Call → initiateInAppCall(callerId, receiverId, type)
      │
      ├─ Insert into call_sessions (status: 'ringing')
      ├─ Insert into call_logs
      ├─ sendPushNotification to receiver ('incoming_call' type)
      │
      ├─ Navigate caller to ZegoCallScreen
      │   └─ ZegoCloud SDK initializes voice/video
      │
      └─ [Receiver side]
          ├─ incomingCallService detects INSERT on call_sessions (realtime)
          ├─ Start vibration + ringtone
          ├─ Navigate to IncomingCallScreen
          │
          ├─ Accept → Navigate to ZegoCallScreen → join same room
          ├─ Reject → Update call_sessions status to 'declined'
          └─ Timeout → Update to 'missed'
```

---

## 11. Admin Support Chat — Shared Inbox

```
[Student/Agent sends support message via StudentSupportChatScreen]
  │
  ▼
supportChatService.sendSupportMessage(conversationId, senderId, receiverId, message)
  │
  ├─ Insert into admin_messages table
  ├─ insertNotification(receiverId, message, data)
  │   ├─ supabase.rpc('create_notification')
  │   └─ sendPushNotification()
  │
  └─ notifyAllAdmins(message, conversationId, senderId)
      ├─ Query all users with role in ['admin', 'agent']
      └─ For each admin: insertNotification() + sendPushNotification()

[Admin side — AdminSupportDashboardScreen]
  │
  ├─ supportChatService.getConversationList()
  │   └─ Query admin_messages grouped by conversation_id
  │       with last message, unread count, student info
  │
  ├─ Admin opens a conversation → AdminSupportChatScreen
  │   └─ supportChatService.getSupportMessages(conversationId)
  │   └─ Realtime subscription on admin_messages for new messages
  │
  └─ Admin replies → insertNotification(studentId)
      └─ Student receives push + in-app notification
```

---

## 12. Advertising System — Flow

```
[Student/Agent on ApplyAdvertisingScreen]
  │
  ├─ Select duration (1-8 weeks), total = weeks × K15
  ├─ Upload payment proof to 'payment-proofs' bucket
  ├─ Insert into advertising_applications (status: 'pending')
  ├─ Notify admins
  │
  ▼
[Admin approves on ManageHomeAdsScreen]
  │
  ├─ Update application status to 'approved'
  ├─ Set start_date and end_date
  ├─ Notify user: "Ad approved!"
  │
  ▼
[User creates ad on AdvertisingDashboardScreen]
  │
  ├─ homeAdService.createHomeAd(userId, title, desc, mediaUrl, mediaType)
  │   └─ Insert into home_ads (status: 'pending', payment_status: 'unpaid')
  │
  ▼
[Admin approves + verifies payment]
  │
  ├─ Update home_ads: status='approved', payment_status='verified'
  │
  ▼
[HomeScreen loads ads]
  │
  ├─ homeAdService.getApprovedHomeAds()
  │   └─ Query home_ads WHERE status='approved', payment_status='verified', expires_at > now
  └─ Display in carousel at top of home screen
      └─ Track views (incremented on render) and clicks (on tap)
```

---

## 13. Marketplace — Approval Pipeline

```
[Student wants to sell]
  │
  ├─ 1. RequestMarketplaceAccessScreen
  │      └─ Update users.marketplace_permission_requested = true
  │      └─ Notify admins
  │
  ├─ 2. Admin approves on ManageStudentsScreen
  │      └─ Update users.can_upload_marketplace = true
  │      └─ Notify student
  │
  ├─ 3. Student creates item on AddMarketplaceItemScreen
  │      └─ Upload images to 'marketplace' bucket
  │      └─ Insert into marketplace_items (status: 'pending', payment_status: 'unpaid')
  │
  ├─ 4. Student pays K5 listing fee
  │      └─ Upload screenshot → payment_screenshots
  │      └─ Notify admins
  │
  ├─ 5. Admin verifies payment
  │      └─ Update marketplace_items.payment_status = 'paid'
  │      └─ Admin approves item → status = 'approved'
  │
  └─ 6. Item appears on MarketplaceScreen
         └─ supabase.from('marketplace_items').select('*').eq('status', 'approved')
```

---

## 14. Search System — Query Construction

```
SearchScreen → searchService.searchListings(term, filter, priceFilter, locationFilter)
  │
  ├─ Rate limit check: checkRateLimit('search_listings', 30, 60000)
  │   └─ Max 30 searches per 60 seconds
  │
  ├─ Sanitize inputs:
  │   ├─ sanitizeSearchTerm(term)   ← strips SQL injection chars
  │   ├─ sanitizePrice(min/max)     ← validates numeric
  │   └─ Ensure min ≤ max
  │
  ├─ Build Supabase query:
  │   ├─ .from('listings').select('*')
  │   ├─ .eq('available', true)
  │   ├─ .eq('type', filter)           ← if property type filter set
  │   ├─ .or('title.ilike.%term%,description.ilike.%term%,location.ilike.%term%')
  │   ├─ .gte('price', min)            ← if min price set
  │   ├─ .lte('price', max)            ← if max price set
  │   ├─ .ilike('location', '%loc%')   ← if location filter set
  │   └─ .order('created_at').limit(30)
  │
  └─ Return Listing[]
```

---

## 15. Theme System — How Styling Flows

```
ThemeContext
  ├─ State: isDarkMode (boolean)
  ├─ Persisted to: expo-secure-store ('theme_preference')
  ├─ Provides: theme object with 35+ color tokens
  │
  └─ Every screen:
      const { theme, isDarkMode } = useTheme();
      <View style={{ backgroundColor: theme.background }}>
      <Text style={{ color: theme.text }}>
```

The theme object has tokens for every UI element:
- Backgrounds: `background`, `surface`, `card`, `searchBar`
- Text: `text`, `textSecondary`, `textTertiary`
- Borders: `border`, `divider`
- Status: `success`, `warning`, `error`, `info`
- Interactive: `inputBackground`, `inputBorder`, `buttonBackground`
- Overlays: `overlay`, `modalBackground`
- Tab bar: `tabBarBackground`, `tabBarInactive`

Light theme uses clean grays with teal accents. Dark theme uses pure black (`#000000`) with high-contrast text.

---

## 16. Security Layer

```
src/utils/security.ts
  │
  ├─ sanitizeSearchTerm(term)  → strips <>'"`;%\/ and SQL keywords, max 100 chars
  ├─ sanitizeId(id)            → validates UUID format
  ├─ sanitizeUrl(url)          → enforces https://, strips javascript: and data:
  ├─ sanitizeMessage(msg)      → removes HTML tags, escapes special chars, max 10000 chars
  ├─ escapeHtml(str)           → converts & < > " ' to HTML entities
  ├─ sanitizePrice(value)      → ensures non-negative finite number
  └─ checkRateLimit(key, max, windowMs) → sliding window rate limiter
```

**Where security is enforced:**
- `searchService` — sanitizes all search inputs + rate limits
- `chatService.sendMessage()` — sanitizes message text, chat ID, sender ID, image URLs
- `AuthContext.signUp()` — rate limited to 3 attempts per 5 minutes
- Supabase RLS — all tables have Row Level Security policies
- `supabase.ts` config — PKCE flow, URL detection disabled

---

## 17. Component Reuse Map

```
ListingCard (components/Card.tsx)
  └─ Used in: HomeScreen, ListingsScreen, SearchScreen, FavoritesScreen, AgentManageListingsScreen

Button (components/Button.tsx)
  └─ 3 variants (primary, secondary, outline) × 3 sizes (small, medium, large)
  └─ Used in: almost every screen

Input (components/Input.tsx)
  └─ With icon support, password toggle, validation states
  └─ Used in: LoginScreen, RegisterScreen, EditProfileScreen, SearchScreen

StarRating (components/StarRating.tsx)
  └─ Used in: RateSellerScreen, UserReviewsScreen, MarketplaceDetailScreen

WelcomeModal (components/WelcomeModal.tsx)
  └─ Used in: RootNavigator (shown once for new users)

UpdateBanner (components/UpdateBanner.tsx)
  └─ Used in: AppContent (checks for OTA updates via expo-updates)

InAppNotificationToast (components/InAppNotificationToast.tsx)
  └─ Used in: AppContent (shows foreground push notifications)

AnimatedLoader (components/AnimatedLoader.tsx)
  └─ Used in: various screens during loading states

FloatingTabBar (navigation/StudentTabs.tsx)
  └─ Custom pill-shaped tab bar, duplicated in AgentTabs.tsx and AdminTabs.tsx
```

---

## 18. Cross-Cutting Concerns

### Error Handling

```
GlobalErrorBoundary (App.tsx)
  └─ Catches uncaught React errors → shows "Something went wrong" UI with retry button

Service functions:
  └─ try/catch in every function → console.error → return null/false/[]
  └─ Errors do NOT propagate to crash the app

supabase.ts:
  └─ getAuthenticatedUser() — throws if no user (for guarded operations)
  └─ secureRPC() — wraps supabase.rpc with error handling
```

### Offline Support

```
realtimeNotificationService.offlineQueue[]
  ├─ When sendInstantNotification() fails → queued
  └─ processOfflineQueue() called on:
      ├─ App startup (after auth)
      └─ fetchUserProfile (when returning from background)

AsyncStorage:
  ├─ Session tokens persist across app restarts
  └─ User ID stored for push notification routing even when app is closed
```

### Real-time Data Freshness

```
Pull-to-refresh: Most screens implement RefreshControl
  └─ Calls fetch functions to reload from Supabase

Realtime subscriptions: Keep data fresh without polling
  └─ Notifications, chat messages, profile changes, incoming calls

Navigation focus listeners: Some screens refetch when focused
  └─ ChatsListScreen refetches unread counts on tab focus
```

---

## 19. Service Dependency Graph

```
                    ┌─────────────────┐
                    │  supabase.ts    │  ← Every service depends on this
                    └────────┬────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
   ┌────┴────┐         ┌────┴────┐         ┌────┴────┐
   │  Auth   │         │  Push   │         │Realtime │
   │ Context │         │Notif.  │         │Notif.  │
   └────┬────┘         │Service │         │Service │
        │              └────┬────┘         └────┬────┘
        │                   │                    │
        ├───────────────────┤                    │
        │                   │                    │
   ┌────┴────┐         ┌───┴─────┐         ┌───┴──────┐
   │ Chat    │────────▶│ Push    │◀────────│ Incoming │
   │ Service │         │ Notif.  │         │ Call Svc │
   └─────────┘         └─────────┘         └──────────┘
        │
   ┌────┴────┐
   │Security │
   │ Utils   │
   └─────────┘

   ┌──────────┐    ┌──────────┐    ┌──────────┐
   │ Support  │───▶│  Push    │    │ Paywall  │
   │ Chat Svc │    │  Notif.  │    │ Service  │  (standalone)
   └──────────┘    └──────────┘    └──────────┘

   ┌──────────┐    ┌──────────┐    ┌──────────┐
   │ Home Ad  │    │ Search   │───▶│ Security │
   │ Service  │    │ Service  │    │  Utils   │
   └──────────┘    └──────────┘    └──────────┘
```

Key dependencies:
- `chatService` → `pushNotificationService` (sends push on new message)
- `chatService` → `security utils` (sanitizes inputs)
- `supportChatService` → `pushNotificationService` (notifies admins)
- `realtimeNotificationService` → `pushNotificationService` (sends push as backup)
- `AuthContext` → `pushNotificationService` (registers token on login)
- `AuthContext` → `realtimeNotificationService` (initializes realtime)
- `AuthContext` → `incomingCallService` (initializes call listener)
- `searchService` → `security utils` (sanitizes + rate limits)

---

## 20. Summary: How Everything Connects

```
┌─────────────────────────────────────────────────────────────┐
│                        App.tsx                               │
│  AuthProvider → ThemeProvider → NotificationProvider         │
│      │              │                │                       │
│      ▼              ▼                ▼                       │
│  RootNavigator   Theme tokens   Notification state          │
│      │                                                       │
│      ├─ AuthStack (unauthenticated)                         │
│      ├─ StudentStack → StudentTabs → Screens                │
│      ├─ AgentStack → AgentTabs → Screens                    │
│      └─ AdminStack → AdminTabs → Screens                    │
│                         │                                    │
│                    Each screen:                              │
│                    ├─ useAuth()      → user data, auth ops   │
│                    ├─ useTheme()     → colors, dark mode     │
│                    ├─ useNotifications() → unread count      │
│                    ├─ supabase.*     → direct DB queries     │
│                    └─ services/*     → complex operations    │
│                         │                                    │
│                    Services use:                             │
│                    ├─ supabase client → DB, Storage, Auth    │
│                    ├─ Other services  → push, security       │
│                    └─ Supabase Realtime → live updates       │
│                                                              │
│  ┌─────────── Supabase Backend ──────────────┐              │
│  │ PostgreSQL │ Auth │ Storage │ Realtime │ RPC │            │
│  └────────────────────────────────────────────┘              │
│                         │                                    │
│                    Firebase FCM → Push notifications         │
│                    ZegoCloud   → Voice/Video calls           │
└─────────────────────────────────────────────────────────────┘
```
