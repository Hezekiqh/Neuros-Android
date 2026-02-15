# 📊 Routine Stats - Single Source of Truth Implementation

## Overview
Refactored routine statistics to use `routine_instances` table as the **single source of truth** for all on-time, late, and missed calculations.

## What Changed

### Before ❌
- Queried **TWO tables**: `activity_log` AND `routine_instances`
- Checked `activity_log.metadata.on_time` and `metadata.late` (JSON parsing)
- Manual duplicate detection between sources
- Inconsistent data between tables
- Slower queries with multiple data sources

### After ✅
- Queries **ONE table**: `routine_instances` only
- Uses `routine_instances.late` boolean column (structured data)
- No duplicate detection needed
- Single source of truth
- Faster, simpler queries

## Database Schema

### `routine_instances` Table (Primary Source)
```sql
- id: uuid
- user_id: uuid
- routine_id: uuid
- date: date (scheduled date)
- status: text ('completed', 'pending', 'missed')
- completed_at: timestamp (when completed)
- late: boolean (TRUE if completed after end_time)
- created_at: timestamp
```

### Key Column: `late`
- **`late = false`**: Completed on-time (before or at end_time)
- **`late = true`**: Completed late (after end_time)
- **`late = null`**: Status unknown or no end_time defined

## Files Modified

### 1. `EnhancedRoutineStatsCard.js`
**Location**: `components/Screens/Attributes/components/EnhancedRoutineStatsCard.js`

**Changes**:
- Removed `activity_log` query
- Removed `logs` parameter from `calculateComprehensiveStats()`
- Use only `routine_instances` data
- Simplified on-time/late calculation logic
- Added console logs for debugging

**Before**:
```javascript
// Get all activity logs
const { data: logs, error: logsError } = await supabase
  .from('activity_log')
  .select('reference_id, completion_date, completed_at, metadata')
  ...

// Also get routine_instances
const { data: instances, error: instancesError } = await supabase
  .from('routine_instances')
  ...

// Process both sources and check for duplicates
```

**After**:
```javascript
// Get routine_instances - PRIMARY SOURCE OF TRUTH
const { data: instances, error: instancesError } = await supabase
  .from('routine_instances')
  .select('routine_id, date, completed_at, status, late')
  .eq('user_id', userId)
  .eq('status', 'completed')
  ...

// Single source calculation
const calculatedStats = calculateComprehensiveStats(routines, instances || []);
```

### 2. `create_routine_performance_view.sql` (NEW)
**Location**: `database/create_routine_performance_view.sql`

**Purpose**: PostgreSQL view for fast aggregated statistics

**Features**:
- Pre-calculates all metrics at database level
- Uses SQL aggregations for performance
- Single query returns all stats
- Optional: Can be used for even faster queries

## How It Works

### 1. Data Flow
```
Routine Completion 
  ↓
routine_instances.late = true/false
  ↓
Stats Query (single table)
  ↓
Calculate percentages
  ↓
Display in UI
```

### 2. On-Time/Late Calculation Priority

**Primary**: Use `routine_instances.late` column directly
```javascript
if (instance.late !== null && instance.late !== undefined) {
  isLate = instance.late;
  isOnTime = !isLate;
}
```

**Fallback**: Calculate from completion time vs end_time
```javascript
else if (instance.completed_at && routine?.end_time) {
  // Compare completion time to scheduled end_time
  // Used when late flag is not set
}
```

**Default**: Assume on-time if no data available
```javascript
else {
  isOnTime = true;
  isLate = false;
}
```

### 3. Metrics Calculation

```javascript
// From routine_instances only
const onTimeCount = instances.filter(i => i.late === false).length;
const lateCount = instances.filter(i => i.late === true).length;
const totalCompleted = instances.length;

const onTimePercentage = totalCompleted > 0
  ? Math.round((onTimeCount / totalCompleted) * 100)
  : 0;

const latePercentage = totalCompleted > 0
  ? Math.round((lateCount / totalCompleted) * 100)
  : 0;
```

## Benefits

### Performance
- ✅ **50% fewer queries** (1 instead of 2)
- ✅ **Faster response** (no JSON parsing)
- ✅ **Simpler code** (no duplicate detection)

### Reliability
- ✅ **Single source of truth** (no data conflicts)
- ✅ **Structured data** (boolean vs JSON)
- ✅ **Consistent results** (one calculation method)

### Maintainability
- ✅ **Clearer logic** (straightforward flow)
- ✅ **Easier debugging** (one place to check)
- ✅ **Less code** (removed redundancy)

## Testing

### Verify Data
```sql
-- Check routine_instances has late flags set
SELECT 
  routine_id,
  date,
  status,
  late,
  completed_at
FROM routine_instances
WHERE user_id = '<your-user-id>'
  AND status = 'completed'
ORDER BY date DESC
LIMIT 10;
```

### Expected Results
- `late = false` for on-time completions
- `late = true` for late completions
- `late = null` for old data (before this feature)

### Console Logs
Check browser console for:
```
📊 [STATS] Loaded X completed routine instances
📊 [STATS CALC] Total completions: X
✅ [STATS CALC] On-time: X
⏰ [STATS CALC] Late: X
```

## Migration Notes

### Existing Data
- Old completions may have `late = null`
- These will default to "on-time" in stats
- No data migration needed

### Activity Log
- `activity_log` still contains metadata for historical tracking
- Not used for stats calculations anymore
- Can be kept for audit trail

## Optional: Use the View

For even better performance, you can use the `routine_performance` view:

### 1. Run the SQL
```bash
# In Supabase SQL Editor
Run: database/create_routine_performance_view.sql
```

### 2. Query the View
```javascript
const { data: stats } = await supabase
  .from('routine_performance')
  .select('*')
  .eq('user_id', userId);

// Returns pre-calculated stats!
```

### Benefits of View
- All calculations done at database level
- Instant results (no client-side calculation)
- Can add indexes for even faster queries
- Updates automatically when data changes

## Summary

| Aspect | Before | After |
|--------|--------|-------|
| **Tables Queried** | 2 (activity_log + routine_instances) | 1 (routine_instances) |
| **Data Source** | Mixed (JSON + structured) | Structured (boolean) |
| **Duplicate Detection** | Required | Not needed |
| **Performance** | Slower (2 queries + processing) | Faster (1 query) |
| **Reliability** | Can have conflicts | Single source of truth |
| **Code Complexity** | Higher | Lower |

## Next Steps

1. ✅ Test stats display in app
2. ✅ Verify console logs show correct counts
3. 🔄 (Optional) Run SQL to create `routine_performance` view
4. 🔄 (Optional) Switch to view-based queries for maximum performance

---

**Implementation Date**: December 12, 2025
**Impact**: Better performance, cleaner code, more reliable stats
