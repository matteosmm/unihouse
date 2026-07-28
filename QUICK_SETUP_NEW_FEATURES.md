# 🚀 Quick Setup Guide - New Features

## Step 1: Run Database Migration

1. Open your **Supabase Dashboard**
2. Go to **SQL Editor**
3. Copy and paste the contents of `supabase/MIGRATION_UPDATES.sql`
4. Click **Run**
5. Wait for success message

## Step 2: Verify Migration

Run this query to verify:
```sql
-- Check all new columns exist
SELECT 
  'listings.phone_numbers' as field,
  EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'listings' AND column_name = 'phone_numbers'
  ) as exists
UNION ALL
SELECT 
  'marketplace_items.pending_approval',
  EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'marketplace_items' AND column_name = 'pending_approval'
  )
UNION ALL
SELECT 
  'bookings.notes',
  EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'bookings' AND column_name = 'notes'
  );
```

All should return `true`.

## Step 3: Test the App

```bash
# Start development server
npm start

# Or build preview APK
eas build --profile preview --platform android
```

## Step 4: Test Each Feature

### ✅ Admin Dashboard
1. Login as admin
2. Click each stat card (Total Listings, Total Bookings, etc.)
3. Verify navigation works
4. Click quick action buttons
5. Verify they navigate correctly

### ✅ Manage Listings
1. Navigate to Manage Listings
2. Toggle availability on a listing
3. Delete a test listing
4. Add a new listing with phone numbers

### ✅ Manage Bookings
1. Navigate to Manage Bookings
2. View booking details
3. Confirm a pending booking
4. Check if student receives notification

### ✅ Manage Marketplace
1. Navigate to Manage Marketplace
2. Filter by "Pending"
3. Approve a pending item
4. Check if seller receives notification

### ✅ Student Listing Detail
1. Login as student
2. Browse listings
3. Click on a listing
4. View photo gallery (tap to expand)
5. Swipe through photos
6. Click phone number to call
7. Click WhatsApp button
8. Click "Book This Property"
9. Fill booking form
10. Submit booking

### ✅ Real-Time Updates
1. Open app on two devices (both as admin)
2. Create a booking on device 1
3. Check if device 2 receives update automatically
4. Confirm booking on device 2
5. Check if device 1 updates

## Common Issues & Solutions

### Issue: Migration fails
**Solution:** Run each section of the migration separately

### Issue: Navigation not working
**Solution:** 
```bash
# Clear cache and restart
rm -rf node_modules
npm install
npm start -- --clear
```

### Issue: Real-time not working
**Solution:** Check Supabase realtime is enabled:
```sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
```

### Issue: Images not showing
**Solution:** Ensure image URLs are valid or use placeholder:
```typescript
images: images.length > 0 ? images : ['https://via.placeholder.com/400x250']
```

## Environment Check

Make sure your `.env` has:
```
EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
EXPO_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
```

## Build Commands

### Development Build
```bash
eas build --profile development --platform android
```

### Preview Build (Recommended for Testing)
```bash
eas build --profile preview --platform android
```

### Production Build
```bash
eas build --profile production --platform android
```

## Verification Checklist

- [ ] Database migration completed successfully
- [ ] All new columns exist in database
- [ ] Admin dashboard navigation works
- [ ] Manage Listings screen loads
- [ ] Manage Bookings screen loads
- [ ] Manage Marketplace screen loads
- [ ] Student can view listing details
- [ ] Photo gallery works
- [ ] Booking form works
- [ ] Real-time updates working
- [ ] Marketplace approval works
- [ ] Phone numbers display correctly
- [ ] No "Studio" option visible
- [ ] Notifications are sent

## Support

If you encounter issues:
1. Check the console for errors
2. Verify database migration ran successfully
3. Check Supabase logs
4. Ensure RLS policies are correct
5. Test with fresh data

---

**🎉 You're all set! Enjoy the new features!**
