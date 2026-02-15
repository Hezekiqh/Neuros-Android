/**
 * RoutineInteractionService.js
 * 
 * Centralized service for ALL routine interactions including:
 * - Complete routine (regular & repeatable)
 * - Undo/reset completion
 * - Duplicate prevention checks
 * - XP/reward calculations
 * - Activity logging
 * - HP recovery
 * 
 * This eliminates scattered completion logic across:
 * - useAttributesLogic.js
 * - RoutinesView.js  
 * - RoutineRunnerScreen.js
 * - RoutinesContext.js
 */

import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../../Superbase/supabaseClient.js';

// ============================================
// CONSTANTS
// ============================================
const ROUTINE_CONSTANTS = {
  MAX_REPEATABLE_COMPLETIONS: 5,
  MAX_XP_EARNING_ROUTINES: 6,
  DEFAULT_XP_REWARD: 100,        // Premium users: 100 XP per routine
  FREE_USER_XP_REWARD: 50,       // Free users: 50 XP per routine (half)
  REPEATABLE_XP_REWARD: 25,      // Premium repeatable bonus
  FREE_REPEATABLE_XP_REWARD: 12, // Free users get half for repeatable too
  DEFAULT_SCREENTIME_REWARD: 15,
  HP_RESTORE_AMOUNT: 10,
  MAX_HP: 100,
};

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Get the current date in YYYY-MM-DD format (LOCAL timezone)
 */
const getTodayDate = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Format time for display
 */
const formatTimeForDisplay = (isoString) => {
  return new Date(isoString).toLocaleTimeString();
};

// ============================================
// VALIDATION FUNCTIONS
// ============================================

/**
 * Check if a routine can be completed
 * Returns: { canComplete: boolean, reason?: string, completionCount?: number }
 */
export const validateRoutineCompletion = async (userId, routineId, isRepeatable = false) => {
  const today = getTodayDate();
  console.log('🟣 [VALIDATE] Checking completion for routineId:', routineId);
  console.log('🟣 [VALIDATE] isRepeatable:', isRepeatable);
  console.log('🟣 [VALIDATE] today:', today);
  
  try {
    const { data: completions, error } = await supabase
      .from('routine_instances')
      .select('id, completed_at')
      .eq('user_id', userId)
      .eq('routine_id', routineId)
      .eq('date', today)
      .eq('status', 'completed');

    if (error) {
      console.error('❌ [VALIDATE] Error checking completions:', error);
      return { canComplete: true, completionCount: 0 }; // Allow on error
    }

    const completionCount = completions?.length || 0;
    console.log('🟣 [VALIDATE] completionCount:', completionCount);

    if (isRepeatable) {
      console.log('🟣 [VALIDATE] MAX_REPEATABLE_COMPLETIONS:', ROUTINE_CONSTANTS.MAX_REPEATABLE_COMPLETIONS);
      if (completionCount >= ROUTINE_CONSTANTS.MAX_REPEATABLE_COMPLETIONS) {
        console.log('🟣 [VALIDATE] Max reps reached!');
        return {
          canComplete: false,
          reason: 'max_reps_reached',
          completionCount,
          maxReps: ROUTINE_CONSTANTS.MAX_REPEATABLE_COMPLETIONS,
        };
      }
      console.log('🟣 [VALIDATE] Repeatable routine CAN be completed');
      return { canComplete: true, completionCount };
    } else {
      if (completionCount > 0) {
        console.log('🟣 [VALIDATE] Non-repeatable already completed');
        return {
          canComplete: false,
          reason: 'already_completed',
          completionCount,
          completedAt: completions[0].completed_at,
        };
      }
      console.log('🟣 [VALIDATE] Non-repeatable CAN be completed');
      return { canComplete: true, completionCount: 0 };
    }
  } catch (error) {
    console.error('❌ [VALIDATE] Exception:', error);
    return { canComplete: true, completionCount: 0 };
  }
};

/**
 * Check if user can still earn XP from routines today
 * Checks both:
 * 1. Number of unique routines completed (max 6 can earn XP)
 * 2. Total daily XP earned (Free: 500 max, Premium: 1000 max)
 */
