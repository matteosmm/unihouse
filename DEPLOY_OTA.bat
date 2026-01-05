@echo off
echo ========================================
echo    UniHouse OTA Deployment Script
echo ========================================
echo.

echo Checking EAS CLI...
eas --version
if %errorlevel% neq 0 (
    echo ERROR: EAS CLI not found. Please install with: npm install -g @expo/eas-cli
    pause
    exit /b 1
)

echo.
echo Select deployment target:
echo 1. Development (testing)
echo 2. Preview (staging)  
echo 3. Production (live users)
echo.
set /p choice="Enter choice (1-3): "

if "%choice%"=="1" (
    set branch=development
    set message=Push notifications fix - development testing
) else if "%choice%"=="2" (
    set branch=preview
    set message=Push notifications fix - ready for production
) else if "%choice%"=="3" (
    set branch=production
    set message=Fix push notifications - users now receive alerts when app is closed
) else (
    echo Invalid choice. Exiting.
    pause
    exit /b 1
)

echo.
echo Deploying to: %branch%
echo Message: %message%
echo.
set /p confirm="Continue? (y/n): "

if /i not "%confirm%"=="y" (
    echo Deployment cancelled.
    pause
    exit /b 0
)

echo.
echo ========================================
echo    Starting OTA Update...
echo ========================================

eas update --branch %branch% --message "%message%"

if %errorlevel% equ 0 (
    echo.
    echo ========================================
    echo    ✅ OTA Update Successful!
    echo ========================================
    echo.
    echo Branch: %branch%
    echo Message: %message%
    echo.
    echo Users will receive the update when they restart the app.
    echo.
    echo To check update status:
    echo eas update:list --branch %branch%
) else (
    echo.
    echo ========================================
    echo    ❌ OTA Update Failed!
    echo ========================================
    echo.
    echo Please check the error above and try again.
)

echo.
pause