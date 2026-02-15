# Supabase Focus Time Tracking Implementation

## Overview
Focus time is now tracked via Supabase in the `routine_timer_results` table instead of local AsyncStorage. This ensures data persistence across devices and allows for better analytics.

## Database Table: `routine_timer_results`

```sql
CREATE TABLE routine_timer_results (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES profiles(id),
  routine_id UUID NOT NULL REFERENCES routines(id),
  session_date DATE DEFAULT CURRENT_DATE,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  total_elapsed_seconds INTEGER DEFAULT 0,
  scheduled_duration_seconds INTEGER,
  step_times JSONB DEFAULT '[]',
  was_completed BOOLEAN DEFAULT FALSE,
  was_cancelled BOOLEAN DEFAULT FALSE,
  completion_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
```

## Files Modified

### 1. `/components/Screens/ScreenTime/services/routineTimerService.js` (NEW)
Service layer for Supabase routine timer operations:
- `startRoutineTimer(userId, routineId, scheduledDurationSeconds)` - Creates a new timer session
- `updateRoutineTimer(sessionId, totalElapsedSeconds, stepTimes)` - Updates progress
- `completeRoutineTimer(sessionId, totalElapsedSeconds, stepTimes)` - Marks session complete
- `cancelRoutineTimer(sessionId, totalElapsedSeconds, stepTimes)` - Marks session cancelled
- `getTodayFocusTime(userId)` - Aggregates today's total focus seconds
- `getRoutineTimerHistory(userId, routineId, limit)` - Gets timer history

### 2. `/components/Screens/ScreenTime/ScreenTimeContext.js`
- Added import for `getTodayFocusTime` from routineTimerService
- Added `loadFocusTimeFromSupabase(uid)` function to fetch aggregated focus time
- Updated `initializeScreenTime()` to call `loadFocusTimeFromSupabase`
- Replaced old focus time tracking functions with `refreshFocusTime()` in context value
- Removed: `addFocusTime`, `incrementFocusTime`, `saveFocusTime` (no longer needed)
- Added: `refreshFocusTime()` - refetches focus time from Supabase

### 3. `/components/Screens/Attributes/RoutineRunnerScreen.js`
- Added import for routineTimerService functions
- Added `supabaseSessionId` state to track Supabase session
- Creates Supabase timer session on mount via `startRoutineTimer()`
- Calls `completeRoutineTimer()` in `handleAutoCompleteAfterFinalTask()` and `handleRoutineComplete()`
- Calls `cancelRoutineTimer()` when user exits/resets routine
- Calls `updateRoutineTimer()` when user chooses "Continue Later"
- Removed incrementFocusTime calls from timer interval
- Calls `refreshFocusTime()` after session complete/cancel

### 4. `/components/Screens/Attributes/components/RoutinesView.js`
- Added `refreshFocusTime` to useScreenTime destructuring
- Calls `refreshFocusTime()` in `completeFocusMode()` after saving to Supabase
- Calls `refreshFocusTime()` in `cancelFocusMode()` after saving to Supabase

## Data Flow

### Starting a Routine:
1. User starts routine → `startRoutineTimer()` creates record in `routine_timer_results`
2. Session ID stored in component state

### During Routine:
1. Timer runs locally (UI updates every second)
2. Step completions update `step_times` in Supabase via `updateRoutineTimer()`

### Completing a Routine:
1. `completeRoutineTimer()` marks session as completed with final elapsed time
2. `refreshFocusTime()` called to update ScreenTimeContext
3. Focus time stat box shows updated aggregated time

### Cancelling/Exiting:
1. "Reset & Exit" → `cancelRoutineTimer()` marks as cancelled
2. "Continue Later" → `updateRoutineTimer()` saves progress
3. `refreshFocusTime()` called to update stats

## Focus Time Display
The "FOCUS TIME" stat box on ScreenTimeScreen now displays:
- Aggregated `total_elapsed_seconds` from ALL `routine_timer_results` records for today
- Includes both completed AND cancelled sessions
- Automatically refreshes when routines complete

## Benefits
1. **Persistence**: Focus time survives app reinstalls/device changes
2. **Analytics**: Can query historical data for trends
3. **Accuracy**: No local storage corruption issues
4. **Real-time**: Stats update immediately after routine completion
