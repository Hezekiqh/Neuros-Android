-- =====================================================
-- LEADERBOARD DAILY SNAPSHOT V2 MIGRATION
-- =====================================================
-- Updated leaderboard logic:
-- - 6 AM EST: Daily snapshot captured (for historical tracking)
-- - 8 AM EST: Baseline captured at end of freeze (arrows reference this position)
-- - 8 AM - 11 PM EST: Hourly position updates with arrows based on 8 AM baseline
-- - 11 PM - 8 AM EST: Leaderboard positions frozen
-- =====================================================

-- Step 1: Add baseline_rank column to profiles table
-- This stores the 8 AM baseline (end of freeze) used for arrow calculations
-- =====================================================

ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS baseline_rank INTEGER DEFAULT NULL;

ALTER TABLE profiles 
ADD COLUMN IF NOT EXISTS baseline_captured_at DATE DEFAULT NULL;


-- =====================================================
-- Step 2: Create the 8 AM baseline capture function
-- This runs at 8 AM EST (end of freeze) and sets the baseline for arrows
-- =====================================================

CREATE OR REPLACE FUNCTION capture_daily_baseline()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Calculate and assign rankings based on card_score
  -- This becomes the baseline that arrows will reference throughout the day
  WITH ranked_users AS (
    SELECT 
      id,
      ROW_NUMBER() OVER (ORDER BY card_score DESC, created_at ASC) as new_rank
    FROM profiles
    WHERE card_score > 0
  )
  UPDATE profiles p
  SET 
    baseline_rank = ru.new_rank,
    baseline_captured_at = CURRENT_DATE,
    rank_position = ru.new_rank,
    previous_rank = COALESCE(baseline_rank, ru.new_rank), -- Store yesterday's baseline as previous
    rank_updated_at = NOW()
  FROM ranked_users ru
  WHERE p.id = ru.id;

  -- Clear ranks for users with no cards
  UPDATE profiles
  SET 
    baseline_rank = NULL,
    rank_position = NULL,
    previous_rank = NULL
  WHERE card_score = 0 OR card_score IS NULL;

END;
$$;


-- =====================================================
-- Step 3: Create hourly position refresh function
-- Updates current rank_position WITHOUT touching baseline_rank
-- Only called between 8 AM - 11 PM EST
-- =====================================================

CREATE OR REPLACE FUNCTION refresh_hourly_positions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Calculate and assign current rankings based on card_score
  -- baseline_rank stays the same (captured at 8 AM, end of freeze)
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

END;
$$;


-- =====================================================
-- Step 4: Set up cron jobs
-- 8 AM EST = 13:00 UTC - Daily baseline capture (end of freeze)
-- Every hour from 9 AM to 11 PM EST - Hourly position updates
-- =====================================================

-- Schedule 8 AM EST daily baseline capture (13:00 UTC) - END OF FREEZE
-- SELECT cron.schedule(
--   'leaderboard-daily-baseline',
--   '0 13 * * *',
--   $$SELECT capture_daily_baseline()$$
-- );

-- Schedule hourly refreshes from 9 AM to 11 PM EST
-- 9 AM EST = 14:00 UTC through 11 PM EST = 04:00 UTC (next day)
-- 
-- Or use a single job that runs every hour and checks the time:
-- SELECT cron.schedule(
--   'leaderboard-hourly-check',
--   '0 * * * *',
--   $$
--   DO $$
--   DECLARE
--     current_est_hour INTEGER;
--   BEGIN
--     -- Get current hour in EST (UTC-5)
--     current_est_hour := EXTRACT(HOUR FROM NOW() AT TIME ZONE 'America/New_York')::INTEGER;
--     
--     -- 8 AM baseline capture (end of freeze, arrows reference this)
--     IF current_est_hour = 8 THEN
--       PERFORM capture_daily_baseline();
--     -- Hourly refresh between 9 AM and 11 PM EST (9-23)
--     ELSIF current_est_hour >= 9 AND current_est_hour <= 23 THEN
--       PERFORM refresh_hourly_positions();
--     END IF;
--   END;
--   $$
--   $$
-- );


-- =====================================================
-- Step 5: RPC endpoints for manual calls from app
-- =====================================================

-- Capture daily baseline (call at 8 AM EST from app if cron unavailable)
CREATE OR REPLACE FUNCTION rpc_capture_daily_baseline()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result json;
BEGIN
  PERFORM capture_daily_baseline();
  
  SELECT json_build_object(
    'success', true,
    'message', 'Daily baseline captured successfully (end of freeze)',
    'captured_at', NOW()
  ) INTO result;
  
  RETURN result;
END;
$$;

-- Refresh hourly positions (call hourly 8 AM - 11 PM EST from app if cron unavailable)
CREATE OR REPLACE FUNCTION rpc_refresh_hourly_positions()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  result json;
BEGIN
  PERFORM refresh_hourly_positions();
  
  SELECT json_build_object(
    'success', true,
    'message', 'Hourly positions refreshed successfully',
    'refreshed_at', NOW()
  ) INTO result;
  
  RETURN result;
END;
$$;


-- =====================================================
-- Step 6: Get leaderboard status function
-- Returns whether leaderboard is in active or frozen state
-- =====================================================

CREATE OR REPLACE FUNCTION get_leaderboard_status()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  current_est_hour INTEGER;
  is_frozen BOOLEAN;
  status_message TEXT;
  result json;
BEGIN
  -- Get current hour in EST
  current_est_hour := EXTRACT(HOUR FROM NOW() AT TIME ZONE 'America/New_York')::INTEGER;
  
  -- Frozen from 11 PM (23) to 8 AM (8)
  -- Active from 8 AM to 11 PM
  IF current_est_hour >= 23 OR current_est_hour < 8 THEN
    is_frozen := true;
    status_message := 'Leaderboard frozen until 8 AM EST';
  ELSE
    is_frozen := false;
    status_message := 'Leaderboard active - positions update hourly';
  END IF;
  
  SELECT json_build_object(
    'is_frozen', is_frozen,
    'current_hour_est', current_est_hour,
    'message', status_message,
    'next_baseline_capture', '6 AM EST'
  ) INTO result;
  
  RETURN result;
END;
$$;


-- =====================================================
-- Verification Query
-- =====================================================
-- Run this to verify the new columns and rankings:
--
-- SELECT 
--   username,
--   card_score,
--   baseline_rank,
--   rank_position,
--   CASE 
--     WHEN baseline_rank IS NULL THEN 'NEW'
--     WHEN rank_position < baseline_rank THEN '↑' || (baseline_rank - rank_position)
--     WHEN rank_position > baseline_rank THEN '↓' || (rank_position - baseline_rank)
--     ELSE '━'
--   END as change_from_baseline,
--   baseline_captured_at
-- FROM profiles
-- WHERE card_score > 0
-- ORDER BY rank_position ASC
-- LIMIT 20;
