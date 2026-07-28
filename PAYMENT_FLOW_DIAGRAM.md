# Payment Flow Diagram

## Complete Payment Integration Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                         STUDENT BOOKING FLOW                         │
└─────────────────────────────────────────────────────────────────────┘

┌──────────────┐
│   Student    │
│ Browses App  │
└──────┬───────┘
       │
       ↓
┌──────────────────┐
│ Selects Listing  │
│ Clicks "Book"    │
└──────┬───────────┘
       │
       ↓
┌────────────────────────────┐
│  Fills Booking Form        │
│  - Start Date              │
│  - End Date                │
│  - Notes (optional)        │
│  Clicks "Submit"           │
└──────┬─────────────────────┘
       │
       ↓
┌────────────────────────────────────────────────────────┐
│  System Creates Booking                                │
│  - status: 'pending'                                   │
│  - payment_status: 'unpaid'                            │
│  - reservation_fee: 250                                │
│  - payment_deadline: now + 3 days                      │
└──────┬─────────────────────────────────────────────────┘
       │
       ↓
┌────────────────────────────────────────────────────────┐
│  🎉 PAYMENT MODAL APPEARS                              │
│                                                         │
│  "Booking Created! 🎉"                                 │
│  "Please pay reservation fee of K250 within 3 days"    │
│  "Contact: +260-XXX-XXXXXX for clarity"                │
│                                                         │
│  ┌──────────────┐    ┌──────────────┐                 │
│  │  Pay Later   │    │   Pay Now    │                 │
│  └──────┬───────┘    └──────┬───────┘                 │
└─────────┼────────────────────┼────────────────────────┘
          │                    │
          │                    ↓
          │         ┌────────────────────────┐
          │         │  PAYMENT SCREEN        │
          │         │                        │
          │         │  Select Payment Method │
          │         │  ┌──────────────────┐  │
          │         │  │  📱 MTN Money    │  │
          │         │  └──────────────────┘  │
          │         │  ┌──────────────────┐  │
          │         │  │  📱 Airtel Money │  │
          │         │  └──────────────────┘  │
          │         └────────┬───────────────┘
          │                  │
          │                  ↓
          │         ┌────────────────────────┐
          │         │  Enter Phone Number    │
          │         │  e.g., 0977123456      │
          │         └────────┬───────────────┘
          │                  │
          │                  ↓
          │         ┌────────────────────────┐
          │         │  Click "Pay K250 Now"  │
          │         └────────┬───────────────┘
          │                  │
          │                  ↓
          │         ┌────────────────────────────────────┐
          │         │  Lenco API Call                    │
          │         │  POST /payments/initialize         │
          │         │  - amount: 250                     │
          │         │  - currency: ZMW                   │
          │         │  - payment_method: mtn/airtel      │
          │         │  - reference: UNIHOUSE-XXX-123456  │
          │         └────────┬───────────────────────────┘
          │                  │
          │                  ↓
          │         ┌────────────────────────────────────┐
          │         │  📱 Mobile Money Prompt            │
          │         │  "Approve payment on your phone"   │
          │         │  Enter PIN to confirm              │
          │         └────────┬───────────────────────────┘
          │                  │
          │                  ↓
          │         ┌────────────────────────────────────┐
          │         │  Click "Verify Payment"            │
          │         └────────┬───────────────────────────┘
          │                  │
          │                  ↓
          │         ┌────────────────────────────────────┐
          │         │  Lenco API Call                    │
          │         │  GET /payments/verify/{reference}  │
          │         └────────┬───────────────────────────┘
          │                  │
          │                  ↓
          │         ┌────────────────────────────────────┐
          │         │  Update Booking                    │
          │         │  - payment_status: 'paid'          │
          │         │  - paid_at: now                    │
          │         └────────┬───────────────────────────┘
          │                  │
          │                  ↓
          │         ┌────────────────────────────────────┐
          │         │  ✅ Success Message                │
          │         │  "Payment Successful! 🎉"          │
          │         │  "Reservation fee paid"            │
          │         └────────┬───────────────────────────┘
          │                  │
          ↓                  ↓
