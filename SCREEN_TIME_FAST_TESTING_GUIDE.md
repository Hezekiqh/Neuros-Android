# Screen Time Fast Testing Guide
## How to Test Screen Time Changes Without Full Rebuilds

Last Updated: December 12, 2025

---

## 🚀 Quick Testing Methods (Fastest to Slowest)

### 1. **JS Hot Reload** (0 seconds) ⚡️
**Best for:** UI changes, JavaScript logic, calling native methods

**How:**
- Make changes to `.js` files
- Shake device or press `Cmd+D` in simulator
- Select **"Reload"**
- Changes appear instantly!

**What you can test:**
- Button clicks triggering Screen Time methods
- UI layout and styling
- React state management
- Navigation flow

---

### 2. **Watch Xcode Console** (Real-time) 👀
**Best for:** Seeing what's happening in native code without rebuilding

**Setup:**
1. Open Xcode
2. Press `Cmd+Shift+Y` to show Debug Area
3. Run your app from Xcode (`Cmd+R`)
4. Watch for emoji-tagged logs:
   - 🐛 Debug logs (only in DEBUG builds)
   - 🔒 Lock events
   - 🔓 Unlock events
   - 📱 Selection updates
   - ❌ Errors
   - ✅ Success confirmations

**Filter logs:**
```
Type in search box:
- "SCREEN_TIME" - see all debug logs
- "BLOCKING" - see lock/unlock events
- "AUTH" - see authorization events
- "🔒" - see only lock events
```

---

### 3. **Incremental Swift Build** (5-15 seconds) ⚡
**Best for:** Swift code changes that need testing

**How:**
1. Make changes to `.swift` files
2. Press `Cmd+R` in Xcode (NOT full Clean Build)
3. Xcode only recompiles changed files
4. App launches in ~5-15 seconds

**Pro tips:**
- Don't do "Clean Build Folder" unless necessary
- Keep Xcode open while developing
- Use "Build for Running" not "Build for Testing"

---

### 4. **Use Test Methods** (Instant feedback) 🧪

Add this to your JavaScript to test methods instantly:

```javascript
// Test authorization status
const status = await PhoenixAppBlocker.getAuthorizationStatus();
console.log('Auth Status:', status);

// Test blocking status
const blockStatus = await PhoenixAppBlocker.getStatus();
console.log('Block Status:', blockStatus);

// Test lock/unlock
await PhoenixAppBlocker.lockApps();
// Check logs in Xcode console for 🔒

await PhoenixAppBlocker.unlockApps();
// Check logs in Xcode console for 🔓
```

---

## 🔍 Advanced Debugging Techniques

### Console Command Filtering

In Xcode Console, use these filters:

```bash
# See only your app's logs
subsystem:your.bundle.identifier

# Filter by category
[BLOCKING]
[AUTH]
[SCREEN_TIME]

# Filter by emoji
🔒
🔓
🐛
```

### Add Breakpoints

1. Open `PhoenixAppBlocker.swift` in Xcode
2. Click line number to add breakpoint (blue arrow appears)
3. Run app, it will pause at breakpoint
4. Inspect variables in Debug Area

**Useful breakpoint locations:**
- `lockApps()` - line ~55
- `unlockApps()` - line ~70
- `requestAuthorization()` - line ~40

---

## 📊 Testing Workflow Example

### Scenario: Testing if app blocking works

**Step 1:** Check authorization (JS side - Hot Reload)
```javascript
const status = await PhoenixAppBlocker.getAuthorizationStatus();
if (!status.authorized) {
  await PhoenixAppBlocker.requestAuthorization();
}
```

**Step 2:** Open app selector (Swift changes if needed)
```javascript
await PhoenixAppBlocker.openAppSelector();
```
- Watch Xcode console for: `🐛 [SELECTION] openAppSelector() called`

**Step 3:** Test blocking
```javascript
await PhoenixAppBlocker.lockApps();
```
- Watch Xcode console for: `🔒 Apps locked: X apps`
- Check: `🐛 [BLOCKING] Shields successfully applied ✅`

**Step 4:** Verify on device
- Exit to home screen
- Try opening blocked app
- Should see Screen Time shield

---

## 🐛 Debug Logs Reference

All debug logs are prefixed with `🐛` and only appear in DEBUG builds.

### Categories:

| Category | Purpose | Example |
|----------|---------|---------|
| `[INIT]` | Initialization | AppBlockerModel initialized |
| `[AUTH]` | Authorization flow | Authorization result: APPROVED ✅ |
| `[BLOCKING]` | Lock/Unlock operations | Shields successfully applied ✅ |
| `[SELECTION]` | App selection | Selection updated: 5 apps |
| `[SCREEN_TIME]` | General operations | Generic Screen Time logs |

