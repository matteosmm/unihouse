# Expo Logout Commands

## 🚪 Logout from Expo Account

### **Basic Logout Command**
```bash
npx expo logout
```

Or using EAS CLI:
```bash
npx eas logout
```

---

## 🔄 Alternative Methods

### **1. Expo CLI Logout**
```bash
expo logout
```

### **2. EAS CLI Logout**
```bash
eas logout
```

### **3. Clear Expo Credentials**
```bash
# Remove Expo credentials from system
npx expo logout --clear
```

---

## ✅ Verify Logout

### **Check Current User**
```bash
npx expo whoami
```

**Expected Output After Logout:**
```
Not logged in
```

Or:
```bash
npx eas whoami
```

---

## 🔐 Login Again

### **Login to Expo**
```bash
npx expo login
```

Or:
```bash
npx eas login
```

**You'll be prompted for:**
- Email/Username
- Password

---

## 💡 Common Use Cases

### **Switch Accounts**
```bash
# Logout from current account
npx expo logout

# Login with different account
npx expo login
```

### **Fix Authentication Issues**
```bash
# Logout
npx expo logout

# Clear cache
npx expo start --clear

# Login again
npx expo login
```

### **Reset EAS Build Credentials**
```bash
# Logout from EAS
npx eas logout

# Login again
npx eas login

# Rebuild
npx eas build --platform android --profile preview
```

---

## 🎯 Quick Reference

| Command | Description |
|---------|-------------|
| `npx expo logout` | Logout from Expo account |
| `npx eas logout` | Logout from EAS CLI |
| `npx expo whoami` | Check current user |
| `npx expo login` | Login to Expo |
| `npx eas login` | Login to EAS |

---

## 🔧 Troubleshooting

### **If logout doesn't work:**
```bash
# Force logout by removing config
rm -rf ~/.expo
# Windows: del /s /q %USERPROFILE%\.expo
```

### **Clear all Expo data:**
```bash
# Remove Expo config directory
rm -rf ~/.expo

# Remove EAS config
rm -rf ~/.eas

# Windows:
# del /s /q %USERPROFILE%\.expo
# del /s /q %USERPROFILE%\.eas
```

---

## ✅ Summary

**To logout from Expo:**
```bash
npx expo logout
```

**To logout from EAS:**
```bash
npx eas logout
```

**To verify:**
```bash
npx expo whoami
```

Simple and straightforward! 🚪✨
