# 🚀 Supabase Setup Instructions

## ⚠️ IMPORTANT: Run Scripts in This Order

### Step 1: Enable Extensions
```sql
-- Run: 01_enable_extensions.sql
-- This enables UUID, PostGIS, and full-text search
```
✅ Expected: "Query executed successfully"

### Step 2: Create Tables
```sql
-- Run: 02_create_tables.sql
-- This creates all 10 database tables
```
✅ Expected: 10 tables created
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

### Step 3: Enable Row Level Security
```sql
-- Run: 03_row_level_security.sql
-- This sets up security policies
```
✅ Expected: RLS enabled on all tables

### Step 4: Create Functions & Triggers
```sql
-- Run: 04_functions_triggers.sql
-- This creates automation functions
```
✅ Expected: 12+ functions created

### Step 5: Enable Real-time
```sql
-- Run: 05_realtime_setup.sql
-- This enables real-time subscriptions
```
✅ Expected: Real-time enabled on 8+ tables

### Step 6: Setup Storage
```sql
-- Run: 06_storage_setup.sql
-- This creates storage buckets
```
✅ Expected: 5 storage buckets created
- listings
- marketplace
- avatars
- reviews
- chat

### Step 7: Seed Data (OPTIONAL)
```sql
-- Run: 07_seed_data_SAFE.sql (NOT 07_seed_data.sql)
-- This adds sample analytics data only
```
✅ Expected: Analytics data inserted

---

## ❌ Common Error: Foreign Key Constraint

### Error Message:
```
ERROR: insert or update on table "listings" violates foreign key constraint
Key (owner_id)=(00000000-0000-0000-0000-000000000000) is not present in table "users"
```

### Why This Happens:
You tried to run `07_seed_data.sql` which attempts to insert listings with a fake UUID that doesn't exist in the users table.

### Solution:
**DON'T run `07_seed_data.sql`** - Instead:

1. **Run `07_seed_data_SAFE.sql`** (analytics only)
2. **Create users through your app** (not SQL)
3. **Add listings through the app** (not SQL)

---

## ✅ Correct Setup Flow

### 1. Run SQL Scripts (Scripts 01-06 + 07_SAFE)
```bash
# In Supabase SQL Editor, run in order:
01_enable_extensions.sql
02_create_tables.sql
03_row_level_security.sql
04_functions_triggers.sql
05_realtime_setup.sql
06_storage_setup.sql
07_seed_data_SAFE.sql  # ← Use this one!
```

### 2. Start Your App
```bash
npm start
```

### 3. Create Test Accounts in App
- **Admin Account**: Use "Sign Up" → Select "Admin" role
- **Student Account**: Use "Sign Up" → Select "Student" role

### 4. Add Sample Data Through App
- **As Admin**: Use "Add Listing" screen to create properties
- **As Student**: Browse listings, add marketplace items

---

## 🔍 Verify Setup

### Check Tables
```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public'
ORDER BY table_name;
```
Expected: 10 tables

### Check RLS
```sql
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'public';
```
Expected: All tables have `rowsecurity = true`

### Check Storage Buckets
```sql
SELECT * FROM storage.buckets;
```
Expected: 5 buckets

### Check Functions
```sql
SELECT routine_name 
FROM information_schema.routines 
WHERE routine_schema = 'public'
ORDER BY routine_name;
```
Expected: 12+ functions

---

## 🎯 Quick Test

After setup, test in your app:

1. ✅ Create admin account
2. ✅ Create student account
3. ✅ Add a listing (as admin)
4. ✅ View listing (as student)
5. ✅ Check real-time updates

---

## 🐛 Troubleshooting

### Issue: Script fails with syntax error
**Solution**: Make sure you're running scripts in order

### Issue: RLS blocks my queries
**Solution**: Ensure you're authenticated in your app

### Issue: Storage upload fails
**Solution**: Check that storage buckets were created (script 06)

### Issue: Real-time not working
**Solution**: Verify script 05 ran successfully

---

## 📞 Need Help?

If you encounter issues:
1. Check which script failed
2. Read the error message carefully
3. Verify previous scripts ran successfully
4. Check Supabase logs in Dashboard

---

## ✨ Success Checklist

- [ ] All 6 main scripts executed (01-06)
- [ ] Safe seed data script executed (07_SAFE)
- [ ] 10 tables visible in Supabase
- [ ] 5 storage buckets created
- [ ] App starts without errors
- [ ] Can create accounts
- [ ] Can add listings (as admin)
- [ ] Can view listings (as student)

**Once all checked, you're ready to go! 🚀**