┌─────────────────────────────────────┐
│     Navigate to Bookings Screen     │
│     Student can view booking        │
└─────────────────────────────────────┘


┌─────────────────────────────────────────────────────────────────────┐
│                         ADMIN DASHBOARD FLOW                         │
└─────────────────────────────────────────────────────────────────────┘

┌──────────────┐
│    Admin     │
│  Opens App   │
└──────┬───────┘
       │
       ↓
┌────────────────────────────────────────┐
│  Dashboard Screen                      │
│                                        │
│  ┌──────────────────────────────────┐ │
│  │  💰 Total Revenue                │ │
│  │  K500  (2 × K250)                │ │
│  │  ← Updates in Real-Time          │ │
│  └──────────────────────────────────┘ │
│                                        │
│  ┌──────────────────────────────────┐ │
│  │  📊 Total Bookings: 5            │ │
│  └──────────────────────────────────┘ │
│                                        │
│  ┌──────────────────────────────────┐ │
│  │  🏠 Total Listings: 12           │ │
│  └──────────────────────────────────┘ │
└────────┬───────────────────────────────┘
         │
         ↓
┌────────────────────────────────────────┐
│  Clicks "Manage Bookings"              │
└────────┬───────────────────────────────┘
         │
         ↓
┌──────────────────────────────────────────────────────────┐
│  Bookings List                                           │
│                                                          │
│  ┌────────────────────────────────────────────────────┐ │
│  │  Booking #1                                        │ │
│  │  Student: John Doe                                 │ │
│  │  Property: 2BR Apartment                           │ │
│  │  Total: K1,500                                     │ │
│  │  💚 Reservation: K250 - PAID (MTN Money)          │ │
│  │  Status: PENDING                                   │ │
│  │  [Confirm] [Decline]                               │ │
│  └────────────────────────────────────────────────────┘ │
│                                                          │
│  ┌────────────────────────────────────────────────────┐ │
│  │  Booking #2                                        │ │
│  │  Student: Jane Smith                               │ │
│  │  Property: Studio Room                             │ │
│  │  Total: K800                                       │ │
│  │  💛 Reservation: K250 - UNPAID                    │ │
│  │  Deadline: 2 days remaining                        │ │
│  │  Status: PENDING                                   │ │
│  └────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────┘


┌─────────────────────────────────────────────────────────────────────┐
│                      DATABASE STRUCTURE                              │
└─────────────────────────────────────────────────────────────────────┘

bookings table:
┌─────────────────────┬──────────────┬─────────────────────────────┐
│ Column              │ Type         │ Example                     │
├─────────────────────┼──────────────┼─────────────────────────────┤
│ id                  │ uuid         │ 123e4567-e89b-12d3-a456-... │
│ listing_id          │ uuid         │ 789e4567-e89b-12d3-a456-... │
│ student_id          │ uuid         │ 456e4567-e89b-12d3-a456-... │
│ start_date          │ date         │ 2025-01-01                  │
│ end_date            │ date         │ 2025-12-31                  │
│ total_price         │ decimal      │ 1500.00                     │
│ status              │ text         │ pending/confirmed/cancelled │
│ payment_status      │ text         │ unpaid/paid/expired         │
│ payment_reference   │ text         │ UNIHOUSE-123E4567-17304... │
│ payment_method      │ text         │ mtn_money/airtel_money      │
│ reservation_fee     │ decimal      │ 250.00                      │
│ payment_deadline    │ timestamp    │ 2025-11-09 10:14:00+00      │
│ paid_at             │ timestamp    │ 2025-11-06 11:30:00+00      │
│ notes               │ text         │ "Need parking space"        │
│ created_at          │ timestamp    │ 2025-11-06 10:14:00+00      │
│ updated_at          │ timestamp    │ 2025-11-06 11:30:00+00      │
└─────────────────────┴──────────────┴─────────────────────────────┘


┌─────────────────────────────────────────────────────────────────────┐
│                      PAYMENT STATES                                  │
└─────────────────────────────────────────────────────────────────────┘

