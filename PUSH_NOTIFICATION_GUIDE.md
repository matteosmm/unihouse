# Push Notifications - Complete Guide

## Why Push Notifications Don't Work in Expo Go (SDK 53+)

Starting with SDK 53, **Expo Go no longer supports remote push notifications on Android**. This is an Expo limitation, not a code issue.

## How to Get Push Notifications Working (Like WhatsApp/Facebook)

### Step 1: Build with EAS

```bash
# For testing (APK)
eas build --platform android --profile preview

# For production (AAB for Play Store)
eas build --platform android --profile production
```

### Step 2: Install the APK

Download and install the APK from the EAS build. Push notifications will now work even when the app is closed.

### Step 3: How It Works

```
User Action → Your App → Expo Push Service → Firebase (FCM) → User's Device
```

1. **App registers** for push notifications and gets an Expo Push Token
2. **Token is stored** in Supabase (`user_push_tokens` table)
3. **When notification is sent**, your app calls Expo Push API
4. **Expo forwards** to Firebase Cloud Messaging (FCM)
5. **FCM delivers** to the device - even when app is closed!

## Current Implementation

### Push Token Registration (`pushNotificationService.ts`)
- Registers device for push notifications
- Stores token in Supabase
- Creates Android notification channel with MAX importance

### Notification Channel Settings
```typescript
{
  name: 'UniHouse Notifications',
  importance: AndroidImportance.MAX,  // Shows as heads-up notification
  vibrationPattern: [0, 250, 250, 250],
  sound: 'default',
  enableVibrate: true,
  enableLights: true,
  showBadge: true,
  lockscreenVisibility: PUBLIC,  // Shows on lock screen
}
```

### When Notifications Are Sent
- ✅ New messages in chat
- ✅ Booking updates
- ✅ Payment approvals/rejections
- ✅ New user registrations (to admins)
- ✅ Marketplace item updates
- ✅ Advertising approvals

## Admin Notifications for New Users

When a new user registers, all admins receive:
1. **In-app notification** (stored in `notifications` table)
2. **Push notification** (sent via Expo Push API)

Message format:
```
🎉 New User Registration
{fullName} ({role}) has joined UniHouse from {university}
```

## Troubleshooting

### "No push token found for user"
- User hasn't granted notification permissions
- User is on Expo Go (won't work on SDK 53+)
- Token registration failed

### Notifications not showing when app closed
- Must use EAS build, not Expo Go
- Check notification channel importance is MAX
- Verify FCM is properly configured (automatic with EAS)

### Testing Push Notifications
1. Build with EAS: `eas build --platform android --profile preview`
2. Install APK on device
3. Login as a user
4. Have another user send a message or trigger a notification
5. Close the app completely
6. Notification should appear!

## SQL: Ensure Push Token Table Exists

```sql
-- Create push tokens table if not exists
CREATE TABLE IF NOT EXISTS public.user_push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  push_token TEXT NOT NULL UNIQUE,
  device_info JSONB DEFAULT '{}',
  active BOOLEAN DEFAULT true,
  last_used_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_user_id ON public.user_push_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_active ON public.user_push_tokens(active);

-- RLS
ALTER TABLE public.user_push_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own push tokens"
  ON public.user_push_tokens FOR ALL
  USING (auth.uid() = user_id);

-- RPC to get user's push token (bypasses RLS for sending notifications)
CREATE OR REPLACE FUNCTION public.get_user_push_token(user_uuid UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (
    SELECT push_token 
    FROM user_push_tokens 
    WHERE user_id = user_uuid AND active = true 
    ORDER BY last_used_at DESC 
    LIMIT 1
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_user_push_token(UUID) TO authenticated;
```

## Summary

| Environment | Push When App Closed | Solution |
|-------------|---------------------|----------|
| Expo Go | ❌ No | Build with EAS |
| EAS Preview Build | ✅ Yes | Install APK |
| EAS Production Build | ✅ Yes | Publish to Play Store |
