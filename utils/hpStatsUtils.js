/**
 * hpStatsUtils.js
 * 
 * Utility functions for tracking HP-based routine completion stats
 */

import { supabase } from '../components/Superbase/supabaseClient';

/**
 * Determine HP range from HP value
 */
export const getHPRange = (hp) => {
  if (hp === 100) return 'perfect_100';
  if (hp >= 80) return 'great_80_99';
  if (hp >= 60) return 'good_60_79';
  if (hp >= 40) return 'fair_40_59';
  return 'low_0_39';
};

/**
 * Create or update HP daily stats entry when survey is completed
 */
export const trackHPSurveyCompletion = async (userId, hp, surveyDate = null) => {
  try {
    const date = surveyDate || new Date().toISOString().split('T')[0];
    const hpRange = getHPRange(hp);


    // Insert or update hp_daily_stats
    const { data, error } = await supabase
      .from('hp_daily_stats')
      .upsert({
        user_id: userId,
        date: date,
        initial_hp: hp,
        hp_range: hpRange,
        survey_completed_at: new Date().toISOString(),
        routines_scheduled: 0, // Will be calculated later
        routines_completed: 0, // Will be calculated later
        routines_skipped: 0,
        completion_rate: 0,
      }, {
        onConflict: 'user_id,date',
        ignoreDuplicates: false,
      })
      .select();

    if (error) {
      console.error('❌ [HP STATS] Error tracking HP survey:', error);
      return { success: false, error };
    }


    // Immediately calculate routine stats for the day
    await updateDailyRoutineStats(userId, date);

    return { success: true, data };
  } catch (error) {
    console.error('❌ [HP STATS] Exception in trackHPSurveyCompletion:', error);
    return { success: false, error };
  }
};

/**
 * Update daily routine completion stats
 * Call this when routines are completed or at end of day
 */
