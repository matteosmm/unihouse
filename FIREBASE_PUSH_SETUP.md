# Firebase Push Notifications Setup

## Overview
This guide helps you set up Firebase Cloud Messaging (FCM) for reliable push notifications that work even when the app is closed.

## Step 1: Create Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project"
3. Enter project name: `UniHouse`
4. Disable Google Analytics (optional)
5. Click "Create project"

## Step 2: Add Android App

1. In Firebase Console, click the Android icon
2. Enter package name: `com.unihomes.unihouse`
3. Enter app nickname: `UniHouse`
4. Click "Register app"
5. Download `google-services.json`
6. Place it in your project root folder (same level as `app.json`)

## Step 3: Add iOS App (Optional)

1. In Firebase Console, click "Add app" → iOS
2. Enter bundle ID: `com.unihomes.unihouse`
3. Enter app nickname: `UniHouse`
4. Click "Register app"
5. Download `GoogleService-Info.plist`
6. Place it in your project root folder

## Step 4: Get Server Key

1. In Firebase Console, go to Project Settings (gear icon)
2. Click "Cloud Messaging" tab
3. Under "Cloud Messaging API (Legacy)", copy the **Server key**
4. Save this key - you'll need it for the Edge Function

## Step 5: Install Dependencies

Run these commands:

```bash
npm install @react-native-firebase/app @react-native-firebase/messaging
```

## Step 6: Configure Supabase Edge Function

Add the FCM Server Key to your Supabase project:

1. Go to Supabase Dashboard → Settings → Edge Functions
2. Add secret: `FCM_SERVER_KEY` = your Firebase Server Key

Or via CLI:
```bash
supabase secrets set FCM_SERVER_KEY=your-server-key-here
```

## Step 7: Deploy Edge Function

```bash
cd supabase
supabase functions deploy send-push-notification
```

## Step 8: Build with EAS

Firebase requires a native build (not Expo Go):

```bash
# Development build
eas build --platform android --profile development

# Preview build (for testing)
eas build --platform android --profile preview

# Production build
eas build --platform android --profile production
```

## File Structure

After setup, your project should have:

```
project/
├── google-services.json          # Android Firebase config
├── GoogleService-Info.plist      # iOS Firebase config (optional)
├── app.json                      # Updated with Firebase plugins
├── src/
│   └── services/
│       └── firebaseNotificationService.ts
└── supabase/
    └── functions/
        └── send-push-notification/
            └── index.ts
```

## Testing

### Test Local Notification
```typescript
import { showLocalNotification } from './src/services/firebaseNotificationService';

// Show a test notification
showLocalNotification('Test', 'This is a test notification');
```

### Test Push Notification
```typescript
import { sendPushNotificationFirebase } from './src/services/firebaseNotificationService';

// Send to a specific user
await sendPushNotificationFirebase(
  'user-id-here',
  'Hello!',
  'This is a push notification',
  { type: 'test' }
);
```

## Troubleshooting

### Notifications not showing when app is closed
1. Make sure you're using an EAS build (not Expo Go)
2. Check that `google-services.json` is in the project root
3. Verify FCM_SERVER_KEY is set in Supabase secrets

### Token registration fails
1. Check internet connection
2. Verify Firebase project is set up correctly
3. Check console logs for specific errors

### Notifications delayed
1. Android may batch notifications for battery optimization
2. Disable battery optimization for the app in device settings
3. Use high priority in notification payload

## Integration with Existing Code

The Firebase service is designed to work alongside the existing Expo notification service. It will:

1. Try Firebase first (if available)
2. Fall back to Expo Push if Firebase isn't configured
3. Support both FCM and Expo tokens in the database

## SQL Updates

Run this SQL to add token type tracking:

```sql
-- Add token_type column to track FCM vs Expo tokens
ALTER TABLE public.user_push_tokens 
ADD COLUMN IF NOT EXISTS token_type TEXT DEFAULT 'expo';

-- Update device_info to include token type
-- This is handled automatically by the service
```

## Next Steps

1. ✅ Create Firebase project
2. ✅ Download `google-services.json`
3. ✅ Install Firebase packages
4. ✅ Set FCM_SERVER_KEY in Supabase
5. ✅ Deploy Edge Function
6. ✅ Build with EAS
7. ✅ Test notifications
