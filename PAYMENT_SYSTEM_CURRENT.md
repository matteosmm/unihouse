# Payment System - Screenshot Upload with Admin Approval

## 💰 Current Payment System Overview

The app uses a **screenshot-based payment verification system** where:
1. Users send mobile money to **0572090639**
2. Users upload payment screenshot as proof
3. **Admins review and approve/reject** payments
4. System updates booking/advertising status upon approval

---

## ✅ How It Works

### **User Flow:**
```
1. User makes booking/advertising application
   ↓
2. User sends mobile money to 0572090639
   ↓
3. User uploads screenshot of payment
   ↓
4. Screenshot saved to database
   ↓
5. Admin receives notification
   ↓
6. Admin reviews screenshot
   ↓
7. Admin approves or rejects
   ↓
8. User receives notification
   ↓
9. Booking/advertising activated (if approved)
```

---

## 📱 Student Side

### **Payment Screenshot Upload Screen**
**File:** `src/screens/student/PaymentScreenshotScreen.tsx`

**Features:**
- ✅ Display payment phone number: **0572090639**
- ✅ Step-by-step instructions
- ✅ Image picker for screenshot
- ✅ Image preview before upload
- ✅ Payment method selection
- ✅ Transaction ID input
- ✅ Upload to Supabase Storage
- ✅ Create payment record in database

**Payment Info Displayed:**
```
┌─────────────────────────────────┐
│  Payment Information            │
│                                 │
│  Send money to:                 │
│  📱 0572090639                  │
│                                 │
│  Amount: K100                   │
│                                 │
│  Instructions:                  │
│  1. Send money to number above  │
│  2. Take screenshot of receipt  │
│  3. Upload screenshot below     │
│  4. Wait for admin approval     │
└─────────────────────────────────┘
```

---

## 👨‍💼 Admin Side

### **Payment Approval Screen**
**File:** `src/screens/admin/ManagePaymentsScreen.tsx`

**Features:**
- ✅ View all payment submissions
- ✅ Filter by status (pending/approved/rejected)
- ✅ View payment screenshot
- ✅ See user details
- ✅ See payment amount
- ✅ Approve payments
- ✅ Reject payments with reason
- ✅ Auto-update related records
- ✅ Send notifications to users

**Admin Dashboard Card:**
```
┌─────────────────────────────────┐
│  💳 Manage Payments             │
│                                 │
│  Review and approve payment     │
│  submissions from students      │
└─────────────────────────────────┘
```

---

## 🎯 Admin Payment Approval Features

### **1. Payment List View**

**Filters:**
- All Payments
- Pending (default)
- Approved
- Rejected

**Each Payment Card Shows:**
- User name and email
- Payment amount
- Payment type (booking/advertising)
- Related item (listing/ad duration)
- Payment screenshot (thumbnail)
- Status badge
- Submission date
- Action buttons

### **2. Payment Details**

**When Admin Taps on Payment:**
- Full-size screenshot view
- User information
- Payment details
- Transaction ID (if provided)
- Payment method
- Submission timestamp

### **3. Approve Payment**

**Process:**
1. Admin taps "Approve" button
2. Confirmation dialog appears
3. Admin confirms approval
4. System updates:
   - Payment record → status: 'approved'
   - Booking → payment_status: 'paid' (if booking)
   - Advertising application → status: 'approved' (if ad)
   - Advertising application → start/end dates set
5. Notification sent to user
6. Success message shown

**Notification to User:**
```
Title: Payment Approved
Message: Your payment of K100 has been approved!
```

### **4. Reject Payment**

**Process:**
1. Admin taps "Reject" button
2. Modal opens for rejection reason
3. Admin enters reason (required)
4. Admin confirms rejection
5. System updates:
   - Payment record → status: 'rejected'
   - Rejection reason saved
6. Notification sent to user
7. Success message shown

**Notification to User:**
```
Title: Payment Rejected
Message: Your payment has been rejected. 
Reason: Screenshot is unclear, please resubmit
```

---

## 🗄️ Database Structure

### **payment_records Table**

**Columns:**
```sql
id UUID PRIMARY KEY
user_id UUID                    -- Student who paid
reference_type VARCHAR(50)      -- 'booking' or 'advertising'
reference_id UUID               -- ID of booking/ad application
amount DECIMAL(10, 2)           -- Payment amount
payment_method VARCHAR(50)      -- 'mtn', 'airtel', 'zamtel'
transaction_id VARCHAR(200)     -- User-provided transaction ID
payment_proof_url TEXT          -- Screenshot URL
status VARCHAR(20)              -- 'pending', 'approved', 'rejected'
approved_by UUID                -- Admin who approved/rejected
approved_at TIMESTAMP           -- When approved/rejected
rejection_reason TEXT           -- Reason if rejected
created_at TIMESTAMP
updated_at TIMESTAMP
```

**Status Values:**
- `pending` - Awaiting admin review
- `approved` - Admin approved payment
- `rejected` - Admin rejected payment

---

## 🔐 Security & Permissions

### **Row Level Security (RLS):**

**Students can:**
- ✅ Create their own payment records
- ✅ View their own payment records
- ❌ Cannot modify after submission
- ❌ Cannot view other students' payments

**Admins can:**
- ✅ View all payment records
- ✅ Update payment status
- ✅ Add approval/rejection info
- ✅ View all screenshots

---

## 📊 Admin Dashboard Integration

### **Access Payment Approval:**

