# UniHouse Student Website Screens README

## Purpose
This document is the implementation blueprint for building student web screens that match the app design, flow, and behavior.

It covers:
- Full student information architecture
- Screen-by-screen layout structure
- How screens interact with each other
- Data contracts and API shape per screen
- State and event behavior (including notifications and deep links)
- Desktop and mobile web guidance
- QA checklist for design parity

---

## 1) Student Information Architecture

### 1.1 Navigation model
Use a 3-layer model:
1. Role gate (student users only enter student area)
2. Student shell (5 main destinations)
3. Detail and flow routes (booking, payment, chat, support, reviews, ads)

### 1.2 Primary student destinations (always available)
- Home
- Listings
- Marketplace
- Chats
- Profile

### 1.3 Secondary flow screens
- Listing Detail
- Marketplace Detail
- Search
- Chat Detail
- My Bookings
- Payment
- Payment Screenshot Upload
- Rate Seller
- Apply Advertising
- Advertising Dashboard
- Advertisement Detail
- Student Support Chat
- Notifications
- Favorites
- Ratings and Reviews
- User Reviews
- Edit Profile
- Change Password
- Terms and Privacy
- Agent Verification
- Incoming Call
- Active Call
- Call Room (Zego/WebRTC equivalent)

---

## 2) Recommended Website Route Map

Use this route map to mirror app behavior:

- /student/home
- /student/listings
- /student/listings/:listingId
- /student/marketplace
- /student/marketplace/:itemId
- /student/search
- /student/chats
- /student/chats/:chatId
- /student/bookings
- /student/payment/:bookingId
- /student/payment-proof
- /student/rate-seller
- /student/advertising/apply
- /student/advertising/dashboard
- /student/advertisements/:adId
- /student/support
- /student/notifications
- /student/favorites
- /student/reviews
- /student/reviews/:sellerId
- /student/profile
- /student/profile/edit
- /student/change-password
- /student/terms
- /student/agent-verification
- /student/call/incoming
- /student/call/active
- /student/call/room/:callId

---

## 3) Layout and Responsive Shell

### 3.1 Desktop layout
- Left rail or top nav with the 5 primary destinations
- Main content area with section cards and feed blocks
- Context panel optional for chats and detail side information

### 3.2 Mobile layout
- Bottom navigation with the same 5 primary destinations
- Stack-style push navigation for detail pages
- Sticky action buttons where the app uses floating actions

### 3.3 Visual parity rules
- Keep rounded card style and chip filters
- Keep section ordering exactly as the app
- Keep hero header style on Home and major flow headers
- Keep ad placements and notices in equivalent positions
- Keep clear action hierarchy (primary, secondary, soft)

---

## 4) Screen-by-Screen Blueprint

## 4.1 Home
### UI sections
1. Header: profile entry, greeting, notification bell with unread badge
2. Search trigger row
3. Category chips
4. Popular listings carousel
5. Quick actions (Marketplace, My Bookings)
6. Featured listings carousel
7. Notices section
8. Featured ads/home ads
9. Advertising CTA and Become Agent CTA

### Outbound interactions
- Home -> Listing Detail
- Home -> Notifications
- Home -> Search
- Home -> Listings (with filter)
- Home -> Marketplace
- Home -> My Bookings
- Home -> Apply Advertising
- Home -> Agent Verification
- Home -> Advertisement Detail

### Data needs
- listings (popular + featured)
- active notices
- home ads
- unread notification count

---

## 4.2 Listings
### UI sections
1. Header with filter action
2. Campus filter chips
3. Results summary count
4. Listing feed
5. Native ad slots in feed
6. Filter modal (bedrooms, bathrooms, campus)
7. Footer ad banner

### Outbound interactions
- Listings -> Listing Detail

### Data needs
- listings filtered by availability and selected filters

---

## 4.3 Listing Detail
### UI sections
1. Image gallery
2. Property summary (price, type, location)
3. Features and room availability
4. Agent/seller info
5. Reviews preview and link to all reviews
6. Actions: Book, Chat, Voice Call, Video Call

### Outbound interactions
- Listing Detail -> Payment (after booking creation)
- Listing Detail -> Chat
- Listing Detail -> Ratings and Reviews
- Listing Detail -> Call flow screens

### Data and behavior
- create booking
- decrement available rooms
- resolve paywall/payment settings
- create or open existing chat

---

## 4.4 Marketplace
### UI sections
1. Search bar and advanced filter entry
2. Category chips
3. View mode toggle (grid/list)
4. Conditional access banner for sellers
5. Product grid/list feed
6. Native ad slots (in list mode)
7. Floating add button

### Outbound interactions
- Marketplace -> Marketplace Detail
- Marketplace -> Search
- Marketplace -> Add Marketplace Item (if access)
- Marketplace -> Request Marketplace Access (if no access)

### Data needs
- marketplace_items (unsold, approved)
- user permission can_upload_marketplace

---

## 4.5 Marketplace Detail
### UI sections
1. Product image and summary
2. Price and condition
3. Seller profile and trust info
4. Seller reviews preview
5. Actions: Chat Seller, Rate Seller, View All Reviews

