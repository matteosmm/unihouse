# 🚀 Lenco Payment Integration - Quick Start

## ⚡ Get Started in 3 Steps

### Step 1: Run Database Migration (5 minutes)

1. Open [Supabase Dashboard](https://supabase.com/dashboard)
2. Go to **SQL Editor**
3. Copy SQL from `DATABASE_MIGRATION.md`
4. Click **Run**
5. ✅ Done!

### Step 2: Update Support Phone (1 minute)

Edit `src/screens/student/PaymentScreen.tsx` line 18:

```typescript
const SUPPORT_PHONE = '+260-XXX-XXXXXX'; // Your actual number
```

### Step 3: Test It! (5 minutes)

```bash
npm start
```

**Test Flow:**
1. Login as student
2. Create a booking
3. See payment modal → Click "Pay Now"
4. Select MTN or Airtel
5. Enter phone number
6. Complete payment

**Check Admin:**
1. Login as admin
2. View dashboard → See revenue updated
3. View bookings → See payment status

---

## 🎯 What Students See

```
1. Create Booking
   ↓
2. Modal Appears:
   "Pay K250 within 3 days"
   [Pay Now] [Pay Later]
   ↓
3. Payment Screen:
   - Select MTN/Airtel
   - Enter phone
   - Pay K250
   ↓
4. Success! ✅
```

---

## 👨‍💼 What Admins See

- **Dashboard:** Total Revenue (K250 per paid booking)
- **Bookings:** Payment status (PAID/UNPAID)
- **Details:** Payment method (MTN/Airtel)

---

## 📋 Files to Know

| File | Purpose |
|------|---------|
| `DATABASE_MIGRATION.md` | SQL scripts to run |
| `LENCO_PAYMENT_SETUP.md` | Full setup guide |
| `PAYMENT_INTEGRATION_SUMMARY.md` | What was built |
| `src/services/lencoService.ts` | Payment API |
| `src/screens/student/PaymentScreen.tsx` | Payment UI |

---

## 🔑 Credentials (Already Configured)

```
API URL: https://api.lenco.co/access/v2/
Public Key: pub-a7d60f0f64c9dcf084e0f25045e25280e4ed9d086dae44df
Service Key: e42513637f7ce227badd2bca1b8b9a01a1a3a54f0652a43f20dd83fe92f9e317
```

---

## ✅ Quick Test Checklist

- [ ] Database migration done
- [ ] Support phone updated
- [ ] App starts without errors
- [ ] Can create booking
- [ ] Payment modal shows
- [ ] Can select payment method
- [ ] Payment processes
- [ ] Admin sees revenue

---

## 🆘 Quick Troubleshooting

**Problem:** Database errors  
**Solution:** Run migration SQL in Supabase

**Problem:** Payment fails  
**Solution:** Check internet, verify Lenco credentials

**Problem:** Revenue not showing  
**Solution:** Refresh admin dashboard

---

## 📞 Need Help?

- Read: `LENCO_PAYMENT_SETUP.md` (detailed guide)
- Check: Console logs for errors
- Contact: Lenco support for API issues

---

**That's it! You're ready to accept payments! 🎉**

Reservation Fee: **K250 ZMW**  
Payment Deadline: **3 days**  
Methods: **MTN Money & Airtel Money**
