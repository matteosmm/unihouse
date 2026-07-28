# Lenco Payment Gateway Integration - Setup Guide

## Overview

This guide will help you complete the Lenco payment gateway integration for the Unihouse application. The integration allows students to pay a K250 ZMW reservation fee using MTN Money or Airtel Money within 3 days of booking.

## What Has Been Implemented

### 1. **Lenco Service Module** (`src/services/lencoService.ts`)
- Payment initialization for MTN Money and Airtel Money
- Payment verification
- Reference generation
- Payment deadline calculation

### 2. **Payment Screen** (`src/screens/student/PaymentScreen.tsx`)
- Mobile money payment interface
- Payment method selection (MTN/Airtel)
- Phone number input
- Payment verification
- Real-time status updates

### 3. **Updated Booking Flow** (`src/screens/student/ListingDetailScreen.tsx`)
- Automatic payment modal after booking creation
- 3-day payment deadline
- "Pay Now" or "Pay Later" options

### 4. **Admin Dashboard Updates**
- Revenue tracking from paid reservation fees
- Payment status display in booking management
- Payment method information

### 5. **Type Definitions** (`src/types/index.ts`)
- Extended Booking interface with payment fields

## Setup Instructions

### Step 1: Install Dependencies

The `axios` package is being installed automatically. Verify it completes:

```bash
npm install axios
```

### Step 2: Database Migration

**IMPORTANT:** You must update your Supabase database before testing the payment flow.

1. Open your Supabase project dashboard
2. Go to the SQL Editor
3. Run the SQL commands from `DATABASE_MIGRATION.md`

Key columns added to `bookings` table:
- `payment_status` - 'unpaid', 'paid', or 'expired'
- `payment_reference` - Unique payment reference
- `payment_method` - 'mtn_money' or 'airtel_money'
- `reservation_fee` - Amount (default: 250)
- `payment_deadline` - Timestamp (3 days from booking)
- `paid_at` - Timestamp when payment was completed

### Step 3: Configure Support Contact

Update the support phone number in `src/screens/student/PaymentScreen.tsx`:

```typescript
const SUPPORT_PHONE = '+260-XXX-XXXXXX'; // Replace with your actual support number
```

### Step 4: Lenco API Configuration

The Lenco credentials are already configured in `src/services/lencoService.ts`:

```typescript
const LENCO_API_URL = 'https://api.lenco.co/access/v2/';
const LENCO_PUBLIC_KEY = 'pub-a7d60f0f64c9dcf084e0f25045e25280e4ed9d086dae44df';
const LENCO_SERVICE_KEY = 'e42513637f7ce227badd2bca1b8b9a01a1a3a54f0652a43f20dd83fe92f9e317';
```

**Security Note:** For production, move these to environment variables:
- Create a `.env` file
- Add: `LENCO_PUBLIC_KEY=your_key` and `LENCO_SERVICE_KEY=your_key`
- Use `@react-native-dotenv` or similar to load them

### Step 5: Test the Integration

1. **Start the app:**
   ```bash
   npm start
   ```

2. **Test the booking flow:**
   - Login as a student
   - Browse listings
   - Create a booking
   - You should see the payment modal with "Pay Now" and "Pay Later" options

3. **Test payment:**
   - Click "Pay Now"
   - Select MTN Money or Airtel Money
   - Enter phone number
   - Click "Pay K250 Now"
   - Verify payment status

4. **Test admin view:**
   - Login as admin
   - Check dashboard for updated revenue
   - View bookings to see payment status

## Payment Flow

### Student Experience:

1. **Create Booking**
   - Student fills booking form
   - Clicks "Submit Booking Request"

2. **Payment Modal Appears**
   - Shows K250 reservation fee
   - Displays 3-day deadline
   - Shows support contact
   - Options: "Pay Now" or "Pay Later"

3. **Pay Now Flow**
   - Redirects to Payment Screen
   - Select payment method (MTN/Airtel)
   - Enter phone number
   - Initiate payment
   - Receive mobile money prompt on phone
   - Approve payment with PIN
   - Click "Verify Payment"
   - Success confirmation

4. **Pay Later Flow**
   - Redirects to Bookings screen
   - Can pay later from booking details
   - Payment must be completed within 3 days

### Admin Experience:

1. **Dashboard**
   - See total revenue from paid reservation fees
   - Revenue updates in real-time

2. **Manage Bookings**
   - View all bookings
   - See payment status (PAID/UNPAID)
   - See payment method (MTN/Airtel)
   - Confirm bookings only after payment

## API Endpoints Used

### Initialize Payment
```
POST https://api.lenco.co/access/v2/payments/initialize
```

### Verify Payment
```
GET https://api.lenco.co/access/v2/payments/verify/{reference}
```

## Troubleshooting

### Payment Initialization Fails
- Check Lenco API credentials
- Verify internet connection
- Check Lenco API status
- Review error messages in console

### Payment Verification Fails
- Ensure payment was approved on mobile device
- Wait a few seconds before verifying
- Check payment reference is correct
- Try verifying again

### Database Errors
- Ensure all migration scripts ran successfully
- Check RLS policies are configured
- Verify column types match

### Revenue Not Updating
- Check payment_status is set to 'paid'
- Verify reservation_fee column has correct value
- Refresh admin dashboard

## Security Best Practices

1. **Never commit API keys to version control**
   - Use environment variables
   - Add `.env` to `.gitignore`

2. **Validate payments server-side**
   - Always verify payment status with Lenco API
   - Don't trust client-side payment confirmations

3. **Implement webhook verification**
   - Set up Lenco webhooks for real-time updates
   - Verify webhook signatures

4. **Log all transactions**
   - Keep audit trail of all payment attempts
   - Store payment references

5. **Handle expired payments**
   - Run cron job to mark expired bookings
   - Notify users before deadline

## Next Steps

### Recommended Enhancements:

1. **Webhook Integration**
   - Set up backend server to receive Lenco webhooks
   - Auto-update payment status without manual verification

2. **Email Notifications**
   - Send payment confirmation emails
   - Send payment deadline reminders

3. **Payment History**
   - Add screen to view payment history
   - Show receipts

4. **Refund System**
   - Implement refund functionality
   - Handle cancellations

5. **Analytics**
   - Track payment success rates
   - Monitor payment methods usage
   - Generate financial reports

## Support

For Lenco API support:
- Documentation: https://docs.lenco.co
- Support Email: support@lenco.co

For app-specific issues:
- Check console logs for detailed error messages
- Review Supabase logs for database issues
- Test with Lenco sandbox environment first

## Testing Checklist

- [ ] Database migration completed
- [ ] Support phone number updated
- [ ] Student can create booking
- [ ] Payment modal appears after booking
- [ ] Can select MTN Money
- [ ] Can select Airtel Money
- [ ] Phone number validation works
- [ ] Payment initiates successfully
- [ ] Payment verification works
- [ ] Admin sees updated revenue
- [ ] Admin sees payment status in bookings
- [ ] Payment deadline is enforced
- [ ] Error handling works properly

## Production Deployment

Before going live:

1. **Test thoroughly in development**
2. **Move API keys to environment variables**
3. **Set up Lenco production account** (if using sandbox)
4. **Configure webhook endpoints**
5. **Set up monitoring and alerts**
6. **Prepare customer support documentation**
7. **Test with real money (small amounts)**
8. **Have rollback plan ready**

---

**Integration completed on:** November 6, 2025
**Reservation Fee:** K250 ZMW
**Payment Deadline:** 3 days from booking
**Payment Methods:** MTN Money, Airtel Money
