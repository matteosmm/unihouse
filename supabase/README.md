# UniHouse Supabase Database Setup

Complete SQL scripts for setting up the UniHouse database with real-time and collaborative features.

## 📋 Setup Order

Run these SQL scripts in your Supabase SQL Editor **in this exact order**:

### 1️⃣ Enable Extensions
**File:** `01_enable_extensions.sql`
- Enables UUID generation
- Enables PostGIS for location features
- Enables full-text search

### 2️⃣ Create Tables
**File:** `02_create_tables.sql`
- Creates all database tables
- Sets up relationships and constraints
- Adds indexes for performance
- Creates 10 main tables:
  - users
  - listings
  - marketplace_items
  - bookings
  - favorites
  - reviews
  - messages
  - notifications
  - activity_log
  - analytics

### 3️⃣ Row Level Security
**File:** `03_row_level_security.sql`
- Enables RLS on all tables
- Creates security policies
- Role-based access control
- Protects user data

### 4️⃣ Functions & Triggers
**File:** `04_functions_triggers.sql`
- Auto-update timestamps
- Update counters automatically
- Create notifications
- Log activities
- Search functions
- Analytics functions

### 5️⃣ Real-time Setup
**File:** `05_realtime_setup.sql`
- Enables real-time subscriptions
- User presence tracking
- Typing indicators
- Collaborative viewing
- Live price updates
- Booking conflict prevention

### 6️⃣ Storage Setup
**File:** `06_storage_setup.sql`
- Creates storage buckets
- Sets up storage policies
- Configures image uploads
- 5 buckets:
  - listings (5MB limit)
  - marketplace (5MB limit)
  - avatars (2MB limit)
  - reviews (3MB limit)
  - chat (5MB limit)

### 7️⃣ Seed Data (Optional)
**File:** `07_seed_data_SAFE.sql` ⚠️ **Use this one!**
- Sample analytics data only
- Safe to run without users
- **DON'T use** `07_seed_data.sql` (will cause foreign key errors)
- Add listings through the app instead

## 🚀 Quick Setup

### Option 1: Run All Scripts
```sql
-- Copy and paste each file content in order into Supabase SQL Editor
-- Execute one at a time
```

### Option 2: Use Supabase CLI
```bash
# If you have Supabase CLI installed
supabase db reset
supabase db push
```

## ✅ Verification Checklist

After running all scripts, verify:

- [ ] All 10 tables created
- [ ] RLS enabled on all tables
- [ ] Indexes created
- [ ] Functions working
- [ ] Triggers active
- [ ] Real-time enabled
- [ ] Storage buckets created
- [ ] Storage policies set

### Test Queries

```sql
-- Check tables
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public';

-- Check RLS
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public';

-- Check functions
SELECT routine_name 
FROM information_schema.routines 
WHERE routine_schema = 'public';

-- Check storage buckets
SELECT * FROM storage.buckets;
```

## 🔐 Security Features

### Row Level Security (RLS)
- ✅ Students can only see their own bookings
- ✅ Admins can only modify their own listings
- ✅ Users can only update their own profiles
- ✅ Messages are private between sender/receiver

### Storage Security
- ✅ Public read access for images
- ✅ Authenticated write access
- ✅ File size limits enforced
- ✅ MIME type restrictions

## 🔄 Real-time Features

### Enabled Tables
- `listings` - Live property updates
- `marketplace_items` - Live marketplace updates
- `bookings` - Instant booking notifications
- `messages` - Real-time chat
- `notifications` - Push notifications
- `favorites` - Collaborative favorites
- `reviews` - Live reviews
- `user_presence` - Online status

### Collaborative Features
- **Typing Indicators**: See when someone is typing
- **Active Viewers**: See who's viewing a listing
- **Price Alerts**: Get notified of price changes
- **Availability Alerts**: Know when properties become available
- **Booking Conflicts**: Prevent double bookings in real-time

## 📊 Database Schema

### Core Tables

