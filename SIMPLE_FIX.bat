@echo off
echo ========================================
echo  UniHouse - Simple Fix
echo ========================================
echo.

echo Removing react-native-reanimated...
call npm uninstall react-native-reanimated --legacy-peer-deps

echo.
echo Reinstalling dependencies...
call npm install --legacy-peer-deps

echo.
echo ========================================
echo  Starting app with cleared cache...
echo ========================================
echo.
call npm start -- --clear
