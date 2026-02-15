-- DIAGNOSTIC: Check user_attributes table schema
-- Run this in Supabase SQL Editor to see what columns actually exist

-- Step 1: Show all columns in user_attributes table
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'user_attributes'
ORDER BY ordinal_position;

-- Step 2: Show a sample row (if any exist)
SELECT * FROM user_attributes LIMIT 1;

-- Step 3: Count how many attributes exist for your user
SELECT COUNT(*) as total_attributes
FROM user_attributes
WHERE user_id = '762633e2-eb24-4a80-bf68-b95939744e9d';

-- Step 4: Show all attributes for your user (if any)
SELECT * FROM user_attributes
WHERE user_id = '762633e2-eb24-4a80-bf68-b95939744e9d';
