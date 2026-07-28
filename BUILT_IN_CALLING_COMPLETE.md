# Built-In Voice & Video Calling - Complete Setup

## ✅ What's Been Implemented

### 1. Built-In Call Screen (`src/screens/VideoCallScreen.tsx`)
- Full-screen calling UI (like WhatsApp/Telegram)
- Voice and video call support
- Call controls: mute, camera toggle, speaker toggle
- Call status: connecting, ringing, connected, ended
- Call duration timer
- Push notifications to receiver
- Realtime call status via Supabase channels

### 2. Call Service Updates (`src/services/callService.ts`)
- `handleChatCall()` now navigates to built-in call screen
- Supports both voice and video calls
- Logs calls to database
- Sends push notifications

### 3. Chat Screen Updates (`src/screens/student/ChatScreen.tsx`)
- Voice call button → Opens built-in voice call
- Video call button → Opens built-in video call

### 4. Listing Detail Screen Updates (`src/screens/student/ListingDetailScreen.tsx`)
- Voice call button → Opens built-in voice call
- Video call button → Opens built-in video call

---

## 🚀 Setup Steps

### Step 1: Run the SQL
Run `VIDEO_CALL_SQL.sql` in Supabase SQL Editor to create:
- `call_sessions` table
- `call_logs` table
- RLS policies
- Realtime subscription

### Step 2: Run Push Notification SQL
Run `RELIABLE_PUSH_SQL.sql` in Supabase SQL Editor for:
- Push notification tables
- Helper functions
- Server-side push via Edge Function

### Step 3: Deploy Edge Function (Optional but Recommended)
```bash
cd supabase
supabase functions deploy send-push-notification
```

### Step 4: Build with EAS
Push notifications require a native build (not Expo Go):
```bash
eas build --platform android --profile preview
```

---

## 📱 How It Works

### Making a Call
1. User taps voice/video call button
2. App navigates to VideoCallScreen
3. Call session created in database
4. Push notification sent to receiver
5. Caller sees "Ringing..." status
6. If receiver answers, both see "Connected"

### Receiving a Call
1. Receiver gets push notification
2. Tapping notification opens the app
3. Receiver can answer or decline
4. Call status synced via Supabase Realtime

### Current Limitations
- **Audio/Video streams are simulated** - The UI is complete but actual WebRTC streaming requires a third-party SDK
- For real video/audio, integrate ZegoCloud or Agora (see IN_APP_CALLING_SETUP.md)

---

## 🔧 For Real Video Streaming

To enable actual video/audio streaming, you need a WebRTC provider:

### Option 1: ZegoCloud (Recommended)
1. Sign up at https://console.zegocloud.com/
2. Get App ID and App Sign
3. Install SDK: `npm install @zegocloud/zego-uikit-prebuilt-call-rn`
4. Update `src/services/videoCallService.ts` with credentials
5. Build with EAS

### Option 2: Agora
1. Sign up at https://console.agora.io/
2. Get App ID
3. Install SDK: `npx expo install react-native-agora`
4. Update credentials
5. Build with EAS

---

## 📋 Files Modified

- `src/screens/VideoCallScreen.tsx` - Complete rewrite with full call UI
- `src/services/callService.ts` - Updated to use built-in calling
- `src/screens/student/ChatScreen.tsx` - Call buttons use built-in calling
- `src/screens/student/ListingDetailScreen.tsx` - Call buttons use built-in calling
- `VIDEO_CALL_SQL.sql` - Database schema for calls

---

## ✅ Testing

1. Run the SQL files in Supabase
2. Build with EAS: `eas build --platform android --profile preview`
3. Install the APK
4. Open a chat and tap the call button
5. You should see the call screen with "Ringing..." status
