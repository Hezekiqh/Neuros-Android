# ✅ Screen Time Integration - Quick Checklist

Print this or keep it open while you work! 📋

## 🎯 STEP 1: Add Files to Xcode (5 min)

### Open Xcode
- [ ] Open Terminal
- [ ] `cd /Users/hezekiahhopkins/Phoenix/ios`
- [ ] `open NeuroHero.xcworkspace`

### Add Swift Files
- [ ] Right-click `NeuroHero` folder in Project Navigator
- [ ] Select "Add Files to 'NeuroHero'..."
- [ ] Navigate to `NeuroHero` folder
- [ ] Select these 4 files:
  - [ ] `PhoenixAppBlocker.swift`
  - [ ] `PhoenixAppBlocker.m`
  - [ ] `AppSelectionModule.swift`
  - [ ] `AppSelectionModule.m`
- [ ] ⚠️ UNCHECK "Copy items if needed"
- [ ] ✅ CHECK "NeuroHero" under targets
- [ ] Click "Add"

### Verify Files Added
- [ ] See all 4 files in Project Navigator
- [ ] Files show NeuroHero target membership
- [ ] Files are NOT in blue folder (would mean reference only)

## 🔐 STEP 2: Enable Family Controls (2 min)

### In Xcode
- [ ] Click `NeuroHero` project (top of navigator)
- [ ] Select `NeuroHero` target (not extension)
- [ ] Click "Signing & Capabilities" tab
- [ ] Click "+ Capability" button
- [ ] Search for "Family Controls"
- [ ] Double-click "Family Controls"
- [ ] Verify it appears in capabilities list

### Verify Entitlement
- [ ] Open `NeuroHero.entitlements`
- [ ] Should see `com.apple.developer.family-controls` = YES
- [ ] If not there, add it manually

## 📝 STEP 3: Add Usage Description (Optional, 2 min)

### In Info.plist
- [ ] Open `Info.plist` in Xcode
- [ ] Right-click → Add Row
- [ ] Key: `NSFamilyControlsUsageDescription`
- [ ] Value: `This app uses Screen Time controls to help you focus by blocking distracting apps until you complete your routines and actions.`

## 🏗️ STEP 4: Rebuild App (5-10 min)

### Option A: Use Helper Script
- [ ] `cd /Users/hezekiahhopkins/Phoenix`
- [ ] `./rebuild_screentime.sh`
- [ ] Choose option 1, 2, or 3
- [ ] Wait for build to complete

### Option B: Manual Rebuild
- [ ] `cd /Users/hezekiahhopkins/Phoenix/ios`
- [ ] `rm -rf build Pods Podfile.lock`
- [ ] `pod install`
- [ ] `cd ..`
- [ ] `npx expo run:ios` (or `npx react-native run:ios`)

### Verify Build Success
- [ ] No build errors in Xcode/terminal
- [ ] App launches on device/simulator
- [ ] No red screen errors

## 🧪 STEP 5: Test Integration (5 min)

### Test Authorization
- [ ] Open app
- [ ] Navigate to Screen Time tab
- [ ] Find "APP BLOCKING" section
- [ ] Tap to expand it
- [ ] Toggle switch to ON
- [ ] **Expected:** iOS shows "Allow Screen Time Access?" dialog
- [ ] Tap "Allow"
- [ ] **Expected:** See "🛡️ App Blocking Enabled" alert
- [ ] Tap "Got It!"
- [ ] **Expected:** Section stays expanded

### Test App Selection
- [ ] Tap "SELECT APPS (0)" button
- [ ] **Expected:** Native iOS picker appears
- [ ] Select 2-3 apps (e.g., Instagram, TikTok)
- [ ] Tap "Done"
- [ ] **Expected:** See "Apps Selected" alert with count
- [ ] Tap "OK"
- [ ] **Expected:** Button now shows "SELECT APPS (3)"

### Test Blocking
- [ ] Exit your app (go to home screen)
- [ ] Try to open one of the selected apps
- [ ] **Expected:** See iOS blocking shield
- [ ] Return to your app

### Test Session
- [ ] Complete an action/routine to earn time
- [ ] Tap "Unlock Screen Time"
- [ ] Enter minutes, tap "UNLOCK"
- [ ] Tap "START ENJOYING"
- [ ] Exit your app
- [ ] Try to open blocked app
- [ ] **Expected:** App opens normally
- [ ] Wait for session to end
- [ ] Try to open app again
- [ ] **Expected:** Blocked again

### Test Disable
- [ ] Return to Screen Time tab
- [ ] Toggle switch to OFF
- [ ] **Expected:** No dialog (already authorized)
- [ ] Exit app, try to open blocked app
- [ ] **Expected:** Opens normally (no longer blocked)

## 🐛 STEP 6: Check Console Logs

### Look for These Logs
- [ ] 🔐 "Requesting Screen Time authorization..."
- [ ] ✅ "Screen Time authorization granted!"
- [ ] 📱 "Opening app selection picker..."
- [ ] ✅ "Selected X apps to block"
- [ ] 🛡️ "Blocking selected apps"
- [ ] 🔓 "Disabling app blocking..."

### If You See Errors
- [ ] ❌ "PhoenixAppBlocker module not found"
  - → Files not added to Xcode or not rebuilt
- [ ] ❌ "Screen Time authorization denied"
  - → User declined permission, try again
- [ ] ❌ "Family Controls capability not found"
  - → Capability not enabled in Xcode

## 📊 SUCCESS INDICATORS

You know it's working when you see ALL of these:

✅ **Permission Dialog**
- iOS native dialog appears
- Says "Allow Screen Time Access?"
- Has "Don't Allow" and "Allow" buttons

✅ **App Picker**
- Full-screen native iOS UI
- Shows real apps installed on device
- Can select/deselect apps
- Has "Cancel" and "Done" buttons

✅ **Actual Blocking**
- Trying to open blocked app shows shield
- Shield says app is blocked
- Can't bypass it (that's the point!)

✅ **Session Control**
- Apps unblock when session starts
- Apps re-block when session ends
- Toggle OFF unblocks everything

✅ **Console Logs**
- See emoji-tagged logs for each operation
- No errors or warnings
- Clear flow of operations

## 🎉 YOU'RE DONE WHEN...

- [✓] All tests pass
- [✓] Apps actually block
- [✓] Session control works
- [✓] No console errors
- [✓] Toggle ON/OFF works smoothly

## 📞 NEED HELP?

### Check These First:
1. Files in Xcode Project Navigator? → Add them
2. Family Controls in Capabilities? → Enable it
3. Testing on real device? → Simulator might not work fully
4. Console logs show errors? → Read the error message

### Documentation:
- Full guide: `SCREEN_TIME_APPLE_INTEGRATION_GUIDE.md`
- Code changes: `SCREEN_TIME_CODE_CHANGES.md`
- Flow diagrams: `SCREEN_TIME_FLOW_DIAGRAM.md`
- Summary: `SCREEN_TIME_INTEGRATION_SUMMARY.md`

## ⏱️ TIME ESTIMATE

- Step 1 (Add files): 5 min
- Step 2 (Enable capability): 2 min
- Step 3 (Usage description): 2 min
- Step 4 (Rebuild): 5-10 min
- Step 5 (Testing): 5 min
- **Total: 19-24 minutes**

---

**Current Status:** ⬜ Not Started | 🟡 In Progress | ✅ Complete

Go get 'em! 🚀
