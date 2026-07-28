# 🚀 Advertisements Storage - Dashboard Setup Guide

## ⚠️ Why Manual Setup?

The error `"must be owner of table objects"` occurs because storage policies require superuser privileges. The **easiest and safest** way is to use the Supabase Dashboard UI.

---

## 📋 Step-by-Step Dashboard Setup

### Step 1: Create the Bucket

1. Open your **Supabase Dashboard**
2. Click **Storage** in the left sidebar
3. Click **"Create a new bucket"** button
4. Fill in:
   - **Name**: `advertisements`
   - **Public bucket**: Toggle **ON** ✅
   - **File size limit**: `10485760` (10MB)
   - **Allowed MIME types**: Leave default or add:
     - `image/jpeg`
     - `image/jpg`
     - `image/png`
     - `image/webp`
     - `image/gif`
5. Click **"Create bucket"**

---

### Step 2: Create Policies

After creating the bucket, you'll see it in the list. Click on **"advertisements"** bucket.

#### Navigate to Policies Tab
- Click the **"Policies"** tab at the top
- You'll see "No policies created yet"
- Click **"New Policy"** button

---

### 📜 Policy 1: Public View Access

**Purpose**: Allow everyone to view advertisement images

- **Policy name**: `Anyone can view advertisement images`
- **Allowed operation**: Check **SELECT** only
- **Policy definition**: Select "Custom" and paste:
  ```sql
  bucket_id = 'advertisements'
  ```
- **Target roles**: `public`
- Click **"Review"** → **"Save policy"**

---

### 📜 Policy 2: Authenticated Upload

**Purpose**: Allow logged-in users (students & admin) to upload

- **Policy name**: `Authenticated users can upload`
- **Allowed operation**: Check **INSERT** only
- **Policy definition**: Select "Custom" and paste:
  ```sql
  bucket_id = 'advertisements'
  ```
- **Target roles**: `authenticated`
- Click **"Review"** → **"Save policy"**

---

### 📜 Policy 3: Owner Update Access

**Purpose**: Allow users to update only their own images

- **Policy name**: `Users can update own images`
- **Allowed operation**: Check **UPDATE** only
- **Policy definition**: Select "Custom" and paste:
  ```sql
  (bucket_id = 'advertisements') AND (auth.uid() = owner)
  ```
- **Target roles**: `authenticated`
- Click **"Review"** → **"Save policy"**

---

### 📜 Policy 4: Owner Delete Access

**Purpose**: Allow users to delete only their own images

- **Policy name**: `Users can delete own images`
- **Allowed operation**: Check **DELETE** only
- **Policy definition**: Select "Custom" and paste:
  ```sql
  (bucket_id = 'advertisements') AND (auth.uid() = owner)
  ```
- **Target roles**: `authenticated`
- Click **"Review"** → **"Save policy"**

---

### 📜 Policy 5: Admin Full Access

**Purpose**: Give admin users full control over all images

- **Policy name**: `Admin full access`
- **Allowed operation**: Check **ALL** (SELECT, INSERT, UPDATE, DELETE)
- **Policy definition**: Select "Custom" and paste:
  ```sql
  (bucket_id = 'advertisements') AND 
  (EXISTS (
    SELECT 1 FROM public.users
    WHERE users.id = auth.uid()
    AND users.role = 'admin'
  ))
  ```
- **Target roles**: `authenticated`
- Click **"Review"** → **"Save policy"**

---

## ✅ Verification Checklist

After completing all steps, verify:

- [ ] Bucket named `advertisements` exists
- [ ] Bucket is marked as **Public**
- [ ] 5 policies are created:
  - [ ] "Anyone can view advertisement images" (SELECT)
  - [ ] "Authenticated users can upload" (INSERT)
  - [ ] "Users can update own images" (UPDATE)
  - [ ] "Users can delete own images" (DELETE)
  - [ ] "Admin full access" (ALL)

---

## 🧪 Test Your Setup

### Test 1: Upload as Student

```typescript
// In your app
const { data, error } = await supabase.storage
  .from('advertisements')
  .upload('test-student.jpg', file);

console.log(error ? '❌ Failed' : '✅ Success');
```

### Test 2: Upload as Admin

```typescript
// Login as admin first
const { data, error } = await supabase.storage
  .from('advertisements')
  .upload('test-admin.jpg', file);

console.log(error ? '❌ Failed' : '✅ Success');
```

### Test 3: View Public URL

```typescript
const { data } = supabase.storage
  .from('advertisements')
  .getPublicUrl('test-student.jpg');

console.log('Public URL:', data.publicUrl);
// Should work without authentication
```

---

## 🔧 Troubleshooting

### "new row violates row-level security policy"

**Cause**: Policies not created correctly

**Fix**: 
1. Go to Storage → advertisements → Policies
2. Check all 5 policies exist
3. Verify policy definitions match above exactly

### "Bucket not found"

**Cause**: Bucket not created

**Fix**:
1. Go to Storage
2. Create bucket named exactly `advertisements`
3. Ensure it's marked as Public

### "The resource already exists"

**Cause**: Bucket already exists

**Fix**: This is fine! Just proceed to create policies

### "File upload failed"

**Cause**: File too large or wrong type

**Fix**:
- Check file size < 10MB
- Check file type is JPEG, PNG, WEBP, or GIF
- Compress image if needed

---

## 📱 Integration Code

Once setup is complete, use this in your app:

```typescript
// Upload advertisement image
export const uploadAdvertisementImage = async (
  file: File, 
  userId: string
): Promise<{ url?: string; error?: string }> => {
  try {
    const fileExt = file.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
    const filePath = `${userId}/${fileName}`;

    const { data, error } = await supabase.storage
      .from('advertisements')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (error) throw error;

    const { data: { publicUrl } } = supabase.storage
      .from('advertisements')
      .getPublicUrl(filePath);

    return { url: publicUrl };
  } catch (error: any) {
    return { error: error.message };
  }
};

// Delete advertisement image
export const deleteAdvertisementImage = async (
  filePath: string
): Promise<{ error?: string }> => {
  try {
    const { error } = await supabase.storage
      .from('advertisements')
      .remove([filePath]);

    if (error) throw error;
    return {};
  } catch (error: any) {
    return { error: error.message };
  }
};
```

---

## 🎉 Success!

Once you've completed these steps:
- ✅ Both students and admin can upload images
- ✅ Everyone can view advertisement images
- ✅ Users can only modify their own uploads
- ✅ Admin has full control over all images

**Time to test**: Try uploading an advertisement in your app! 🚀

---

## ⏱️ Estimated Time

**Total setup time**: 5-10 minutes

- Bucket creation: 1 minute
- Policy creation: 2 minutes each × 5 = 10 minutes
- Testing: 2 minutes

---

## 📞 Need Help?

If you encounter any issues:

1. Check Supabase Dashboard → Storage → Logs
2. Verify all policies are active (green toggle)
3. Test with a small image file first
4. Check browser console for detailed errors

Good luck! 🍀
