# UniHouse Auto-Update - Quick Start (5 Minutes)

## What You Need

✅ Already Done:
- Update banner component created
- EAS Updates configured
- Build channels set up
- Deployment scripts created

## What to Do Now

### 1. Test the System (First Time)

```bash
# Open terminal in your project
cd c:\Users\Laptop\Desktop\unihouse

# First: Build an apk to test updates
eas build --platform android --profile preview

# Wait 5-15 minutes for build to complete
# Download the APK and install on your test phone
```

### 2. Push an Update

```bash
# Make a small code change (e.g., change a color or text)
# Then publish it:

eas update --channel preview

# Your test users will see "Update Available" banner
```

### 3. Test on Device

1. Open the app on your phone
2. Should see blue "Update Available" banner at top
3. Tap "Update Now"
4. App downloads and reloads with your changes
5. ✅ Works!

### 4. Deploy to Production

Once you've tested and confirmed it works:

```bash
eas update --channel production

# All users will see update next time they open the app
```

---

## Using the Deployment Script

Instead of typing commands, use the scripts:

### Windows
```bash
DEPLOY_UPDATE.bat
# Choose channel (1, 2, or 3)
# Done!
```

### Mac/Linux
```bash
chmod +x deploy-update.sh
./deploy-update.sh
# Choose channel (1, 2, or 3)
# Done!
```

---

## Common Scenarios

### Scenario 1: Fix a Bug
```
1. Fix the bug in code
2. eas update --channel production
3. All users get the fix instantly ✅
```

### Scenario 2: Add a Feature (No Native Changes)
```
1. Add new screen/feature in TypeScript
2. eas update --channel preview (test first)
3. eas update --channel production (deploy)
4. Users see it instantly ✅
```

### Scenario 3: Need New Permission (Like LOCATION)
```
1. Update app.json with new permission
2. eas build --platform android --profile production
3. Users download from Play Store (can't use OTA update)
4. Then can receive OTA updates again
```

---

## What Gets Updated

### ✅ YES - Use OTA Update
- Bug fixes in screens
- UI changes
- New navigation
- Business logic
- API calls
- Styling/animations
- Text content

### ❌ NO - Need Full Build
- New npm packages
- Permission changes
- Native library updates
- Android manifest changes
- Firebase config changes

---

## Monitoring Your Update

After you publish:

```bash
# See all published updates
eas update list --channel production

# See details of a specific update
eas update view <update-id>

# View in Expo Dashboard
# https://expo.dev/projects/97c89677-ba13-4fba-a1af-f305d5b72032/updates
```

---

## Rollback If Something Goes Wrong

If you deployed a bad update:

```bash
# Go back to previous version in git
git log --oneline

# Find the commit that was working
git checkout <previous-commit-hash>

# Deploy again (this reverts to old code)
eas update --channel production
```

---

## Next Steps

1. Read full guide: [AUTO_UPDATE_COMPLETE_GUIDE.md](AUTO_UPDATE_COMPLETE_GUIDE.md)
2. Set up Sentry/Crashlytics for monitoring
3. Create deployment checklist for your team

---

## Support

For issues:
- Check: https://docs.expo.dev/eas-update/
- Status: https://status.expo.io/

---

**That's it! You now have instant deployment to all users.** 🚀
