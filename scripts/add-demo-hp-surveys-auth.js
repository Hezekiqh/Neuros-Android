/**
 * Add Demo HP Survey Data (with Authentication)
 * 
 * Run this with: node scripts/add-demo-hp-surveys-auth.js YOUR_EMAIL YOUR_PASSWORD
 */

const { createClient } = require('@supabase/supabase-js');

// Supabase credentials
const supabaseUrl = 'https://lefashqemgxgnksrrcuv.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxlZmFzaHFlbWd4Z25rc3JyY3V2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjAxNjI3NzgsImV4cCI6MjA3NTczODc3OH0.PTFHIGjSITnNnvd5tgb-AiMnGphI0m-HMdIp1Wu6pSQ';

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function addDemoHPSurveys() {
  try {
    // Get email and password from command line arguments
    const email = process.argv[2];
    const password = process.argv[3];

    if (!email || !password) {
      process.exit(1);
    }


    // Sign in
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (authError) {
      console.error('❌ Authentication failed:', authError.message);
      process.exit(1);
    }

    const userId = authData.user.id;

    // Delete existing surveys to avoid duplicates
    const { error: deleteError } = await supabase
      .from('hp_surveys')
      .delete()
      .eq('user_id', userId);

    if (deleteError && deleteError.code !== 'PGRST116') { // Ignore "no rows deleted" error
      console.warn('⚠️  Could not delete old data:', deleteError.message);
    }

    // Generate demo data for the last 30 days
    const demoSurveys = [];
    const today = new Date();


    for (let i = 0; i < 30; i++) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateString = date.toISOString().split('T')[0];

      // Create varying patterns of healthy/unhealthy behaviors
      const isWeekend = date.getDay() === 0 || date.getDay() === 6;
      
      // Realistic patterns - worse habits on weekends
      const exercised = Math.random() > (isWeekend ? 0.3 : 0.4); // 60-70% exercise rate
      const sleep_goal_met = Math.random() > (isWeekend ? 0.5 : 0.3); // Worse sleep on weekends
      const meditating = Math.random() > 0.6; // 40% meditation rate
      const no_substances = Math.random() > (isWeekend ? 0.3 : 0.7); // More substances on weekends
      const healthy_food = Math.random() > (isWeekend ? 0.5 : 0.4); // Worse eating on weekends

      // Calculate final HP based on answers
      let hp = 50; // Start at baseline
      if (exercised) hp += 10;
      if (sleep_goal_met) hp += 15;
      if (meditating) hp += 10;
      if (no_substances) hp += 10;
      if (healthy_food) hp += 5;

      demoSurveys.push({
        user_id: userId,
        date: dateString,
        sleep_goal_met,
        healthy_food,
        no_substances,
        exercised,
        meditating,
        final_hp: hp,
        created_at: date.toISOString()
      });
    }

    // Insert demo data

    const { data, error } = await supabase
      .from('hp_surveys')
      .insert(demoSurveys)
      .select();

    if (error) {
      console.error('❌ Error inserting data:', error.message);
      throw error;
    }


    // Show summary statistics
    
    const exerciseCount = demoSurveys.filter(s => s.exercised).length;
    const sleepCount = demoSurveys.filter(s => s.sleep_goal_met).length;
    const meditationCount = demoSurveys.filter(s => s.meditating).length;
    const noSubstancesCount = demoSurveys.filter(s => s.no_substances).length;
    const healthyFoodCount = demoSurveys.filter(s => s.healthy_food).length;
    
    const avgHP = (demoSurveys.reduce((sum, s) => sum + s.final_hp, 0) / demoSurveys.length).toFixed(1);



    // Sign out
    await supabase.auth.signOut();

  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

// Run the script
addDemoHPSurveys();
