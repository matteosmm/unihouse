# 🚀 UniHouse - Quick Reference Card

## ⚡ Quick Start (3 Steps)

```bash
# 1. Install dependencies
npm install --legacy-peer-deps

# 2. Run SQL scripts in Supabase Dashboard
# (Go to https://supabase.com/dashboard → SQL Editor)
# Run files from /supabase/ folder in order (01-07)

# 3. Start the app
npm start
```

---

## 🔑 Credentials (Already Configured!)

```typescript
// src/config/supabase.ts
URL: https://zyfingxkfudtltmdljgb.supabase.co
Key: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

---

## 📁 Key Files

| File | Purpose |
|------|---------|
| `App.tsx` | Main entry point |
| `src/config/supabase.ts` | Backend config ✅ |
| `src/context/AuthContext.tsx` | Authentication |
| `src/navigation/RootNavigator.tsx` | Navigation |
| `/supabase/*.sql` | Database scripts |

---

## 🗄️ SQL Scripts Order

```
1. 01_enable_extensions.sql      ← Extensions
2. 02_create_tables.sql          ← Tables (10)
3. 03_row_level_security.sql     ← Security
4. 04_functions_triggers.sql     ← Automation
5. 05_realtime_setup.sql         ← Real-time
6. 06_storage_setup.sql          ← Storage (5 buckets)
7. 07_seed_data.sql              ← Sample data (optional)
```

---

## 📊 Database Tables

```
✅ users              - User profiles
✅ listings           - Accommodations
✅ marketplace_items  - Products
✅ bookings           - Reservations
✅ favorites          - User favorites
✅ reviews            - Ratings
✅ messages           - Chat
✅ notifications      - Alerts
✅ activity_log       - Audit trail
✅ analytics          - Metrics
```

---

## 🎯 User Roles

### Student Account
- Browse listings
- Book accommodation
- Use marketplace
- View profile

### Admin Account
- Analytics dashboard
- Add listings
- Manage properties
- View all bookings

---

## 🔄 Real-time Features

```typescript
// Subscribe to listings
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

---

## 🎨 Theme Colors

```typescript
Primary:   #FF385C  (Vibrant Red)
Secondary: #00A699  (Teal)
Black:     #222222
Gray:      #767676
White:     #FFFFFF
```

---

## 📱 Navigation Structure

```
Auth Stack
├── Login
└── Register

Student Tabs
├── Home
├── Listings
├── Marketplace
└── Profile

Admin Tabs
├── Dashboard
├── Add Listing
├── Manage
└── Profile
```

---

## 🔐 Authentication

```typescript
// Sign Up
await supabase.auth.signUp({
  email: 'user@example.com',
  password: 'password'
});

// Sign In
await supabase.auth.signInWithPassword({
  email: 'user@example.com',
  password: 'password'
});

// Sign Out
await supabase.auth.signOut();
```

---

## 📸 Image Upload

```typescript
// Upload to storage
const { data, error } = await supabase.storage
  .from('listings')
  .upload(`${userId}/${Date.now()}.jpg`, file);

// Get public URL
const { data: urlData } = supabase.storage
  .from('listings')
  .getPublicUrl(data.path);
```

---

## 🔍 Search Functions

```typescript
// Search listings
const { data } = await supabase
  .rpc('search_listings', {
    search_query: 'apartment',
    p_type: 'apartment',
    p_university: 'CBU'
  });

// Search marketplace
const { data } = await supabase
  .rpc('search_marketplace_items', {
    search_query: 'laptop',
    p_category: 'electronics'
  });
```

---

## 📊 Analytics

```typescript
// Get admin analytics
const { data } = await supabase
  .rpc('get_admin_analytics');

console.log('Total revenue:', data[0].total_revenue);
console.log('Active students:', data[0].active_students);
```

---

## 🛠️ Common Commands

```bash
# Start dev server
npm start

# Clear cache
npm start -- --clear

# Android
npm run android

# iOS
npm run ios

# Install package
npm install <package> --legacy-peer-deps

# Build for production
eas build --platform android
eas build --platform ios
```

---

## 🐛 Troubleshooting

| Issue | Solution |
|-------|----------|
| Dependencies fail | Use `--legacy-peer-deps` |
| App won't start | Run `npm start -- --clear` |
| Supabase error | Check credentials in config |
| SQL script fails | Run scripts in order |
| RLS blocks query | Check user authentication |
| Images not loading | Verify storage buckets exist |

---

## 📚 Documentation Files

```
README.md                  - Main documentation
QUICKSTART.md             - 5-minute setup
SUPABASE_INTEGRATED.md    - Integration guide
DEPLOYMENT_READY.md       - Production checklist
PROJECT_STRUCTURE.md      - File organization
FEATURES.md               - Complete features
GETTING_STARTED.md        - Welcome guide
QUICK_REFERENCE.md        - This file
/supabase/README.md       - Database guide
```

---

## ✅ Verification Checklist

```
Database:
□ SQL scripts executed
□ 10 tables created
□ RLS enabled
□ Real-time active
□ Storage buckets created

App:
□ Dependencies installed
□ Credentials configured
□ App starts successfully
□ Authentication works
□ Navigation flows

Testing:
□ Admin account created
□ Student account created
□ Listings added
□ Real-time verified
```

---

## 🎯 Test Accounts

```
Admin:
Email: admin@test.com
Role: admin
University: CBU

Student:
Email: student@test.com
Role: student
University: CBU
```

---

## 📞 Quick Links

- **Supabase**: https://supabase.com/dashboard
- **Expo Docs**: https://docs.expo.dev
- **React Native**: https://reactnative.dev

---

## 🎉 Status

```
✅ App Built
✅ Supabase Integrated
✅ Real-time Enabled
✅ Documentation Complete
✅ Production Ready
```

---

**Keep this file handy for quick reference!** 📌
