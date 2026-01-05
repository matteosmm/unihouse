# Real Audio/Video Calls with ZegoCloud

## ✅ Status: INTEGRATED

ZegoCloud Express SDK is now integrated for real audio/video streaming.

## Credentials Configured

```
App ID: 1736167773
App Sign: 497703194a893a0dfa2cb9e54a568e53a666a666f9e51a0a1ddc62b1489fe733
Callback Secret: 497703194a893a0dfa2cb9e54a568e53
```

## How It Works

1. **Caller initiates call** → Creates call session → Navigates to ZegoCallScreen
2. **Receiver gets push notification** → IncomingCallScreen pops up via Supabase Realtime
3. **Receiver answers** → Navigates to ZegoCallScreen with same room ID
4. **Both users connected** → ZegoCloud handles real audio/video streaming

## Files

- `src/services/videoCallService.ts` - ZegoCloud credentials
- `src/screens/ZegoCallScreen.tsx` - Real call screen with ZegoCloud Express SDK
- `src/screens/IncomingCallScreen.tsx` - Incoming call UI
- `src/screens/ActiveCallScreen.tsx` - Fallback call UI
- `src/services/callService.ts` - Call initiation logic
- `src/services/incomingCallService.ts` - Incoming call detection

## OTA Update Published

Update ID: e7eab5bb-0c87-43c6-bec5-464c916ebad1
Branch: preview
Message: ZegoCloud real audio calls integration

## Testing

1. Open the app on your preview build
2. The OTA update will download automatically
3. User A calls User B from chat
4. User B sees incoming call screen
5. When answered, both connect via ZegoCloud

## Native Build Required

For full ZegoCloud functionality, you need a native build:

```bash
eas build --profile preview --platform android
```

The OTA update includes the JS code, but the native ZegoCloud SDK requires a rebuild.

## Fallback Behavior

If ZegoCloud SDK is not available (e.g., in Expo Go), the app falls back to ActiveCallScreen which provides the call UI without actual audio streaming.

## Push Notifications When App Closed

For push notifications when the app is completely closed:

1. Set `FIREBASE_PRIVATE_KEY` in Supabase Edge Function secrets
2. Use a native build (not Expo Go)
3. See `PUSH_WHEN_APP_CLOSED.md` for details
