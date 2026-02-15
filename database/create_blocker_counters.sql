-- =====================================================
-- BLOCKER COUNTERS TABLE
-- =====================================================
-- This table stores the real-time block/unblock counter values
-- that are displayed on the ScreenTime screen.
-- 
-- Separate from daily_screen_time to provide:
-- 1. Real-time persistence of counter values
-- 2. Independent tracking that survives app restarts
-- 3. Support for streak tracking and historical data

-- Main Blocker Counters Table
-- Stores current counter values for each user per day
CREATE TABLE IF NOT EXISTS blocker_counters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  
  -- Block Time Counter (time apps have been blocked today)
  block_time_seconds INT DEFAULT 0,
  block_time_start_timestamp TIMESTAMP WITH TIME ZONE, -- When current block timer started
  is_blocking_active BOOLEAN DEFAULT FALSE,
  
  -- Unblock Time Counter (time apps have been unblocked today)
  unblock_time_seconds INT DEFAULT 0,
  unblock_time_start_timestamp TIMESTAMP WITH TIME ZONE, -- When current unblock session started
  is_session_active BOOLEAN DEFAULT FALSE,
  
  -- Session tracking
  current_session_duration_seconds INT DEFAULT 0, -- Duration of active unblock session
  total_sessions_today INT DEFAULT 0,
  
  -- Streak tracking
  longest_block_streak_seconds INT DEFAULT 0, -- Longest block streak today
  current_block_streak_seconds INT DEFAULT 0, -- Current block streak (if blocking)
  
  -- Timestamps
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure one row per user per day
  UNIQUE(user_id, date)
);

-- Blocker Counter History Table
-- Stores individual block/unblock events for detailed analytics
CREATE TABLE IF NOT EXISTS blocker_counter_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  
  -- Event type: 'block_start', 'block_end', 'unblock_start', 'unblock_end'
  event_type TEXT NOT NULL CHECK (event_type IN ('block_start', 'block_end', 'unblock_start', 'unblock_end')),
  
  -- Duration (only for 'block_end' and 'unblock_end' events)
  duration_seconds INT,
  
  -- Counter values at time of event
  total_block_seconds INT DEFAULT 0,
  total_unblock_seconds INT DEFAULT 0,
  
  -- Timestamp
  event_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Reference to the daily counter row
  counter_id UUID REFERENCES blocker_counters(id) ON DELETE CASCADE
);

-- =====================================================
-- INDEXES FOR PERFORMANCE
-- =====================================================

-- Fast lookup by user and date
CREATE INDEX IF NOT EXISTS idx_blocker_counters_user_date 
  ON blocker_counters(user_id, date DESC);

-- Fast lookup of active blocking/sessions
CREATE INDEX IF NOT EXISTS idx_blocker_counters_active_blocking 
  ON blocker_counters(user_id, is_blocking_active) 
  WHERE is_blocking_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_blocker_counters_active_session 
  ON blocker_counters(user_id, is_session_active) 
  WHERE is_session_active = TRUE;

-- Event history lookup
CREATE INDEX IF NOT EXISTS idx_blocker_counter_events_user_timestamp 
  ON blocker_counter_events(user_id, event_timestamp DESC);

CREATE INDEX IF NOT EXISTS idx_blocker_counter_events_counter 
  ON blocker_counter_events(counter_id);

-- =====================================================
-- ROW LEVEL SECURITY (RLS)
-- =====================================================

-- Enable RLS
ALTER TABLE blocker_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocker_counter_events ENABLE ROW LEVEL SECURITY;

-- Users can only see/modify their own data
CREATE POLICY "Users can view own blocker counters"
  ON blocker_counters FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own blocker counters"
  ON blocker_counters FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own blocker counters"
  ON blocker_counters FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can view own counter events"
  ON blocker_counter_events FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own counter events"
  ON blocker_counter_events FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- =====================================================
-- HELPER FUNCTIONS
-- =====================================================

