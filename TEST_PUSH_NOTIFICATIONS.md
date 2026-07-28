# Test Push Notifications

## Quick Test Steps

### 1. Run SQL Fix First
Copy and run `FIX_PUSH_NOTIFICATIONS_SQL.sql` in Supabase SQL Editor.

### 2. Build with EAS (Required!)
```bash
# Build APK for testing
eas build --platform android --profile preview

# Wait for build to complete, then download and install APK
```

### 3. Test on Physical Device
1. Install APK on Android device (not simulator)
2. Open app and login
3. Grant notification permissions when prompted
4. Close app completely (swipe away from recent apps)

### 4. Trigger Test Notification
Have another user:
- Send you a message in support chat
- Or run this test in Supabase SQL Editor:

```sql
-- Replace 'YOUR_USER_ID' with actual user ID
SELECT public.get_user_push_token('YOUR_USER_ID'::uuid);

-- If token exists, create test notification
SELECT public.create_notification(
  'YOUR_USER_ID'::uuid,
  'test',
  'Test Notification',
  'This is a test push notification!',
  '{"type": "test"}'::jsonb
);
```

### 5. Check Results
- Should see pop-up notification on device
- Tap notification to open app
- Check notification appears in app's notification center

## Debug Commands

### Check Push Token Registration
```sql
-- Check if user has push token
SELECT id, full_name, email, push_token 
FROM users 
WHERE email = 'your-email@example.com';

-- Check push tokens table
SELECT 
  upt.user_id,
  u.full_name,
  upt.push_token,
  upt.active,
  upt.created_at
FROM user_push_tokens upt
JOIN users u ON u.id = upt.user_id
WHERE u.email = 'your-email@example.com';
```

### Check Notification Logs
```sql
-- Check recent push notification attempts
SELECT 
  pnl.user_id,
  u.full_name,
  pnl.title,
  pnl.status,
  pnl.error_message,
  pnl.created_at
FROM push_notification_logs pnl
JOIN users u ON u.id = pnl.user_id
ORDER BY pnl.created_at DESC
LIMIT 10;
```

## Common Issues & Solutions

| Issue | Solution |
|-------|----------|
| No push token in database | User needs to login again after SQL fix |
| "Expo Go limitation" error | Must use EAS build, not Expo Go |
| No notification permissions | Check device Settings > Apps > UniHouse > Notifications |
| Token exists but no notification | Check push_notification_logs for errors |
| App doesn't open on tap | Ensure app is built with EAS, not Expo Go |

## Expected Behavior

✅ **Working correctly when:**
- User has push token in database
- App built with EAS (not Expo Go)
- Installed on physical device
- Notification permissions granted
- App completely closed
- Pop-up notification appears
- Tap opens app and navigates correctly

❌ **Not working when:**
- Using Expo Go (SDK 53+ limitation)
- Using simulator/emulator
- Missing notification permissions
- Database tables not created
- App only minimized (not closed)

## Manual Test Function

Add this to your push notification service for manual testing:

```typescript
// Add to pushNotificationService.ts
export const testPushNotification = async (userId: string) => {
  return await sendPushNotification(
    userId,
    '🧪 Test Notification',
    'This is a test push notification from UniHouse!',
    { type: 'test', timestamp: new Date().toISOString() }
  );
};
```

Then call it from anywhere in your app:
```typescript
import { testPushNotification } from '../services/pushNotificationService';

// Test push notification
await testPushNotification(user.id);
```

## Success Indicators

When working properly, you should see:
1. **Console logs:** "Push token: ExponentPushToken[...]"
2. **Database:** Token saved in user_push_tokens table
3. **Notification:** Pop-up appears when app closed
4. **Navigation:** Tapping notification opens app
5. **Logs:** Success status in push_notification_logs

The system is working when you receive notifications even with the app completely closed! 🔔✨