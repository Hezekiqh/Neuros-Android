# 🎯 Screen Time Integration - Visual Flow Diagram

## 📱 User Flow

```
┌─────────────────────────────────────────────────────────┐
│  ScreenTimeScreen.js (User Interface)                   │
│  ┌───────────────────────────────────────────────────┐  │
│  │  APP BLOCKING                                     │  │
│  │  ┌─────────┐                                      │  │
│  │  │ Toggle  │ ◄── User taps here                   │  │
│  │  └────┬────┘                                      │  │
│  └───────┼────────────────────────────────────────────┘  │
└──────────┼───────────────────────────────────────────────┘
           │
           ▼
┌─────────────────────────────────────────────────────────┐
│  ScreenTimeContext.js (Business Logic)                  │
│                                                          │
│  toggleBlocking(true)                                    │
│  ├── Check Platform === iOS                             │
│  ├── Call NativeAppBlocker.requestAuthorization()       │
│  └── Handle result                                       │
│      ├── ✅ Success: Enable blocking, return success    │
│      └── ❌ Denied: Return error                         │
└──────────┬───────────────────────────────────────────────┘
           │
           ▼
┌─────────────────────────────────────────────────────────┐
│  NativeAppBlocker.js (JS Bridge)                        │
│                                                          │
│  requestAuthorization()                                  │
│  └── Forwards to Native Module                          │
└──────────┬───────────────────────────────────────────────┘
           │
           ▼
┌─────────────────────────────────────────────────────────┐
│  PhoenixAppBlocker.m (Obj-C Bridge)                     │
│                                                          │
│  RCT_EXTERN_METHOD(requestAuthorization:...)            │
│  └── Bridges to Swift                                   │
└──────────┬───────────────────────────────────────────────┘
           │
           ▼
┌─────────────────────────────────────────────────────────┐
│  PhoenixAppBlocker.swift (Native iOS)                   │
│                                                          │
│  @objc func requestAuthorization(...)                   │
│  ├── AuthorizationCenter.shared                         │
│  ├── .requestAuthorization(for: .individual)            │
│  └── Return result to JS                                │
└──────────┬───────────────────────────────────────────────┘
           │
           ▼
┌─────────────────────────────────────────────────────────┐
│  iOS System                                              │
│  ┌───────────────────────────────────────────────────┐  │
│  │  ⚠️ Allow Screen Time Access?                     │  │
│  │                                                    │  │
│  │  [Don't Allow]  [Allow]                           │  │
│  └───────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────┘
```

## 🎨 App Selection Flow

```
User taps "SELECT APPS"
       │
       ▼
┌─────────────────────────────────────┐
│  ScreenTimeScreen.js                │
│  handleSelectApps()                 │
│  └── selectAppsToBlock()            │
└─────────┬───────────────────────────┘
          │
          ▼
┌─────────────────────────────────────┐
│  ScreenTimeContext.js               │
│  selectAppsToBlock()                │
│  └── NativeAppBlocker               │
│      .presentAppPicker()            │
└─────────┬───────────────────────────┘
          │
          ▼
┌─────────────────────────────────────┐
│  AppSelectionModule.swift           │
│  presentAppPicker()                 │
│  ├── Create FamilyActivityPicker   │
│  ├── Show in UIHostingController    │
│  └── Save to ManagedSettingsStore   │
└─────────┬───────────────────────────┘
          │
          ▼
┌─────────────────────────────────────┐
│  iOS Family Activity Picker         │
│  ┌─────────────────────────────┐    │
│  │  Select Apps to Block       │    │
│  │  ☐ Instagram                │    │
│  │  ☐ TikTok                   │    │
│  │  ☐ Twitter                  │    │
│  │  ☐ Snapchat                 │    │
│  │                             │    │
│  │  [Cancel]  [Done]           │    │
│  └─────────────────────────────┘    │
└─────────────────────────────────────┘
```

## 🛡️ Blocking Mechanism