-- Function to get or create today's counter row
CREATE OR REPLACE FUNCTION get_or_create_blocker_counter(p_user_id UUID)
RETURNS blocker_counters AS $$
DECLARE
  v_counter blocker_counters;
BEGIN
  -- Try to get existing row for today
  SELECT * INTO v_counter
  FROM blocker_counters
  WHERE user_id = p_user_id AND date = CURRENT_DATE;
  
  -- If no row exists, create one
  IF NOT FOUND THEN
    INSERT INTO blocker_counters (user_id, date)
    VALUES (p_user_id, CURRENT_DATE)
    RETURNING * INTO v_counter;
  END IF;
  
  RETURN v_counter;
END;
$$ LANGUAGE plpgsql;

-- Function to update block time counter
CREATE OR REPLACE FUNCTION update_block_time_counter(
  p_user_id UUID,
  p_block_seconds INT,
  p_is_blocking_active BOOLEAN DEFAULT NULL,
  p_block_start_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NULL
)
RETURNS blocker_counters AS $$
DECLARE
  v_counter blocker_counters;
BEGIN
  -- Get or create today's counter
  SELECT * INTO v_counter FROM get_or_create_blocker_counter(p_user_id);
  
  -- Update the counter
  UPDATE blocker_counters
  SET 
    block_time_seconds = p_block_seconds,
    is_blocking_active = COALESCE(p_is_blocking_active, is_blocking_active),
    block_time_start_timestamp = COALESCE(p_block_start_timestamp, block_time_start_timestamp),
    current_block_streak_seconds = CASE 
      WHEN COALESCE(p_is_blocking_active, is_blocking_active) THEN p_block_seconds - COALESCE(block_time_seconds, 0)
      ELSE 0 
    END,
    longest_block_streak_seconds = GREATEST(
      longest_block_streak_seconds, 
      CASE WHEN COALESCE(p_is_blocking_active, is_blocking_active) THEN p_block_seconds ELSE current_block_streak_seconds END
    ),
    last_updated = NOW()
  WHERE id = v_counter.id
  RETURNING * INTO v_counter;
  
  RETURN v_counter;
END;
$$ LANGUAGE plpgsql;

-- Function to update unblock time counter
CREATE OR REPLACE FUNCTION update_unblock_time_counter(
  p_user_id UUID,
  p_unblock_seconds INT,
  p_is_session_active BOOLEAN DEFAULT NULL,
  p_unblock_start_timestamp TIMESTAMP WITH TIME ZONE DEFAULT NULL,
  p_session_duration_seconds INT DEFAULT NULL
)
RETURNS blocker_counters AS $$
DECLARE
  v_counter blocker_counters;
BEGIN
  -- Get or create today's counter
  SELECT * INTO v_counter FROM get_or_create_blocker_counter(p_user_id);
  
  -- Update the counter
  UPDATE blocker_counters
  SET 
    unblock_time_seconds = p_unblock_seconds,
    is_session_active = COALESCE(p_is_session_active, is_session_active),
    unblock_time_start_timestamp = COALESCE(p_unblock_start_timestamp, unblock_time_start_timestamp),
    current_session_duration_seconds = COALESCE(p_session_duration_seconds, current_session_duration_seconds),
    total_sessions_today = CASE 
      WHEN p_is_session_active = TRUE AND is_session_active = FALSE THEN total_sessions_today + 1
      ELSE total_sessions_today
    END,
    last_updated = NOW()
  WHERE id = v_counter.id
  RETURNING * INTO v_counter;
  
  RETURN v_counter;
END;
$$ LANGUAGE plpgsql;

-- Function to sync both counters at once
CREATE OR REPLACE FUNCTION sync_blocker_counters(
  p_user_id UUID,
  p_block_seconds INT,
  p_unblock_seconds INT,
  p_is_blocking_active BOOLEAN DEFAULT FALSE,
  p_is_session_active BOOLEAN DEFAULT FALSE
)
RETURNS blocker_counters AS $$
DECLARE
  v_counter blocker_counters;
