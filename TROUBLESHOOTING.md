# 🔧 UniHouse Troubleshooting Guide

## 🐛 Common Issues & Solutions

---

## ❌ Database Errors

### Error: Foreign Key Constraint Violation
```
ERROR: insert or update on table "listings" violates foreign key constraint
Key (owner_id)=(00000000-0000-0000-0000-000000000000) is not present in table "users"
```

**Cause:** Trying to run `07_seed_data.sql` which uses fake UUIDs

**Solution:**
1. ❌ **DON'T run** `07_seed_data.sql`
2. ✅ **DO run** `07_seed_data_SAFE.sql` instead
3. Create users through the app, not SQL
4. Add listings through the app interface

---

### Error: Table Already Exists
```
ERROR: relation "users" already exists
```

**Cause:** Trying to run table creation script twice

**Solution:**
```sql
-- Drop all tables and start fresh (⚠️ This deletes all data!)
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO postgres;
GRANT ALL ON SCHEMA public TO public;

-- Then run scripts 01-07 again
```

---

### Error: RLS Policy Blocks Query
```
ERROR: new row violates row-level security policy
```

**Cause:** Row Level Security is blocking your query

**Solution:**
1. Ensure you're authenticated in the app
2. Check that `auth.uid()` matches the user ID
3. Verify the user has the correct role (student/admin)
4. For testing, you can temporarily disable RLS:
```sql
-- ⚠️ Only for testing! Re-enable for production
ALTER TABLE listings DISABLE ROW LEVEL SECURITY;
```

---

## 📱 App Errors

### Error: Cannot Find Module
```
Cannot find module '@react-native-picker/picker'
```

**Solution:**
```bash
npm install @react-native-picker/picker --legacy-peer-deps
```

---

### Error: Supabase Connection Failed
```
Error: Invalid Supabase URL or Key
```

**Solution:**
1. Check `src/config/supabase.ts` has correct credentials
2. Verify URL: `https://zyfingxkfudtltmdljgb.supabase.co`
3. Check your internet connection
4. Verify Supabase project is active

---

### Error: Authentication Failed
```
Error: Invalid login credentials
```

**Solution:**
1. Ensure user exists in Supabase Auth
2. Check email/password are correct
3. Verify user profile exists in `users` table
4. Check Supabase Auth logs in dashboard

---

### Error: Image Upload Failed
```
Error: Storage bucket not found
```

**Solution:**
1. Verify storage buckets were created (run script 06)
2. Check bucket names match: `listings`, `marketplace`, `avatars`, `reviews`, `chat`
3. Verify storage policies are set
4. Check file size is within limits

---

## 🔄 Real-time Issues

### Issue: Real-time Updates Not Working

**Solution:**
1. Verify script 05 ran successfully
2. Check tables are added to replication:
```sql
-- Check replication status
SELECT schemaname, tablename 
FROM pg_publication_tables 
WHERE pubname = 'supabase_realtime';
```
3. Ensure real-time is enabled in Supabase Dashboard
4. Check subscription code in app

---

### Issue: Typing Indicators Not Showing

**Solution:**
1. Verify `typing_indicators` table exists
2. Check real-time subscription is active
3. Ensure cleanup function is running
4. Check network connection

---

## 📦 Installation Issues

### Error: npm install fails
```
npm ERR! ERESOLVE unable to resolve dependency tree
```

**Solution:**
```bash
# Use legacy peer deps flag
npm install --legacy-peer-deps

# Or clear cache first
npm cache clean --force
npm install --legacy-peer-deps
```

---

### Error: Expo won't start
```
Error: Metro bundler failed to start
```

**Solution:**
```bash
# Clear cache and restart
npm start -- --clear

# Or reset everything
rm -rf node_modules
npm install --legacy-peer-deps
npm start
```

---

## 🎨 UI Issues

### Issue: Images Not Loading

**Possible Causes & Solutions:**

1. **Placeholder URLs**
   - Currently using placeholder images
   - Implement actual Supabase Storage upload

2. **Network Issue**
   - Check internet connection
   - Verify image URLs are accessible

3. **Storage Not Configured**
   - Run script 06 to create buckets
   - Verify storage policies

---

### Issue: Navigation Not Working

**Solution:**
1. Check `RootNavigator.tsx` is properly configured
2. Verify user role is set correctly
3. Check navigation imports
4. Restart the app

