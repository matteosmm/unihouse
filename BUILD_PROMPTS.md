# 🏗️ UniHouse Build Prompts & Development Guide

## 📋 **Complete Feature Requirements**

This document contains all the prompts and requirements used to build the UniHouse application.

---

## 🎯 **Project Overview**

**App Name:** UniHouse  
**Type:** React Native (Expo) with TypeScript  
**Backend:** Supabase (PostgreSQL)  
**Target Users:** University students and property owners in Zambia  
**Universities:** Copperbelt University (CBU) and Northrise University  

---

## 👥 **User Roles**

### **1. Student Account**
- Browse accommodation listings
- Search and filter properties
- Book accommodations
- Buy/sell items on marketplace
- Message property owners
- Save favorite listings
- Leave reviews and ratings
- View booking history
- Manage profile

### **2. Admin/Property Owner Account**
- Add and manage property listings
- View and manage bookings
- Approve/reject booking requests
- View analytics and revenue
- Manage marketplace items
- Message students
- View dashboard with statistics
- Manage property availability

---

## 🏠 **Core Features**

### **1. Authentication System**
```
PROMPT: Create a complete authentication system with:
- Sign up with email and password
- Email confirmation required
- Sign in functionality
- Password reset
- User profile creation (full name, university, role)
- Secure session management
- Auto-redirect based on user role (student/admin)
```

### **2. Property Listings**
```
PROMPT: Create a property listing system with:
- Add new listings (admin only)
- Edit existing listings
- Delete listings
- Upload multiple images (up to 5)
- Property details:
  * Title and description
  * Price (in Zambian Kwacha)
  * Location
  * Type (apartment, room, studio, house)
  * Bedrooms and bathrooms
  * Square meters
  * Amenities (WiFi, parking, security, etc.)
  * Furnished/unfurnished
  * Pets allowed
  * University proximity (CBU, Northrise, Both)
  * Available from date
  * Lease duration
- Featured listings
- View counter
- Favorites counter
```

### **3. Search & Filter**
```
PROMPT: Create a search system with:
- Search bar with real-time search
- Category filters (All, Listings, Marketplace, Rooms, Apartments)
- Filter by:
  * Price range
  * Location
  * Property type
  * Number of bedrooms
  * Amenities
  * University proximity
  * Availability
- Recent searches history
- Popular search tags
- Sort by: Price, Date, Popularity
```

### **4. Booking System**
```
PROMPT: Create a booking system with:
- Book accommodation for specific dates
- Booking status: pending, confirmed, cancelled, completed
- Payment status: unpaid, paid, refunded
- Booking details:
  * Start and end date
  * Total price calculation
  * Student information
  * Property information
  * Booking notes
- View booking history
- Cancel bookings
- Admin can approve/reject bookings
- Email notifications for booking updates
```

### **5. Marketplace**
```
PROMPT: Create a student marketplace with:
- Add items for sale
- Edit/delete own items
- Item categories:
  * Electronics
  * Books
  * Furniture
  * Clothing
  * Sports equipment
  * Other
- Item details:
  * Title and description
  * Price
  * Condition (new, like-new, good, fair, poor)
  * Images (up to 5)
  * Location
  * Negotiable price option
  * Delivery available option
- Mark items as sold
- View counter
- Favorites
- Contact seller
```

### **6. Favorites System**
```
PROMPT: Create a favorites system with:
- Save favorite listings
- Save favorite marketplace items
- View all favorites in one place
- Remove from favorites
- Quick access from any screen
- Favorites counter on items
```

### **7. Reviews & Ratings**
```
PROMPT: Create a review system with:
- Rate listings (1-5 stars)
- Write review comments
- Upload review images
- View all reviews for a listing
- Average rating display
- Helpful counter for reviews
- Edit/delete own reviews
- Only students who booked can review
```

### **8. Messaging System**
```
PROMPT: Create a messaging system with:
- Direct messages between students and property owners
- Conversation threads
- Send text messages
- Send images
- Read/unread status
- Real-time message updates
- Message notifications
- Conversation list with last message preview
```

### **9. Notifications**
```
PROMPT: Create a notification system with:
- Notification types:
  * Booking updates
  * New messages
  * Review received
  * Listing updates
  * System announcements
- Push notifications
- In-app notification center
- Mark as read/unread
- Delete notifications
- Notification badge counter
```

