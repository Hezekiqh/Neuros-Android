# Blocked/Unblocked Seconds Persistence Fix

## Problem
Blocked and unblocked seconds stored in the Supabase `daily_screen_time` table were being reset to 0 when the app restarted or a new day was detected, instead of loading the persisted values from the database.

## Root Causes

### 1. **Missing blocked_seconds fetch from Supabase**
The `getTodayStatsFromSupabase` function was only fetching `unblocked_seconds` and `unblock_count`, but not `blocked_seconds`.

### 2. **New day initialization resets to 0**
In `ScreenTimeContext.js`, when a new day was detected, the code reset `unblockedSeconds` to 0 without loading the persisted value from Supabase.

### 3. **Sync mode was accumulative instead of replacive**
The `syncDailyScreenTime` function was designed to ADD values to existing Supabase data. However, `syncToSupabase` in ScreenTimeContext was sending TOTAL values (not deltas), causing the values to double on each sync.

For example:
- App has 100 blocked seconds
- First sync: Sends 100 → Supabase stores 0 + 100 = 100 ✓
- 20 seconds later: Sends 120 (updated total) → Supabase stores 100 + 120 = 220 ✗ (WRONG)

## Solutions Implemented

### 1. **Update getTodayStatsFromSupabase** 
`screenTimeSupabaseHelper.js` - Modified to fetch both `blocked_seconds` and `unblocked_seconds`:

```javascript
.select('blocked_seconds, unblocked_seconds, unblock_count')
```

Returns object now includes:
```javascript
{
  blockedSeconds: data.blocked_seconds || 0,
  unblockedSeconds: data.unblocked_seconds || 0,
  unblockCount: data.unblock_count || 0,
}
```

### 2. **Fix new day initialization**
`ScreenTimeContext.js` - When a new day is detected, load values from Supabase instead of resetting:

```javascript
if (lastSavedDate !== currentDate) {
  // Load from Supabase, not resetting to 0
  const resetStats = {
    // ...other fields...
    unblockedSeconds: supabaseStats?.unblockedSeconds || 0,
    unblockCount: supabaseStats?.unblockCount || 0,
    // ...
  };
  setTodayStats(resetStats);
}
```

### 3. **Add replaceMode to syncDailyScreenTime**
`screenTimeSupabaseHelper.js` - Added `replaceMode` parameter (defaults to `true`):

- **replaceMode = true**: Replace values directly (used for periodic syncs)
  - Sets: `blocked_seconds = stats.blockedSeconds`
  - Sets: `unblocked_seconds = stats.unblockedSeconds`

- **replaceMode = false**: Add to existing values (legacy behavior)
  - Adds: `blocked_seconds += stats.blockedSeconds`
  - Adds: `unblocked_seconds += stats.unblockedSeconds`

### 4. **Update syncToSupabase to use replace mode**
`ScreenTimeContext.js` - Modified periodic sync to use `replaceMode = true`:

```javascript
await syncDailyScreenTime(userId, {
  blockedSeconds: Math.floor(totalBlockedSecondsTodayOnly),
  unblockedSeconds: Math.floor(totalUnblockedSeconds),
  // ...
}, true); // replaceMode = true
```

## Expected Behavior After Fix

1. **First app load**: App fetches blocked/unblocked seconds from Supabase and displays them
2. **New day detected**: Instead of resetting to 0, app loads yesterday's final values from Supabase
3. **Periodic syncs**: Every 20 seconds, app sends current totals and Supabase replaces its values (no doubling)
4. **Data persistence**: Blocked/unblocked seconds persist across app restarts and new days

## Files Modified

1. `/components/Screens/ScreenTime/screenTimeSupabaseHelper.js`
   - Updated `getTodayStatsFromSupabase` to fetch `blocked_seconds`
   - Added `replaceMode` parameter to `syncDailyScreenTime`
   - Updated sync logic to handle both replace and add modes

2. `/components/Screens/ScreenTime/ScreenTimeContext.js`
   - Updated new day initialization to load from Supabase
   - Updated `syncToSupabase` to use `replaceMode = true`

## Testing Recommendations

1. Start app with existing Supabase data for today
2. Verify blocked/unblocked seconds display correctly
3. Restart app and verify values persist
4. Wait past midnight and verify new day loads previous day's final values
5. Monitor logs to ensure syncs are using replace mode
6. Verify sync happens every 20 seconds without doubling values
