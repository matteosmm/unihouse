# ✅ Advertisements Bucket - Complete Setup

## 🎯 What's Ready

Your app now supports **both images AND videos** for advertisements, with proper bucket setup for both **admin** and **student** uploads.

---

## 📦 Step 1: Create the Bucket (DO THIS FIRST!)

### Via Supabase Dashboard (30 seconds)

1. Go to https://supabase.com/dashboard
2. Select your project
3. Click **Storage** in left sidebar
4. Click **"New bucket"** button
5. Fill in:
   - **Name**: `advertisements` (exactly this, lowercase)
   - **Public**: Toggle **ON** ✅
   - Click **"Create bucket"**

### Or Via SQL

Run this in SQL Editor:

```sql
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'advertisements',
  'advertisements',
  true,
  52428800,  -- 50MB limit
  ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif',
        'video/mp4', 'video/mpeg', 'video/quicktime', 'video/x-msvideo', 'video/webm']
)
ON CONFLICT (id) DO NOTHING;
```

---

## 🔐 Step 2: Add Storage Policies

Go to **Storage → advertisements → Policies** and create these 5 policies:

### Policy 1: Public Read
```
Name: Anyone can view advertisement media
Operation: SELECT
Target: public
Definition: bucket_id = 'advertisements'
```

### Policy 2: Authenticated Upload
```
Name: Authenticated users can upload
Operation: INSERT
Target: authenticated
Definition: bucket_id = 'advertisements'
```

### Policy 3: Owner Update
```
Name: Users can update own media
Operation: UPDATE
Target: authenticated
Definition: (bucket_id = 'advertisements') AND (auth.uid() = owner)
```

### Policy 4: Owner Delete
```
Name: Users can delete own media
Operation: DELETE
Target: authenticated
Definition: (bucket_id = 'advertisements') AND (auth.uid() = owner)
```

### Policy 5: Admin Full Access
```
Name: Admin full access
Operation: ALL
Target: authenticated
Definition: (bucket_id = 'advertisements') AND (EXISTS (SELECT 1 FROM public.users WHERE users.id = auth.uid() AND users.role = 'admin'))
```

---

## 🎨 What's Changed in Your App

### ✅ Updated Files

1. **`src/services/imageUploadService.ts`**
   - Added video support detection
   - New `uploadAdvertisementMedia()` function
   - New `uploadAdvertisementMediaMultiple()` function
   - Proper MIME types for videos (MP4, MOV, AVI, WEBM)
   - 50MB file size limit with validation

2. **`src/screens/student/AdvertisingDashboardScreen.tsx`**
   - **Two upload buttons**: "Add Photos" & "Add Videos"
   - Separate display for images and videos
   - Uses `advertisements` bucket
   - Uploads organized by user ID and media type

3. **`src/screens/admin/UploadAdScreen.tsx`**
   - Supports images and videos
   - Uses `advertisements` bucket
   - Video preview placeholder
   - 50MB limit

---

## 🧪 Testing

### Test 1: Student Upload
1. Login as a student
2. Navigate to **Advertising Dashboard**
3. Click **"Add Photos"** → Select image → Should upload ✅
4. Click **"Add Videos"** → Select video → Should upload ✅

### Test 2: Admin Upload
1. Login as admin
2. Navigate to **Upload Ad**
3. Select image or video → Should upload ✅

### Test 3: Verify in Supabase
1. Go to **Storage → advertisements** in dashboard
2. Should see uploaded files organized by user ID:
   ```
   advertisements/
   ├── {user-id-1}/
   │   ├── images/
   │   │   └── 1699999999-abc123.jpg
   │   └── videos/
   │       └── 1699999999-def456.mp4
   ```

---

## 📊 Supported Formats

### Images ✅
- JPEG/JPG
- PNG
- WEBP
- GIF

### Videos ✅
- MP4 (recommended)
- MOV
- AVI
- WEBM
- MPEG

**Max Size**: 50MB per file

---

## ⚡ Features

### For Students
- ✅ Upload multiple images
- ✅ Upload multiple videos
- ✅ Mix images and videos in one ad
- ✅ Preview before upload
- ✅ Remove individual items
- ✅ File size validation

### For Admin
- ✅ Upload images or videos
- ✅ Video preview placeholder
- ✅ Quick upload to home ads
- ✅ Full access to all media

### For Everyone
- ✅ Public viewing of all ads
- ✅ Fast CDN delivery
- ✅ Organized file structure
- ✅ Automatic cleanup available

---

## 🔧 Troubleshooting

### "Bucket not found"
**Solution**: Create the bucket first (Step 1 above)

### "new row violates row-level security policy"
**Solution**: Add all 5 policies (Step 2 above)

### "File too large"
**Solution**: File exceeds 50MB. Compress video/image before upload

### "Invalid file type"
**Solution**: Only supported formats listed above

### Upload works for admin but not student
**Solution**: Check Policy 2 exists (authenticated users can upload)

---

## 📁 File Organization

```
advertisements/
├── {student-id}/
│   ├── images/
│   │   ├── 1699999999-abc123.jpg
│   │   └── 1699999999-def456.png
│   └── videos/
│       ├── 1699999999-ghi789.mp4
│       └── 1699999999-jkl012.mov
├── {admin-id}/
│   ├── images/
│   │   └── 1699999999-mno345.jpg
│   └── videos/
│       └── 1699999999-pqr678.mp4
```

---

## 🚀 Quick Start Checklist

- [ ] Create `advertisements` bucket in Supabase
- [ ] Mark bucket as Public
- [ ] Add 5 storage policies
- [ ] Restart your dev server
- [ ] Test student upload (images)
- [ ] Test student upload (videos)
- [ ] Test admin upload
- [ ] Verify files in Supabase Storage
- [ ] Check public URLs work

---

## 💡 Pro Tips

1. **Compress videos** before upload to stay under 50MB
2. **Use MP4** format for best compatibility
3. **Test uploads** in development before production
4. **Monitor storage** usage in Supabase dashboard
5. **Run cleanup** function monthly to remove unused media

---

## 🎉 You're Done!

Once you've completed the checklist above:
- ✅ Students can upload images & videos
- ✅ Admin can upload images & videos
- ✅ Everyone can view advertisements
- ✅ Files are organized and secure
- ✅ 50MB limit enforced automatically

**Enjoy your new advertisement system!** 🚀
