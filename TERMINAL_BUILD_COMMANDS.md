# 🚀 Terminal Build Commands for UniHouse

## 📋 **Complete Terminal Commands Reference**

All commands to build, run, and deploy the UniHouse app.

---

## 🛠️ **Initial Setup**

### **1. Create New Expo Project**
```bash
# Create new Expo app with TypeScript
npx create-expo-app unihouse --template expo-template-blank-typescript

# Navigate to project
cd unihouse
```

### **2. Install Dependencies**
```bash
# Install all required packages
npm install @react-navigation/native @react-navigation/bottom-tabs @react-navigation/stack
npm install @supabase/supabase-js
npm install expo-image-picker expo-linear-gradient
npm install @react-native-picker/picker
npm install react-native-gesture-handler react-native-safe-area-context react-native-screens
npm install react-native-url-polyfill

# Install dev dependencies
npm install --save-dev @types/react @types/react-native
npm install --save-dev babel-preset-expo

# Install with legacy peer deps (if needed)
npm install --legacy-peer-deps
```

### **3. Install Expo Packages**
```bash
# Install Expo managed packages
npx expo install react-native-gesture-handler react-native-safe-area-context react-native-screens
npx expo install expo-image-picker expo-linear-gradient
npx expo install @react-native-picker/picker
```

---

## 🏃 **Development Commands**

### **Start Development Server**
```bash
# Start Expo development server
npm start

# Start with cleared cache
npm start -- --clear

# Start in specific mode
npm start -- --android    # Android only
npm start -- --ios        # iOS only
npm start -- --web        # Web only
```

### **Run on Devices**
```bash
# After npm start, press:
# a - Open on Android
# i - Open on iOS
# w - Open in web browser
# r - Reload app
# m - Toggle menu
# j - Open debugger
# c - Clear cache
```

### **Alternative Start Commands**
```bash
# Using Expo CLI directly
npx expo start

# Start with tunnel (for remote testing)
npx expo start --tunnel

# Start on specific port
npx expo start --port 8081
```

---

## 🔧 **Troubleshooting Commands**

### **Clear Cache**
```bash
# Clear Metro bundler cache
npm start -- --clear

# Clear npm cache
npm cache clean --force

# Clear Expo cache
npx expo start -c

# Delete node_modules and reinstall
rm -rf node_modules
npm install --legacy-peer-deps
```

### **Fix Dependencies**
```bash
# Fix peer dependency issues
npm install --legacy-peer-deps

# Update all packages
npm update

# Check for outdated packages
npm outdated

# Audit for vulnerabilities
npm audit
npm audit fix
```

### **Fix Specific Issues**
```bash
# Fix babel-preset-expo missing
npm install babel-preset-expo --save-dev --legacy-peer-deps

# Fix react-native-reanimated issues
npm uninstall react-native-reanimated --legacy-peer-deps
npm install --legacy-peer-deps

# Fix @types/react conflicts
npm install @types/react@~19.1.10 --save-dev --legacy-peer-deps
```

---

## 📱 **Build Commands**

### **Build for Android**
```bash
# Build APK for Android
eas build --platform android --profile preview

# Build AAB for Google Play Store
eas build --platform android --profile production

# Build locally (requires Android Studio)
npx expo run:android
```

### **Build for iOS**
```bash
# Build for iOS (requires Mac)
eas build --platform ios --profile preview

# Build for App Store
eas build --platform ios --profile production

# Build locally (requires Xcode)
npx expo run:ios
```

### **Build for Web**
```bash
# Build web version
npx expo export:web

# Preview web build locally
npx serve web-build

# Build and deploy to Netlify/Vercel
npm run build
```

---

## 🌐 **EAS Build Setup**

### **Install EAS CLI**
```bash
# Install EAS CLI globally
npm install -g eas-cli

# Login to Expo account
eas login

# Configure EAS for your project
eas build:configure
```

### **Create Build Profiles**
```bash
# Create eas.json with build profiles
eas build:configure

# Example eas.json structure:
{
  "build": {
    "preview": {
      "android": {
        "buildType": "apk"
      }
    },
    "production": {
      "android": {
        "buildType": "app-bundle"
      },
      "ios": {
        "buildType": "archive"
      }
    }
  }
}
```

