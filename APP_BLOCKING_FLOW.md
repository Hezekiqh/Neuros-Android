# App Blocking Flow - Updated Logic

## Overview
The app blocking system now works with a clear and intuitive flow:
- **Toggle ON** = Apps are blocked immediately (unless session is active)
- **Toggle OFF** = Apps are unblocked immediately
- **Start Session** = Apps are unblocked for the session duration
- **End Session** = Apps are re-blocked (if blocking toggle is still ON)

## Flow Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    APP BLOCKING TOGGLE                       │
└─────────────────────────────────────────────────────────────┘
                              │
                ┌─────────────┴─────────────┐
                │                           │
             Toggle ON                   Toggle OFF
                │                           │
                ▼                           ▼
        ┌──────────────┐            ┌──────────────┐
        │ Request Auth │            │ Unblock ALL  │
        └──────┬───────┘            │     Apps     │
               │                    └──────────────┘
               ▼
        ┌──────────────┐
        │ Auth Success │
        └──────┬───────┘
               │
               ▼
        ┌──────────────┐
        │ Block Apps   │◄─────────────┐
        │ Immediately  │              │
        └──────┬───────┘              │
               │                      │
               │                 Session Ends
               │                      │
               ▼                      │
        ┌──────────────┐       ┌──────────────┐
        │ Apps Blocked │       │ Apps Unlocked│
        └──────┬───────┘       └──────▲───────┘
               │                      │
         User selects                 │
         apps to block           Session Starts
               │                      │
               ▼                      │
        ┌──────────────┐       ┌──────────────┐
        │ Block Updated│       │ User Starts  │
        │     Apps     │       │   Session    │
        └──────────────┘       └──────────────┘
```

## State Flow

### 1. **Toggle Blocking ON**
```javascript
// User enables app blocking
toggleBlocking(true)
  ↓
Request Screen Time Authorization
  ↓
If authorized:
  - Set isBlockingActive = true
  - If session is NOT active:
      → Block selected apps immediately
  - If session IS active:
      → Apps will be blocked when session ends
```

### 2. **Toggle Blocking OFF**
```javascript
// User disables app blocking
toggleBlocking(false)
  ↓
Unblock ALL apps immediately
  ↓
Set isBlockingActive = false
```

### 3. **Select Apps to Block**
```javascript
// User selects which apps to block
selectAppsToBlock()
  ↓
Present native app picker
  ↓
User selects apps
  ↓
If isBlockingActive AND no session is active:
  → Block selected apps immediately
```

### 4. **Start Session**
```javascript
// User starts a screen time session
startSession(minutesToUse)
  ↓
Deduct minutes from banked balance
  ↓
Set isSessionActive = true
  ↓
If isBlockingActive:
  → Unblock ALL apps for session duration
```

### 5. **End Session**
```javascript
// Session ends (manually or timer expires)
endSession()
  ↓
Set isSessionActive = false
  ↓
If isBlockingActive:
  → Re-block selected apps immediately
```

## Key Functions

### `toggleBlocking(enabled)`
**Purpose:** Enable or disable the entire app blocking system

**When enabled:**
- Requests Screen Time authorization
- Blocks selected apps immediately (unless session is active)

**When disabled:**
- Unblocks all apps immediately
- No apps will be blocked until re-enabled

### `updateBlockedApps(appCount)`
**Purpose:** Update which apps should be blocked

**Behavior:**
- Saves app selection
- If blocking is enabled AND no session active:
  → Applies blocks immediately
- If session is active:
  → Blocks will be applied when session ends

### `startSession(minutesToUse)`
**Purpose:** Start a screen time session to unlock apps

**Behavior:**
- Deducts minutes from banked balance
- Sets session as active
- **Unblocks all apps for the session duration**

### `endSession()`
**Purpose:** End an active session

**Behavior:**
- Marks session as inactive
- **Re-blocks selected apps immediately** (if blocking is still enabled)

## User Experience

### Scenario 1: Enable Blocking First Time
1. User toggles "App Blocking" ON
2. System requests Screen Time permission
3. User grants permission
4. User selects apps to block
5. **Apps are blocked immediately**

### Scenario 2: User Wants Screen Time
1. User has apps blocked
2. User clicks "Start Session" with 30 minutes
3. **Apps unlock for 30 minutes**
4. Timer counts down
5. After 30 minutes: **Apps lock again automatically**

### Scenario 3: Manual Session End
1. User has an active session
2. User clicks "End Session Early"
3. **Apps lock immediately**

### Scenario 4: Disable Blocking
1. User toggles "App Blocking" OFF
2. **All apps unlock immediately**
3. Sessions can still be created but won't affect blocking

## Code Locations

- **Context:** `/components/Screens/ScreenTime/ScreenTimeContext.js`
- **Native Module:** `/components/Screens/ScreenTime/NativeAppBlocker.js`
- **UI Screen:** `/components/Screens/ScreenTime/ScreenTimeScreen.js`

## Important Notes

1. **App blocking only works on iOS** (requires Screen Time API)
2. **Blocking is independent of sessions** until user starts one
3. **Sessions always unblock apps** (temporary access)
4. **Session end always re-blocks** if blocking toggle is still ON
5. **Toggle OFF = instant freedom** (all apps unblocked)

## Testing Checklist

- [ ] Toggle blocking ON → Apps block immediately
- [ ] Toggle blocking OFF → Apps unblock immediately
- [ ] Select apps → Selected apps block (if toggle is ON)
- [ ] Start session → Apps unblock for duration
- [ ] Session timer expires → Apps re-block automatically
- [ ] End session manually → Apps re-block immediately
- [ ] Toggle OFF during session → Apps stay unblocked
- [ ] Toggle ON during session → Apps block when session ends
