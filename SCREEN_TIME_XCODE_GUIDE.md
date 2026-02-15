# 🎬 Screen Time Integration - Xcode Step-by-Step Guide

This guide shows you EXACTLY what to click in Xcode. Follow along! 👇

## 📂 PART 1: Adding Files to Xcode Project

### Step 1.1: Open the Workspace
```bash
cd /Users/hezekiahhopkins/Phoenix/ios
open NeuroHero.xcworkspace
```

**What you should see:**
- Xcode opens
- Left sidebar shows "NeuroHero" project
- Blue "NeuroHero" folder with files inside

### Step 1.2: Locate the Target Folder

**In Xcode's left sidebar (Project Navigator):**
1. Look for the blue folder icon labeled "NeuroHero"
2. This folder should contain:
   - AppDelegate.swift
   - WidgetDataManager.swift
   - Images.xcassets
   - Info.plist
   - etc.

### Step 1.3: Add the Files

**Right-click on the "NeuroHero" blue folder:**
1. A context menu appears
2. Click "Add Files to 'NeuroHero'..."

**A file browser appears:**
1. Navigate to: `/Users/hezekiahhopkins/Phoenix/ios/NeuroHero`
2. You should see your files:
   - AppDelegate.swift
   - **PhoenixAppBlocker.swift** ← SELECT THIS
   - **PhoenixAppBlocker.m** ← SELECT THIS
   - **AppSelectionModule.swift** ← SELECT THIS
   - **AppSelectionModule.m** ← SELECT THIS
   - WidgetDataManager.swift
   - etc.

**Select the 4 new files:**
1. Click `PhoenixAppBlocker.swift`
2. Hold ⌘ (Command) key
3. Click `PhoenixAppBlocker.m`
4. Still holding ⌘, click `AppSelectionModule.swift`
5. Still holding ⌘, click `AppSelectionModule.m`
6. All 4 files should be highlighted

**At the bottom of the file browser:**
1. Find "Options" section
2. **UNCHECK** "Copy items if needed" ← IMPORTANT!
   - (Files are already in the folder, we just need references)
3. **CHECK** "Create groups" (should be default)
4. Under "Add to targets":
   - **CHECK** "NeuroHero" ← IMPORTANT!
   - Leave other targets unchecked

**Click "Add" button**

### Step 1.4: Verify Files Were Added

**In Project Navigator (left sidebar):**
- Expand the "NeuroHero" blue folder if collapsed
- You should now see:
  - AppDelegate.swift
  - **AppSelectionModule.m** ← NEW
  - **AppSelectionModule.swift** ← NEW
  - **PhoenixAppBlocker.m** ← NEW
  - **PhoenixAppBlocker.swift** ← NEW
  - WidgetDataManager.swift
  - etc.

**Verify target membership:**
1. Click on `PhoenixAppBlocker.swift`
2. Show File Inspector (right sidebar)
   - If not visible: View menu → Inspectors → Show File Inspector
3. Look for "Target Membership" section
4. Should see: ☑️ NeuroHero
5. Repeat for all 4 files

✅ **Checkpoint:** All 4 files visible in navigator, all have NeuroHero target checked

## 🔐 PART 2: Enable Family Controls Capability

### Step 2.1: Select Project

**In Project Navigator (left sidebar):**
1. Click the very top item (blue document icon labeled "NeuroHero")
   - NOT the blue folder, the top-level project
2. Main editor area changes to project settings

### Step 2.2: Select Target

**In main editor area:**
1. Left side shows "PROJECT" and "TARGETS"
2. Under "TARGETS", click "NeuroHero"
   - NOT "NeuroHero-tvOS"
   - NOT "RoutineWidget"
   - Just "NeuroHero"

### Step 2.3: Go to Signing & Capabilities

**At the top of the main editor:**
1. You'll see tabs: General, Signing & Capabilities, Resource Tags, etc.
2. Click **"Signing & Capabilities"**

### Step 2.4: Add Family Controls Capability

**In the main editor area:**
1. You'll see existing capabilities:
   - Push Notifications
   - App Groups
   - etc.
2. Look for **"+ Capability"** button (usually top left or top right)
3. Click **"+ Capability"**

**A popup appears with capability list:**
1. Search box at top
2. Type: "family"
3. You should see "Family Controls" in the list
4. **Double-click "Family Controls"**

**The popup closes, and:**
1. A new "Family Controls" section appears
2. It should just say "Family Controls" with no settings
   - This is normal! It's just an entitlement, no config needed

### Step 2.5: Verify Entitlement File

**In Project Navigator:**
1. Click on `NeuroHero.entitlements`
2. Main editor shows XML/plist content
3. Look for this entry:
   ```xml
   <key>com.apple.developer.family-controls</key>
   <true/>
   ```
4. If it's there, you're good! ✅

✅ **Checkpoint:** Family Controls appears in capabilities, entitlements file updated

## 📝 PART 3: Add Usage Description (Optional)

### Step 3.1: Open Info.plist

**In Project Navigator:**
1. Find and click `Info.plist`
2. Main editor shows plist editor (key-value pairs)

