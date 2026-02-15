/**
 * Routine Timer Service
 * Handles saving and loading routine timer results from Supabase
 * Tracks focus time for each routine session
 */

import { supabase } from '../../../Superbase/supabaseClient';

/**
 * Create a new routine timer session when a routine starts
 */
export const createRoutineTimerSession = async (userId, routineId, scheduledDurationSeconds = null) => {
  try {
    const now = new Date();
    const sessionDate = now.toISOString().split('T')[0]; // YYYY-MM-DD format
    
    const { data, error } = await supabase
      .from('routine_timer_results')
      .insert({
        user_id: userId,
        routine_id: routineId,
        session_date: sessionDate,
        started_at: now.toISOString(),
        scheduled_duration_seconds: scheduledDurationSeconds,
        total_elapsed_seconds: 0,
        step_times: [],
        was_completed: false,
        was_cancelled: false,
      })
      .select()
      .single();

    if (error) {
      console.error('❌ [RoutineTimerService] Error creating session:', error);
      return { success: false, error };
    }

    console.log('✅ [RoutineTimerService] Session created:', data.id);
    return { success: true, sessionId: data.id, data };
  } catch (error) {
    console.error('❌ [RoutineTimerService] Exception creating session:', error);
    return { success: false, error };
  }
};

/**
 * Update a routine timer session with elapsed time and step times
 */
export const updateRoutineTimerSession = async (sessionId, updates) => {
  try {
    const { data, error } = await supabase
      .from('routine_timer_results')
      .update({
        total_elapsed_seconds: updates.totalElapsedSeconds,
        step_times: updates.stepTimes || [],
        updated_at: new Date().toISOString(),
      })
      .eq('id', sessionId)
      .select()
      .single();

    if (error) {
      console.error('❌ [RoutineTimerService] Error updating session:', error);
      return { success: false, error };
    }

    return { success: true, data };
  } catch (error) {
    console.error('❌ [RoutineTimerService] Exception updating session:', error);
    return { success: false, error };
  }
};

/**
 * Complete a routine timer session
 */
export const completeRoutineTimerSession = async (sessionId, totalElapsedSeconds, stepTimes = [], completionCount = 1) => {
  try {
    const { data, error } = await supabase
      .from('routine_timer_results')
      .update({
        completed_at: new Date().toISOString(),
        total_elapsed_seconds: totalElapsedSeconds,
        step_times: stepTimes,
        was_completed: true,
        was_cancelled: false,
        completion_count: completionCount,
        updated_at: new Date().toISOString(),
      })
      .eq('id', sessionId)
      .select()
      .single();

    if (error) {
      console.error('❌ [RoutineTimerService] Error completing session:', error);
      return { success: false, error };
    }

    console.log('✅ [RoutineTimerService] Session completed:', sessionId, 'Duration:', totalElapsedSeconds, 'seconds');
    return { success: true, data };
  } catch (error) {
    console.error('❌ [RoutineTimerService] Exception completing session:', error);
    return { success: false, error };
  }
};

/**
 * Cancel a routine timer session
 */
export const cancelRoutineTimerSession = async (sessionId, totalElapsedSeconds, stepTimes = []) => {
  try {
    const { data, error } = await supabase
      .from('routine_timer_results')
      .update({
        completed_at: new Date().toISOString(),
        total_elapsed_seconds: totalElapsedSeconds,
        step_times: stepTimes,
        was_completed: false,
        was_cancelled: true,
        updated_at: new Date().toISOString(),
      })
      .eq('id', sessionId)
      .select()
      .single();

    if (error) {
      console.error('❌ [RoutineTimerService] Error cancelling session:', error);
      return { success: false, error };
    }

    console.log('⏹️ [RoutineTimerService] Session cancelled:', sessionId, 'Duration:', totalElapsedSeconds, 'seconds');
    return { success: true, data };
  } catch (error) {
    console.error('❌ [RoutineTimerService] Exception cancelling session:', error);
    return { success: false, error };
  }
};

/**
 * Get total focus time for today (sum of all routine timer sessions)
 */
export const getTodaysFocusTime = async (userId) => {
  try {
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format
    
    const { data, error } = await supabase
      .from('routine_timer_results')
      .select('total_elapsed_seconds')
      .eq('user_id', userId)
      .eq('session_date', today);

    if (error) {
      console.error('❌ [RoutineTimerService] Error fetching today\'s focus time:', error);
      return { success: false, error, totalSeconds: 0 };
    }

    const totalSeconds = (data || []).reduce((sum, row) => sum + (row.total_elapsed_seconds || 0), 0);
    
    console.log('📊 [RoutineTimerService] Today\'s total focus time:', totalSeconds, 'seconds from', data?.length || 0, 'sessions');
    return { success: true, totalSeconds, sessionCount: data?.length || 0 };
  } catch (error) {
    console.error('❌ [RoutineTimerService] Exception fetching today\'s focus time:', error);
    return { success: false, error, totalSeconds: 0 };
  }
};

