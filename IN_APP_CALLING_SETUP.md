# In-App Voice & Video Calling (Like WhatsApp)

## 🎯 What You Need

To have real in-app calls like WhatsApp, you need a **WebRTC service**. This is different from just opening the phone dialer - it's actual voice/video streaming within your app.

## 📱 Recommended: ZegoCloud (Easiest Setup)

### Why ZegoCloud?
- ✅ Pre-built UI components
- ✅ 10,000 free minutes/month
- ✅ Simple React Native SDK
- ✅ Good documentation

### Setup Steps

#### Step 1: Create Account
1. Go to https://console.zegocloud.com/
2. Sign up for free
3. Create a new project
4. Copy your **App ID** (number) and **App Sign** (string)

#### Step 2: Install SDK
```bash
npm install @zegocloud/zego-uikit-prebuilt-call-rn
npm install zego-express-engine-reactnative
npx expo install expo-build-properties
```

#### Step 3: Update app.json
```json
{
  "expo": {
    "plugins": [
      [
        "expo-build-properties",
        {
          "android": {
            "minSdkVersion": 24
          }
        }
      ]
    ]
  }
}
```

#### Step 4: Update Credentials
Edit `src/services/videoCallService.ts`:
```typescript
export const ZEGO_CONFIG = {
  appID: 123456789, // Your ZegoCloud App ID
  appSign: 'your-app-sign-here', // Your ZegoCloud App Sign
};
```

#### Step 5: Build with EAS
```bash
eas build --platform android --profile preview
```

#### Step 6: Test
Install the APK and test video calling!

---

## 📱 Alternative: Agora (More Customizable)

### Setup Steps

#### Step 1: Create Account
1. Go to https://console.agora.io/
2. Sign up for free
3. Create a project
4. Get your **App ID**

#### Step 2: Install SDK
```bash
npx expo install react-native-agora
```

#### Step 3: Update app.json
```json
{
  "expo": {
    "plugins": [
      [
        "react-native-agora",
        {
          "microphonePermission": "UniHouse needs microphone for calls",
          "cameraPermission": "UniHouse needs camera for video calls"
        }
      ]
    ]
  }
}
```

#### Step 4: Update Credentials
Edit `src/services/videoCallService.ts`:
```typescript
export const AGORA_CONFIG = {
  appId: 'your-agora-app-id',
};
```

#### Step 5: Build with EAS
```bash
eas build --platform android --profile preview
```

---

## 📊 Pricing Comparison

| Provider | Free Tier | Paid |
|----------|-----------|------|
| ZegoCloud | 10,000 min/month | Pay as you go |
| Agora | 10,000 min/month | $0.99/1000 min |
| Stream | 10,000 min/month | $499+/month |

For a student housing app, the free tier should be plenty!

---

## 🏗️ Current Implementation

I've created:
1. `src/services/videoCallService.ts` - Call management service
2. `src/screens/VideoCallScreen.tsx` - Placeholder call UI
3. `VIDEO_CALL_SQL.sql` - Database schema for call sessions
4. Navigation routes for VideoCall screen

### What's Working Now:
- ✅ Call session management
- ✅ Push notifications for incoming calls
- ✅ Placeholder UI for calls
- ✅ Navigation to call screen

### What Needs Your Action:
- ❌ Choose a provider (ZegoCloud or Agora)
- ❌ Create account and get credentials
- ❌ Install the SDK
- ❌ Update credentials in videoCallService.ts
- ❌ Build with EAS (native modules required)

---

## 🚀 Quick Start

1. **Choose ZegoCloud** (easiest)
2. **Sign up** at https://console.zegocloud.com/
3. **Get credentials** (App ID + App Sign)
4. **Tell me** and I'll complete the implementation!

Once you have the credentials, I can:
- Install the SDK
- Update the VideoCallScreen with real video
- Add incoming call UI
- Test everything

Would you like me to proceed once you have the credentials?