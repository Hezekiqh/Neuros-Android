# Category Update: Dopamine → Work

## ✅ Changes Complete

### Frontend Update
**File:** `components/Screens/Attributes/EnhancedSmallWinModal.js`

- **Removed:** Dopamine category (⚡ bolt, #ff6b35)
- **Added:** Work category (💼 briefcase, #34495e)

### Database Migration Files Created

#### 1. SQL Script
**File:** `database/migrate_dopamine_to_work.sql`
- Direct SQL commands to update Supabase
- Can be run in Supabase SQL Editor
- Updates both user_attributes and actions tables

#### 2. JavaScript Migration Script
**File:** `database/migrate-dopamine-to-work.js`
- Programmatic migration using Supabase client
- Includes verification and rollback capability
- Detailed logging and error handling

#### 3. Migration Guide
**File:** `database/DOPAMINE_TO_WORK_MIGRATION.md`
- Complete documentation
- Step-by-step instructions
- Verification checklist
- Rollback procedure

## How to Apply Database Changes

### Option 1: Supabase SQL Editor (Recommended)
1. Open your Supabase dashboard
2. Go to SQL Editor
3. Copy contents from `database/migrate_dopamine_to_work.sql`
4. Paste and run

### Option 2: JavaScript Script
```bash
cd /Users/hezekiahhopkins/Phoenix
node database/migrate-dopamine-to-work.js
```

### Option 3: Manual Update
If you have only a few users, you can update manually through Supabase Table Editor.

## What Gets Updated

### user_attributes table
```sql
Before: name='Dopamine', icon='bolt', color='#ff6b35'
After:  name='Work', icon='briefcase', color='#34495e'
```

### actions table (if applicable)
```sql
Before: category_name='DOPAMINE', category_icon='bolt', category_color='#ff6b35'
After:  category_name='WORK', category_icon='briefcase', category_color='#34495e'
```

## Verification

After running the migration:

1. **Check Database:**
   - No "Dopamine" entries in user_attributes
   - "Work" entries exist with correct icon/color

2. **Check App:**
   - Open Side Mission builder
   - Verify "WORK" category appears
   - Verify "DOPAMINE" is gone
   - Create a test mission with "WORK"

## New Category Details

| Property | Value |
|----------|-------|
| ID | `work` |
| Name | `WORK` |
| Icon | `briefcase` (FontAwesome5) |
| Color | `#34495e` (dark blue-grey) |

## Files Modified

- ✅ `components/Screens/Attributes/EnhancedSmallWinModal.js`
- ✅ `database/migrate_dopamine_to_work.sql`
- ✅ `database/migrate-dopamine-to-work.js`
- ✅ `database/DOPAMINE_TO_WORK_MIGRATION.md`
- ✅ `database/CATEGORY_UPDATE_SUMMARY.md` (this file)

## Status

**Frontend:** ✅ Complete  
**Database Scripts:** ✅ Ready to run  
**Documentation:** ✅ Complete  
**Testing:** ⏳ Pending (run migration and test in app)

## Next Steps

1. Run the database migration using one of the options above
2. Test the app to ensure "WORK" category appears correctly
3. Verify existing "Dopamine" actions now show as "Work"
4. Delete migration scripts if no longer needed (or keep for reference)

---

**Created:** December 6, 2025  
**Impact:** All users with "Dopamine" category  
**Rollback Available:** Yes (see DOPAMINE_TO_WORK_MIGRATION.md)