---

## 🔐 Authentication Issues

### Issue: Can't Create Account

**Checklist:**
- [ ] Email is valid format
- [ ] Password meets requirements (6+ characters)
- [ ] University is selected
- [ ] Role is selected
- [ ] Supabase Auth is enabled
- [ ] Check Supabase Auth logs

---

### Issue: Auto-login Not Working

**Solution:**
1. Check AsyncStorage is working
2. Verify session persistence is enabled in config
3. Clear app data and try again:
```typescript
// In app, add this temporarily
await AsyncStorage.clear();
```

---

## 📊 Analytics Issues

### Issue: Dashboard Shows Zero Data

**Solution:**
1. Run `07_seed_data_SAFE.sql` for sample analytics
2. Create some listings and bookings
3. Check analytics functions:
```sql
SELECT * FROM public.get_admin_analytics();
```
4. Verify user has admin role

---

## 🔍 Debugging Tips

### Enable Detailed Logging

```typescript
// Add to src/config/supabase.ts
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
  // Add this for debugging
  global: {
    headers: {
      'x-my-custom-header': 'debug-mode',
    },
  },
});

// Log all queries
supabase.from('listings').select('*').then(console.log);
```

---

### Check Supabase Logs

1. Go to Supabase Dashboard
2. Click on your project
3. Go to "Logs" section
4. Filter by:
   - API logs
   - Auth logs
   - Database logs
   - Storage logs

---

### Test Database Connection

```typescript
// Add this to test connection
const testConnection = async () => {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('count')
      .single();
    
    if (error) {
      console.error('Connection failed:', error);
    } else {
      console.log('✅ Connected to Supabase!');
    }
  } catch (err) {
    console.error('❌ Connection error:', err);
  }
};
```

---

## 🚨 Emergency Fixes

### Reset Everything

If nothing works, start fresh:

```bash
# 1. Delete node_modules
rm -rf node_modules
rm package-lock.json

# 2. Reinstall
npm install --legacy-peer-deps

# 3. Clear Expo cache
npm start -- --clear

# 4. In Supabase, drop and recreate schema
# (Run in SQL Editor)
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO postgres;
GRANT ALL ON SCHEMA public TO public;

# 5. Run all SQL scripts again (01-07_SAFE)
```

---

## 📞 Getting Help

### Before Asking for Help

Provide this information:
1. Error message (full text)
2. Which script/file caused the error
3. What you were trying to do
4. Steps to reproduce
5. Screenshots if applicable

### Check These Resources

- `README.md` - Main documentation
- `SUPABASE_INTEGRATED.md` - Integration guide
- `QUICK_REFERENCE.md` - Quick commands
- `/supabase/SETUP_INSTRUCTIONS.md` - Setup guide
- Supabase Dashboard logs

### Useful Commands

```bash
# Check app status
npm start

# Check dependencies
npm list

# Check Expo version
expo --version

# Check Node version
node --version

# Check npm version
npm --version
```

---

## ✅ Verification Checklist

Run through this checklist to verify everything is working:

### Database
- [ ] All 10 tables exist
- [ ] RLS is enabled on all tables
- [ ] Functions are created
- [ ] Triggers are active
- [ ] Real-time is enabled
- [ ] Storage buckets exist

### App
- [ ] Dependencies installed
- [ ] App starts without errors
- [ ] Can navigate between screens
- [ ] Supabase connection works

### Authentication
- [ ] Can create student account
- [ ] Can create admin account
- [ ] Can login
- [ ] Can logout
- [ ] Session persists

### Features
- [ ] Admin can add listings
- [ ] Student can view listings
- [ ] Filters work
- [ ] Real-time updates work
- [ ] Profile screen loads

---

## 🎯 Still Having Issues?

1. **Check Supabase Status**: https://status.supabase.com
2. **Review Error Logs**: Supabase Dashboard → Logs
3. **Test Connection**: Use test queries above
4. **Start Fresh**: Follow "Reset Everything" steps
5. **Check Documentation**: Review all MD files

---

**Remember:** Most issues are caused by:
1. Running scripts out of order
2. Using wrong seed data file
3. Missing dependencies
4. Incorrect credentials
5. RLS blocking queries

**Always check these first!** ✨
