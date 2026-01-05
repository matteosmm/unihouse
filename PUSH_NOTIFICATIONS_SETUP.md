# Push Notifications Setup Guide - Complete Implementation

## 🔔 Overview
Complete push notification system that sends pop-up notifications even when the app is closed.

---

## 📦 Step 1: Install Required Packages

Run these commands in your project directory:

```bash
npx expo install expo-notifications
npx expo install expo-device
```

These packages are required for:
- `expo-notifications` - Send and receive push notifications
- `expo-device` - Check if device is physical (push doesn't work on simulator)

---

## 🗄️ Step 2: Run SQL Setup

**File:** `APPLY_THIS_SQL_NOW.sql`

The SQL has been updated to include:
- ✅ `push_token` column in users table
- ✅ `push_notification_logs` table for tracking
- ✅ Helper functions for token management
- ✅ RLS policies for security

**Run in Supabase Dashboard → SQL Editor**

---

## ⚙️ Step 3: Get Your Expo Project ID

### Option A: From app.json/app.config.js
```json
{
  "expo": {
    "extra": {
      "eas": {
        "projectId": "your-project-id-here"
      }
    }
  }
}
```

### Option B: From Expo Dashboard
1. Go to https://expo.dev
2. Login to your account
3. Select your project
4. Copy the Project ID

### Update the Service
In `src/services/pushNotificationService.ts` line 37:
```typescript
projectId: 'your-project-id', // Replace with your actual Expo project ID
```

---

## 🔧 Step 4: Update AuthContext

Add push notification registration on login:

**File:** `src/context/AuthContext.tsx`

```typescript
import { registerForPushNotifications, unregisterPushNotifications } from '../services/pushNotificationService';

// In signIn function, after successful login:
const signIn = async (email: string, password: string) => {
  // ... existing login code ...
  
  // Register for push notifications
  if (data.user) {
    await registerForPushNotifications(data.user.id);
  }
};

// In signOut function:
const signOut = async () => {
  if (user?.id) {
    await unregisterPushNotifications(user.id);
  }
  
  // ... existing logout code ...
};
```

---

## 📱 Step 5: Update App.tsx

Add notification handlers:

**File:** `App.tsx`

```typescript
import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { handleNotificationResponse } from './src/services/pushNotificationService';

export default function App() {
  const navigationRef = useRef<any>(null);
  const notificationListener = useRef<any>();
  const responseListener = useRef<any>();

  useEffect(() => {
    // Listen for notifications received while app is open
    notificationListener.current = Notifications.addNotificationReceivedListener(notification => {
      console.log('Notification received:', notification);
    });

    // Listen for notification taps
    responseListener.current = Notifications.addNotificationResponseReceivedListener(response => {
      if (navigationRef.current) {
        handleNotificationResponse(response, navigationRef.current);
      }
    });

    return () => {
      Notifications.removeNotificationSubscription(notificationListener.current);
      Notifications.removeNotificationSubscription(responseListener.current);
    };
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <AuthProvider>
          <RootNavigator ref={navigationRef} />
        </AuthProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
```

---

## 🔔 Step 6: Update Notification Creation

Replace all `supabase.from('notifications').insert()` calls with the new service:

**Before:**
```typescript
await supabase.from('notifications').insert({
  user_id: userId,
  type: 'approval',
  title: 'Payment Approved',
  message: 'Your payment has been approved!',
  data: { payment_id: 'uuid' }
});
```

**After:**
```typescript
import { createNotificationWithPush } from '../services/pushNotificationService';

await createNotificationWithPush(
  userId,
  'approval',
  'Payment Approved',
  'Your payment has been approved!',
  { payment_id: 'uuid' }
);
```

---

## 📝 Step 7: Update app.json

Add notification configuration:

```json
{
  "expo": {
    "name": "UniHouse",
    "slug": "unihouse",
    "version": "1.0.0",
    "notification": {
      "icon": "./assets/notification-icon.png",
      "color": "#42A5F5",
      "androidMode": "default",
      "androidCollapsedTitle": "{{unread_count}} new notifications"
    },
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/adaptive-icon.png",
        "backgroundColor": "#FFFFFF"
      },
      "permissions": [
        "RECEIVE_BOOT_COMPLETED",
        "VIBRATE",
        "NOTIFICATIONS"
      ],
      "googleServicesFile": "./google-services.json"
    },
    "ios": {
      "supportsTablet": true,
      "infoPlist": {
        "UIBackgroundModes": ["remote-notification"]
      }
    }
  }
}
```

---

## 🧪 Step 8: Test Push Notifications

### Test on Physical Device
1. Build and install app on physical device
2. Login to the app
3. Check console for push token
4. Close the app completely
5. Trigger a notification (e.g., send message, approve payment)
6. **You should see a pop-up notification!**

### Test Notification Manually
```typescript
import { sendPushNotification } from './src/services/pushNotificationService';

// Send test notification
await sendPushNotification(
  'user-id',
  'Test Notification',
  'This is a test push notification!',
  { type: 'test' }
);
```

---

## 🎯 How It Works

### 1. User Logs In
```
Login → Request permissions → Get push token → Save to database
```

### 2. Event Occurs
```
Payment approved → Create notification → Send push → User gets pop-up
```

### 3. User Taps Notification
```
Tap notification → App opens → Navigate to relevant screen
```

### 4. User Logs Out
```
Logout → Remove push token → No more notifications
```

---

## 🔔 Notification Types & Navigation

| Type | Pop-up Title | Navigates To |
|------|-------------|--------------|
| message | New Message | Support Chat |
| approval | Payment Approved | My Bookings |
| rejection | Payment Rejected | My Bookings |
| review | New Rating | Profile |
| listing | New Listing | Listing Detail |
| marketplace | Marketplace Update | Marketplace |
| advertising | Advertising Update | Dashboard |
| booking | Booking Update | My Bookings |
| system | System Announcement | Notifications |

---

## 📊 Features

### ✅ What Works Now

**In-App (App Open):**
- Real-time notification updates
- Notification center
- Unread badges
- Mark as read

**Push (App Closed):**
- Pop-up notifications
- Sound and vibration
- Badge count on app icon
- Tap to open app
- Navigate to relevant screen

---

## 🔧 Configuration Options

### Notification Sound
```typescript
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,      // Enable/disable sound
    shouldSetBadge: true,        // Enable/disable badge
  }),
});
```

### Android Channel
```typescript
await Notifications.setNotificationChannelAsync('default', {
  name: 'default',
  importance: Notifications.AndroidImportance.MAX,
  vibrationPattern: [0, 250, 250, 250],  // Vibration pattern
  lightColor: '#FF231F7C',                // LED color
  sound: 'default',                       // Sound file
});
```

### iOS Badge
```typescript
// Update badge count
await Notifications.setBadgeCountAsync(5);

// Clear badge
await Notifications.setBadgeCountAsync(0);
```

---

## 🛠️ Troubleshooting

### Issue: No push token
**Solutions:**
1. Must use physical device (not simulator)
2. Check permissions are granted
3. Check internet connection
4. Restart app

### Issue: Notifications not appearing
**Solutions:**
1. Check device notification settings
2. Verify push token is saved in database
3. Check Expo push notification status
4. Verify app is completely closed (not just minimized)

### Issue: App doesn't open on tap
**Solutions:**
1. Check notification data includes type
2. Verify navigation ref is set
3. Check screen names match

### Issue: Simulator error
**Solution:**
Push notifications don't work on iOS Simulator or Android Emulator. Must use physical device.

---

## 📈 Monitoring

### Check Push Logs
```sql
SELECT 
  user_id,
  title,
  status,
  error_message,
  sent_at
FROM push_notification_logs
WHERE sent_at > NOW() - INTERVAL '24 hours'
ORDER BY sent_at DESC;
```

### Check Success Rate
```sql
SELECT 
  status,
  COUNT(*) as count,
  ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER(), 2) as percentage
FROM push_notification_logs
WHERE sent_at > NOW() - INTERVAL '7 days'
GROUP BY status;
```

---

## 🎉 Summary

After setup, you'll have:

✅ **Pop-up notifications** when app is closed  
✅ **Sound and vibration** alerts  
✅ **Badge count** on app icon  
✅ **Tap to open** and navigate  
✅ **Push token** management  
✅ **Delivery tracking** and logs  
✅ **Automatic registration** on login  
✅ **Automatic cleanup** on logout  
✅ **Works on iOS and Android**  
✅ **Secure with RLS policies**  

Users will now receive notifications even when the app is completely closed! 🔔📱✨
