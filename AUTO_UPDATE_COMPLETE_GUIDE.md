# UniHouse Auto-Update System - Complete Guide

## Overview

The UniHouse app now has a complete over-the-air (OTA) update system that allows you to push new features and fixes to all users instantly without requiring App Store/Play Store submissions.

**How it works:**
1. You make code changes
2. You run a deployment script to publish the update
3. Users see an "Update Available" banner when they open the app
4. They tap "Update Now" to download and restart with the new version
5. The app reloads automatically with the new features

---

## ✅ What's Already Set Up

### 1. **EAS Updates Configuration** (in `app.json`)
```json
{
  "updates": {
    "url": "https://u.expo.dev/97c89677-ba13-4fba-a1af-f305d5b72032"
  },
  "runtimeVersion": {
    "policy": "appVersion"
  }
}
```

### 2. **Build Channels** (in `eas.json`)
- **preview** - For testing updates on preview builds
- **production** - For all production users
- **development** - For development builds

### 3. **Update Banner Component** (`src/components/UpdateBanner.tsx`)
- Checks for updates when app opens
- Shows notification banner at top
- User can tap "Update Now" to download and restart
- Updates checked every 30 minutes while app is open
- Works in production builds (not in development)

### 4. **App Integration** (`App.tsx`)
- UpdateBanner is rendered on every screen
- Displays above all other content
- Non-intrusive dismissible banner

---

## 🚀 How to Deploy an Update

### Option 1: Windows (Using Batch Script)

```bash
# 1. Make your code changes
# 2. Test in development/emulator
# 3. Run the deployment script
cd c:\Users\Laptop\Desktop\unihouse
DEPLOY_UPDATE.bat

# Choose your channel:
# 1 = Preview (testing)
# 2 = Production (all users)
# 3 = Development (dev builds)

# Wait for "Update Published Successfully!" message
```

### Option 2: Mac/Linux (Using Bash Script)

```bash
# 1. Make your code changes
# 2. Test in development/emulator
# 3. Run the deployment script
cd ~/path/to/unihouse
chmod +x deploy-update.sh
./deploy-update.sh

# Choose your channel (1, 2, or 3)
# Wait for success message
```

### Option 3: Manual Command Line

```bash
# Deploy to preview channel
eas update --channel preview

# Deploy to production channel
eas update --channel production

# Deploy to development channel
eas update --channel development
```

---

## 📱 User Experience Flow

### When User Opens App:

1. **App launches** → UpdateBanner component mounts
2. **Check runs** → Looks for updates on EAS servers
3. **Update available?**
   - ✅ YES → Blue banner appears at top: "✨ Update Available"
   - ❌ NO → App continues normally, no banner shown

### When User Taps "Update Now":

1. Banner shows loading spinner
2. **Download** → Fetches new code from EAS servers (~1-5 MB typically)
3. **Reload** → App automatically reloads with new code
4. User sees splash screen briefly
5. **App restarts** with new features

### When User Taps "X" (Dismiss):

1. Banner slides away
2. Checked again in 30 minutes
3. Or when user restarts the app

---

## 🔧 Build Channels Explained

### **Preview Channel**
- **Who uses it**: QA testers, internal testing
- **How to use**: 
  ```bash
  eas build --platform android --profile preview
  eas update --channel preview
  ```
- **Best for**: Testing updates before pushing to production

### **Production Channel**
- **Who uses it**: All public users
- **How to use**:
  ```bash
  eas update --channel production
  ```
- **Important**: Only push here after testing on preview!

### **Development Channel**
- **Who uses it**: Local development builds
- **How to use**:
  ```bash
  eas update --channel development
  ```
- **Note**: Won't show updates in dev (checked via `__DEV__` flag)

---

## 🔄 Complete Update Workflow

### Step 1: Make Your Changes
```bash
# Edit files as needed
# Example: Add new feature to HomeScreen.tsx
```

### Step 2: Test Locally
```bash
npm start
# Test in Expo Go or development build
```

### Step 3: Build Preview APK (First Time Only)
```bash
# Do this once to create an apk for preview testing
eas build --platform android --profile preview
# Install the APK on your test device
```

### Step 4: Publish Update to Preview Channel
```bash
# Push update code to preview channel
eas update --channel preview

# Users on preview builds will see update banner on next app open
```

### Step 5: Test on Real Device
```bash
# Install preview APK on your test device
# Open the app
# Should see blue "Update Available" banner
# Tap "Update Now"
# App downloads update and reloads
```

### Step 6: Deploy to Production
```bash
# Once satisfied, push to production
eas update --channel production

# All production users will see update next time they open app
```

---

## 📊 What Can Be Updated

### ✅ JavaScript/TypeScript Code
- Screen components
- Navigation logic
- Styling
- Business logic
- API calls

### ❌ Cannot Be Updated (Requires Native Build)
- Native code changes
- Permission changes
- Firebase configuration
- Android manifest changes
- Dependencies requiring native compilation

**How to know if you need a full build:**
- If you added/removed npm packages → Full build required
- If you changed `app.json` android/ios sections → Full build required
- If you only changed `.tsx`, `.ts`, `.js` files → Update is fine!

---

## 🎯 Typical Workflow Examples

### Example 1: Bug Fix in Chat Screen

```
1. Fix bug in src/screens/student/ChatScreen.tsx
2. Run: npm start
3. Test fix locally
4. Run: eas update --channel preview
5. Testers open app → See update banner
6. Tap Update → Bug fix applied instantly
7. Run: eas update --channel production
8. All users get the fix when they open app next
```

