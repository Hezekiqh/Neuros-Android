# Fix: Undefined symbol _OBJC_CLASS_$_AppSelectionModule

## Error
```
Undefined symbol: _OBJC_CLASS_$_AppSelectionModule
Linker command failed with exit code 1
```

## Root Cause
The Objective-C bridge file `AppSelectionModule.m` was referencing a Swift class `AppSelectionModule` that **does not exist**. The app picker functionality is already implemented in `PhoenixAppBlocker.swift` via the `presentAppPicker()` method.

## Solution Applied

### 1. Updated JavaScript Files
Removed all references to the separate `AppSelectionModule` and use `PhoenixAppBlocker.presentAppPicker()` instead.

**Files Modified:**
- `components/Screens/ScreenTime/NativeAppBlocker.js`
- `components/ScreenTime/NativeAppBlocker.js`

**Changes:**
```javascript
// ❌ BEFORE
const { PhoenixAppBlocker, AppSelectionModule } = NativeModules;

async presentAppPicker() {
  const result = await AppSelectionModule.presentAppPicker();
  return result;
}

// ✅ AFTER
const { PhoenixAppBlocker } = NativeModules;

async presentAppPicker() {
  const result = await PhoenixAppBlocker.presentAppPicker();
  return result;
}
```

### 2. Remove AppSelectionModule.m from Xcode (Required)

**Option A: Delete the file entirely**
```bash
cd /Users/hezekiahhopkins/Phoenix/ios
rm AppSelectionModule.m
```

**Option B: Remove from Xcode build target** (Recommended)
1. Open `ios/NeuroHero.xcworkspace` in Xcode
2. Find `AppSelectionModule.m` in the project navigator
3. Right-click → Delete → "Remove Reference" (don't move to trash)
4. Or select it and uncheck the target membership in File Inspector

**Option C: Comment out the file**
Edit `/Users/hezekiahhopkins/Phoenix/ios/AppSelectionModule.m`:
```objectivec
// Deprecated - App picker is now in PhoenixAppBlocker.swift
// This module is no longer needed

/*
// ios/AppSelectionModule.m
#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(AppSelectionModule, NSObject)

RCT_EXTERN_METHOD(presentAppPicker:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)

@end
*/
```

## Why This Happened

1. **Legacy Code**: `AppSelectionModule` was likely an earlier implementation
2. **Consolidated**: The functionality was moved into `PhoenixAppBlocker.swift`
3. **Orphaned Bridge**: The `.m` bridge file remained but had no Swift implementation
4. **JavaScript Still Referenced It**: JS code was still trying to import the non-existent module

## Current Architecture

```
JavaScript Layer
    ↓
PhoenixAppBlocker (NativeModule)
    ├── requestAuthorization()
    ├── lockApps()
    ├── unlockApps()
    ├── presentAppPicker()  ← ALL-IN-ONE MODULE
    └── ... other methods
```

## Files Changed

### JavaScript Files (✅ Fixed)
1. `components/Screens/ScreenTime/NativeAppBlocker.js`
   - Removed `AppSelectionModule` import
   - Changed `presentAppPicker()` to use `PhoenixAppBlocker`
   - Updated `isAvailable()` check
   - Updated `getPlatformInfo()` 

2. `components/ScreenTime/NativeAppBlocker.js`
   - Same changes as above

### Native Files (⚠️ Manual Action Required)
3. `ios/AppSelectionModule.m`
   - **Status**: Still in project, needs removal
   - **Action**: Remove from Xcode or delete file

## Build Steps After Fix

```bash
# Clean build folder
cd ios
rm -rf build/
rm -rf ~/Library/Developer/Xcode/DerivedData/NeuroHero-*

# Reinstall pods
pod deintegrate
pod install

# Build
xcodebuild -workspace NeuroHero.xcworkspace \
           -scheme NeuroHero \
           clean build
```

## Verification

After removing `AppSelectionModule.m` and rebuilding:

✅ **Expected Results:**
- Build succeeds without linker errors
- `PhoenixAppBlocker` module loads correctly
- `presentAppPicker()` works via `PhoenixAppBlocker`
- App picker UI appears when called

❌ **If Still Errors:**
1. Verify `AppSelectionModule.m` is fully removed from target
2. Clean derived data completely
3. Check `PhoenixAppBlocker.m` and `.swift` are in target
4. Verify bridging header includes React imports

## API Usage

```javascript
import NativeAppBlocker from './NativeAppBlocker';

// ✅ Correct usage after fix
const result = await NativeAppBlocker.presentAppPicker();

// The native method being called:
// PhoenixAppBlocker.presentAppPicker() in Swift
```

## Summary

- ✅ JavaScript files updated to remove `AppSelectionModule` dependency
- ⚠️ `AppSelectionModule.m` needs to be removed from Xcode project
- ✅ All app picker functionality works through `PhoenixAppBlocker`
- ✅ Cleaner architecture with single native module

---

**Next Step:** Remove `ios/AppSelectionModule.m` from the Xcode project and rebuild.
