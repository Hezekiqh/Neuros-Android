#!/bin/bash

# 🛡️ Screen Time Integration - Quick Rebuild Script
# Run this after adding the new files to Xcode

echo "🧹 Cleaning iOS build..."
cd ios
rm -rf build
rm -rf Pods
rm -rf Podfile.lock

echo "📦 Installing pods..."
pod install

cd ..

echo "🏗️ Building iOS app..."
echo ""
echo "Choose build method:"
echo "1) Expo (recommended if using Expo)"
echo "2) React Native CLI"
echo "3) Skip build (I'll do it manually in Xcode)"
read -p "Enter choice (1-3): " choice

case $choice in
  1)
    echo "🚀 Building with Expo..."
    npx expo run:ios
    ;;
  2)
    echo "🚀 Building with React Native..."
    npx react-native run:ios
    ;;
  3)
    echo "✅ Skipping build. Open ios/NeuroHero.xcworkspace in Xcode and build manually."
    ;;
  *)
    echo "❌ Invalid choice. Please run again."
    exit 1
    ;;
esac

echo ""
echo "✅ Done! If the app is running, test the flow:"
echo "   1. Go to Screen Time tab"
echo "   2. Toggle App Blocking ON"
echo "   3. Grant Screen Time permission"
echo "   4. Tap SELECT APPS"
echo "   5. Choose apps to block"
echo ""
echo "📝 Check the guide: SCREEN_TIME_APPLE_INTEGRATION_GUIDE.md"
