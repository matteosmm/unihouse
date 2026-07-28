# Payment 405 Error Fix

## Error
```
Payment Failed
Request failed with status code 405
```

## What This Means
**HTTP 405 = Method Not Allowed**

This means:
- The API endpoint doesn't accept POST requests, OR
- The endpoint URL is incorrect, OR
- The Lenco API structure has changed

---

## Changes Made ✅

### Updated `lencoService.ts`:

1. **Changed endpoint** from `payments/initialize` to `payment/initialize`
2. **Added amount conversion** - multiply by 100 (convert to kobo/cents)
3. **Simplified request body** - flattened customer object
4. **Enhanced error logging** - see exactly what's failing
5. **Added Accept header** - ensure JSON response

---

## Test the Fix

### Step 1: Restart the App
```bash
# Stop the server (Ctrl+C)
npm start
```

### Step 2: Try Payment Again
1. Open app
2. Go to a listing
3. Book it
4. Click "Pay Now"
5. Select MTN Money
6. Enter phone number
7. Click "Pay K250 Now"

### Step 3: Check Console Logs

You should see detailed logs:
```
=== Lenco Payment Initiation ===
API URL: https://api.lenco.co/v2/
Endpoint: https://api.lenco.co/v2/payment/initialize
Payment Method: mtn_money
Amount: 250
Phone: 0766782653
Request body: {
  "amount": 25000,
  "currency": "ZMW",
  "reference": "UNIHOUSE-...",
  "email": "...",
  "phone": "0766782653",
  "name": "...",
  "payment_method": "mtn_money"
}
```

---

## If Still Getting 405 Error

The Lenco API might have changed. Here are alternative solutions:

### Option 1: Contact Lenco Support
Ask them for:
- Current API endpoint for mobile money payments
- Request body format
- Required headers
- Example cURL request

### Option 2: Use Test/Sandbox Mode
Check if Lenco has a sandbox environment:
```
Sandbox URL: https://sandbox.lenco.co/v2/
```

### Option 3: Alternative Payment Gateway
Consider using:
- **Flutterwave** - Popular in Africa
- **Paystack** - Supports mobile money
- **DPO PayGate** - Zambian payment gateway

---

## Debug Information

The updated service now logs:
- ✅ Full request URL
- ✅ Request method (POST)
- ✅ Request headers
- ✅ Request body
- ✅ Response status
- ✅ Response data
- ✅ Error details

Check your console for these logs when payment fails.

---

## Possible Issues

### 1. Wrong API Endpoint
**Current:** `https://api.lenco.co/v2/payment/initialize`
**Try:** 
- `https://api.lenco.co/v2/payments/initialize`
- `https://api.lenco.co/v2/mobile-money/initialize`
- `https://api.lenco.co/api/v2/payment/initialize`

### 2. Wrong API Credentials
Verify in `.env`:
```
LENCO_PUBLIC_KEY=pub-a7d60f0f64c9dcf084e0f25045e25280e4ed9d086dae44df
LENCO_SERVICE_KEY=e42513637f7ce227badd2bca1b8b9a01a1a3a54f0652a43f20dd83fe92f9e317
```

### 3. API Version Changed
Lenco might have updated their API. Check their documentation.

### 4. Country/Region Restrictions
Lenco might not support Zambia mobile money yet.

---

## Alternative: Mock Payment for Testing

If you need to test the app flow without actual payment:

```typescript
// In lencoService.ts - TEMPORARY FOR TESTING ONLY
async initiatePayment(paymentData: PaymentRequest): Promise<PaymentResponse> {
  // MOCK RESPONSE - Remove this in production!
  console.log('USING MOCK PAYMENT - FOR TESTING ONLY');
  return {
    success: true,
    reference: paymentData.reference,
    payment_url: 'https://mock-payment.com',
    authorization_code: 'MOCK-AUTH-CODE',
    transaction_id: 'MOCK-TXN-' + Date.now(),
    message: 'Mock payment initialized',
  };
}
```

---

## Next Steps

1. **Restart app** and try payment
2. **Check console logs** for detailed error info
3. **Contact Lenco support** if still failing
4. **Consider alternative payment gateway** if Lenco doesn't support your region

---

## Console Commands

```bash
# Restart app
npm start

# Clear cache and restart
npx expo start --clear

# View logs
# Check terminal for detailed payment logs
```

---

**The service has been updated with better error handling. Restart the app and check the console logs for detailed information about what's failing.**
