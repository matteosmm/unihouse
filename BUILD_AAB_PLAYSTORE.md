# 📱 Build AAB for Google Play Store

## 🎯 **Complete Guide to Build and Submit UniHouse to Play Store**

---

## 📋 **Prerequisites**

Before building, ensure you have:
- ✅ Expo account (create at expo.dev)
- ✅ Google Play Console account ($25 one-time fee)
- ✅ App tested and working
- ✅ All features complete
- ✅ Icons and splash screen ready

---

## 🚀 **Step-by-Step Build Process**

### **Step 1: Install EAS CLI**

```bash
# Install EAS CLI globally
npm install -g eas-cli

# Verify installation
eas --version
```

---

### **Step 2: Login to Expo**

```bash
# Login to your Expo account
eas login

# Enter your Expo username and password
```

---

### **Step 3: Configure EAS Build**

```bash
# Initialize EAS in your project
cd c:\Users\matth\Unihouse\unihouse
eas build:configure
```

This creates `eas.json` file. Update it:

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
  },
  "submit": {
    "production": {
      "android": {
        "serviceAccountKeyPath": "./google-service-account.json",
        "track": "internal"
      }
    }
  }
}
```

---

### **Step 4: Update app.json**

Update your `app.json` with Play Store information:

```json
{
  "expo": {
    "name": "UniHouse",
    "slug": "unihouse",
    "version": "1.0.0",
    "orientation": "portrait",
    "icon": "./assets/icon.png",
    "userInterfaceStyle": "light",
    "splash": {
      "image": "./assets/splash.png",
      "resizeMode": "contain",
      "backgroundColor": "#8B0000"
    },
    "assetBundlePatterns": [
      "**/*"
    ],
    "ios": {
      "supportsTablet": true,
      "bundleIdentifier": "com.yourcompany.unihouse"
    },
    "android": {
      "adaptiveIcon": {
        "foregroundImage": "./assets/adaptive-icon.png",
        "backgroundColor": "#8B0000"
      },
      "package": "com.yourcompany.unihouse",
      "versionCode": 1,
      "permissions": [
        "CAMERA",
        "READ_EXTERNAL_STORAGE",
        "WRITE_EXTERNAL_STORAGE"
      ]
    },
    "web": {
      "favicon": "./assets/favicon.png"
    },
    "extra": {
      "eas": {
        "projectId": "your-project-id"
      }
    }
  }
}
```

**Important:** Change `com.yourcompany.unihouse` to your unique package name!

---

### **Step 5: Create App Icons**

You need these icon sizes:

**Icon (1024x1024):**
- `assets/icon.png` - Main app icon

**Adaptive Icon (1024x1024):**
- `assets/adaptive-icon.png` - Android adaptive icon

**Splash Screen (1242x2436 or larger):**
- `assets/splash.png` - Launch screen

**Generate icons automatically:**
```bash
# Use online tool or:
npx expo-optimize
```

---

### **Step 6: Build AAB for Production**

```bash
# Build Android App Bundle for Play Store
eas build --platform android --profile production

# This will:
# 1. Upload your code to Expo servers
# 2. Build the AAB file
# 3. Sign it with your credentials
# 4. Provide download link when complete
```

**First time building?** EAS will ask:
- Generate new Android Keystore? → **Yes**
- EAS will handle signing automatically

**Build time:** 10-20 minutes

---

### **Step 7: Monitor Build Progress**

```bash
# Check build status
eas build:list

# View build logs
eas build:view [BUILD_ID]

# Or monitor on web:
# https://expo.dev/accounts/[username]/projects/unihouse/builds
```

---

### **Step 8: Download AAB File**

When build completes:

```bash
# Download AAB file
# Link will be provided in terminal
# Or download from: https://expo.dev

# File will be named something like:
# unihouse-1.0.0-build-123456.aab
```

---

## 🏪 **Submit to Google Play Store**

### **Option A: Submit via EAS (Recommended)**

#### **1. Create Service Account**

1. Go to [Google Play Console](https://play.google.com/console)
2. Click **Setup** → **API access**
3. Click **Create new service account**
4. Follow link to Google Cloud Console
5. Create service account
6. Grant permissions: **Release Manager**
7. Create JSON key
8. Download `google-service-account.json`
9. Place in project root

#### **2. Submit via EAS**

```bash
# Submit to Play Store
eas submit --platform android --profile production

