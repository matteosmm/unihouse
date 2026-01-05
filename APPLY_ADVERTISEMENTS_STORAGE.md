# Advertisements Storage Setup Guide

## 🎯 Purpose
This setup ensures both **admin** and **student** users can upload advertisement images successfully.

## 📋 Quick Setup Steps

### 1. Apply the SQL Script

**Option A: Via Supabase Dashboard**
1. Go to your Supabase project
2. Click on **SQL Editor** in the left sidebar
3. Click **New Query**
4. Copy and paste the entire contents of `SETUP_ADVERTISEMENTS_STORAGE.sql`
5. Click **Run** button

**Option B: Via Supabase CLI**
```bash
supabase db execute --file SETUP_ADVERTISEMENTS_STORAGE.sql
```

### 2. Verify Setup

After running the SQL, check if everything is working:

```sql
-- 1. Check if bucket exists
SELECT * FROM storage.buckets WHERE id = 'advertisements';

-- 2. Check policies (should see 5 policies)
SELECT policyname 
FROM pg_policies 
WHERE schemaname = 'storage' 
  AND tablename = 'objects' 
  AND policyname ILIKE '%advertisement%';

-- 3. Check RLS is enabled
SELECT tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'storage' AND tablename = 'objects';
```

## ✅ What This Setup Does

### Storage Bucket
- **Name**: `advertisements`
- **Type**: Public (anyone can view)
- **Max File Size**: 10MB
- **Allowed Types**: JPEG, PNG, WEBP, GIF

### RLS Policies Created

1. **"Anyone can view advertisement images"**
   - Operation: SELECT
   - Who: Everyone (public)
   - Purpose: Display ads to all users

2. **"Authenticated users can upload advertisement images"**
   - Operation: INSERT
   - Who: Both admin and students (authenticated)
   - Purpose: Allow both roles to upload images

3. **"Users can update their own advertisement images"**
   - Operation: UPDATE
   - Who: Owner of the image
   - Purpose: Edit uploaded images

4. **"Users can delete their own advertisement images"**
   - Operation: DELETE
   - Who: Owner of the image
   - Purpose: Remove uploaded images

5. **"Admin can manage all advertisement images"**
   - Operation: ALL
   - Who: Admin users only
   - Purpose: Full admin control

## 🔧 Helper Functions Included

### 1. Cleanup Old Images
```sql
-- Remove images older than 90 days that aren't referenced
SELECT cleanup_old_advertisement_images(90);
```

### 2. Get Image URL
```sql
-- Get public URL for an image
SELECT get_advertisement_image_url('path/to/image.jpg');
```

## 📱 How to Use in Your App

### Upload Image (Student or Admin)

```typescript
import { supabase } from './supabase';

const uploadAdvertisementImage = async (file: File, userId: string) => {
  try {
    // Generate unique filename
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `${userId}/${fileName}`;

    // Upload to advertisements bucket
    const { data, error } = await supabase.storage
      .from('advertisements')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (error) throw error;

    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from('advertisements')
      .getPublicUrl(filePath);

    return {
      success: true,
      url: publicUrl,
      path: filePath
    };
  } catch (error) {
    console.error('Upload error:', error);
    return {
      success: false,
      error: error.message
    };
  }
};
```

### Delete Image

```typescript
const deleteAdvertisementImage = async (filePath: string) => {
  try {
    const { error } = await supabase.storage
      .from('advertisements')
      .remove([filePath]);

    if (error) throw error;

    return { success: true };
  } catch (error) {
    console.error('Delete error:', error);
    return { success: false, error: error.message };
  }
};
```

## 🔍 Testing the Setup

### Test as Student User
1. Login as a student
2. Navigate to advertising dashboard
3. Try uploading an advertisement image
4. Should succeed ✓

### Test as Admin User
1. Login as admin
2. Navigate to admin advertising management
3. Try uploading an advertisement image
4. Should succeed ✓
5. Try deleting any advertisement image
6. Should succeed ✓

### Test Public Access
1. Logout or open incognito
2. Navigate to home screen
3. Advertisement images should be visible ✓

## ❌ Troubleshooting

### Problem: "new row violates row-level security policy"

**Solution:**
- Check if user is authenticated: `SELECT auth.uid(), auth.role();`
- Verify bucket name is exactly 'advertisements'
- Ensure RLS policies were created correctly

### Problem: "Bucket not found"

**Solution:**
```sql
-- Manually create bucket
INSERT INTO storage.buckets (id, name, public)
VALUES ('advertisements', 'advertisements', true)
ON CONFLICT (id) DO NOTHING;
```

### Problem: "File size limit exceeded"

**Solution:**
- Check file size (must be < 10MB)
- Compress image before upload
- Or increase limit in bucket settings

### Problem: "Invalid MIME type"

**Solution:**
- Only these formats allowed: JPEG, PNG, WEBP, GIF
- Convert image to supported format

## 🔐 Security Features

✅ **Public Viewing**: Anyone can see ads (necessary for business)  
✅ **Authenticated Upload**: Only logged-in users can upload  
✅ **Owner Control**: Users can only edit/delete their own images  
✅ **Admin Override**: Admin has full access to all images  
✅ **File Validation**: Size and type restrictions enforced  
✅ **RLS Protection**: Row-level security prevents unauthorized access  

## 📊 Maintenance

### Regular Cleanup (Monthly)
```sql
-- Remove unused images older than 90 days
SELECT cleanup_old_advertisement_images(90);
```

### Check Storage Usage
```sql
-- Count total images
SELECT COUNT(*) FROM storage.objects 
WHERE bucket_id = 'advertisements';

-- Check total storage size
SELECT 
  COUNT(*) as total_images,
  pg_size_pretty(SUM((metadata->>'size')::bigint)) as total_size
FROM storage.objects 
WHERE bucket_id = 'advertisements';
```

## ✨ Success Checklist

- [ ] SQL script executed without errors
- [ ] Bucket `advertisements` created
- [ ] 5 RLS policies created
- [ ] RLS enabled on storage.objects
- [ ] Student can upload images
- [ ] Admin can upload images
- [ ] Public can view images
- [ ] Users can delete only their own images
- [ ] Admin can delete any image

## 🎉 Done!

Your advertisements storage bucket is now ready for both admin and student uploads! 

Both roles can now:
- Upload advertisement images
- View all advertisement images
- Manage their own uploaded images
- (Admin) Manage all advertisement images

---

**Next Steps:**
1. Test uploads in your app
2. Set up a monthly cron job to clean old images
3. Monitor storage usage in Supabase dashboard
