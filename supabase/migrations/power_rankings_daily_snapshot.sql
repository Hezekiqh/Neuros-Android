-- =====================================================
-- POWER RANKINGS DAILY SNAPSHOT MIGRATION
-- =====================================================
-- This migration adds rank tracking columns to profiles
-- and creates a daily cron job to snapshot rankings
-- =====================================================

-- Step 1: Add ranking columns to profiles table
-- Run this in Supabase SQL Editor
-- =====================================================

ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS rank_position INTEGER DEFAULT NULL;

ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS previous_rank INTEGER DEFAULT NULL;

ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS rank_updated_at TIMESTAMP WITH TIME ZONE DEFAULT NULL;

-- Create index for faster ranking queries
CREATE INDEX IF NOT EXISTS idx_profiles_card_score ON profiles(card_score DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_rank_position ON profiles(rank_position ASC);


-- =====================================================
-- Step 2: Create the daily ranking calculation function
-- =====================================================

CREATE OR REPLACE FUNCTION calculate_daily_rankings()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Step 1: Move current rank to previous rank (for change indicators)
  UPDATE profiles 
  SET previous_rank = rank_position
  WHERE card_score > 0;

  -- Step 2: Calculate and assign new rankings based on card_score
  WITH ranked_users AS (
    SELECT 
      id,
      ROW_NUMBER() OVER (ORDER BY card_score DESC, created_at ASC) as new_rank
    FROM profiles
    WHERE card_score > 0
  )
  UPDATE profiles p
  SET 
    rank_position = ru.new_rank,
    rank_updated_at = NOW()
  FROM ranked_users ru
  WHERE p.id = ru.id;

  -- Step 3: Clear ranks for users with no cards
  UPDATE profiles
  SET 
    rank_position = NULL,
    previous_rank = NULL
  WHERE card_score = 0 OR card_score IS NULL;

END;
$$;


-- =====================================================
-- Step 3: Initialize rankings for the first time
-- Run this once after adding the columns
-- =====================================================

-- First run: Set initial rankings (no previous_rank yet)
WITH ranked_users AS (
  SELECT 
    id,
    ROW_NUMBER() OVER (ORDER BY card_score DESC, created_at ASC) as new_rank
  FROM profiles
  WHERE card_score > 0
)
UPDATE profiles p
SET 
  rank_position = ru.new_rank,
  rank_updated_at = NOW()
FROM ranked_users ru
WHERE p.id = ru.id;


-- =====================================================
-- Step 4: Set up cron jobs (requires pg_cron extension)
-- 4 refreshes daily: 12 AM, 6 AM, 12 PM, 6 PM EST
-- EST = UTC-5, so:
--   12 AM EST = 05:00 UTC
--   6 AM EST  = 11:00 UTC
--   12 PM EST = 17:00 UTC
--   6 PM EST  = 23:00 UTC
-- =====================================================

-- Enable pg_cron extension (may require Supabase Pro plan)
-- CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Schedule 12 AM EST (05:00 UTC)
-- SELECT cron.schedule(
--   'rankings-refresh-midnight',
--   '0 5 * * *',
--   $$SELECT calculate_daily_rankings()$$
-- );

-- Schedule 6 AM EST (11:00 UTC)
-- SELECT cron.schedule(
--   'rankings-refresh-6am',
--   '0 11 * * *',
--   $$SELECT calculate_daily_rankings()$$
-- );

-- Schedule 12 PM EST (17:00 UTC)
-- SELECT cron.schedule(
--   'rankings-refresh-noon',
--   '0 17 * * *',
--   $$SELECT calculate_daily_rankings()$$
-- );

-- Schedule 6 PM EST (23:00 UTC)
-- SELECT cron.schedule(
--   'rankings-refresh-6pm',
--   '0 23 * * *',
--   $$SELECT calculate_daily_rankings()$$
-- );


-- =====================================================
-- ALTERNATIVE: Manual trigger via Edge Function
-- =====================================================
-- If pg_cron is not available, you can call the function
-- manually from a Supabase Edge Function or external cron:
--
-- SELECT calculate_daily_rankings();


-- =====================================================
-- Step 5: Create RPC endpoint for manual refresh (optional)
-- =====================================================

-- This allows calling the function from the app if needed
CREATE OR REPLACE FUNCTION refresh_power_rankings()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result json;
BEGIN
  PERFORM calculate_daily_rankings();
  
  SELECT json_build_object(
    'success', true,
    'message', 'Rankings refreshed successfully',
    'updated_at', NOW()
  ) INTO result;
  
  RETURN result;
END;
$$;


-- =====================================================
-- Verification Query: Check current rankings
-- =====================================================
-- Run this to verify rankings are working:
--
-- SELECT 
--   username,
--   card_score,
--   rank_position,
--   previous_rank,
--   CASE 
--     WHEN previous_rank IS NULL THEN 'NEW'
--     WHEN rank_position < previous_rank THEN '↑' || (previous_rank - rank_position)
--     WHEN rank_position > previous_rank THEN '↓' || (rank_position - previous_rank)
--     ELSE '━'
--   END as change
-- FROM profiles
-- WHERE card_score > 0
-- ORDER BY rank_position ASC
-- LIMIT 50;