### **10. Admin Dashboard**
```
PROMPT: Create an admin dashboard with:
- Analytics cards showing:
  * Total listings
  * Total bookings
  * Total revenue (in Kwacha)
  * Active students
  * Marketplace items
- Quick actions:
  * Add listing
  * Add marketplace item
  * View bookings
  * View analytics
- Recent activity feed
- Revenue charts
- Booking trends
- University distribution
- Pull to refresh
```

### **11. Profile Management**
```
PROMPT: Create profile management with:
- View profile information
- Edit profile:
  * Full name
  * Email
  * Phone number
  * Bio
  * University
  * Avatar/profile picture
- Change password
- Sign out
- Delete account
- View statistics (for students: bookings, favorites, reviews)
```

### **12. Image Upload & Storage**
```
PROMPT: Create image management with:
- Upload images from camera or gallery
- Image compression
- Multiple image selection
- Image preview
- Delete images
- Storage buckets:
  * Listings images (5MB limit)
  * Marketplace images (5MB limit)
  * Avatars (2MB limit)
  * Review images (3MB limit)
  * Chat images (5MB limit)
- Supported formats: JPEG, PNG, WebP
```

---

## 🎨 **UI/UX Requirements**

### **Design System**
```
PROMPT: Create a beautiful, modern design with:
- Color scheme:
  * Primary: Maroon/Burgundy (#8B0000)
  * Secondary: Gold/Yellow (#FFD700)
  * Accent colors for different sections
  * Dark mode support (optional)
- Typography:
  * Clear hierarchy
  * Readable font sizes
  * Bold headings
- Spacing:
  * Consistent padding and margins
  * Proper whitespace
- Components:
  * Gradient backgrounds
  * Rounded corners
  * Shadows and elevation
  * Smooth animations
  * Loading states
  * Empty states
  * Error states
```

### **Navigation**
```
PROMPT: Create navigation with:
- Bottom tab navigation for students:
  * Home
  * Search
  * Listings
  * Marketplace
  * Profile
- Bottom tab navigation for admins:
  * Dashboard
  * Listings
  * Bookings
  * Profile
- Stack navigation for detail screens
- Smooth transitions
- Back button handling
- Deep linking support
```

### **Screens Layout**
```
PROMPT: Create these screens:

STUDENT SCREENS:
1. Home Screen
   - Welcome banner
   - Featured listings
   - Quick stats
   - Recent listings
   - Categories

2. Search Screen
   - Search bar
   - Category filters
   - Recent searches
   - Popular tags
   - Search results

3. Listings Screen
   - Grid/list view toggle
   - Filter button
   - Sort options
   - Listing cards with images
   - Load more pagination

4. Listing Detail Screen
   - Image carousel
   - Property details
   - Amenities list
   - Map location
   - Reviews section
   - Book button
   - Contact owner button
   - Share button

5. Marketplace Screen
   - Category tabs
   - Item cards
   - Filter and sort
   - Search within marketplace

6. Item Detail Screen
   - Image carousel
   - Item details
   - Seller information
   - Contact seller button
   - Mark as favorite

7. Profile Screen
   - User information
   - Statistics
   - My bookings
   - My favorites
   - My reviews
   - Settings

8. Bookings Screen
   - Upcoming bookings
   - Past bookings
   - Booking details
   - Cancel booking option

9. Messages Screen
   - Conversation list
   - Chat interface
   - Send messages
   - Image sharing

10. Notifications Screen
    - Notification list
    - Mark all as read
    - Delete notifications

ADMIN SCREENS:
1. Dashboard Screen
   - Analytics cards
   - Quick actions
   - Recent activity
   - Charts and graphs

2. Add Listing Screen
   - Form with all property details
   - Image upload
   - Preview before submit

3. Manage Listings Screen
   - List of all listings
   - Edit/delete options
   - Toggle availability

4. Manage Bookings Screen
   - Pending bookings
   - Confirmed bookings
   - Booking details
   - Approve/reject buttons

5. Analytics Screen
   - Detailed charts
   - Revenue breakdown
   - Booking trends
   - User statistics

AUTH SCREENS:
1. Login Screen
   - Email and password fields
   - Sign in button
   - Forgot password link
   - Sign up link

2. Register Screen
   - Full name
   - Email
   - University selection
   - Account type (Student/Admin)
   - Password and confirm password
   - Sign up button
   - Email confirmation popup

3. Forgot Password Screen
   - Email input
   - Reset password button
```

---

## 🗄️ **Database Schema**

