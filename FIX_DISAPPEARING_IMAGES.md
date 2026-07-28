# Fix Disappearing Images Issue

## Problem
Images were disappearing after some time because they were stored as local URIs (temporary file paths) instead of being uploaded to permanent storage.

## Solution ✅
Implemented Supabase Storage to permanently store listing images.

---

## Changes Made

### 1. **Created Image Upload Service** ✅
**File:** `src/services/imageUploadService.ts`

Functions:
- `uploadImage()` - Upload single image to Supabase Storage
- `uploadMultipleImages()` - Upload multiple images
- `deleteImage()` - Delete image from storage

### 2. **Updated AddListingScreen** ✅
**File:** `src/screens/admin/AddListingScreen.tsx`

Changes:
- Import `uploadMultipleImages` service
- Upload images to storage before creating listing
- Show upload progress indicator
- Store permanent URLs in database
- Require at least one image

### 3. **Created Storage Setup SQL** ✅
**File:** `SETUP_IMAGE_STORAGE.sql`

Contains:
- Instructions for creating storage bucket
- RLS policies for secure access

---

## Setup Required ⚠️

### Step 1: Install Dependency
```bash
npm install base64-arraybuffer
```

### Step 2: Create Storage Bucket

1. **Open Supabase Dashboard**
2. **Go to Storage** (left sidebar)
3. **Click "New Bucket"**
4. **Configure:**
   - Bucket name: `listings`
   - Public bucket: ✅ **YES** (so images can be viewed)
   - File size limit: 5MB (recommended)
   - Allowed MIME types: `image/*`
5. **Click "Create Bucket"**

### Step 3: Set Storage Policies

1. **Go to Storage → listings bucket**
2. **Click "Policies" tab**
3. **Run the SQL from `SETUP_IMAGE_STORAGE.sql`**

OR manually create policies:
- **Upload:** Allow authenticated users
- **Read:** Allow public
- **Update:** Allow authenticated users
- **Delete:** Allow authenticated users

---

## How It Works Now

### Before (Problem):
```
1. Admin picks images from gallery
2. Gets local URI: file:///data/user/0/.../image.jpg
3. Saves local URI to database
4. App restarts or time passes
5. Local file deleted by system
6. Image disappears ❌
```

### After (Solution):
```
1. Admin picks images from gallery
2. Gets local URI: file:///data/user/0/.../image.jpg
3. Upload to Supabase Storage
4. Get permanent URL: https://xxx.supabase.co/storage/v1/object/public/listings/123.jpg
5. Save permanent URL to database
6. Image always available ✅
```

---

## Upload Flow

### Admin Creates Listing:

**Step 1:** Fill form and select images
```
[Image 1] [Image 2] [Image 3]
```

**Step 2:** Click "Create Listing"
```
⏳ Uploading images...
```

**Step 3:** Images uploaded to Supabase Storage
```
Uploading image 1/3...
Uploading image 2/3...
Uploading image 3/3...
✅ Images uploaded successfully
```

**Step 4:** Listing created with permanent URLs
```
images: [
  "https://xxx.supabase.co/storage/v1/object/public/listings/1234.jpg",
  "https://xxx.supabase.co/storage/v1/object/public/listings/5678.jpg",
  "https://xxx.supabase.co/storage/v1/object/public/listings/9012.jpg"
]
```

---

## Console Logs

You'll see:
```
Uploading images to storage...
Images uploaded successfully: 3
Listing created successfully
```

If error:
```
Error uploading image: { message: "..." }
```

---

## Testing Checklist

### Setup:
- [ ] Install `base64-arraybuffer` package
- [ ] Create `listings` storage bucket in Supabase
- [ ] Set bucket as PUBLIC
- [ ] Apply storage policies

### Testing:
- [ ] Admin: Create new listing with images
- [ ] See "Uploading images..." indicator
- [ ] Listing created successfully
- [ ] View listing - images show
- [ ] Restart app
- [ ] Images still show ✅
- [ ] Wait 1 hour
- [ ] Images still show ✅

---

## Storage Bucket Configuration

### Bucket Settings:
```
Name: listings
Public: Yes
File size limit: 5MB
Allowed MIME types: image/*
```

### Folder Structure:
```
listings/
├── 1699123456789-abc123.jpg
├── 1699123457890-def456.jpg
├── 1699123458901-ghi789.jpg
└── ...
```

### File Naming:
```
Format: {timestamp}-{random}.{extension}
Example: 1699123456789-abc123.jpg
```

---

## Error Handling

### Common Errors:

**1. "Bucket not found"**
- **Cause:** Storage bucket not created
- **Fix:** Create `listings` bucket in Supabase Dashboard

**2. "Permission denied"**
- **Cause:** RLS policies not set
- **Fix:** Run `SETUP_IMAGE_STORAGE.sql`

**3. "File too large"**
- **Cause:** Image exceeds size limit
- **Fix:** Compress image or increase bucket limit

**4. "Upload failed"**
- **Cause:** Network issue or invalid file
- **Fix:** Check internet connection, try again

---

## Benefits

### For Admins:
- ✅ Images never disappear
- ✅ Upload progress indicator
- ✅ Clear error messages
- ✅ Automatic file naming

### For Students:
- ✅ Images always load
- ✅ Fast loading (CDN)
- ✅ High quality images
- ✅ Reliable viewing

### For System:
- ✅ Permanent storage
- ✅ Scalable solution
- ✅ Secure access
- ✅ Easy management

---

## Migration for Existing Listings

If you have existing listings with local URIs:

### Option 1: Re-upload (Recommended)
1. Delete old listings
2. Create new listings with proper image upload

### Option 2: Manual Migration (Advanced)
```sql
-- Find listings with local URIs
SELECT id, title, images
FROM listings
WHERE images::text LIKE '%file:///%';

-- These listings need to be re-created with new images
```

---

## Storage Management

### View Storage Usage:
```
Supabase Dashboard → Storage → listings
```

### Delete Old Images:
```typescript
import { deleteImage } from './services/imageUploadService';

// Delete single image
await deleteImage(imageUrl);
```

### Clean Up Unused Images:
```sql
-- Find images not referenced in any listing
-- (Advanced query - be careful!)
```

---

## Cost Considerations

### Supabase Storage Pricing:
- **Free Tier:** 1GB storage, 2GB bandwidth
- **Pro Tier:** 100GB storage, 200GB bandwidth
- **Additional:** $0.021/GB storage, $0.09/GB bandwidth

### Optimization Tips:
- Compress images before upload (quality: 0.8)
- Limit image size (5MB max)
- Delete unused images
- Use appropriate image dimensions

---

## Summary

**Problem:** Images disappearing after time
**Cause:** Local URIs instead of permanent storage
**Solution:** Upload to Supabase Storage

**Setup Steps:**
1. ✅ Install `base64-arraybuffer`
2. ✅ Create `listings` storage bucket
3. ✅ Set as PUBLIC bucket
4. ✅ Apply RLS policies
5. ✅ Test image upload

**Result:** Images now permanent and always available!

---

## Quick Setup Commands

```bash
# 1. Install dependency
npm install base64-arraybuffer

# 2. Restart development server
npm start

# 3. Go to Supabase Dashboard and create bucket
# 4. Run SETUP_IMAGE_STORAGE.sql
# 5. Test by creating a listing
```

---

**Images will now persist permanently! No more disappearing images.**
