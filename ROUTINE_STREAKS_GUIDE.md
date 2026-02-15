# 🔥 Routine Streaks Implementation Guide

## Overview

Routine Streaks track how many consecutive days a routine has been completed **without being edited**. This encourages users to maintain consistent routines without breaking their streak through modifications.

## Features

### Streak Tracking
- **Consecutive Days**: Counts unbroken daily completions
- **Edit Multiplier**: When a routine is edited, the streak resets to a fractional value based on edit count:
  - 1st edit: streak resets to 1.5 (showed commitment 1x)
  - 2nd edit: streak resets to 2.0
  - 3rd edit: streak resets to 2.5
  - And so on...

### Visual Indicators
- ❄️ **No Streak**: Routine not completed or reset by edit
- 🔥 **1-6 days**: Building momentum
- 🔥🔥 **7-29 days**: Strong consistency
- 🔥🔥🔥 **30+ days**: Legendary status

## Implementation Components

### 1. Database Schema (`database/add_routine_streaks.sql`)

New columns added to `routines` table:

```sql
routine_streak NUMERIC DEFAULT 0
  -- Tracks consecutive days completed without edits
  -- Can be fractional (1.5, 2.0, 2.5, etc.) after edits

last_streak_reset_at TIMESTAMP WITH TIME ZONE
  -- When the streak was last reset due to editing

edit_count INTEGER DEFAULT 0
  -- Counts total edits, determines new streak start value
```

### 2. Frontend Components

#### RoutineStreaksCard.js
`components/Screens/Stats/RoutineStreaksCard.js`

Displays routine streaks below the daily routine count card:
- Shows all routines sorted by streak length
- Displays edit count multiplier badge
- Includes legend explaining streak logic
- Automatically updates when routines complete/edit

**Props:**
- `userId`: User ID for fetching streak data
- `currentBackground`: Theme colors for styling

**Features:**
- Real-time loading state
- Empty state message
- Responsive layout
- Color-coded streaks by length

### 3. Completion Handler Updates

**File:** `components/Screens/Attributes/services/RoutineInteractionService.js`

`persistRoutineCompletion()` function now:
1. Saves routine completion to `routine_instances`
2. **NEW**: Checks if completion is consecutive
3. **NEW**: Increments streak if consecutive (yesterday + today)
4. **NEW**: Resets streak to 1 if gap detected
5. Updates `last_streak_reset_at` timestamp

**Logic:**
```
If routine completed today:
  ├─ If no previous completion: streak = 1
  ├─ If completed yesterday: streak = streak + 1
  └─ If gap detected: streak = 1 (reset)
```

### 4. Edit Handler Updates

**File:** `components/Screens/Attributes/hooks/useAttributesLogic.js`

`handleRoutineSave()` function now:
1. Detects if routine is being edited (UPDATE mode)
2. **NEW**: Fetches current edit count
3. **NEW**: Calculates new streak = 1.0 + (editCount × 0.5)
4. **NEW**: Sets last_streak_reset_at to now
5. Updates all fields together

**Edit Multiplier Formula:**
```
newStreak = 1.0 + (editCount × 0.5)
0 edits → new streak starts at 1.0
1 edit  → new streak starts at 1.5
2 edits → new streak starts at 2.0
3 edits → new streak starts at 2.5
etc.
```

### 5. Integration with Stats Display

**File:** `components/Screens/Attributes/components/EnhancedRoutineStatsCard.js`

Updated to include:
```javascript
// Import the new component
import RoutineStreaksCard from '../../Stats/RoutineStreaksCard';

// Render below DailyRoutineCountCard
<RoutineStreaksCard
  userId={userId}
  currentBackground={currentBackground}
/>
```

## Installation Steps

### Step 1: Run Database Migration

In Supabase SQL Editor:

1. Go to **SQL Editor**
2. Create a new query
3. Copy and paste contents from: `database/add_routine_streaks.sql`
4. Click **Run**

This will:
- Add new columns to routines table
- Create index on routine_streak for performance
- Set default values for existing routines

### Step 2: Verify Components are in Place

Ensure these files exist:
- ✅ `components/Screens/Stats/RoutineStreaksCard.js` (NEW)
- ✅ `components/Screens/Attributes/services/RoutineInteractionService.js` (UPDATED)
- ✅ `components/Screens/Attributes/hooks/useAttributesLogic.js` (UPDATED)
- ✅ `components/Screens/Attributes/components/EnhancedRoutineStatsCard.js` (UPDATED)

### Step 3: Test the Feature

1. **Start your app**: `npm start` or `expo start`
2. **Complete a routine** today
   - Check that `routine_streak` is 1
3. **Complete the same routine** tomorrow
   - Check that `routine_streak` is 2
4. **Edit the routine**
   - Check that `routine_streak` resets to 1.5
   - Check that `edit_count` is 1
5. **Complete again** after editing
   - Check that `routine_streak` is 2.5
6. **View Stats**
   - Navigate to Attributes → View Stats
   - See the Routine Streaks card below Daily Routine Count

## Usage Examples

### Example 1: First-Time User
```
Day 1: Complete Morning Routine → routine_streak = 1
Day 2: Complete Morning Routine → routine_streak = 2
Day 3: Complete Morning Routine → routine_streak = 3
...
Day 7: Complete Morning Routine → routine_streak = 7 (🔥🔥)
```

### Example 2: User Edits Routine
```
Day 1-5: routine_streak = 5
Day 6: User edits routine
       → routine_streak = 1.5 (reset value)
       → edit_count = 1
Day 7: Complete → routine_streak = 2.5
Day 8: Complete → routine_streak = 3.5
```

