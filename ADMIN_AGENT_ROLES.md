# UniHouse Admin & Agent Roles Documentation

This document outlines all the roles and responsibilities performed by **Admins** and **Agents** in the UniHouse student housing application.

---

## Overview

UniHouse has three main user roles:
- **Student** - Regular users browsing listings and marketplace
- **Agent** - Property owners/landlords managing their listings
- **Admin** - Platform administrators with full system control

---

## 🔴 Admin Roles & Responsibilities

Admins have full platform control and oversight. They manage users, content, payments, and system-wide operations.

### 1. Dashboard & Analytics
- View overall platform statistics:
  - Total listings count
  - Total bookings
  - Total revenue from reservation fees
  - Active students count
  - Marketplace items count
  - Pending approval requests
  - Unread support messages
- Monitor recent booking activity
- Access quick actions for all management features

### 2. Listing Management
- **View all listings** across the platform
- **Create new listings** for any property
- **Edit existing listings** (title, description, price, images, location, amenities)
- **Toggle availability** status of listings
- **Delete listings** from the platform
- Manage listings from all agents/landlords

### 3. Booking Management
- View all bookings across the platform
- Track booking statuses (pending, confirmed, cancelled)
- Monitor reservation fees and payments
- Access booking details and student information

### 4. Student Management
- **View all registered students**
- **Approve marketplace access requests** - Grant students permission to upload items
- **Revoke marketplace access** - Remove student's ability to sell items
- View student profiles, universities, and contact information
- Send notifications to specific students

### 5. Marketplace Management
- **View all marketplace items** (pending, approved, all)
- **Approve pending items** - Review and approve student submissions
- **Delete items** - Remove inappropriate or expired listings
- Monitor marketplace activity

### 6. Agent Verification Management
- **Review agent verification requests** - Approve or reject landlord applications
- View submitted credentials (student number, portal password, mobile line)
- Send approval/rejection notifications to applicants
- Filter requests by status (pending, approved, rejected)

### 7. Payment Management
- **View all payment records** across the platform
- **Verify payment screenshots** - Confirm reservation fee payments
- **Manage agent subscription payments** - Track weekly/monthly plans
- **Approve/reject payment proofs**
- View transaction history and payment statuses
- Access booking payment details and advertising payments

### 8. Home Advertisements Management
- **View all home ad submissions** (pending, approved, rejected)
- **Approve home ads** - Make ads visible on student home screens
- **Reject home ads** - Decline inappropriate submissions
- **Upload new advertisements** - Create platform-wide promotional content
- Manage ad visibility and duration

### 9. Support Chat System
- **Access shared inbox** - View all student support conversations
- **Respond to student inquiries** - Provide real-time support
- **View unread message counts** per conversation
- **Mark messages as read**
- Sort conversations by recent activity

### 10. Notice & Announcements
- **Send notices to all students** - Platform-wide announcements
- **Post priority notices** (low, normal, high, urgent)
- Attach images and links to notices
- Set notice expiration dates

### 11. Phone Book Management
- Manage emergency contact numbers
- Maintain important contact directory for students

### 12. Test Notifications
- Send test push notifications
- Debug notification delivery

### 13. User Account Management
- **Delete user accounts** (with all associated data)
- **Soft delete users** - Disable accounts without data removal
- Access admin-only database functions

---

## 🟠 Agent Roles & Responsibilities

Agents (landlords/property owners) manage their own properties and interact with potential tenants.

### 1. Dashboard & Analytics
- View personal statistics:
  - Total listings owned
  - Active listings count
  - Pending bookings
  - Confirmed bookings
  - Total earnings
  - Unread messages
- Monitor recent booking activity for their properties
- Access quick actions for listing and booking management

### 2. Listing Management
- **Create new listings** - Add properties with images, descriptions, pricing
- **Edit own listings** - Update property details
- **Manage availability** - Toggle listing visibility
- **View listing performance** - Track views and inquiries
- Upload multiple property images

### 3. Booking Management
- **View bookings** for their listings
- Track booking statuses (pending, confirmed)
- Access student contact information for approved bookings
- Monitor reservation fee payments

### 4. Chat & Communication
- **View all conversations** with interested students
- **Real-time messaging** with potential tenants
- Track message read/delivered status
- Unread message indicators

### 5. Video/Voice Calls
- **Initiate video calls** with students
- **Receive incoming calls** from interested tenants
- Built-in calling functionality via Zego integration
- Call history and status tracking

### 6. Marketplace Access
- **Browse marketplace items** posted by students
- **View item details** and seller information
- **Contact sellers** for purchase inquiries
- Add marketplace items (if premium subscription)

