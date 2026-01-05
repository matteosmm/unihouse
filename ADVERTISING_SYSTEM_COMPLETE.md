# Complete Advertising System - Implementation Guide

## 🎯 Overview
Students can apply for advertising, pay K15/week, get admin approval, create advertisements, and manage them through a dedicated dashboard. Advertisements automatically expire based on payment duration.

---

## 🏠 Home Section Button

### Location
**File:** `src/screens/student/HomeScreen.tsx`

### Big Well-Designed Advertising Button
Already implemented with:
- **Large prominent card** in advertising section
- **Light blue gradient** background
- **Megaphone icon** (40px)
- **Clear title**: "Advertise Your Business"
- **Subtitle**: "Reach thousands of students • Starting at K15/week"
- **Arrow forward** icon for action
- **Navigates to**: `ApplyAdvertising` screen

---

## 💳 Payment & Approval Workflow

### Step 1: Student Applies
**Screen:** `ApplyAdvertisingScreen.tsx`

**Features:**
- Select duration (1, 2, 4, or 8 weeks)
- Custom duration input
- **Rate**: K15 per week
- **Total amount** calculated automatically
- Enter payment phone number
- Upload payment proof screenshot
- Submit application

**What Happens:**
1. Payment proof uploaded to `payment-proofs` bucket
2. `advertising_applications` record created (status: pending)
3. `payment_records` record created (status: pending)
4. Notification sent to all admins

### Step 2: Admin Approves
**Screen:** `ManagePaymentsScreen.tsx` (Admin)

**Admin Actions:**
- View payment proof image
- Check payment details
- **Approve** or **Reject** with reason
- On approval:
  - Payment status → approved
  - Application status → approved
  - **start_date** set to today
  - **end_date** calculated (start_date + duration_weeks)
  - Notification sent to student

### Step 3: Student Creates Advertisement
**Screen:** `AdvertisingDashboardScreen.tsx`

**After Approval:**
- Student can access dashboard
- Create advertisement with:
  - Title
  - Description
  - Multiple images
  - Website/link (optional)
  - Contact information
- Advertisement stored in `advertisements` table
- **start_date** and **end_date** copied from application

---

## 📊 Advertising Dashboard

### Access Points
1. **Home Screen** → "Advertise Your Business" button
2. **Profile Screen** → "Advertising Dashboard" menu item

### Dashboard Features

#### **Stats Card** (Top Section)
- 📅 **Days Left** - Countdown to expiry
- 👁️ **Views** - How many times ad was viewed
- 👆 **Clicks** - How many times ad was clicked

#### **Current Advertisement** (If Created)
- Display title and status badge (Active/Inactive)
- Show all uploaded images (horizontal scroll)
- Display description
- Show link URL and contact info
- **Edit Advertisement** button

#### **Create Advertisement** (If Not Created)
- Prompt to create first advertisement
- Form with all required fields
- Image upload (multiple)
- Create/Update buttons

#### **No Application** (If Not Approved)
- Empty state message
- "Apply for Advertising" button

---

## ⏰ Automatic Expiry System

### How It Works

#### **Database Function**
```sql
deactivate_expired_advertisements()
```
- Runs automatically (via cron job)
- Checks `end_date < CURRENT_DATE`
- Sets `is_active = FALSE` for expired ads
- Expired ads won't show on home screen

#### **Duration Calculation**
```
start_date = approval_date
end_date = start_date + (duration_weeks * 7 days)
```

**Examples:**
- **1 week** (K15): 7 days
- **2 weeks** (K30): 14 days
- **4 weeks** (K60): 28 days
- **8 weeks** (K120): 56 days

#### **Expiry Behavior**
- Ad shows on home screen until `end_date`
- On `end_date`, ad automatically deactivates
- Student can see expired ad in dashboard
- Student can apply again for new period

---

## 🗄️ Database Tables

