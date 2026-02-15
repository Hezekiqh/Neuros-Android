-- Add stats_start_date column to routines table
-- This column tracks when stats tracking should start from (for reset functionality)
-- Uses DATE type for simpler date comparisons

-- Add the column
ALTER TABLE public.routines 
ADD COLUMN IF NOT EXISTS stats_start_date DATE;

-- Add a comment explaining the column
COMMENT ON COLUMN public.routines.stats_start_date IS 
  'Date from which routine stats should be calculated. Used when user resets their stats.';

-- Verify the column was added
-- SELECT column_name, data_type 
-- FROM information_schema.columns 
-- WHERE table_name = 'routines' AND column_name = 'stats_start_date';
