# App Blocker Counters - Quick Reference 📋

## How It Works

### Two Simple Counters
- `blockerTimerSeconds` - Counts up when apps are BLOCKED
- `unblockedSessionSeconds` - Counts up when apps are UNBLOCKED

### Daily Lifecycle

```
[Day 1]
├─ 00:00 - Counters at 0
├─ 09:00 - User opens app, blocking active
├─ ...    - Counters increment throughout day
└─ 23:59 - Day 1 ends with totals saved

[Midnight Reset]
├─ Save Day 1 totals to Supabase
├─ Reset both counters to 0
└─ Start Day 2 fresh

[Day 2]
├─ 00:00 - Counters back at 0
├─ 08:00 - User opens app
└─ ...    - Counters increment for Day 2
```

## Persistence

### Every Second ⚡
- Saved to AsyncStorage (device storage)
- Instant persistence, survives app crashes

### Every 20 Seconds ☁️
- Synced to Supabase (cloud storage)
- Backup in case device is lost

### On Background 📱
- Saved when app goes to background
- Restored when app returns to foreground
- Time elapsed while in background is calculated and added

## Reset Triggers

### Automatic ✅
- App opened after midnight
- App returns to foreground after midnight
- Date change detected automatically

### Manual 🔧
- Call `resetTimers()` function (for testing/debugging only)
- This does NOT save to Supabase (use for immediate reset)

## Data Saved to Supabase

### Table: `daily_screen_time`

**Core Blocking Stats:**
- `blocked_seconds` - Time with apps blocked
- `unblocked_seconds` - Time with apps unblocked
- `total_seconds` - Sum of both
- `blocked_percentage` - % blocked

**Activity Stats:**
- `sessions_completed` - Screen time sessions
- `unblock_count` - Times unblocked
- `blocker_shown_count` - Times blocker appeared
- `phone_pickups` - Phone opened count

**Reward Stats:**
- `minutes_earned` - From routines/actions
- `minutes_used` - Spent on screen time
- `actions_completed` - Daily actions
- `routines_completed` - Daily routines

## Key Functions

### `loadScreenTimeData(userId)`
- Called on app startup
- Checks if new day
- Saves yesterday's totals if needed
- Resets counters for new day
- Loads today's counters

### `saveDailyBlockingStatsToSupabase(userId, date, blocked, unblocked, stats)`
- Saves complete day's stats to Supabase
- Called before daily reset
- Preserves historical data
- Calculates percentages automatically

### `resetTimers()`
- Immediately resets both counters to 0
- Does NOT save to Supabase first
- Use for manual testing only
- Not used in normal daily reset flow

## Code Locations

### Counter State
**File**: `ScreenTimeContext.js`
```javascript
const [blockerTimerSeconds, setBlockerTimerSeconds] = useState(0);
const [unblockedSessionSeconds, setUnblockedSessionSeconds] = useState(0);
```

### Daily Reset Logic
**File**: `ScreenTimeContext.js` → `loadScreenTimeData()`
**Lines**: ~752-835

### Save Function
**File**: `screenTimeSupabaseHelper.js`
**Function**: `saveDailyBlockingStatsToSupabase()`
**Lines**: ~605-680

### Counter Increment Logic
**File**: `ScreenTimeContext.js`
- Blocked counter: Lines ~550-585
- Unblocked counter: Lines ~605-640

## Testing Checklist

- [ ] Open app, verify counters load
- [ ] Wait 10 seconds, verify counters increment
- [ ] Close app, reopen, verify counters persist
- [ ] Change device date to tomorrow
- [ ] Open app, verify "🌅 New day detected!" log
- [ ] Verify counters reset to 0
- [ ] Check Supabase for yesterday's totals
- [ ] Verify yesterday's date is in YYYY-MM-DD format
- [ ] Verify all stats columns are populated

## Important Notes

⚠️ **Midnight is relative to device timezone**
- Reset happens when device date changes
- Not a specific UTC time
- Works for users in any timezone

⚠️ **First day after install**
- `lastResetDate` will be null
- No previous day to save
- Counters start fresh at 0

⚠️ **Network issues**
- AsyncStorage saves locally even if offline
- Supabase sync happens when back online
- Data never lost due to network

## Debug Logs

Look for these console logs:

```
🌅 New day detected! Resetting daily stats...
   Last reset: Thu Dec 19 2025
   Today: Fri Dec 20 2025
💾 Saving yesterday's totals to Supabase...
✅ Yesterday's totals saved: { date: ..., blockedSeconds: ..., unblockedSeconds: ... }
✅ Daily stats and blocker counters reset for new day
```

## Summary

✅ Counters persist across restarts  
✅ Counters reset daily at midnight  
✅ Yesterday's totals saved to Supabase  
✅ All data preserved for analytics  
✅ Fully automatic, no user action needed  