### **Submit to Stores**
```bash
# Submit to Google Play Store
eas submit --platform android

# Submit to Apple App Store
eas submit --platform ios
```

---

## 🗄️ **Database Setup Commands**

### **Supabase Setup**
```bash
# Install Supabase CLI (optional)
npm install -g supabase

# Initialize Supabase in project
supabase init

# Link to remote project
supabase link --project-ref YOUR_PROJECT_REF

# Run migrations
supabase db push

# Generate TypeScript types
supabase gen types typescript --project-id YOUR_PROJECT_ID > src/types/supabase.ts
```

### **Run SQL Scripts**
```bash
# Note: SQL scripts must be run in Supabase Dashboard
# Go to: https://supabase.com/dashboard
# SQL Editor → New Query → Paste script → Run

# Scripts to run in order:
# 1. 00_COMPLETE_SETUP_CLEAN.sql (or individual scripts 01-07)
# 2. FIX_AUTH_COMPLETE.sql (if auth issues)
# 3. FIX_RLS_POLICY.sql (if RLS issues)
# 4. DISABLE_RLS_TEMP.sql (temporary fix for testing)
```

---

## 🧪 **Testing Commands**

### **Run Tests**
```bash
# Run Jest tests (if configured)
npm test

# Run tests in watch mode
npm test -- --watch

# Run tests with coverage
npm test -- --coverage
```

### **Linting & Formatting**
```bash
# Run ESLint
npm run lint

# Fix ESLint issues
npm run lint -- --fix

# Run Prettier
npx prettier --write .

# Check TypeScript
npx tsc --noEmit
```

---

## 📦 **Package Management**

### **Add New Package**
```bash
# Install package
npm install package-name

# Install with legacy peer deps
npm install package-name --legacy-peer-deps

# Install dev dependency
npm install package-name --save-dev

# Install specific version
npm install package-name@1.2.3
```

### **Remove Package**
```bash
# Uninstall package
npm uninstall package-name

# Uninstall with legacy peer deps
npm uninstall package-name --legacy-peer-deps
```

### **Update Packages**
```bash
# Update specific package
npm update package-name

# Update all packages
npm update

# Check for updates
npm outdated

# Update to latest (use with caution)
npx npm-check-updates -u
npm install
```

---

## 🔐 **Environment Setup**

### **Create Environment Files**
```bash
# Create .env file
touch .env

# Add to .env:
SUPABASE_URL=your_supabase_url
SUPABASE_ANON_KEY=your_anon_key

# Create .env.local for local development
touch .env.local
```

### **Load Environment Variables**
```bash
# Install dotenv
npm install dotenv

# Or use expo-constants
npm install expo-constants

# Access in code:
import Constants from 'expo-constants';
const supabaseUrl = Constants.expoConfig?.extra?.supabaseUrl;
```

---

## 🚀 **Deployment Commands**

### **Deploy to Expo**
```bash
# Publish to Expo
npx expo publish

# Publish with release channel
npx expo publish --release-channel production
```

### **Deploy Web to Netlify**
```bash
# Install Netlify CLI
npm install -g netlify-cli

# Build web version
npx expo export:web

# Deploy to Netlify
netlify deploy --dir=web-build --prod
```

### **Deploy Web to Vercel**
```bash
# Install Vercel CLI
npm install -g vercel

# Build web version
npx expo export:web

# Deploy to Vercel
vercel --prod
```

---

## 🐛 **Debug Commands**

### **React Native Debugger**
```bash
# Open React Native Debugger
# Press 'j' in Expo terminal

# Or use Chrome DevTools
# Press 'Ctrl+M' (Android) or 'Cmd+D' (iOS)
# Select "Debug JS Remotely"
```

### **View Logs**
```bash
# View Android logs
npx react-native log-android

# View iOS logs
npx react-native log-ios

# View Expo logs
npx expo start --dev-client
```

### **Inspect Element**
```bash
# Enable inspector in app
# Shake device or press 'Cmd+D' (iOS) / 'Ctrl+M' (Android)
# Select "Show Element Inspector"
```

---

## 📊 **Performance Commands**