export const checkXPEligibility = async (userId, isPremium = false) => {
  const today = getTodayDate();
  
  // Daily XP limits
  const FREE_DAILY_XP = 500;
  const PREMIUM_DAILY_XP = 1000;
  const dailyXPLimit = isPremium ? PREMIUM_DAILY_XP : FREE_DAILY_XP;
  
  try {
    // Check 1: Count unique routines completed today
    const { data: completions, error } = await supabase
      .from('routine_instances')
      .select('routine_id')
      .eq('user_id', userId)
      .eq('date', today)
      .eq('status', 'completed');

    if (error) {
      console.error('❌ [XP CHECK] Error:', error);
      return { canEarnXP: true, uniqueRoutinesCompleted: 0, dailyXPEarned: 0 };
    }

    const uniqueRoutineIds = new Set(completions?.map(c => c.routine_id) || []);
    const uniqueCount = uniqueRoutineIds.size;
    
    // Check 2: Sum total XP earned today from activity_log
    const { data: activityData, error: activityError } = await supabase
      .from('activity_log')
      .select('xp_earned')
      .eq('user_id', userId)
      .eq('completion_date', today);
    
    if (activityError) {
      console.error('❌ [XP CHECK] Activity log error:', activityError);
    }
    
    const dailyXPEarned = (activityData || []).reduce((sum, log) => sum + (log.xp_earned || 0), 0);
    
    // Can earn XP if:
    // 1. Haven't completed more than MAX_XP_EARNING_ROUTINES unique routines AND
    // 2. Haven't exceeded daily XP limit
    const underRoutineLimit = uniqueCount <= ROUTINE_CONSTANTS.MAX_XP_EARNING_ROUTINES;
    const underXPLimit = dailyXPEarned < dailyXPLimit;
    
    console.log(`📊 [XP CHECK] Unique routines: ${uniqueCount}/${ROUTINE_CONSTANTS.MAX_XP_EARNING_ROUTINES}, Daily XP: ${dailyXPEarned}/${dailyXPLimit}`);
    
    return {
      canEarnXP: underRoutineLimit && underXPLimit,
      uniqueRoutinesCompleted: uniqueCount,
      limit: ROUTINE_CONSTANTS.MAX_XP_EARNING_ROUTINES,
      dailyXPEarned,
      dailyXPLimit,
      remainingXP: Math.max(0, dailyXPLimit - dailyXPEarned),
    };
  } catch (error) {
    console.error('❌ [XP CHECK] Exception:', error);
    return { canEarnXP: true, uniqueRoutinesCompleted: 0, dailyXPEarned: 0 };
  }
};

// ============================================
// DATABASE OPERATIONS
// ============================================

/**
 * Mark a routine as completed in the database
 */