### 1. advertising_applications
```sql
- id UUID
- student_id UUID
- duration_weeks INTEGER
- amount_paid DECIMAL
- payment_proof_url TEXT
- payment_phone VARCHAR
- status VARCHAR (pending, approved, rejected)
- approved_by UUID
- approved_at TIMESTAMP
- start_date DATE (set on approval)
- end_date DATE (calculated: start_date + duration)
- created_at TIMESTAMP
```

### 2. advertisements
```sql
- id UUID
- application_id UUID
- student_id UUID
- title VARCHAR(200)
- description TEXT
- images TEXT[] (array)
- link_url TEXT
- contact_info VARCHAR(200)
- views_count INTEGER
- clicks_count INTEGER
- is_active BOOLEAN
- start_date DATE
- end_date DATE
- created_at TIMESTAMP
```

### 3. payment_records
```sql
- id UUID
- user_id UUID
- advertising_application_id UUID
- amount DECIMAL
- payment_type VARCHAR ('advertising')
- payment_phone VARCHAR
- payment_proof_url TEXT
- status VARCHAR (pending, approved, rejected)
- approved_by UUID
- approved_at TIMESTAMP
```

---

## 🔐 Security (RLS Policies)

### Advertisements Table

**Anyone can view active ads:**
```sql
is_active = TRUE AND end_date >= CURRENT_DATE
```

**Students can view their own ads:**
```sql
auth.uid() = student_id
```

**Students can create ads:**
```sql
auth.uid() = student_id
AND approved application exists
```

**Students can update their own ads:**
```sql
auth.uid() = student_id
```

---

## 📈 Tracking & Analytics

### View Tracking
```sql
SELECT increment_ad_views('ad_id');
```
- Called when ad is displayed
- Increments `views_count`

### Click Tracking
```sql
SELECT increment_ad_clicks('ad_id');
```
- Called when user clicks ad
- Increments `clicks_count`

### Dashboard Stats
- **Days Remaining**: Calculated from `end_date`
- **Total Views**: From `views_count`
- **Total Clicks**: From `clicks_count`

---

## 🎨 UI/UX Design

