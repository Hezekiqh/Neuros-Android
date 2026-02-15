# 🔥 Routine Streaks - Quick Setup Checklist

## Setup Checklist

### Phase 1: Database Setup (Do This First!)

- [ ] Open Supabase Dashboard
- [ ] Go to SQL Editor
- [ ] Create new query
- [ ] Copy entire contents of `database/add_routine_streaks.sql`
- [ ] Paste into SQL Editor
- [ ] Click **Run**
- [ ] Verify no errors in SQL response
- [ ] Confirm columns exist:
  ```sql
  SELECT column_name FROM information_schema.columns 
  WHERE table_name = 'routines' 
  AND column_name IN ('routine_streak', 'edit_count', 'last_streak_reset_at');
  ```

### Phase 2: Code Verification

Check that all files are in place:

- [ ] `components/Screens/Stats/RoutineStreaksCard.js` exists
- [ ] `components/Screens/Attributes/services/RoutineInteractionService.js` updated
  - Check line ~260: Streak update logic present
- [ ] `components/Screens/Attributes/hooks/useAttributesLogic.js` updated
  - Check line ~1050: Edit detection and streak reset logic
- [ ] `components/Screens/Attributes/components/EnhancedRoutineStatsCard.js` updated
  - Check imports include `RoutineStreaksCard`
  - Check render includes `<RoutineStreaksCard ... />`

### Phase 3: Testing

Complete these tests in order:

#### Test 1: First Streak Build
1. [ ] Start app: `npm start`
2. [ ] Navigate to Attributes
3. [ ] Complete any routine (e.g., Morning Routine)
4. [ ] View Stats
5. [ ] Verify RoutineStreaksCard appears below Daily Routine Count
6. [ ] Verify routine shows `streak: 1` with 🔥 emoji
7. [ ] No errors in console

#### Test 2: Consecutive Day Streak
1. [ ] Complete same routine tomorrow
2. [ ] Check database or stats view
3. [ ] Verify `routine_streak` = 2
4. [ ] Still see 🔥 emoji (not ❄️)

#### Test 3: Streak Break
1. [ ] Skip completing the routine for a day
2. [ ] Complete again 2+ days later
3. [ ] Verify `routine_streak` resets to 1
4. [ ] Emoji changes back to ❄️ → 🔥

#### Test 4: Edit Reset
1. [ ] Build routine streak to at least 3 days
2. [ ] Edit the routine (change name, time, or tasks)
3. [ ] View stats immediately
4. [ ] Verify `routine_streak` = 1.5 (reset value)
5. [ ] Verify `edit_count` = 1
6. [ ] Verify edit badge shows "×1" on the routine card

#### Test 5: Streak After Edit
1. [ ] Complete edited routine
2. [ ] Verify `routine_streak` = 2.5 (1.5 + 1)
3. [ ] Edit again
4. [ ] Verify `routine_streak` = 2.0 (reset with 2 edits)
5. [ ] Verify `edit_count` = 2
6. [ ] Verify edit badge shows "×2"

#### Test 6: Long Streak
1. [ ] Complete same routine for 10+ consecutive days
2. [ ] Verify emoji changes:
   - 1-6 days: 🔥
   - 7-29 days: 🔥🔥
   - 30+ days: 🔥🔥🔥
3. [ ] Color changes: orange → red → bright red
4. [ ] Numbers stay correct

#### Test 7: UI Responsiveness
1. [ ] Open stats view
2. [ ] Verify RoutineStreaksCard loads without lag
3. [ ] Verify legend displays correctly
4. [ ] Test with multiple routines (3+)
5. [ ] Verify sorting by streak (highest first)
6. [ ] No console errors or warnings

### Phase 4: Documentation & Handoff

- [ ] Read `ROUTINE_STREAKS_GUIDE.md` for full details
- [ ] Share guide with team
- [ ] Update user documentation if needed
- [ ] Note any customization made to decimal multiplier formula
- [ ] Add to app changelog

## Common Issues & Quick Fixes

### Issue: "RoutineStreaksCard is not defined"
**Fix**: Check import in EnhancedRoutineStatsCard.js line 9
```javascript
import RoutineStreaksCard from '../../Stats/RoutineStreaksCard';
```

### Issue: Streaks always show as 0
**Fix**: Run SQL migration - columns might not exist
```sql
SELECT routine_streak FROM routines LIMIT 1;
```

### Issue: Edits don't reset streak
**Fix**: Verify updateLogic at line ~1050 in useAttributesLogic.js has the streak reset code

### Issue: Decimal streaks showing 1.0 instead of 1
**Fix**: This is correct! Just a display preference. You can modify RoutineStreaksCard.js line 49 to round if desired

### Issue: Edit count not incrementing
**Fix**: Ensure you're in UPDATE mode (not CREATE mode)
```javascript
if (canUpdate) { // This branch must be taken
  // edit count should increment here
}
```

## Performance Notes

- Streaks query uses index: `idx_routines_streak`
- Sorting by streak is fast (O(log n))
- Updates to streak happen on completion (quick)
- Minimal database overhead

## Rollback (If Needed)

To remove streaks feature:

1. Remove streak columns:
```sql
ALTER TABLE public.routines
DROP COLUMN IF EXISTS routine_streak,
DROP COLUMN IF EXISTS last_streak_reset_at,
DROP COLUMN IF EXISTS edit_count;
```

2. Remove import from EnhancedRoutineStatsCard.js
3. Remove `<RoutineStreaksCard ... />` render
4. Remove persistence logic additions from RoutineInteractionService.js
5. Remove edit detection from useAttributesLogic.js

## Next Steps After Setup

1. Monitor user engagement with streaks
2. Gather feedback on streak mechanics
3. Consider streak freeze feature
4. Plan badge/milestone system
5. Add to social/leaderboard features

---

**Setup Time**: ~10 minutes

**Testing Time**: ~15 minutes

**Total**: ~25 minutes

**Status After Setup**: ✅ Ready for production
