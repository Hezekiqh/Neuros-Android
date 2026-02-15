/**
 * Add Demo HP Survey Data
 * 
 * Populates the hp_surveys table with realistic demo data
 * showing various patterns of healthy and unhealthy habits.
 */

const { createClient } = require('@supabase/supabase-js');

// Supabase credentials
const supabaseUrl = 'https://lefashqemgxgnksrrcuv.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxlZmFzaHFlbWd4Z25rc3JyY3V2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjAxNjI3NzgsImV4cCI6MjA3NTczODc3OH0.PTFHIGjSITnNnvd5tgb-AiMnGphI0m-HMdIp1Wu6pSQ';

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function addDemoHPSurveys() {
  try {

    // Get the user ID (you'll need to replace this with your actual user ID)
    const { data: profiles, error: profileError } = await supabase
      .from('profiles')
      .select('id, email')
      .limit(1);

    if (profileError) throw profileError;

    if (!profiles || profiles.length === 0) {
      console.error('❌ No profiles found. Please create a user first.');
      return;
    }

    const userId = profiles[0].id;

    // Generate demo data for the last 30 days
    const demoSurveys = [];
    const today = new Date();

    for (let i = 0; i < 30; i++) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateString = date.toISOString().split('T')[0];

      // Create varying patterns of healthy/unhealthy behaviors
      // Simulate a realistic person who does better on some days than others
      const isWeekend = date.getDay() === 0 || date.getDay() === 6;
      const isMonday = date.getDay() === 1;
      
      // People tend to exercise more on certain days, sleep worse on weekends (late nights)
      const exercised = Math.random() > (isWeekend ? 0.3 : 0.4); // 60-70% exercise rate
      const sleep_goal_met = Math.random() > (isWeekend ? 0.5 : 0.3); // Worse sleep on weekends
      const meditating = Math.random() > 0.6; // 40% meditation rate
      const no_substances = Math.random() > (isWeekend ? 0.3 : 0.7); // More substances on weekends
      const healthy_food = Math.random() > (isWeekend ? 0.5 : 0.4); // Worse eating on weekends

      // Calculate final HP based on answers (similar to your actual HP survey logic)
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
      // If error is duplicate, try updating instead
      if (error.code === '23505') {
        
        for (const survey of demoSurveys) {
          const { error: upsertError } = await supabase
            .from('hp_surveys')
            .upsert(survey, { 
              onConflict: 'user_id,date',
              ignoreDuplicates: false 
            });

          if (upsertError) {
            console.error('❌ Error upserting survey for', survey.date, ':', upsertError.message);
          } else {
          }
        }
      } else {
        throw error;
      }
    } else {
    }

    // Show summary statistics
    
    const exerciseCount = demoSurveys.filter(s => s.exercised).length;
    const sleepCount = demoSurveys.filter(s => s.sleep_goal_met).length;
    const meditationCount = demoSurveys.filter(s => s.meditating).length;
    const noSubstancesCount = demoSurveys.filter(s => s.no_substances).length;
    const healthyFoodCount = demoSurveys.filter(s => s.healthy_food).length;
    
    const avgHP = (demoSurveys.reduce((sum, s) => sum + s.final_hp, 0) / demoSurveys.length).toFixed(1);



  } catch (error) {
    console.error('❌ Error adding demo HP surveys:', error.message);
    console.error(error);
  }
}

// Run the script
addDemoHPSurveys();
