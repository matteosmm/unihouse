# Push Notifications — Expo + Firebase setup (WhatsApp-style closed-app popups)

This app now sends push notifications **directly through the Expo Push API** from
the client. On Android, Expo delivers them via **Firebase Cloud Messaging (FCM)**
using the bundled `google-services.json`, so notifications pop up as heads-up
banners **even when the app is fully closed** — no Supabase edge function and no
FCM server key handling in the app.

## What changed in the code
- `src/services/pushNotificationService.ts`
  - Registers **Expo push tokens only** (`ExponentPushToken[...]`). Legacy raw FCM
    tokens are discarded and replaced automatically on next launch.
  - `sendPushNotification` posts straight to `https://exp.host/--/api/v2/push/send`.
    The Supabase edge-function / RPC send paths were removed.
  - Urgent types (`message`, `chat`, `call`, `incoming_call`) use the high-priority
    `urgent` Android channel (heads-up + can bypass Do Not Disturb).
- `src/services/firebaseNotificationService.ts` — `getFCMToken` now returns an
  Expo token (never a raw FCM token).
- `app.json` — `expo-notifications` plugin now sets `color`, `defaultChannel`,
  and `enableBackgroundRemoteNotifications`.

No database changes are required — tokens are still stored in `user_push_tokens`
/ `users.push_token` exactly as before.

## One-time setup you MUST do (only you can do this)
Closed-app delivery needs Expo's push service to be allowed to talk to your
Firebase project. This is a credential + build step, not code.

### 1. Upload FCM credentials to Expo
Your Firebase project (the one that produced `google-services.json`, sender id
in that file) must have its **FCM V1 service account key** uploaded to EAS:

```bash
eas credentials
```
Choose **Android → push notifications (FCM V1)** and upload the service-account
JSON from Firebase Console → Project Settings → Service accounts → *Generate new
private key*.

(Reference: https://docs.expo.dev/push-notifications/fcm-credentials/)

### 2. Rebuild the app
Notification config changes (`app.json`) and token behaviour only take effect in
a **new native build** — you cannot test this over the running Metro server or in
Expo Go:

```bash
eas build --profile development --platform android
```
Install the resulting APK, open it once (this registers the Expo token), then
fully close it.

## How to verify closed-app popups
1. Log in on a **physical Android device** with the new build; accept the
   notification permission prompt.
2. Confirm a token was stored: the `user_push_tokens` row for that user should
   start with `ExponentPushToken[`.
3. **Fully close the app** (swipe it away).
4. From another account/device trigger a notification (send a chat message, file
   a complaint, etc.), or send a test from Expo's tool:
   https://expo.dev/notifications — paste the `ExponentPushToken[...]`, set a
   title/body, and send.
5. A heads-up banner should appear on the closed device. Tapping it opens the app
   and routes to the relevant screen (handled in `handleNotificationResponse`).

## Notes
- **Expo Go will not work** for remote push on Android (SDK 53+). Always use a
  dev/production build.
- iOS additionally needs an APNs key uploaded via `eas credentials`.
- If sends log `DeviceNotRegistered`, that token is stale — it clears on the
  user's next launch when a fresh Expo token is registered.
- If sends log `MismatchSenderId`, the FCM credentials in step 1 don't match the
  `google-services.json` bundled in the build — re-upload from the same Firebase
  project.
