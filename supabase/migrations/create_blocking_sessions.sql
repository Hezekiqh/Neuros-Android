-- =====================================================
-- BLOCKING SESSIONS TABLE
-- =====================================================
-- Stores real-time blocking activity with timestamps for accurate tracking
-- even when app is closed

CREATE TABLE IF NOT EXISTS blocking_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_date DATE NOT NULL,
  
  -- Current state
  is_blocking_active BOOLEAN DEFAULT TRUE,
  
  -- Timestamps for live calculation
  blocking_started_at TIMESTAMPTZ,     -- When current block session started
  unblocking_started_at TIMESTAMPTZ,   -- When current unblock session started
  
  -- Accumulated totals (finalized when switching states)
  total_blocked_seconds_today INTEGER DEFAULT 0,
  total_unblocked_seconds_today INTEGER DEFAULT 0,
  
  -- Sync tracking
  last_synced_at TIMESTAMPTZ,
  
  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  -- Ensure one record per user per day
  UNIQUE(user_id, session_date)
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_blocking_sessions_user_date 
  ON blocking_sessions(user_id, session_date DESC);

-- Enable Row Level Security
ALTER TABLE blocking_sessions ENABLE ROW LEVEL SECURITY;

-- RLS Policies: Users can only access their own records
CREATE POLICY "Users can view own blocking_sessions"
  ON blocking_sessions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own blocking_sessions"
  ON blocking_sessions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own blocking_sessions"
  ON blocking_sessions FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own blocking_sessions"
  ON blocking_sessions FOR DELETE
  USING (auth.uid() = user_id);

-- Trigger to update updated_at
CREATE OR REPLACE FUNCTION update_blocking_sessions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_blocking_sessions_updated_at ON blocking_sessions;
CREATE TRIGGER trigger_update_blocking_sessions_updated_at
  BEFORE UPDATE ON blocking_sessions
  FOR EACH ROW
  EXECUTE FUNCTION update_blocking_sessions_updated_at();

-- Comments
COMMENT ON TABLE blocking_sessions IS 'Real-time blocking activity tracking with timestamps';
COMMENT ON COLUMN blocking_sessions.blocking_started_at IS 'When the current block session started (null if not blocking)';
COMMENT ON COLUMN blocking_sessions.unblocking_started_at IS 'When the current unblock session started (null if blocking)';
COMMENT ON COLUMN blocking_sessions.total_blocked_seconds_today IS 'Accumulated blocked seconds (finalized when switching states)';
COMMENT ON COLUMN blocking_sessions.total_unblocked_seconds_today IS 'Accumulated unblocked seconds (finalized when switching states)';