### **Supabase Tables**
```
PROMPT: Create these database tables:

1. users
   - id (UUID, primary key, references auth.users)
   - email (TEXT, unique)
   - full_name (TEXT)
   - role (TEXT: 'student' or 'admin')
   - university (TEXT: 'CBU' or 'Northrise')
   - phone (TEXT)
   - bio (TEXT)
   - avatar_url (TEXT)
   - created_at (TIMESTAMP)
   - updated_at (TIMESTAMP)
   - last_seen (TIMESTAMP)

2. listings
   - id (UUID, primary key)
   - title (TEXT)
   - description (TEXT)
   - price (DECIMAL)
   - location (TEXT)
   - type (TEXT: apartment, room, studio, house)
   - amenities (TEXT[])
   - images (TEXT[])
   - available (BOOLEAN)
   - bedrooms (INTEGER)
   - bathrooms (INTEGER)
   - square_meters (INTEGER)
   - furnished (BOOLEAN)
   - pets_allowed (BOOLEAN)
   - owner_id (UUID, foreign key to users)
   - university_proximity (TEXT: CBU, Northrise, Both)
   - is_featured (BOOLEAN)
   - views_count (INTEGER)
   - favorites_count (INTEGER)
   - available_from (DATE)
   - lease_duration (TEXT)
   - created_at (TIMESTAMP)
   - updated_at (TIMESTAMP)

3. marketplace_items
   - id (UUID, primary key)
   - title (TEXT)
   - description (TEXT)
   - price (DECIMAL)
   - category (TEXT: electronics, books, furniture, clothing, sports, other)
   - images (TEXT[])
   - condition (TEXT: new, like-new, good, fair, poor)
   - seller_id (UUID, foreign key to users)
   - sold (BOOLEAN)
   - negotiable (BOOLEAN)
   - delivery_available (BOOLEAN)
   - location (TEXT)
   - views_count (INTEGER)
   - favorites_count (INTEGER)
   - created_at (TIMESTAMP)
   - updated_at (TIMESTAMP)

4. bookings
   - id (UUID, primary key)
   - listing_id (UUID, foreign key to listings)
   - student_id (UUID, foreign key to users)
   - start_date (DATE)
   - end_date (DATE)
   - total_price (DECIMAL)
   - status (TEXT: pending, confirmed, cancelled, completed)
   - payment_status (TEXT: unpaid, paid, refunded)
   - notes (TEXT)
   - created_at (TIMESTAMP)
   - updated_at (TIMESTAMP)

5. favorites
   - id (UUID, primary key)
   - user_id (UUID, foreign key to users)
   - listing_id (UUID, foreign key to listings, nullable)
   - marketplace_item_id (UUID, foreign key to marketplace_items, nullable)
   - created_at (TIMESTAMP)

6. reviews
   - id (UUID, primary key)
   - reviewer_id (UUID, foreign key to users)
   - listing_id (UUID, foreign key to listings, nullable)
   - marketplace_item_id (UUID, foreign key to marketplace_items, nullable)
   - rating (INTEGER, 1-5)
   - comment (TEXT)
   - images (TEXT[])
   - helpful_count (INTEGER)
   - created_at (TIMESTAMP)
   - updated_at (TIMESTAMP)

7. messages
   - id (UUID, primary key)
   - sender_id (UUID, foreign key to users)
   - receiver_id (UUID, foreign key to users)
   - conversation_id (UUID)
   - content (TEXT)
   - images (TEXT[])
   - read (BOOLEAN)
   - created_at (TIMESTAMP)

8. notifications
   - id (UUID, primary key)
   - user_id (UUID, foreign key to users)
   - type (TEXT: booking, message, review, listing, system)
   - title (TEXT)
   - message (TEXT)
   - data (JSONB)
   - read (BOOLEAN)
   - created_at (TIMESTAMP)

9. activity_log
   - id (UUID, primary key)
   - user_id (UUID, foreign key to users)
   - action (TEXT)
   - entity_type (TEXT)
   - entity_id (UUID)
   - metadata (JSONB)
   - created_at (TIMESTAMP)

10. analytics
    - id (UUID, primary key)
    - date (DATE)
    - metric_type (TEXT)
    - metric_value (DECIMAL)
    - metadata (JSONB)
    - created_at (TIMESTAMP)
```

### **Row Level Security (RLS)**
```
PROMPT: Implement RLS policies:
- Users can view all profiles but only update their own
- Students can view available listings
- Admins can manage their own listings
- Users can only view their own bookings
- Users can only manage their own favorites
- Anyone can view reviews
- Users can only view their own messages
- Users can only view their own notifications
- Admins can view analytics
```

