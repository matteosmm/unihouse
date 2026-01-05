# UniHouse - Quick Start Guide

## 🚀 Get Started in 5 Minutes

### Step 1: Install Dependencies
```bash
cd c:\Users\matth\Unihouse\unihouse
npm install --legacy-peer-deps
```

### Step 2: Set Up Supabase

1. **Create Supabase Project**
   - Go to https://supabase.com
   - Click "New Project"
   - Fill in project details
   - Wait for project to be ready

2. **Get Your Credentials**
   - Go to Project Settings > API
   - Copy your `Project URL`
   - Copy your `anon/public` key

3. **Update Config File**
   Open `src/config/supabase.ts` and replace:
   ```typescript
   const supabaseUrl = 'YOUR_SUPABASE_URL';
   const supabaseAnonKey = 'YOUR_SUPABASE_ANON_KEY';
   ```

4. **Set Up Database**
   - Go to SQL Editor in Supabase
   - Open `SUPABASE_SETUP.md`
   - Copy and run each SQL script in order:
     1. Users table
     2. Listings table
     3. Marketplace items table
     4. Bookings table
     5. Storage buckets (optional for now)

### Step 3: Run the App

```bash
npm start
```

Then:
- Press `a` for Android emulator
- Press `i` for iOS simulator
- Scan QR code with Expo Go app on your phone

### Step 4: Test the App

1. **Create an Account**
   - Tap "Sign Up"
   - Fill in your details
   - Choose "Student" or "Admin"
   - Select your university (CBU or Northrise)

2. **As a Student**
   - Browse accommodation listings
   - Explore the marketplace
   - View your profile

3. **As an Admin**
   - Access the analytics dashboard
   - Add new listings
   - Manage properties

## 🎯 Key Features to Test

### Student Features
- ✅ Browse listings by category
- ✅ Filter by property type
- ✅ View marketplace items
- ✅ Check profile settings

### Admin Features
- ✅ View analytics dashboard
- ✅ Add accommodation listings
- ✅ Upload multiple images
- ✅ Set pricing and details

## 🐛 Troubleshooting

### Issue: Dependencies won't install
**Solution**: Use `--legacy-peer-deps` flag
```bash
npm install --legacy-peer-deps
```

### Issue: Can't connect to Supabase
**Solution**: 
1. Check your internet connection
2. Verify credentials in `src/config/supabase.ts`
3. Ensure database tables are created

### Issue: App won't start
**Solution**:
```bash
# Clear cache and restart
npm start -- --clear
```

### Issue: Images not showing
**Solution**: 
- Currently using placeholder images
- To use real images, implement Supabase Storage upload
- Check `SUPABASE_SETUP.md` for storage bucket setup

## 📱 Testing on Physical Device

1. Install Expo Go from:
   - iOS: App Store
   - Android: Google Play Store

2. Make sure your phone and computer are on the same WiFi

3. Scan the QR code from the terminal

## 🎨 Customization

### Change Primary Color
Edit `src/theme/colors.ts`:
```typescript
primary: '#FF385C', // Change this hex code
```

### Modify Universities
Edit `src/types/index.ts` and update university options

### Add More Categories
Edit category arrays in:
- `src/screens/student/HomeScreen.tsx`
- `src/screens/student/ListingsScreen.tsx`

## 📚 Next Steps

1. ✅ Complete Supabase setup
2. ✅ Test authentication flow
3. ✅ Add sample listings (as admin)
4. ✅ Test booking flow
5. ⬜ Implement image upload to Supabase Storage
6. ⬜ Add push notifications
7. ⬜ Implement payment integration

## 🆘 Need Help?

- Check `README.md` for detailed documentation
- Review `SUPABASE_SETUP.md` for database issues
- Open an issue on GitHub
- Contact: support@unihouse.com

## 🎉 You're Ready!

Your UniHouse app is now set up and ready to use. Start by creating test accounts and exploring the features!
