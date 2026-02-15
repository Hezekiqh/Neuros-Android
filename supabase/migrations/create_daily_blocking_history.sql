-- Create daily_blocking_history table for storing historical blocking stats
-- This table stores the final results of each day's blocking activity

CREATE TABLE IF NOT EXISTS daily_blocking_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  
  -- Time tracking (in seconds)
  total_blocked_seconds INTEGER DEFAULT 0,
  total_unblocked_seconds INTEGER DEFAULT 0,
  total_tracked_seconds INTEGER DEFAULT 0,
  
  -- Percentages (0-100)
  blocked_percentage INTEGER DEFAULT 0,
  unblocked_percentage INTEGER DEFAULT 0,
  
  -- Final state at end of day
  final_state TEXT CHECK (final_state IN ('blocking', 'unblocked')),
  
  -- Metadata
  saved_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Ensure one record per user per day
  UNIQUE(user_id, date)
);

-- Create index for faster queries
CREATE INDEX IF NOT EXISTS idx_daily_blocking_history_user_date 
  ON daily_blocking_history(user_id, date DESC);

CREATE INDEX IF NOT EXISTS idx_daily_blocking_history_date 
  ON daily_blocking_history(date DESC);

-- Enable Row Level Security
ALTER TABLE daily_blocking_history ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own history
CREATE POLICY "Users can view own daily_blocking_history"
  ON daily_blocking_history FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Users can insert their own history
CREATE POLICY "Users can insert own daily_blocking_history"
  ON daily_blocking_history FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Policy: Users can update their own history
CREATE POLICY "Users can update own daily_blocking_history"
  ON daily_blocking_history FOR UPDATE
  USING (auth.uid() = user_id);

-- Add updated_at trigger
CREATE OR REPLACE FUNCTION update_daily_blocking_history_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_daily_blocking_history_updated_at
  BEFORE UPDATE ON daily_blocking_history
  FOR EACH ROW
  EXECUTE FUNCTION update_daily_blocking_history_updated_at();

-- Also add last_synced_at column to blocking_sessions if it doesn't exist
ALTER TABLE blocking_sessions 
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ;

COMMENT ON TABLE daily_blocking_history IS 'Historical daily blocking statistics for trend analysis';
COMMENT ON COLUMN daily_blocking_history.total_blocked_seconds IS 'Total seconds with blocking enabled for this day';
COMMENT ON COLUMN daily_blocking_history.total_unblocked_seconds IS 'Total seconds with blocking disabled for this day';
COMMENT ON COLUMN daily_blocking_history.final_state IS 'Whether blocking was active or inactive at end of day';
