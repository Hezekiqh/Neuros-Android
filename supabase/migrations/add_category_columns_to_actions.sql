-- Migration: Add category columns to actions table
-- This allows storing category info directly on actions for better filtering
-- Run this in your Supabase SQL Editor

-- Add category_name column
ALTER TABLE actions ADD COLUMN IF NOT EXISTS category_name TEXT;

-- Add category_icon column  
ALTER TABLE actions ADD COLUMN IF NOT EXISTS category_icon TEXT;

-- Add category_color column
ALTER TABLE actions ADD COLUMN IF NOT EXISTS category_color TEXT;

-- Create an index on category_name for faster filtering
CREATE INDEX IF NOT EXISTS idx_actions_category_name ON actions(category_name);
