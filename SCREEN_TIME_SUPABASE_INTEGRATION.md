# Screen Time Supabase Integration

## Overview
This implementation connects the app's screen time blocking/unblocking timer to Supabase for cloud storage, analytics, and cross-device sync.

## Architecture

### Database Tables

1. **`daily_screen_time`** - Daily aggregated stats
   - `blocked_seconds` - Total time apps were blocked today
   - `unblocked_seconds` - Total time apps were unblocked today
   - `sessions_started` - Number of sessions started today
   - `sessions_completed` - Number of sessions completed today
   - `unblock_count` - Times user started an unblock session
   - `blocker_shown_count` - Times blocker modal appeared

2. **`screen_time_sessions`** - Individual session tracking
   - `started_at` - Session start timestamp
   - `ended_at` - Session end timestamp
   - `planned_duration_minutes` - Requested duration
   - `actual_duration_seconds` - Actual duration if ended early
   - `ended_early` - Boolean flag
   - `blocked_seconds_before` - Context before session

3. **`blocker_activity_log`** - Activity tracking
   - `shown_at` - When blocker appeared
   - `app_name` - Which app triggered it
   - `dismissed` - User dismissed or started session
   - `session_started_id` - Link to session if started

### Data Flow

```
┌─────────────────┐
│   React Native  │
│   (AsyncStorage)│  ← Fast local storage for UI
└────────┬────────┘
         │
         │ Sync every 30s
         ↓
┌─────────────────┐
│  Supabase RPC   │  ← Helper functions
└────────┬────────┘
         │
         ↓
┌─────────────────┐
│  Supabase DB    │  ← Cloud storage
└─────────────────┘
```

## Setup Instructions

### 1. Run the SQL Migration

```bash
# From the Phoenix directory
cd database
psql YOUR_SUPABASE_CONNECTION_STRING < create_screen_time_tracking.sql
```

Or in Supabase Dashboard:
1. Go to SQL Editor
2. Copy contents of `database/create_screen_time_tracking.sql`
3. Run the query

### 2. Verify Tables Created

```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_name IN ('daily_screen_time', 'screen_time_sessions', 'blocker_activity_log');
```

### 3. Test the Integration

```javascript
// In your React Native app, check the logs
console.log('Look for these log messages:');
// ✅ Daily screen time synced successfully
// 📊 Supabase session created: [session-id]
// 📊 Synced to Supabase: { blockedSeconds: X, unblockedSeconds: Y }
```

## How It Works

### Starting a Session
1. User clicks "START SESSION" button
2. `startSession()` function calculates total blocked time before session
3. Creates a row in `screen_time_sessions` table
4. Stores session ID in React state
5. Starts unblocking timer

### During Session
1. Every 60 seconds (1 minute), `syncToSupabase()` runs automatically
2. Updates `daily_screen_time` with current totals (rounded to minutes)
3. Saves to AsyncStorage for instant UI updates

### Ending a Session
1. User clicks "END SESSION" or timer expires
2. `endSession()` updates the session record with:
   - `ended_at` timestamp
   - `actual_duration_seconds`
   - `ended_early` boolean
3. Increments `sessions_completed` counter
4. Syncs final stats to Supabase

### Blocker Activity Logging
1. When blocker modal appears, logs to `blocker_activity_log`
2. Increments `blocker_shown_count` in daily stats
3. If user starts session, links to session ID

## API Reference

### Helper Functions

#### `syncDailyScreenTime(userId, stats)`
Syncs daily aggregated stats to Supabase.

```javascript
await syncDailyScreenTime(userId, {
  blockedSeconds: 3600,
  unblockedSeconds: 1800,
  sessionsStarted: 3,
  sessionsCompleted: 2,
  unblockCount: 3,
  blockerShownCount: 10
});
```

#### `startScreenTimeSession(userId, plannedDurationMinutes, blockedSecondsBefore)`
Creates a new session in Supabase.

```javascript
const { success, sessionId } = await startScreenTimeSession(
  userId, 
  30, // 30 minutes
  7200 // 2 hours blocked before
);
```

#### `endScreenTimeSession(sessionId, endedEarly, actualDurationSeconds)`
Ends an existing session.

```javascript
await endScreenTimeSession(
  sessionId, 
  false, // not ended early
  1800 // 30 minutes in seconds
);
```

#### `logBlockerActivity(userId, appName, dismissed, sessionStartedId)`
Logs blocker modal appearance.

```javascript
await logBlockerActivity(
  userId, 
  'Instagram', 
  false, // user started session
  sessionId // link to session
);
```

## Database Queries

### Get Today's Stats
```sql
SELECT * FROM get_today_screen_time_stats('user-uuid');
```

