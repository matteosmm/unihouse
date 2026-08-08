# Notification Rollout Checklist

Use this checklist to complete Expo + Firebase push notification rollout for UniHouse.

## 1) Local Baseline

- [ ] `expo-notifications`, `expo-device`, `@react-native-firebase/app`, and `@react-native-firebase/messaging` are installed.
- [ ] `google-services.json` exists in project root.
- [ ] `app.json` contains:
  - [ ] `expo-notifications` plugin
  - [ ] `android.googleServicesFile`
  - [ ] `ios.infoPlist.UIBackgroundModes` includes `remote-notification`
  - [ ] `extra.eas.projectId`

## 2) Supabase Database Setup

Run in Supabase SQL editor:

```sql
-- Use project root SQL
-- FIX_PUSH_NOTIFICATIONS_SQL.sql
```

Verify required functions:

```sql
select routine_name
from information_schema.routines
where routine_schema = 'public'
  and routine_name in (
    'get_user_push_token',
    'update_user_push_token',
    'remove_user_push_token',
    'create_notification',
    'get_unread_notification_count'
  )
order by routine_name;
```

Verify token table:

```sql
select column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and table_name = 'user_push_tokens'
order by ordinal_position;
```

## 3) Supabase Function Secrets (FCM v1)

Set service-account secrets for FCM v1 delivery path:

```bash
supabase secrets set FIREBASE_PROJECT_ID=unihouse-b6066
supabase secrets set FIREBASE_CLIENT_EMAIL=<service-account-client-email>
supabase secrets set FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

Notes:

- `FIREBASE_PRIVATE_KEY` comes from Firebase service account JSON (not google-services.json).
- `FCM_SERVER_KEY` is legacy and not required for this function path.

Deploy push function if using function-based sending:

```bash
cd supabase
supabase functions deploy send-push-notification
```

## 4) Build For Real Push Testing

Do not use Expo Go for Android remote push testing.

```bash
npm run build:android:preview
```

or

```bash
npm run build:android:dev
```

Install build on a physical Android device and sign in.

## 5) Runtime Verification

After login, verify token persistence:

```sql
select user_id, push_token, active, last_used_at, device_info
from public.user_push_tokens
where user_id = '<user-uuid>'
order by last_used_at desc;
```

Also check legacy column:

```sql
select id, push_token
from public.users
where id = '<user-uuid>';
```

## 6) Delivery Test

Create a test notification row:

```sql
select public.create_notification(
  '<user-uuid>'::uuid,
  'system',
  'Push Test',
  'Testing notification delivery',
  '{"type":"test"}'::jsonb
);
```

Validate:

- [ ] Foreground: in-app notification path works.
- [ ] Background: system notification appears.
- [ ] Terminated: system notification appears.
- [ ] Tap action routes correctly (chat/call/notifications screen).

## 7) Negative Path Checks

- [ ] Deny notification permission and confirm app continues without crashes.
- [ ] Logout/login cycle updates token state correctly.
- [ ] Token refresh path updates database.
