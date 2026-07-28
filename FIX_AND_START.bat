@echo off
echo ========================================
echo  UniHouse - Fix and Start Script
echo ========================================
echo.

echo Step 1: Removing problematic package...
call npm uninstall react-native-reanimated

echo.
echo Step 2: Installing dependencies...
call npm install --legacy-peer-deps

echo.
echo Step 3: Clearing Metro cache...
echo.

echo ========================================
echo  Starting Expo with cleared cache...
echo ========================================
echo.
call npm start -- --clear

pause
