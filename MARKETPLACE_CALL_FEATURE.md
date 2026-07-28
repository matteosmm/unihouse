# Marketplace Chat Call Feature

## ✅ Feature Added

Online voice and video calling has been added to:
1. **Marketplace Chats** - Call buttons in chat header
2. **Listing Details** - Call buttons next to Message Agent

## 📱 How It Works

### Voice Calls (📞)
- Taps the phone icon
- Opens device's native phone dialer
- Calls the agent/seller's phone number directly

### Video Calls (📹)
- Taps the video icon
- Opens WhatsApp for video calling
- Falls back to WhatsApp chat if video call URL not supported

## 🔧 Setup Required

### 1. Run SQL Setup
Copy and run `CALL_FEATURE_SQL.sql` in Supabase SQL Editor:
- Creates `call_logs` table for tracking calls
- Adds RLS policies for security
- Creates call statistics function

### 2. Users Need Phone Numbers
For calls to work, users must have their phone number in their profile.
- The chat header shows "• Available for calls" if the other user has a phone number
- If no phone number, an alert prompts the user to message instead

## 📍 Where It Appears

### 1. Marketplace Chat Screen
- Voice call button (📞) in header
- Video call button (📹) in header
- Status indicator shows if user is available for calls

### 2. Listing Detail Screen
- Voice call button (📞) in footer
- Video call button (📹) in footer
- Next to "Message" and "Book Now" buttons

## 🎯 Features

### Call Buttons
- 📞 Voice call button - Opens phone dialer
- 📹 Video call button - Opens WhatsApp

### Call Logging
- All call attempts are logged to `call_logs` table
- Tracks: caller, receiver, call type, status, duration
- Can be used for analytics and dispute resolution

### Push Notifications
- When you call someone, they receive a push notification
- Shows "📞 Incoming Voice Call" or "📹 Incoming Video Call"
- Includes caller name

## 📊 Database Schema

```sql
call_logs table:
- id (UUID)
- chat_id (UUID) - Links to chat
- caller_id (UUID) - Who initiated
- receiver_id (UUID) - Who was called
- call_type ('voice' | 'video')
- status ('initiated' | 'ringing' | 'answered' | 'missed' | 'declined' | 'ended')
- started_at (timestamp)
- answered_at (timestamp)
- ended_at (timestamp)
- duration_seconds (integer)
```

## 🔒 Security

- RLS policies ensure users can only see their own calls
- Users can only create call logs where they are the caller
- Phone numbers are only visible to chat participants

## 📱 User Experience

### From Listing Detail:
1. User views a listing
2. Sees call buttons (📞 📹) in footer next to Message/Book
3. Taps voice or video call button
4. If agent has phone number → Call initiates
5. If no phone number → Prompted to message instead

### From Chat:
1. User opens marketplace chat
2. Sees call buttons in header (📞 📹)
3. Taps voice or video call button
4. Call initiates or WhatsApp opens

## 🚀 Deployment

After adding this feature:

1. **Run SQL**: Execute `CALL_FEATURE_SQL.sql` in Supabase
2. **OTA Update**: `eas update --branch production --message "Add voice and video calls to listings and chats"`
3. **Test**: Open a listing and try the call buttons

## 📝 Files Changed

- `src/services/callService.ts` - Call service
- `src/screens/student/ChatScreen.tsx` - Call buttons in chat header
- `src/screens/student/ListingDetailScreen.tsx` - Call buttons in footer
- `CALL_FEATURE_SQL.sql` - Database setup

## 🎉 Result

Users can now:
- ✅ Make voice calls from listing details
- ✅ Make video calls via WhatsApp from listing details
- ✅ Make voice/video calls from marketplace chats
- ✅ See if agent is available for calls
- ✅ Receive notifications when someone calls
- ✅ Have call history logged for reference

The feature works for both listings and marketplace chats! 📞📹✨