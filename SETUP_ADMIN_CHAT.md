# Quick Setup Guide - Admin Support Chat System

## 🚀 Quick Start (3 Steps)

### Step 1: Run SQL Schema
Go to your Supabase project dashboard and run the SQL from:
```
ADMIN_SUPPORT_CHAT_SCHEMA.sql
```

This will create the `admin_messages` table with all necessary indexes, policies, and functions.

### Step 2: Verify Table Creation
Run this query in Supabase SQL Editor to verify:
```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name = 'admin_messages';
```

You should see `admin_messages` in the results.

### Step 3: Test the System
1. **As a Student:**
   - Login to the app
   - Go to Profile → Support Chat
   - Send a test message

2. **As an Admin:**
   - Login to admin account
   - Check dashboard for "Unread Messages" count
   - Tap "Support Chat" to view conversations
   - Open the student's conversation
   - Reply to the message

---

## ✅ Verification Checklist

After running the SQL:

- [ ] Table `admin_messages` exists
- [ ] Indexes are created (check with `\di admin_messages*` in psql)
- [ ] RLS is enabled on the table
- [ ] Policies are active (3 policies should exist)
- [ ] Functions are created (`get_unread_support_messages_count`, `mark_conversation_as_read`)

---

## 🎯 Features Included

### For Students
- ✅ Send messages to admins from Profile screen
- ✅ View conversation history
- ✅ Real-time message updates
- ✅ Receive notifications when admin replies

### For Admins
- ✅ View all student conversations in one dashboard
- ✅ See unread message counts
- ✅ Reply to students
- ✅ Real-time inbox updates
- ✅ Dashboard stat card showing unread messages
- ✅ Quick action button for support chat

---

## 📱 How to Access

### Students
```
App → Profile → Support Chat
```

### Admins
```
Admin Dashboard → Support Chat (Quick Action)
OR
Admin Dashboard → Unread Messages (Stat Card)
```

---

## 🔍 Testing Queries

### Check if messages are being stored:
```sql
SELECT * FROM admin_messages ORDER BY created_at DESC LIMIT 10;
```

### Get unread count for an admin:
```sql
SELECT COUNT(*) 
FROM admin_messages 
WHERE receiver_id = 'YOUR_ADMIN_ID' 
AND read = false;
```

### View all conversations:
```sql
SELECT DISTINCT conversation_id, 
       MAX(created_at) as last_message_at,
       COUNT(*) as message_count
FROM admin_messages
GROUP BY conversation_id
ORDER BY last_message_at DESC;
```

---

## 🛠️ Troubleshooting

### Issue: Table not created
**Solution:** Make sure you're running the SQL in the correct Supabase project

### Issue: Permission denied errors
**Solution:** RLS policies might not be set correctly. Re-run the policy creation part of the SQL

### Issue: Messages not appearing
**Solution:** 
1. Check if user is authenticated
2. Verify the conversation_id matches the student's user_id
3. Check browser console for errors

### Issue: Real-time not working
**Solution:**
1. Verify Supabase real-time is enabled for the table
2. Check if subscriptions are set up correctly
3. Ensure the app has internet connection

---

## 📞 Support

If you encounter any issues:
1. Check the full documentation in `ADMIN_SUPPORT_CHAT_IMPLEMENTATION.md`
2. Review the SQL schema in `ADMIN_SUPPORT_CHAT_SCHEMA.sql`
3. Verify all navigation routes are properly configured

---

## 🎉 You're All Set!

The admin support chat system is now ready to use. Students can reach out for help, and admins can respond efficiently from a centralized dashboard.

**Next Steps:**
- Test the system with real users
- Monitor the unread messages count on admin dashboard
- Customize message templates if needed
- Add more admins to handle support requests
