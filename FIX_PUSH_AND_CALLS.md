# Fix Push Notifications and Calls

## Issue 1: Push Notifications Not Showing as Popups

### Root Cause
Push notifications require:
1. **Native build** (not Expo Go) for remote push notifications
2. **Firebase configuration** for notifications when app is closed
3. **Proper notification channels** on Android

### Solution

#### Step 1: Verify you're using a native build
```bash
# Build a preview APK
eas build --profile preview --platform android
```

Expo Go does NOT support remote push notifications on Android (SDK 53+).

#### Step 2: Test local notifications (works in Expo Go)
Add this test button to any screen:
```typescript
import * as Notifications from 'expo-notifications';

const testNotification = async () => {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Test Notification",
      body: "This is a test popup notification",
      sound: 'default',
    },
    trigger: null, // Show immediately
  });
};
```

#### Step 3: Set Firebase Private Key in Supabase
For notifications when app is closed:
1. Go to Supabase Dashboard → Settings → Edge Functions → Secrets
2. Add: `FIREBASE_PRIVATE_KEY` = your Firebase private key from service account JSON

---

## Issue 2: ZegoCloud Calls Not Working

### Root Cause
ZegoCloud Express SDK requires **native modules** which are not available in:
- Expo Go
- OTA updates (JS only)

### Solution

#### You MUST rebuild with EAS:
```bash
eas build --profile preview --platform android
```

The current code will fall back to `ActiveCallScreen` (UI only, no real audio) until you rebuild.

#### After rebuild:
- ZegoCloud SDK will be included in the native build
- Real audio/video streaming will work
- Both caller and receiver will hear each other

---

## Quick Fix Steps

1. **Run this SQL** in Supabase to enable admin delete accounts:
   - Open `ADMIN_DELETE_ACCOUNT.sql` and run it

2. **Rebuild the app**:
   ```bash
   eas build --profile preview --platform android
   ```

3. **Set Firebase secret** (for push when app closed):
   - Get private key from your Firebase service account JSON
   - Add to Supabase Edge Function secrets

4. **Install the new build** on your device

5. **Test**:
   - Push notifications should popup
   - Calls should have real audio

---

## ZegoCloud Credentials (Already Configured)

```
App ID: 1736167773
App Sign: 497703194a893a0dfa2cb9e54a568e53a666a666f9e51a0a1ddc62b1489fe733
```

These are in `src/services/videoCallService.ts`
