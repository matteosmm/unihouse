@echo off
echo ========================================
echo   UniHouse OTA Update with Push Notification
echo ========================================
echo.

set /p MESSAGE="Enter update message (or press Enter for default): "
set /p BRANCH="Enter branch (preview/production) [preview]: "

if "%BRANCH%"=="" set BRANCH=preview
if "%MESSAGE%"=="" set MESSAGE=New update available! Open the app to get the latest features.

echo.
echo Publishing OTA update to branch: %BRANCH%
echo Message: %MESSAGE%
echo.

eas update --branch %BRANCH% --message "%MESSAGE%"

echo.
echo ========================================
echo OTA Update Published!
echo ========================================
echo.
echo NOW GO TO SUPABASE SQL EDITOR AND RUN:
echo.
echo SELECT notify_all_users_of_update('latest', '%MESSAGE%');
echo.
echo This will send push notifications to all users!
echo ========================================
pause