### Outbound interactions
- Marketplace Detail -> Chat
- Marketplace Detail -> Rate Seller
- Marketplace Detail -> Ratings and Reviews

### Data needs
- marketplace item
- seller profile
- seller ratings
- chat create/open

---

## 4.6 Search
### UI sections
1. Global search input
2. Scope/filter controls
3. Combined result groups (Listings + Marketplace)
4. Empty and no-result states

### Outbound interactions
- Search -> Listing Detail
- Search -> Marketplace Detail

### Data needs
- listings query by keyword and filters
- marketplace query by keyword and filters

---

## 4.7 Chats List
### UI sections
1. Header
2. Search in chats
3. Filter chips (all, unread, favourites)
4. Chat rows with avatar, last message, time, unread count
5. Swipe actions (favorite and delete)

### Outbound interactions
- Chats List -> Chat Detail

### Data and behavior
- fetch chats
- fetch unread counts
- fetch last message delivery/read state
- manage favourite chat ids

---

## 4.8 Chat Detail
### UI sections
1. Conversation header with context item/user
2. Message list
3. Composer (text, optional attachments/voice)
4. Context actions (view item, rate seller where applicable)

### Outbound interactions
- Chat Detail -> Marketplace Detail (context jump)
- Chat Detail -> Rate Seller (if transaction context allows)

### Data and behavior
- realtime message stream
- send/receive messages
- read status updates

---

## 4.9 My Bookings
### UI sections
1. Header
2. Two tabs: Bookings and Payments
3. Booking cards with status and amount due
4. Payment records list
5. Empty states with CTA back to listings

### Outbound interactions
- My Bookings -> Payment (unpaid)
- My Bookings -> Listing exploration

### Data needs
- bookings by student
- payment_records by student

---

## 4.10 Payment
### UI sections
1. Reservation fee summary card
2. Support contact panel
3. Payment method options
4. Alternative flow: upload payment proof
5. Phone input (for direct method)
6. Instructions block

### Outbound interactions
- Payment -> Payment Screenshot Upload
- Payment -> Rate Seller (on successful verified completion)
- Payment -> My Bookings

### Data and behavior
- booking + listing + owner lookup
- paywall settings resolution
- payment initiation/verification or proof-based flow

---

## 4.11 Payment Screenshot Upload
### UI sections
1. Proof upload input (image)
2. Payment metadata fields
3. Submit action and status feedback

### Outbound interactions
- Payment Screenshot Upload -> Rate Seller
- Payment Screenshot Upload -> My Bookings

### Data needs
- payment screenshot records
- booking or reference status update

---

## 4.12 Rate Seller
### UI sections
1. Seller summary
2. Star rating
3. Comment input
4. Submit

### Outbound interactions
- Rate Seller -> Previous flow return

### Data needs
- seller_ratings insert
- duplicate check by transaction context

---

## 4.13 Advertising Apply
### UI sections
1. Eligibility/intro card
2. Duration or campaign option inputs
3. Submit and status states

### Outbound interactions
- Apply Advertising -> Advertising Dashboard

### Data needs
- advertising application create
- admin notification trigger

---

## 4.14 Advertising Dashboard
### UI sections
1. Current application status
2. Create/edit ad form
3. Ad performance cards (views, clicks, likes, comments)

### Outbound interactions
- Dashboard -> Apply Advertising (if no approved app)

### Data needs
- advertising_applications
- advertisements

---

## 4.15 Advertisement Detail
### UI sections
1. Ad hero media
2. Title and description
3. Interaction row (like, comment, share)
4. Comment feed
5. Contact advertiser action

### Outbound interactions
- Advertisement Detail -> Chat

### Data and behavior
- increment views
- likes/comments/shares create and remove
- open or create advertiser chat

---

## 4.16 Profile
### UI sections
1. User card with avatar and role badge
2. Appearance settings
3. Account actions
4. Student activity actions
5. Support actions
6. Legal links
7. Sign out and delete account

### Outbound interactions
- Profile -> Edit Profile
- Profile -> Change Password
- Profile -> Notifications
- Profile -> My Bookings
- Profile -> Advertising Dashboard
- Profile -> Favorites
- Profile -> Student Support Chat
- Profile -> Terms and Privacy

### Data and behavior
- profile updates
- theme preference
- account deletion workflow

---

## 4.17 Notifications
### UI sections
1. Filter tabs (all, unread)
2. Notification list
3. Mark read and delete actions

### Outbound interactions by notification type
- message -> Chat or Support Chat
- booking -> Payment or My Bookings
- marketplace -> Marketplace Detail
- listing -> Listings
- advertising -> Advertising Dashboard
- review -> User Reviews
- call/incoming_call -> Incoming Call or Active Call

### Data needs
- notifications table
- unread count
- deep-link payload parsing

---

## 4.18 Student Support Chat
### UI sections
1. Support header
2. Message timeline
3. Message composer

### Outbound interactions
- Back to profile or previous screen

