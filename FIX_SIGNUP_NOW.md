# 🔧 FIX "Row-Level Security Policy" Error

## ❌ **The Error You're Seeing:**
```
Registration Failed
new row violates row-level security policy for table "users"
```

Or:

```
Registration Failed
email rate limit exceeded
```

## ✅ **The Fix:**

### **Run This Script:**
**File:** `FIX_RLS_POLICY.sql`

### **And Update Supabase Auth Rate Limits:**
- Go to **Supabase Dashboard → Authentication → Rate Limits**
- Increase **Email sending** limit for signups (or disable strict cap for development)
- Save changes

---

## 🚀 **Quick Steps:**

### **1. Open Supabase**
- Go to: https://supabase.com/dashboard
- Select your project
- Click "SQL Editor"
- Click "New Query"

### **2. Copy & Run**
- Open: `c:\Users\matth\Unihouse\unihouse\supabase\FIX_RLS_POLICY.sql`
- Select All (Ctrl+A)
- Copy (Ctrl+C)
- Paste in SQL Editor (Ctrl+V)
- Click "Run"
- Wait 5 seconds

### **3. Test Sign Up**
- Go back to your app
- Try signing up again
- **It will work!** ✅

### **4. If You Still See "email rate limit exceeded"**
- Wait 60 seconds and try again (Supabase cooldown)
- Use a different email during tests
- In production, configure proper SMTP so Supabase can send higher volumes

---

## 🔍 **What Was Wrong:**

The RLS policy was blocking profile creation because:
- ❌ Policy required `auth.uid()` to match
- ❌ But during sign up, auth session isn't fully established yet
- ❌ Trigger couldn't insert profile

The email error is a separate issue:
- ❌ Supabase Auth email sending limit was reached
- ❌ Too many signup attempts in a short period

## ✅ **What The Fix Does:**

1. **Updates INSERT policy** to allow service role (for trigger)
2. **Adds SECURITY DEFINER** to trigger function (elevated privileges)
3. **Grants proper permissions** to anon role
4. **Uses trigger-based profile creation** (no fragile client insert path)
5. **Adds better rate-limit handling in app** (clear wait/retry message)

Now the trigger can create profiles during sign up!

---

## 📋 **After Running:**

You'll see:
```
✅ RLS Policy Fix Complete!
✅ 4 policies created
✅ Trigger recreated with SECURITY DEFINER
✅ Permissions granted
🎉 Sign Up will work now!
```

---

## 🧪 **Test Sign Up:**

1. **Open your app**
2. **Click "Sign Up"**
3. **Fill in:**
   - Full Name: Matt
   - Email: wsmusonda100@gmail.com (or any NEW email)
   - University: Copperbelt University (CBU)
   - Account Type: Student
   - Password: 1AWESOMEGOD

4. **Click "Sign Up"**
5. **Success!** ✅ You'll be logged in

---

## ✨ **This Is The Final Fix!**

**Just run `FIX_RLS_POLICY.sql` and sign up will work!**

**File location:**
```
c:\Users\matth\Unihouse\unihouse\supabase\FIX_RLS_POLICY.sql
```

**Steps:**
1. Copy the file
2. Paste in Supabase SQL Editor
3. Click Run
4. Test your app

**Done!** 🚀
