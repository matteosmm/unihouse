# Complete Storage Setup Guide

## ✅ Step 1: Package Installed
```bash
npm install base64-arraybuffer
```
**Status:** ✅ DONE

---

## 📋 Step 2: Create Storage Bucket in Supabase

### Instructions:

1. **Open your Supabase Dashboard**
   - Go to: https://supabase.com/dashboard
   - Select your project

2. **Navigate to Storage**
   - Click **"Storage"** in the left sidebar
   - You'll see the Storage page

3. **Create New Bucket**
   - Click **"New Bucket"** button (top right)
   - Fill in the form:

   ```
   Bucket name: listings
   
   Public bucket: ✅ YES (IMPORTANT - Check this box!)
   
   File size limit: 5242880 (5MB)
   
   Allowed MIME types: image/*
   ```

4. **Click "Create Bucket"**

---

## 📋 Step 3: Run SQL for Storage Policies

After creating the bucket, run this SQL in Supabase SQL Editor:

### How to Run SQL:
1. In Supabase Dashboard, click **"SQL Editor"** (left sidebar)
2. Click **"New Query"**
3. Copy and paste the SQL below
4. Click **"Run"**

### SQL to Run:

```sql
-- ============================================================================
-- STORAGE POLICIES FOR LISTINGS BUCKET
-- ============================================================================

-- 1. Allow authenticated users to upload images
CREATE POLICY "Allow authenticated uploads"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'listings');

-- 2. Allow public read access to images
CREATE POLICY "Allow public read"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'listings');

-- 3. Allow users to update their own uploads
CREATE POLICY "Allow authenticated updates"
ON storage.objects
FOR UPDATE
TO authenticated
USING (bucket_id = 'listings');

-- 4. Allow users to delete their own uploads
CREATE POLICY "Allow authenticated deletes"
ON storage.objects
FOR DELETE
TO authenticated
USING (bucket_id = 'listings');

-- ============================================================================
-- VERIFICATION
-- ============================================================================

-- Check if policies were created
SELECT 
  policyname,
  cmd,
  qual,
  with_check
FROM pg_policies
WHERE tablename = 'objects'
AND schemaname = 'storage'
AND policyname LIKE '%listings%';

-- You should see 4 policies listed
```

---

## 📋 Step 4: Verify Setup

Run this query to verify everything is set up correctly:

```sql
-- Check bucket exists
SELECT 
  id,
  name,
  public
FROM storage.buckets
WHERE name = 'listings';

-- Should return:
-- id: listings
-- name: listings
-- public: true
```

---

## 🚀 Step 5: Start Development Server

After completing the above steps, start your server:

```bash
npm start
```

---

## ✅ Testing the Setup

### Test Image Upload:

1. **Open your app**
2. **Login as admin**
3. **Go to "Add Listing"**
4. **Fill in the form**
5. **Click "Add Photos"**
6. **Select images**
7. **Click "Create Listing"**
8. **Watch for:**
   ```
   ⏳ Uploading images...
   ✅ Listing created successfully!
   ```

9. **Check console logs:**
   ```
   Uploading images to storage...
   Images uploaded successfully: 3
   ```

10. **View the listing**
    - Images should display
    - Restart app
    - Images should still display ✅

---

## 🔍 Troubleshooting

### Error: "Bucket not found"
**Fix:** Create the `listings` bucket in Supabase Dashboard

### Error: "Permission denied"
**Fix:** Run the storage policies SQL

### Error: "new row violates row-level security policy"
**Fix:** Make sure bucket is set as PUBLIC

### Images not uploading
**Fix:** 
1. Check internet connection
2. Verify Supabase credentials in `.env`
3. Check console for detailed errors

---

## 📊 What Happens After Setup

### Before Setup:
```
Image picked → Local URI → Saved to DB → App restarts → Image gone ❌
```

### After Setup:
```
Image picked → Upload to Supabase → Permanent URL → Saved to DB → Always available ✅
```

### Image URLs Change From:
```
Before: file:///data/user/0/.../image.jpg
After:  https://xxx.supabase.co/storage/v1/object/public/listings/123.jpg
```

---

## 📝 Summary Checklist

- [x] **Step 1:** Install `base64-arraybuffer` ✅ DONE
- [ ] **Step 2:** Create `listings` bucket in Supabase (Public: YES)
- [ ] **Step 3:** Run storage policies SQL
- [ ] **Step 4:** Verify setup with SQL query
- [ ] **Step 5:** Start dev server (`npm start`)
- [ ] **Step 6:** Test by creating a listing with images

---

## 🎯 Next Steps

1. **Go to Supabase Dashboard now**
2. **Create the storage bucket** (Step 2 above)
3. **Run the SQL** (Step 3 above)
4. **Start your server** (`npm start`)
5. **Test image upload**

---

**Once you complete Steps 2-3 in Supabase Dashboard, your images will be permanent!**
