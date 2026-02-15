-- =====================================================
-- SCREEN TIME TRACKING TABLES
-- =====================================================
-- This creates tables to track daily app blocking/unblocking time
-- Syncs with the app's blocker timer in real-time

-- 1. Daily Screen Time Summary Table
-- Stores aggregated daily stats for each user
CREATE TABLE IF NOT EXISTS daily_screen_time (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL,
  
  -- Time tracking (in seconds for precision)
  blocked_seconds INT DEFAULT 0,
  unblocked_seconds INT DEFAULT 0,
  
  -- Session tracking
  sessions_started INT DEFAULT 0,
  sessions_completed INT DEFAULT 0,
  total_session_minutes INT DEFAULT 0,
  
  -- App interaction counts
  unblock_count INT DEFAULT 0, -- How many times apps were unblocked today
  blocker_shown_count INT DEFAULT 0, -- How many times blocker modal appeared
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure one row per user per day
  UNIQUE(user_id, date)
);

-- 2. Screen Time Sessions Table
-- Tracks individual unblock sessions in detail
CREATE TABLE IF NOT EXISTS screen_time_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  
  -- Session details
  started_at TIMESTAMP WITH TIME ZONE NOT NULL,
  ended_at TIMESTAMP WITH TIME ZONE,
  planned_duration_minutes INT NOT NULL, -- How long user requested
  actual_duration_seconds INT, -- Actual time if ended early
  ended_early BOOLEAN DEFAULT FALSE,
  
  -- Context before session
  blocked_seconds_before INT DEFAULT 0, -- How long apps were blocked before this session
  
  -- Metadata
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. App Blocker Activity Log (Optional - for detailed analytics)
-- Tracks every time the blocker modal is shown
CREATE TABLE IF NOT EXISTS blocker_activity_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  app_name TEXT, -- Which app triggered the blocker
  shown_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  dismissed BOOLEAN DEFAULT FALSE, -- Did user dismiss or start session?
  session_started_id UUID REFERENCES screen_time_sessions(id) ON DELETE SET NULL
);

-- =====================================================
-- INDEXES FOR PERFORMANCE
-- =====================================================

-- Index for fast date queries
CREATE INDEX IF NOT EXISTS idx_daily_screen_time_user_date 
  ON daily_screen_time(user_id, date DESC);

-- Index for session queries
CREATE INDEX IF NOT EXISTS idx_screen_time_sessions_user_started 
  ON screen_time_sessions(user_id, started_at DESC);

-- Index for blocker activity
CREATE INDEX IF NOT EXISTS idx_blocker_activity_user_shown 
  ON blocker_activity_log(user_id, shown_at DESC);

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE daily_screen_time ENABLE ROW LEVEL SECURITY;
ALTER TABLE screen_time_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocker_activity_log ENABLE ROW LEVEL SECURITY;

-- Users can only see/modify their own data
CREATE POLICY "Users can view own daily screen time"
  ON daily_screen_time FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own daily screen time"
  ON daily_screen_time FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own daily screen time"
  ON daily_screen_time FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view own sessions"
  ON screen_time_sessions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own sessions"
  ON screen_time_sessions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own sessions"
  ON screen_time_sessions FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view own blocker activity"
  ON blocker_activity_log FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own blocker activity"
  ON blocker_activity_log FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- =====================================================
-- HELPER FUNCTIONS
-- =====================================================

-- Function to get today's stats for a user
CREATE OR REPLACE FUNCTION get_today_screen_time_stats(p_user_id UUID)
RETURNS TABLE (
  blocked_seconds INT,
  unblocked_seconds INT,
  blocked_percentage NUMERIC,
  unblocked_percentage NUMERIC,
  total_seconds INT,
  sessions_started INT,
  unblock_count INT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COALESCE(dst.blocked_seconds, 0) as blocked_seconds,
    COALESCE(dst.unblocked_seconds, 0) as unblocked_seconds,
    CASE 
      WHEN COALESCE(dst.blocked_seconds, 0) + COALESCE(dst.unblocked_seconds, 0) = 0 THEN 0
      ELSE ROUND((COALESCE(dst.blocked_seconds, 0)::NUMERIC / 
        (COALESCE(dst.blocked_seconds, 0) + COALESCE(dst.unblocked_seconds, 0))) * 100, 1)
    END as blocked_percentage,
    CASE 
      WHEN COALESCE(dst.blocked_seconds, 0) + COALESCE(dst.unblocked_seconds, 0) = 0 THEN 0
      ELSE ROUND((COALESCE(dst.unblocked_seconds, 0)::NUMERIC / 
        (COALESCE(dst.blocked_seconds, 0) + COALESCE(dst.unblocked_seconds, 0))) * 100, 1)
    END as unblocked_percentage,
    COALESCE(dst.blocked_seconds, 0) + COALESCE(dst.unblocked_seconds, 0) as total_seconds,
    COALESCE(dst.sessions_started, 0) as sessions_started,
    COALESCE(dst.unblock_count, 0) as unblock_count
  FROM daily_screen_time dst
  WHERE dst.user_id = p_user_id 
    AND dst.date = CURRENT_DATE;
END;
$$ LANGUAGE plpgsql;

-- Function to get weekly trends
CREATE OR REPLACE FUNCTION get_weekly_screen_time_trends(p_user_id UUID)
RETURNS TABLE (
  date DATE,
  blocked_seconds INT,
  unblocked_seconds INT,
  sessions_started INT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    dst.date,
    dst.blocked_seconds,
    dst.unblocked_seconds,
    dst.sessions_started
  FROM daily_screen_time dst
  WHERE dst.user_id = p_user_id 
    AND dst.date >= CURRENT_DATE - INTERVAL '7 days'
  ORDER BY dst.date DESC;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- COMMENTS FOR DOCUMENTATION
-- =====================================================

COMMENT ON TABLE daily_screen_time IS 'Daily aggregated screen time statistics per user';
COMMENT ON TABLE screen_time_sessions IS 'Individual app unblock sessions with start/end times';
COMMENT ON TABLE blocker_activity_log IS 'Log of every time the app blocker modal was shown';

COMMENT ON COLUMN daily_screen_time.blocked_seconds IS 'Total seconds apps were blocked today';
COMMENT ON COLUMN daily_screen_time.unblocked_seconds IS 'Total seconds apps were unblocked today';
COMMENT ON COLUMN daily_screen_time.unblock_count IS 'Number of times user started a session today';

COMMENT ON FUNCTION get_today_screen_time_stats IS 'Get current day screen time stats with percentages calculated';
COMMENT ON FUNCTION get_weekly_screen_time_trends IS 'Get last 7 days of screen time data for trend analysis';
