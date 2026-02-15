# App Blocker Timer Feature

## Overview
The App Blocker Timer is a new feature that tracks how long the app blocker has been continuously engaged without the user starting a session to check their apps. This gamifies staying focused by rewarding longer streaks of blocked time.

## How It Works

### Timer Behavior
1. **Starts** when app blocking is enabled and no session is active
2. **Counts up** continuously while blocking is engaged
3. **Pauses** when a session starts (user checks apps)
4. **Resets** after saving the streak when a session begins
5. **Restarts** automatically when a session ends (if blocking is still active)
6. **Stops** when app blocking is disabled

### Streak Tracking
- Streaks are automatically saved when:
  - A session is started (timer resets)
  - App blocking is disabled
- Only streaks **longer than 1 minute** are saved
- The **top 10 longest streaks** are kept and ranked
- Each streak includes:
  - Total time (formatted as `Xh Ym Zs`)
  - Date achieved
  - Ranking position

## UI Display

### Main Timer Display
Located next to the "Banked Minutes" display on the Screen Time screen:

- **Active State** (blocking on, no session):
  - Green border (`#66dd00`)
  - Live countdown display
  - Shows "ACTIVE" status
  - Glowing effect

- **Inactive State** (session active or blocking off):
  - Gray border (`#666666`)
  - Shows `--` placeholder
  - Shows "INACTIVE" status
  - Dimmed appearance

### Top Streaks Leaderboard
A collapsible section showing the top 10 blocker streaks:
- Gold trophy icon
- Ranked list with numbers (#1, #2, etc.)
- Top 3 highlighted in gold
- Date achieved for each streak
- Formatted time display (hours, minutes, seconds)

## Code Changes

### ScreenTimeContext.js
**New State Variables:**
- `blockerTimerStartTime`: ISO timestamp when timer started
- `blockerTimerSeconds`: Current timer value in seconds
- `topBlockerStreaks`: Array of top 10 longest streaks

**New Functions:**
- `saveBlockerStreak(seconds)`: Saves a streak to the top 10 list
- `formatBlockerTime(totalSeconds)`: Formats seconds into readable time (Xh Ym Zs)

**Modified Functions:**
- `startSession()`: Saves current streak and resets timer
- `endSession()`: Restarts timer if blocking is still active
- `toggleBlocking()`: Starts timer when enabled, saves streak when disabled
- `loadScreenTimeData()`: Loads timer state from storage
- `saveScreenTimeData()`: Persists timer state to storage

**New useEffect:**
- Timer increment loop that runs every second when blocking is active

### ScreenTimeScreen.js
**New Imports:**
- `blockerTimerSeconds`
- `topBlockerStreaks`
- `formatBlockerTime`

**UI Changes:**
- Banked Minutes and Blocker Timer displayed side-by-side
- New collapsible "Top Blocker Streaks" section
- Color-coded states (green for active, gray for inactive)
- Responsive font sizes based on time length

## User Benefits

1. **Gamification**: Encourages longer focus sessions without checking apps
2. **Achievement Tracking**: Users can see their best streaks over time
3. **Visual Feedback**: Real-time display of current focus duration
4. **Competition**: Compare current streak to personal bests
5. **Motivation**: Breaking into the top 10 becomes a goal

## Technical Details

### Storage
All data is persisted in AsyncStorage under the `screenTimeData` key:
```javascript
{
  blockerTimerStartTime: "2025-12-07T10:30:00.000Z",
  blockerTimerSeconds: 3600,
  topBlockerStreaks: [
    {
      seconds: 7200,
      date: "2025-12-07T12:00:00.000Z",
      formattedTime: "2h 0m 0s"
    },
    // ... up to 10 entries
  ]
}
```

### Performance
- Timer uses `setInterval` with 1-second increments
- Minimal CPU impact (simple counter increment)
- Cleanup in useEffect return to prevent memory leaks
- Only active when blocking is engaged

## Future Enhancements
Potential additions:
- Daily/weekly/monthly streak statistics
- Achievements/badges for milestone streaks
- Share streaks with friends
- Streak goals and notifications
- Visual streak calendar/heatmap
