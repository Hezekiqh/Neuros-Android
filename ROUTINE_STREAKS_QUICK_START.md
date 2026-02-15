# 🔥 Routine Streaks - Quick Start Guide

## What You Built

A routine streak tracking system that counts consecutive days a routine is completed **without being edited**. When edited, the streak resets to a fractional value based on edit history.

---

## 🚀 Setup (3 Minutes)

### 1. Run Database Migration

**Go to Supabase → SQL Editor**

1. Create new query
2. Copy/paste this SQL:

```sql
-- Add new columns to track streaks
ALTER TABLE public.routines
ADD COLUMN IF NOT EXISTS routine_streak NUMERIC DEFAULT 0;

ALTER TABLE public.routines
ADD COLUMN IF NOT EXISTS last_streak_reset_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;

ALTER TABLE public.routines
ADD COLUMN IF NOT EXISTS edit_count INTEGER DEFAULT 0;

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_routines_streak 
ON public.routines(routine_streak DESC);

-- Initialize existing routines
UPDATE public.routines
SET routine_streak = 0, edit_count = 0
WHERE routine_streak IS NULL OR edit_count IS NULL;
```

3. Click **Run** ✅

### 2. Test It

```bash
npm start
```

1. **Complete a routine** → See `routine_streak = 1`
2. **Complete tomorrow** → See `routine_streak = 2`
3. **Edit the routine** → See `routine_streak = 1.5` and `edit_count = 1`
4. **View Stats** → See new **ROUTINE STREAKS** card

---

## 📊 How It Works

### Completion Flow
```
Complete Routine
    ↓
Check if consecutive (yesterday + today)
    ├─ YES → routine_streak += 1 ✅
    ├─ NO (gap) → routine_streak = 1 (reset)
    └─ FIRST → routine_streak = 1
    ↓
Display in stats 🎉
```

### Edit Flow
```
Edit Routine
    ↓
Fetch current edit_count
    ↓
Calculate: newStreak = 1.0 + (editCount × 0.5)
    ├─ 0 edits before → 1.0
    ├─ 1 edit before → 1.5
    ├─ 2 edits before → 2.0
    └─ 3 edits before → 2.5
    ↓
Increment edit_count
    ↓
Update database 💾
```

---

## 🎨 Visual System

| Streak | Emoji | Color | Status |
|--------|-------|-------|--------|
| 0 | ❄️ | Gray | No streak |
| 1-6 | 🔥 | Orange | Building |
| 7-29 | 🔥🔥 | Red | Strong |
| 30+ | 🔥🔥🔥 | Bright Red | Legendary |

---

## 📁 Files Changed

### Created (2 files)
```
✅ components/Screens/Stats/RoutineStreaksCard.js (NEW)
✅ database/add_routine_streaks.sql (NEW)
```

### Modified (3 files)
```
✏️ components/Screens/Attributes/services/RoutineInteractionService.js
   → Added streak increment logic in persistRoutineCompletion()

✏️ components/Screens/Attributes/hooks/useAttributesLogic.js
   → Added streak reset logic in handleRoutineSave()

✏️ components/Screens/Attributes/components/EnhancedRoutineStatsCard.js
   → Imported and rendered RoutineStreaksCard
```

---

## 💡 Examples

### Perfect Week
```
Mon: Complete → streak = 1 🔥
Tue: Complete → streak = 2 🔥
Wed: Complete → streak = 3 🔥
Thu: Complete → streak = 4 🔥
Fri: Complete → streak = 5 🔥
Sat: Complete → streak = 6 🔥
Sun: Complete → streak = 7 🔥🔥 ← Promoted!
```

### Edit During Streak
```
Days 1-5: streak = 5
Day 6: Edit routine
       → streak = 1.5 (reset with multiplier)
       → edit_count = 1
Day 7: Complete → streak = 2.5
Day 8: Complete → streak = 3.5
```

### Broken Streak
```
Days 1-4: streak = 4
Day 5: Skip (no completion)
Day 6: Complete → streak = 1 ❄️ (reset!)
```

---

## ✅ Verification Checklist

After setup, verify:

- [ ] SQL migration runs without errors
- [ ] New columns appear in Supabase (routine_streak, last_streak_reset_at, edit_count)
- [ ] Complete a routine → streak becomes 1
- [ ] Complete next day → streak becomes 2
- [ ] Edit routine → streak becomes 1.5
- [ ] RoutineStreaksCard shows in stats
- [ ] Emojis display correctly
- [ ] No console errors

---

## 🔍 Database Queries

**View all streaks:**
```sql
SELECT id, name, routine_streak, edit_count, last_streak_reset_at
FROM routines
WHERE is_active = true
ORDER BY routine_streak DESC;
```

**Find broken streaks:**
```sql
SELECT name, routine_streak
FROM routines
WHERE routine_streak < 1
AND is_active = true;
```

**See editing history:**
```sql
SELECT name, edit_count, routine_streak
FROM routines
WHERE edit_count > 0
ORDER BY edit_count DESC;
```

---

## 🎯 Key Features

| Feature | Description |
|---------|-------------|
| **Consecutive Tracking** | Only counts unbroken days |
| **Edit Detection** | Automatically resets on edit |
| **Edit Multiplier** | Streak starts at 1.5, 2.0, 2.5, etc. |
| **Visual Feedback** | Emojis and colors show progress |
| **Performance** | Indexed for fast queries |
| **Backwards Compatible** | Works with existing routines |

---

## 🐛 Troubleshooting

**Streaks not updating?**
- Verify SQL ran successfully
- Check that columns exist: `SELECT routine_streak FROM routines LIMIT 1;`
- Try completing a routine again

**Edit doesn't reset streak?**
- Make sure you're in UPDATE mode (editing existing routine)
- Check browser console for errors
- Verify edit actually saves to database

**Emoji/Colors not showing?**
- Check that RoutineStreaksCard.js exists in correct path
- Verify import in EnhancedRoutineStatsCard.js
- Check for console errors

---

## 📚 Full Documentation

For complete details, see:
- `ROUTINE_STREAKS_GUIDE.md` - Full feature documentation
- `ROUTINE_STREAKS_IMPLEMENTATION.md` - Implementation details
- Code comments in component files

---

## 🎉 You're Done!

The routine streaks system is ready to use. Users can now:
- ✅ Build and maintain streaks
- ✅ See visual progress
- ✅ Track editing history
- ✅ View all streaks in stats

**Next steps (optional):**
- Add streak badges at milestones
- Create leaderboard with streaks
- Add notifications before streak breaks
- Implement "freeze" feature

---

**Version**: 1.0
**Status**: ✅ Ready
**Last Updated**: 2025-12-12
