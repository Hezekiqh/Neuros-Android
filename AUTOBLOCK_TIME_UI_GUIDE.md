# AutoBlock Time - UI Visual Guide

## Component Hierarchy

```
App Blocking Section
  ├── Header (with toggle)
  ├── Block Goal
  ├── Select Apps Button
  └── AutoBlock Time Section ⭐ NEW
      ├── Header Row
      │   ├── Moon Icon + "AUTOBLOCK TIME" label
      │   ├── Toggle Switch
      │   └── Chevron (expand/collapse)
      ├── Status Text
      │   └── "Apps auto-block from 22:00 to 07:00"
      └── Settings Panel (collapsible)
          ├── Start Time Row
          │   ├── Moon Icon + "Start Time"
          │   └── Time Display Button "22:00" (editable)
          ├── End Time Row
          │   ├── Sun Icon + "End Time"
          │   └── Time Display Button "07:00" (editable)
          └── Info Banner
              └── "Apps will automatically block during these hours..."
```

## State: Collapsed (Default)

```
┌─────────────────────────────────────────────┐
│  SELECT APPS (5)                     >      │
└─────────────────────────────────────────────┘

┌─────────────────────────────────────────────┐
│  🌙 AUTOBLOCK TIME          [ON]    ⌄      │
│  Apps auto-block from 22:00 to 07:00        │
└─────────────────────────────────────────────┘
```

## State: Expanded

```
┌─────────────────────────────────────────────┐
│  SELECT APPS (5)                     >      │
└─────────────────────────────────────────────┘

┌─────────────────────────────────────────────┐
│  🌙 AUTOBLOCK TIME          [ON]    ⌃      │
│  Apps auto-block from 22:00 to 07:00        │
│  ─────────────────────────────────────────  │
│                                              │
│  ┌──────────────────────────────────────┐   │
│  │  🌙 Start Time       [22:00]  ✏️    │   │
│  └──────────────────────────────────────┘   │
│                                              │
│  ┌──────────────────────────────────────┐   │
│  │  ☀️  End Time         [07:00]  ✏️    │   │
│  └──────────────────────────────────────┘   │
│                                              │
│  ┌──────────────────────────────────────┐   │
│  │ ℹ️ Apps will automatically block      │   │
│  │   during these hours every night.     │   │
│  │   Toggle off to temporarily disable   │   │
│  │   without changing your schedule.     │   │
│  └──────────────────────────────────────┘   │
└─────────────────────────────────────────────┘
```

## State: Disabled

```
┌─────────────────────────────────────────────┐
│  SELECT APPS (5)                     >      │
└─────────────────────────────────────────────┘

┌─────────────────────────────────────────────┐
│  🌙 AUTOBLOCK TIME         [OFF]    ⌄      │
│  Set hours when apps are automatically...   │
└─────────────────────────────────────────────┘
```

## Time Input Dialog

When user taps a time button:

```
┌─────────────────────────────┐
│     Set Start Time          │
├─────────────────────────────┤
│  Enter time in 24-hour      │
│  format (HH:MM)             │
│                             │
│  [    22:00    ]            │
│                             │
│  [ Cancel ]    [   Set   ]  │
└─────────────────────────────┘
```

## Color Scheme

### When Enabled
- Background: `accentColor + '15'` (light tint)
- Border: `accentColor + '40'` (medium opacity)
- Text: `accentColor` (full)
- Switch: `accentColor` thumb when ON

### When Disabled
- Background: `rgba(0, 0, 0, 0.3)` (dark transparent)
- Border: `#333` (subtle gray)
- Text: `#888` (muted gray)
- Switch: `#888` thumb when OFF

### Time Buttons
- Background: `accentColor + '20'` (light tint)
- Border: `accentColor + '50'` (medium)
- Text: `accentColor` with Orbitron font

## Interaction Flow

### Enable AutoBlock
1. User taps toggle switch → ON
2. If App Blocking is OFF:
   - Auto-enables App Blocking
   - Requests Screen Time permissions
   - If denied: Shows alert, reverts toggle
3. Section highlights with accent color
4. Status updates to show schedule

### Set Time
1. User expands section (tap header or chevron)
2. User taps "22:00" time button
3. Alert prompt appears with keyboard
4. User enters time (e.g., "23:30")
5. Validates format (HH:MM)
6. If valid: Saves to AsyncStorage, updates display
7. If invalid: Shows error alert

### Automatic Behavior
1. Every minute: System checks time
2. At 22:00: Apps auto-block (if not in session)
3. At 07:00: Apps auto-unblock
4. Console logs all auto-toggle events

## Accessibility

- Touchable areas minimum 44x44pt
- Clear visual hierarchy
- Icons provide context
- Status text explains state
- Error messages are clear
- Keyboard input for precise time entry

## Responsive Design

- Max width: 720px (matches app)
- Padding: 16px
- Border radius: 12px for main container, 8px for inner elements
- Gap between elements: 12px
- Icon sizes: 16-18px

## Animation

- Switch toggles smoothly
- Chevron rotates on expand/collapse
- Color transitions on enable/disable
- No jarring movements

## Integration Points

### With App Blocking
- Requires App Blocking to be enabled
- Auto-enables if needed
- Shares same permission system

### With Sessions
- Respects active sessions
- Won't block during unblock time
- Resumes AutoBlock after session ends

### With Persistence
- All settings saved to AsyncStorage
- Loads on app start
- Survives app restarts

## Edge Cases Handled

1. **Overnight blocking** (22:00 → 07:00)
   - Works across midnight boundary
   
2. **Same-day blocking** (09:00 → 17:00)
   - Works within single day
   
3. **Invalid time format**
   - Shows error, doesn't save
   
4. **Permission denied**
   - Auto-disables, shows alert
   
5. **Active session**
   - Skips auto-blocking
   
6. **App restart during AutoBlock**
   - Checks immediately on load
   - Maintains blocking state

## Success Metrics

- User enables AutoBlock
- User sets custom times
- AutoBlock triggers at scheduled time
- Apps remain blocked overnight
- Apps unblock at morning time
- User satisfaction improves
- Screen time reduces during AutoBlock hours
