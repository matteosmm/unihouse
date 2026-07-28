# ⚡ Quick Fix - Foreign Key Error

## 🎯 The Problem
You got this error:
```
ERROR: insert or update on table "listings" violates foreign key constraint
```

## ✅ The Solution (30 seconds)

### Step 1: Use the Correct File
❌ **DON'T use:** `07_seed_data.sql`  
✅ **DO use:** `07_seed_data_SAFE.sql`

### Step 2: Run the Safe Script
```sql
-- In Supabase SQL Editor, run:
-- File: 07_seed_data_SAFE.sql
```

### Step 3: Add Data Through the App
1. Start app: `npm start`
2. Sign up as Admin
3. Use "Add Listing" screen
4. Done! ✨

---

## 📝 Why?
- Original script uses fake UUIDs
- Safe script only has analytics (no users needed)
- App creates real users with real UUIDs
- No more errors!

---

## 🚀 That's It!
Your database is fine. Just use the app to add data instead of SQL.

**See `ERROR_FIXED.md` for full details.**