### 7. Advertisement System
- **View own advertisements** and their status
- **Submit new home ads** for approval
- Track ad approval status (pending, approved, rejected)
- **Premium advertising access** for verified subscribers
- Upload promotional content for listings

### 8. Support Chat
- **Contact admin support** - Send inquiries to platform administrators
- View conversation history with admins
- Receive real-time admin responses

### 9. Billing & Subscriptions
- **View subscription invoices** - Track payment due dates
- **Submit payment proofs** - Upload mobile money screenshots
- **Select subscription plans**:
  - Weekly Standard (K15)
  - Weekly Premium (K25)
  - Monthly (K80)
- View payment history and verification status
- Access student payments received for bookings

### 10. Paywall Settings
- **Configure payment phone number** - Set mobile money receive number
- **Set reservation fee amount** - Define booking fee for listings
- **Customize payment instructions** - Guide students on payment process
- **Select accepted payment methods** (MTN Money, Airtel Money)

### 11. Profile Management
- Edit personal profile information
- Update contact details
- Change password
- Manage notification preferences

---

## Permission Comparison

| Feature | Student | Agent | Admin |
|---------|---------|-------|-------|
| View Listings | ✅ | ✅ | ✅ |
| Create Listings | ❌ | ✅ (own) | ✅ (all) |
| Edit Listings | ❌ | ✅ (own) | ✅ (all) |
| Delete Listings | ❌ | ✅ (own) | ✅ (all) |
| View Bookings | ✅ (own) | ✅ (own listings) | ✅ (all) |
| Manage Students | ❌ | ❌ | ✅ |
| Verify Agents | ❌ | ❌ | ✅ |
| Approve Marketplace Items | ❌ | ❌ | ✅ |
| Approve Home Ads | ❌ | ❌ | ✅ |
| Send Platform Notices | ❌ | ❌ | ✅ |
| Manage Payments | ❌ | ✅ (own) | ✅ (all) |
| Support Chat (User) | ✅ | ✅ | ❌ |
| Support Chat (Admin) | ❌ | ❌ | ✅ |
| Voice/Video Calls | ✅ | ✅ | ❌ |
| Marketplace Selling | ✅ (approved) | ✅ (premium) | ✅ |
| Upload Ads | ❌ | ✅ (premium) | ✅ |
| Billing/Subscriptions | ❌ | ✅ | ❌ |
| Paywall Settings | ❌ | ✅ | ❌ |

---

## Navigation Structure

### Admin Navigation
```
AdminTabs
├── Dashboard (overview & analytics)
├── AddListing (create new listing)
├── Manage (management hub)
└── Profile (admin profile)

AdminStack Screens:
├── ManageListings
├── ManageBookings
├── ManageMarketplace
├── ManageStudents
├── ManagePayments
├── ManageHomeAds
├── ManageAgentVerifications
├── AdminSupportDashboard
├── AdminSupportChat
├── AdminNotice
├── UploadAd
├── AdminPhoneBook
├── TestNotifications
└── EditProfile
```

### Agent Navigation
```
AgentTabs
├── AgentDashboard (overview & analytics)
├── AgentChats (conversations)
├── AgentListings (manage properties)
├── AgentMarketplace (browse items)
├── AgentAdvertisements (manage ads)
└── AgentProfile (settings)

AgentStack Screens:
├── AgentManageListings
├── AgentAddListing
├── AgentEditListing
├── AgentManageBookings
├── AgentSupportChat
├── AgentPaywallSettings
├── AgentBilling
├── AgentMarketplaceDetail
├── AgentAdvertisementDetail
├── UploadAd
├── Chat
├── VideoCall / ActiveCall / IncomingCall
├── EditProfile
└── UserReviews
```

---

## Security & Access Control

### Row Level Security (RLS)
- All database operations are protected by Supabase RLS policies
- Role-based access ensures users can only access authorized data
- Admin functions verify caller role before execution

### Agent Verification
- Agents must submit verification documents
- Admin approval required before accessing agent features
- Trial period available for new agents (7 days)

### Payment Verification
- Screenshot proof required for payments
- Admin verification before confirming transactions
- Automated status tracking

---

## Related Documentation

- [Admin Support Chat Implementation](ADMIN_SUPPORT_CHAT_IMPLEMENTATION.md)
- [Advertising System Complete](ADVERTISING_SYSTEM_COMPLETE.md)
- [Database Setup](COMPLETE_DATABASE_SETUP.sql)
- [Features Guide](COMPREHENSIVE_FEATURES_GUIDE.md)
