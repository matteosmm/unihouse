# Video Advertisement Upload - Testing Checklist

## ✅ Pre-Testing Setup

### 1. Database Setup (REQUIRED)
Run this SQL in Supabase SQL Editor:
```sql
-- File: AD_VIDEO_BUCKETS_SETUP.sql
```
This creates:
- 100 video storage buckets (ad-videos-001 to ad-videos-100)
- Bucket usage tracking table
- Video metadata table
- Helper functions for bucket selection
- Storage policies

### 2. Verify Dependencies
- ✅ expo-av@~16.0.7 (installed)
- ✅ expo-file-system (for file operations)
- ✅ expo-image-picker (for media selection)

---

## 🧪 Testing Scenarios

### Test 1: Image Upload (Existing Feature)
**Steps:**
1. Login as admin or agent
2. Navigate to Upload Ad screen
3. Tap "Select Image or Video"
4. Choose an image (PNG/JPG)
5. Fill in title and description
6. Tap "Publish Advertisement"

**Expected Result:**
- ✅ Image uploads successfully
- ✅ Preview shows correctly
- ✅ Ad appears on home screen
- ✅ media_type = 'image' in database

---

### Test 2: Short Video Upload (< 1 minute)
**Steps:**
1. Login as admin or agent
2. Navigate to Upload Ad screen
3. Tap "Select Image or Video"
4. Choose a video < 1 minute
5. Verify duration badge shows correct time
6. Fill in title
7. Tap "Publish Advertisement"

**Expected Result:**
- ✅ Video uploads successfully
- ✅ Duration badge displays (e.g., "0:45")
- ✅ Video preview plays with controls
- ✅ Uploaded to one of 100 buckets
- ✅ media_type = 'video' in database
- ✅ Bucket usage updated

---

### Test 3: Long Video Upload (5-7 minutes)
**Steps:**
1. Select a video between 5-7 minutes
2. Verify file size < 500MB
3. Upload the video

**Expected Result:**
- ✅ Video uploads successfully
- ✅ Duration badge shows correct time (e.g., "6:30")
- ✅ Upload progress indicator shows
- ✅ Video stored in appropriate bucket

---

### Test 4: Video Too Long (> 7 minutes)
**Steps:**
1. Try to select a video > 7 minutes

**Expected Result:**
- ❌ Alert: "Video Too Long"
- ❌ Message: "Please select a video that is 7 minutes or shorter"
- ✅ Video not selected

---

### Test 5: Video File Too Large (> 500MB)
**Steps:**
1. Try to select a video > 500MB

**Expected Result:**
- ❌ Alert: "File Too Large"
- ❌ Message: "Video file must be smaller than 500MB"
- ✅ Video not selected

---

### Test 6: Bucket Load Balancing
**Steps:**
1. Upload multiple videos
2. Check database: `SELECT * FROM ad_video_bucket_usage ORDER BY file_count;`

**Expected Result:**
- ✅ Videos distributed across different buckets
- ✅ Least-used buckets selected first
- ✅ file_count increments correctly
- ✅ total_size_bytes updates

---

### Test 7: Video Playback on Home Screen
**Steps:**
1. After uploading video ad
2. Navigate to Home screen
3. Find the video ad in carousel

**Expected Result:**
- ✅ Video thumbnail displays
- ✅ Video plays when tapped
- ✅ Video controls work (play/pause)
- ✅ Video loops or stops at end

---

### Test 8: Dark Mode Compatibility
**Steps:**
1. Enable dark mode
2. Upload video ad
3. Check UI elements

**Expected Result:**
- ✅ All text readable
- ✅ Buttons visible
- ✅ Preview displays correctly
- ✅ Duration badge visible

---

### Test 9: Error Handling
**Steps:**
1. Try uploading with no internet
2. Try uploading with weak connection
3. Cancel upload mid-way

**Expected Result:**
- ✅ Error message displays
- ✅ User can retry
- ✅ No partial uploads in database
- ✅ App doesn't crash

---

### Test 10: Agent Permissions
**Steps:**
1. Login as agent (trial or paid)
2. Try to upload video ad

**Expected Result:**
- ✅ Trial agents can upload (if trial active)
- ❌ Expired trial agents see subscription prompt
- ✅ Paid agents can upload
- ✅ Admins always can upload

---

## 🔍 Database Verification Queries

### Check Video Metadata
```sql
SELECT 
  id,
  user_id,
  bucket_name,
  file_size / 1024 / 1024 as size_mb,
  duration_seconds,
  status,
  created_at
FROM ad_video_metadata
ORDER BY created_at DESC
LIMIT 10;
```

### Check Bucket Usage
```sql
SELECT * FROM get_bucket_statistics()
ORDER BY file_count DESC
LIMIT 10;
```

### Check Home Ads
```sql
SELECT 
  id,
  title,
  media_type,
  media_url,
  status,
  created_at
FROM home_ads
WHERE media_type = 'video'
ORDER BY created_at DESC
LIMIT 10;
```

### Get Next Available Bucket
```sql
SELECT get_next_available_video_bucket();
```

---

## 🐛 Known Issues & Solutions

### Issue 1: Video Component Not Loading
**Symptom:** Video preview shows placeholder instead of player
**Solution:** 
- expo-av is lazy-loaded with try-catch
- Fallback shows video icon and text
- Video still uploads successfully

### Issue 2: Large Video Upload Timeout
**Symptom:** Upload fails for videos near 500MB
**Solution:**
- Recommend users compress videos
- Use lower quality settings
- Split into multiple shorter videos

### Issue 3: Bucket Full
**Symptom:** All 100 buckets reach capacity
**Solution:**
- System automatically resets fullest bucket
- Run cleanup: `SELECT cleanup_old_ad_videos(90);`
- Increase bucket limits if needed

---

## 📊 Performance Metrics

### Expected Upload Times (WiFi)
- 10MB video: ~5-10 seconds
- 50MB video: ~20-30 seconds
- 100MB video: ~40-60 seconds
- 500MB video: ~3-5 minutes

### Storage Capacity
- 100 buckets × 100GB each = 10TB total
- 100 buckets × 10,000 files each = 1M videos max
- Average 50MB per video = 50TB capacity

---

## ✅ Final Checklist

Before marking as complete:
- [ ] SQL script executed in Supabase
- [ ] All 100 buckets created
- [ ] Bucket tracking table exists
- [ ] Video metadata table exists
- [ ] Helper functions working
- [ ] Storage policies applied
- [ ] Image upload still works
- [ ] Video upload works (< 7 min)
- [ ] File size validation works
- [ ] Duration validation works
- [ ] Bucket selection works
- [ ] Video playback works
- [ ] Dark mode compatible
- [ ] Error handling works
- [ ] Agent permissions work

---

## 🚀 Production Deployment

1. **Run SQL in Production Supabase**
   - Execute `AD_VIDEO_BUCKETS_SETUP.sql`
   - Verify all tables and functions created

2. **Test with Real Videos**
   - Upload test videos of various lengths
   - Verify bucket distribution
   - Check playback on devices

3. **Monitor Performance**
   - Watch bucket usage
   - Check upload success rates
   - Monitor storage costs

4. **User Documentation**
   - Update help docs with video specs
   - Add video upload tutorial
   - Document file size limits

---

## 📞 Support

If issues occur:
1. Check Supabase logs for errors
2. Verify bucket policies are correct
3. Check video file format compatibility
4. Ensure user has proper permissions
5. Review network connectivity

**Feature Status:** ✅ Ready for Testing
**Last Updated:** January 13, 2026