### Step 3.2: Add New Entry

**In the plist editor:**
1. Hover over any row
2. You'll see a "+" button appear on the right
3. Click the "+" button

**A new row appears:**
1. Key field is editable
2. Type: `NSFamilyControlsUsageDescription`
   - Or use autocomplete to find it
3. Press Enter/Tab

**Value field is now editable:**
1. Type: `This app uses Screen Time controls to help you focus by blocking distracting apps until you complete your routines and actions.`
2. Press Enter

✅ **Checkpoint:** New row in Info.plist with usage description

## 💾 PART 4: Save Everything

**Save all changes:**
1. Press ⌘S (Command-S)
2. Or File → Save

## 🏗️ PART 5: Build the Project

### Option A: Build in Xcode

**In Xcode:**
1. Select your target device from toolbar
   - iPhone simulator or
   - Your connected iPhone
2. Click the "Play" (▶️) button in toolbar
   - Or press ⌘R (Command-R)
3. Wait for build to complete
4. App launches on device

**Watch for errors:**
- Build should succeed
- If you see errors:
  - Red text in bottom panel
  - Click error to see details
  - Common fix: Clean build folder (Product → Clean Build Folder)

### Option B: Build via Command Line

**Close Xcode, then in Terminal:**

```bash
cd /Users/hezekiahhopkins/Phoenix

# Clean
cd ios
rm -rf build
cd ..

# Rebuild pods
cd ios
pod install
cd ..

# Build with Expo
npx expo run:ios

# OR build with React Native CLI
npx react-native run:ios
```

✅ **Checkpoint:** App builds successfully and launches

## 🎯 PART 6: Quick Visual Verification

### In Xcode Project Navigator, you should see:

```
NeuroHero (blue project icon)
└── NeuroHero (blue folder)
    ├── AppDelegate.swift
    ├── AppSelectionModule.m          ← NEW
    ├── AppSelectionModule.swift      ← NEW
    ├── Images.xcassets
    ├── Info.plist                    ← MODIFIED (usage desc)
    ├── NeuroHero-Bridging-Header.h   ← MODIFIED (RCTEventEmitter)
    ├── NeuroHero.entitlements        ← MODIFIED (Family Controls)
    ├── PhoenixAppBlocker.m           ← NEW
    ├── PhoenixAppBlocker.swift       ← NEW
    └── ...other files...
```

### In Signing & Capabilities tab:

```
┌─────────────────────────────────────┐
│ Signing & Capabilities              │
├─────────────────────────────────────┤
│                                     │
│ + Capability    All    Debug Release│
│                                     │
│ ┌─────────────────────────────────┐ │
│ │ Push Notifications              │ │
│ └─────────────────────────────────┘ │
│                                     │
│ ┌─────────────────────────────────┐ │
│ │ App Groups                      │ │
│ │ ☑ group.com.neurohero.phoenix   │ │
│ │ ☑ group.com.phoenix.appblocker  │ │
│ └─────────────────────────────────┘ │
│                                     │
│ ┌─────────────────────────────────┐ │
│ │ Family Controls              ← NEW│ │
│ └─────────────────────────────────┘ │
│                                     │
└─────────────────────────────────────┘
```

## 🚨 Common Xcode Issues

### Issue: "Copy items if needed" was checked
**Problem:** Files are duplicated, changes won't sync
**Fix:**
1. Delete the files from Xcode (select → Delete → Remove References)
2. Add them again with the checkbox UNCHECKED

### Issue: Files show in red
**Problem:** Xcode can't find the files
**Fix:**
1. Check that files actually exist in `ios/NeuroHero/` folder
2. Remove references and re-add with correct path

### Issue: Target membership not checked
**Problem:** Files won't be included in build
**Fix:**
1. Select each file
2. Show File Inspector (right sidebar)
3. Under Target Membership, check "NeuroHero"

### Issue: Family Controls doesn't appear in capabilities
**Problem:** Capability not added properly
**Fix:**
1. Remove capability (hover over it, click X)
2. Add it again (+ Capability → Family Controls)

### Issue: Build fails with "No such module 'FamilyControls'"
**Problem:** Capability not properly linked
**Fix:**
1. Clean build folder (Product → Clean Build Folder)
2. Rebuild project
3. If still fails, delete DerivedData:
   ```bash
   rm -rf ~/Library/Developer/Xcode/DerivedData
   ```

## ✅ Final Verification Checklist

Before moving to testing:

- [ ] All 4 files visible in Project Navigator
- [ ] All 4 files have NeuroHero target checked
- [ ] Files are NOT duplicated (no copy in separate location)
- [ ] Family Controls appears in Signing & Capabilities
- [ ] NeuroHero.entitlements has family-controls key
- [ ] Info.plist has NSFamilyControlsUsageDescription
- [ ] Project builds without errors
- [ ] App launches successfully

## 🎉 You're Ready!

Once all checkboxes are checked above, proceed to testing!

See `SCREEN_TIME_QUICK_CHECKLIST.md` Step 5 for testing instructions.
