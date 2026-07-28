# Push Notifications Error Fix

## Common Issues & Solutions

### 1. **Database Setup Issue**
The most common problem is missing database tables or functions.

**Fix:** Run the complete SQL setup:

```sql
-- Run this in Supabase SQL Editor
-- This ensures all required tables and functions exist

-- Create push_notification_logs table
CREATE TABLE IF NOT EXISTS public.push_notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  push_token TEXT,
  title TEXT,
  body TEXT,
  data JSONB DEFAULT '{}',
  status TEXT DEFAULT 'pending',
  error_message TEXT,
  receipt_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create user_push_tokens table
CREATE TABLE IF NOT EXISTS public.user_push_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  push_token TEXT NOT NULL UNIQUE,
  device_info JSONB DEFAULT '{}',
  active BOOLEAN DEFAULT true,
  last_used_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add push_token column to users table if missing
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS push_token TEXT;

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_user_id ON public.user_push_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_active ON public.user_push_tokens(active);
CREATE INDEX IF NOT EXISTS idx_push_notification_logs_user_id ON public.push_notification_logs(user_id);

-- Enable RLS
ALTER TABLE public.user_push_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_notification_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
DROP POLICY IF EXISTS "Users can manage own push tokens" ON public.user_push_tokens;
CREATE POLICY "Users can manage own push tokens"
  ON public.user_push_tokens FOR ALL
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can view own push logs" ON public.push_notification_logs;
CREATE POLICY "Users can view own push logs"
  ON public.push_notification_logs FOR SELECT
  USING (auth.uid() = user_id);

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_push_tokens TO authenticated;
GRANT SELECT, INSERT ON public.push_notification_logs TO authenticated;

-- Create get_user_push_token function
CREATE OR REPLACE FUNCTION public.get_user_push_token(user_uuid UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  token TEXT;
BEGIN
  -- Try user_push_tokens first
  SELECT push_token INTO token
  FROM user_push_tokens 
  WHERE user_id = user_uuid AND active = true 
  ORDER BY last_used_at DESC 
  LIMIT 1;
  
  IF token IS NOT NULL THEN
    RETURN token;
  END IF;
  
  -- Fallback to users.push_token
  SELECT push_token INTO token
  FROM users
  WHERE id = user_uuid;
  
  RETURN token;
END;
$$;

-- Create update_user_push_token function
CREATE OR REPLACE FUNCTION public.update_user_push_token(
  user_uuid UUID,
  token TEXT,
  device_data JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Deactivate old tokens for this user
  UPDATE user_push_tokens
  SET active = false
  WHERE user_id = user_uuid AND active = true;
  
  -- Insert or update the new token
  INSERT INTO user_push_tokens (user_id, push_token, device_info, active, last_used_at)
  VALUES (user_uuid, token, device_data, true, NOW())
  ON CONFLICT (push_token) 
  DO UPDATE SET 
    user_id = user_uuid,
    device_info = device_data,
    active = true,
    last_used_at = NOW();
  
  -- Also update users.push_token for backward compatibility
  UPDATE users
  SET push_token = token
  WHERE id = user_uuid;
END;
$$;

-- Create remove_user_push_token function
CREATE OR REPLACE FUNCTION public.remove_user_push_token(user_uuid UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE user_push_tokens
  SET active = false
  WHERE user_id = user_uuid;
  
  UPDATE users
  SET push_token = NULL
  WHERE id = user_uuid;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.get_user_push_token(UUID) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.update_user_push_token(UUID, TEXT, JSONB) TO authenticated;
GRANT EXECUTE ON FUNCTION public.remove_user_push_token(UUID) TO authenticated;
```

### 2. **Expo Go Limitation (Most Common)**

**Problem:** Push notifications don't work in Expo Go on Android (SDK 53+)

**Solution:** Build with EAS and install APK on device

```bash
# Build APK for testing
eas build --platform android --profile preview

# Build AAB for Play Store
eas build --platform android --profile production
```

### 3. **Missing Notification Permissions**

**Problem:** App doesn't have notification permissions

**Solution:** Check device settings:
- Android: Settings > Apps > UniHouse > Notifications > Allow
- iOS: Settings > UniHouse > Notifications > Allow

### 4. **Project ID Missing**

**Problem:** Expo project ID not found

**Solution:** Already configured in app.json ✅
```json
"extra": {
  "eas": {
    "projectId": "1e7fb518-a2fa-4dea-9a73-3c3afc089e6e"
  }
}
```

### 5. **Testing Push Notifications**

**Steps to test:**
1. Build with EAS: `eas build --platform android --profile preview`
2. Install APK on physical device (not simulator)
3. Login to app
4. Grant notification permissions
5. Close app completely
6. Trigger notification (send message, approve payment, etc.)
7. Should see pop-up notification!

### 6. **Debug Commands**

Check if push tokens are being saved:
```sql
-- Check users with push tokens
SELECT id, full_name, email, push_token 
FROM users 
WHERE push_token IS NOT NULL 
LIMIT 10;

-- Check push token table
SELECT * FROM user_push_tokens 
WHERE active = true 
ORDER BY created_at DESC 
LIMIT 10;

-- Check push logs
SELECT * FROM push_notification_logs 
ORDER BY created_at DESC 
LIMIT 10;
```

## Quick Fix Steps

1. **Run the SQL above** in Supabase SQL Editor
2. **Build with EAS** (not Expo Go)
3. **Install on physical device**
4. **Test notifications**

## Common Error Messages & Solutions

| Error | Solution |
|-------|----------|
| "No push token found" | User needs to login again to register token |
| "Invalid token format" | Token corruption - logout/login to refresh |
| "Permission denied" | Grant notification permissions in device settings |
| "Project ID not found" | Already fixed in app.json ✅ |
| "Expo Go limitation" | Use EAS build instead |

## Verification

After applying fixes, verify:
- ✅ Database tables exist
- ✅ RLS policies are set
- ✅ Functions are created
- ✅ App built with EAS
- ✅ Installed on physical device
- ✅ Notifications work when app is closed

The push notification system should now work properly! 🔔✨