### Home Section Button
- **Size**: Full width card
- **Colors**: Light blue gradient (#E3F2FD → #BBDEFB)
- **Layout**: Icon + Text + Arrow
- **Shadow**: Elevated with shadow
- **Responsive**: Adapts to screen size

### Dashboard Design
- **Header**: Purple gradient with title
- **Stats Card**: 3 columns with icons
- **Ad Card**: White background, rounded corners
- **Images**: Horizontal scroll gallery
- **Buttons**: Primary color gradient
- **Forms**: Clean input fields with labels

---

## 🔄 Complete User Journey

### First Time User
1. **See button** on home screen
2. **Tap "Advertise Your Business"**
3. **Select duration** and enter details
4. **Upload payment proof**
5. **Submit application**
6. **Wait for admin approval** (notification sent)
7. **Get approved** (notification received)
8. **Access dashboard** from profile or home
9. **Create advertisement** with images
10. **Ad goes live** on home screen
11. **Track performance** (views, clicks)
12. **Ad expires** automatically after duration

### Returning User (Active Ad)
1. **Access dashboard** from profile
2. **View stats** (days left, views, clicks)
3. **Edit advertisement** if needed
4. **Monitor performance**

### Expired Ad User
1. **Dashboard shows** expired status
2. **Apply again** for new period
3. **Repeat process**

---

## 📱 Navigation Flow

```
Home Screen
    ↓
[Advertise Your Business Button]
    ↓
Apply Advertising Screen
    ├── Select Duration
    ├── Enter Payment Details
    ├── Upload Proof
    └── Submit
        ↓
    Admin Approval
        ↓
    Notification to Student
        ↓
Profile → Advertising Dashboard
    ├── View Stats
    ├── Create/Edit Ad
    └── Track Performance
```

---

## 🗂️ Storage Buckets

### Required Buckets in Supabase

1. **payment-proofs**
   - Payment screenshot uploads
   - Public read access

2. **advertisements**
   - Advertisement images
   - Public read access
   - Students can upload

---

## ⚙️ Setup Instructions

### 1. Run SQL
```bash
# File: APPLY_THIS_SQL_NOW.sql
```
- Creates all tables
- Sets up RLS policies
- Creates helper functions
- Adds indexes

### 2. Set Up Cron Job
**In Supabase Dashboard → Database → Cron Jobs:**
- **Schedule**: `0 0 * * *` (daily at midnight)
- **SQL**: `SELECT deactivate_expired_advertisements();`
- **Name**: "Deactivate Expired Advertisements"

### 3. Create Storage Buckets
1. Go to Storage in Supabase
2. Create `advertisements` bucket (public)
3. Create `payment-proofs` bucket (public)

### 4. Test the System
1. Apply as student
2. Approve as admin
3. Create advertisement
4. View on home screen
5. Check dashboard stats

---

## 🧪 Testing Checklist

### Application Process
- [ ] Student can select duration
- [ ] Total amount calculates correctly
- [ ] Payment proof uploads successfully
- [ ] Application submits successfully
- [ ] Admin receives notification

### Admin Approval
- [ ] Admin can view application
- [ ] Payment proof displays correctly
- [ ] Approve button works
- [ ] start_date and end_date set correctly
- [ ] Student receives notification

### Dashboard Access
- [ ] Dashboard accessible from profile
- [ ] Dashboard accessible from home button
- [ ] Shows "no application" if not approved
- [ ] Shows "create ad" prompt if approved

### Advertisement Creation
- [ ] Form fields work correctly
- [ ] Multiple images upload
- [ ] Advertisement saves successfully
- [ ] Ad appears on home screen
- [ ] Stats display correctly

### Expiry System
- [ ] Days remaining calculates correctly
- [ ] Expired ads deactivate automatically
- [ ] Expired ads don't show on home
- [ ] Student can see expired ad in dashboard

---

## 🛠️ Troubleshooting

### Issue: Ad not showing on home screen
**Solutions:**
1. Check `is_active = TRUE`
2. Verify `end_date >= CURRENT_DATE`
3. Check RLS policies
4. Refresh the screen

### Issue: Dashboard shows "no application"
**Solutions:**
1. Check if application is approved
2. Verify `status = 'approved'`
3. Check student_id matches
4. Refresh the screen

### Issue: Can't create advertisement
**Solutions:**
1. Verify application is approved
2. Check all required fields filled
3. Ensure at least one image uploaded
4. Check RLS policies

### Issue: Expired ads still showing
**Solutions:**
1. Run `SELECT deactivate_expired_advertisements();`
2. Check cron job is set up
3. Verify end_date is correct
4. Check is_active status

---

## 📊 Admin Management

### View All Applications
**Screen:** `ManagePaymentsScreen.tsx`
- Filter by status (pending, approved, rejected)
- View payment proofs
- Approve/reject with one tap
- Track all advertising payments

### Monitor Active Ads
- Query active advertisements
- View performance metrics
- Check expiry dates
- Manage student accounts

---

## 💰 Pricing Structure

### Current Rates
- **K15 per week**
- Minimum: 1 week
- Popular: 4 weeks (K60)
- Maximum: Custom duration

### Payment Methods
- Mobile Money (MTN, Airtel)
- Bank Transfer
- Cash (with proof)

---

## 🎉 Summary

The advertising system is now **fully implemented** with:

✅ **Prominent home button** for easy access  
✅ **K15/week pricing** with flexible duration  
✅ **Payment proof upload** system  
✅ **Admin approval workflow** with notifications  
✅ **Automatic expiry** based on payment duration  
✅ **Responsive dashboard** with stats tracking  
✅ **Profile integration** for easy access  
✅ **View and click tracking** for analytics  
✅ **Image upload** for advertisements  
✅ **Edit functionality** for active ads  
✅ **Secure RLS policies** for data protection  
✅ **Automatic deactivation** when expired  

Students can now advertise their businesses to thousands of students with a professional, automated system!
