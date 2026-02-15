# App Blocker Counter Persistence Issue - Analysis & Fix

**Date:** December 12, 2025  
**Issue:** `blocker_shown_count` and `unblock_count` fail to persist in Supabase `daily_screen_time` table

---

## 🔍 Root Cause Analysis

### Issue Summary
The app blocker counter (`blocker_shown_count`) and unblocked counter (`unblock_count`) are being incremented in the local state (`todayStats`) but are **NOT persisting properly** to Supabase. This happens because:

1. **Missing `await` statements** - Save operations are not being awaited
2. **Insufficient sync timing** - Counters increment but sync happens before save completes
3. **Race conditions** - AsyncStorage save and Supabase sync are competing

---

## 📊 Current Flow Analysis

### 1. **Blocker Counter Flow** (`blocker_shown_count`)

**Location:** `ScreenTimeContext.js:490-505`

```javascript
// Log blocker activity to Supabase
if (userId) {
  await logBlockerActivity(userId, blockedApps.includes('all') ? 'All Apps' : 'Selected Apps', false, null);
  
  // Update blocker shown count in stats
  const newStats = {
    ...todayStats,
    blockerShownCount: (todayStats.blockerShownCount || 0) + 1
  };
  setTodayStats(newStats);
}
```

**❌ PROBLEM:** 
- Counter is incremented in `todayStats` state
- **NO `await saveScreenTimeData()` call** after updating state
- State update doesn't guarantee persistence
- Blocker activity IS logged to `blocker_activity_log` table ✅
- But counter value is NOT saved to AsyncStorage or synced to `daily_screen_time` ❌

### 2. **Unblock Counter Flow** (`unblock_count`)

**Location:** `ScreenTimeContext.js:1030-1071`

```javascript
const newStats = {
  ...todayStats,
  minutesUsed: todayStats.minutesUsed + minutesToUse,
  unblockCount: (todayStats.unblockCount || 0) + 1 // Increment unblock count
};
setTodayStats(newStats);

// ... more code ...

await saveScreenTimeData({
  bankedMinutes: newBanked,
  sessionActive: true,
  sessionStartTime: startTime,
  sessionEndTime: endTime,
  sessionRemainingSeconds: seconds,
  blockerTimerSeconds: 0,
  blockerTimerStartTime: null,
  isBlockingActive: blockingEnabled,
  currentSupabaseSessionId: supabaseSessionId,
  todayStats: newStats, // ✅ This DOES include unblockCount
});
```

**✅ BETTER BUT STILL ISSUES:**
- Counter IS incremented in `todayStats`
- `saveScreenTimeData()` IS called with the new stats
- **BUT:** The save happens AFTER the state update
- **RACE CONDITION:** If sync happens before AsyncStorage completes, data may not persist

### 3. **Sync to Supabase Flow**

**Location:** `ScreenTimeContext.js:645-690`

```javascript
const syncToSupabase = async () => {
  if (!userId) return;
  
  try {
    // ... calculate blocked seconds ...
    
    await syncDailyScreenTime(userId, {
      blockedSeconds: Math.floor(totalBlockedSecondsTodayOnly),
      unblockedSeconds: Math.floor(totalUnblockedSeconds),
      sessionsStarted: isSessionActive ? 1 : 0,
      sessionsCompleted: 0,
      unblockCount: todayStats.unblockCount || 0, // ✅ Included
      blockerShownCount: todayStats.blockerShownCount || 0, // ✅ Included
    }, true); // replaceMode = true
```

**✅ CORRECTLY SYNCING:**
- Both counters ARE being sent to Supabase
- Uses `replaceMode: true` to replace values (correct approach)
- Reads from `todayStats` state

**❌ TIMING ISSUE:**
- Sync interval: every 20 seconds
- If blocker shown count increments but `saveScreenTimeData()` is never called, the state change may not persist before app closes/crashes
- `saveScreenTimeData()` only triggers sync if 20+ seconds have passed since last sync

---

## 🐛 Identified Problems

### Problem 1: Blocker Counter Not Being Saved
**File:** `ScreenTimeContext.js:490-505`

When blocker is shown:
```javascript
const newStats = {
  ...todayStats,
  blockerShownCount: (todayStats.blockerShownCount || 0) + 1
};
setTodayStats(newStats);
// ❌ NO saveScreenTimeData() call here!
```

**Impact:** Counter increments in memory but never saved to AsyncStorage or immediately synced.

### Problem 2: Unblocked Counter Save Timing
**File:** `ScreenTimeContext.js:1030-1071`

```javascript
setTodayStats(newStats); // State update
// ... more code here ...
await saveScreenTimeData({ todayStats: newStats }); // Save happens later
```

**Impact:** Race condition - if app crashes or user navigates away before save completes, data lost.

### Problem 3: Sync Throttling Too Aggressive
**File:** `ScreenTimeContext.js:602-640`

