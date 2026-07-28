# Push Notifications When App is Closed

## Current Status

Your push notification system supports both:
1. **Expo Push** - Works in Expo Go and development builds
2. **Firebase Cloud Messaging (FCM)** - Works when app is closed (requires native build)

## For Notifications When App is Closed

Push notifications when the app is completely closed require **Firebase Cloud Messaging** with a **native build**.

### Step 1: Set Firebase Private Key in Supabase

You have a Firebase service account JSON file. Extract the private key and set it in Supabase:

1. Open your Firebase service account JSON file (`unihouse-b981f-8aa2c9ff0837.json`)
2. Copy the `private_key` value (starts with `-----BEGIN PRIVATE KEY-----`)
3. Go to Supabase Dashboard → Settings → Edge Functions → Secrets
4. Add secret: `FIREBASE_PRIVATE_KEY` = paste the private key

Or via CLI:
```bash
supabase secrets set FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEvQ...your-key-here...\n-----END PRIVATE KEY-----\n"
```

### Step 2: Deploy Edge Function

```bash
cd supabase
supabase functions deploy send-push-notification
```

### Step 3: Build with EAS (Required for FCM)

Expo Go doesn't support FCM. You need a native build:

```bash
# Preview build (for testing)
eas build --platform android --profile preview
```

### Step 4: Test

1. Install the preview build on your device
2. Close the app completely (swipe away from recent apps)
3. Send a test notification from another device or Supabase
4. You should see the notification even with app closed

## OTA Updates

Yes, OTA updates work with preview builds! After building once, you can push JS updates:

```bash
# Publish OTA update to preview channel
eas update --branch preview --message "Push notification fixes"
```

## How It Works

1. **App Open/Foreground**: Expo notifications handle display
2. **App Background**: Firebase handles delivery, Expo shows notification
3. **App Closed**: Firebase delivers directly to device, system shows notification

## Troubleshooting

### Notifications not showing when app closed
- Ensure you're using EAS build (not Expo Go)
- Check FIREBASE_PRIVATE_KEY is set in Supabase secrets
- Verify google-services.json is in project root
- Check device battery optimization settings

### Token not registering
- Check internet connection
- Verify Firebase project setup
- Look at console logs for errors

### Delayed notifications
- Android may batch notifications for battery
- Disable battery optimization for the app
- Use high priority in notification payload (already configured)
