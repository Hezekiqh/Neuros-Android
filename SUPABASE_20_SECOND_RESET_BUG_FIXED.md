# 🚨 CRITICAL: 20-Second Reset Bug Fixed

**Date:** December 12, 2025  
**Issue:** Supabase values resetting to 0 after approximately 20-30 seconds  
**Root Cause:** Periodic sync using stale closure values instead of fresh AsyncStorage data

---

## 🔴 The 20-Second Reset Bug

### What Was Happening

Every 20 seconds, a periodic sync would run and **overwrite Supabase with old/stale values**, resetting your counters back to what they were 20+ seconds ago.

**User Experience:**
1. User increments `blockerShownCount` from 5 to 6 ✅
2. Immediate save + sync works - Supabase shows 6 ✅
3. Wait 20 seconds... ⏰
4. Periodic sync runs - Supabase reset back to 5 ❌

---

## 🐛 Root Cause: JavaScript Closure Problem

### The Problematic Code

**Location:** `ScreenTimeContext.js` line ~113-122

```javascript
// Periodic sync to Supabase every 20 seconds
useEffect(() => {
  if (!userId) return;
  
  const syncInterval = setInterval(() => {
    syncToSupabase();  // ❌ Uses CLOSURE values!
  }, 20000);
  
  return () => clearInterval(syncInterval);
}, [userId, blockerTimerSeconds, todayStats.unblockedSeconds, isSessionActive, topBlockerStreaks]);
```

### The Problem

The `syncToSupabase()` function was reading values from **two different sources**:

#### ✅ Good: Reading from AsyncStorage
```javascript
const savedData = await AsyncStorage.getItem('screenTimeData');
const savedStats = savedData ? JSON.parse(savedData).todayStats : todayStats;

// These used saved values:
unblockedSeconds: savedStats?.unblockedSeconds
unblockCount: savedStats?.unblockCount
blockerShownCount: savedStats?.blockerShownCount
```

#### ❌ Bad: Reading from Closure (Stale State)
```javascript
// These used CLOSURE values (stale after 20+ seconds):
const todayStreaksTotal = topBlockerStreaks  // ❌ From closure
  .filter(...)
  .reduce(...);

const currentBlockingTime = (isBlockingActive && !isSessionActive) // ❌ From closure
  ? blockerTimerSeconds  // ❌ From closure
  : 0;
```

### Why Closures Were Stale

**How JavaScript Closures Work:**
1. When `setInterval(() => syncToSupabase(), 20000)` is created, it captures the **current values** of all variables in scope
2. The useEffect only **recreates** the interval when dependencies change
3. If 20+ seconds pass with no dependency changes, the interval uses **old captured values**

**Example Timeline:**
```
Time 0s:  blockerShownCount = 5, topBlockerStreaks = [...old data...]
Time 5s:  User increments counter → blockerShownCount = 6
          Immediate sync works! ✅
Time 20s: Periodic sync runs with CAPTURED values from Time 0s:
          - topBlockerStreaks = [...old data from Time 0s...]
          - blockerShownCount in closure is still 5
          Result: Supabase overwritten with old values! ❌
```

---

## ✅ The Fix

**Read ALL values from AsyncStorage before syncing**, never trust closure values:

```javascript
const syncToSupabase = async () => {
  if (!userId) return;
  
  try {
    // ✅ CRITICAL FIX: READ ALL VALUES from AsyncStorage FIRST
    const savedData = await AsyncStorage.getItem('screenTimeData');
    const savedDataParsed = savedData ? JSON.parse(savedData) : {};
    
    // Get all values from saved data, with state as fallback
    const savedStats = savedDataParsed.todayStats || todayStats;
    const savedStreaks = savedDataParsed.topBlockerStreaks || topBlockerStreaks;
    const savedIsBlockingActive = savedDataParsed.isBlockingActive !== undefined 
      ? savedDataParsed.isBlockingActive 
      : isBlockingActive;
    const savedIsSessionActive = savedDataParsed.sessionActive !== undefined 
      ? savedDataParsed.sessionActive 
      : isSessionActive;
    const savedBlockerTimerSeconds = savedDataParsed.blockerTimerSeconds || blockerTimerSeconds;
    
    // Now use savedStreaks, savedIsBlockingActive, etc. instead of closure values
    const todayStreaksTotal = savedStreaks.filter(...).reduce(...);
    const currentBlockingTime = (savedIsBlockingActive && !savedIsSessionActive) 
      ? savedBlockerTimerSeconds 
      : 0;
    
    // ... rest of sync logic
  }
};
```