export const persistRoutineCompletion = async (userId, routineId, isRepeatable = false) => {
  const now = new Date();
  const today = getTodayDate();
  
  
  try {
    // Get routine details to check end_time for late calculation
    const { data: routineData, error: routineError } = await supabase
      .from('routines')
      .select('end_time')
      .eq('id', routineId)
      .single();
    
    if (routineError) {
      console.error('❌ [PERSIST] Failed to fetch routine:', routineError);
    }
    
    // Calculate if completion is late
    let isLate = false;
    if (routineData?.end_time) {
      const completedHours = now.getHours();
      const completedMinutes = now.getMinutes();
      const completedTotalMinutes = completedHours * 60 + completedMinutes;
      
      const [endHours, endMinutes] = routineData.end_time.split(':').map(Number);
      const endTotalMinutes = endHours * 60 + endMinutes;
      
      isLate = completedTotalMinutes > endTotalMinutes;
    }
    
    if (isRepeatable) {
      // For repeatable: always INSERT a new row
      const { data, error } = await supabase
        .from('routine_instances')
        .insert({
          user_id: userId,
          routine_id: routineId,
          date: today,
          status: 'completed',
          completed_at: now.toISOString(),
          late: isLate,
        })
        .select();

      if (error) {
        console.error('❌ [PERSIST] Insert error:', error);
        throw error;
      }
      
      return { success: true, data };
    } else {
      // For non-repeatable: UPDATE existing or INSERT new
      const { data: updateData, error: updateError } = await supabase
        .from('routine_instances')
        .update({
          status: 'completed',
          completed_at: now.toISOString(),
          late: isLate,
        })
        .eq('user_id', userId)
        .eq('routine_id', routineId)
        .eq('date', today)
        .select();

      if (updateError) {
        console.error('❌ [PERSIST] Update error:', updateError);
      }

      if (!updateData || updateData.length === 0) {
        const { data: insertData, error: insertError } = await supabase
          .from('routine_instances')
          .insert({
            user_id: userId,
            routine_id: routineId,
            date: today,
            status: 'completed',
            completed_at: now.toISOString(),
            late: isLate,
          })
          .select();

        if (insertError) {
          if (insertError.code === '23505') {
            console.warn('⚠️ [PERSIST] Race condition - row exists');
            return { success: true, data: null };
          }
          throw insertError;
        }
        
        return { success: true, data: insertData };
      }
      
      return { success: true, data: updateData };
    }
    
    // ============================================
    // UPDATE ROUTINE STREAK
    // ============================================
    // Fetch current routine streak data
    const { data: currentRoutine, error: fetchError } = await supabase
      .from('routines')
      .select('routine_streak, last_streak_reset_at')
      .eq('id', routineId)
      .single();
    
    if (fetchError) {
      console.warn('⚠️ [STREAK] Failed to fetch current routine streak:', fetchError);
    } else {
      const currentStreak = currentRoutine?.routine_streak || 0;
      const lastResetDate = currentRoutine?.last_streak_reset_at 
        ? new Date(currentRoutine.last_streak_reset_at).toISOString().split('T')[0]
        : null;
      
      // Calculate new streak
      let newStreak = currentStreak;
      
      // If this is the first completion or the streak has been reset, start new streak
      if (currentStreak === 0) {
        newStreak = 1;
      } 
      // If last completion was yesterday, increment streak
      else if (lastResetDate !== today) {
        const lastResetDateObj = new Date(lastResetDate);
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = yesterday.toISOString().split('T')[0];
        
        if (lastResetDate === yesterdayStr) {
          // Consecutive day, increment
          newStreak = Math.ceil(currentStreak) + 1;
        } else {
          // Gap in streak, reset to 1
          newStreak = 1;
        }
      } else {
      }
      
      // Update routine with new streak
      const { error: updateStreakError } = await supabase
        .from('routines')
        .update({
          routine_streak: newStreak,
          last_streak_reset_at: now.toISOString(),
        })
        .eq('id', routineId);
      
      if (updateStreakError) {
        console.warn('⚠️ [STREAK] Failed to update streak:', updateStreakError);
      } else {
      }
    }
    
  } catch (error) {
    console.error('❌ [PERSIST] Exception:', error);
    return { success: false, error };
  }
};

/**
 * Log completion to activity_log for stats tracking
 */
export const logCompletionActivity = async (userId, routine, xpEarned, metadata = {}) => {
  const now = new Date();
  const today = getTodayDate();
  
  
  try {
    const { error } = await supabase.from('activity_log').insert({
      user_id: userId,
      activity_type_id: 'routine',
      reference_id: routine.id,
      title: routine.name,
      description: `Completed routine: ${routine.name}`,
      xp_earned: xpEarned,
      completed_at: now.toISOString(),
      completion_date: today,
      location: routine.location || 'home',
      metadata: {
        routine_type: routine.type,
        is_repeatable: routine.is_repeatable,
        ...metadata,
      },
    });

    if (error) {
      console.error('❌ [LOG] Error:', error);
      return { success: false, error };
    }

    return { success: true };
  } catch (error) {
    console.error('❌ [LOG] Exception:', error);
    return { success: false, error };
  }
};

/**
 * Restore HP after routine completion
 */
export const restoreHP = async (userId, amount = ROUTINE_CONSTANTS.HP_RESTORE_AMOUNT) => {
  
  try {
    const { data: profile, error: fetchError } = await supabase
      .from('profiles')
      .select('current_hp')
      .eq('id', userId)
      .single();

    if (fetchError) throw fetchError;

    const currentHP = profile?.current_hp || 0;
    const newHP = Math.min(ROUTINE_CONSTANTS.MAX_HP, currentHP + amount);

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ current_hp: newHP })
      .eq('id', userId);

    if (updateError) throw updateError;

    return { success: true, hpRecovered: amount, newHP };
  } catch (error) {
    console.error('❌ [HP] Error:', error);
    return { success: false, hpRecovered: 0, error };
  }
};

/**
 * Undo/reset a routine completion for today (FULL undo - removes XP too)
 */
