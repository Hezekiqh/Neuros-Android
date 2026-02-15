# Focus Mode Live Activities - Complete Setup Guide

This guide explains how to complete the setup for Focus Mode Live Activities in the Phoenix app.

## Overview

Live Activities display a real-time "Focus Mode" experience on the Lock Screen and Dynamic Island when users start a routine. The activity shows:
- Routine name and progress
- Current step name
- Step progress (e.g., "Step 2/5")
- Live timer
- Mood indicator emoji

## Files Created

### JavaScript Layer
- `src/native/FocusModeLiveActivity.js` - JavaScript wrapper for React Native
- `contexts/FocusModeContext.js` - Updated with Live Activity integration

### Swift/iOS Layer
- `ios/NeuroHero/FocusModeLiveActivityModule.swift` - Native module for React Native bridge
- `ios/NeuroHero/FocusModeLiveActivityModule.m` - Objective-C bridge file
- `ios/Shared/SharedFocusModeAttributes.swift` - Shared data model
- `ios/FocusModeWidget/FocusModeWidgetBundle.swift` - Widget extension entry point
- `ios/FocusModeWidget/FocusModeLiveActivity.swift` - SwiftUI Live Activity views
- `ios/FocusModeWidget/FocusModeActivityAttributes.swift` - Note file (uses shared)
- `ios/FocusModeWidget/Info.plist` - Widget extension configuration
- `ios/FocusModeWidget/FocusModeWidget.entitlements` - App group entitlements

### Updated Files
- `ios/NeuroHero.entitlements` - Added app groups
- `ios/NeuroHero/Info.plist` - Added `NSSupportsLiveActivities`

## Xcode Setup Required

### Step 1: Add Widget Extension Target

1. Open `ios/NeuroHero.xcworkspace` in Xcode
2. File → New → Target
3. Select "Widget Extension" under iOS
4. Configure:
   - Product Name: `FocusModeWidget`
   - Team: Your development team
   - Bundle Identifier: `com.hezekiah.phoenix.FocusModeWidget`
   - Include Live Activity: ✅ (checked)
   - Include Configuration App Intent: ❌ (unchecked)
5. Click "Finish"
6. When prompted to activate the scheme, click "Activate"

### Step 2: Replace Generated Files

Xcode will create template files. Replace them with the files created in this project:

1. Delete the auto-generated Swift files in the FocusModeWidget folder
2. Add to the FocusModeWidget target:
   - `ios/FocusModeWidget/FocusModeWidgetBundle.swift`
   - `ios/FocusModeWidget/FocusModeLiveActivity.swift`
   - `ios/Shared/SharedFocusModeAttributes.swift` (add to BOTH targets)

### Step 3: Configure the Shared Attributes

The `SharedFocusModeAttributes.swift` file must be included in **BOTH** targets:

1. Select `SharedFocusModeAttributes.swift` in the Project Navigator
2. In the File Inspector (right panel), under "Target Membership":
   - ✅ NeuroHero (main app)
   - ✅ FocusModeWidget (widget extension)

### Step 4: Update Widget Extension Info.plist

Replace the auto-generated Info.plist with `ios/FocusModeWidget/Info.plist`

### Step 5: Add Entitlements

1. Select the FocusModeWidget target
2. Go to Signing & Capabilities
3. Click "+ Capability"
4. Add "App Groups"
5. Add the group: `group.com.phoenixapp.neurohero`

### Step 6: Verify Main App Entitlements

1. Select the NeuroHero target
2. Verify it has:
   - App Groups: `group.com.phoenixapp.neurohero`
   - Push Notifications capability
   - Family Controls capability

### Step 7: Update Minimum Deployment Target

Live Activities require iOS 16.1+. Update both targets:

1. NeuroHero target → Build Settings → iOS Deployment Target → `16.1`
2. FocusModeWidget target → Build Settings → iOS Deployment Target → `16.1`

### Step 8: Build Settings for Widget

1. Select FocusModeWidget target
2. Build Settings:
   - Swift Language Version: `5.0` or higher
   - Enable Modules: `Yes`

## Testing Live Activities

### In Simulator
Live Activities work in the iOS Simulator (iOS 16.1+):
1. Build and run on a device/simulator
2. Start a Focus Mode routine from the app
3. Press the side button to lock the screen
4. You should see the Live Activity on the Lock Screen

### On Physical Device
1. Requires iOS 16.1+ device
2. Go to Settings → Face ID & Passcode → Allow Access When Locked → Live Activities (enable)
3. Run the app and start a routine

## Troubleshooting

### "Live Activities are disabled by user"
- User needs to enable Live Activities in Settings
- Check Settings → [Your App] → Live Activities → Allow

### Activity not appearing
- Check that `NSSupportsLiveActivities` is `true` in Info.plist
- Verify the widget extension is properly signed
- Ensure both targets share the same App Group

### Build errors with ActivityKit
- Make sure deployment target is iOS 16.1+
- Import ActivityKit in Swift files
- Use `@available(iOS 16.1, *)` guards

### Module not found in React Native
- Run `cd ios && pod install`
- Clean build folder (Cmd+Shift+K)
- Rebuild the app

## API Reference

### JavaScript API

```javascript
import FocusModeLiveActivity from '../native/FocusModeLiveActivity';

// Start a Live Activity
await FocusModeLiveActivity.startActivity({
  routineId: 'routine-123',
  routineName: 'Morning Routine',
  steps: [
    { name: 'Meditate', id: 'step-1' },
    { name: 'Exercise', id: 'step-2' },
  ]
});

// Update progress
await FocusModeLiveActivity.updateActivity({
  currentStepIndex: 1,
  currentStepName: 'Exercise',
  nextStepName: 'Shower',
  isPaused: false,
  totalElapsedSeconds: 300
});

// End the activity
await FocusModeLiveActivity.endActivity(true, 600); // completed, total seconds

// Check if activities are enabled
const { enabled } = await FocusModeLiveActivity.areActivitiesEnabled();

// Check if an activity is currently running
const { isActive } = await FocusModeLiveActivity.isActivityActive();
```

## Visual Design

The Live Activity uses Phoenix brand colors:
- Primary Purple: `#7C3AED`
- Fire emoji (🔥) as app icon
- Mood indicators: 🎯 (focused), 🔥 (crushing), 💪 (struggling), 🧘 (resting)

### Lock Screen Layout
```
┌──────────────────────────────────────────┐
│ [🔥]  Morning Routine              🎯   │
│       ┌────────────────────────────┐    │
│       │ Meditate for 5 minutes     │    │
│       └────────────────────────────┘    │
│       Step 2/5              3:45 ⏱     │
└──────────────────────────────────────────┘
```

### Dynamic Island (Expanded)
```
┌─────────────────────────────────────┐
│ 🔥    Morning Routine          🎯  │
│ 2/5   Meditate for 5 minutes  3:45 │
│ ████████░░░░░░░░░░░░░░░░░░░░░░░░░ │
│       Next: Review daily goals     │
└─────────────────────────────────────┘
```

## Future Enhancements

1. **Push-to-Start Token**: Enable remote starting of Live Activities
2. **Interactive Buttons**: Add "Pause" and "Skip" buttons to the Live Activity
3. **Stale Date**: Set activities to become stale after a timeout
4. **Multiple Concurrent Activities**: Support multiple routines running simultaneously