#### users
- User profiles and authentication
- Role: student or admin
- University: CBU or Northrise

#### listings
- Accommodation properties
- Owner relationship
- Availability tracking
- View and favorite counts

#### marketplace_items
- Student marketplace
- Category-based
- Condition tracking
- Sold status

#### bookings
- Reservation system
- Date range validation
- Status tracking
- Payment status

#### favorites
- User favorites
- Supports listings and marketplace
- Real-time sync

#### reviews
- Rating system (1-5 stars)
- Comments and images
- Helpful count

#### messages
- Real-time chat
- Conversation tracking
- Read status

#### notifications
- Push notifications
- Type categorization
- Read tracking

#### activity_log
- User activity tracking
- Audit trail
- Metadata storage

#### analytics
- Daily metrics
- Admin dashboard data
- Revenue tracking

## 🛠️ Helper Functions

### Search Functions
```sql
-- Search listings
SELECT * FROM public.search_listings(
  'apartment',  -- search query
  'apartment',  -- type filter
  'CBU',        -- university filter
  1000,         -- min price
  3000          -- max price
);

-- Search marketplace
SELECT * FROM public.search_marketplace_items(
  'laptop',      -- search query
  'electronics', -- category filter
  'good',        -- condition filter
  500,           -- min price
  5000           -- max price
);
```

### Analytics Functions
```sql
-- Get admin analytics
SELECT * FROM public.get_admin_analytics();

-- Get user statistics
SELECT * FROM public.get_user_statistics('user-uuid-here');
```

### Real-time Functions
```sql
-- Toggle favorite
SELECT public.sync_favorite('listing', 'listing-uuid-here');

-- Broadcast notification
SELECT public.broadcast_notification(
  'user-uuid',
  'booking',
  'New Booking',
  'You have a new booking request',
  '{"booking_id": "uuid"}'::jsonb
);

-- Increment view count
SELECT public.increment_view_count('listing', 'listing-uuid-here');
```

## 🔧 Maintenance

### Cleanup Functions
Run periodically to clean up old data:

```sql
-- Clean up old typing indicators
SELECT public.cleanup_typing_indicators();

-- Clean up inactive viewers
SELECT public.cleanup_inactive_viewers();
```

### Backup
```bash
# Backup database
supabase db dump -f backup.sql

# Restore database
supabase db reset
psql -f backup.sql
```

## 📱 App Integration

Your app is already configured with these credentials:
- **URL**: `https://zyfingxkfudtltmdljgb.supabase.co`
- **Anon Key**: (configured in `src/config/supabase.ts`)

### Real-time Subscriptions Example

```typescript
// Subscribe to new listings
supabase
  .channel('listings')
  .on('postgres_changes', 
    { event: 'INSERT', schema: 'public', table: 'listings' },
    (payload) => console.log('New listing:', payload)
  )
  .subscribe();

// Subscribe to messages
supabase
  .channel('messages')
  .on('postgres_changes',
    { event: 'INSERT', schema: 'public', table: 'messages' },
    (payload) => console.log('New message:', payload)
  )
  .subscribe();
```

## 🐛 Troubleshooting

### Issue: Scripts fail to run
**Solution**: Run scripts in order, check for errors in each step

### Issue: RLS blocks queries
**Solution**: Ensure user is authenticated and has proper role

### Issue: Real-time not working
**Solution**: Check that tables are added to `supabase_realtime` publication

### Issue: Storage upload fails
**Solution**: Verify bucket exists and user has proper permissions

## 📚 Additional Resources

- [Supabase Documentation](https://supabase.com/docs)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
- [Row Level Security Guide](https://supabase.com/docs/guides/auth/row-level-security)
- [Real-time Guide](https://supabase.com/docs/guides/realtime)

## 🎉 You're All Set!

Your database is now configured with:
- ✅ Complete schema
- ✅ Security policies
- ✅ Real-time features
- ✅ Collaborative tools
- ✅ Storage buckets
- ✅ Helper functions

Start building your app! 🚀