### **Storage Buckets**
```
PROMPT: Create storage buckets:
- listings (5MB limit, public)
- marketplace (5MB limit, public)
- avatars (2MB limit, public)
- reviews (3MB limit, public)
- chat (5MB limit, private)

With policies:
- Anyone can view public images
- Users can upload to their own folders
- Users can delete their own images
```

---

## 🔧 **Technical Requirements**

### **Dependencies**
```
PROMPT: Install these packages:
- @react-navigation/native
- @react-navigation/bottom-tabs
- @react-navigation/stack
- @supabase/supabase-js
- expo-image-picker
- expo-linear-gradient
- @react-native-picker/picker
- react-native-gesture-handler
- react-native-safe-area-context
- react-native-screens
```

### **Configuration**
```
PROMPT: Set up:
- Supabase client configuration
- Environment variables for API keys
- TypeScript types for all data models
- Context providers for:
  * Authentication
  * Theme
  * Notifications
- Error handling
- Loading states
- Offline support (optional)
```

---

## 🚀 **Deployment Requirements**

### **Pre-Deployment Checklist**
```
PROMPT: Ensure:
- All SQL scripts run successfully
- All tables created with proper relationships
- RLS policies enabled and tested
- Storage buckets created
- Email confirmation enabled
- App builds without errors
- All navigation works
- Images upload successfully
- Authentication flows work
- Database queries optimized
```

### **Testing**
```
PROMPT: Test:
- Sign up and email confirmation
- Sign in and sign out
- Add listing (admin)
- Browse listings (student)
- Book accommodation
- Add marketplace item
- Send messages
- Leave reviews
- Upload images
- Search functionality
- Filters and sorting
- Notifications
- Profile updates
```

---

## 📝 **Additional Features (Future)**

### **Phase 2 Features**
```
- Payment integration (Mobile Money, Airtel Money)
- Map integration for property locations
- Virtual tours (360° images)
- Chat bot for common questions
- Push notifications (Expo Notifications)
- Dark mode
- Multi-language support (English, Bemba, Nyanja)
- Social media sharing
- Referral system
- Loyalty points
- Advanced analytics
- Export reports (PDF)
- Bulk operations for admins
```

---

## 🐛 **Known Issues & Fixes**

### **Issue 1: RLS Policy Error**
```
Error: "new row violates row-level security policy for table 'users'"
Fix: Run DISABLE_RLS_TEMP.sql or FIX_RLS_POLICY.sql
```

### **Issue 2: Navigation Error**
```
Error: "The action 'NAVIGATE' with payload {"name":"Search"} was not handled"
Fix: Create SearchScreen.tsx and add to StudentTabs
```

### **Issue 3: Email Confirmation**
```
Issue: Users don't know to check email after sign up
Fix: Added popup showing "Check Your Email!" message
```

---

## 📚 **Documentation Files**

- `README.md` - Project overview
- `SUPABASE_INTEGRATED.md` - Supabase setup guide
- `DEPLOYMENT_READY.md` - Deployment checklist
- `TROUBLESHOOTING.md` - Common issues and fixes
- `QUICK_REFERENCE.md` - Quick commands
- `BUILD_PROMPTS.md` - This file

---

## ✅ **Build Status**

### **Completed Features:**
- ✅ Authentication system
- ✅ User profiles
- ✅ Property listings
- ✅ Search functionality
- ✅ Marketplace
- ✅ Favorites
- ✅ Admin dashboard
- ✅ Email confirmation
- ✅ Database schema
- ✅ RLS policies
- ✅ Storage buckets
- ✅ Navigation
- ✅ UI/UX design

### **In Progress:**
- ⏳ Booking system (UI ready, needs backend integration)
- ⏳ Messaging system (UI ready, needs real-time)
- ⏳ Reviews system (UI ready, needs backend)
- ⏳ Notifications (UI ready, needs push notifications)

### **To Do:**
- ⬜ Payment integration
- ⬜ Map integration
- ⬜ Advanced search
- ⬜ Analytics charts
- ⬜ Email templates customization

---

## 🎯 **Success Criteria**

The app is considered complete when:
1. ✅ Users can sign up and sign in
2. ✅ Students can browse and search listings
3. ⏳ Students can book accommodations
4. ✅ Admins can add and manage listings
5. ✅ Users can use the marketplace
6. ⏳ Users can message each other
7. ⏳ Users can leave reviews
8. ✅ Dashboard shows analytics
9. ✅ All images upload successfully
10. ✅ App is responsive and beautiful

---

**Built with ❤️ for Zambian University Students**

**Version:** 1.0.0  
**Last Updated:** November 4, 2025  
**Developer:** AI Assistant + User Collaboration
