# 🌐 UniHouse Web Platform Implementation Guide

## Complete Integration Guide for Agent/Admin Accounts, Bookings, Chat, and Marketplace

---

## 📋 Table of Contents

1. [Overview & Architecture](#overview--architecture)
2. [Authentication & User Management](#authentication--user-management)
3. [Agent & Admin Accounts](#agent--admin-accounts)
4. [Listings & Marketplace](#listings--marketplace)
5. [Booking System](#booking-system)
6. [Chat Integration](#chat-integration)
7. [Real-time Updates](#real-time-updates)
8. [API Endpoints Reference](#api-endpoints-reference)
9. [Step-by-Step Implementation](#step-by-step-implementation)

---

## 🎯 Overview & Architecture

### System Components

```
┌─────────────────────────────────────────────────────────┐
│                   WEB APPLICATION                        │
├─────────────────────────────────────────────────────────┤
│  React/Next.js/Vue (Your Frontend Framework)            │
│  ├── Authentication Module                               │
│  ├── User Management (Admin/Agent/Student)              │
│  ├── Listings & Marketplace                              │
│  ├── Booking System                                      │
│  ├── Chat System (Real-time)                            │
│  └── Admin Dashboard                                     │
└─────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────┐
│              SUPABASE (Backend API)                      │
├─────────────────────────────────────────────────────────┤
│  ├── Auth Service (JWT Tokens)                          │
│  ├── PostgreSQL Database                                │
│  ├── Real-time Subscriptions                            │
│  ├── Storage (Images/Files)                             │
│  └── Row Level Security (RLS)                           │
└─────────────────────────────────────────────────────────┘
```

### Tech Stack Requirements

- **Frontend:** React, Vue, or Next.js
- **Backend:** Supabase (PostgreSQL + Real-time)
- **Authentication:** Supabase Auth (JWT)
- **Real-time:** Supabase Real-time subscriptions
- **Storage:** Supabase Storage (images)

---

## 🔐 Authentication & User Management

### 1. Setup Supabase Client

```javascript
// supabaseClient.js
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'YOUR_SUPABASE_URL'
const supabaseAnonKey = 'YOUR_SUPABASE_ANON_KEY'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
```

### 2. User Login/Registration Flow

```javascript
// auth.js - Login Function
async function login(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email,
    password: password
  })
  
  if (error) throw error
  
  // Get user profile with role
  const { data: profile } = await supabase
    .from('users')
    .select('id, email, full_name, role, university, phone, avatar_url')
    .eq('id', data.user.id)
    .single()
  
  return { user: data.user, profile }
}

// auth.js - Check User Role
async function getUserRole(userId) {
  const { data, error } = await supabase
    .from('users')
    .select('role')
    .eq('id', userId)
    .single()
  
  return data?.role // Returns: 'student', 'agent', or 'admin'
}
```

### 3. Role-Based Access Control

```javascript
// Protected route example
function ProtectedRoute({ children, allowedRoles }) {
  const { user, profile } = useAuth() // Your auth context
  
  if (!user) {
    return <Redirect to="/login" />
  }
  
  if (!allowedRoles.includes(profile?.role)) {
    return <Redirect to="/unauthorized" />
  }
  
  return children
}

// Usage:
<ProtectedRoute allowedRoles={['admin', 'agent']}>
  <AgentDashboard />
</ProtectedRoute>
```

---

## 👥 Agent & Admin Accounts

### 1. Agent Verification Status Check

```javascript
// Check if agent is verified
async function checkAgentVerification(userId) {
  const { data, error } = await supabase
    .from('agent_verification_requests')
    .select('status, approved_at, rejection_reason')
    .eq('user_id', userId)
    .single()
  
  return {
    isVerified: data?.status === 'approved',
    status: data?.status || 'no_request',
    approvedAt: data?.approved_at,
    rejectionReason: data?.rejection_reason
  }
}
```

### 2. Admin Dashboard - User Management

```javascript
// Get all users with role filter
async function getAllUsers(roleFilter = null) {
  const { data, error } = await supabase.rpc('get_users_by_role', {
    user_role: roleFilter // 'student', 'agent', 'admin', or null for all
  })
  
  return data
}

// Get user statistics for dashboard
async function getUserStatistics() {
  const { data, error } = await supabase.rpc('get_user_statistics')
  
  return data[0]
  // Returns: { total_users, total_students, total_agents, 
  //           total_admins, active_today, new_this_week }
}

// Update user role (admin only)
async function updateUserRole(userId, newRole, adminId) {
  const { data, error } = await supabase.rpc('update_user_role', {
    p_user_id: userId,
    p_new_role: newRole,
    p_admin_id: adminId
  })
  
  return data
}
```

### 3. Agent Approval Process (Admin)

```javascript
// Get pending agent verification requests
async function getPendingAgentRequests() {
  const { data, error } = await supabase
    .from('web_advertising_applications')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
  
  return data
}

// Approve agent verification
async function approveAgent(requestId, adminId, startDate, endDate) {
  const { data, error } = await supabase
    .from('agent_verification_requests')
    .update({
      status: 'approved',
      approved_by: adminId,
      approved_at: new Date().toISOString()
    })
    .eq('id', requestId)
  
  return data
}

// Reject agent verification
async function rejectAgent(requestId, adminId, reason) {
  const { data, error } = await supabase
    .from('agent_verification_requests')
    .update({
      status: 'rejected',
      approved_by: adminId,
      rejection_reason: reason
    })
    .eq('id', requestId)
  
  return data
}
```

---

## 🏠 Listings & Marketplace

### 1. Fetch Listings

```javascript
// Get all available listings
async function getListings(filters = {}) {
  let query = supabase
    .from('listings')
    .select(`
      *,
      owner:users(id, full_name, email, phone, avatar_url)
    `)
    .eq('available', true)
  
  // Apply filters
  if (filters.university) {
    query = query.or(`university_proximity.eq.${filters.university},university_proximity.eq.Both`)
  }
  if (filters.type) {
    query = query.eq('type', filters.type)
  }
  if (filters.minPrice) {
    query = query.gte('price', filters.minPrice)
  }
  if (filters.maxPrice) {
    query = query.lte('price', filters.maxPrice)
  }
  
  const { data, error } = await query.order('created_at', { ascending: false })
  return data
}

// Get single listing with owner details
async function getListingById(listingId) {
  const { data, error } = await supabase
    .from('listings')
    .select(`
      *,
      owner:users(id, full_name, email, phone, avatar_url, role),
      reviews(id, rating, comment, reviewer:users(full_name, avatar_url))
    `)
    .eq('id', listingId)
    .single()
  
  return data
}
```

### 2. Marketplace Items

```javascript
// Get marketplace items
async function getMarketplaceItems(filters = {}) {
  let query = supabase
    .from('marketplace_items')
    .select(`
      *,
      seller:users(id, full_name, email, phone, avatar_url)
    `)
    .eq('sold', false)
  
  if (filters.category) {
    query = query.eq('category', filters.category)
  }
  
  const { data, error } = await query.order('created_at', { ascending: false })
  return data
}
```

### 3. Create Listing (Agent Only)

```javascript
// Agent creates a new listing
async function createListing(listingData, agentId) {
  const { data, error } = await supabase
    .from('listings')
    .insert([{
      title: listingData.title,
      description: listingData.description,
      price: listingData.price,
      location: listingData.location,
      type: listingData.type,
      amenities: listingData.amenities,
      images: listingData.images,
      bedrooms: listingData.bedrooms,
      bathrooms: listingData.bathrooms,
      furnished: listingData.furnished,
      university_proximity: listingData.university,
      owner_id: agentId,
      available: true
    }])
    .select()
  
  return data[0]
}
```

---

## 📅 Booking System

### 1. How Booking Works - Complete Flow


```
BOOKING FLOW:
┌─────────────────────────────────────────────────────────────┐
│ STEP 1: Student Views Listing                               │
│ - Browse available listings                                  │
│ - View listing details (price, location, amenities)         │
│ - See owner/agent profile                                    │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 2: Student Initiates Booking                           │
│ - Click "Book Now" button                                    │
│ - Select dates (start_date, end_date)                       │
│ - Review total price calculation                            │
│ - Add optional notes                                         │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 3: Create Booking Record                               │
│ - Status: 'pending'                                          │
│ - Payment Status: 'unpaid'                                   │
│ - Store in 'bookings' table                                  │
│ - Generate booking ID                                        │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 4: Student Submits Payment                             │
│ - Upload payment proof (screenshot)                          │
│ - Enter payment phone number                                 │
│ - Select payment method (MTN/Airtel Money)                   │
│ - Create payment_record                                      │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 5: Agent/Admin Verifies Payment                        │
│ - View payment proof                                         │
│ - Verify transaction                                         │
│ - Approve or reject payment                                  │
└─────────────────────────────────────────────────────────────┘
                          ↓
┌─────────────────────────────────────────────────────────────┐
│ STEP 6: Booking Confirmed                                   │
│ - Update booking status: 'confirmed'                         │
│ - Update payment_status: 'paid'                              │
│ - Send notification to student                               │
│ - Send notification to agent                                 │
│ - Both parties can now chat                                  │
└─────────────────────────────────────────────────────────────┘
```

### 2. Create Booking (Student)

```javascript
async function createBooking(bookingData, studentId) {
  // Calculate total price
  const days = Math.ceil(
    (new Date(bookingData.end_date) - new Date(bookingData.start_date)) 
    / (1000 * 60 * 60 * 24)
  )
  const totalPrice = days * bookingData.pricePerDay
  
  const { data, error } = await supabase
    .from('bookings')
    .insert([{
      listing_id: bookingData.listing_id,
      student_id: studentId,
      start_date: bookingData.start_date,
      end_date: bookingData.end_date,
      total_price: totalPrice,
      status: 'pending',
      payment_status: 'unpaid',
      notes: bookingData.notes
    }])
    .select()
  
  if (error) throw error
  
  // Create notification for agent
  await createNotification({
    user_id: bookingData.agent_id,
    type: 'booking',
    title: 'New Booking Request',
    message: `You have a new booking request for your listing`,
    data: { booking_id: data[0].id }
  })
  
  return data[0]
}
```

### 3. Submit Payment Proof

```javascript
async function submitPaymentProof(bookingId, paymentData, studentId) {
  // Upload payment screenshot to storage
  const file = paymentData.proofFile
  const fileName = `${bookingId}_${Date.now()}.jpg`
  
  const { data: uploadData, error: uploadError } = await supabase.storage
    .from('payment-proofs')
    .upload(fileName, file)
  
  if (uploadError) throw uploadError
  
  // Get public URL
  const { data: urlData } = supabase.storage
    .from('payment-proofs')
    .getPublicUrl(fileName)
  
  // Create payment record
  const { data, error } = await supabase
    .from('payment_records')
    .insert([{
      user_id: studentId,
      booking_id: bookingId,
      amount: paymentData.amount,
      payment_type: 'booking',
      payment_method: paymentData.method,
      payment_phone: paymentData.phone,
      payment_proof_url: urlData.publicUrl,
      status: 'pending'
    }])
    .select()
  
  return data[0]
}
```

### 4. Verify Payment (Agent/Admin)

```javascript
async function verifyPayment(paymentId, adminId, approved) {
  const updateData = {
    approved_by: adminId,
    approved_at: new Date().toISOString()
  }
  
  if (approved) {
    updateData.status = 'approved'
  } else {
    updateData.status = 'rejected'
    updateData.rejection_reason = 'Payment verification failed'
  }
  
  const { data, error } = await supabase
    .from('payment_records')
    .update(updateData)
    .eq('id', paymentId)
    .select()
  
  if (approved && data[0].booking_id) {
    // Update booking status
    await supabase
      .from('bookings')
      .update({
        status: 'confirmed',
        payment_status: 'paid'
      })
      .eq('id', data[0].booking_id)
  }
  
  return data[0]
}
```

### 5. Get User Bookings

```javascript
// Student view - their bookings
async function getStudentBookings(studentId) {
  const { data, error } = await supabase
    .from('bookings')
    .select(`
      *,
      listing:listings(id, title, images, location, type, price),
      agent:listings(owner:users(id, full_name, phone, email))
    `)
    .eq('student_id', studentId)
    .order('created_at', { ascending: false })
  
  return data
}

// Agent view - bookings for their listings
async function getAgentBookings(agentId) {
  const { data, error } = await supabase
    .from('bookings')
    .select(`
      *,
      listing:listings!inner(id, title, images, location, type, price),
      student:users(id, full_name, phone, email, avatar_url)
    `)
    .eq('listing.owner_id', agentId)
    .order('created_at', { ascending: false })
  
  return data
}
```

---

## 💬 Chat Integration

### 1. How Chat Works on Listings


```
CHAT INTEGRATION FLOW:
┌─────────────────────────────────────────────────────────────┐
│ ON LISTING PAGE:                                             │
│ ┌───────────────────────────────────────────────────────┐   │
│ │ Property Title                                         │   │
│ │ Price: $500/month                                      │   │
│ │ Location: Near CBU Campus                             │   │
│ │                                                        │   │
│ │ [Book Now]  [💬 Contact Agent]  [⭐ Favorite]         │   │
│ └───────────────────────────────────────────────────────┘   │
│                         ↓ (Click Contact Agent)              │
│ ┌───────────────────────────────────────────────────────┐   │
│ │ Creates/Opens Chat with Agent                          │   │
│ │ Redirects to: /chats/:conversationId                   │   │
│ └───────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘

ON MARKETPLACE ITEM:
┌─────────────────────────────────────────────────────────────┐
│ ON MARKETPLACE ITEM PAGE:                                    │
│ ┌───────────────────────────────────────────────────────┐   │
│ │ Item: Laptop HP Elitebook                              │   │
│ │ Price: K2,500 (Negotiable)                            │   │
│ │ Condition: Like New                                    │   │
│ │                                                        │   │
│ │ [💬 Contact Seller]  [⭐ Save]                         │   │
│ └───────────────────────────────────────────────────────┘   │
│                         ↓ (Click Contact Seller)             │
│ ┌───────────────────────────────────────────────────────┐   │
│ │ Creates/Opens Chat with Seller                         │   │
│ │ Redirects to: /chats/:conversationId                   │   │
│ └───────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

### 2. Start Chat from Listing

```javascript
// When student clicks "Contact Agent" on listing
async function startChatFromListing(listingId, studentId, agentId) {
  // Check if chat already exists
  const { data: existingChat } = await supabase
    .from('chats')
    .select('id')
    .or(`and(user1_id.eq.${studentId},user2_id.eq.${agentId}),and(user1_id.eq.${agentId},user2_id.eq.${studentId})`)
    .single()
  
  if (existingChat) {
    return existingChat.id // Return existing chat ID
  }
  
  // Create new chat
  const { data: newChat, error } = await supabase
    .from('chats')
    .insert([{
      user1_id: studentId,
      user2_id: agentId,
      last_message: `Interested in listing: ${listingId}`,
      last_message_at: new Date().toISOString()
    }])
    .select()
    .single()
  
  if (error) throw error
  
  // Send first message
  await sendMessage(newChat.id, studentId, agentId, 
    `Hi! I'm interested in your property listing.`)
  
  return newChat.id
}
```

### 3. Start Chat from Marketplace

```javascript
// When user clicks "Contact Seller" on marketplace item
async function startChatFromMarketplace(itemId, buyerId, sellerId) {
  // Check if chat already exists
  const { data: existingChat } = await supabase
    .from('chats')
    .select('id')
    .or(`and(user1_id.eq.${buyerId},user2_id.eq.${sellerId}),and(user1_id.eq.${sellerId},user2_id.eq.${buyerId})`)
    .single()
  
  if (existingChat) {
    return existingChat.id
  }
  
  // Create new chat
  const { data: newChat, error } = await supabase
    .from('chats')
    .insert([{
      user1_id: buyerId,
      user2_id: sellerId,
      last_message: `Interested in marketplace item: ${itemId}`,
      last_message_at: new Date().toISOString()
    }])
    .select()
    .single()
  
  if (error) throw error
  
  // Send first message
  await sendMessage(newChat.id, buyerId, sellerId, 
    `Hi! I'm interested in your item.`)
  
  return newChat.id
}
```

### 4. Send Message

```javascript
async function sendMessage(conversationId, senderId, receiverId, messageText, images = []) {
  // Insert message
  const { data, error } = await supabase
    .from('messages')
    .insert([{
      conversation_id: conversationId,
      sender_id: senderId,
      receiver_id: receiverId,
      content: messageText,
      images: images,
      read: false
    }])
    .select()
  
  if (error) throw error
  
  // Update chat last_message
  await supabase
    .from('chats')
    .update({
      last_message: messageText,
      last_message_at: new Date().toISOString(),
      // Increment unread count for receiver
      ...(conversationId.includes(senderId) 
        ? { user2_unread: supabase.raw('user2_unread + 1') }
        : { user1_unread: supabase.raw('user1_unread + 1') })
    })
    .eq('id', conversationId)
  
  return data[0]
}
```

### 5. Get User Conversations

```javascript
async function getUserConversations(userId) {
  const { data, error } = await supabase.rpc('get_user_conversations', {
    p_user_id: userId
  })
  
  return data
  // Returns array with:
  // - conversation_id
  // - other_user_id, other_user_name, other_user_avatar, other_user_role
  // - last_message, last_message_at
  // - unread_count
  // - is_favourite
}
```

### 6. Get Messages in Conversation

```javascript
async function getMessages(conversationId, limit = 50) {
  const { data, error } = await supabase
    .from('messages')
    .select(`
      *,
      sender:users!sender_id(id, full_name, avatar_url),
      receiver:users!receiver_id(id, full_name, avatar_url)
    `)
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(limit)
  
  return data
}
```

### 7. Mark Messages as Read

```javascript
async function markMessagesAsRead(conversationId, userId) {
  // Mark all received messages as read
  await supabase
    .from('messages')
    .update({ read: true })
    .eq('conversation_id', conversationId)
    .eq('receiver_id', userId)
    .eq('read', false)
  
  // Reset unread count in chat
  const { data: chat } = await supabase
    .from('chats')
    .select('user1_id, user2_id')
    .eq('id', conversationId)
    .single()
  
  if (chat.user1_id === userId) {
    await supabase
      .from('chats')
      .update({ user1_unread: 0 })
      .eq('id', conversationId)
  } else {
    await supabase
      .from('chats')
      .update({ user2_unread: 0 })
      .eq('id', conversationId)
  }
}
```

---

## ⚡ Real-time Updates

### 1. Subscribe to New Messages

```javascript
// Subscribe to messages in a conversation
function subscribeToMessages(conversationId, onNewMessage) {
  const channel = supabase
    .channel(`messages:${conversationId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`
      },
      (payload) => {
        onNewMessage(payload.new)
      }
    )
    .subscribe()
  
  return channel // Store this to unsubscribe later
}

// Usage in component:
useEffect(() => {
  const channel = subscribeToMessages(conversationId, (newMessage) => {
    setMessages(prev => [...prev, newMessage])
    playNotificationSound()
  })
  
  return () => {
    supabase.removeChannel(channel)
  }
}, [conversationId])
```

### 2. Subscribe to Booking Updates

```javascript
function subscribeToBookings(userId, role, onBookingUpdate) {
  let filter = ''
  
  if (role === 'student') {
    filter = `student_id=eq.${userId}`
  } else if (role === 'agent') {
    // Need to filter by listings owned by agent
    // More complex, handled separately
  }
  
  const channel = supabase
    .channel('bookings')
    .on(
      'postgres_changes',
      {
        event: '*', // INSERT, UPDATE, DELETE
        schema: 'public',
        table: 'bookings',
        filter: filter
      },
      (payload) => {
        onBookingUpdate(payload)
      }
    )
    .subscribe()
  
  return channel
}
```

### 3. Subscribe to New Chat Conversations

```javascript
function subscribeToNewChats(userId, onNewChat) {
  const channel = supabase
    .channel('chats')
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'chats',
        filter: `or(user1_id.eq.${userId},user2_id.eq.${userId})`
      },
      (payload) => {
        onNewChat(payload.new)
      }
    )
    .subscribe()
  
  return channel
}
```

---

## 📚 API Endpoints Reference

### Complete List of Available Functions

```javascript
// ============================================
// USER MANAGEMENT
// ============================================
get_users_by_role(user_role)              // Get users filtered by role
get_user_statistics()                     // Dashboard statistics
search_users(search_term, role_filter)    // Search users
get_user_profile(p_user_id)               // Complete user profile
update_user_role(p_user_id, p_new_role, p_admin_id) // Update role

// ============================================
// CHAT SYSTEM
// ============================================
get_user_conversations(p_user_id)         // All conversations
get_admin_support_conversations()         // Admin support inbox
get_chat_statistics()                     // Chat metrics

// ============================================
// ADVERTISING
// ============================================
get_web_active_advertisements(limit_count) // Active ads
get_advertising_statistics()               // Ad metrics

// ============================================
// VIEWS (Read-Only)
// ============================================
web_users_overview                         // Users with statistics
web_advertising_applications               // Applications with details
web_active_advertisements                  // Active ads with details
```

---

## 🚀 Step-by-Step Implementation

### Phase 1: Setup & Authentication (Week 1)

1. **Install Supabase**
   ```bash
   npm install @supabase/supabase-js
   ```

2. **Configure Environment Variables**
   ```env
   REACT_APP_SUPABASE_URL=your_supabase_url
   REACT_APP_SUPABASE_ANON_KEY=your_anon_key
   ```

3. **Create Authentication Pages**
   - Login page
   - Registration page (with role selection)
   - Password reset

4. **Implement Role-Based Routing**
   ```javascript
   <Switch>
     <Route path="/login" component={Login} />
     <ProtectedRoute path="/admin" roles={['admin']} component={AdminDashboard} />
     <ProtectedRoute path="/agent" roles={['agent']} component={AgentDashboard} />
     <ProtectedRoute path="/student" roles={['student']} component={StudentDashboard} />
   </Switch>
   ```

### Phase 2: User Management (Week 2)

1. **Admin Dashboard**
   - Display user statistics
   - List all users with filters
   - Search functionality
   - Role management

2. **Agent Verification**
   - Pending requests list
   - Approve/reject functionality
   - View agent details

### Phase 3: Listings & Marketplace (Week 3)

1. **Listings Page**
   - Grid/list view
   - Filters (university, type, price)
   - Search functionality
   - "Contact Agent" button → Chat

2. **Listing Detail Page**
   - Full information
   - Image gallery
   - Owner profile
   - "Book Now" button
   - "Contact Agent" button

3. **Agent Listing Management**
   - Create new listing form
   - Edit existing listings
   - Upload images
   - Toggle availability

4. **Marketplace**
   - Item grid/list
   - Category filters
