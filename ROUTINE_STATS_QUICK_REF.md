# 🎯 Quick Reference: Routine Stats Single Source

## What We Did
✅ Refactored routine stats to use `routine_instances` as the **single source of truth**

## Key Changes

### Before vs After
| Before | After |
|--------|-------|
| 2 table queries | 1 table query |
| Parse JSON metadata | Use boolean column |
| Complex duplicate detection | No duplicates |
| Slower | Faster |

### Primary Data Source
**Table**: `routine_instances`
**Key Column**: `late` (boolean)
- `false` = On-time completion
- `true` = Late completion  
- `null` = Unknown (defaults to on-time)

## Files Changed

1. **EnhancedRoutineStatsCard.js** - Removed activity_log query, uses only routine_instances
2. **create_routine_performance_view.sql** (NEW) - Optional SQL view for even faster queries
3. **ROUTINE_STATS_SINGLE_SOURCE.md** (NEW) - Full documentation

## Testing

### Check Your Stats
1. Open app → Stats Screen → Routine Insights
2. Check browser console for:
   ```
   📊 [STATS] Loaded X completed routine instances
   ✅ [STATS CALC] On-time: X
   ⏰ [STATS CALC] Late: X
   ```

### Verify Database
```sql
SELECT routine_id, date, status, late, completed_at
FROM routine_instances
WHERE user_id = '<your-user-id>'
  AND status = 'completed'
ORDER BY date DESC;
```

## Optional Enhancement
Run `database/create_routine_performance_view.sql` in Supabase for pre-calculated stats (instant queries!)

## Benefits
- ✅ 50% fewer queries
- ✅ Single source of truth
- ✅ Cleaner, simpler code
- ✅ More reliable data
