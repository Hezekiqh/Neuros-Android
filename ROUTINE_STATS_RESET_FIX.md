# Routine Stats Reset Fix - Scheduled Count Now Resets Properly

## Problem
After resetting routines, the consistency window was showing "0 of 623 scheduled" instead of "0/0" or the correct count from the reset date.

## Root Cause
The scheduled count calculation was using the routine's `created_at` date, which might not have been properly updated during the reset, or was being read from a stale cache.

## Solution

### 1. Added `stats_start_date` Field
- New column `stats_start_date` in the `routines` table
- This field is specifically for tracking when stats should start being calculated from
- Takes priority over `created_at` when calculating scheduled days

### 2. Updated Stats Calculation Logic
Modified the following files to use `stats_start_date` when available:
- `/components/Screens/Attributes/components/EnhancedRoutineStatsCard.js`
- `/components/Screens/Stats/CategoryRankingsCard.js`
- `/components/Screens/Stats/LocationRankingsCard.js`
- `/components/Screens/Attributes/RoutineStatsModal.js`

### 3. Enhanced Reset Function
The reset function now:
1. Sets `stats_start_date` to today's date
2. Sets `created_at` to today (as fallback)
3. Has error handling if `stats_start_date` column doesn't exist yet

### 4. Smart Fallback Logic
When a routine has no completions and was just reset today:
- Only counts today as scheduled if it's an active day
- Otherwise shows 0 scheduled

## Migration
Run the following SQL to add the `stats_start_date` column:

```sql
ALTER TABLE public.routines 
ADD COLUMN IF NOT EXISTS stats_start_date DATE;

COMMENT ON COLUMN public.routines.stats_start_date IS 
  'Date from which routine stats should be calculated. Used when user resets their stats.';
```

See: `/supabase/migrations/add_stats_start_date_to_routines.sql`

## Files Modified
1. `/components/Screens/Attributes/components/EnhancedRoutineStatsCard.js`
   - Updated query to fetch `stats_start_date`
   - Updated `calculateComprehensiveStats()` to use `stats_start_date`
   - Updated reset function to set both `stats_start_date` and `created_at`
   - Added smart logic for just-reset routines

2. `/components/Screens/Stats/CategoryRankingsCard.js`
   - Updated query to fetch `stats_start_date`
   - Updated scheduled days calculation to use `stats_start_date`
   - Fixed existing syntax errors (orphaned object literals)

3. `/components/Screens/Stats/LocationRankingsCard.js`
   - Updated query to fetch `stats_start_date`
   - Updated scheduled days calculation to use `stats_start_date`
   - Fixed existing syntax errors (orphaned object literals)

4. `/components/Screens/Attributes/RoutineStatsModal.js`
   - Updated query to fetch `stats_start_date`
   - Updated scheduled days calculation to use `stats_start_date`

5. `/supabase/migrations/add_stats_start_date_to_routines.sql` (NEW)
   - SQL migration to add the `stats_start_date` column

## Expected Behavior After Fix
1. After resetting stats, the consistency window shows "0/0" or "0/1" (if today is a scheduled day)
2. As days pass, the scheduled count increases only for active days
3. The scheduled count is accurate and reflects only days since the reset
