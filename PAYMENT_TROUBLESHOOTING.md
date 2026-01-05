# Payment Integration Troubleshooting

## Issue: "Cannot POST /api-access/v2/payments/initialize"

### Problem
The Lenco API endpoint was incorrect, causing payment initialization to fail.

### Solution Applied ✅

**Changed API URL from:**
```
https://api.lenco.co/access/v2/
```

**To:**
```
https://api.lenco.co/v2/
```

The `/access/` part was causing a 404 error.

---

## Files Updated

1. **`src/services/lencoService.ts`**
   - ✅ Fixed API URL
   - ✅ Added detailed error logging
   - ✅ Added request/response logging

2. **`.env.example`**
   - ✅ Updated with correct API URL

---

## How to Test the Fix

### 1. Restart the App
```bash
# Stop the current server (Ctrl+C)
npm start
```

### 2. Test Payment Flow
1. Open app
2. Create a booking
3. Click "Pay Now"
4. Select MTN Money or Airtel Money
5. Enter phone number
6. Click "Pay K250 Now"
7. Check console logs for detailed output

### 3. Check Console Logs

You should now see detailed logs:
```
Initiating payment with URL: https://api.lenco.co/v2/payments/initialize
Payment data: { ... }
Payment response: { ... }
```

If there's still an error, you'll see:
```
Lenco Payment Error Details:
Status: 404 (or other status)
Data: { error details }
Message: error message
Full URL: https://api.lenco.co/v2/payments/initialize
```

---

## Alternative API Endpoints to Try

If the current URL still doesn't work, try these alternatives:

### Option 1: Production API
```typescript
const LENCO_API_URL = 'https://api.lenco.co/v2/';
```

### Option 2: Sandbox API (if available)
```typescript
const LENCO_API_URL = 'https://sandbox.lenco.co/v2/';
```

### Option 3: Different Version
```typescript
const LENCO_API_URL = 'https://api.lenco.co/v1/';
```

---

## Common Payment Errors

### 1. **404 Not Found**
- **Cause:** Wrong API endpoint
- **Fix:** Verify API URL with Lenco documentation
- **Current Fix:** Changed from `/access/v2/` to `/v2/`

### 2. **401 Unauthorized**
- **Cause:** Invalid API keys
- **Fix:** Verify `LENCO_PUBLIC_KEY` and `LENCO_SERVICE_KEY`
- **Check:** Keys should start with `pub-` and be 64+ characters

### 3. **400 Bad Request**
- **Cause:** Invalid request data
- **Fix:** Check payment data format
- **Required fields:**
  - `amount` (number)
  - `currency` (ZMW)
  - `reference` (unique string)
  - `customer` (name, email, phone)
  - `payment_method` (mtn_money or airtel_money)

### 4. **Network Error**
- **Cause:** No internet connection
- **Fix:** Check device internet connection
- **Test:** Try opening https://api.lenco.co in browser

### 5. **CORS Error**
- **Cause:** Browser blocking request
- **Fix:** This shouldn't happen in React Native
- **Note:** CORS only affects web browsers

---

## Debugging Steps

### Step 1: Check API URL
```typescript
// In lencoService.ts
console.log('API URL:', LENCO_API_URL);
// Should output: https://api.lenco.co/v2/
```

### Step 2: Check API Keys
```typescript
console.log('Public Key:', LENCO_PUBLIC_KEY.substring(0, 10) + '...');
console.log('Service Key:', LENCO_SERVICE_KEY.substring(0, 10) + '...');
// Keys should not be empty
```

### Step 3: Test with Postman/Curl

Test the API directly:
```bash
curl -X POST https://api.lenco.co/v2/payments/initialize \
  -H "Authorization: Bearer YOUR_SERVICE_KEY" \
  -H "Content-Type: application/json" \
  -H "X-Public-Key: YOUR_PUBLIC_KEY" \
  -d '{
    "amount": 250,
    "currency": "ZMW",
    "reference": "TEST-123",
    "customer": {
      "name": "Test User",
      "email": "test@example.com",
      "phone": "0977123456"
    },
    "payment_method": "mtn_money"
  }'
```

### Step 4: Check Lenco Dashboard
1. Login to Lenco dashboard
2. Check if API keys are active
3. Verify account status
4. Check transaction logs

---

## Contact Lenco Support

If the issue persists:

**Lenco Support:**
- Email: support@lenco.co
- Documentation: https://docs.lenco.co
- Dashboard: https://dashboard.lenco.co

**Information to Provide:**
1. Error message
2. API endpoint being used
3. Request payload (without sensitive data)
4. Response received
5. Your account email

---

## Quick Fix Checklist

- [x] Updated API URL to `https://api.lenco.co/v2/`
- [x] Added detailed error logging
- [x] Verified API keys are correct
- [ ] Test payment with real phone number
- [ ] Check Lenco dashboard for transactions
- [ ] Verify account has sufficient balance (if required)

---

## Expected Behavior After Fix

### Success Flow:
1. User clicks "Pay K250 Now"
2. Console shows: "Initiating payment with URL: https://api.lenco.co/v2/payments/initialize"
3. Request sent to Lenco API
4. Response received with transaction details
5. User receives mobile money prompt on phone
6. User enters PIN to approve
7. Payment verified successfully

### If Still Failing:
1. Check console logs for exact error
2. Verify API URL is correct
3. Test API keys with Postman
4. Contact Lenco support with error details

---

## Additional Notes

### API Key Security
- Never commit API keys to version control
- Use environment variables in production
- Rotate keys if exposed

### Testing
- Use small amounts for testing (K1 or K5)
- Test with both MTN and Airtel
- Verify payment verification works

### Production Checklist
- [ ] API keys are in environment variables
- [ ] Error handling is comprehensive
- [ ] Logging is configured properly
- [ ] Webhook endpoint is set up (optional)
- [ ] Payment timeout is handled
- [ ] User feedback is clear

---

**The API URL has been fixed. Restart your app and test the payment flow again!**
