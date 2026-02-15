-- ============================================
-- ROUTINE TIMER RESULTS TABLE
-- Stores timing data for routine focus mode sessions
-- Used for stats and analytics
-- ============================================

-- Create table for storing routine timer results
CREATE TABLE IF NOT EXISTS routine_timer_results (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  routine_id UUID NOT NULL, -- Can reference routines(id) if FK exists
  
  -- Session info
  session_date DATE NOT NULL DEFAULT CURRENT_DATE,
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  
  -- Timer data (in seconds)
  total_elapsed_seconds INTEGER NOT NULL DEFAULT 0,
  scheduled_duration_seconds INTEGER, -- Expected duration based on start/end time
  
  -- Step-by-step timing (JSONB for flexibility)
  -- Format: [{ "step_index": 0, "step_name": "...", "elapsed_seconds": 45, "started_at": "...", "completed_at": "..." }, ...]
  step_times JSONB DEFAULT '[]'::jsonb,
  
  -- Completion status
  was_completed BOOLEAN DEFAULT false,
  was_cancelled BOOLEAN DEFAULT false,
  completion_count INTEGER DEFAULT 1, -- For repeatable routines
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- INDEXES for efficient querying
-- ============================================
CREATE INDEX IF NOT EXISTS idx_routine_timer_results_user_id 
  ON routine_timer_results(user_id);

CREATE INDEX IF NOT EXISTS idx_routine_timer_results_routine_id 
  ON routine_timer_results(routine_id);

CREATE INDEX IF NOT EXISTS idx_routine_timer_results_session_date 
  ON routine_timer_results(session_date);

CREATE INDEX IF NOT EXISTS idx_routine_timer_results_user_date 
  ON routine_timer_results(user_id, session_date);

CREATE INDEX IF NOT EXISTS idx_routine_timer_results_completed
  ON routine_timer_results(user_id, was_completed);

-- ============================================
-- ROW LEVEL SECURITY
-- ============================================
ALTER TABLE routine_timer_results ENABLE ROW LEVEL SECURITY;

-- Users can view their own timer results
CREATE POLICY "Users can view their own timer results"
  ON routine_timer_results FOR SELECT
  USING (auth.uid() = user_id);

-- Users can insert their own timer results
CREATE POLICY "Users can insert their own timer results"
  ON routine_timer_results FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own timer results
CREATE POLICY "Users can update their own timer results"
  ON routine_timer_results FOR UPDATE
  USING (auth.uid() = user_id);

-- Users can delete their own timer results
CREATE POLICY "Users can delete their own timer results"
  ON routine_timer_results FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================
-- TRIGGER for updated_at
-- ============================================
CREATE OR REPLACE FUNCTION update_routine_timer_results_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_routine_timer_results_updated_at ON routine_timer_results;

CREATE TRIGGER trigger_update_routine_timer_results_updated_at
  BEFORE UPDATE ON routine_timer_results
  FOR EACH ROW
  EXECUTE FUNCTION update_routine_timer_results_updated_at();

-- ============================================
-- USEFUL VIEWS FOR STATS
-- ============================================

-- View: Average time per routine
CREATE OR REPLACE VIEW routine_timer_averages AS
SELECT 
  user_id,
  routine_id,
  COUNT(*) as total_sessions,
  COUNT(*) FILTER (WHERE was_completed = true) as completed_sessions,
  ROUND(AVG(total_elapsed_seconds) FILTER (WHERE was_completed = true)) as avg_completion_time_seconds,
  ROUND(AVG(scheduled_duration_seconds)) as avg_scheduled_time_seconds,
  MIN(total_elapsed_seconds) FILTER (WHERE was_completed = true) as fastest_completion_seconds,
  MAX(total_elapsed_seconds) FILTER (WHERE was_completed = true) as slowest_completion_seconds
FROM routine_timer_results
GROUP BY user_id, routine_id;

-- View: Daily timer stats
CREATE OR REPLACE VIEW routine_timer_daily_stats AS
SELECT 
  user_id,
  session_date,
  COUNT(*) as total_sessions,
  COUNT(*) FILTER (WHERE was_completed = true) as completed_sessions,
  COUNT(*) FILTER (WHERE was_cancelled = true) as cancelled_sessions,
  SUM(total_elapsed_seconds) as total_time_seconds,
  ROUND(AVG(total_elapsed_seconds) FILTER (WHERE was_completed = true)) as avg_completion_time_seconds
FROM routine_timer_results
GROUP BY user_id, session_date
ORDER BY session_date DESC;

-- ============================================
-- SAMPLE QUERIES FOR STATS
-- ============================================
-- 
-- Get user's timer stats for the last 7 days:
-- SELECT * FROM routine_timer_daily_stats 
-- WHERE user_id = 'your-user-id' 
-- AND session_date >= CURRENT_DATE - INTERVAL '7 days';
--
-- Get average completion time for a specific routine:
-- SELECT * FROM routine_timer_averages 
-- WHERE user_id = 'your-user-id' 
-- AND routine_id = 'your-routine-id';
--
-- Get step-by-step timing breakdown for a session:
-- SELECT id, routine_id, step_times, total_elapsed_seconds
-- FROM routine_timer_results
-- WHERE id = 'session-id';
--
