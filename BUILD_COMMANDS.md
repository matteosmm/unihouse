# 🚀 Build Commands for Unihouse App

## Development Commands

### Start Development Server
```bash
npm start
```
This opens the Expo development menu where you can:
- Press `a` for Android
- Press `i` for iOS
- Press `w` for Web
- Scan QR code with Expo Go app

### Start with Specific Platform
```bash
# Android
npm run android

# iOS (Mac only)
npm run ios

# Web
npm run web
```

---

## Build Commands

### Prerequisites
```bash
# Install dependencies (if not already done)
npm install

# Install EAS CLI globally (for production builds)
npm install -g eas-cli

# Login to Expo account
eas login
```

### Development Build (with Expo Go)
```bash
# Start development server
npx expo start

# Or with specific options
npx expo start --clear  # Clear cache
npx expo start --dev-client  # Use development client
```

### Production Build

#### Android APK (for testing)
```bash
# Build APK
eas build --platform android --profile preview

# Or using expo
npx expo build:android -t apk
```

#### Android AAB (for Google Play Store)
```bash
# Build Android App Bundle
eas build --platform android --profile production

# Or using expo
npx expo build:android -t app-bundle
```

#### iOS (Mac only)
```bash
# Build for iOS
eas build --platform ios --profile production

# Or using expo
npx expo build:ios
```

#### Build for All Platforms
```bash
eas build --platform all
```

---

## Testing Commands

### Run on Physical Device
```bash
# Make sure your phone and computer are on the same network
npm start

# Scan QR code with:
# - Expo Go app (Android/iOS)
# - Camera app (iOS)
```

### Run on Emulator/Simulator
```bash
# Android Emulator (requires Android Studio)
npm run android

# iOS Simulator (Mac only, requires Xcode)
npm run ios
```

---

## Useful Commands

### Clear Cache
```bash
# Clear Expo cache
npx expo start --clear

# Clear npm cache
npm cache clean --force

# Remove node_modules and reinstall
rm -rf node_modules
npm install
```

### Check for Issues
```bash
# Check for outdated packages
npm outdated

# Audit for vulnerabilities
npm audit

# Fix vulnerabilities
npm audit fix
```

### Update Dependencies
```bash
# Update Expo SDK
npx expo upgrade

# Update specific package
npm update package-name

# Update all packages
npm update
```

---

## EAS Build Configuration

Create `eas.json` in your project root if it doesn't exist:

```json
{
  "cli": {
    "version": ">= 5.2.0"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal"
    },
    "preview": {
      "distribution": "internal",
      "android": {
        "buildType": "apk"
      }
    },
    "production": {
      "android": {
        "buildType": "app-bundle"
      }
    }
  },
  "submit": {
    "production": {}
  }
}
```

---

## Quick Start Workflow

### For Development:
```bash
# 1. Install dependencies
npm install

# 2. Start development server
npm start

# 3. Scan QR code with Expo Go app
```

### For Testing on Device:
```bash
# 1. Build preview APK
eas build --platform android --profile preview

# 2. Download APK from Expo dashboard
# 3. Install on Android device
```

### For Production Release:
```bash
# 1. Build production version
eas build --platform android --profile production

# 2. Submit to Google Play Store
eas submit --platform android

# Or for iOS
eas build --platform ios --profile production
eas submit --platform ios
```

---

## Environment Setup

### Android Development
```bash
# Install Android Studio
# Set up Android SDK
# Create virtual device (AVD)
# Set ANDROID_HOME environment variable
```

### iOS Development (Mac only)
```bash
# Install Xcode from App Store
# Install Xcode Command Line Tools
xcode-select --install

# Install CocoaPods
sudo gem install cocoapods
```

---

## Troubleshooting Build Issues

### Metro Bundler Issues
```bash
# Kill Metro bundler
npx react-native start --reset-cache

# Or
watchman watch-del-all
rm -rf node_modules
npm install
npm start -- --reset-cache
```

### Android Build Issues
```bash
# Clean Android build
cd android
./gradlew clean
cd ..

# Rebuild
npm run android
```

### iOS Build Issues (Mac only)
```bash
# Clean iOS build
cd ios
rm -rf Pods Podfile.lock
pod install
cd ..

# Rebuild
npm run ios
```

### Dependency Issues
```bash
# Remove and reinstall
rm -rf node_modules package-lock.json
npm install

# Or use yarn
rm -rf node_modules yarn.lock
yarn install
```

---

## Publishing Updates (OTA)

### Using Expo Updates
```bash
# Publish update
eas update --branch production --message "Bug fixes"

# Or for specific channel
eas update --channel production
```

---

## Build Status Check

### Check EAS Build Status
```bash
# List all builds
eas build:list

# Check specific build
eas build:view [build-id]
```

---

## Quick Reference

| Command | Purpose |
|---------|---------|
| `npm start` | Start development server |
| `npm run android` | Run on Android |
| `npm run ios` | Run on iOS |
| `npm run web` | Run on web browser |
| `eas build -p android` | Build Android app |
| `eas build -p ios` | Build iOS app |
| `eas submit -p android` | Submit to Play Store |
| `eas submit -p ios` | Submit to App Store |
| `npx expo start --clear` | Clear cache and start |

---

## After Payment Integration

### Test Payment Flow
```bash
# 1. Start app
npm start

# 2. Test as student:
# - Create booking
# - See payment modal
# - Complete payment

# 3. Test as admin:
# - Check revenue update
# - View payment status
```

### Build with Payment Integration
```bash
# Make sure database migration is done first!
# Then build normally:
eas build --platform android --profile preview
```

---

## Notes

- **Always test on physical device** before production build
- **Run database migration** before testing payment features
- **Use preview builds** for testing, production builds for release
- **Keep Expo SDK updated** for latest features and fixes
- **Test payment flow thoroughly** before releasing to users

---

## Support

- Expo Documentation: https://docs.expo.dev
- EAS Build: https://docs.expo.dev/build/introduction/
- React Native: https://reactnative.dev

---

**Ready to build? Start with `npm start` for development!**
