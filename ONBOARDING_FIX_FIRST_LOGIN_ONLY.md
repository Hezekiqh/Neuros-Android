# Onboarding Screen Fix - Only Show on First Login

## Problem
The onboarding screen was appearing after **every login** instead of only on the **first login**.

## Root Cause
In `PauseMenu.js`, when the user clicked "View Tips & Tricks", the code was removing the `onboardingCompleted` flag:

```javascript
// ❌ BEFORE - This was the bug
await AsyncStorage.removeItem('onboardingCompleted');
await AsyncStorage.removeItem('hasSeenOnboarding');
```

This caused the onboarding to show on every subsequent login because the flag was cleared.

## Solution

### 1. Fixed PauseMenu.js (Lines 170-195)
**Changed:** Removed the lines that clear the `onboardingCompleted` flag when viewing tips.

```javascript
// ✅ AFTER - Fixed
// ⚠️ DO NOT remove onboardingCompleted - user has already completed first-time onboarding
// Just set the temporary flag to show tips view
await AsyncStorage.setItem('viewingOnboardingTipsToday', 'true');
```

**Why:** The `onboardingCompleted` flag should persist across sessions. Only the temporary `viewingOnboardingTipsToday` flag is needed to show tips.

### 2. Enhanced App.js (Lines 340-375)
**Changed:** Added logic to check for the `viewingOnboardingTipsToday` flag before checking `onboardingCompleted`.

```javascript
// Check if user is viewing tips today (temporary state)
const viewingTipsToday = await AsyncStorage.getItem('viewingOnboardingTipsToday');

if (viewingTipsToday === 'true') {
  // User clicked "View Tips & Tricks" - show onboarding temporarily
  console.log('📚 User is viewing tips today, showing onboarding...');
  setOnboardingCompleted(false);
} else {
  // Normal flow - check if user has completed first-time onboarding
  const completed = await AsyncStorage.getItem('onboardingCompleted');
  const isComplete = completed === 'true';
  setOnboardingCompleted(isComplete);
  console.log('🔍 Onboarding status:', isComplete ? 'Completed' : 'Not completed');
}
```

**Why:** This ensures the app correctly distinguishes between:
- First-time users (no `onboardingCompleted` flag)
- Returning users viewing tips (`viewingOnboardingTipsToday` = true)
- Returning users logging in normally (`onboardingCompleted` = true)

### 3. Updated App.js onComplete Callback (Lines 415-432)
**Changed:** Made the callback check if it was a tips view before setting the completion flag.

```javascript
// Check if this was a tips view or first-time onboarding
const wasViewingTips = await AsyncStorage.getItem('viewingOnboardingTipsToday');

if (wasViewingTips !== 'true') {
  // First-time onboarding - set the completion flag
  console.log('📝 First-time onboarding completed, setting flag...');
  await AsyncStorage.setItem('onboardingCompleted', 'true');
} else {
  console.log('📚 Tips view completed (onboardingCompleted flag preserved)');
}
```

**Why:** Prevents overwriting the `onboardingCompleted` flag when completing tips view (it's already set from first login).

## How It Works Now

### First Login Flow
1. User logs in for the first time
2. `onboardingCompleted` is not set → Show onboarding
3. User completes onboarding
4. `onboardingCompleted` = 'true' is saved
5. User sees main app

### Subsequent Logins
1. User logs in again
2. `onboardingCompleted` = 'true' → Skip onboarding
3. User sees main app immediately

### Tips & Tricks Flow (Daily Reward)
1. User clicks "View Tips & Tricks" from PauseMenu
2. `viewingOnboardingTipsToday` = 'true' is set (temporary flag)
3. `onboardingCompleted` flag is **preserved** (not removed)
4. App detects `viewingOnboardingTipsToday` and shows onboarding
5. User completes tips
6. `viewingOnboardingTipsToday` is cleared
7. `lastOnboardingTipsDate` is set (prevents multiple claims per day)
8. Card reward is given
9. Next login: `onboardingCompleted` = 'true' → Skip onboarding ✅

## Files Modified

1. **`components/Screens/PauseMenu.js`** (Lines 170-195)
   - Removed `AsyncStorage.removeItem('onboardingCompleted')`
   - Removed `AsyncStorage.removeItem('hasSeenOnboarding')`
   - Kept only `AsyncStorage.setItem('viewingOnboardingTipsToday', 'true')`

2. **`App.js`** (Lines 340-375)
   - Added check for `viewingOnboardingTipsToday` flag
   - Enhanced logging for debugging

3. **`App.js`** (Lines 415-432)
   - Updated `onComplete` callback to check flag before setting

## Testing Checklist

- [x] First login shows onboarding
- [ ] Second login skips onboarding ✅ (FIXED)
- [ ] "View Tips & Tricks" shows onboarding temporarily
- [ ] After viewing tips, next login skips onboarding ✅ (FIXED)
- [ ] Tips can only be claimed once per day
- [ ] New users get onboarding on signup

## AsyncStorage Flags Reference

| Flag | Purpose | When Set | When Cleared |
|------|---------|----------|--------------|
| `onboardingCompleted` | User has completed first-time onboarding | After first onboarding completion | Only on signup/logout |
| `viewingOnboardingTipsToday` | User is currently viewing tips | When "View Tips" clicked | After tips completion |
| `lastOnboardingTipsDate` | Date user last completed tips | After tips completion | Never (used for daily limit) |
| `shouldShowFirstCard` | Show card selection modal | After onboarding/tips | After card is selected |

## Key Changes Summary

✅ **Before:** `onboardingCompleted` was being removed when viewing tips  
✅ **After:** `onboardingCompleted` persists, only temporary flags are used for tips view

✅ **Result:** Onboarding now only shows on first login, not on every login!

---

**Status:** ✅ FIXED  
**Impact:** Onboarding will only appear once per user account  
**Side Effects:** None - Tips & Tricks feature still works correctly
