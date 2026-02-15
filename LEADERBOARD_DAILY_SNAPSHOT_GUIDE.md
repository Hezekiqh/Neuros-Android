# Leaderboard Daily Snapshot & Freeze System

## Overview

The leaderboard now operates on a daily cycle with three distinct periods:

### 🕕 6 AM EST - Daily Snapshot
- **Hard capture** of all player positions
- This becomes the `baseline_rank` for the entire day
- All movement arrows throughout the day compare against this snapshot
- Previous day's baseline becomes `previous_rank` for historical tracking

### 🔓 8 AM - 8 PM EST - Active Period
- Leaderboard positions update **hourly**
- Arrows (↑/↓) show movement compared to the **6 AM baseline**
- Example: If you were #5 at 6 AM and are now #3, you see ↑2 green arrow

### ❄️ 8 PM - 8 AM EST - Frozen Period
- Leaderboard positions are **frozen**
- No updates occur during this time
- Arrows remain based on last active position vs 6 AM baseline
- UI shows "FROZEN" status with snowflake icon

## Database Changes

New columns added to `profiles` table:

```sql
baseline_rank INTEGER DEFAULT NULL  -- 6 AM daily snapshot position
baseline_captured_at DATE DEFAULT NULL  -- Date of last baseline capture
```

## New SQL Functions

### `capture_daily_baseline()`
- Runs once daily at 6 AM EST
- Captures current rankings as baseline
- Moves previous baseline to `previous_rank`

### `refresh_hourly_positions()`
- Runs hourly from 7 AM to 8 PM EST
- Updates `rank_position` without touching baseline
- Enables real-time competition during active hours

### `get_leaderboard_status()`
- Returns current leaderboard state (frozen/active)
- Can be called from app if needed

## Cron Schedule (UTC times)

| EST Time | UTC Time | Action |
|----------|----------|--------|
| 6 AM EST | 11:00 UTC | `capture_daily_baseline()` |
| 7 AM - 8 PM EST | 12:00 - 01:00 UTC | `refresh_hourly_positions()` (hourly) |
| 8 PM - 8 AM EST | - | No updates (frozen) |

## UI Changes

### Timer Display
- Shows "🔄 LIVE" during active period (8 AM - 8 PM)
- Shows "❄️ FROZEN" during frozen period (8 PM - 8 AM)
- Countdown shows time until next state change

### Arrow Calculations
- All arrows compare current `rank` to `baseline_rank` (6 AM snapshot)
- Green up arrow: Position improved since 6 AM
- Red down arrow: Position dropped since 6 AM
- No arrow: Same position as 6 AM

### Help Modal
- Updated with new slides explaining the daily cycle
- Explains snapshot, active, and frozen periods

### Notification Settings
- Updated schedule: 6 AM (snapshot), 8 AM (unfreeze), 8 PM (freeze)
- Info text explains the three periods

## Migration Steps

1. Run the SQL migration: `leaderboard_daily_snapshot_v2.sql`
2. Set up cron jobs (or call RPC functions from app/external service)
3. Initial baseline capture will populate on first 6 AM run

## Files Changed

- `components/Screens/Stats/LeaderboardScreen.js` - Main leaderboard UI
- `supabase/migrations/leaderboard_daily_snapshot_v2.sql` - Database migration

## Testing

To verify the system is working:

```sql
SELECT 
  username,
  card_score,
  baseline_rank,
  rank_position,
  CASE 
    WHEN baseline_rank IS NULL THEN 'NEW'
    WHEN rank_position < baseline_rank THEN '↑' || (baseline_rank - rank_position)
    WHEN rank_position > baseline_rank THEN '↓' || (rank_position - baseline_rank)
    ELSE '━'
  END as change_from_baseline,
  baseline_captured_at
FROM profiles
WHERE card_score > 0
ORDER BY rank_position ASC
LIMIT 20;
```
