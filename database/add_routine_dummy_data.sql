-- =================================================================
-- Add 30 days of dummy routine data for user 04443b50-1655-4b73-804d-34fa6189e261
-- Matches actual table structure
-- =================================================================

-- First, ensure routine types exist
INSERT INTO routine_types (id, name) 
VALUES 
  (uuid_generate_v4(), 'Health'), 
  (uuid_generate_v4(), 'Mindfulness'), 
  (uuid_generate_v4(), 'Learning')
ON CONFLICT (name) DO NOTHING;

-- Create 8 sample routines (matching actual table structure)
INSERT INTO routines (
  user_id, 
  name, 
  type, 
  location, 
  is_active, 
  routine_streak, 
  edit_count, 
  created_at, 
  updated_at,
  tasks, 
  xp_reward, 
  screen_time_reward,
  is_repeatable,
  is_hidden,
  is_pinned,
  enable_reminder,
  active_days
)
VALUES
  ('04443b50-1655-4b73-804d-34fa6189e261'::uuid, 'Morning Workout', 'Health', 'gym', true, 0, 0, NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days', '[]'::jsonb, 50, 10, true, false, false, false, '["monday","tuesday","wednesday","thursday","friday"]'::jsonb),
  ('04443b50-1655-4b73-804d-34fa6189e261'::uuid, 'Meditation', 'Mindfulness', 'home', true, 0, 0, NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days', '[]'::jsonb, 30, 5, true, false, false, false, '["monday","tuesday","wednesday","thursday","friday","saturday","sunday"]'::jsonb),
  ('04443b50-1655-4b73-804d-34fa6189e261'::uuid, 'Read for 30 min', 'Learning', 'home', true, 0, 0, NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days', '[]'::jsonb, 40, 8, true, false, false, false, '["monday","tuesday","wednesday","thursday","friday","saturday","sunday"]'::jsonb),
  ('04443b50-1655-4b73-804d-34fa6189e261'::uuid, 'Healthy Breakfast', 'Health', 'home', true, 0, 0, NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days', '[]'::jsonb, 25, 5, true, false, false, false, '["monday","tuesday","wednesday","thursday","friday","saturday","sunday"]'::jsonb),
  ('04443b50-1655-4b73-804d-34fa6189e261'::uuid, 'Evening Walk', 'Health', 'outdoor', true, 0, 0, NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days', '[]'::jsonb, 35, 7, true, false, false, false, '["monday","tuesday","wednesday","thursday","friday"]'::jsonb),
  ('04443b50-1655-4b73-804d-34fa6189e261'::uuid, 'Journal Writing', 'Mindfulness', 'home', true, 0, 0, NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days', '[]'::jsonb, 30, 6, true, false, false, false, '["monday","tuesday","wednesday","thursday","friday","saturday","sunday"]'::jsonb),
  ('04443b50-1655-4b73-804d-34fa6189e261'::uuid, 'Study Session', 'Learning', 'library', true, 0, 0, NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days', '[]'::jsonb, 60, 12, true, false, false, false, '["monday","tuesday","wednesday","thursday","friday"]'::jsonb),
  ('04443b50-1655-4b73-804d-34fa6189e261'::uuid, 'Yoga Practice', 'Health', 'home', true, 0, 0, NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days', '[]'::jsonb, 45, 9, true, false, false, false, '["monday","wednesday","friday","sunday"]'::jsonb);

-- =================================================================
-- Generate 30 days of completions using DO block
-- Based on actual logCompletionActivity structure from RoutineInteractionService.js
-- =================================================================

DO $$
DECLARE
  day_offset INT;
  routine_rec RECORD;
  routines_to_complete TEXT[];
  completion_time TIMESTAMP;
  completion_date TEXT;
BEGIN
  FOR day_offset IN REVERSE 29..0 LOOP
    completion_time := (CURRENT_DATE - (day_offset || ' days')::INTERVAL) + (INTERVAL '1 hour' * (7 + (day_offset % 12)));
    completion_date := (CURRENT_DATE - (day_offset || ' days')::INTERVAL)::TEXT;
    
    -- Vary which routines are completed each day (4-6 per day)
    IF day_offset % 3 = 0 THEN
      routines_to_complete := ARRAY['Morning Workout', 'Meditation', 'Healthy Breakfast', 'Read for 30 min', 'Evening Walk'];
    ELSIF day_offset % 3 = 1 THEN
      routines_to_complete := ARRAY['Morning Workout', 'Healthy Breakfast', 'Journal Writing', 'Study Session', 'Yoga Practice', 'Evening Walk'];
    ELSE
      routines_to_complete := ARRAY['Meditation', 'Healthy Breakfast', 'Read for 30 min', 'Yoga Practice', 'Journal Writing'];
    END IF;

    -- Loop through each routine to complete
    FOR routine_rec IN 
      SELECT id, name, type, location, xp_reward 
      FROM routines 
      WHERE user_id = '04443b50-1655-4b73-804d-34fa6189e261'::uuid 
      AND name = ANY(routines_to_complete)
    LOOP
      -- Insert routine_instances entry
      INSERT INTO routine_instances (user_id, routine_id, date, status, completed_at)
      VALUES (
        '04443b50-1655-4b73-804d-34fa6189e261'::uuid,
        routine_rec.id,
        completion_date::DATE,
        'completed',
        completion_time
      );

      -- Insert activity_log entry (matches actual structure from logCompletionActivity)
      INSERT INTO activity_log (
        user_id,
        activity_type_id,
        routine_type_id,
        reference_id,
        title,
        xp_earned,
        completed_at,
        completion_date,
        location,
        metadata
      )
      VALUES (
        '04443b50-1655-4b73-804d-34fa6189e261'::uuid,
        'routine',                    -- activity_type_id
        (SELECT id FROM routine_types WHERE name = routine_rec.type LIMIT 1), -- routine_type_id
        routine_rec.id,                -- reference_id (routine ID)
        routine_rec.name,              -- title (routine name)
        routine_rec.xp_reward,         -- xp_earned
        completion_time,               -- completed_at
        completion_date::DATE,         -- completion_date
        routine_rec.location,          -- location
        '{}'::jsonb                    -- metadata (empty object)
      );
    END LOOP;
    
    RAISE NOTICE 'Day %: Completed % routines', (30 - day_offset), array_length(routines_to_complete, 1);
  END LOOP;
END $$;

-- =================================================================
-- Calculate and update routine streaks
-- =================================================================

UPDATE routines r
SET routine_streak = (
  SELECT COUNT(*)
  FROM (
    SELECT date
    FROM routine_instances
    WHERE routine_id = r.id
    AND status = 'completed'
    AND date >= CURRENT_DATE - INTERVAL '30 days'
    ORDER BY date DESC
  ) AS recent_completions
),
last_streak_reset_at = NOW()
WHERE r.user_id = '04443b50-1655-4b73-804d-34fa6189e261'::uuid;

-- =================================================================
-- Summary report
-- =================================================================

SELECT 
  '✅ Data successfully added!' as status,
  (SELECT COUNT(*) FROM routines WHERE user_id = '04443b50-1655-4b73-804d-34fa6189e261'::uuid) as routines_created,
  (SELECT COUNT(*) FROM routine_instances WHERE user_id = '04443b50-1655-4b73-804d-34fa6189e261'::uuid) as instances_created,
  (SELECT COUNT(*) FROM activity_log WHERE user_id = '04443b50-1655-4b73-804d-34fa6189e261'::uuid AND activity_type_id = 'routine') as log_entries_created;

-- Show routine streaks
SELECT name, routine_streak, edit_count
FROM routines 
WHERE user_id = '04443b50-1655-4b73-804d-34fa6189e261'::uuid
ORDER BY routine_streak DESC;
