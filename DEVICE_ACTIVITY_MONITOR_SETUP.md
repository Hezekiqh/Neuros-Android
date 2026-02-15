# DeviceActivityMonitor Extension Setup Guide

This guide explains how to add the DeviceActivityMonitor extension to your Phoenix/Neuros app. This extension enables **Opal-style "kick out" behavior** - shields appear while users are INSIDE blocked apps when their timer expires.

## What This Does

Without DeviceActivityMonitor:
- Shields only appear when users TRY TO OPEN a blocked app
- If timer expires while user is inside Instagram, they can stay forever

With DeviceActivityMonitor:
- Shields appear IMMEDIATELY when timer expires
- Even if user is currently scrolling Instagram
- Creates the "kicked out" experience like Opal

## Files Created

```
ios/
├── PhoenixDeviceActivityMonitor/
│   ├── DeviceActivityMonitorExtension.swift   # Main extension code
│   ├── Info.plist                              # Extension config
│   └── PhoenixDeviceActivityMonitor.entitlements
└── PhoenixAppBlocker.swift                     # Updated with monitoring methods
```

## Setup in Xcode

### Step 1: Add the Extension Target

1. Open `Neuros.xcworkspace` in Xcode
2. Select the project in the navigator (top left)
3. Click the **+** button at the bottom of the targets list
4. Search for **"Device Activity Monitor Extension"**
5. Click **Next**
6. Set Product Name: `PhoenixDeviceActivityMonitor`
7. Set Bundle Identifier: `com.hezekiah.phoenix.DeviceActivityMonitor`
8. Click **Finish**

### Step 2: Replace Generated Files

The extension wizard creates placeholder files. Replace them with our implementation:

1. Delete the auto-generated `DeviceActivityMonitorExtension.swift` in the new target
2. Drag `ios/PhoenixDeviceActivityMonitor/DeviceActivityMonitorExtension.swift` into the target
3. Make sure "Copy items if needed" is **unchecked**
4. Make sure only `PhoenixDeviceActivityMonitor` target is checked

### Step 3: Configure Info.plist

Replace the extension's Info.plist content with:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>NSExtension</key>
    <dict>
        <key>NSExtensionPointIdentifier</key>
        <string>com.apple.deviceactivity.monitor</string>
        <key>NSExtensionPrincipalClass</key>
        <string>$(PRODUCT_MODULE_NAME).DeviceActivityMonitorExtension</string>
    </dict>
    <key>MinimumOSVersion</key>
    <string>16.0</string>
</dict>
</plist>
```

### Step 4: Configure Entitlements

1. Select the `PhoenixDeviceActivityMonitor` target
2. Go to **Signing & Capabilities** tab
3. Click **+ Capability**
4. Add **Family Controls**
5. Add **App Groups** → add `group.com.hezekiah.phoenix`

Or use the entitlements file at `ios/PhoenixDeviceActivityMonitor/PhoenixDeviceActivityMonitor.entitlements`

### Step 5: Link Required Frameworks

1. Select `PhoenixDeviceActivityMonitor` target
2. Go to **Build Phases** → **Link Binary With Libraries**
3. Add:
   - `DeviceActivity.framework`
   - `ManagedSettings.framework`
   - `FamilyControls.framework`
   - `UserNotifications.framework`

### Step 6: Build Settings

1. Select `PhoenixDeviceActivityMonitor` target
2. Go to **Build Settings**
3. Set **iOS Deployment Target** to `16.0` or higher
4. Ensure **Swift Language Version** matches main app

### Step 7: Add to Main Target Dependencies

1. Select `NeuroHero` (or main app) target
2. Go to **Build Phases** → **Target Dependencies**
3. Add `PhoenixDeviceActivityMonitor`

### Step 8: Embed Extension

1. Select `NeuroHero` target
2. Go to **Build Phases** → **Embed Foundation Extensions**
   (or create if it doesn't exist: **+ → New Copy Files Phase**)
3. Set Destination: **PlugIns**
4. Add `PhoenixDeviceActivityMonitor.appex`

## How It Works

### Flow:

1. **User starts screen time session** → `startSession()` in ScreenTimeContext
2. **NativeAppBlocker.startActivityMonitoring()** schedules DeviceActivity monitoring
3. **User uses blocked apps** → Extension tracks usage in background
4. **Timer expires** → Extension's `eventDidReachThreshold()` is called
5. **Extension immediately applies shields** → Blocking overlay appears!
6. **User gets kicked out** → Shield covers the app they were using

### API Methods (JavaScript):

```javascript
import NativeAppBlocker from './NativeAppBlocker';

// Start monitoring for 30 minutes, warn 5 minutes before end
await NativeAppBlocker.startActivityMonitoring(30, 5);

// Check monitoring status
const status = await NativeAppBlocker.getActivityMonitoringStatus();
// { isMonitoring: true, endTime: 1736369147000 }

// Check if timer expired while in app
const expired = await NativeAppBlocker.checkTimerExpiredInApp();
// { timerExpiredWhileInApp: true }

// Stop monitoring
await NativeAppBlocker.stopActivityMonitoring();
```

### API Methods (Swift - Native):

```swift
// Start monitoring with duration and warning
PhoenixAppBlocker.startMonitoringWithDuration(30, warningMinutes: 5)

// Stop monitoring
PhoenixAppBlocker.stopMonitoring()

// Get status
PhoenixAppBlocker.getMonitoringStatus()
```

## Troubleshooting

### Extension not being called

1. Make sure Family Controls authorization is granted
2. Check that app groups are configured correctly
3. Verify the extension is embedded in the main app
4. Check device console for extension logs (filter by "DeviceActivityMonitor")

### Shields not appearing

1. Verify apps are selected with `presentAppPicker()`
2. Check that selection is synced to shared defaults
3. Ensure `group.com.hezekiah.phoenix` app group is in both targets

### Build errors

1. Clean build folder: Product → Clean Build Folder
2. Delete DerivedData: `rm -rf ~/Library/Developer/Xcode/DerivedData`
3. Run `pod install` again

## Testing

1. Build and run on a real device (extensions don't work in simulator)
2. Grant Family Controls permission
3. Select apps to block
4. Start a short session (e.g., 1 minute)
5. Open one of the blocked apps
6. Wait for timer to expire
7. Shield should appear while you're IN the app! 🎉

## Notes

- DeviceActivityMonitor runs as a separate process
- It has very limited memory/CPU - keep code minimal
- Communication happens through UserDefaults app groups
- The extension can only run when Family Controls is authorized
