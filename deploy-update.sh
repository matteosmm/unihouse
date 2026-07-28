#!/bin/bash

# ============================================
# UniHouse Auto-Update Deployment Script
# ============================================
# This script builds and publishes updates to all users
# Make sure you have EAS CLI installed: npm install -g eas-cli

echo ""
echo "============================================"
echo "UniHouse Auto-Update Deployment"
echo "============================================"
echo ""

# Check if EAS CLI is installed
if ! command -v eas &> /dev/null; then
    echo "ERROR: EAS CLI is not installed"
    echo "Install it with: npm install -g eas-cli"
    exit 1
fi

# Display options
echo "Choose deployment channel:"
echo ""
echo "1) Preview Channel (for testing - users on preview builds)"
echo "2) Production Channel (for all production users)"
echo "3) Development Channel (for development builds)"
echo ""

read -p "Enter your choice (1-3): " choice

case $choice in
    1)
        CHANNEL="preview"
        echo "Deploying to PREVIEW channel..."
        ;;
    2)
        CHANNEL="production"
        echo "Deploying to PRODUCTION channel..."
        ;;
    3)
        CHANNEL="development"
        echo "Deploying to DEVELOPMENT channel..."
        ;;
    *)
        echo "Invalid choice"
        exit 1
        ;;
esac

echo ""
echo "============================================"
echo "Step 1: Building update package..."
echo "============================================"
echo ""

# Create the update
eas update --channel "$CHANNEL"

if [ $? -ne 0 ]; then
    echo ""
    echo "ERROR: Failed to create update"
    exit 1
fi

echo ""
echo "============================================"
echo "Update Published Successfully!"
echo "============================================"
echo ""
echo "Channel: $CHANNEL"
echo ""
echo "Users on $CHANNEL builds will see the update notification"
echo "and can update by tapping \"Update Now\" in the banner."
echo ""
echo "Next steps:"
echo "1. Users will be notified when they open the app"
echo "2. They can tap \"Update Now\" to download and restart"
echo "3. Or they can dismiss and update later"
echo ""
