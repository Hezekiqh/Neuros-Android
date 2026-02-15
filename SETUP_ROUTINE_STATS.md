# 🎯 Quick Setup Guide: Routine Stats Integration

## What We Just Did

We've integrated the routine stats functionality so that when you click "VIEW STATS" in the Routine Options Modal, it will show detailed statistics for that specific routine.

## ✅ Files Modified

1. **AttributesScreen.js**
   - Added `RoutineStatsModal` import
   - Added state for `showRoutineStats` and `statsRoutineId`
   - Updated `handleViewRoutineStats()` to open the stats modal
   - Added the modal component at the end

## 📦 New Files Created

1. **components/RoutineStatsModal.js** - Modal wrapper for stats display
2. **components/RoutineStatsCard.js** - Detailed stats card component
3. **components/RoutineStatsDashboard.js** - Full dashboard (optional, for future)
4. **hooks/useRoutineStats.js** - Custom hook for fetching stats
5. **create_routine_stats_table.sql** - Database schema

## 🚀 Setup Steps

### Step 1: Run the SQL Script

You need to create the database table first. In your Supabase SQL Editor:

1. Go to Supabase Dashboard → SQL Editor
2. Paste the contents of `create_routine_stats_table.sql`
3. Click "Run"

This will:
- Create the `routine_stats` table
- Set up automatic stat tracking via triggers
- Create helpful views and functions

### Step 2: Test the Integration

1. **Start your app**: `npm start` or `expo start`
2. **Navigate to Attributes screen**
3. **Tap on a routine** that you've already completed
4. **Click "VIEW STATS"** in the options modal
5. **See your routine statistics!** 🎉

## 📊 What Stats You'll See

### Key Metrics (Always Visible)
- **Consistency Score** - How often you complete this routine (7-day percentage)
- **Current Streak** - Days in a row you've completed it
- **On-Time Rate** - Percentage of completions within scheduled time
- **Total Completions** - All-time completion count

### Expandable Details
When you tap the stats card header, you'll see:

#### 🔥 Streaks
- Current streak
- Best streak ever
- Last completion date

#### ⏰ Timing
- Average completion time (what time of day)
- On-time vs late completions
- Days between completions (for non-daily routines)

#### 📊 Performance
- 7-day consistency (completions vs scheduled)
- 30-day consistency
- Trend indicators

#### 🎁 Rewards
- Total XP earned from this routine
- Total screen time earned
- First completion date

## 🎨 How It Works

```
User Flow:
1. User taps completed routine → RoutineCard
2. RoutineOptionsModal opens with options
3. User taps "VIEW STATS" button
4. handleViewRoutineStats() is called
5. Sets statsRoutineId and shows modal
6. RoutineStatsModal displays → loads RoutineStatsCard
7. useRoutineStats hook fetches data from routine_performance view
8. Stats display beautifully with animations!
```

## 🔧 Customization Options

### Change Colors
In `RoutineStatsCard.js`, modify the badge logic:

```javascript
// Change consistency thresholds
consistencyBadge: stats.consistency_score_7d >= 80 ? '🔥' : 
                  stats.consistency_score_7d >= 50 ? '✅' : '⚠️'
```

### Add More Stats
In `useRoutineStats.js`, add new calculations:

```javascript
// Example: Add average XP per completion
const avgXpPerCompletion = stats.total_completions > 0 
  ? (stats.total_xp_earned / stats.total_completions).toFixed(0)
  : 0;
```

### Modify Triggers
To change when stats update, edit the trigger function in the SQL file:

```sql
-- The trigger runs automatically when activity_log gets a new routine completion
CREATE TRIGGER trigger_update_routine_stats
  AFTER INSERT ON activity_log
  FOR EACH ROW
  EXECUTE FUNCTION update_routine_stats();
```

## 🐛 Troubleshooting

### Stats Not Showing
**Problem**: Modal opens but shows "Complete this routine to see stats"

**Solutions**:
1. Check that you've run the SQL script in Supabase
2. Verify the routine has been completed at least once
3. Check console for errors: `console.log` statements in `useRoutineStats.js`
4. Verify `activity_log` has entries with `activity_type_id = 'routine'`

### Query Errors
**Problem**: Error fetching routine stats

**Solutions**:
1. Check RLS policies in Supabase
2. Verify the `routine_performance` view exists
3. Ensure user is authenticated (`userId` is not null)
4. Check Supabase logs for specific errors

### Stats Not Updating
**Problem**: Completed routines but stats don't change

**Solutions**:
1. Manually refresh: call `refreshStatWindows()` function
2. Check that completions are being logged to `activity_log`
3. Verify trigger is working: `SELECT * FROM pg_trigger WHERE tgname = 'trigger_update_routine_stats';`
4. Check if stats table is being updated: `SELECT * FROM routine_stats WHERE user_id = 'your-user-id';`

## 📈 Future Enhancements

Ideas to implement later:

1. **Weekly/Monthly View Toggle**
   ```javascript
   const [timeWindow, setTimeWindow] = useState('7d'); // '7d', '30d', 'all'
   ```

2. **Comparison Charts**
   - Compare this routine to your other routines
   - See how you're trending week-over-week

3. **Achievements/Badges**
   ```javascript
   // Award badges for milestones
   - 🥉 Bronze: 10 completions
   - 🥈 Silver: 50 completions
   - 🥇 Gold: 100 completions
   - 💎 Diamond: 7-day streak
   - 👑 Legendary: 30-day streak
   ```

4. **Export Stats**
   - Share your stats as an image
   - Export to CSV

5. **Predictive Insights**
   - "You usually complete this at 8:30 AM"
   - "You're 20% more likely to complete on weekdays"

## 🎯 Next Steps

1. ✅ Run the SQL script
2. ✅ Test the stats modal
3. ⭐ Complete a few routines to build up stats
4. 🎨 Customize colors/badges to match your theme
5. 📱 Add compact stats to routine cards (optional)
6. 📊 Add full dashboard for all routines (optional)

## 📚 Additional Resources

- **Full Guide**: `ROUTINE_STATS_GUIDE.md` - Complete documentation
- **SQL File**: `create_routine_stats_table.sql` - Database schema
- **Hook**: `hooks/useRoutineStats.js` - All available functions
- **Components**: 
  - `RoutineStatsModal.js` - Modal wrapper
  - `RoutineStatsCard.js` - Stats display
  - `RoutineStatsDashboard.js` - Full dashboard

---

**You're all set! 🎉** The stats modal should now work when you click "VIEW STATS" in the routine options menu.