export const undoRoutineCompletion = async (userId, routineId) => {
  const today = getTodayDate();
  
  
  try {
    // Delete all routine_instances for today
    const { error: instanceError } = await supabase
      .from('routine_instances')
      .delete()
      .eq('user_id', userId)
      .eq('routine_id', routineId)
      .eq('date', today);

    if (instanceError) {
      console.error('❌ [UNDO] Instance delete error:', instanceError);
      throw instanceError;
    }

    // Delete activity_log entries for today
    const { error: logError } = await supabase
      .from('activity_log')
      .delete()
      .eq('user_id', userId)
      .eq('reference_id', routineId)
      .eq('completion_date', today)
      .eq('activity_type_id', 'routine');

    if (logError) {
      console.error('⚠️ [UNDO] Activity log delete error:', logError);
      // Non-critical, continue
    } else {
    }

    // Clear completedTaskIndices from AsyncStorage
    try {
      const stored = await AsyncStorage.getItem('completedTaskIndices');
      if (stored) {
        const indices = JSON.parse(stored);
        if (indices[routineId]) {
          delete indices[routineId];
          await AsyncStorage.setItem('completedTaskIndices', JSON.stringify(indices));
        }
      }
    } catch (storageError) {
      console.warn('⚠️ [UNDO] AsyncStorage error:', storageError);
    }

    return { success: true };
  } catch (error) {
    console.error('❌ [UNDO] Exception:', error);
    return { success: false, error };
  }
};

/**
 * Reset a routine completion for today (SOFT reset - keeps XP earned)
 * Use this when you want to allow re-doing a routine without losing progress
 */
export const resetRoutineKeepXP = async (userId, routineId) => {
  const today = getTodayDate();
  
  
  try {
    // First, check what exists before resetting
    const { data: existingData, error: checkError } = await supabase
      .from('routine_instances')
      .select('*')
      .eq('user_id', userId)
      .eq('routine_id', routineId)
      .eq('date', today)
      .eq('status', 'completed');
    
    if (checkError) {
      console.error('❌ [RESET] Check error:', checkError);
    } else {
    }
    
    if (!existingData || existingData.length === 0) {
      return { success: true, message: 'No completions to reset' };
    }
    
    // Reset completion columns: set status to 'pending', clear completed_at
    // This keeps the instance row but marks it as incomplete
    const { data: updatedData, error: instanceError } = await supabase
      .from('routine_instances')
      .update({
        status: 'pending',
        completed_at: null
      })
      .eq('user_id', userId)
      .eq('routine_id', routineId)
      .eq('date', today)
      .eq('status', 'completed')
      .select();

    if (instanceError) {
      console.error('❌ [RESET] Instance update error:', instanceError);
      throw instanceError;
    }

    // Clear completedTaskIndices from AsyncStorage
    try {
      const stored = await AsyncStorage.getItem('completedTaskIndices');
      if (stored) {
        const indices = JSON.parse(stored);
        if (indices[routineId]) {
          delete indices[routineId];
          await AsyncStorage.setItem('completedTaskIndices', JSON.stringify(indices));
        }
      }
    } catch (storageError) {
      console.warn('⚠️ [RESET] AsyncStorage error:', storageError);
    }

    return { success: true, xpPreserved: true };
  } catch (error) {
    console.error('❌ [RESET] Exception:', error);
    return { success: false, error };
  }
};

// ============================================
// UI BUTTON ACTIONS (with confirmation dialogs)
// ============================================

/**
 * Show Reset Routine confirmation and execute (keeps XP)
 * @param {string} userId - User ID
 * @param {string} routineId - Routine ID
 * @param {string} routineName - Routine name for display
 * @param {Function} onSuccess - Callback after successful reset
 */
export const showResetRoutineConfirm = (userId, routineId, routineName, onSuccess) => {
  Alert.alert(
    'Reset Routine',
    `Reset "${routineName}" to incomplete?\n\nYour XP will be preserved.`,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: async () => {
          const result = await resetRoutineKeepXP(userId, routineId);
          if (result.success) {
            Alert.alert('Reset Complete', `"${routineName}" has been reset. XP preserved!`);
            if (onSuccess) onSuccess();
          } else {
            Alert.alert('Error', 'Failed to reset routine. Please try again.');
          }
        },
      },
    ]
  );
};

/**
 * Show Full Undo confirmation and execute (removes XP too)
 * @param {string} userId - User ID
 * @param {string} routineId - Routine ID
 * @param {string} routineName - Routine name for display
 * @param {Function} onSuccess - Callback after successful undo
 */
