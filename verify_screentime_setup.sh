#!/bin/bash

echo "🔍 Screen Time Setup Verification"
echo "=================================="
echo ""

# Check if files exist
echo "📁 Checking Swift/ObjC Files..."
if [ -f "ios/NeuroHero/PhoenixAppBlocker.swift" ]; then
    echo "✅ PhoenixAppBlocker.swift exists"
else
    echo "❌ PhoenixAppBlocker.swift NOT FOUND"
fi

if [ -f "ios/NeuroHero/PhoenixAppBlocker.m" ]; then
    echo "✅ PhoenixAppBlocker.m exists"
else
    echo "❌ PhoenixAppBlocker.m NOT FOUND"
fi

if [ -f "ios/NeuroHero/AppSelectionModule.swift" ]; then
    echo "✅ AppSelectionModule.swift exists"
else
    echo "❌ AppSelectionModule.swift NOT FOUND"
fi

if [ -f "ios/NeuroHero/AppSelectionModule.m" ]; then
    echo "✅ AppSelectionModule.m exists"
else
    echo "❌ AppSelectionModule.m NOT FOUND"
fi

echo ""
echo "🔐 Checking Entitlements..."
if grep -q "com.apple.developer.family-controls" ios/NeuroHero/NeuroHero.entitlements; then
    echo "✅ Family Controls entitlement found"
else
    echo "❌ Family Controls entitlement NOT FOUND"
fi

echo ""
echo "📝 Checking Info.plist..."
if grep -q "NSFamilyControlsUsageDescription" ios/NeuroHero/Info.plist; then
    echo "✅ Family Controls usage description found"
else
    echo "⚠️  Family Controls usage description NOT FOUND (optional but recommended)"
fi

echo ""
echo "🔧 Checking Bridging Header..."
if [ -f "ios/NeuroHero/NeuroHero-Bridging-Header.h" ]; then
    if grep -q "RCTEventEmitter" ios/NeuroHero/NeuroHero-Bridging-Header.h; then
        echo "✅ Bridging header has RCTEventEmitter"
    else
        echo "⚠️  Bridging header missing RCTEventEmitter import"
    fi
else
    echo "❌ Bridging header NOT FOUND"
fi

echo ""
echo "=================================="
echo "📋 Summary:"
echo ""
echo "Next steps based on results above:"
echo "1. If all ✅ - You can proceed to TESTING!"
echo "2. If any ❌ - Follow the guide to fix those items"
echo "3. If any ⚠️  - Optional but recommended"
echo ""
echo "To test, see SCREEN_TIME_QUICK_CHECKLIST.md Step 5"
