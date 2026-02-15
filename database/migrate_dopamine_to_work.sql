-- Migration: Replace Dopamine category with Work category
-- Date: December 6, 2025
-- Description: Updates the user_attributes table to replace 'Dopamine' with 'Work'

-- Step 1: Update existing 'Dopamine' attributes to 'Work'
UPDATE user_attributes
SET 
  name = 'Work',
  icon = 'briefcase',
  color = '#c0c8d0'
WHERE LOWER(name) = 'dopamine';

-- Step 2: Update any actions that reference the old category name
-- (if you're storing category_name directly on actions)
UPDATE actions
SET 
  category_name = 'WORK',
  category_icon = 'briefcase',
  category_color = '#c0c8d0'
WHERE LOWER(category_name) = 'dopamine';

-- Step 3: Verify the changes
SELECT 
  id,
  user_id,
  name,
  icon,
  color,
  created_at
FROM user_attributes
WHERE LOWER(name) = 'work'
ORDER BY user_id, created_at;

-- Expected result: All 'Dopamine' entries should now be 'Work' with briefcase icon and #c0c8d0 color