export const showUndoRoutineConfirm = (userId, routineId, routineName, onSuccess) => {
  Alert.alert(
    'Undo Completion',
    `Completely undo "${routineName}"?\n\n⚠️ This will also remove any XP and rewards earned.`,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Undo',
        style: 'destructive',
        onPress: async () => {
          const result = await undoRoutineCompletion(userId, routineId);
          if (result.success) {
            Alert.alert('Undo Complete', `"${routineName}" completion has been fully undone.`);
            if (onSuccess) onSuccess();
          } else {
            Alert.alert('Error', 'Failed to undo routine. Please try again.');
          }
        },
      },
    ]
  );
};

/**
 * Get routine option buttons config for a given routine
 * Use this to render action buttons in the UI
 * 
 * @param {Object} routine - Routine object with id, name, isCompleted
 * @param {string} userId - User ID
 * @param {Function} onRefresh - Callback to refresh data after action
 * @returns {Array} Array of button configs
 */
export const getRoutineOptionButtons = (routine, userId, onRefresh) => {
  const buttons = [];
  
  if (routine.isCompleted) {
    // Reset button (keeps XP)
    buttons.push({
      key: 'reset',
      label: 'Reset Routine',
      icon: '🔄',
      style: 'warning',
      onPress: () => showResetRoutineConfirm(userId, routine.id, routine.name, onRefresh),
    });
    
    // Full undo button (removes XP)
    buttons.push({
      key: 'undo',
      label: 'Full Undo (Remove XP)',
      icon: '⏪',
      style: 'destructive',
      onPress: () => showUndoRoutineConfirm(userId, routine.id, routine.name, onRefresh),
    });
  }
  
  return buttons;
};

// ============================================
// REWARD CALCULATIONS
// ============================================

/**
 * Check if user has reset their routine stats today (blocks XP earning)
 */
export const hasResetStatsToday = async (userId) => {
  try {
    const today = getTodayDate();
    const resetKey = `routine_stats_reset_${userId}_${today}`;
    const hasReset = await AsyncStorage.getItem(resetKey);
    return hasReset === 'true';
  } catch (error) {
    console.log('⚠️ Error checking stats reset:', error);
    return false;
  }
};

/**
 * Mark that user has reset their routine stats today
 */
export const markStatsResetToday = async (userId) => {
  try {
    const today = getTodayDate();
    const resetKey = `routine_stats_reset_${userId}_${today}`;
    await AsyncStorage.setItem(resetKey, 'true');
    console.log('📝 Marked stats reset for today - user cannot earn XP');
  } catch (error) {
    console.log('⚠️ Error marking stats reset:', error);
  }
};

/**
 * Calculate XP reward for a routine
 * @param {Object} routine - The routine object
 * @param {boolean} canEarnXP - Whether user can earn XP (under daily limit)
 * @param {boolean} isPremium - Whether user is premium (gets 100 XP vs 50 XP)
 * @param {boolean} hasResetStats - Whether user reset stats today (blocks XP)
 */
export const calculateXPReward = (routine, canEarnXP = true, isPremium = false, hasResetStats = false) => {
  // No XP if user reset their stats today
  if (hasResetStats) {
    console.log('⚠️ User reset stats today - no XP earned');
    return 0;
  }
  
  if (!canEarnXP) return 0;
  
  if (routine.is_repeatable) {
    return isPremium ? ROUTINE_CONSTANTS.REPEATABLE_XP_REWARD : ROUTINE_CONSTANTS.FREE_REPEATABLE_XP_REWARD;
  }
  
  // ✅ XP Rewards: Premium = 100 XP, Free = 50 XP (using constants)
  return isPremium ? ROUTINE_CONSTANTS.DEFAULT_XP_REWARD : ROUTINE_CONSTANTS.FREE_USER_XP_REWARD;
};

/**
 * Get screen time reward value from AsyncStorage or routine
 */
export const getScreenTimeReward = async (routine) => {
  const storedReward = await AsyncStorage.getItem('routineReward');
  return parseInt(storedReward) || routine.screen_time_reward || ROUTINE_CONSTANTS.DEFAULT_SCREENTIME_REWARD;
};

/**
 * Get current game mode from AsyncStorage
 */
export const getGameMode = async () => {
  return await AsyncStorage.getItem('gameMode') || 'screentime';
};

// ============================================
// MAIN COMPLETION HANDLER
// ============================================

