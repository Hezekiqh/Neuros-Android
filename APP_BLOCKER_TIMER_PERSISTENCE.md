# App Blocker Timer Persistence & Daily History

## Overview

The app blocker now stores all timer data in Supabase and saves daily results at midnight for historical tracking and statistics.

## Database Tables

### 1. `blocking_sessions` (Real-time tracking)
Stores the current day's blocking activity with timestamps for accurate background tracking.

| Column | Type | Description |
|--------|------|-------------|
| `user_id` | UUID | User identifier |
| `session_date` | DATE | The date (YYYY-MM-DD) |
| `is_blocking_active` | BOOLEAN | Whether blocking is currently ON |
| `blocking_started_at` | TIMESTAMPTZ | When current block session started |
| `unblocking_started_at` | TIMESTAMPTZ | When current unblock session started |
| `total_blocked_seconds_today` | INTEGER | Accumulated blocked time |
| `total_unblocked_seconds_today` | INTEGER | Accumulated unblocked time |
| `last_synced_at` | TIMESTAMPTZ | Last time timers were synced |

### 2. `daily_blocking_history` (Historical archive)
Stores the final results of each day's blocking activity for statistics and charts.

| Column | Type | Description |
|--------|------|-------------|
| `user_id` | UUID | User identifier |
| `date` | DATE | The date (YYYY-MM-DD) |
| `total_blocked_seconds` | INTEGER | Final blocked time for the day |
| `total_unblocked_seconds` | INTEGER | Final unblocked time for the day |
| `total_tracked_seconds` | INTEGER | Total time tracked (blocked + unblocked) |
| `blocked_percentage` | INTEGER | Percentage of time blocked (0-100) |
| `unblocked_percentage` | INTEGER | Percentage of time unblocked (0-100) |
| `final_state` | TEXT | Whether blocking was 'blocking' or 'unblocked' at end of day |
| `saved_at` | TIMESTAMPTZ | When the record was saved |

## How It Works

### Real-time Tracking (Timestamp-based)
The system uses timestamps instead of incrementing counters:

1. **When blocking starts**: `blocking_started_at = NOW()`
2. **When blocking stops**: Calculate elapsed time, add to `total_blocked_seconds_today`
3. **Live display**: `total_blocked_seconds + (NOW - blocking_started_at)`

This ensures accurate tracking even when the app is closed!

### Periodic Sync
Every **5 minutes**, the current timer values are synced to Supabase to prevent data loss.

### Midnight Transition
At midnight (detected every 60 seconds):

1. **Save daily history**: Final stats archived to `daily_blocking_history`
2. **Reset counters**: Start fresh for new day
3. **Inherit blocking state**: If blocking was ON, it stays ON
4. **Auto-block**: Apps are automatically blocked at midnight
5. **Force block iOS apps**: Native iOS blocking is re-enabled

## Usage in App

### Get Historical Stats
```javascript
const { getBlockingHistory } = useScreenTime();

// Get last 30 days of history
const history = await getBlockingHistory(30);

// history = [
//   { date: '2026-01-26', total_blocked_seconds: 43200, blocked_percentage: 75, ... },
//   { date: '2026-01-25', total_blocked_seconds: 39600, blocked_percentage: 68, ... },
//   ...
// ]
```

### Force Sync Timers
```javascript
const { syncBlockingTimers } = useScreenTime();

// Manually sync current timers to Supabase
await syncBlockingTimers();
```

### Get Today's Stats
```javascript
const { todayBlockingStats } = useScreenTime();

console.log(todayBlockingStats);
// {
//   blockedSeconds: 14400,
//   unblockedSeconds: 3600,
//   totalSeconds: 18000,
//   blockedPercentage: 80,
//   unblockedPercentage: 20,
// }
```

## Migration

Run the SQL migration in Supabase to create the `daily_blocking_history` table:

```bash
# In Supabase SQL Editor, run:
# supabase/migrations/create_daily_blocking_history.sql
```

## Key Features

- ✅ **Accurate background tracking** - Timestamps work even when app is closed
- ✅ **Periodic sync** - Timers synced to Supabase every 5 minutes
- ✅ **Daily history** - Results saved at midnight for statistics
- ✅ **Auto-block at midnight** - Apps automatically blocked each new day
- ✅ **State inheritance** - Blocking state carries over to new day
- ✅ **Offline support** - Local cache ensures data isn't lost

## Troubleshooting

### Timers not accumulating?
1. Check that `blocking_started_at` has a value in `blocking_sessions`
2. Ensure `is_blocking_active` is `true`
3. Call `syncBlockingTimers()` to force a sync

### History not showing?
1. Verify `daily_blocking_history` table exists in Supabase
2. Check that midnight transition ran (look for logs starting with "🌙")
3. Manually trigger history save: `await BlockingStatsService.saveDailyHistory()`
