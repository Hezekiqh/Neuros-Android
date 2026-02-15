// hooks/useRoutineStats.js
// Custom hook for fetching and managing routine statistics
import { useState, useEffect } from 'react';
import { supabase } from '../../../Superbase/supabaseClient';

export function useRoutineStats(userId, routineId = null) {
  const [stats, setStats] = useState(null);
  const [allRoutineStats, setAllRoutineStats] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Fetch stats for a specific routine
  const fetchRoutineStats = async (targetRoutineId) => {
    if (!userId || !targetRoutineId) return null;

    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('routine_performance')
        .select('*')
        .eq('user_id', userId)
        .eq('routine_id', targetRoutineId)
        .maybeSingle(); // Use maybeSingle() instead of single() to handle 0 rows gracefully

      if (fetchError) {
        // Check if it's a "table doesn't exist" error
        if (fetchError.code === '42P01' || fetchError.message.includes('does not exist')) {
          console.error('❌ routine_performance view does not exist. Please run the SQL setup script.');
          setError('Database not set up. Please run the SQL script in Supabase.');
        }
        throw fetchError;
      }

      // If no data exists, return null (routine hasn't been completed yet)
      return data || null;
    } catch (err) {
      console.error('Error fetching routine stats:', err);
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Fetch stats for all user's routines
  const fetchAllRoutineStats = async () => {
    if (!userId) return [];

    try {
      setLoading(true);
      setError(null);

      const { data, error: fetchError } = await supabase
        .from('routine_performance')
        .select('*')
        .eq('user_id', userId)
        .order('total_completions', { ascending: false });

      if (fetchError) throw fetchError;

      return data || [];
    } catch (err) {
      console.error('Error fetching all routine stats:', err);
      setError(err.message);
      return [];
    } finally {
      setLoading(false);
    }
  };

  // Get comprehensive stats for a routine including recent completions
  const getDetailedRoutineStats = async (targetRoutineId) => {
    if (!userId || !targetRoutineId) return null;

    try {
      setLoading(true);

      // Fetch main stats
      const stats = await fetchRoutineStats(targetRoutineId);
      if (!stats) return null;

      // Fetch recent completions for trend analysis
      const { data: recentCompletions, error: completionsError } = await supabase
        .from('activity_log')
        .select('completed_at, xp_earned, metadata')
        .eq('user_id', userId)
        .eq('reference_id', targetRoutineId)
        .eq('activity_type_id', 'routine')
        .order('completed_at', { ascending: false })
        .limit(30);

      if (completionsError) throw completionsError;

      // Calculate additional metrics
      const completionTimes = (recentCompletions || []).map(c => {
        const time = new Date(c.completed_at);
        return time.getHours() * 60 + time.getMinutes();
      });

      const avgCompletionMinutes = completionTimes.length > 0
        ? completionTimes.reduce((a, b) => a + b, 0) / completionTimes.length
        : 0;

      const avgHour = Math.floor(avgCompletionMinutes / 60);
      const avgMinute = Math.floor(avgCompletionMinutes % 60);

      // Calculate days between completions (for non-daily routines)
      const daysBetweenCompletions = [];
      for (let i = 0; i < recentCompletions.length - 1; i++) {
        const date1 = new Date(recentCompletions[i].completed_at);
        const date2 = new Date(recentCompletions[i + 1].completed_at);
        const diffDays = Math.round((date1 - date2) / (1000 * 60 * 60 * 24));
        daysBetweenCompletions.push(diffDays);
      }

      const avgDaysBetween = daysBetweenCompletions.length > 0
        ? daysBetweenCompletions.reduce((a, b) => a + b, 0) / daysBetweenCompletions.length
        : 0;

      return {
        ...stats,
        recentCompletions: recentCompletions || [],
        avgCompletionTime: {
          hour: avgHour,
          minute: avgMinute,
          formatted: `${avgHour % 12 || 12}:${String(avgMinute).padStart(2, '0')} ${avgHour >= 12 ? 'PM' : 'AM'}`
        },
        avgDaysBetweenCompletions: avgDaysBetween.toFixed(1),
      };
    } catch (err) {
      console.error('Error fetching detailed routine stats:', err);
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  // Manually refresh the rolling windows (7-day, 30-day stats)
  const refreshStatWindows = async () => {
    try {
      const { error } = await supabase.rpc('refresh_routine_stats_windows');
      if (error) throw error;
      return true;
    } catch (err) {
      console.error('Error refreshing stat windows:', err);
      return false;
    }
  };

  // Get top performing routines
  const getTopRoutines = async (limit = 5, metric = 'consistency_score_7d') => {
    if (!userId) return [];

    try {
      const { data, error: fetchError } = await supabase
        .from('routine_performance')
        .select('*')
        .eq('user_id', userId)
        .order(metric, { ascending: false })
        .limit(limit);

      if (fetchError) throw fetchError;
      return data || [];
    } catch (err) {
      console.error('Error fetching top routines:', err);
      return [];
    }
  };

  // Get routines that need attention (low consistency)
  const getRoutinesNeedingAttention = async (threshold = 50) => {
    if (!userId) return [];

    try {
      const { data, error: fetchError } = await supabase
        .from('routine_performance')
        .select('*')
        .eq('user_id', userId)
        .lt('consistency_score_7d', threshold)
        .order('consistency_score_7d', { ascending: true });

      if (fetchError) throw fetchError;
      return data || [];
    } catch (err) {
      console.error('Error fetching routines needing attention:', err);
      return [];
    }
  };

  // Calculate overall user routine performance
  const getOverallPerformance = async () => {
    if (!userId) return null;

    try {
      const allStats = await fetchAllRoutineStats();

      if (allStats.length === 0) return null;

      const totalRoutines = allStats.length;
      const avgConsistency7d = allStats.reduce((sum, r) => sum + (r.consistency_score_7d || 0), 0) / totalRoutines;
      const avgConsistency30d = allStats.reduce((sum, r) => sum + (r.consistency_score_30d || 0), 0) / totalRoutines;
      const totalCompletions = allStats.reduce((sum, r) => sum + (r.total_completions || 0), 0);
      const totalXP = allStats.reduce((sum, r) => sum + (r.total_xp_earned || 0), 0);
      const totalScreenTime = allStats.reduce((sum, r) => sum + (r.total_screentime_earned || 0), 0);
      const avgOnTimeRate = allStats.reduce((sum, r) => sum + (r.on_time_percentage || 0), 0) / totalRoutines;
      const longestStreak = Math.max(...allStats.map(r => r.best_streak || 0));
      const activeStreaks = allStats.filter(r => r.current_streak > 0).length;

      return {
        totalRoutines,
        avgConsistency7d: avgConsistency7d.toFixed(1),
        avgConsistency30d: avgConsistency30d.toFixed(1),
        totalCompletions,
        totalXP,
        totalScreenTime,
        avgOnTimeRate: avgOnTimeRate.toFixed(1),
        longestStreak,
        activeStreaks,
      };
    } catch (err) {
      console.error('Error calculating overall performance:', err);
      return null;
    }
  };

  // Auto-fetch stats on mount if routineId is provided
  useEffect(() => {
    if (routineId) {
      fetchRoutineStats(routineId).then(setStats);
    } else if (userId) {
      fetchAllRoutineStats().then(setAllRoutineStats);
    }
  }, [userId, routineId]);

  return {
    // State
    stats,
    allRoutineStats,
    loading,
    error,

    // Functions
    fetchRoutineStats,
    fetchAllRoutineStats,
    getDetailedRoutineStats,
    refreshStatWindows,
    getTopRoutines,
    getRoutinesNeedingAttention,
    getOverallPerformance,
  };
}

// Helper function to format stat displays
export const formatRoutineStats = (stats) => {
  if (!stats) return {};

  return {
    // Consistency
    consistencyBadge: stats.consistency_score_7d >= 80 ? '🔥' : stats.consistency_score_7d >= 50 ? '✅' : '⚠️',
    consistencyText: `${stats.consistency_score_7d}% (7d)`,
    
    // Streak
    streakDisplay: stats.current_streak > 0 ? `🔥 ${stats.current_streak} day${stats.current_streak !== 1 ? 's' : ''}` : '❄️ No streak',
    bestStreakDisplay: `🏆 Best: ${stats.best_streak} day${stats.best_streak !== 1 ? 's' : ''}`,
    
    // On-time performance
    onTimeIcon: stats.on_time_percentage >= 80 ? '⏰' : stats.on_time_percentage >= 50 ? '🕐' : '⏱️',
    onTimeText: `${stats.on_time_percentage}% on time`,
    
    // Completions
    completionsText: `${stats.total_completions} completion${stats.total_completions !== 1 ? 's' : ''}`,
    
    // Rewards
    xpEarned: `${stats.total_xp_earned} XP earned`,
    screenTimeEarned: `${stats.total_screentime_earned}min earned`,
    
    // Timing
    avgTimeText: stats.average_completion_time || 'No data yet',
  };
};

export default useRoutineStats;