/**
 * Complete a routine - the main entry point
 * 
 * @param {Object} options
 * @param {string} options.userId - User ID
 * @param {string} options.routineId - Routine ID
 * @param {Object} options.routine - Optional: routine object (will be fetched if not provided)
 * @param {boolean} options.isPremium - Whether user is premium (affects XP amount)
 * @param {Function} options.updateXP - XP update function
 * @param {Function} options.awardScreenTime - Screen time award function
 * @param {Function} options.awardScreenTimeWithUnblockPrompt - Optional: screen time award with unblock prompt
 * @param {Function} options.showCompletionRewardModal - Optional: modal display function
 * @param {Function} options.onUnblockSuccess - Optional: callback after successful unblock (e.g., navigation)
 * @param {Object} options.metadata - Optional: additional metadata for logging
 * 
 * @returns {Object} Result object with success status and rewards
 */
export const completeRoutine = async ({
  userId,
  routineId,
  routine = null,
  isPremium = false,
  updateXP,
  awardScreenTime,
  awardScreenTimeWithUnblockPrompt, // 🆕 Optional: will use this if provided
  showCompletionRewardModal,
  onUnblockSuccess, // 🆕 Optional: navigation callback after unblock
  metadata = {},
}) => {
  console.log('🟣 [RoutineInteractionService] completeRoutine called');
  console.log('🟣 [RoutineInteractionService] userId:', userId);
  console.log('🟣 [RoutineInteractionService] routineId:', routineId);
  console.log('🟣 [RoutineInteractionService] isPremium:', isPremium);
  
  if (!userId) {
    console.error('❌ [COMPLETE] No userId provided');
    return { success: false, error: 'No user ID' };
  }


  try {
    // Step 1: Fetch routine if not provided
    let routineData = routine;
    if (!routineData) {
      const { data, error } = await supabase
        .from('routines')
        .select('id, name, xp_reward, screen_time_reward, type, location, has_time_window, window_start_time, window_end_time, is_repeatable')
        .eq('id', routineId)
        .eq('user_id', userId)
        .single();

      if (error || !data) {
        console.error('❌ [COMPLETE] Routine not found:', error);
        return { success: false, error: 'Routine not found' };
      }
      routineData = data;
    }

    console.log('🟣 [COMPLETE] Routine data:', routineData.name, 'is_repeatable:', routineData.is_repeatable);

    // Step 2: Validate completion
    const validation = await validateRoutineCompletion(userId, routineId, routineData.is_repeatable);
    console.log('🟣 [COMPLETE] Validation result:', JSON.stringify(validation));

    if (!validation.canComplete) {
      console.warn('⚠️ [COMPLETE] Cannot complete:', validation.reason);

      if (validation.reason === 'already_completed') {
        if (showCompletionRewardModal) {
          showCompletionRewardModal({
            gameMode: 'already_completed',
            taskType: 'routine',
            taskName: routineData.name,
            completedAt: validation.completedAt,
            alreadyCompleted: true,
          });
        } else {
          Alert.alert(
            'Already Completed',
            `You've already completed "${routineData.name}" today at ${formatTimeForDisplay(validation.completedAt)}. Come back tomorrow!`,
            [{ text: 'OK' }]
          );
        }
        return { success: true, alreadyCompleted: true, error: 'Already completed today' };
      }

      if (validation.reason === 'max_reps_reached') {
        if (showCompletionRewardModal) {
          showCompletionRewardModal({
            gameMode: 'max_reps_reached',
            taskType: 'routine',
            taskName: routineData.name,
            completionCount: validation.completionCount,
            maxReps: validation.maxReps,
          });
        } else {
          Alert.alert(
            'Max Completions Reached',
            `You've completed "${routineData.name}" ${validation.maxReps} times today. Come back tomorrow!`,
            [{ text: 'OK' }]
          );
        }
        return { success: true, maxRepsReached: true, error: 'Max reps reached' };
      }
    }

    // Step 3: Persist completion to database IMMEDIATELY
    const persistResult = await persistRoutineCompletion(userId, routineId, routineData.is_repeatable);
    if (!persistResult.success) {
      console.error('❌ [COMPLETE] Failed to persist completion');
      return { success: false, error: 'Failed to save completion' };
    }

    // NOTE: We do NOT call loadAllData here anymore - the caller (RoutinesView) 
    // handles refreshing the UI after completion to avoid race conditions.

    // Step 4: Check XP eligibility (pass isPremium for correct daily limit)
    const xpEligibility = await checkXPEligibility(userId, isPremium);
    
    // Step 4b: Check if user reset stats today (blocks XP earning)
    const statsResetToday = await hasResetStatsToday(userId);
    if (statsResetToday) {
      console.log('⚠️ [COMPLETE] User reset stats today - no XP will be earned');
    }

    // Step 5: Calculate rewards (with premium status and stats reset check)
    const xpToAward = calculateXPReward(routineData, xpEligibility.canEarnXP, isPremium, statsResetToday);
    const screenTimeReward = await getScreenTimeReward(routineData);


    // Step 6: Log to activity_log
    if (xpToAward > 0 || screenTimeReward > 0) {
      await logCompletionActivity(userId, routineData, xpToAward, metadata);
    }

    // Step 7: Restore HP
    const hpResult = await restoreHP(userId);

    // Step 8: Award XP and rewards based on ACTIVE game modes
    let rewardResult = { minutesAwarded: 0, rewards: null };
    const actualXpAwarded = xpEligibility.canEarnXP ? xpToAward : 0;
    let leveledUp = false;

    // Award XP only if eligible (under daily limit)
    if (xpEligibility.canEarnXP && xpToAward > 0) {
      if (updateXP) {
        const xpResult = await updateXP(xpToAward);
        leveledUp = xpResult?.leveledUp || false;
        if (leveledUp) {
          console.log('🎉 [COMPLETE] Level up detected from routine completion!');
        }
      }
    } else if (!xpEligibility.canEarnXP) {
      console.log('⚠️ [COMPLETE] Daily XP limit reached - routine will complete but no XP awarded');
    }

    // 🆕 ALWAYS award screen time regardless of XP eligibility
    // The routine was completed, so user deserves their screen time reward
    const awardFn = awardScreenTimeWithUnblockPrompt || awardScreenTime;
    if (awardFn) {
      // Award screen time + prompt to unblock if blocking is active
      // Pass actualXpAwarded so the popup shows XP earned (or 0 if max reached)
      // Pass onUnblockSuccess callback for navigation after successful unblock
      rewardResult = await awardFn(null, routineData.name, 'routine', actualXpAwarded, onUnblockSuccess);
    }

    console.log('✅ [COMPLETE] Routine completed successfully');
    console.log('✅ [COMPLETE] XP eligible:', xpEligibility.canEarnXP, 'XP awarded:', actualXpAwarded, 'Leveled up:', leveledUp);

    return {
      success: true,
      xpEarned: actualXpAwarded,
      xpLimitReached: !xpEligibility.canEarnXP, // 🆕 Flag to show user XP limit was hit
      leveledUp, // 🆕 Flag to indicate if user leveled up from this completion
      rewards: rewardResult?.rewards, // Return all rewards
      minutesAwarded: rewardResult?.minutesAwarded || 0,
      hpRecovered: hpResult.hpRecovered,
      completionCount: (validation.completionCount || 0) + 1,
      isFirstCompletion: validation.completionCount === 0,
      alreadyCompleted: false,
    };

  } catch (error) {
    console.error('❌ [COMPLETE] Fatal error:', error);
    Alert.alert('Error', 'Failed to complete routine: ' + (error.message || 'Unknown error'));
    return { success: false, error: error.message || 'Unknown error' };
  }
};

