@echo off
REM ============================================
REM UniHouse Auto-Update Deployment Script
REM ============================================
REM This script builds and publishes updates to all users
REM Make sure you have EAS CLI installed: npm install -g eas-cli

setlocal enabledelayedexpansion

echo.
echo ============================================
echo UniHouse Auto-Update Deployment
echo ============================================
echo.

REM Check if EAS CLI is installed
eas --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: EAS CLI is not installed
    echo Install it with: npm install -g eas-cli
    pause
    exit /b 1
)

REM Display options
echo Choose deployment channel:
echo.
echo 1) Preview Channel (for testing - users on preview builds)
echo 2) Production Channel (for all production users)
echo 3) Development Channel (for development builds)
echo.

set /p choice="Enter your choice (1-3): "

if "%choice%"=="1" (
    set CHANNEL=preview
    echo Deploying to PREVIEW channel...
) else if "%choice%"=="2" (
    set CHANNEL=production
    echo Deploying to PRODUCTION channel...
) else if "%choice%"=="3" (
    set CHANNEL=development
    echo Deploying to DEVELOPMENT channel...
) else (
    echo Invalid choice
    pause
    exit /b 1
)

echo.
echo ============================================
echo Step 1: Building update package...
echo ============================================
echo.

REM Increment version in app.json (optional - comment out if you manage manually)
echo Building for !CHANNEL! channel...

REM Create the update
call eas update --channel !CHANNEL!

if errorlevel 1 (
    echo.
    echo ERROR: Failed to create update
    pause
    exit /b 1
)

echo.
echo ============================================
echo Update Published Successfully!
echo ============================================
echo.
echo Channel: !CHANNEL!
echo.
echo Users on !CHANNEL! builds will see the update notification
echo and can update by tapping "Update Now" in the banner.
echo.
echo Next steps:
echo 1. Users will be notified when they open the app
echo 2. They can tap "Update Now" to download and restart
echo 3. Or they can dismiss and update later
echo.

pause
