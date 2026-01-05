# Admin Support Chat System - Complete Implementation Guide

## Overview
The Admin Support Chat System enables two-way communication between students and administrators. Students can reach out for help, and admins can respond to their inquiries in real-time.

---

## 🗄️ Database Setup

### Step 1: Run the SQL Schema
Execute the SQL file to create the necessary database table:

```bash
# File: ADMIN_SUPPORT_CHAT_SCHEMA.sql
```

This creates:
- **`admin_messages`** table for storing all support messages
- Indexes for optimal query performance
- Row Level Security (RLS) policies
- Helper functions for message management
- Triggers for automatic timestamp updates

### Key Table Structure
```sql
admin_messages (
  id UUID PRIMARY KEY,
  conversation_id UUID,      -- Student's user_id
  sender_id UUID,            -- Who sent the message
  receiver_id UUID,          -- Who receives the message
  message TEXT,              -- Message content
  attachments TEXT[],        -- Optional attachments
  read BOOLEAN,              -- Read status
  read_at TIMESTAMP,         -- When marked as read
  created_at TIMESTAMP,
  updated_at TIMESTAMP
)
```

---

## 📱 Student Side Implementation

### 1. Student Support Chat Screen
**Location:** `src/screens/student/StudentSupportChatScreen.tsx`

**Features:**
- Send messages to admins
- View conversation history
- Real-time message updates via Supabase subscriptions
- Auto-scroll to latest messages
- Mark messages as read automatically

**Access:**
- Students access via Profile → Support Chat link
- Navigation: `StudentSupportChat` screen

### 2. Key Functions Used
```typescript
// From: src/services/supportChatService.ts

getSupportMessages(conversationId)          // Fetch all messages
sendStudentSupportMessage(studentId, text)  // Send message to admin
subscribeToSupportMessages(conversationId)  // Real-time updates
markSupportMessagesRead(conversationId)     // Mark as read
```

---

## 👨‍💼 Admin Side Implementation

### 1. Admin Support Dashboard
**Location:** `src/screens/admin/AdminSupportDashboardScreen.tsx`

**Features:**
- View all student conversations
- See unread message counts per conversation
- Sort by most recent activity
- Click to open individual conversations
- Real-time updates when new messages arrive
- Pull-to-refresh functionality

**Access:**
- Admin Dashboard → "Support Chat" quick action
- Admin Dashboard → "Unread Messages" stat card
- Navigation: `AdminSupportDashboard` screen

### 2. Admin Support Chat Screen
**Location:** `src/screens/admin/AdminSupportChatScreen.tsx`

**Features:**
- View full conversation with a student
- Send replies to students
- See student name in header
- Real-time message updates
- Auto-mark messages as read
- Message timestamps

**Access:**
- Click on any conversation from Admin Support Dashboard
- Navigation: `AdminSupportChat` screen with `conversationId` param

### 3. Key Functions Used
```typescript
// From: src/services/supportChatService.ts

getAdminSupportConversations(adminId)       // Get all conversations
getSupportMessages(conversationId)          // Get conversation messages
sendAdminSupportMessage(adminId, convId)    // Reply to student
subscribeToAdminSupportInbox(adminId)       // Real-time inbox updates
markSupportMessagesRead(conversationId)     // Mark as read
```

---

## 🔄 Workflow

### Student Initiates Contact
1. Student navigates to Profile → Support Chat
2. Student types message and sends
3. Message is stored with:
   - `conversation_id` = student's user_id
   - `sender_id` = student's user_id
   - `receiver_id` = first available admin's user_id
4. Notification sent to admin
5. Message appears in admin's support dashboard

### Admin Responds
1. Admin sees notification/unread count on dashboard
2. Admin opens Support Dashboard
3. Admin clicks on student's conversation
4. Admin types reply and sends
5. Message stored with:
   - `conversation_id` = student's user_id (same as before)
   - `sender_id` = admin's user_id
   - `receiver_id` = student's user_id
6. Notification sent to student
7. Student sees reply in real-time

### Conversation Continues
- Both parties can send messages back and forth
- All messages in same `conversation_id`
- Real-time updates via Supabase subscriptions
- Messages marked as read when viewed

---

## 🎨 UI Components

### Admin Dashboard Updates
**File:** `src/screens/admin/DashboardScreen.tsx`

