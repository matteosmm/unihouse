# OTA (Over-The-Air) Publish Guide

## 🚀 Quick OTA Publish

### For Development/Testing
```bash
eas update --branch development --message "Push notifications fix"
```

### For Preview/Staging
```bash
eas update --branch preview --message "Push notifications fix"
```

### For Production
```bash
eas update --branch production --message "Push notifications fix and improvements"
```

---

## 📋 Current EAS Configuration

Your `eas.json` is properly configured:
- ✅ **Development channel**: `development`
- ✅ **Preview channel**: `preview` 
- ✅ **Production channel**: `production`
- ✅ **Runtime version**: `appVersion` (from app.json)
- ✅ **Update URL**: Already configured in app.json

---

## 🔄 OTA Update Process

### 1. Prepare Your Changes
Make sure all your changes are committed:
```bash
git add .
git commit -m "Fix push notifications and add OTA updates"
```

### 2. Choose Update Channel

**Development** (for testing):
```bash
eas update --branch development --message "Testing push notification fixes"
```

**Preview** (for staging):
```bash
eas update --branch preview --message "Push notifications fix ready for testing"
```

**Production** (for live users):
```bash
eas update --branch production --message "Push notifications fix and stability improvements"
```

### 3. Verify Update
```bash
# Check update status
eas update:list --branch production

# View update details
eas update:view [UPDATE_ID]
```

---

## 📱 How Users Get Updates

### Automatic Updates
- Users will get updates when they restart the app
- Updates download in background
- Applied on next app launch

### Manual Update Check
Add this to your app for manual update checks:

```typescript
// Add to App.tsx or a settings screen
import * as Updates from 'expo-updates';

const checkForUpdates = async () => {
  try {
    const update = await Updates.checkForUpdateAsync();
    if (update.isAvailable) {
      await Updates.fetchUpdateAsync();
      await Updates.reloadAsync();
    }
  } catch (error) {
    console.error('Error checking for updates:', error);
  }
};
```

---

## 🎯 Recommended OTA Strategy

### For Your Push Notification Fix:

1. **Test First** (Development):
```bash
eas update --branch development --message "Push notifications database and service fixes"
```

2. **Stage** (Preview):
```bash
eas update --branch preview --message "Push notifications fix - ready for production"
```

3. **Deploy** (Production):
```bash
eas update --branch production --message "Fix push notifications - users will now receive notifications when app is closed"
```

---

## 📊 Update Channels Explained

| Channel | Purpose | Users | Update Frequency |
|---------|---------|-------|------------------|
| `development` | Testing | Developers | Multiple times daily |
| `preview` | Staging | Beta testers | Daily/Weekly |
| `production` | Live app | All users | Weekly/Monthly |

---

## 🔧 Advanced OTA Commands

### Rollback Update
```bash
# Rollback to previous version
eas update --branch production --message "Rollback to previous stable version"
```

### Update with Specific Runtime
```bash
# Update for specific app version
eas update --branch production --runtime-version 1.0.0
```

### Update Multiple Platforms
```bash
# Update both iOS and Android
eas update --branch production --platform all
```

---

## 📝 Update Message Best Practices

Good update messages:
- ✅ `"Fix push notifications - users receive alerts when app closed"`
- ✅ `"Improve chat performance and fix message delivery"`
- ✅ `"Add dark mode toggle and fix UI issues"`

Avoid:
- ❌ `"Bug fixes"`
- ❌ `"Updates"`
- ❌ `"Various improvements"`

---

## 🚨 Important Notes

### What OTA Can Update:
- ✅ JavaScript code changes
- ✅ React Native components
- ✅ App logic and services
- ✅ Styling and UI
- ✅ Configuration changes

### What OTA Cannot Update:
- ❌ Native dependencies (need new build)
- ❌ App permissions
- ❌ App icons/splash screens
- ❌ Native modules

### For Your Push Notification Fix:
Since you only changed JavaScript/TypeScript code and database setup, **OTA update is perfect!** Users will get the fix without downloading a new APK.

---

## 🎉 Deploy Your Push Notification Fix

Run this command to push your fixes to all users:

```bash
eas update --branch production --message "Fix push notifications - users now receive alerts when app is closed"
```

Users will get the update next time they open the app! 🚀

---

## 📱 Monitor Updates

### Check Update Status
```bash
# See all updates
eas update:list

# Check specific branch
eas update:list --branch production

# View update analytics
eas update:view [UPDATE_ID]
```

### Update Analytics
- View download rates
- See rollout progress  
- Monitor error rates
- Track user adoption

Your push notification fix will be live to all users within hours! 🔔✨