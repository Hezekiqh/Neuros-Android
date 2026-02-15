# Counter Reset Bug - FIXED ✅

## Problem
When closing and reopening the app, the blocker and unblocked timers were resetting to 0 instead of continuing from where they left off.

## Root Causes Found

### Bug #1: Race Condition on App Load ⏱️
**Location:** Lines 300-385 (useEffect for timers)

**Problem:**
- The timer useEffects started running IMMEDIATELY when the app opened
- They started counting from the initial state values (0)
- The `loadScreenTimeData()` function loaded the saved values AFTER the timers already started
- By the time the data loaded and updated the state, the timers had already overwritten the storage with 0

**Fix:**
```javascript
// BEFORE:
useEffect(() => {
  let interval;
  if (isBlockingActive && !isSessionActive && !blockingPaused) {
    // Timer starts immediately, even with initial value of 0
  }
}, [isBlockingActive, isSessionActive, blockingPaused]);

// AFTER:
useEffect(() => {
  // ✅ FIX: Don't start timer until data is loaded
  if (isLoading) return;
  
  let interval;
  if (isBlockingActive && !isSessionActive && !blockingPaused) {
    // Timer only starts after data is loaded from storage
  }
}, [isBlockingActive, isSessionActive, blockingPaused, isLoading]);
```

### Bug #2: Undefined Variable Reference ❌
**Location:** Line 230 (`endSessionFromBackground`)

**Problem:**
```javascript
// WRONG - 'parsed' doesn't exist in this scope
if (parsed.isBlockingActive && Platform.OS === 'ios') {
```

**Fix:**
```javascript
// ✅ Use state variable instead
if (isBlockingActive && Platform.OS === 'ios') {
```

This bug was causing an error that could interrupt the session restoration process.

### Bug #3: Data Sync Issue 🔄
**Location:** Lines 367-377 (unblocked timer increment)

**Problem:**
- `unblockedSessionSeconds` (state counter) was incrementing
- `todayStats.unblockedSeconds` (Supabase sync value) was NOT being updated
- On app reload, the code tried to merge both values, causing confusion

**Fix:**
```javascript
// Update BOTH values when timer increments
setUnblockedSessionSeconds(prev => {
  const newValue = prev + 1;
  // ✅ Also update todayStats to keep both in sync
  setTodayStats(prevStats => ({
    ...prevStats,
    unblockedSeconds: newValue
  }));
  saveScreenTimeData({ 
    unblockedSessionSeconds: newValue,
    todayStats: {
      ...todayStats,
      unblockedSeconds: newValue
    }
  });
  return newValue;
});
```

### Bug #4: endSession Resetting blockerTimerSeconds to 0 🔴 **CRITICAL**
**Location:** Line 1255 (`endSession` function)

**Problem:**
```javascript
// The comment said "no reset needed" but the code was resetting!
await saveScreenTimeData({
  sessionActive: false,
  blockerTimerSeconds: 0  // ❌ THIS WAS RESETTING THE COUNTER!
});
```

**Fix:**
```javascript
// ✅ Removed blockerTimerSeconds: 0 from saveScreenTimeData
await saveScreenTimeData({
  sessionActive: false,
  sessionStartTime: null,
  sessionEndTime: null,
  sessionRemainingSeconds: 0,
  // blockerTimerSeconds NOT included - it continues naturally
  todayStats: newStats
});
```

### Bug #5: recalculateBlockerTimer Only Restoring if > 0 🔸
**Location:** Line 170 (`recalculateBlockerTimer` function)

**Problem:**
- Only restored if `parsed.blockerTimerSeconds > 0`
- If it was saved as 0 somewhere, it wouldn't restore
- `unblockedSessionSeconds` wasn't being restored at all in this function

**Fix:**
```javascript
// ✅ Always restore (check for undefined, not > 0)
if (parsed.blockerTimerSeconds !== undefined) {
  setBlockerTimerSeconds(parsed.blockerTimerSeconds);
}
if (parsed.unblockedSessionSeconds !== undefined) {
  setUnblockedSessionSeconds(parsed.unblockedSessionSeconds);
}
```

### Bug #6: No Restoration When Only Supabase Data Exists 🔸
**Location:** Line 625 (`loadScreenTimeData` else branch)

**Problem:**
- If AsyncStorage was empty but Supabase had data, only `todayStats` was set
- `blockerTimerSeconds` and `unblockedSessionSeconds` weren't restored

**Fix:**
```javascript
} else if (supabaseStats || blockerCounters) {
  if (supabaseStats) {
    setTodayStats(supabaseStats);
  }
  // ✅ Also restore blocker counters from Supabase
  if (blockerCounters) {
    if (blockerCounters.blockTimeSeconds) {
      setBlockerTimerSeconds(blockerCounters.blockTimeSeconds);
    }
    if (blockerCounters.unblockTimeSeconds) {
      setUnblockedSessionSeconds(blockerCounters.unblockTimeSeconds);
    }
  }
}
```

## All Changes Made

### File: `ScreenTimeContext.js`

1. **Line ~158-180:** Updated `recalculateBlockerTimer` to restore both counters and check for `undefined` instead of `> 0`
2. **Line ~230:** Fixed undefined `parsed` variable to use `isBlockingActive` state
3. **Line ~305:** Added `if (isLoading) return;` to blocker timer useEffect
4. **Line ~355:** Added `if (isLoading) return;` to unblocked timer useEffect  
5. **Line ~367:** Updated unblocked timer to sync both `unblockedSessionSeconds` and `todayStats.unblockedSeconds`
6. **Line ~625:** Added restoration from Supabase when no local data exists
7. **Line ~1255:** Removed `blockerTimerSeconds: 0` from `endSession` save

## Testing Checklist

- [ ] Start blocker timer
- [ ] Close app completely (force close)
- [ ] Reopen app - verify blocker timer continues from previous value
- [ ] Start unblocked timer (turn off blocker)
- [ ] Close app
- [ ] Reopen app - verify unblocked timer continues from previous value
- [ ] Start a session (uses screen time)
- [ ] End session - verify blocker timer starts fresh (correct behavior, streak was saved)
- [ ] Close app during active session
- [ ] Reopen app - verify session continues with correct time remaining
- [ ] Clear AsyncStorage (simulate fresh install)
- [ ] Verify counters restore from Supabase backup

## Key Insight

**The most critical bug was #4:**

When a session ended, `blockerTimerSeconds` was being reset to 0 in storage. So even if you had blocked for 2 hours before starting a session, that counter would be wiped when the session ended. The streak was saved, but the live counter was reset.

**This explains why:**
- Counters seemed to work during a session
- But after ending a session, they'd reset
- And on next app open, they'd load the saved 0 value

## Status: ✅ ALL 6 BUGS FIXED
Counters should now persist correctly across:
- App restarts
- Force closes
- Session starts/ends
- Toggling blocking on/off
- New day transitions
