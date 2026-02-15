# Replace Dopamine Category with Work Category

## Overview
This migration replaces the "Dopamine" category with "Work" category across the application.

## Changes Made

### 1. Frontend Component
**File:** `/components/Screens/Attributes/EnhancedSmallWinModal.js`

Updated the default categories array:
- **Old:** `{ id: 'dopamine', name: 'DOPAMINE', icon: 'bolt', color: '#ff6b35' }`
- **New:** `{ id: 'work', name: 'WORK', icon: 'briefcase', color: '#34495e' }`

### 2. Database Migration
**File:** `/database/migrate_dopamine_to_work.sql`

The SQL script updates:
1. All `user_attributes` records where name is "Dopamine" → "Work"
2. Updates icon from 'bolt' → 'briefcase'
3. Updates color from '#ff6b35' → '#34495e'
4. Updates any actions that have stored category data directly

## How to Run the Migration

### Option 1: Using Supabase Dashboard
1. Go to your Supabase project dashboard
2. Navigate to the SQL Editor
3. Copy the contents of `/database/migrate_dopamine_to_work.sql`
4. Paste into the SQL Editor
5. Click "Run" to execute the migration
6. Check the results to verify the changes

### Option 2: Using psql Command Line
```bash
# If you have direct database access
psql "your-database-connection-string" -f database/migrate_dopamine_to_work.sql
```

### Option 3: Using Supabase CLI
```bash
# If you have Supabase CLI installed
supabase db push --dry-run  # Preview changes
supabase db push            # Apply changes
```

## Verification Steps

### 1. Check Database
Run this query in Supabase SQL Editor:
```sql
SELECT name, icon, color, COUNT(*) as count
FROM user_attributes
GROUP BY name, icon, color
ORDER BY name;
```

You should see:
- ✅ "Work" entries with 'briefcase' icon and '#34495e' color
- ❌ NO "Dopamine" entries

### 2. Check Actions Table
If you're storing category data on actions:
```sql
SELECT DISTINCT category_name, category_icon, category_color
FROM actions
WHERE category_name IS NOT NULL
ORDER BY category_name;
```

### 3. Test in App
1. Open the app and go to the Side Missions screen
2. Click "Add Side Mission"
3. Verify that you see "WORK" category with briefcase icon
4. Verify that "DOPAMINE" is no longer in the list
5. Create a test action with "WORK" category
6. Verify it saves correctly

## Rollback (If Needed)

If you need to revert the changes:

```sql
-- Rollback: Change Work back to Dopamine
UPDATE user_attributes
SET 
  name = 'Dopamine',
  icon = 'bolt',
  color = '#ff6b35'
WHERE LOWER(name) = 'work';

UPDATE actions
SET 
  category_name = 'DOPAMINE',
  category_icon = 'bolt',
  category_color = '#ff6b35'
WHERE LOWER(category_name) = 'work';
```

## Impact Analysis

### Users Affected
- All users who have created "Dopamine" category attributes
- All actions tagged with "Dopamine" category

### Data Changes
- `user_attributes` table: Updates existing records
- `actions` table: Updates category metadata (if stored)

### Breaking Changes
- None - This is a data migration that maintains data integrity
- All existing "Dopamine" actions will automatically become "Work" actions
- No user action required

## Notes

- The migration is **idempotent** - safe to run multiple times
- All existing actions and data are preserved
- Only the category name, icon, and color are updated
- User stats and history remain intact

## Timeline

**Created:** December 6, 2025  
**Status:** Ready to deploy  
**Priority:** Low (cosmetic change)

## Related Files
- `/components/Screens/Attributes/EnhancedSmallWinModal.js` - Frontend component
- `/database/migrate_dopamine_to_work.sql` - SQL migration script
- This guide (`/database/DOPAMINE_TO_WORK_MIGRATION.md`)