---

## 🎯 Key Changes

### Before (Broken)
```javascript
// Used closure values (could be 20+ seconds old)
const todayStreaksTotal = topBlockerStreaks.filter(...);
const currentBlockingTime = (isBlockingActive && !isSessionActive) ? blockerTimerSeconds : 0;
```

### After (Fixed)
```javascript
// Read fresh values from AsyncStorage every time
const savedStreaks = savedDataParsed.topBlockerStreaks || topBlockerStreaks;
const savedIsBlockingActive = savedDataParsed.isBlockingActive;
const savedIsSessionActive = savedDataParsed.sessionActive;
const savedBlockerTimerSeconds = savedDataParsed.blockerTimerSeconds;

// Use saved values
const todayStreaksTotal = savedStreaks.filter(...);
const currentBlockingTime = (savedIsBlockingActive && !savedIsSessionActive) 
  ? savedBlockerTimerSeconds 
  : 0;
```

---

## 🧪 How to Test

### Test 1: Counter Persistence
1. Note your current `blockerShownCount` (e.g., 5)
2. Trigger the blocker modal to increment it (now 6)
3. Check Supabase - should show 6 ✅
4. Wait 25 seconds (let periodic sync run)
5. Check Supabase again - should STILL show 6 ✅ (not reset to 5)

### Test 2: Console Log Verification
Watch for these logs every 20 seconds:
```
🔍 Pre-sync calculation:
  - savedBlockerShownCount: 6     ← Should match current value
  - totalUnblockedSeconds: 1500   ← Should match current value
  
📊 Synced to Supabase (replace mode):
  - blockerShownCount: 6          ← Should match saved value
```

### Test 3: Multiple Counter Test
1. Increment blocker counter (5 → 6)
2. Accumulate some unblocked time (+30 seconds)
3. Increment unblock counter (2 → 3)
4. Wait 25 seconds
5. **All three should persist** ✅

---

## 🛡️ Why This Matters

### Data Integrity
Without this fix, **any sync that happens 20+ seconds after the last state change** would overwrite Supabase with stale data, causing:
- Lost counter increments
- Incorrect time tracking
- User frustration ("my progress disappeared!")

### The Async Nature of React
This bug is a classic example of why **React state is unreliable for async operations**:
- State updates are batched
- Closures capture stale values
- Intervals/timeouts hold old references

**The Solution:** Always use AsyncStorage as the source of truth for sync operations.

---

## 📋 Checklist: Did the Fix Work?

- [ ] No more resets after 20-30 seconds
- [ ] Console logs show fresh values in periodic sync
- [ ] Supabase database values match app display
- [ ] Multiple counters all persist correctly
- [ ] Works after app backgrounding/foregrounding

---

## 💡 Lessons Learned

### 1. **AsyncStorage is Source of Truth**
For any operation that needs guaranteed accuracy (like syncing to a database), read from AsyncStorage, never from React state or closure variables.

### 2. **Beware of setInterval in useEffect**
Intervals capture closure values at creation time. If those values can change, either:
- Read fresh data inside the interval callback (✅ our solution)
- Recreate the interval every time dependencies change (⚠️ can be inefficient)

### 3. **Test Time-Based Bugs**
Don't just test immediate behavior - wait for periodic operations to run and verify data persistence.

### 4. **Consistent Patterns**
All sync values should come from the same source (AsyncStorage). Mixing sources (some from state, some from AsyncStorage) creates bugs like this.

---

## 🔮 Future Prevention

When adding new values to sync:
1. ✅ Save to AsyncStorage immediately when changed
2. ✅ Read from AsyncStorage in `syncToSupabase()` 
3. ❌ Never use component state/closure values in sync
4. ✅ Test by waiting 30+ seconds after changes

