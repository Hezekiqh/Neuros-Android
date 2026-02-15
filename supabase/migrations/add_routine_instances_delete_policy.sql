-- Add DELETE policy for routine_instances table
-- This allows users to delete their own routine completion records
-- Required for the "Reset Routine Stats" feature

-- First check if the table exists and has RLS enabled
-- ALTER TABLE routine_instances ENABLE ROW LEVEL SECURITY;

-- Add DELETE policy if it doesn't exist
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'routine_instances' 
    AND policyname = 'Users can delete own routine_instances'
  ) THEN
    CREATE POLICY "Users can delete own routine_instances"
      ON routine_instances FOR DELETE
      USING (auth.uid() = user_id);
  END IF;
END
$$;

-- Also ensure routine_stats has a DELETE policy
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'routine_stats' 
    AND policyname = 'Users can delete own routine_stats'
  ) THEN
    CREATE POLICY "Users can delete own routine_stats"
      ON routine_stats FOR DELETE
      USING (auth.uid() = user_id);
  END IF;
EXCEPTION
  WHEN undefined_table THEN
    -- routine_stats table doesn't exist, skip
    NULL;
END
$$;

-- Also add DELETE policy for activity_log if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'activity_log' 
    AND policyname = 'Users can delete own activity_log'
  ) THEN
    CREATE POLICY "Users can delete own activity_log"
      ON activity_log FOR DELETE
      USING (auth.uid() = user_id);
  END IF;
EXCEPTION
  WHEN undefined_table THEN
    -- activity_log table doesn't exist, skip
    NULL;
END
$$;

COMMENT ON POLICY "Users can delete own routine_instances" ON routine_instances IS 
  'Allows users to delete their own routine completion records for stats reset feature';