**Added:**
1. **Unread Messages Stat Card**
   - Shows count of unread support messages
   - Purple gradient (#9B59B6 → #8E44AD)
   - Tappable to open Support Dashboard

2. **Support Chat Quick Action**
   - Purple icon with chatbubbles
   - Quick access to support inbox

3. **Analytics Integration**
   - Fetches unread message count from database
   - Updates on dashboard refresh

---

## 🔔 Notifications

### When Student Sends Message
```typescript
// Notification sent to admin
{
  user_id: admin.id,
  type: 'message',
  title: 'New Support Message',
  message: [student message text],
  data: {
    conversation_id: student.id,
    sender_id: student.id
  }
}
```

### When Admin Responds
```typescript
// Notification sent to student
{
  user_id: student.id,
  type: 'message',
  title: 'New Support Message',
  message: [admin reply text],
  data: {
    conversation_id: student.id,
    sender_id: admin.id
  }
}
```

---

## 🔐 Security (RLS Policies)

### View Messages
Users can only view messages they sent or received:
```sql
auth.uid() = sender_id OR auth.uid() = receiver_id
```

### Send Messages
Users can only send messages as themselves:
```sql
auth.uid() = sender_id
```

### Update Messages
Users can only update (mark as read) messages they received:
```sql
auth.uid() = receiver_id
```

---

## 📊 Database Queries

### Get Unread Count for Admin
```sql
SELECT COUNT(*) 
FROM admin_messages 
WHERE receiver_id = 'admin_id' 
AND read = false;
```

### Get All Conversations for Admin
```sql
SELECT DISTINCT ON (conversation_id)
  conversation_id,
  message as last_message,
  created_at as last_message_at
FROM admin_messages
WHERE sender_id = 'admin_id' OR receiver_id = 'admin_id'
ORDER BY conversation_id, created_at DESC;
```

### Get Conversation Messages
```sql
SELECT * 
FROM admin_messages
WHERE conversation_id = 'student_id'
ORDER BY created_at ASC;
```

### Mark Conversation as Read
```sql
UPDATE admin_messages
SET read = true, read_at = NOW()
WHERE conversation_id = 'student_id'
AND receiver_id = 'user_id'
AND read = false;
```

---

## 🚀 Navigation Setup

### Student Navigation
**File:** `src/navigation/StudentStack.tsx`
```typescript
<Stack.Screen 
  name="StudentSupportChat" 
  component={StudentSupportChatScreen} 
/>
```

### Admin Navigation
**File:** `src/navigation/AdminStack.tsx`
```typescript
<Stack.Screen 
  name="AdminSupportDashboard" 
  component={AdminSupportDashboardScreen} 
/>
<Stack.Screen 
  name="AdminSupportChat" 
  component={AdminSupportChatScreen} 
/>
```

---

## 🎯 Key Features

### Real-Time Updates
- Uses Supabase real-time subscriptions
- Messages appear instantly without refresh
- Inbox updates automatically when new messages arrive

### Read Receipts
- Messages marked as read when conversation is opened
- Unread counts update automatically
- Read status stored with timestamp

### Conversation Threading
- All messages between student and admin grouped by `conversation_id`
- Maintains conversation history
- Easy to track multiple student conversations

### Scalability
- Supports multiple admins
- First available admin receives new conversations
- Subsequent messages go to same admin
- Indexed for fast queries

---

## 🧪 Testing Checklist

### Student Side
- [ ] Student can access support chat from profile
- [ ] Student can send messages
- [ ] Student sees admin replies in real-time
- [ ] Messages persist after app restart
- [ ] Notifications work when admin replies

### Admin Side
- [ ] Admin sees unread count on dashboard
- [ ] Admin can view all conversations
- [ ] Admin can open individual conversations
- [ ] Admin can send replies
- [ ] Student receives replies in real-time
- [ ] Unread count decreases when messages are read

### Database
- [ ] Messages stored correctly
- [ ] RLS policies prevent unauthorized access
- [ ] Indexes improve query performance
- [ ] Timestamps update automatically

---

## 📝 Usage Instructions

### For Students
1. Open the app and go to your Profile
2. Tap "Support Chat" or "Contact Support"
3. Type your message and tap Send
4. Wait for admin response (you'll get a notification)
5. Continue the conversation as needed

### For Admins
1. Open admin dashboard
2. Check "Unread Messages" stat card for new messages
3. Tap "Support Chat" quick action or the stat card
4. View list of all student conversations
5. Tap on a conversation to open it
6. Read the student's message and type your reply
7. Tap Send to respond
8. Student receives notification and can continue conversation

---

## 🔧 Troubleshooting

### Messages Not Appearing
- Check database connection
- Verify RLS policies are enabled
- Ensure user is authenticated
- Check Supabase real-time subscriptions

### Unread Count Not Updating
- Verify `read` field is being updated
- Check if `markSupportMessagesRead` is called
- Refresh dashboard to fetch latest count

### Notifications Not Sending
- Check notifications table insert
- Verify user_id is correct
- Ensure notification service is working

---

## 🎉 Summary

The Admin Support Chat System is now fully implemented with:

✅ **Database schema** with proper indexing and RLS  
✅ **Student chat interface** for sending messages  
✅ **Admin dashboard** showing all conversations  
✅ **Admin chat interface** for responding to students  
✅ **Real-time updates** via Supabase subscriptions  
✅ **Notifications** for both students and admins  
✅ **Read receipts** and unread counts  
✅ **Secure** with Row Level Security policies  
✅ **Scalable** architecture for multiple admins  

Students can now easily reach out for support, and admins can efficiently manage and respond to all inquiries from a centralized dashboard!