# Or specify AAB file
eas submit --platform android --path ./unihouse-1.0.0.aab
```

---

### **Option B: Manual Upload**

#### **1. Create App in Play Console**

1. Go to [Google Play Console](https://play.google.com/console)
2. Click **Create app**
3. Fill in details:
   - **App name:** UniHouse
   - **Default language:** English (US)
   - **App or game:** App
   - **Free or paid:** Free
4. Accept declarations
5. Click **Create app**

#### **2. Set Up Store Listing**

Navigate to **Store presence** → **Main store listing**:

**App details:**
- **App name:** UniHouse
- **Short description:** (80 characters max)
  ```
  Find student accommodation near CBU & Northrise. Book rooms, buy/sell items.
  ```
- **Full description:** (4000 characters max)
  ```
  UniHouse - Student Accommodation & Marketplace for Zambian Universities

  🏠 FIND YOUR PERFECT STUDENT HOME
  Browse verified accommodation listings near Copperbelt University (CBU) and 
  Northrise University. Filter by price, location, amenities, and more.

  ✨ FEATURES:
  • Search and filter accommodation listings
  • View detailed property information with photos
  • Book rooms directly through the app
  • Student marketplace for buying and selling items
  • Secure messaging with property owners
  • Save favorite listings
  • Leave reviews and ratings
  • Manage your bookings

  🎓 FOR STUDENTS:
  • Find affordable accommodation near your university
  • Browse rooms, apartments, and studios
  • Filter by amenities (WiFi, parking, security, etc.)
  • Book accommodation for semester or full year
  • Buy and sell textbooks, electronics, furniture
  • Connect with other students

  🏢 FOR PROPERTY OWNERS:
  • List your properties for free
  • Manage bookings and availability
  • View analytics and revenue
  • Communicate with potential tenants
  • Approve or reject booking requests

  🔒 SAFE & SECURE:
  • Verified property listings
  • Secure payment processing
  • User reviews and ratings
  • Direct messaging system
  • Report inappropriate content

  📍 COVERAGE:
  • Copperbelt University (CBU) area
  • Northrise University area
  • Kitwe and surrounding areas

  💬 SUPPORT:
  Need help? Contact us at support@unihouse.com

  Download UniHouse today and find your perfect student accommodation!
  ```

**App icon:**
- Upload 512x512 PNG icon

**Screenshots:**
- Upload at least 2 screenshots (1080x1920 or 1080x2340)
- Take screenshots from your app

**Feature graphic:**
- 1024x500 PNG banner image

**Category:**
- **App category:** House & Home or Education
- **Tags:** student, accommodation, housing, university, marketplace

**Contact details:**
- **Email:** your-email@example.com
- **Phone:** (optional)
- **Website:** (optional)

**Privacy policy:**
- **Privacy policy URL:** Required! Create one or use generator

#### **3. Set Up Content Rating**

Navigate to **Policy** → **App content**:

1. Click **Start questionnaire**
2. Enter your email
3. Select category: **Utility, Productivity, Communication, or Other**
4. Answer questions honestly
5. Submit for rating

#### **4. Set Up Target Audience**

Navigate to **Policy** → **Target audience**:

1. **Target age group:** 18+
2. **Appeal to children:** No
3. Submit

#### **5. Upload AAB File**

Navigate to **Release** → **Production**:

1. Click **Create new release**
2. Upload AAB file (drag and drop or browse)
3. **Release name:** 1.0.0 (or your version)
4. **Release notes:** (What's new)
   ```
   🎉 Welcome to UniHouse v1.0.0!

   ✨ Features:
   • Browse student accommodation near CBU & Northrise
   • Search and filter properties
   • Book rooms directly
   • Student marketplace for buying/selling
   • Secure messaging
   • Save favorites
   • Leave reviews

   This is our initial release. More features coming soon!
   ```
5. Click **Save**
6. Click **Review release**
7. Click **Start rollout to Production**

#### **6. Complete All Required Tasks**

Before publishing, complete:
- ✅ Store listing
- ✅ Content rating
- ✅ Target audience
- ✅ Privacy policy
- ✅ App access (if login required)
- ✅ Ads declaration
- ✅ Data safety

---

## 📊 **App Information to Prepare**

### **Store Listing Info:**
```
App Name: UniHouse
Short Description: Find student housing near campus; agent tools are for approved accounts only.
Category: House & Home
Content Rating: Everyone
Price: Free
In-app purchases: No (or Yes if you add payments)
Ads: No (or Yes if you add ads)
```

Role-gated listing rule:
- If you mention agent/landlord features in your full description, clearly state they are for approved agent accounts only.

### **Privacy Policy:**

Create a privacy policy covering:
- What data you collect (email, name, photos)
- How you use it (authentication, listings, messaging)
- How you protect it (Supabase security)
- User rights (access, delete account)

**Free generators:**
- https://www.privacypolicygenerator.info/
- https://app-privacy-policy-generator.firebaseapp.com/

---

## 🎨 **Required Assets Checklist**

- [ ] **App Icon** (512x512 PNG)
- [ ] **Feature Graphic** (1024x500 PNG)
- [ ] **Screenshots** (at least 2, 1080x1920 or 1080x2340)
- [ ] **Privacy Policy** (URL)
- [ ] **App Description** (short and full)
- [ ] **Release Notes** (what's new)
- [ ] **Contact Email**
- [ ] **AAB File** (signed)

---

## 🔧 **Build Commands Reference**

### **Build AAB:**
```bash
# Production build (AAB for Play Store)
eas build --platform android --profile production

