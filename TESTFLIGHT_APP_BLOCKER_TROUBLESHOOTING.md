# TestFlight App Blocker Troubleshooting Guide

## Common Issues and Solutions

### 1. ❌ "App Blocker Not Working"

**Symptoms:**
- Toggle turns on but apps aren't blocked
- No shield appears when opening blocked apps

**Solutions:**

#### A. Check Screen Time Authorization
The user MUST grant Screen Time permission:

1. When opening the app for the first time, a popup should appear asking for Screen Time permission
2. If they denied it, they need to go to:
   - **Settings → Screen Time → [Your App Name]** → Enable

In the app, check if authorized:
```javascript
const { status } = await NativeAppBlocker.checkAuthorizationStatus();
if (status !== 'authorized') {
  // Show prompt to user to enable Screen Time
}
```

#### B. User Must Select Apps to Block
Before blocking works, users MUST pick which apps to block:

1. Go to the Screen Time tab in the app
2. Tap "Select Apps to Block" button
3. Pick at least one app or category
4. Tap "Done"

**Debug:** Check if apps are selected:
```javascript
const { count } = await NativeAppBlocker.getSelectedAppsCount();
console.log('Apps selected:', count);
// If count is 0, no apps are selected!
```

#### C. Toggle Blocking Off and On Again
Sometimes the state gets out of sync:

1. Turn OFF app blocking toggle
2. Wait 2 seconds
3. Turn ON app blocking toggle

### 2. ❌ "Shield Doesn't Appear"

**Symptoms:**
- Blocking is "enabled" but you can still open Instagram/TikTok

**Causes:**
1. **Custom Shield Extension not included in build**
   - Check Xcode: The `PhoenixShieldExtension` target must be included
   - Build Settings → Product → Select "All" to include all targets

2. **App Group mismatch**
   - All extensions must use the same App Group: `group.com.hezekiah.phoenix`
   - Check entitlements files for:
     - Main app (NeuroHero.entitlements)
     - Shield extension (PhoenixShieldExtension.entitlements)
     - Device Activity Monitor (PhoenixDeviceActivityMonitor.entitlements)

3. **Bundle ID mismatch**
   - Shield extension should be: `com.hezekiah.phoenix.ShieldExtension`
   - Device Activity Monitor: `com.hezekiah.phoenix.DeviceActivityMonitor`

### 3. ❌ "Works in Dev but Not TestFlight"

**Common Causes:**

#### A. Push Notifications Environment
The entitlements file had `aps-environment` set to `development`.
For TestFlight/App Store, it should be `production`.

**Fixed:** Updated `NeuroHero.entitlements`:
```xml
<key>aps-environment</key>
<string>production</string>
```

#### B. Extensions Not Embedded
In Xcode:
1. Select main app target
2. General → Frameworks, Libraries, and Embedded Content
3. Make sure extensions are listed
4. Build Phases → Embed App Extensions should include:
   - PhoenixShieldExtension.appex
   - PhoenixDeviceActivityMonitor.appex

#### C. Provisioning Profile Issues
- Each extension needs its own provisioning profile
- They must all have Family Controls capability enabled
- Check Apple Developer Portal → Identifiers

### 4. ❌ "Authorization Popup Never Appears"

**Try:**
1. Delete the app completely from device
2. Go to Settings → Screen Time
3. If there's an entry for the app, remove it
4. Reinstall from TestFlight
5. Open app - authorization popup should appear

**Code check:**
```javascript
// This should trigger the popup:
await NativeAppBlocker.requestAuthorization();
```

### 5. 📱 Debug Logging

Add this to help diagnose issues:
```javascript
// Check everything:
const auth = await NativeAppBlocker.checkAuthorizationStatus();
console.log('Auth status:', auth.status);

const apps = await NativeAppBlocker.getSelectedAppsCount();
console.log('Selected apps:', apps.count);

const blocking = await NativeAppBlocker.isBlockingEnabled();
console.log('Blocking enabled:', blocking);
```

### 6. ⚠️ Important Notes for TestFlight

1. **Screen Time APIs require iOS 15+**
   - Check user's iOS version

2. **Simulator doesn't work**
   - Screen Time APIs only work on physical devices

3. **First-time setup required**
   - User must complete initial Screen Time setup in iOS Settings first
   - Settings → Screen Time → Turn On Screen Time

4. **Family Sharing complications**
   - If user is a child in Family Sharing, a parent may need to approve

### 7. 🔄 Full Reset Procedure

If all else fails, have the user:

1. Delete the app from device
2. Go to Settings → Screen Time → [App Name] → Delete
3. Restart device
4. Install fresh from TestFlight
5. On first open, tap "Allow" for Screen Time permission
6. Go to Screen Time tab → Select Apps → Pick apps → Done
7. Toggle blocking ON

---

## Quick Checklist for Developers

Before uploading to TestFlight:

- [ ] `aps-environment` = `production` in entitlements
- [ ] All extensions have matching App Group
- [ ] Extensions are embedded in main app
- [ ] All targets have correct provisioning profiles
- [ ] Family Controls capability enabled for all targets
- [ ] Tested on physical device (not simulator)
- [ ] Info.plist has `NSFamilyControlsUsageDescription`