---

## 🎯 Common Testing Scenarios

### 1. Test Authorization Flow
```javascript
// In your React Native app
const testAuth = async () => {
  console.log('Starting auth test...');
  const result = await PhoenixAppBlocker.requestAuthorization();
  console.log('Auth result:', result);
};
```
**Watch in Xcode:**
- `🐛 [AUTH] Requesting authorization...`
- `🐛 [AUTH] Authorization result: APPROVED ✅`

### 2. Test App Selection
```javascript
const testSelection = async () => {
  await PhoenixAppBlocker.openAppSelector();
  // Select apps in UI
  // Check console for selection count
};
```
**Watch in Xcode:**
- `📱 Selection updated: 5 apps, 2 categories`

### 3. Test Blocking/Unblocking
```javascript
const testBlocking = async () => {
  console.log('Locking apps...');
  await PhoenixAppBlocker.lockApps();
  
  await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5s
  
  console.log('Unlocking apps...');
  await PhoenixAppBlocker.unlockApps();
};
```
**Watch in Xcode:**
- `🔒 Apps locked: 5 apps`
- `🔓 Apps unlocked (temporary: false)`

---

## 🏃 Quick Start Debugging Session

1. **Open Xcode** and run app (`Cmd+R`)
2. **Open Console** (`Cmd+Shift+Y`)
3. **Filter by "SCREEN_TIME"** or emoji
4. **Keep Xcode open** on second monitor
5. **Edit JS files** in VS Code
6. **Hot reload** with `Cmd+D` → Reload
7. **Watch console** for native feedback
8. **Edit Swift files** only when needed
9. **Incremental build** with `Cmd+R`

---

## 💡 Pro Tips

1. **Use two monitors**: Xcode console on one, VS Code on other
2. **Keep simulator visible**: See blocking in action immediately
3. **Add more logs**: Use `debugLog()` in Swift for custom debugging
4. **Test on real device**: Screen Time behaves differently than simulator
5. **Use React Native Debugger**: See JS bridge calls in real-time
6. **Create test buttons**: Quick access to test methods
7. **Check UserDefaults**: See persisted state between launches

---

## 🚨 Troubleshooting

### No logs appearing?
- Make sure you're in DEBUG build (not Release)
- Check filter settings in console
- Verify app is running from Xcode, not Metro

### Changes not applying?
- **JS changes**: Did you reload? (`Cmd+D` → Reload)
- **Swift changes**: Did you rebuild? (`Cmd+R` in Xcode)
- **Both**: Try full rebuild (`Cmd+Shift+K` then `Cmd+R`)

### Blocking not working?
- Check authorization: `getAuthorizationStatus()`
- Check selection: Look for `📱 Selection updated` log
- Check shield applied: Look for `🔒 Apps locked` log
- Verify `🐛 [BLOCKING] Shields successfully applied ✅`

---

## 📝 Creating Custom Test Screens

Add a developer menu to your app:

```javascript
// DevMenu.js
import React from 'react';
import { View, Button, Alert } from 'react-native';
import PhoenixAppBlocker from './PhoenixAppBlocker';

export default function DevMenu() {
  return (
    <View style={{ padding: 20 }}>
      <Button title="Check Auth" onPress={async () => {
        const status = await PhoenixAppBlocker.getAuthorizationStatus();
        Alert.alert('Auth Status', JSON.stringify(status, null, 2));
      }}/>
      
      <Button title="Request Auth" onPress={async () => {
        await PhoenixAppBlocker.requestAuthorization();
      }}/>
      
      <Button title="Open Selector" onPress={async () => {
        await PhoenixAppBlocker.openAppSelector();
      }}/>
      
      <Button title="Lock Apps" onPress={async () => {
        await PhoenixAppBlocker.lockApps();
        Alert.alert('Apps Locked', 'Check console for details');
      }}/>
      
      <Button title="Unlock Apps" onPress={async () => {
        await PhoenixAppBlocker.unlockApps();
        Alert.alert('Apps Unlocked', 'Check console for details');
      }}/>
      
      <Button title="Get Status" onPress={async () => {
        const status = await PhoenixAppBlocker.getStatus();
        Alert.alert('Status', JSON.stringify(status, null, 2));
      }}/>
    </View>
  );
}
```

Access with hot reload - no rebuild needed!

---

## 🎉 Summary

**For JS changes**: Hot Reload (instant)
**For Swift changes**: Incremental build (`Cmd+R`, ~10 seconds)
**For debugging**: Watch Xcode console in real-time
**For verification**: Test on device immediately after build

You should rarely need full rebuilds!
