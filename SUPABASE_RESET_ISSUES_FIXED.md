# 🔧 Supabase Values Being Reset to 0 - Root Causes & Fixes

**Date:** December 12, 2025
**Issue:** Values in Supabase database resetting to 0 unexpectedly

---

## 🔴 Root Causes Identified

### **Problem 1: `blockerShownCount` Reset on New Day**
**Location:** `ScreenTimeContext.js` line ~601

**What was happening:**
```javascript
const resetStats = {
  ...
  blockerShownCount: 0  // ❌ Always reset to 0 on new day
};
```

**Why it's wrong:**
When the app detected a new day, it was resetting `blockerShownCount` to 0 instead of loading the value from Supabase. This meant if you had accumulated blocker counts, they would disappear the next day.

**✅ Fixed:**
```javascript
const resetStats = {
  ...
  blockerShownCount: supabaseStats?.blockerShownCount || 0  // ✅ Load from Supabase
};
```

---

### **Problem 2: Mismatched Sync Pattern Attempt**
**Location:** `ScreenTimeContext.js` line ~410-450

**What was attempted:**
We tried to make `unblockedSeconds` sync the same way as `blockedSeconds` (using a persistent array of sessions), but this caused issues because:

1. **New empty array:** The `todayUnblockedSessions` array was brand new, so it had no historical data
2. **Data loss:** Existing `unblockedSeconds` values stored in `todayStats` would be ignored
3. **Complexity:** Added async save logic that could race with syncs

**Why blocked time works differently:**
- `blockedSeconds` is calculated from `topBlockerStreaks` array (which persists forever)
- `topBlockerStreaks` has been accumulating data over time
- The array never resets - it just keeps the top 10 longest streaks

**Why unblocked time needs different approach:**
- `unblockedSeconds` accumulates throughout the day
- It resets daily (not kept forever like top streaks)
- It's stored directly in `todayStats` along with other daily counters

**✅ Fixed:**
Kept `unblockedSeconds` syncing from `todayStats` (same pattern as `unblockCount` and other counters):
```javascript
const totalUnblockedSeconds = savedStats?.unblockedSeconds || 0;
```

---

## 📊 How Each Value Syncs to Supabase

### **Pattern 1: Calculated from Persistent Array**
**Used by:** `blockedSeconds`

```javascript
// 1. Streaks saved to topBlockerStreaks array (persists forever)
const todayStreaksTotal = topBlockerStreaks
  .filter(streak => isToday(streak.endTime))
  .reduce((sum, streak) => sum + streak.seconds, 0);

// 2. Add current active timer
const totalBlockedSeconds = todayStreaksTotal + currentBlockingTime;

// 3. Sync to Supabase
await syncDailyScreenTime(userId, {
  blockedSeconds: totalBlockedSeconds
});
```

### **Pattern 2: Read from AsyncStorage todayStats**
**Used by:** `unblockedSeconds`, `unblockCount`, `blockerShownCount`

```javascript
// 1. Increment counter in todayStats
const newStats = {
  ...todayStats,
  unblockedSeconds: todayStats.unblockedSeconds + sessionTime
};
setTodayStats(newStats);

// 2. Save to AsyncStorage immediately
await saveScreenTimeData({ todayStats: newStats }, true);

// 3. In syncToSupabase, read from AsyncStorage (not state)
const savedData = await AsyncStorage.getItem('screenTimeData');
const savedStats = JSON.parse(savedData).todayStats;

// 4. Sync to Supabase
await syncDailyScreenTime(userId, {
  unblockedSeconds: savedStats.unblockedSeconds,
  unblockCount: savedStats.unblockCount,
  blockerShownCount: savedStats.blockerShownCount
});
```

---

## ✅ What's Fixed Now

1. **✅ `blockerShownCount`** - Loads from Supabase on new day instead of resetting to 0
2. **✅ `unblockedSeconds`** - Uses simple, proven pattern (read from AsyncStorage todayStats)
3. **✅ `unblockCount`** - Already working correctly (no changes needed)
4. **✅ No data loss** - All existing unblocked time preserved
5. **✅ Clean code** - Removed complex sessions array logic that wasn't needed

---

## 🎯 Key Takeaway

**Not everything needs to sync the same way!**

- **`blockedSeconds`**: Calculated from persistent array (makes sense - we want lifetime top streaks)
- **`unblockedSeconds`**: Accumulated in daily stats (makes sense - resets each day)
- **Both are correct** - they just serve different purposes

The confusion came from trying to force `unblockedSeconds` to use the same pattern as `blockedSeconds`, when they fundamentally track different things:
- **Blocked time**: Historical streaks we want to keep forever
- **Unblocked time**: Daily usage that resets each day

---

## 🔍 How to Verify It's Working

1. **Check console logs:**
   ```
   🔍 Pre-sync calculation:
   - totalBlockedSecondsTodayOnly: 1500
   - totalUnblockedSeconds: 3600
   - savedUnblockCount: 5
   - savedBlockerShownCount: 12
   ```

2. **Verify Supabase:**
   - Go to Supabase dashboard → `daily_screen_time` table
   - Check today's row - values should match console logs

3. **Test new day transition:**
   - Note your `blockerShownCount` value
   - Change device date to tomorrow
   - Restart app
   - Check that `blockerShownCount` loads from Supabase (not reset to 0)

---

## 🛡️ Prevention

**Always ask when adding new counters:**
1. Does this need to persist forever? → Use persistent array (like `topBlockerStreaks`)
2. Does this reset daily? → Use `todayStats` (like `unblockedSeconds`)
3. Where should sync read from? → AsyncStorage (never React state directly)

