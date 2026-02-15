-- =================================================================
-- Add is_hidden and is_pinned columns to routines table
-- These columns allow users to hide routines from main view 
-- and pin important routines to the top
-- =================================================================

-- Add is_hidden column (default false - routines are visible by default)
ALTER TABLE public.routines 
ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN DEFAULT false;

-- Add is_pinned column (default false - routines are not pinned by default)
ALTER TABLE public.routines 
ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN DEFAULT false;

-- Create index for faster filtering by hidden status
CREATE INDEX IF NOT EXISTS idx_routines_is_hidden ON public.routines(is_hidden);

-- Create index for faster sorting by pinned status
CREATE INDEX IF NOT EXISTS idx_routines_is_pinned ON public.routines(is_pinned);

-- Update any NULL values to false (in case column existed with NULLs)
UPDATE public.routines SET is_hidden = false WHERE is_hidden IS NULL;
UPDATE public.routines SET is_pinned = false WHERE is_pinned IS NULL;

-- Verify the columns were added
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'routines' AND column_name = 'is_hidden'
  ) THEN
    RAISE NOTICE '✅ is_hidden column exists in routines table';
  ELSE
    RAISE EXCEPTION '❌ is_hidden column was NOT added to routines table';
  END IF;
  
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'routines' AND column_name = 'is_pinned'
  ) THEN
    RAISE NOTICE '✅ is_pinned column exists in routines table';
  ELSE
    RAISE EXCEPTION '❌ is_pinned column was NOT added to routines table';
  END IF;
END $$;