**From Admin Dashboard:**
1. Admin logs in
2. Dashboard shows overview
3. "Manage Payments" card visible
4. Tap to open payment approval screen

**Dashboard Stats:**
- Total pending payments (badge)
- Total approved payments
- Total revenue from approved payments

---

## 🔔 Notifications

### **Admin Notifications:**
- New payment submission
- Payment requires review

### **Student Notifications:**
- Payment approved
- Payment rejected (with reason)
- Payment received confirmation

---

## 📱 Payment Phone Number

**Current Number:** `0572090639`

**Displayed:**
- ✅ In payment screenshot screen
- ✅ In payment instructions
- ✅ In help text
- ✅ Prominently shown before upload

**Format:**
```
┌─────────────────────────────────┐
│  💰 Send Money To               │
│                                 │
│  📱 0572090639                  │
│                                 │
│  (MTN/Airtel/Zamtel)            │
└─────────────────────────────────┘
```

---

## 🎨 UI Features

### **Payment Screenshot Screen:**
- ✅ Beautiful gradient header
- ✅ Step-by-step instructions
- ✅ Large phone number display
- ✅ Image picker button
- ✅ Image preview
- ✅ Payment method dropdown
- ✅ Transaction ID input
- ✅ Upload button
- ✅ Loading states
- ✅ Error handling

### **Admin Payment Approval Screen:**
- ✅ Filter tabs (All/Pending/Approved/Rejected)
- ✅ Payment cards with thumbnails
- ✅ Status badges (color-coded)
- ✅ Pull-to-refresh
- ✅ Full-screen image viewer
- ✅ Approve/Reject buttons
- ✅ Rejection reason modal
- ✅ Confirmation dialogs
- ✅ Success/error messages

---

## 🔄 Payment Workflow Examples

### **Example 1: Booking Payment**

**Student:**
1. Makes booking for K100
2. Sends K100 to 0572090639 via MTN
3. Takes screenshot of confirmation
4. Opens app → Payment Screenshot screen
5. Uploads screenshot
6. Waits for approval

**Admin:**
1. Receives notification
2. Opens "Manage Payments"
3. Sees pending payment
4. Views screenshot
5. Verifies payment is legitimate
6. Taps "Approve"
7. Confirms approval

**Result:**
- Booking status → "paid"
- Student notified
- Booking activated

### **Example 2: Advertising Payment**

**Student:**
1. Applies for 4-week advertising
2. Amount: K200
3. Sends K200 to 0572090639
4. Uploads screenshot
5. Waits for approval

**Admin:**
1. Reviews payment
2. Checks screenshot
3. Approves payment

**Result:**
- Advertising application → "approved"
- Start date: Today
- End date: Today + 4 weeks
- Student can create advertisement
- Student notified

---

## ✅ Advantages of This System

**For You (Business Owner):**
✅ Money goes directly to **0572090639**  
✅ Immediate access to funds  
✅ No third-party fees  
✅ Full control over approvals  
✅ Can verify each payment  
✅ Fraud prevention  

**For Students:**
✅ Familiar payment method (mobile money)  
✅ Clear instructions  
✅ Visual proof of payment  
✅ Notification when approved  
✅ Can track payment status  

**For Admins:**
✅ Easy review interface  
✅ Can approve/reject quickly  
✅ Can provide rejection reasons  
✅ Full payment history  
✅ Filter and search  

---

## 🧪 Testing Checklist

### **Student Side:**
- [ ] Payment phone number displays correctly
- [ ] Can select image from gallery
- [ ] Image preview shows
- [ ] Can select payment method
- [ ] Can enter transaction ID
- [ ] Upload works successfully
- [ ] Loading states display
- [ ] Success message shows
- [ ] Payment record created

### **Admin Side:**
- [ ] Can access "Manage Payments"
- [ ] Pending payments show
- [ ] Can view screenshot
- [ ] Can approve payment
- [ ] Booking/ad status updates
- [ ] User receives notification
- [ ] Can reject payment
- [ ] Rejection reason required
- [ ] Rejection notification sent
- [ ] Filters work correctly

---

## 📍 Navigation

### **Student Access:**
```
Home → My Bookings → View Booking → Pay Now
  ↓
PaymentScreenshotScreen
```

Or:
```
Home → Advertise → Apply → Payment
  ↓
PaymentScreenshotScreen
```

### **Admin Access:**
```
Admin Dashboard → Manage Payments
  ↓
ManagePaymentsScreen
```

---

## 🎉 Summary

The payment system is **fully functional** with:

✅ **Screenshot Upload** - Students upload payment proof  
✅ **Admin Approval** - Admins review and approve/reject  
✅ **Phone Number Display** - 0572090639 prominently shown  
✅ **Notifications** - Both sides notified of status changes  
✅ **Status Tracking** - Pending/Approved/Rejected  
✅ **Auto-Updates** - Bookings/ads activated on approval  
✅ **Rejection Reasons** - Admins can explain rejections  
✅ **Secure** - RLS policies protect data  
✅ **User-Friendly** - Clear UI for both sides  
✅ **Direct Payments** - Money to 0572090639  

**No third-party payment gateway needed - simple, direct, and effective!** 💰✅

---

## 📞 Payment Number

**All payments go to:** `0572090639`

**Supported Networks:**
- MTN Mobile Money
- Airtel Money
- Zamtel Money

**The admin approval system ensures every payment is verified before activation!** 🎯
