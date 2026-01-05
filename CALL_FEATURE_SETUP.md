# In-App Call Feature - Complete Setup

## ✅ What's Implemented

### 1. VideoCallScreen (`src/screens/VideoCallScreen.tsx`)
- Full-screen calling UI with avatar display
- Voice and video call support
- Call states: connecting, ringing, connected, ended, declined, no_answer
- Call duration timer
- Controls: mute, camera toggle, speaker toggle
- Pulse animation while ringing
- Answer/Decline buttons for incoming calls
- Real-time call status via Supabase Realtime

### 2. Call Service (`src/services/callService.ts`)
- `handleChatCall()` - Initiates call from chat screen
- `logCallAttempt()` - Logs calls to database
- `sendCallNotification()` - Sends push notification to receiver
- Phone and WhatsApp fallback options

### 3. Integration Points
- **ChatScreen**: Voice and video call buttons in header
- **ListingDetailScreen**: Call buttons in footer
- **Navigation**: VideoCall screen registered in StudentStack and AgentStack

## 🚀 Setup Steps

### Step 1: Run the SQL
Run `VIDEO_CALL_SQL.sql` in Supabase SQL Editor:
```sql
-- Creates call_sessions and call_logs tables
-- Sets up RLS policies
-- Enables Realtime for call status updates
```

### Step 2: Enable Realtime in Supabase
1. Go to Supabase Dashboard → Database → Replication
2. Enable replication for `call_sessions` table
3. Or run: `ALTER PUBLICATION supabase_realtime ADD TABLE public.call_sessions;`

### Step 3: Build with EAS
```bash
eas build --platform android --profile preview
```

## 📱 How It Works

### Making a Call (Caller)
1. User taps voice/video call button
2. App navigates to VideoCallScreen with `isCaller: true`
3. Call session created in `call_sessions` table
4. Push notification sent to receiver
5. Caller sees "Ringing..." with pulse animation
6. Phone vibrates in pattern
7. After 30 seconds without answer → "No answer"

### Receiving a Call (Receiver)
1. Receiver gets push notification
2. Tapping notification opens VideoCallScreen with `isCaller: false`
3. Receiver sees "Incoming call..." with Answer/Decline buttons
4. Tapping Answer:
   - Broadcasts "answered" status via Supabase Realtime
   - Both users see "Connected" state
   - Call timer starts
5. Tapping Decline:
   - Broadcasts "declined" status
   - Caller sees "Call declined"

### During Call
- Mute/Unmute microphone
- Toggle camera (video calls)
- Switch speaker/earpiece
- End call button

### Call Status Sync
- Uses Supabase Realtime broadcast channels
- Channel name: `call:{callId}`
- Events: `answered`, `declined`, `ended`

## 🔧 Troubleshooting

### Call not connecting
1. Check Supabase Realtime is enabled for `call_sessions`
2. Verify RLS policies allow the user to access the call
3. Check browser console for WebSocket errors

### Push notification not received
1. Ensure Firebase is configured (`google-services.json`)
2. Check user has push token in database
3. Verify FCM_SERVER_KEY is set in Supabase secrets

### Call status not updating
1. Check Supabase Realtime subscription is active
2. Verify channel name matches: `call:{callId}`
3. Check for errors in console logs

## 📁 Files

- `src/screens/VideoCallScreen.tsx` - Main call UI
- `src/services/callService.ts` - Call logic and helpers
- `src/screens/student/ChatScreen.tsx` - Call buttons integration
- `src/screens/student/ListingDetailScreen.tsx` - Call buttons integration
- `VIDEO_CALL_SQL.sql` - Database schema

## 🎯 Future Enhancements

For real audio/video streaming, integrate:
- **ZegoCloud** - Easiest setup, 10k free minutes/month
- **Agora** - More customizable
- **Twilio** - Enterprise-grade

See `IN_APP_CALLING_SETUP.md` for WebRTC integration guide.
