#!/usr/bin/env node

/**
 * Stats Database Verification Script
 * Run this to check if your stats are pulling correctly from Supabase
 * 
 * Usage: node scripts/verify-stats-db.js YOUR_USER_ID
 */

const { createClient } = require('@supabase/supabase-js');

// Supabase config
const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://nvzpfhdmubtkzzlzzyqd.supabase.co';
const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_KEY) {
  console.error('❌ EXPO_PUBLIC_SUPABASE_ANON_KEY not found in environment');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const USER_ID = process.argv[2];

if (!USER_ID) {
  console.error('❌ Usage: node scripts/verify-stats-db.js YOUR_USER_ID');
  process.exit(1);
}


async function runDiagnostics() {
  try {
    // 1. Check activity_log
    const { data: logs, error: logsError } = await supabase
      .from('activity_log')
      .select('*')
      .eq('user_id', USER_ID)
      .order('completion_date', { ascending: false })
      .limit(10);

    if (logsError) throw logsError;

    
    if (logs && logs.length > 0) {
      logs.slice(0, 5).forEach((log, idx) => {
      });
    } else {
    }

    // 2. Check routine_instances
    const { data: instances, error: instancesError } = await supabase
      .from('routine_instances')
      .select('*')
      .eq('user_id', USER_ID)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false })
      .limit(10);

    if (instancesError) throw instancesError;

    
    if (instances && instances.length > 0) {
      instances.slice(0, 5).forEach((inst, idx) => {
      });
    } else {
    }

    // 3. Check routines
    const { data: routines, error: routinesError } = await supabase
      .from('routines')
      .select('*')
      .eq('user_id', USER_ID)
      .eq('is_active', true);

    if (routinesError) throw routinesError;

    
    if (routines && routines.length > 0) {
      routines.forEach((routine, idx) => {
      });
    } else {
    }

    // 4. Check activity_types
    const { data: types, error: typesError } = await supabase
      .from('activity_types')
      .select('*');

    if (typesError) throw typesError;

    
    if (types && types.length > 0) {
      types.forEach((type, idx) => {
      });
    }

    // 5. Check profiles (leaderboard)
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('username, card_score, current_hp, xp')
      .eq('id', USER_ID)
      .single();

    if (profileError) throw profileError;


    // Calculate rank
    const { count: betterPlayers, error: rankError } = await supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .gt('card_score', profile?.card_score || 0);

    if (!rankError) {
      const rank = (betterPlayers || 0) + 1;
    }

    // 6. Stats calculations

    // On-time/late from metadata
    const onTimeLogs = logs?.filter(l => l.metadata?.on_time === true) || [];
    const lateLogs = logs?.filter(l => l.metadata?.late === true) || [];
    
    
    if (logs && logs.length > 0) {
      const onTimePercentage = Math.round((onTimeLogs.length / logs.length) * 100);
    }

    // Unique dates for streak
    const uniqueDates = [...new Set(logs?.map(l => l.completion_date).filter(Boolean))];
    
    if (uniqueDates.length > 0) {
      const sortedDates = uniqueDates.sort();
      
      // Simple streak calculation
      const today = new Date().toISOString().split('T')[0];
      const lastDate = sortedDates[sortedDates.length - 1];
      
      if (lastDate === today) {
      } else {
      }
    }

    // Category breakdown
    const categoryCount = {};
    logs?.forEach(log => {
      const category = log.activity_type_id || log.routine_type_id || 'unknown';
      categoryCount[category] = (categoryCount[category] || 0) + 1;
    });
    
    Object.entries(categoryCount)
      .sort(([,a], [,b]) => b - a)
      .forEach(([cat, count]) => {
        const type = types?.find(t => t.id === cat);
        const name = type?.name || cat;
      });

    // Location breakdown
    const locationCount = {};
    logs?.forEach(log => {
      const location = log.location || 'unknown';
      locationCount[location] = (locationCount[location] || 0) + 1;
    });
    
    Object.entries(locationCount)
      .sort(([,a], [,b]) => b - a)
      .forEach(([loc, count]) => {
      });


  } catch (error) {
    console.error('\n❌ ERROR:', error.message);
    console.error('Full error:', error);
    process.exit(1);
  }
}

runDiagnostics();
