-- ============================================
-- Routine Performance View
-- ============================================
-- Creates a materialized view for fast routine statistics queries
-- This aggregates data from routine_instances (primary source) for analytics

-- Drop existing view if it exists
DROP VIEW IF EXISTS routine_performance CASCADE;

-- Create the view
CREATE OR REPLACE VIEW routine_performance AS
SELECT 
  r.id as routine_id,
  r.user_id,
  r.name as routine_name,
  r.type as routine_type,
  r.location,
  r.routine_streak as current_streak,
  r.created_at as routine_created_at,
  
  -- Total completion counts
  COUNT(ri.id) FILTER (WHERE ri.status = 'completed') as total_completions,
  
  -- On-time vs Late counts (from routine_instances.late column)
  COUNT(ri.id) FILTER (WHERE ri.status = 'completed' AND ri.late = false) as on_time_count,
  COUNT(ri.id) FILTER (WHERE ri.status = 'completed' AND ri.late = true) as late_count,
  
  -- Missed count (pending instances that weren't completed)
  COUNT(ri.id) FILTER (WHERE ri.status = 'missed') as missed_count,
  
  -- Recent completions (7-day, 30-day windows)
  COUNT(ri.id) FILTER (
    WHERE ri.status = 'completed' 
    AND ri.date >= CURRENT_DATE - INTERVAL '7 days'
  ) as completions_7d,
  
  COUNT(ri.id) FILTER (
    WHERE ri.status = 'completed' 
    AND ri.date >= CURRENT_DATE - INTERVAL '30 days'
  ) as completions_30d,
  
  -- On-time percentages
  ROUND(
    COUNT(ri.id) FILTER (WHERE ri.status = 'completed' AND ri.late = false)::NUMERIC / 
    NULLIF(COUNT(ri.id) FILTER (WHERE ri.status = 'completed'), 0) * 100, 
    2
  ) as on_time_percentage,
  
  ROUND(
    COUNT(ri.id) FILTER (WHERE ri.status = 'completed' AND ri.late = true)::NUMERIC / 
    NULLIF(COUNT(ri.id) FILTER (WHERE ri.status = 'completed'), 0) * 100, 
    2
  ) as late_percentage,
  
  -- Consistency scores (completions / expected)
  ROUND(
    COUNT(ri.id) FILTER (WHERE ri.status = 'completed' AND ri.date >= CURRENT_DATE - INTERVAL '7 days')::NUMERIC / 
    NULLIF(
      COUNT(ri.id) FILTER (WHERE ri.date >= CURRENT_DATE - INTERVAL '7 days'), 
      0
    ) * 100, 
    2
  ) as consistency_score_7d,
  
  ROUND(
    COUNT(ri.id) FILTER (WHERE ri.status = 'completed' AND ri.date >= CURRENT_DATE - INTERVAL '30 days')::NUMERIC / 
    NULLIF(
      COUNT(ri.id) FILTER (WHERE ri.date >= CURRENT_DATE - INTERVAL '30 days'), 
      0
    ) * 100, 
    2
  ) as consistency_score_30d,
  
  -- Latest completion timestamp
  MAX(ri.completed_at) FILTER (WHERE ri.status = 'completed') as last_completed_at,
  
  -- Total XP earned (would need to join with activity_log if tracking there)
  -- For now, estimate based on routine's xp_reward
  COUNT(ri.id) FILTER (WHERE ri.status = 'completed') * r.xp_reward as estimated_total_xp,
  
  -- First completion
  MIN(ri.completed_at) FILTER (WHERE ri.status = 'completed') as first_completed_at

FROM routines r
LEFT JOIN routine_instances ri ON r.id = ri.routine_id
WHERE r.is_active = true
  AND r.type != 'distraction'
GROUP BY 
  r.id, 
  r.user_id, 
  r.name, 
  r.type, 
  r.location, 
  r.routine_streak, 
  r.created_at,
  r.xp_reward;

-- Add comment
COMMENT ON VIEW routine_performance IS 
'Aggregated routine statistics from routine_instances table. 
Uses routine_instances.late column as primary source for on-time/late classification.
Refresh by re-querying the view.';

-- ============================================
-- Grant permissions
-- ============================================
-- Allow authenticated users to view their own stats
-- Note: Adjust this based on your RLS policies

-- Example RLS policy (if not already set up)
-- ALTER VIEW routine_performance OWNER TO postgres;

-- ============================================
-- Usage Examples
-- ============================================

-- Get stats for a specific routine
-- SELECT * FROM routine_performance 
-- WHERE user_id = '<user-id>' 
-- AND routine_id = '<routine-id>';

-- Get all routines for a user, sorted by completion rate
-- SELECT * FROM routine_performance 
-- WHERE user_id = '<user-id>' 
-- ORDER BY consistency_score_7d DESC;

-- Get routines needing attention (low consistency)
-- SELECT * FROM routine_performance 
-- WHERE user_id = '<user-id>' 
-- AND consistency_score_7d < 50
-- ORDER BY consistency_score_7d ASC;

-- Get top performing routines
-- SELECT * FROM routine_performance 
-- WHERE user_id = '<user-id>' 
-- ORDER BY on_time_percentage DESC, total_completions DESC
-- LIMIT 5;