Returns:
- `blocked_seconds`
- `unblocked_seconds`
- `blocked_percentage`
- `unblocked_percentage`
- `total_seconds`
- `sessions_started`
- `unblock_count`

### Get Weekly Trends
```sql
SELECT * FROM get_weekly_screen_time_trends('user-uuid');
```

Returns 7 days of data for charts/graphs.

### Get All Sessions
```sql
SELECT * FROM screen_time_sessions 
WHERE user_id = 'user-uuid' 
ORDER BY started_at DESC 
LIMIT 10;
```

## Performance Considerations

### Sync Frequency
- **AsyncStorage**: Instant (every state change)
- **Supabase**: Every 60 seconds / 1 minute (throttled)
- **Manual sync**: On session start/end

### Why Throttle?
- Reduces API calls (Supabase has rate limits)
- Reduces battery usage
- Updates by the minute, not second (more meaningful metrics)
- Still provides near-real-time data

### Offline Support
- App works 100% offline (AsyncStorage)
- Syncs automatically when connection restored
- No data loss if offline

## Testing

### Test Blocked Time Tracking
```javascript
// 1. Enable app blocking
// 2. Wait 5 minutes with apps blocked
// 3. Check Supabase:
SELECT blocked_seconds FROM daily_screen_time 
WHERE user_id = 'your-user-id' 
  AND date = CURRENT_DATE;
// Should show 300 seconds (5 minutes, rounded to nearest minute)
// Note: Updates happen once per minute, not every second
```

### Test Session Tracking
```javascript
// 1. Start a 10-minute session
// 2. End it after 5 minutes
// 3. Check Supabase:
SELECT 
  planned_duration_minutes,
  actual_duration_seconds,
  ended_early
FROM screen_time_sessions 
WHERE user_id = 'your-user-id' 
ORDER BY started_at DESC 
LIMIT 1;
// Should show: 10 min planned, ~300 sec actual, ended_early = true
```

### Test Blocker Activity
```javascript
// 1. Trigger blocker modal 3 times
// 2. Check Supabase:
SELECT COUNT(*) FROM blocker_activity_log 
WHERE user_id = 'your-user-id' 
  AND shown_at::date = CURRENT_DATE;
// Should show: 3
```

## Future Enhancements

### Analytics Dashboard
- Weekly/monthly charts
- Compare with other users (leaderboard)
- Identify peak blocking times
- Session success rate

### Notifications
- "You've been focused for 2 hours! 🎉"
- "Most productive day this week!"
- Weekly summary reports

### Cross-Device Sync
- Switch from phone to tablet
- Data follows the user
- Consistent experience

### AI Insights
- "You're most productive from 9-11am"
- "Your longest blocking streak was Tuesday"
- "Try blocking apps earlier tomorrow"

## Troubleshooting

### Sync Not Working
```javascript
// Check these logs:
console.log('userId:', userId); // Should be UUID
console.log('lastSyncTime:', lastSyncTimeRef.current); // Should update
// If userId is null, user not logged in
```

### Duplicate Rows
```sql
-- Check for duplicates:
SELECT user_id, date, COUNT(*) 
FROM daily_screen_time 
GROUP BY user_id, date 
HAVING COUNT(*) > 1;

-- Fix: The UNIQUE constraint should prevent this
-- If found, delete duplicates manually
```

### Missing Data
```sql
-- Check if data exists:
SELECT * FROM daily_screen_time 
WHERE user_id = 'your-user-id' 
ORDER BY date DESC;

-- If empty, check:
-- 1. Is user logged in? (userId in context)
-- 2. Are permissions granted?
-- 3. Check app logs for errors
```

## Maintenance

### Cleanup Old Data
```sql
-- Delete sessions older than 90 days
DELETE FROM screen_time_sessions 
WHERE started_at < NOW() - INTERVAL '90 days';

-- Delete activity logs older than 30 days
DELETE FROM blocker_activity_log 
WHERE shown_at < NOW() - INTERVAL '30 days';
```

### Backup Data
```bash
# Export to CSV
psql YOUR_CONNECTION_STRING -c "COPY (SELECT * FROM daily_screen_time) TO STDOUT WITH CSV HEADER" > backup.csv
```

## Security

### Row Level Security (RLS)
- Users can only access their own data
- Enforced at database level
- No way to bypass (even with direct API calls)

### API Keys
- Never commit Supabase keys to git
- Use environment variables
- Rotate keys if exposed

## Support

For issues or questions:
1. Check logs in React Native debugger
2. Check Supabase logs in dashboard
3. Verify RLS policies are active
4. Test with SQL queries directly

---

**Last Updated**: December 12, 2025
**Version**: 1.0.0
