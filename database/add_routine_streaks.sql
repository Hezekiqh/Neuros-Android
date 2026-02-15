-- ============================================
-- Routine Streaks Feature - Database Migration
-- ============================================
-- Adds columns to track consecutive days of routine completion without edits
-- When a routine is edited, the streak resets to a fractional value based on edit count
--
-- Example progression:
-- Day 1: Complete → routine_streak = 1
-- Day 2: Complete → routine_streak = 2
-- Day 3: Edit routine → routine_streak = 1.5, edit_count = 1
-- Day 4: Complete → routine_streak = 2.5
-- Day 5: Edit routine → routine_streak = 2.0, edit_count = 2
-- Day 6: Complete → routine_streak = 3.0

-- ============================================
-- Step 1: Add new columns to routines table
-- ============================================

-- Add routine_streak column
ALTER TABLE public.routines
ADD COLUMN IF NOT EXISTS routine_streak NUMERIC DEFAULT 0;

-- Add last_streak_reset_at column
ALTER TABLE public.routines
ADD COLUMN IF NOT EXISTS last_streak_reset_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;

-- Add edit_count column
ALTER TABLE public.routines
ADD COLUMN IF NOT EXISTS edit_count INTEGER DEFAULT 0;

-- ============================================
-- Step 2: Create performance index
-- ============================================

-- Index for sorting routines by streak (highest first)
CREATE INDEX IF NOT EXISTS idx_routines_streak 
ON public.routines(routine_streak DESC) 
TABLESPACE pg_default;

-- ============================================
-- Step 3: Set initial values for existing routines
-- ============================================

-- Initialize routine_streak and edit_count for existing routines
UPDATE public.routines
SET 
  routine_streak = COALESCE(routine_streak, 0),
  edit_count = COALESCE(edit_count, 0),
  last_streak_reset_at = COALESCE(last_streak_reset_at, NULL)
WHERE 
  routine_streak IS NULL 
  OR edit_count IS NULL;

-- ============================================
-- Step 4: Add column comments for documentation
-- ============================================

COMMENT ON COLUMN public.routines.routine_streak IS 
  'Tracks consecutive days the routine has been completed without edits. Stored as NUMERIC to support decimal values when reset by edits. Examples: 1 (1 day), 5 (5 days), 1.5 (reset after 1 edit), 2.0 (reset after 2 edits)';

COMMENT ON COLUMN public.routines.last_streak_reset_at IS 
  'Timestamp when the streak was last reset due to editing the routine. Used to determine if completion is consecutive (yesterday + today) vs gap in streak. Also updated when streak is incremented.';

COMMENT ON COLUMN public.routines.edit_count IS 
  'Count of how many times the routine has been edited. Used to calculate new streak starting value after edit: newStreak = 1.0 + (editCount × 0.5)';

-- ============================================
-- Verification Queries (uncomment to test)
-- ============================================

-- Verify new columns exist:
-- SELECT column_name, data_type, column_default 
-- FROM information_schema.columns 
-- WHERE table_name = 'routines' 
-- AND column_name IN ('routine_streak', 'last_streak_reset_at', 'edit_count');

-- Verify index was created:
-- SELECT indexname FROM pg_indexes 
-- WHERE tablename = 'routines' 
-- AND indexname LIKE '%streak%';

-- Check routines with non-zero streaks:
-- SELECT id, name, routine_streak, edit_count, last_streak_reset_at 
-- FROM routines 
-- WHERE is_active = true 
-- ORDER BY routine_streak DESC;
