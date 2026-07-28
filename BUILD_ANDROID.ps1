# Android Build Script for UniHouse
# This script builds the Android APK locally

# Set Java Home
$env:JAVA_HOME = "C:\Program Files\Java\jre1.8.0_471"
$env:Path = "$env:JAVA_HOME\bin;" + $env:Path

# Verify Java is available
Write-Host "Verifying Java installation..."
java -version
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Java is not properly installed!" -ForegroundColor Red
    exit 1
}

# Navigate to android directory
Set-Location "c:\Users\Laptop\Desktop\unihouse\android"

Write-Host "Starting Android build..." -ForegroundColor Green
Write-Host "This may take 5-15 minutes depending on your system."

# Build release APK
.\gradlew.bat assembleRelease

if ($LASTEXITCODE -eq 0) {
    Write-Host "`n✅ BUILD SUCCESSFUL!" -ForegroundColor Green
    Write-Host "APK Location: c:\Users\Laptop\Desktop\unihouse\android\app\build\outputs\apk\release\app-release.apk" -ForegroundColor Cyan
} else {
    Write-Host "`n❌ BUILD FAILED!" -ForegroundColor Red
    Write-Host "Exit code: $LASTEXITCODE" -ForegroundColor Red
    exit 1
}