### Example 3: Long Streak with Multiple Edits
```
Day 1-10: routine_streak = 10
Day 11: User edits (1st edit)
        → routine_streak = 1.5
        → edit_count = 1
Day 12-20: Complete → routine_streak = 10.5
Day 21: User edits (2nd edit)
        → routine_streak = 2.0
        → edit_count = 2
Day 22-30: Complete → routine_streak = 11.0
```

## Data Structure

### Routine Object (in Supabase)
```json
{
  "id": "uuid",
  "user_id": "uuid",
  "name": "Morning Routine",
  "routine_streak": 15,          // Current streak in days (decimal)
  "last_streak_reset_at": "2025-01-15T08:30:00Z",  // When streak was last reset
  "edit_count": 1,               // Total number of times edited
  // ... other fields
}
```

### RoutineStreaksCard State
```javascript
[
  {
    id: "uuid",
    name: "Morning Routine",
    streak: 15,
    editCount: 1,
    lastResetDate: "2025-01-15"
  },
  // ... more routines
]
```

## How It Works - Detailed Flow

### 1. Routine Completion Flow
```
RoutineRunnerScreen.completeRoutine()
    ↓
persistRoutineCompletion()
    ├─ Save to routine_instances
    ├─ Fetch current routine_streak
    ├─ Check last completion date
    ├─ If consecutive: streak += 1
    ├─ If gap: streak = 1
    ├─ If first time: streak = 1
    └─ Update routine with new streak + timestamp
```

### 2. Routine Edit Flow
```
AttributesScreen.handleEditRoutine()
    ↓
RoutineBuilder.handleSave()
    ↓
handleRoutineSave() in useAttributesLogic.js
    ├─ Detect UPDATE mode (editingRoutine exists)
    ├─ Fetch current edit_count
    ├─ Calculate new streak: 1.0 + (editCount × 0.5)
    ├─ Increment edit_count
    ├─ Set last_streak_reset_at to now
    └─ Update routine in database
```

### 3. Stats Display Flow
```
EnhancedRoutineStatsCard
    ├─ Render DailyRoutineCountCard
    │   └─ Shows 0, 1, 2, 3, 4, 5, 6+ routine completions per day
    └─ Render RoutineStreaksCard (NEW)
        ├─ Fetch all routines with streak data
        ├─ Sort by streak length (descending)
        ├─ Render each routine with:
        │   ├─ Streak emoji (❄️🔥🔥🔥)
        │   ├─ Routine name
        │   ├─ Streak count
        │   └─ Edit multiplier badge (if edited)
        └─ Show legend explaining colors
```

## Troubleshooting

### Streaks Not Updating
**Problem**: Routine streaks stay at 0 or don't increment

**Solutions**:
1. Verify SQL migration ran successfully in Supabase
2. Check that `routine_streak` column exists: 
   ```sql
   SELECT routine_streak, edit_count FROM routines LIMIT 1;
   ```
3. Manually complete a routine and check activity_log
4. Verify `last_streak_reset_at` is being set correctly

### Edit Count Not Incrementing
**Problem**: Editing routine doesn't reset streak or increment edit count

**Solutions**:
1. Check browser console for errors in handleRoutineSave
2. Verify you're in UPDATE mode (editingRoutine must exist)
3. Check Supabase logs for update failures
4. Ensure RLS policies allow updates on routines table

### Decimal Streaks Showing
**Problem**: Streak shows 1.5, 2.0, 2.5 (expected behavior after edits)

This is intentional! The decimal indicates:
- **Integer part**: Days completed after last edit
- **Decimal part**: Edit history indicator

Example: 2.5 means 2 days completed after 3 edits

### Display Issues
**Problem**: RoutineStreaksCard not showing in stats

**Solutions**:
1. Verify import in EnhancedRoutineStatsCard.js
2. Check that userId is passed correctly
3. Verify currentBackground has accentColor
4. Check browser console for render errors
5. Ensure RoutineStreaksCard.js file exists in correct path

## Future Enhancements

1. **Streak Badges**: Award badges for milestones (7, 30, 100 days)
2. **Streak Freeze**: Allow one "free pass" per month to maintain streak
3. **Streak History**: Graph showing streak progression over time
4. **Notifications**: Remind users before streak breaks (at midnight)
5. **Leaderboard**: Compare streaks with other users (social feature)
6. **Quick Stats**: Show top 3 streaks in main attributes view
7. **Streak Bonuses**: Bonus XP for maintaining long streaks

## Database Indexes

The implementation creates an index for performance:
```sql
CREATE INDEX idx_routines_streak ON public.routines(routine_streak DESC);
```

This allows fast queries when sorting routines by streak length.

## Notes

- Streaks are per-routine, not global
- Editing a routine doesn't lose completion history (only resets future streak)
- Decimal values after edits are intentional and meaningful
- Streaks reset at completion time, not at midnight
- Edit count persists across all streak resets

## Files Modified/Created

### Created
- `components/Screens/Stats/RoutineStreaksCard.js` (new)
- `database/add_routine_streaks.sql` (new)

### Modified
- `components/Screens/Attributes/services/RoutineInteractionService.js`
- `components/Screens/Attributes/hooks/useAttributesLogic.js`
- `components/Screens/Attributes/components/EnhancedRoutineStatsCard.js`

---

**Status**: ✅ Complete and ready for use

**Version**: 1.0

**Last Updated**: 2025-12-12
