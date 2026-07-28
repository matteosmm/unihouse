@echo off
echo Updating @types/react to compatible version...
npm install @types/react@~19.1.10 --save-dev --legacy-peer-deps
echo.
echo Done! Restart your app with: npm start -- --clear
pause