// ============================================
// FOCUSED COMPLETION HANDLER (for RoutineRunnerScreen)
// ============================================

/**
 * Complete a routine from focused/runner mode with task tracking
 * 
 * @param {Object} options - Same as completeRoutine plus:
 * @param {Array} options.completedTasks - Array of completed task objects
 * @param {Array} options.taskDurations - Array of task duration objects
 * @param {number} options.totalFocusSeconds - Total focus time in seconds
 * @param {Function} options.awardScreenTimeWithUnblockPrompt - Optional: award with unblock prompt
 * @param {Function} options.onUnblockSuccess - Optional: callback after successful unblock (e.g., navigation)
 */
export const completeFocusedRoutine = async ({
  userId,
  routineId,
  routine,
  completedTasks = [],
  taskDurations = [],
  totalFocusSeconds = 0,
  isPremium = false, // 🆕 Premium status for XP limit calculation
  updateXP,
  awardScreenTime,
  awardScreenTimeWithUnblockPrompt, // 🆕 Optional unblock prompt function
  onUnblockSuccess, // 🆕 Navigation callback after unblock
  onComplete,
}) => {
  if (!userId) {
    console.error('❌ [FOCUSED] No userId provided');
    return { success: false, error: 'No user ID' };
  }


  try {
    const now = new Date();
    const today = getTodayDate();
    // ✅ XP Rewards: Premium = 100 XP, Free = 50 XP
    const xpReward = isPremium ? ROUTINE_CONSTANTS.DEFAULT_XP_REWARD : ROUTINE_CONSTANTS.FREE_USER_XP_REWARD;
    const screenTimeReward = routine.screen_time_reward || 0;

    // Calculate on-time/late status
    let windowStatus = 'no_window';
    let isOnTime = false;
    let isLate = false;

    if (routine.has_time_window && routine.window_start_time && routine.window_end_time) {
      const completionTime = now.toTimeString().slice(0, 8);
      if (completionTime >= routine.window_start_time && completionTime <= routine.window_end_time) {
        isOnTime = true;
        windowStatus = 'on_time';
      } else {
        isLate = true;
        windowStatus = 'late';
      }
    }

    // Enrich completed tasks with duration
    const enrichedTasks = completedTasks.map(t => {
      const dur = taskDurations.find(d => d.index === t.index)?.durationSeconds || 0;
      return { ...t, durationSeconds: dur };
    });

    // Log to activity_log with focus metadata
    const { error: logError } = await supabase.from('activity_log').insert({
      user_id: userId,
      activity_type_id: 'routine',
      reference_id: routineId,
      title: routine.name,
      xp_earned: xpReward,
      completed_at: now.toISOString(),
      completion_date: today,
      metadata: {
        tasks_completed: enrichedTasks,
        focus_duration: totalFocusSeconds,
        focus_duration_minutes: Math.round(totalFocusSeconds / 60),
        screentime_awarded: screenTimeReward,
        routine_type: routine.type,
        completed_focused: true,
        on_time: isOnTime,
        late: isLate,
        window_status: windowStatus,
        completion_time: now.toTimeString().slice(0, 8),
        has_time_window: routine.has_time_window || false,
        window_start: routine.window_start_time,
        window_end: routine.window_end_time,
      },
    });

    if (logError) {
      console.error('❌ [FOCUSED] Activity log error:', logError);
      throw logError;
    }

    // Persist to routine_instances
    await persistRoutineCompletion(userId, routineId, routine.is_repeatable);

    // Check XP eligibility before awarding (pass isPremium for correct daily limit)
    const xpEligibility = await checkXPEligibility(userId, isPremium);
    const actualXpAwarded = xpEligibility.canEarnXP ? xpReward : 0;

    // Award XP only if eligible (under daily limit)
    if (xpEligibility.canEarnXP && updateXP) {
      await updateXP(xpReward);
    } else if (!xpEligibility.canEarnXP) {
      console.log('⚠️ [FOCUSED] Daily XP limit reached - routine completed but no XP awarded');
    }

    // 🆕 ALWAYS award screen time regardless of XP eligibility
    const awardFn = awardScreenTimeWithUnblockPrompt || awardScreenTime;
    if (awardFn && screenTimeReward > 0) {
      // Pass actualXpAwarded so the popup shows XP earned (or 0 if max reached)
      // Pass onUnblockSuccess callback for navigation after successful unblock
      await awardFn(screenTimeReward, routine.name, 'routine', actualXpAwarded, onUnblockSuccess);
    }

    // Call parent callback if provided
    if (onComplete && typeof onComplete === 'function') {
      await onComplete(routineId);
    }


    return {
      success: true,
      xpEarned: actualXpAwarded,
      xpLimitReached: !xpEligibility.canEarnXP,
      screenTimeAwarded: screenTimeReward,
      totalFocusSeconds,
      windowStatus,
    };

  } catch (error) {
    console.error('❌ [FOCUSED] Fatal error:', error);
    return { success: false, error: error.message || 'Unknown error' };
  }
};

// ============================================
// UTILITY EXPORTS
// ============================================

export const RoutineInteractionService = {
  // Validation
  validateRoutineCompletion,
  checkXPEligibility,
  hasResetStatsToday,
  markStatsResetToday,
  
  // Database
  persistRoutineCompletion,
  logCompletionActivity,
  restoreHP,
  undoRoutineCompletion,
  resetRoutineKeepXP,
  
  // UI Button Actions
  showResetRoutineConfirm,
  showUndoRoutineConfirm,
  getRoutineOptionButtons,
  
  // Calculations
  calculateXPReward,
  getScreenTimeReward,
  getGameMode,
  
  // Main handlers
  completeRoutine,
  completeFocusedRoutine,
  
  // Constants
  CONSTANTS: ROUTINE_CONSTANTS,
};

export default RoutineInteractionService;