### **Analyze Bundle Size**
```bash
# Analyze bundle
npx expo export --dump-sourcemap

# Use source-map-explorer
npm install -g source-map-explorer
source-map-explorer bundle.js bundle.js.map
```

### **Profile Performance**
```bash
# Enable performance monitor
# In app: Shake device → "Perf Monitor"

# Or use Flipper
npm install -g flipper
flipper
```

---

## 🔄 **Git Commands**

### **Initialize Git**
```bash
# Initialize git repository
git init

# Add all files
git add .

# Commit
git commit -m "Initial commit"

# Add remote
git remote add origin https://github.com/username/unihouse.git

# Push to GitHub
git push -u origin main
```

### **Common Git Workflow**
```bash
# Check status
git status

# Create new branch
git checkout -b feature/new-feature

# Add changes
git add .

# Commit changes
git commit -m "Add new feature"

# Push to remote
git push origin feature/new-feature

# Merge to main
git checkout main
git merge feature/new-feature
git push origin main
```

---

## 🎯 **Quick Start Script**

### **Create start.sh (Linux/Mac)**
```bash
#!/bin/bash
echo "🚀 Starting UniHouse Development Server..."
npm install --legacy-peer-deps
npm start -- --clear
```

### **Create start.bat (Windows)**
```batch
@echo off
echo 🚀 Starting UniHouse Development Server...
call npm install --legacy-peer-deps
call npm start -- --clear
pause
```

### **Make Executable**
```bash
# Linux/Mac
chmod +x start.sh
./start.sh

# Windows
start.bat
```

---

## 📝 **Useful Scripts to Add to package.json**

```json
{
  "scripts": {
    "start": "expo start",
    "start:clear": "expo start --clear",
    "android": "expo start --android",
    "ios": "expo start --ios",
    "web": "expo start --web",
    "build:android": "eas build --platform android",
    "build:ios": "eas build --platform ios",
    "build:web": "expo export:web",
    "test": "jest",
    "lint": "eslint .",
    "format": "prettier --write .",
    "type-check": "tsc --noEmit",
    "clean": "rm -rf node_modules && npm install --legacy-peer-deps",
    "reset": "rm -rf node_modules package-lock.json && npm install --legacy-peer-deps"
  }
}
```

---

## 🎊 **Complete Build Process**

### **From Scratch to Production**
```bash
# 1. Create project
npx create-expo-app unihouse --template expo-template-blank-typescript
cd unihouse

# 2. Install dependencies
npm install --legacy-peer-deps

# 3. Set up Supabase
# - Create project on supabase.com
# - Run SQL scripts in dashboard
# - Add credentials to .env

# 4. Start development
npm start -- --clear

# 5. Test on device
# Press 'a' for Android or 'i' for iOS

# 6. Build for production
eas build --platform android --profile production
eas build --platform ios --profile production

# 7. Submit to stores
eas submit --platform android
eas submit --platform ios

# 8. Deploy web version
npx expo export:web
netlify deploy --dir=web-build --prod
```

---

## 🆘 **Emergency Fix Commands**

### **Nuclear Option (Complete Reset)**
```bash
# Stop all processes
# Press Ctrl+C in terminal

# Delete everything
rm -rf node_modules
rm -rf .expo
rm -rf .expo-shared
rm package-lock.json

# Reinstall
npm install --legacy-peer-deps

# Clear all caches
npm cache clean --force
npx expo start -c

# Restart
npm start -- --clear
```

### **Fix Metro Bundler Issues**
```bash
# Kill Metro process
# Windows:
taskkill /F /IM node.exe

# Mac/Linux:
killall node

# Restart with cleared cache
npm start -- --clear
```

---

## ✅ **Pre-Deployment Checklist Commands**

```bash
# 1. Check for errors
npx tsc --noEmit

# 2. Run linter
npm run lint

# 3. Run tests
npm test

# 4. Build locally
npx expo export

# 5. Check bundle size
npx expo export --dump-sourcemap

# 6. Test on real devices
npm start
# Then test on Android and iOS

# 7. Build for production
eas build --platform all --profile production

# 8. Submit to stores
eas submit --platform all
```

---

**All commands you need to build and deploy UniHouse!** 🚀

**Save this file for quick reference during development!** 📋✨
