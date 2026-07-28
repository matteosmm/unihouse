# Ndola Campus & Room Availability Update

## Changes Made ✅

### 1. **Added Ndola Campus Option**
Admins can now specify if a listing is near:
- **CBU (Copperbelt University)**
- **Northrise University**
- **Ndola Campus** ← NEW
- **All Campuses** (shows in all sections)

### 2. **Added Total Rooms Field**
Admins now specify how many rooms are available for booking:
- **Total Rooms Available** - Number of rooms that can be booked
- System automatically tracks available rooms as bookings are made
- When all rooms are booked, listing becomes unavailable

---

## Files Modified

### 1. **`src/types/index.ts`**
```typescript
university_proximity: 'CBU' | 'Northrise' | 'Ndola' | 'Both';
```
Added 'Ndola' as a valid option.

### 2. **`src/screens/admin/AddListingScreen.tsx`**
**Added:**
- Ndola Campus option in dropdown
- Total Rooms input field
- Auto-sets `available_rooms = total_rooms` on creation

**Form now includes:**
```
University Proximity:
☑ All Campuses
☑ CBU (Copperbelt University)
☑ Northrise University
☑ Ndola Campus ← NEW

Total Rooms Available: [input field] ← NEW
```

### 3. **`src/screens/student/ListingsScreen.tsx`**
**Added:**
- Ndola listings state
- Fetch query for Ndola listings
- Display section for "Ndola Campus"

**Now shows 3 sections:**
1. Copperbelt University
2. Northrise University
3. Ndola Campus ← NEW

---

## Database Migration Required ⚠️

### File: `ADD_NDOLA_CAMPUS.sql`

Run this SQL in Supabase to allow 'Ndola' value:

```sql
-- Update constraint to include Ndola
ALTER TABLE listings 
DROP CONSTRAINT IF EXISTS listings_university_proximity_check;

ALTER TABLE listings 
ADD CONSTRAINT listings_university_proximity_check 
CHECK (university_proximity IN ('CBU', 'Northrise', 'Ndola', 'Both'));
```

---

## How It Works

### Admin Creating Listing:

**Step 1: Fill Basic Info**
- Title, Description, Price, Location

**Step 2: Select Property Type**
- Apartment, Room, or House

**Step 3: Enter Room Details**
- Bedrooms: 2
- Bathrooms: 1
- **Total Rooms Available: 5** ← NEW FIELD

**Step 4: Select Campus**
```
University Proximity:
┌─────────────────────────────┐
│ All Campuses                │
│ CBU (Copperbelt University) │
│ Northrise University        │
│ Ndola Campus               │ ← NEW OPTION
└─────────────────────────────┘
```

**Step 5: Submit**
- Listing created with:
  - `total_rooms = 5`
  - `available_rooms = 5`
  - `university_proximity = 'Ndola'`

### Student Viewing Listings:

**Listings Screen Shows 3 Sections:**

```
┌─────────────────────────────┐
│ Copperbelt University       │
│ [Listing 1] [Listing 2]     │
├─────────────────────────────┤
│ Northrise University        │
│ [Listing 3] [Listing 4]     │
├─────────────────────────────┤
│ Ndola Campus               │ ← NEW SECTION
│ [Listing 5] [Listing 6]     │
└─────────────────────────────┘
```

### Booking Flow:

1. Student books a room
2. `available_rooms` decreases: 5 → 4
3. Listing still shows (4 rooms left)
4. More bookings: 4 → 3 → 2 → 1
5. Last room booked: 1 → 0
6. Listing becomes unavailable (hidden)

---

## Example Scenarios

### Scenario 1: Listing Near All Campuses
```
Admin sets: "All Campuses"
Result: Shows in CBU, Northrise, AND Ndola sections
```

### Scenario 2: Listing Near Ndola Only
```
Admin sets: "Ndola Campus"
Result: Shows ONLY in Ndola Campus section
```

### Scenario 3: Listing with 3 Rooms
```
Admin sets: Total Rooms = 3
Student 1 books: available_rooms = 2
Student 2 books: available_rooms = 1
Student 3 books: available_rooms = 0 (listing hidden)
```

---

## Console Logs

When fetching listings, you'll now see:

```
Fetching listings...
CBU listings fetched: 5
Northrise listings fetched: 3
Ndola listings fetched: 2  ← NEW
```

---

## Testing Checklist

### Database:
- [ ] Run `ADD_NDOLA_CAMPUS.sql` migration
- [ ] Verify constraint allows 'Ndola'
- [ ] Check existing listings still work

### Admin Panel:
- [ ] Open Add Listing screen
- [ ] See "Ndola Campus" in dropdown
- [ ] See "Total Rooms Available" field
- [ ] Create test listing with Ndola
- [ ] Verify it saves correctly

### Student View:
- [ ] Open Listings tab
- [ ] See "Ndola Campus" section
- [ ] Verify Ndola listings appear
- [ ] Check "All Campuses" listings show in all 3 sections
- [ ] Open listing detail
- [ ] See "X/Y Available" rooms display

### Booking:
- [ ] Book a room
- [ ] Check available_rooms decreased
- [ ] Book all rooms
- [ ] Verify listing becomes unavailable

---

## SQL Queries for Testing

### Check Ndola Listings:
```sql
SELECT id, title, university_proximity, total_rooms, available_rooms
FROM listings
WHERE university_proximity = 'Ndola';
```

### Check All Campus Listings:
```sql
SELECT id, title, university_proximity, total_rooms, available_rooms
FROM listings
WHERE university_proximity = 'Both';
```

### View Room Availability:
```sql
SELECT 
  id,
  title,
  university_proximity,
  total_rooms,
  available_rooms,
  CASE 
    WHEN available_rooms = 0 THEN 'Fully Booked'
    WHEN available_rooms < total_rooms THEN 'Partially Available'
    ELSE 'Fully Available'
  END as status
FROM listings
ORDER BY created_at DESC;
```

---

## Benefits

### For Admins:
- ✅ Can specify Ndola campus listings
- ✅ Can set exact number of available rooms
- ✅ Better inventory management
- ✅ Clear dropdown labels

### For Students:
- ✅ See listings organized by campus
- ✅ Know how many rooms are available
- ✅ Better search experience
- ✅ Ndola campus students can find nearby housing

### For System:
- ✅ Automatic room tracking
- ✅ Auto-hide when fully booked
- ✅ Auto-restore on cancellation
- ✅ Accurate availability status

---

## Summary

**What's New:**
1. ✅ Ndola Campus option added
2. ✅ Total Rooms field added
3. ✅ 3 campus sections in listings
4. ✅ Automatic room availability tracking

**What You Need to Do:**
1. Run `ADD_NDOLA_CAMPUS.sql` migration
2. Restart your app
3. Test creating a listing with Ndola
4. Verify it shows in Ndola Campus section

**Files to Review:**
- `ADD_NDOLA_CAMPUS.sql` - Database migration
- `ADD_ROOM_AVAILABILITY.sql` - Room tracking (if not run yet)
- `APPLY_THIS_SQL.sql` - Payment integration (if not run yet)

---

**All changes are complete! Run the database migrations and test the new features.**
