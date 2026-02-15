/**
 * add_routine_dummy_data.js
 * 
 * Adds 30 days of dummy routine completion data for a specific user
 * to test routine insights and streaks functionality
 */

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

const USER_ID = '04443b50-1655-4b73-804d-34fa6189e261';
const DAYS_TO_GENERATE = 30;

// Sample routine names and types
const ROUTINE_TEMPLATES = [
  { name: 'Morning Workout', type: 'health', location: 'gym', xp: 50 },
  { name: 'Meditation', type: 'mindfulness', location: 'home', xp: 30 },
  { name: 'Read for 30 min', type: 'learning', location: 'home', xp: 40 },
  { name: 'Healthy Breakfast', type: 'health', location: 'home', xp: 25 },
  { name: 'Evening Walk', type: 'health', location: 'outdoor', xp: 35 },
  { name: 'Journal Writing', type: 'mindfulness', location: 'home', xp: 30 },
  { name: 'Study Session', type: 'learning', location: 'library', xp: 60 },
  { name: 'Yoga Practice', type: 'health', location: 'home', xp: 45 },
];

async function addDummyRoutineData() {

  try {
    // Step 1: Get or create user attributes (categories)
    const { data: existingAttributes } = await supabase
      .from('user_attributes')
      .select('*')
      .eq('user_id', USER_ID);

    const attributeMap = {};
    const categories = ['health', 'mindfulness', 'learning'];
    const categoryColors = {
      health: '#ff6b6b',
      mindfulness: '#4ecdc4',
      learning: '#45b7d1',
    };

    for (const category of categories) {
      let attr = existingAttributes?.find(a => a.name.toLowerCase() === category);
      
      if (!attr) {
        const { data: newAttr, error } = await supabase
          .from('user_attributes')
          .insert({
            user_id: USER_ID,
            name: category.charAt(0).toUpperCase() + category.slice(1),
            color: categoryColors[category],
            xp_reward: 10,
          })
          .select()
          .single();

        if (error) {
          console.error(`Error creating attribute ${category}:`, error);
          continue;
        }
        attr = newAttr;
      }

      attributeMap[category] = attr.id;
    }

    // Step 2: Create routines
    const createdRoutines = [];

    for (const template of ROUTINE_TEMPLATES) {
      const { data: routine, error } = await supabase
        .from('routines')
        .insert({
          user_id: USER_ID,
          name: template.name,
          type: attributeMap[template.type] || template.type,
          location: template.location,
          is_active: true,
          routine_streak: 0,
          edit_count: 0,
          created_at: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        })
        .select()
        .single();

      if (error) {
        console.error(`Error creating routine ${template.name}:`, error);
        continue;
      }

      createdRoutines.push({
        ...routine,
        xp: template.xp,
        template: template,
      });
    }

    // Step 3: Generate 30 days of completion data
    
    const today = new Date();
    const completionLogs = [];
    const routineInstances = [];

    for (let dayOffset = 29; dayOffset >= 0; dayOffset--) {
      const date = new Date(today);
      date.setDate(date.getDate() - dayOffset);
      const dateStr = date.toISOString().split('T')[0];
      
      // Randomly complete 4-7 routines per day
      const routinesToComplete = Math.floor(Math.random() * 4) + 4;
      const shuffled = [...createdRoutines].sort(() => Math.random() - 0.5);
      const selectedRoutines = shuffled.slice(0, routinesToComplete);

      for (const routine of selectedRoutines) {
        // Random completion time during the day
        const hour = Math.floor(Math.random() * 16) + 6; // Between 6 AM and 10 PM
        const minute = Math.floor(Math.random() * 60);
        const completedAt = new Date(date);
        completedAt.setHours(hour, minute, 0, 0);

        // Create routine instance
        routineInstances.push({
          user_id: USER_ID,
          routine_id: routine.id,
          date: dateStr,
          status: 'completed',
          completed_at: completedAt.toISOString(),
        });

        // Create activity log entry
        completionLogs.push({
          user_id: USER_ID,
          activity_type: 'routine_completion',
          activity_type_id: routine.type,
          routine_type_id: routine.type,
          reference_id: routine.id,
          location: routine.location,
          xp_earned: routine.xp,
          completion_date: dateStr,
          completed_at: completedAt.toISOString(),
        });
      }

    }

    // Step 4: Insert routine instances
    const { error: instanceError } = await supabase
      .from('routine_instances')
      .insert(routineInstances);

    if (instanceError) {
      console.error('Error inserting routine instances:', instanceError);
      throw instanceError;
    }

    // Step 5: Insert activity logs
    const { error: logError } = await supabase
      .from('activity_log')
      .insert(completionLogs);

    if (logError) {
      console.error('Error inserting activity logs:', logError);
      throw logError;
    }

    // Step 6: Update routine streaks
    
    for (const routine of createdRoutines) {
      // Get all completed instances for this routine
      const { data: instances } = await supabase
        .from('routine_instances')
        .select('date, completed_at')
        .eq('routine_id', routine.id)
        .eq('status', 'completed')
        .order('date', { ascending: true });

      if (!instances || instances.length === 0) continue;

      // Calculate current streak
      const dates = instances.map(i => i.date).sort();
      let currentStreak = 0;
      let tempStreak = 1;
      const today = new Date().toISOString().split('T')[0];

      for (let i = dates.length - 1; i > 0; i--) {
        const current = new Date(dates[i]);
        const previous = new Date(dates[i - 1]);
        const dayDiff = Math.floor((current - previous) / (1000 * 60 * 60 * 24));

        if (dayDiff === 1) {
          tempStreak++;
        } else {
          break;
        }
      }

      // Check if streak is current (last completion was today or yesterday)
      const lastDate = dates[dates.length - 1];
      const lastCompleted = new Date(lastDate);
      const todayDate = new Date(today);
      const daysSinceLastCompletion = Math.floor((todayDate - lastCompleted) / (1000 * 60 * 60 * 24));

      if (daysSinceLastCompletion <= 1) {
        currentStreak = tempStreak;
      }

      // Update routine with streak
      const { error: updateError } = await supabase
        .from('routines')
        .update({ routine_streak: currentStreak })
        .eq('id', routine.id);

      if (updateError) {
        console.error(`Error updating streak for ${routine.name}:`, updateError);
      } else {
      }
    }


  } catch (error) {
    console.error('❌ Error adding dummy data:', error);
    throw error;
  }
}

// Run the script
addDummyRoutineData()
  .then(() => {
    process.exit(0);
  })
  .catch((error) => {
    console.error('\n❌ Script failed:', error);
    process.exit(1);
  });
