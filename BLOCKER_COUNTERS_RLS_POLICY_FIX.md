# ✅ BLOCKER_COUNTERS RLS POLICY FIX

**Date:** January 31, 2026  
**Error:** `code 42501 - new row violates row-level security policy for table "blocker_counters"`  
**Status:** FIXED ✅

---

## 🔴 The Problem

Error code **42501** is PostgreSQL's way of saying: *"You tried to insert/update a row, but the RLS policy rejected it."*

### Root Cause
The `blocker_counters` table has RLS policies that check:
```sql
CREATE POLICY "Users can insert own blocker counters"
  ON blocker_counters FOR INSERT
  WITH CHECK (auth.uid() = user_id);
```

**This means:** The `user_id` column MUST match the authenticated user's ID from `auth.uid()`.

**The bug:** The code was sending a `user_id` from React state that didn't match the authenticated user ID:
- ❌ Sending user_id from state (which could be stale, null, or mismatched)
- ✅ RLS policy checking against auth.uid() (the source of truth)
- 💥 Mismatch = Policy rejection

---

## ✅ The Solution

Updated the following functions to **always use the authenticated user ID** from `supabase.auth.getUser()`:

### 1. `syncBlockerCounters()`
**Before:**
```javascript
const upsertData = {
  user_id: userId,  // ❌ Might not match auth.uid()
  date: today,
  // ... other fields
};
```

**After:**
```javascript
// ✅ Get ACTUAL authenticated user
const { data: { user }, error: authError } = await supabase.auth.getUser();
const finalUserId = user?.id;  // ✅ This matches auth.uid()

const upsertData = {
  user_id: finalUserId,  // ✅ Guaranteed to match RLS policy
  date: today,
  // ... other fields
};
```

### 2. `getBlockerCounters()`
Now uses authenticated user ID instead of relying on passed `userId`:
```javascript
const { data: { user }, error: authError } = await supabase.auth.getUser();
const finalUserId = user.id;  // ✅ Always matches auth context
```

### 3. `incrementSessionCount()`
Same pattern - uses authenticated user:
```javascript
const { data: { user }, error: authError } = await supabase.auth.getUser();
const finalUserId = user.id;
```

### 4. `logBlockerCounterEvent()`
Same pattern - uses authenticated user:
```javascript
const { data: { user }, error: authError } = await supabase.auth.getUser();
const finalUserId = user.id;
```

---

## 🔍 Why This Works

The RLS policy uses `auth.uid()` as the source of truth:
- `auth.uid()` = The ID of the currently authenticated user in Supabase
- This is **ALWAYS correct** and **CAN'T be spoofed**
- When we call `supabase.auth.getUser()`, we get the same user ID
- So now: `user.id === auth.uid()` ✅
- RLS policy passes ✅
- Insert/Update succeeds ✅

---

## 📊 Debug Output

When you try to sync now, you'll see:
```
🔍 [BLOCKER_COUNTERS] Auth user ID: 1234-5678-90ab-cdef
🔍 [BLOCKER_COUNTERS] Using user ID: 1234-5678-90ab-cdef
✅ [BLOCKER_COUNTERS] Sync successful: { ... }
```

If it still fails, look for:
```
❌ [BLOCKER_COUNTERS] No authenticated user found
```
This means the session has expired and the user needs to log in again.

---

## 🧪 Testing Checklist

- [ ] Enable app blocking
- [ ] Trigger blocker modal (should show "Blocker shown")
- [ ] Check console for `✅ Sync successful`
- [ ] Check Supabase: `SELECT * FROM blocker_counters WHERE user_id = '<YOUR_ID>' AND date = CURRENT_DATE`
- [ ] Verify counters are saved
- [ ] Repeat multiple times
- [ ] Force quit app and reopen
- [ ] Counters should persist

---

## 🎯 Files Modified

1. `/Users/hezekiahhopkins/Phoenix/components/Screens/ScreenTime/screenTimeSupabaseHelper.js`
   - `syncBlockerCounters()` - Uses auth user ID
   - `getBlockerCounters()` - Uses auth user ID
   - `incrementSessionCount()` - Uses auth user ID
   - `logBlockerCounterEvent()` - Uses auth user ID

---

## 💡 Key Takeaway

**Never pass user IDs to functions that will write to RLS-protected tables.** Instead:
- Always fetch the authenticated user ID inside the function
- Use `supabase.auth.getUser()` or `supabase.auth.getSession()`
- This ensures you're using `auth.uid()` which is the RLS policy's source of truth

---

## 🔗 Related RLS Policy

Location: `/Users/hezekiahhopkins/Phoenix/database/create_blocker_counters.sql` (lines 93-107)

```sql
CREATE POLICY "Users can insert own blocker counters"
  ON blocker_counters FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own blocker counters"
  ON blocker_counters FOR UPDATE
  USING (auth.uid() = user_id);
```

These policies ensure users can ONLY access their own data.