```javascript
// Sync to Supabase (throttle to once per 20 seconds to match interval)
const now = Date.now();
if (userId && now - lastSyncTimeRef.current > 20000) {
  lastSyncTimeRef.current = now;
  await syncToSupabase();
}
```

**Impact:** If user increments counter and closes app within 20 seconds, data may not sync.

---

## ✅ Recommended Fixes

### Fix 1: Add Immediate Save After Blocker Counter Increment

**File:** `ScreenTimeContext.js` around line 500

```javascript
// Update blocker shown count in stats
const newStats = {
  ...todayStats,
  blockerShownCount: (todayStats.blockerShownCount || 0) + 1
};
setTodayStats(newStats);

// ✅ ADD THIS: Immediately save to ensure persistence
await saveScreenTimeData({ todayStats: newStats });
```

### Fix 2: Ensure State Update Before Save (Unblock Counter)

**File:** `ScreenTimeContext.js` around line 1044

The current code is mostly correct but should use `await` and ensure proper ordering:

```javascript
const newStats = {
  ...todayStats,
  minutesUsed: todayStats.minutesUsed + minutesToUse,
  unblockCount: (todayStats.unblockCount || 0) + 1
};
setTodayStats(newStats);

// ✅ Ensure this happens AFTER state update
await new Promise(resolve => setTimeout(resolve, 50)); // Small delay for state update

await saveScreenTimeData({
  // ... other properties ...
  todayStats: newStats, // Use the updated stats
});
```

### Fix 3: Force Immediate Sync for Critical Counters

**File:** `ScreenTimeContext.js` - `saveScreenTimeData()` function

Add a parameter to force immediate sync for important updates:

```javascript
const saveScreenTimeData = async (additionalData = {}, forceSync = false) => {
  try {
    const data = {
      // ... existing data ...
      ...additionalData
    };
    await AsyncStorage.setItem('screenTimeData', JSON.stringify(data));
    
    // Force sync for critical updates OR throttle normally
    if (forceSync || (userId && Date.now() - lastSyncTimeRef.current > 20000)) {
      lastSyncTimeRef.current = Date.now();
      await syncToSupabase();
    }
  } catch (error) {
    console.error('Error saving screentime data:', error);
  }
};
```

Then call with `forceSync: true` for counter updates:

```javascript
await saveScreenTimeData({ todayStats: newStats }, true);
```

### Fix 4: Add Error Handling and Retry Logic

**File:** `screenTimeSupabaseHelper.js` - `syncDailyScreenTime()` function

Already has good error handling, but add retry logic:

```javascript
export const syncDailyScreenTime = async (userId, stats, replaceMode = true, retryCount = 0) => {
  try {
    // ... existing sync logic ...
    return { success: true, data };
  } catch (error) {
    console.error('❌ Exception in syncDailyScreenTime:', error);
    
    // ✅ ADD: Retry logic for network failures
    if (retryCount < 3) {
      console.log(`🔄 Retrying sync (attempt ${retryCount + 1}/3)...`);
      await new Promise(resolve => setTimeout(resolve, 1000 * (retryCount + 1)));
      return syncDailyScreenTime(userId, stats, replaceMode, retryCount + 1);
    }
    
    return { success: false, error: error.message };
  }
};
```

---

## 🎯 Implementation Priority

### High Priority (Immediate Fix)
1. ✅ **Add `await saveScreenTimeData()` after blocker counter increment**
2. ✅ **Add `forceSync` parameter to immediately sync critical updates**

### Medium Priority (Next Update)
3. ✅ **Add retry logic to Supabase sync**
4. ✅ **Add debug logging to track counter persistence**

### Low Priority (Future Enhancement)
5. Consider using `useEffect` to auto-save when `todayStats` changes
6. Add local cache backup if Supabase sync fails

---

## 🧪 Testing Checklist

After implementing fixes, test:

- [ ] Increment blocker counter 5 times, verify in Supabase
- [ ] Start 3 sessions, verify unblock_count = 3 in Supabase
- [ ] Close app immediately after counter increment, reopen and check
- [ ] Test with poor network connection (airplane mode toggle)
- [ ] Check AsyncStorage has correct values: `await AsyncStorage.getItem('screenTimeData')`
- [ ] Verify `daily_screen_time` table updates in real-time

---

## 📝 Summary

**Main Issues:**
1. ❌ `blockerShownCount` increments but never saved
2. ⚠️ `unblockCount` saved but with potential race condition
3. ⚠️ Sync throttling (20 seconds) delays persistence

**Solutions:**
1. ✅ Add immediate `saveScreenTimeData()` after blocker counter increment
2. ✅ Add `forceSync` parameter to bypass throttling for critical updates
3. ✅ Add retry logic for failed syncs
4. ✅ Ensure proper async/await ordering

**Expected Result:**
- Counters persist immediately to AsyncStorage
- Supabase syncs within 1-2 seconds instead of 20 seconds
- Data survives app crashes and network issues
