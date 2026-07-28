# Listings Not Showing - Debug Guide

## Changes Made ✅

### 1. **Fixed Query to Include 'Both' Listings**
**Problem:** Listings with `university_proximity = 'Both'` were not showing up

**Before:**
```typescript
.eq('university_proximity', 'CBU')  // Only exact match
```

**After:**
```typescript
.in('university_proximity', ['CBU', 'Both'])  // Includes both values
```

### 2. **Added Loading Indicator**
- Shows spinner while fetching listings
- Displays "Loading listings..." message

### 3. **Added Empty State**
- Shows helpful message when no listings found
- Displays icon and text: "No Listings Available"

---

## How to Check if Listings Are Showing

### Step 1: Restart the App
```bash
# Stop the server (Ctrl+C)
npm start
```

### Step 2: Open Listings Tab
1. Open the app
2. Navigate to "Listings" tab (bottom navigation)
3. Watch for:
   - Loading spinner (should appear briefly)
   - Then listings should appear
   - OR "No Listings Available" message

### Step 3: Check Console Logs
Look for these messages in your terminal:

**Success (Listings Found):**
```
Fetching listings...
CBU listings fetched: 5
Northrise listings fetched: 3
```

**No Listings:**
```
Fetching listings...
CBU listings fetched: 0
Northrise listings fetched: 0
```

**Error:**
```
Fetching listings...
CBU listings error: { message: "..." }
```

---

## Common Issues & Solutions

### Issue 1: "No Listings Available" Shows
**Cause:** Database has no listings OR all listings have `available = false`

**Solution:**
1. Check your Supabase database
2. Go to Table Editor → listings
3. Verify:
   - ✅ Listings exist
   - ✅ `available` column = `true`
   - ✅ `university_proximity` = 'CBU', 'Northrise', or 'Both'

**Quick Fix SQL:**
```sql
-- Check if listings exist
SELECT COUNT(*) FROM listings;

-- Check available listings
SELECT id, title, available, university_proximity 
FROM listings 
WHERE available = true;

-- Make all listings available (for testing)
UPDATE listings SET available = true;
```

### Issue 2: Loading Spinner Never Stops
**Cause:** Query is failing silently

**Solution:**
1. Check console for error messages
2. Verify Supabase connection
3. Check RLS (Row Level Security) policies

**Check RLS:**
```sql
-- View RLS policies
SELECT * FROM pg_policies WHERE tablename = 'listings';

-- Temporarily disable RLS for testing
ALTER TABLE listings DISABLE ROW LEVEL SECURITY;

-- Re-enable after testing
ALTER TABLE listings ENABLE ROW LEVEL SECURITY;
```

### Issue 3: Only Some Listings Show
**Cause:** Filtering by `available = true` or `university_proximity`

**Check:**
```sql
-- See all listings and their status
SELECT 
  id,
  title,
  available,
  university_proximity,
  created_at
FROM listings
ORDER BY created_at DESC;

-- See what would be fetched for CBU
SELECT * FROM listings 
WHERE available = true 
AND university_proximity IN ('CBU', 'Both');

-- See what would be fetched for Northrise
SELECT * FROM listings 
WHERE available = true 
AND university_proximity IN ('Northrise', 'Both');
```

### Issue 4: Database Connection Error
**Cause:** Supabase credentials incorrect

**Solution:**
1. Check `.env` file has correct Supabase URL and key
2. Verify `src/config/supabase.ts` is configured
3. Test connection:

```typescript
// Add this temporarily to test connection
const testConnection = async () => {
  const { data, error } = await supabase.from('listings').select('count');
  console.log('Connection test:', { data, error });
};
```

---

## What You Should See

### Loading State:
```
┌─────────────────────┐
│  [👤]  Listings [♡] │
├─────────────────────┤
│                     │
│        ⏳           │
│  Loading listings...│
│                     │
└─────────────────────┘
```

### With Listings:
```
┌─────────────────────┐
│  [👤]  Listings [♡] │
├─────────────────────┤
│ Copperbelt University│
│ ┌─────────────────┐ │
│ │ 2BR Apartment   │ │
│ │ K1,500/month    │ │
│ └─────────────────┘ │
│                     │
│ Northrise University│
│ ┌─────────────────┐ │
│ │ Studio Room     │ │
│ │ K800/month      │ │
│ └─────────────────┘ │
└─────────────────────┘
```

### No Listings:
```
┌─────────────────────┐
│  [👤]  Listings [♡] │
├─────────────────────┤
│                     │
│        🏠           │
│ No Listings Available│
│ Check back later for│
│   new properties    │
│                     │
└─────────────────────┘
```

---

## Testing Checklist

- [ ] App starts without errors
- [ ] Navigate to Listings tab
- [ ] Loading spinner appears
- [ ] Console shows "Fetching listings..."
- [ ] Console shows count of listings fetched
- [ ] Listings appear OR "No Listings Available" shows
- [ ] Can scroll through listings
- [ ] Can click on a listing to view details

---

## Create Test Listing

If you have no listings, create one for testing:

```sql
INSERT INTO listings (
  title,
  description,
  price,
  location,
  type,
  amenities,
  images,
  phone_numbers,
  available,
  bedrooms,
  bathrooms,
  total_rooms,
  available_rooms,
  owner_id,
  university_proximity
) VALUES (
  'Test Apartment',
  'A nice 2-bedroom apartment near campus',
  1500,
  'Riverside, Kitwe',
  'apartment',
  ARRAY['WiFi', 'Parking', 'Security'],
  ARRAY['https://via.placeholder.com/400x250'],
  ARRAY['+260-XXX-XXXXXX'],
  true,
  2,
  1,
  5,
  5,
  'YOUR_USER_ID_HERE',
  'Both'
);
```

---

## Expected Console Output

### Successful Load:
```
Fetching listings...
CBU listings fetched: 3
Northrise listings fetched: 2
```

### Empty Database:
```
Fetching listings...
CBU listings fetched: 0
Northrise listings fetched: 0
```

### Error:
```
Fetching listings...
CBU listings error: {
  message: "relation 'listings' does not exist",
  code: "42P01"
}
```

---

## Quick Fixes

### Fix 1: Make All Listings Available
```sql
UPDATE listings SET available = true;
```

### Fix 2: Set University Proximity
```sql
UPDATE listings SET university_proximity = 'Both' WHERE university_proximity IS NULL;
```

### Fix 3: Add Room Availability (if missing)
```sql
UPDATE listings 
SET 
  total_rooms = bedrooms,
  available_rooms = bedrooms
WHERE total_rooms IS NULL;
```

### Fix 4: Check RLS Policies
```sql
-- Allow public read access (for testing)
CREATE POLICY "Allow public read" ON listings FOR SELECT USING (true);
```

---

## Summary

**The listings query now:**
- ✅ Includes 'Both' university proximity
- ✅ Shows loading indicator
- ✅ Shows empty state if no listings
- ✅ Has detailed console logging

**Next Steps:**
1. Restart app
2. Check console logs
3. Verify database has listings
4. Check RLS policies if needed

**If still not showing, the issue is likely:**
- No listings in database
- RLS blocking access
- Supabase connection issue

Check console logs for exact error!
