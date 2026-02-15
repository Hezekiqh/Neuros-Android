#!/bin/bash
set -e

echo "🔥 Phoenix Native Blocking Setup"
echo ""

if [ ! -f "PhoenixAppBlocker.swift" ]; then
    echo "❌ Run from the extracted zip directory"
    exit 1
fi

if [ ! -d "ios" ]; then
    echo "❌ No ios directory found"
    exit 1
fi

echo "📦 Creating directories..."
mkdir -p ios/NativeModules
mkdir -p components/Screens/ScreenTime

echo "📦 Copying Swift files..."
cp PhoenixAppBlocker.swift ios/NativeModules/
cp AppGroupSync.swift ios/NativeModules/
cp AppSelectionView.swift ios/NativeModules/
cp ShieldWithStats.swift ios/NativeModules/
cp DeviceActivityMonitor.swift ios/NativeModules/

echo "📦 Copying Objective-C bridges..."
cp PhoenixAppBlocker.m ios/NativeModules/
cp AppGroupSync.m ios/NativeModules/
cp AppSelectionModule.m ios/NativeModules/

echo "📦 Copying JavaScript files..."
cp NativeAppBlocker.js components/Screens/ScreenTime/
cp AppGroupSyncEnhanced.js components/Screens/ScreenTime/AppGroupSync.js
cp AppAttemptStats.js components/Screens/ScreenTime/

echo "📝 Creating bridging header..."
BRIDGING_HEADER="ios/Phoenix/Phoenix-Bridging-Header.h"
if [ ! -f "$BRIDGING_HEADER" ]; then
    mkdir -p ios/Phoenix
    cat > "$BRIDGING_HEADER" << 'EOF'
#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>
EOF
fi

echo "📝 Updating Podfile..."
if grep -q "platform :ios, '15.0'" ios/Podfile; then
    echo "   Already iOS 15.0"
else
    sed -i '' "s/platform :ios.*/platform :ios, '15.0'/" ios/Podfile
fi

echo "📦 Installing pods..."
cd ios && pod install && cd ..

echo ""
echo "✅ CLI SETUP COMPLETE"
echo ""
echo "MANUAL XCODE STEPS:"
echo "1. open ios/*.xcworkspace"
echo "2. Add files from ios/NativeModules/"
echo "3. Signing & Capabilities → Add Family Controls + App Groups"
echo "4. File → New → Target → Shield Configuration Extension"
echo "5. Update app group IDs in code"
echo "6. Clean build and run on real device"
echo ""
