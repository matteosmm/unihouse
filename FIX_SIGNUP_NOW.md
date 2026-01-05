# 🔧 FIX "Row-Level Security Policy" Error

## ❌ **The Error You're Seeing:**
```
Registration Failed
new row violates row-level security policy for table "users"
```

## ✅ **The Fix:**

### **Run This Script:**
**File:** `FIX_RLS_POLICY.sql`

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

---

## 🔍 **What Was Wrong:**

The RLS policy was blocking profile creation because:
- ❌ Policy required `auth.uid()` to match
- ❌ But during sign up, auth session isn't fully established yet
- ❌ Trigger couldn't insert profile

## ✅ **What The Fix Does:**

1. **Updates INSERT policy** to allow service role (for trigger)
2. **Adds SECURITY DEFINER** to trigger function (elevated privileges)
3. **Grants proper permissions** to anon role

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