BEGIN
  -- Get or create today's counter
  SELECT * INTO v_counter FROM get_or_create_blocker_counter(p_user_id);
  
  -- Update both counters
  UPDATE blocker_counters
  SET 
    block_time_seconds = p_block_seconds,
    unblock_time_seconds = p_unblock_seconds,
    is_blocking_active = p_is_blocking_active,
    is_session_active = p_is_session_active,
    longest_block_streak_seconds = GREATEST(longest_block_streak_seconds, p_block_seconds),
    last_updated = NOW()
  WHERE id = v_counter.id
  RETURNING * INTO v_counter;
  
  RETURN v_counter;
END;
$$ LANGUAGE plpgsql;

-- Function to get today's counter stats with percentages
CREATE OR REPLACE FUNCTION get_blocker_counter_stats(p_user_id UUID)
RETURNS TABLE (
  block_time_seconds INT,
  unblock_time_seconds INT,
  total_time_seconds INT,
  block_percentage NUMERIC,
  unblock_percentage NUMERIC,
  is_blocking_active BOOLEAN,
  is_session_active BOOLEAN,
  longest_block_streak_seconds INT,
  total_sessions_today INT
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    COALESCE(bc.block_time_seconds, 0) as block_time_seconds,
    COALESCE(bc.unblock_time_seconds, 0) as unblock_time_seconds,
    COALESCE(bc.block_time_seconds, 0) + COALESCE(bc.unblock_time_seconds, 0) as total_time_seconds,
    CASE 
      WHEN COALESCE(bc.block_time_seconds, 0) + COALESCE(bc.unblock_time_seconds, 0) = 0 THEN 0
      ELSE ROUND((COALESCE(bc.block_time_seconds, 0)::NUMERIC / 
        (COALESCE(bc.block_time_seconds, 0) + COALESCE(bc.unblock_time_seconds, 0))) * 100, 1)
    END as block_percentage,
    CASE 
      WHEN COALESCE(bc.block_time_seconds, 0) + COALESCE(bc.unblock_time_seconds, 0) = 0 THEN 0
      ELSE ROUND((COALESCE(bc.unblock_time_seconds, 0)::NUMERIC / 
        (COALESCE(bc.block_time_seconds, 0) + COALESCE(bc.unblock_time_seconds, 0))) * 100, 1)
    END as unblock_percentage,
    COALESCE(bc.is_blocking_active, FALSE) as is_blocking_active,
    COALESCE(bc.is_session_active, FALSE) as is_session_active,
    COALESCE(bc.longest_block_streak_seconds, 0) as longest_block_streak_seconds,
    COALESCE(bc.total_sessions_today, 0) as total_sessions_today
  FROM blocker_counters bc
  WHERE bc.user_id = p_user_id 
    AND bc.date = CURRENT_DATE;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- COMMENTS FOR DOCUMENTATION
-- =====================================================

COMMENT ON TABLE blocker_counters IS 'Real-time block/unblock counter values displayed on ScreenTime screen';
COMMENT ON TABLE blocker_counter_events IS 'History of block/unblock events for analytics';

COMMENT ON COLUMN blocker_counters.block_time_seconds IS 'Total seconds apps have been blocked today';
COMMENT ON COLUMN blocker_counters.unblock_time_seconds IS 'Total seconds apps have been unblocked today';
COMMENT ON COLUMN blocker_counters.is_blocking_active IS 'Whether app blocking is currently active';
COMMENT ON COLUMN blocker_counters.is_session_active IS 'Whether an unblock session is currently active';
COMMENT ON COLUMN blocker_counters.longest_block_streak_seconds IS 'Longest continuous block streak today';

COMMENT ON FUNCTION get_or_create_blocker_counter IS 'Gets existing or creates new counter row for today';
COMMENT ON FUNCTION sync_blocker_counters IS 'Syncs both block and unblock counters at once';
COMMENT ON FUNCTION get_blocker_counter_stats IS 'Gets today counter stats with calculated percentages';