```
Session Status         Blocking State        User Experience
─────────────────     ──────────────────    ─────────────────

No Active Session  →  ManagedSettingsStore  →  Apps show 
isSessionActive=false .shield.applications       blocking shield
                      = selected tokens         (can't open)
                           │
                           │
                           ▼
User Completes Action
Earns Screen Time
Starts Session     →  Store.shield          →  Apps are
isSessionActive=true  .applications              accessible
                      = nil                      (can open)
                           │
                           │
                           ▼
Session Expires    →  Store.shield          →  Apps blocked
isSessionActive=false .applications              again
                      = selected tokens
```

## 🔄 Component Architecture

```
┌──────────────────────────────────────────────────────────┐
│                      App.js                              │
│  Wraps everything in ScreenTimeProvider                  │
└──────────────┬───────────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────┐
│              ScreenTimeContext.js                        │
│  ┌────────────────────────────────────────────────────┐  │
│  │  State Management                                  │  │
│  │  • bankedMinutes                                   │  │
│  │  • isBlockingActive                                │  │
│  │  • isSessionActive                                 │  │
│  │  • blockedApps                                     │  │
│  └────────────────────────────────────────────────────┘  │
│  ┌────────────────────────────────────────────────────┐  │
│  │  Functions                                         │  │
│  │  • toggleBlocking()                                │  │
│  │  • selectAppsToBlock()                             │  │
│  │  • startSession()                                  │  │
│  │  • endSession()                                    │  │
│  └────────────────────────────────────────────────────┘  │
└──────────────┬───────────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────┐
│           ScreenTimeScreen.js                            │
│  Uses context via: const { toggleBlocking, ... }         │
│                  = useScreenTime()                       │
└──────────────┬───────────────────────────────────────────┘
               │
               ▼
┌──────────────────────────────────────────────────────────┐
│         NativeAppBlocker.js (Singleton)                  │
│  JavaScript interface to native modules                  │
└──────────────┬───────────────────────────────────────────┘
               │
               ├─────────────────────┬────────────────────┐
               ▼                     ▼                    ▼
      ┌────────────────┐    ┌────────────────┐  ┌───────────────┐
      │ PhoenixApp     │    │ AppSelection   │  │ Managed       │
      │ Blocker.swift  │    │ Module.swift   │  │ Settings      │
      │                │    │                │  │ Store         │
      │ Authorization  │    │ App Picker     │  │               │
      │ Blocking       │    │ UI             │  │ Shields       │
      └────────────────┘    └────────────────┘  └───────────────┘
```

## 📊 Data Flow

```
User Action
    │
    ▼
React Component
    │
    ├─── Update UI state
    │
    ├─── Call Context function
    │
    ▼
ScreenTimeContext
    │
    ├─── Update React state
    │
    ├─── Call Native Module
    │
    ├─── Save to AsyncStorage
    │
    ▼
Native Module
    │
    ├─── Interact with iOS APIs
    │
    ├─── Update ManagedSettingsStore
    │
    ├─── Return result
    │
    ▼
ScreenTimeContext
    │
    ├─── Process result
    │
    ├─── Update state
    │
    ▼
React Component
    │
    ├─── Update UI
    │
    └─── Show feedback to user
```

## 🎯 Key Files & Their Roles

| File | Purpose | Language |
|------|---------|----------|
| `ScreenTimeScreen.js` | User interface & interaction | JavaScript |
| `ScreenTimeContext.js` | State & business logic | JavaScript |
| `NativeAppBlocker.js` | JS bridge to native | JavaScript |
| `PhoenixAppBlocker.swift` | Authorization & blocking | Swift |
| `PhoenixAppBlocker.m` | Swift→RN bridge | Objective-C |
| `AppSelectionModule.swift` | App picker UI | Swift + SwiftUI |
| `AppSelectionModule.m` | Swift→RN bridge | Objective-C |
| `ManagedSettingsStore` | Actual blocking mechanism | iOS Framework |

## 💡 Important Concepts

### ManagedSettingsStore
- Persists across app launches
- Runs even when app is closed
- Controls actual app shields

### FamilyActivityPicker
- Native iOS component
- Can't be customized (Apple's UI)
- Returns app tokens (not identifiers)

### AuthorizationCenter
- One-time permission prompt
- Decision is permanent (until uninstall)
- Check status before requesting