### Data and behavior
- conversation id = student user id
- realtime support message stream
- mark read
- notify admin/agent support inbox on send

---

## 4.19 Favorites
### UI sections
1. Saved listing cards
2. Empty state and explore action

### Outbound interactions
- Favorites -> Listing Detail
- Favorites -> Listings

### Data needs
- favorites + listing joins

---

## 4.20 Ratings and Reviews / User Reviews
### UI sections
1. Average rating summary
2. Review list
3. Reply actions where applicable

### Outbound interactions
- Mostly back flow, with contextual links when available

### Data needs
- seller_ratings
- optional review replies

---

## 4.21 Calls (Incoming, Active, Room)
### UI sections
1. Incoming call accept/decline
2. Active call controls
3. Call room with stream and controls

### Outbound interactions
- Incoming -> Active/Room
- Active -> return to prior context on end

### Data and behavior
- call metadata from push payload
- call status synchronization

---

## 5) Interaction Matrix (Cross-Screen Behavior)

Core journeys you must preserve:

1. Discovery to booking
- Home/Listings/Search -> Listing Detail -> Book -> Payment -> My Bookings -> Rate Seller

2. Marketplace conversation loop
- Marketplace/Search -> Marketplace Detail -> Chat -> Rate Seller -> Reviews

3. Notification-driven navigation
- Notification tap -> Route by type -> Exact destination with context params

4. Advertising loop
- Home CTA -> Apply Advertising -> Advertising Dashboard -> Advertisement Detail -> Chat

5. Support loop
- Profile -> Support Chat -> Admin receives message -> Student gets replies in same conversation

6. Call loop
- Listing Detail or message context -> Call trigger -> Incoming/Active call flow

---

## 6) Data Contract Suggestions (Web API Layer)

Use normalized API contracts for stable UI rendering.

### 6.1 Listing card contract
- id
- title
- price
- location
- type
- bedrooms
- bathrooms
- total_rooms
- available_rooms
- images[0]
- university_proximity

### 6.2 Marketplace card contract
- id
- title
- description
- price
- condition
- images[0]
- sold
- created_at
- seller_id

### 6.3 Chat list contract
- id
- other_user { id, full_name, avatar_url }
- last_message
- last_message_at
- unread_count
- is_favourite
- last_message_status { sent|delivered|read }

### 6.4 Booking contract
- id
- listing { id, title, location, images }
- start_date
- end_date
- status
- total_price
- reservation_fee
- payment_status

### 6.5 Notification contract
- id
- type
- title
- message
- read
- created_at
- data { deep-link payload }

---

## 7) State and Event Rules

1. Refresh behavior
- Home/Listings/Marketplace/Chats/Bookings should support pull-to-refresh or equivalent refresh action.

2. Realtime behavior
- Chat, Support Chat, unread counters, and call state should subscribe to realtime updates.

3. Optimistic updates
- Favor optimistic UI for quick interactions (favorites, read state, likes), with rollback on failure.

4. Error handling
- Every screen needs explicit empty state and failure state with retry action.

5. Permission gating
- Marketplace upload actions must check seller access before navigation.

---

## 8) Design Parity Checklist

- Keep the same section order per screen
- Keep card/chip radii and spacing rhythm consistent
- Keep same icon semantics (home, chat, cart, notifications)
- Keep major call-to-action placement positions
- Keep ad and notice placements in equivalent feed positions
- Keep status badge colors consistent for pending/approved/rejected/paid
- Keep mobile-first usability (touch targets and sticky bottom actions)

---

## 9) Known Navigation Issues to Resolve Before Web Parity

Fix these in app and web specs so both stay aligned:

1. Bookings route naming mismatch
- Some flows navigate to Bookings while stack route is MyBookings.

2. Missing BookingDetail route
- MyBookings triggers BookingDetail but route is not defined.

3. Home filter param mismatch
- Home passes type while Listings expects university parameter.

---

## 10) Implementation Order (Recommended)

1. Build student shell and route guard
2. Implement Home + Listings + Listing Detail flow
3. Implement Marketplace + Marketplace Detail + access request
4. Implement Chats list + Chat detail with realtime
5. Implement My Bookings + Payment + proof upload
6. Implement Profile, Notifications, Support chat
7. Implement advertising and review screens
8. Implement call overlays and deep-link handlers
9. Run parity QA against this README checklist

---

## 11) QA Scenarios You Must Pass

1. From Home category chip, user lands in filtered Listings
2. From Listing Detail booking action, user reaches Payment and then Bookings
3. From Marketplace item, user can open chat and return to item context
4. Notification taps route correctly to destination screen with payload
5. Student support message appears in support conversation and receives admin reply in same thread
6. Unread badges update after reading chats/notifications
7. Access-locked student sees Request Access instead of Add Item
8. Empty and error states appear correctly on each feed page

---

## 12) Final Notes

If you mirror this structure and interaction model exactly, your website student experience will feel the same as the app while remaining web-native in responsiveness and routing.

Use this document as the source of truth for:
- UX structure
- navigation behavior
- screen interactions
- data contract expectations
