# 🛡️ Screen Time App Blocker - Apple Permissions Integration Guide

Congratulations on receiving Screen Time permissions from Apple! 🎉

This guide will help you complete the integration of the Apple Screen Time API into your app blocker feature.

## 📋 What's Been Done

### 1. Native iOS Modules Created
- ✅ `PhoenixAppBlocker.swift` - Main blocking module
- ✅ `PhoenixAppBlocker.m` - Objective-C bridge
- ✅ `AppSelectionModule.swift` - App picker interface
- ✅ `AppSelectionModule.m` - Objective-C bridge

### 2. Entitlements & Permissions
- ✅ Added Family Controls capability to `NeuroHero.entitlements`
- ✅ Updated bridging header to include RCTEventEmitter

### 3. React Native Integration
- ✅ Updated `ScreenTimeContext.js` with better authorization handling
- ✅ Removed beta tester alert from `ScreenTimeScreen.js`
- ✅ Added success/error feedback for authorization

## 🔧 Steps to Complete

### Step 1: Add Files to Xcode Project

You need to add the new Swift and Objective-C files to your Xcode project:

1. Open `Phoenix/ios/NeuroHero.xcworkspace` in Xcode
2. Right-click on the `NeuroHero` folder in the Project Navigator
3. Select "Add Files to 'NeuroHero'..."
4. Add these files:
   - `PhoenixAppBlocker.swift`
   - `PhoenixAppBlocker.m`
   - `AppSelectionModule.swift`
   - `AppSelectionModule.m`
5. Make sure "Copy items if needed" is UNCHECKED (they're already in the folder)
6. Make sure "NeuroHero" is checked under "Add to targets"

### Step 2: Enable Family Controls in Xcode

1. In Xcode, select the `NeuroHero` project (top of navigator)
2. Select the `NeuroHero` target
3. Go to "Signing & Capabilities" tab
4. Click "+ Capability"
5. Add "Family Controls"
6. Verify the capability appears in the list

### Step 3: Update Info.plist (Optional but Recommended)

Add a usage description for Screen Time (helps with App Store review):

1. Open `ios/NeuroHero/Info.plist` in Xcode
2. Add a new key: `NSFamilyControlsUsageDescription`
3. Set the value to something like:
   ```
   This app uses Screen Time controls to help you focus by blocking distracting apps until you complete your routines and actions.
   ```

### Step 4: Rebuild the iOS App

Since you've added new native modules, you need to rebuild:

```bash
# Clean the build folder
cd ios
rm -rf build
cd ..

# Reinstall pods (if using CocoaPods)
cd ios
pod install
cd ..

# Rebuild the app
npx expo run:ios
# or
npx react-native run-ios
```

### Step 5: Test the Flow

1. **Enable App Blocking**:
   - Open the app and go to Screen Time screen
   - Expand the "APP BLOCKING" section
   - Toggle the switch ON
   - You should see a permission prompt from iOS
   - Grant the permission

2. **Select Apps to Block**:
   - After enabling, tap "SELECT APPS"
   - You should see Apple's Family Activity Picker
   - Select some apps (e.g., Instagram, TikTok, etc.)
   - Tap "Done"
   - You should see a confirmation with the number of apps selected

3. **Test Blocking**:
   - The selected apps should now be blocked
   - Try opening one of the selected apps
   - You should see a blocking shield

4. **Start a Session**:
   - Complete some actions/routines to earn screen time
   - Start a session with your earned minutes
   - The blocked apps should become accessible
   - When the session ends, they should be blocked again

## 🐛 Troubleshooting

### "PhoenixAppBlocker module not found"
- Make sure the files are added to the Xcode project
- Rebuild the app from scratch
- Check that the bridging header includes all necessary imports

### "Family Controls capability not found"
- Verify in Xcode's Signing & Capabilities that Family Controls is enabled
- Check that your provisioning profile includes the capability
- You may need to regenerate your provisioning profile in Apple Developer portal

### App picker doesn't show
- Check console logs for error messages
- Ensure authorization was granted first
- Try requesting authorization again

### Apps aren't actually blocked
- Verify the `ManagedSettingsStore` is properly setting shields
- Check that app tokens are being saved correctly
- Make sure blocking is active and no session is running

## 📱 User Experience Flow

### First Time Use:
1. User toggles App Blocking ON
2. iOS shows Screen Time permission dialog
3. User grants permission
4. Alert shows "🛡️ App Blocking Enabled" with instructions
5. User taps "SELECT APPS"
6. Family Activity Picker appears
7. User selects apps and taps Done
8. Apps are now blocked

### Regular Use:
1. Apps stay blocked until user starts a session
2. User completes actions/routines to earn screen time
3. User starts session with earned minutes
4. Blocked apps become accessible
5. Session ends → apps blocked again

## 🔒 Privacy & App Store Review Notes

Since you received Screen Time permissions from Apple, make sure:

1. **Privacy Policy**: Update your privacy policy to mention Screen Time usage
2. **App Store Description**: Clearly explain the app blocking feature
3. **Review Notes**: In your next submission, mention that you have Family Controls approval
4. **User Consent**: The permission dialog makes the purpose clear to users

## 📝 Next Steps

After basic blocking works, you can enhance it:

1. **DeviceActivity Monitoring**: Track actual app usage time
2. **Custom Shield UI**: Show your own blocking screen with motivation
3. **Smart Scheduling**: Auto-block apps during certain times
4. **Analytics**: Track which apps users block most often

## 💡 Tips

- Test thoroughly on a real device (Screen Time API doesn't work well in simulator)
- Start with blocking just 1-2 apps to verify the flow works
- Check Xcode console for helpful debug logs (marked with emojis)
- The ManagedSettings store persists across app launches

## 🎉 You're Almost There!

Once you complete Steps 1-4 above, your app blocking feature will be fully functional with real Apple Screen Time controls. This is a huge milestone! 🚀

If you encounter any issues, check the console logs - I've added plenty of debugging messages with emojis to help you track the flow.