# Check build status
eas build:list

# Download build
# Link provided after build completes
```

### **Submit to Play Store:**
```bash
# Submit via EAS (after setting up service account)
eas submit --platform android

# Or specify file
eas submit --platform android --path ./unihouse-1.0.0.aab
```

### **Update Version:**
```bash
# Update version in app.json
# "version": "1.0.1"
# "android.versionCode": 2

# Then rebuild
eas build --platform android --profile production
```

---

## 🐛 **Troubleshooting**

### **Build Failed:**
```bash
# Check build logs
eas build:view [BUILD_ID]

# Common fixes:
# 1. Update app.json with correct package name
# 2. Ensure all dependencies installed
# 3. Check for TypeScript errors
# 4. Verify icon files exist
```

### **Upload Failed:**
```bash
# Ensure:
# 1. Package name is unique
# 2. Version code is incremented
# 3. AAB is signed correctly
# 4. Service account has permissions
```

### **App Rejected:**
```
Common reasons:
1. Missing privacy policy
2. Incomplete store listing
3. Content rating not done
4. Target audience not set
5. Data safety not filled
```

---

## 📈 **After Publishing**

### **Track Performance:**
- Monitor downloads in Play Console
- Check crash reports
- Read user reviews
- Respond to feedback

### **Update App:**
```bash
# 1. Update version in app.json
"version": "1.0.1"
"android": {
  "versionCode": 2
}

# 2. Build new AAB
eas build --platform android --profile production

# 3. Upload to Play Console
# Release → Production → Create new release

# 4. Add release notes
# 5. Roll out update
```

---

## ✅ **Pre-Submission Checklist**

- [ ] App tested on real Android device
- [ ] All features working
- [ ] No crashes or bugs
- [ ] Icons and splash screen look good
- [ ] Privacy policy created
- [ ] Store listing complete
- [ ] Screenshots taken
- [ ] Feature graphic created
- [ ] Content rating done
- [ ] Target audience set
- [ ] Data safety filled
- [ ] AAB file built successfully
- [ ] Package name is unique
- [ ] Version number correct

---

## 🎊 **Quick Start Commands**

```bash
# Complete build and submit process:

# 1. Install EAS CLI
npm install -g eas-cli

# 2. Login
eas login

# 3. Configure
eas build:configure

# 4. Build AAB
eas build --platform android --profile production

# 5. Wait for build (10-20 minutes)
# Monitor at: https://expo.dev

# 6. Submit to Play Store
eas submit --platform android

# Or download and upload manually to:
# https://play.google.com/console
```

---

## 📞 **Support Resources**

- **Expo Docs:** https://docs.expo.dev/
- **EAS Build:** https://docs.expo.dev/build/introduction/
- **Play Console Help:** https://support.google.com/googleplay/android-developer/
- **EAS Submit:** https://docs.expo.dev/submit/android/

---

## 🎯 **Timeline**

**Total time to publish:** 2-3 days

- **Build AAB:** 10-20 minutes
- **Set up Play Console:** 1-2 hours
- **Create assets:** 2-4 hours
- **Google review:** 1-3 days (first app)
- **Subsequent updates:** Few hours (after first approval)

---

**Your app will be live on Google Play Store!** 🎉

**Good luck with your launch!** 🚀✨
