# Android App Bundle Release

## Release Goal
Build and upload a production Android App Bundle for Google Play using Expo EAS.

## Current Release Settings
- App version: 1.0.0
- Android target SDK: 36
- Android compile SDK: 36
- EAS production channel: production
- EAS version source: remote
- Production auto increment: enabled

## Build Command
Run this from a machine with Node.js and EAS CLI installed:

```bash
eas build --platform android --profile production
```

If EAS CLI is not installed globally, use:

```bash
npx eas-cli build --platform android --profile production
```

## What To Upload
- Upload the generated `.aab` file to Google Play Console.
- Use the Play Console release notes section for the summary below.

## Release Notes
This release updates UniHouse to Android 16 / API level 36 for Google Play compliance.

## Before Publishing
- Confirm the production build completed successfully.
- Confirm the generated bundle is signed.
- Confirm the version code auto-incremented in EAS.
- Test the bundle on a device or internal testing track first.

## If You Need To Rebuild
If the first build fails, fix the cause and rerun the same production build command.
