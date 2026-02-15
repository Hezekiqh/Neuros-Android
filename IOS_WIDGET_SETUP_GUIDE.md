# iOS Home Screen Widget Setup Guide 📱

## Overview
This guide will help you add the App Blocker widget to your Phoenix app so users can see their blocking stats on their iPhone home screen!

---

## Files Created ✅

```
ios/PhoenixWidget/
├── PhoenixWidgetBundle.swift    # Widget entry point
├── AppBlockerWidget.swift       # Widget configuration & data provider
├── AppBlockerWidgetView.swift   # Widget UI (Duolingo-style!)
├── Info.plist                   # Widget metadata
└── PhoenixWidget.entitlements   # App Group permissions
```

---

## Xcode Setup Steps 🔧

### Step 1: Open Project in Xcode

```bash
cd /Users/hezekiahhopkins/Phoenix/ios
open Phoenix.xcworkspace
```

### Step 2: Add Widget Extension Target

1. In Xcode menu: **File → New → Target**
2. Search for **"Widget Extension"**
3. Click **Next**
4. Configure:
   - **Product Name**: `PhoenixWidget`
   - **Team**: Select your team
   - **Bundle Identifier**: `com.yourcompany.phoenix.widget`
   - **Include Configuration Intent**: ❌ **UNCHECK** this
   - **Include Live Activity**: ❌ **UNCHECK** this
5. Click **Finish**
6. If asked to activate scheme, click **Activate**

### Step 3: Delete Auto-Generated Files

Xcode creates template files. Delete them:
1. In the Project Navigator, expand **PhoenixWidget** folder
2. Delete these auto-generated files:
   - `PhoenixWidget.swift`
   - `PhoenixWidgetLiveActivity.swift` (if exists)
   - `AppIntent.swift` (if exists)
3. When asked, choose **Move to Trash**

### Step 4: Add Your Widget Files

1. Right-click on **PhoenixWidget** folder in Project Navigator
2. Select **Add Files to "Phoenix"...**
3. Navigate to `ios/PhoenixWidget/`
4. Select ALL these files:
   - `PhoenixWidgetBundle.swift`
   - `AppBlockerWidget.swift`
   - `AppBlockerWidgetView.swift`
5. Make sure **"Copy items if needed"** is ❌ UNCHECKED
6. Make sure **PhoenixWidget** target is ✅ CHECKED
7. Click **Add**

### Step 5: Configure App Groups

#### For Main App Target:
1. Select **Phoenix** project in Navigator
2. Select **Phoenix** target (your main app)
3. Go to **Signing & Capabilities** tab
4. Click **+ Capability**
5. Search and add **App Groups**
6. Click **+** under App Groups
7. Enter: `group.com.phoenix.app`
8. Click **OK**

#### For Widget Target:
1. Select **PhoenixWidget** target
2. Go to **Signing & Capabilities** tab
3. Click **+ Capability**
4. Add **App Groups**
5. Check the SAME group: `group.com.phoenix.app`

### Step 6: Set Deployment Target

1. Select **PhoenixWidget** target
2. Go to **General** tab
3. Set **Minimum Deployments** → iOS **17.0** (or match your main app)

### Step 7: Build & Test

1. Select your device/simulator
2. Select **PhoenixWidget** scheme (dropdown next to play button)
3. Press **Cmd + B** to build
4. If successful, switch back to **Phoenix** scheme
5. Run your app

### Step 8: Add Widget to Home Screen

1. On iPhone/Simulator, go to Home Screen
2. Long-press on empty area
3. Tap **+** in top-left corner
4. Search for **"Phoenix"** or **"App Blocker"**
5. Choose **Small** or **Medium** size
6. Tap **Add Widget**

---

## Connect React Native to Widget 🔗

For the widget to show real data, you need to share data between your React Native app and the widget.

### Install the Package

```bash
npm install react-native-shared-group-preferences
cd ios && pod install && cd ..
```

### Update ScreenTimeContext.js

Add this code to share data with the widget:

```javascript
import { Platform } from 'react-native';

// At the top of your ScreenTimeProvider component, add:
useEffect(() => {
  const shareDataWithWidget = async () => {
    if (Platform.OS !== 'ios') return;
    
    try {
      const SharedGroupPreferences = require('react-native-shared-group-preferences').default;
      const appGroup = 'group.com.phoenix.app';
      
      await SharedGroupPreferences.setItem(
        'blockerTimerSeconds',
        String(blockerTimerSeconds),
        appGroup
      );
      
      await SharedGroupPreferences.setItem(
        'unblockedSessionSeconds', 
        String(unblockedSessionSeconds),
        appGroup
      );
      
      // Trigger widget refresh
      const WidgetKit = require('react-native-widgetkit');
      WidgetKit.reloadAllTimelines();
      
      console.log('✅ Widget data updated');
    } catch (error) {
      console.log('Widget update skipped:', error.message);
    }
  };
  
  shareDataWithWidget();
}, [blockerTimerSeconds, unblockedSessionSeconds]);
```

### Optional: Install WidgetKit for Force Refresh

```bash
npm install react-native-widgetkit
cd ios && pod install && cd ..
```

---

## Widget Sizes 📐

### Small Widget (systemSmall)
- Shows blocked time prominently
- Progress bar at bottom
- Percentages displayed
- Perfect for quick glance

### Medium Widget (systemMedium) - Duolingo Style!
- Side-by-side cards
- **BLOCKED** time on left (cyan/accent color)
- **UNBLOCKED** time on right (red)
- Matches your ScreenTimeScreen design
- Beautiful glow effects

---

## Troubleshooting 🔧

### Widget Shows Placeholder Data
- Data isn't syncing from app
- Check App Group is configured correctly on BOTH targets
- Make sure `react-native-shared-group-preferences` is installed
- Run your React Native app to sync data

### Widget Doesn't Appear in Widget Gallery
- Build failed - check Xcode errors
- Widget target not properly added
- Try Clean Build: **Product → Clean Build Folder**

### Build Errors
- "No such module 'WidgetKit'" - Set deployment target to iOS 14+
- "@main" errors - Make sure only ONE @main exists (in PhoenixWidgetBundle.swift)

### Signing Issues
- Both targets need same Team
- App Groups must match exactly: `group.com.phoenix.app`

---

## What It Looks Like 🎨

### Medium Widget (Duolingo-Style):
```
┌─────────────────────────────────────────────┐
│                                             │
│  ┌─────────────────┐  ┌─────────────────┐  │
│  │  🛡️ BLOCKED     │  │  🔓 UNBLOCKED   │  │
│  │                 │  │                 │  │
│  │    7h 34m      │  │     45m 30s    │  │
│  │                 │  │                 │  │
│  │     TOTAL      │  │     TOTAL      │  │
│  │  ▬▬▬▬▬▬▬▬▬▬   │  │  ▬▬▬▬▬▬▬▬▬▬   │  │
│  └─────────────────┘  └─────────────────┘  │
│                                             │
└─────────────────────────────────────────────┘
```

### Small Widget:
```
┌──────────────┐
│ 🛡️ BLOCKER   │
│              │
│   4h 30m    │
│   BLOCKED   │
│              │
│ ▬▬▬▬▬░░░░░  │
│ 80%    20%  │
└──────────────┘
```

---

## Colors Used 🎨

- **Accent/Blocked**: `#00bfff` (Cyan)
- **Unblocked**: `#ff4444` (Red)
- **Background**: Dark gradient (matches app)
- **Text**: White with various opacities

---

## Summary ✅

1. ✅ Widget files created in `ios/PhoenixWidget/`
2. ⏳ Add Widget Extension target in Xcode
3. ⏳ Configure App Groups on both targets
4. ⏳ Install `react-native-shared-group-preferences`
5. ⏳ Add data sharing code to ScreenTimeContext
6. ⏳ Build and test!

**The widget will look exactly like your ScreenTimeScreen blocking stats, but on the home screen!** 🎉

---

**Created**: December 16, 2025
**Status**: Ready for Xcode setup