State Machine:
                                                                        
    ┌──────────┐                                                       
    │  UNPAID  │ ← Initial state after booking creation               
    └────┬─────┘                                                       
         │                                                             
         │ Student clicks "Pay Now"                                   
         │ Initiates payment                                          
         ↓                                                             
    ┌──────────┐                                                       
    │ PENDING  │ ← Payment initiated, waiting for confirmation        
    └────┬─────┘                                                       
         │                                                             
         ├─────→ Payment verified successfully                        
         │                                                             
         ↓                                                             
    ┌──────────┐                                                       
    │   PAID   │ ← Payment confirmed, booking secured                 
    └──────────┘                                                       
         │                                                             
         │ 3 days pass without payment                                
         ↓                                                             
    ┌──────────┐                                                       
    │ EXPIRED  │ ← Booking cancelled, deadline passed                 
    └──────────┘                                                       


┌─────────────────────────────────────────────────────────────────────┐
│                      API INTEGRATION                                 │
└─────────────────────────────────────────────────────────────────────┘

Lenco API Endpoints:

1. Initialize Payment
   POST https://api.lenco.co/access/v2/payments/initialize
   
   Request:
   {
     "amount": 250,
     "currency": "ZMW",
     "reference": "UNIHOUSE-123E4567-1730456789",
     "customer": {
       "name": "John Doe",
       "email": "john@example.com",
       "phone": "0977123456"
     },
     "payment_method": "mtn_money"
   }
   
   Response:
   {
     "status": "success",
     "data": {
       "reference": "UNIHOUSE-123E4567-1730456789",
       "authorization_code": "AUTH_xyz123",
       "payment_url": "https://...",
       "transaction_id": "TXN_abc456"
     }
   }

2. Verify Payment
   GET https://api.lenco.co/access/v2/payments/verify/{reference}
   
   Response:
   {
     "status": "success",
     "data": {
       "reference": "UNIHOUSE-123E4567-1730456789",
       "status": "successful",
       "amount": 250,
       "paid_at": "2025-11-06T11:30:00Z"
     }
   }


┌─────────────────────────────────────────────────────────────────────┐
│                      TIMELINE                                        │
└─────────────────────────────────────────────────────────────────────┘

Day 0 (Booking Created):
  10:00 AM - Student creates booking
           - payment_status: 'unpaid'
           - payment_deadline: Day 3, 10:00 AM
           
  10:01 AM - Payment modal appears
           - Options: Pay Now / Pay Later
           
  10:05 AM - Student clicks "Pay Now"
           - Redirects to Payment Screen
           
  10:07 AM - Selects MTN Money, enters phone
           - Clicks "Pay K250 Now"
           
  10:08 AM - Approves on phone with PIN
           - Clicks "Verify Payment"
           
  10:09 AM - Payment confirmed ✅
           - payment_status: 'paid'
           - paid_at: Day 0, 10:09 AM
           - Admin revenue: +K250

Day 3 (If Unpaid):
  10:00 AM - Payment deadline passes
           - payment_status: 'expired'
           - status: 'cancelled'
           - Booking cancelled automatically


┌─────────────────────────────────────────────────────────────────────┐
│                      SUCCESS METRICS                                 │
└─────────────────────────────────────────────────────────────────────┘

What Gets Updated:

✅ Booking Record:
   - payment_status: unpaid → paid
   - payment_reference: UNIHOUSE-XXX-123456
   - payment_method: mtn_money or airtel_money
   - paid_at: timestamp

✅ Admin Dashboard:
   - Total Revenue: +K250
   - Updates in real-time
   - Visible immediately

✅ Booking Management:
   - Payment badge: UNPAID → PAID
   - Color: Yellow → Green
   - Payment method displayed

✅ Student View:
   - Booking status updated
   - Payment confirmation shown
   - Can view booking details
```

---

## Key Features

### 🎯 Student Benefits
- Clear payment instructions
- 3-day grace period
- Multiple payment methods
- Instant confirmation
- Support contact available

### 👨‍💼 Admin Benefits
- Real-time revenue tracking
- Payment status visibility
- Payment method information
- Easy booking management
- Automated updates

### 🔒 Security Features
- Secure API integration
- Payment verification
- Transaction logging
- Reference tracking
- Deadline enforcement

---

**This diagram shows the complete payment integration flow from booking creation to admin revenue tracking.**
