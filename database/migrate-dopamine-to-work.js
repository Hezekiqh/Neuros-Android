// Script to migrate Dopamine category to Work category in Supabase
// Run with: node database/migrate-dopamine-to-work.js

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Error: Missing Supabase credentials');
  console.error('Make sure EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY are set in your .env file');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function migrateDopamineToWork() {

  try {
    // Step 1: Count existing Dopamine attributes
    const { data: dopamineAttrs, error: countError } = await supabase
      .from('user_attributes')
      .select('id, user_id, name, icon, color')
      .ilike('name', 'dopamine');

    if (countError) {
      console.error('❌ Error checking Dopamine attributes:', countError);
      throw countError;
    }

    
    if (!dopamineAttrs || dopamineAttrs.length === 0) {
      return;
    }

    dopamineAttrs.forEach(attr => {
    });

    // Step 2: Update user_attributes
    const { data: updatedAttrs, error: updateError } = await supabase
      .from('user_attributes')
      .update({
        name: 'Work',
        icon: 'briefcase',
        color: '#34495e'
      })
      .ilike('name', 'dopamine')
      .select();

    if (updateError) {
      console.error('❌ Error updating user_attributes:', updateError);
      throw updateError;
    }


    // Step 3: Update actions with stored category data
    const { data: updatedActions, error: actionsError } = await supabase
      .from('actions')
      .update({
        category_name: 'WORK',
        category_icon: 'briefcase',
        category_color: '#34495e'
      })
      .ilike('category_name', 'dopamine')
      .select('id');

    if (actionsError) {
    } else {
    }

    // Step 4: Verify the changes
    const { data: workAttrs, error: verifyError } = await supabase
      .from('user_attributes')
      .select('id, user_id, name, icon, color')
      .ilike('name', 'work');

    if (verifyError) {
      console.error('❌ Error verifying migration:', verifyError);
      throw verifyError;
    }

    
    // Check for any remaining Dopamine attributes
    const { data: remainingDopamine, error: checkError } = await supabase
      .from('user_attributes')
      .select('id')
      .ilike('name', 'dopamine');

    if (checkError) {
      console.error('❌ Error checking for remaining Dopamine attributes:', checkError);
      throw checkError;
    }

    if (remainingDopamine && remainingDopamine.length > 0) {
    } else {
    }


  } catch (error) {
    console.error('\n❌ Migration failed:', error);
    process.exit(1);
  }
}

// Run the migration
migrateDopamineToWork()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error('❌ Script failed:', error);
    process.exit(1);
  });