export const updateDailyRoutineStats = async (userId, date = null) => {
  try {
    const targetDate = date || new Date().toISOString().split('T')[0];


    // Get all active routines for this user
    const { data: routines, error: routinesError } = await supabase
      .from('routines')
      .select('id, active_days')
      .eq('user_id', userId)
      .eq('is_active', true);

    if (routinesError) throw routinesError;

    // Determine day of week for the target date
    const dayOfWeek = new Date(targetDate).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

    // Count scheduled routines for this day
    const scheduledRoutines = routines.filter(r => 
      r.active_days && r.active_days.includes(dayOfWeek)
    );
    const routinesScheduled = scheduledRoutines.length;

    // Count completed routines for this day (unique routines only)
    const { data: completions, error: completionsError } = await supabase
      .from('activity_log')
      .select('reference_id')
      .eq('user_id', userId)
      .eq('completion_date', targetDate)
      .in('reference_id', routines.map(r => r.id));

    if (completionsError) throw completionsError;

    // Get unique routine IDs (in case same routine logged multiple times)
    const uniqueCompletedRoutines = [...new Set(completions?.map(c => c.reference_id) || [])];
    const routinesCompleted = uniqueCompletedRoutines.length;
    const routinesSkipped = routinesScheduled - routinesCompleted;
    const completionRate = routinesScheduled > 0 
      ? Math.min(100, Math.round((routinesCompleted / routinesScheduled) * 100))
      : 0;

    // Update hp_daily_stats
    const { data, error } = await supabase
      .from('hp_daily_stats')
      .update({
        routines_scheduled: routinesScheduled,
        routines_completed: routinesCompleted,
        routines_skipped: routinesSkipped,
        completion_rate: completionRate,
      })
      .eq('user_id', userId)
      .eq('date', targetDate)
      .select();

    if (error) {
      console.error('❌ [HP STATS] Error updating daily stats:', error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error('❌ [HP STATS] Exception in updateDailyRoutineStats:', error);
    return { success: false, error };
  }
};

/**
 * Update category rankings for a user
 * Call this periodically or after completions
 */
export const updateCategoryRankings = async (userId, categoryId) => {
  try {

    // Get all routines in this category
    const { data: routines, error: routinesError } = await supabase
      .from('routines')
      .select('id, active_days, created_at')
      .eq('user_id', userId)
      .eq('type', categoryId)
      .eq('is_active', true);

    if (routinesError) throw routinesError;

    if (!routines || routines.length === 0) {
      return { success: true, data: null };
    }

    const routineIds = routines.map(r => r.id);

    // Get all completions for these routines
    const { data: completions, error: completionsError } = await supabase
      .from('activity_log')
      .select('completion_date, xp_earned')
      .eq('user_id', userId)
      .in('reference_id', routineIds)
      .order('completion_date', { ascending: true });

    if (completionsError) throw completionsError;

    const totalCompletions = completions?.length || 0;
    const totalXP = completions?.reduce((sum, c) => sum + (c.xp_earned || 0), 0) || 0;

    // Calculate total scheduled (last 30 days for consistency)
    const daysToCount = 30;
    let totalScheduled = 0;
    routines.forEach(routine => {
      if (routine.active_days && routine.active_days.length > 0) {
        totalScheduled += Math.ceil((daysToCount / 7) * routine.active_days.length);
      }
    });

    const completionRate = totalScheduled > 0 
      ? Math.round((totalCompletions / totalScheduled) * 100)
      : 0;

    // Calculate current streak
    const uniqueDates = [...new Set(completions?.map(c => c.completion_date) || [])].sort();
    let currentStreak = 0;
    let longestStreak = 0;
    let tempStreak = 0;
    let lastDate = null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    uniqueDates.forEach(dateStr => {
      const date = new Date(dateStr);
      date.setHours(0, 0, 0, 0);

      if (!lastDate) {
        tempStreak = 1;
      } else {
        const daysDiff = Math.floor((date - lastDate) / (1000 * 60 * 60 * 24));
        if (daysDiff === 1) {
          tempStreak++;
        } else {
          tempStreak = 1;
        }
      }

      longestStreak = Math.max(longestStreak, tempStreak);
      lastDate = date;
    });

    // Check if streak is current
    if (lastDate) {
      const daysSinceLast = Math.floor((today - lastDate) / (1000 * 60 * 60 * 24));
      if (daysSinceLast <= 1) {
        currentStreak = tempStreak;
      }
    }

    const lastCompletedDate = uniqueDates.length > 0 ? uniqueDates[uniqueDates.length - 1] : null;

    // Upsert category rankings
    const { data, error } = await supabase
      .from('category_rankings')
      .upsert({
        user_id: userId,
        category_id: categoryId,
        total_completions: totalCompletions,
        total_scheduled: totalScheduled,
        completion_rate: completionRate,
        current_streak: currentStreak,
        longest_streak: longestStreak,
        last_completed_date: lastCompletedDate,
        total_xp_earned: totalXP,
      }, {
        onConflict: 'user_id,category_id',
        ignoreDuplicates: false,
      })
      .select();

    if (error) {
      console.error('❌ [HP STATS] Error updating category rankings:', error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error('❌ [HP STATS] Exception in updateCategoryRankings:', error);
    return { success: false, error };
  }
};

/**
 * Update all category rankings for a user
 */
export const updateAllCategoryRankings = async (userId) => {
  try {

    // Get all unique categories the user has routines in
    const { data: routines, error } = await supabase
      .from('routines')
      .select('type')
      .eq('user_id', userId)
      .eq('is_active', true);

    if (error) throw error;

    const uniqueCategories = [...new Set(routines.map(r => r.type))];


    // Update each category
    const results = await Promise.all(
      uniqueCategories.map(categoryId => updateCategoryRankings(userId, categoryId))
    );

    const successCount = results.filter(r => r.success).length;

    return { success: true, updated: successCount };
  } catch (error) {
    console.error('❌ [HP STATS] Exception in updateAllCategoryRankings:', error);
    return { success: false, error };
  }
};