### Example 2: UI Improvement in HomeScreen

```
1. Change styling in src/screens/student/HomeScreen.tsx
2. Add new animation or visual enhancement
3. Run: npm start
4. Test visually
5. Run: eas update --channel production
6. Users see updated UI next time they open app
```

### Example 3: New Feature Requires Native Changes

```
1. Want to add new permission (e.g., LOCATION)
2. Update app.json with new permission
3. Run: eas build --platform android --profile production
   ⚠️ CANNOT use `eas update` - must do full build!
4. Build completes, users download new version from Play Store
```

---

## 🔐 Security Considerations

### Updates Are Signed
- Each update is cryptographically signed
- Only your app receives updates for your project ID
- Cannot push malicious updates

### Rollback
If you accidentally deploy a bad update:
```bash
# Deploy a previous working version
git checkout <previous-commit>
eas update --channel production
```

---

## 📝 Checking Update Status

### View Published Updates
```bash
# List all updates for a channel
eas update list --channel production

# See details of a specific update
eas update view <update-id>
```

### View in Dashboard
1. Go to https://expo.dev/
2. Sign in to your account
3. Click "unihouse" project
4. Go to "Updates" tab
5. See all published updates and channels

---

## 🚨 Troubleshooting

### Update Banner Not Showing

1. **Make sure you're on a production build**
   - The banner only shows in production/preview builds
   - Doesn't show in Expo Go or dev builds
   - Check with: `eas build --platform android --profile preview`

2. **Check that update was published**
   ```bash
   eas update list --channel production
   ```

3. **App cache might be blocking it**
   - Uninstall and reinstall the app
   - Or go to Settings → Apps → UniHouse → Clear Cache

### Users Can't Download Update

1. **Check internet connection**
   - User must have WiFi or cellular data

2. **Check EAS service status**
   - Go to https://status.expo.io/

3. **Check app hasn't exceeded size limits**
   - Updates must be < 50 MB

### Version Mismatch Error

If you see "incompatible runtime version":
1. User is on old app version
2. They need to update from Play Store (full build)
3. Then they can receive OTA updates

---

## 📈 Monitoring Updates

### What Data to Track

After publishing an update, you can monitor:

1. **Number of users who downloaded it**
   - Check in EAS dashboard
   - View "Updates" tab

2. **Crash reports**
   - Monitor your error tracking (Sentry, etc.)
   - If crashes spike after update, rollback

3. **User feedback**
   - Check ratings on Play Store
   - Monitor in-app feedback

---

## ⚡ Quick Reference

### Commands You'll Use Most

```bash
# Development/Testing
npm start                           # Local development
eas build --platform android --profile preview   # Build for testing

# Publishing Updates
eas update --channel preview        # Push to preview testers
eas update --channel production     # Push to all users

# Checking Status
eas update list --channel production  # See published updates
eas update view <id>                # Details of specific update
```

### File Locations

- **Update Banner**: `src/components/UpdateBanner.tsx`
- **Deployment Scripts**: 
  - Windows: `DEPLOY_UPDATE.bat`
  - Mac/Linux: `deploy-update.sh`
- **Configuration**: `app.json` (updates section)
- **Build Config**: `eas.json` (channel definitions)

---

## 🎓 Next Steps

1. **Test the system**
   - Make a small change (e.g., change a color)
   - Run: `eas update --channel preview`
   - Open app on test device
   - Verify update banner appears

2. **Set up update monitoring**
   - Use Firebase Analytics or Amplitude
   - Track when users install updates

3. **Create deployment workflow**
   - Document your team's approval process
   - Before pushing to production, get approval
   - Keep changelog of what changed in each update

4. **Plan major vs minor updates**
   - Major changes: Full build + Play Store (when updating native code)
   - Minor changes: OTA update (when updating JavaScript)

---

## 💡 Pro Tips

### Tip 1: Test Before Production
Always test on preview channel first:
```bash
eas update --channel preview
# Have testers use it for a day
# If all good, then:
eas update --channel production
```

### Tip 2: Gradual Rollout
If you want to test with some users first:
```bash
# Publish to a subset first
eas update --channel preview

# Then after validation:
eas update --channel production
```

### Tip 3: Use Version Control
```bash
git tag v1.0.1-update-1
# Tag each production update for easy reference
```

### Tip 4: Keep Changelogs
Create a CHANGELOG.md:
```markdown
## [1.0.1] - 2025-01-15
### Fixed
- Chat message notifications not showing

### Added
- New dark mode for night browsing

### Changed
- Improved HomeScreen loading performance
```

---

## 🆘 Getting Help

If you encounter issues:

1. **Check EAS Status**: https://status.expo.io/
2. **Expo Docs**: https://docs.expo.dev/eas-update/introduction/
3. **Common Issues**: https://docs.expo.dev/eas-update/troubleshooting/

---

## Summary

You now have a complete auto-update system that allows you to:
- ✅ Push updates to all users instantly
- ✅ No App Store/Play Store review process
- ✅ Dismiss/update on user's schedule
- ✅ Rollback if something goes wrong
- ✅ Test safely with preview channel first

**Start using it:**
1. Make code changes
2. Run `eas update --channel preview` to test
3. Run `eas update --channel production` to deploy
4. Users update with one tap!

Happy shipping! 🚀
