# 🔧 Sign Up Not Working - Troubleshooting

## 📋 **Step-by-Step Diagnosis**

### **Step 1: Verify Database Setup**

Run this in Supabase SQL Editor:

```sql
-- Copy from: VERIFY_SETUP.sql
-- Or paste this:

SELECT 
    'Tables' as check_type,
    COUNT(*) as count
FROM information_schema.tables 
WHERE table_schema = 'public';

-- Should return: count = 10
```

**Expected Result:** count = 10

If less than 10:
- ❌ Database setup didn't complete
- ✅ Run `00_COMPLETE_SETUP_CLEAN.sql` again

---

### **Step 2: Check Users Table Specifically**

```sql
-- Check if users table exists
SELECT EXISTS (
    SELECT FROM information_schema.tables 
    WHERE table_schema = 'public' 
    AND table_name = 'users'
);

-- Should return: true
```

**If false:**
- The users table wasn't created
- Run the setup script again

---

### **Step 3: Check RLS Policies**

```sql
-- Check users table policies
SELECT policyname 
FROM pg_policies 
WHERE tablename = 'users' 
AND schemaname = 'public';

-- Should return 3 policies:
-- 1. Anyone can view user profiles
-- 2. Users can update own profile
-- 3. Users can insert own profile
```

**If no policies:**
- RLS policies weren't created
- Run the setup script again

---

### **Step 4: Test Database Connection**

In your app, check the error message. Common errors:

#### **Error: "Database error saving new user"**
**Cause:** Users table doesn't exist or RLS blocking insert

**Solution:**
```sql
-- Run this to check:
SELECT * FROM public.users LIMIT 1;

-- If error "relation does not exist":
-- Run 00_COMPLETE_SETUP_CLEAN.sql
```

#### **Error: "User already exists"**
**Cause:** Email already registered

**Solution:**
- Use a different email
- Or delete the user:
```sql
-- In Supabase Dashboard → Authentication → Users
-- Find and delete the user
```

#### **Error: "Invalid credentials"**
**Cause:** Supabase Auth issue

**Solution:**
- Check Supabase project is active
- Check internet connection
- Verify credentials in `src/config/supabase.ts`

---

### **Step 5: Check App Logs**

Look at your Expo terminal for errors. Common issues:

#### **Network Error**
```
Error: Network request failed
```
**Solution:**
- Check internet connection
- Verify Supabase URL is correct
- Check Supabase project is active

#### **Supabase Error**
```
Error: Invalid API key
```
**Solution:**
- Check `src/config/supabase.ts` has correct anon key
- Verify project URL matches

---

## 🔍 **Quick Checks**

### **1. Verify Supabase Credentials**

Check `src/config/supabase.ts`:
```typescript
const supabaseUrl = 'https://zyfingxkfudtltmdljgb.supabase.co'
const supabaseAnonKey = 'eyJ...' // Should be a long JWT token
```

### **2. Check Supabase Project Status**

Go to: https://supabase.com/dashboard
- Is your project active?
- Is it paused?
- Any alerts?

### **3. Check Database Tables**

In Supabase Dashboard:
- Click "Table Editor"
- Should see 10 tables
- Click "users" table
- Should have columns: id, email, full_name, role, etc.

---

## 🚀 **Most Common Fix**

**90% of the time, the issue is:**

### **The setup script didn't complete successfully**

**Solution:**

1. **Go to Supabase Dashboard**
   - https://supabase.com/dashboard
   - Select your project

2. **Open SQL Editor**
   - Click "SQL Editor"
   - Click "New Query"

3. **Run Verification Script**
   ```sql
   -- Copy from VERIFY_SETUP.sql
   SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';
   ```

4. **If count < 10:**
   - Run `00_COMPLETE_SETUP_CLEAN.sql` again
   - Wait for completion
   - Check for success message

5. **Try signing up again**

---

## 📱 **Test Sign Up Again**

After running the setup:

1. **Open your app**
2. **Click "Sign Up"**
3. **Fill in details:**
   - Full Name: Test User
   - Email: test@example.com (use a NEW email)
   - University: CBU
   - Role: Student
   - Password: TestPass123

4. **Click "Sign Up"**

---

## ✅ **Expected Behavior**

**When working correctly:**
1. Click "Sign Up"
2. Loading indicator shows
3. Success message appears
4. Redirects to home screen
5. User is logged in

**When NOT working:**
1. Click "Sign Up"
2. Error alert appears
3. Shows error message

---

## 🐛 **Debug Steps**

### **Step 1: Check Supabase Logs**

In Supabase Dashboard:
1. Click "Logs" in sidebar
2. Click "API Logs"
3. Try signing up
4. Check for errors in logs

### **Step 2: Check Auth Users**

In Supabase Dashboard:
1. Click "Authentication" in sidebar
2. Click "Users"
3. Check if user was created
4. If yes but app shows error: Profile creation failed

### **Step 3: Manual Profile Creation Test**

Run this in SQL Editor:
```sql
-- First, create a test auth user in Authentication → Users
-- Then get their UUID and run:

INSERT INTO public.users (id, email, full_name, role, university)
VALUES (
  'USER_UUID_HERE',
  'test@example.com',
  'Test User',
  'student',
  'CBU'
);

-- If this works: App code issue
-- If this fails: Database setup issue
```

---

## 🎯 **Quick Fix Checklist**

- [ ] Ran `00_COMPLETE_SETUP_CLEAN.sql` in Supabase
- [ ] Saw success message after running script
- [ ] Verified 10 tables exist in Table Editor
- [ ] Verified users table has correct columns
- [ ] Checked Supabase project is active
- [ ] Verified internet connection
- [ ] Tried with a NEW email address
- [ ] Checked app terminal for errors
- [ ] Checked Supabase logs for errors

---

## 📞 **Still Not Working?**

### **Provide This Information:**

1. **Error message** (exact text or screenshot)
2. **Supabase logs** (from API Logs)
3. **App terminal output** (any errors)
4. **Verification query result:**
   ```sql
   SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';
   ```
5. **Users table check:**
   ```sql
   SELECT * FROM public.users LIMIT 1;
   ```

---

## 🔄 **Nuclear Option (Start Fresh)**

If nothing works, reset everything:

### **1. Drop All Tables**
```sql
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO postgres;
GRANT ALL ON SCHEMA public TO public;
```

### **2. Run Setup Script**
- Run `00_COMPLETE_SETUP_CLEAN.sql`
- Wait for completion

### **3. Test Again**
- Try signing up with new email

---

## ✨ **Most Likely Issue**

**The users table doesn't exist yet.**

**Quick Test:**
```sql
SELECT * FROM public.users;
```

**If error "relation does not exist":**
- Run `00_COMPLETE_SETUP_CLEAN.sql`
- Wait for completion
- Try again

**That's the fix 90% of the time!** 🚀