/**
 * Get focus time for a specific date
 */
export const getFocusTimeForDate = async (userId, date) => {
  try {
    const dateStr = date instanceof Date 
      ? date.toISOString().split('T')[0] 
      : date; // Assume YYYY-MM-DD format
    
    const { data, error } = await supabase
      .from('routine_timer_results')
      .select('total_elapsed_seconds, routine_id, was_completed')
      .eq('user_id', userId)
      .eq('session_date', dateStr);

    if (error) {
      console.error('❌ [RoutineTimerService] Error fetching focus time for date:', error);
      return { success: false, error, totalSeconds: 0 };
    }

    const totalSeconds = (data || []).reduce((sum, row) => sum + (row.total_elapsed_seconds || 0), 0);
    
    return { success: true, totalSeconds, sessions: data || [] };
  } catch (error) {
    console.error('❌ [RoutineTimerService] Exception fetching focus time for date:', error);
    return { success: false, error, totalSeconds: 0 };
  }
};

/**
 * Get routine timer history for a specific routine
 */
export const getRoutineTimerHistory = async (userId, routineId, limit = 10) => {
  try {
    const { data, error } = await supabase
      .from('routine_timer_results')
      .select('*')
      .eq('user_id', userId)
      .eq('routine_id', routineId)
      .order('started_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('❌ [RoutineTimerService] Error fetching routine history:', error);
      return { success: false, error, sessions: [] };
    }

    return { success: true, sessions: data || [] };
  } catch (error) {
    console.error('❌ [RoutineTimerService] Exception fetching routine history:', error);
    return { success: false, error, sessions: [] };
  }
};

/**
 * Get top focus days (days with most total focus time)
 */
export const getTopFocusDays = async (userId, limit = 10) => {
  try {
    // Group by session_date and sum total_elapsed_seconds
    const { data, error } = await supabase
      .from('routine_timer_results')
      .select('session_date, total_elapsed_seconds')
      .eq('user_id', userId)
      .order('session_date', { ascending: false });

    if (error) {
      console.error('❌ [RoutineTimerService] Error fetching top focus days:', error);
      return { success: false, error, days: [] };
    }

    // Aggregate by date
    const dayTotals = {};
    (data || []).forEach(row => {
      const date = row.session_date;
      if (!dayTotals[date]) {
        dayTotals[date] = { date, totalSeconds: 0, sessionCount: 0 };
      }
      dayTotals[date].totalSeconds += row.total_elapsed_seconds || 0;
      dayTotals[date].sessionCount += 1;
    });

    // Sort by total seconds and take top N
    const topDays = Object.values(dayTotals)
      .sort((a, b) => b.totalSeconds - a.totalSeconds)
      .slice(0, limit);

    return { success: true, days: topDays };
  } catch (error) {
    console.error('❌ [RoutineTimerService] Exception fetching top focus days:', error);
    return { success: false, error, days: [] };
  }
};

/**
 * Get average step times for a routine
 * Returns an object mapping step index to average elapsed seconds
 */
export const getAverageStepTimes = async (userId, routineId) => {
  try {
    const { data, error } = await supabase
      .from('routine_timer_results')
      .select('step_times')
      .eq('user_id', userId)
      .eq('routine_id', routineId)
      .eq('was_completed', true);

    if (error) {
      console.error('❌ [RoutineTimerService] Error fetching average step times:', error);
      return { success: false, error, averages: {} };
    }

    // Aggregate step times by index
    const stepTotals = {};
    const stepCounts = {};

    (data || []).forEach(result => {
      if (result.step_times && Array.isArray(result.step_times)) {
        result.step_times.forEach((step, index) => {
          const stepIndex = step.step_index !== undefined ? step.step_index : index;
          const seconds = step.elapsed_seconds || 0;
          
          if (!stepTotals[stepIndex]) {
            stepTotals[stepIndex] = 0;
            stepCounts[stepIndex] = 0;
          }
          stepTotals[stepIndex] += seconds;
          stepCounts[stepIndex]++;
        });
      }
    });

    // Calculate averages
    const averages = {};
    Object.keys(stepTotals).forEach(stepIndex => {
      averages[stepIndex] = Math.round(stepTotals[stepIndex] / stepCounts[stepIndex]);
    });

    return { success: true, averages };
  } catch (error) {
    console.error('❌ [RoutineTimerService] Exception fetching average step times:', error);
    return { success: false, error, averages: {} };
  }
};

export default {
  createRoutineTimerSession,
  updateRoutineTimerSession,
  completeRoutineTimerSession,
  cancelRoutineTimerSession,
  getTodaysFocusTime,
  getFocusTimeForDate,
  getRoutineTimerHistory,
  getTopFocusDays,
  getAverageStepTimes,
};
