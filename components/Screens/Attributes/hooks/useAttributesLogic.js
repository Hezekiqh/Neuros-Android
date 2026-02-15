// useAttributesLogic.js - All business logic and data management hooks
import React from 'react';
import { useState, useEffect } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../../Superbase/supabaseClient.js';
import { 
  completeRoutine as completeRoutineService,
  undoRoutineCompletion,
  resetRoutineKeepXP,
} from '../services/RoutineInteractionService.js';

// ============================================
// CONSTANTS (Unchanged)
// ============================================
export const LOCATIONS = [
  { id: 'all', name: 'ALL', icon: 'globe' },
  { id: 'home', name: 'HOME', icon: 'home' },
  { id: 'work', name: 'WORK', icon: 'briefcase' },
  { id: 'school', name: 'SCHOOL', icon: 'school' },
  { id: 'gym', name: 'GYM', icon: 'dumbbell' },
  { id: 'other', name: 'OTHER', icon: 'ellipsis-h' },
];

export const GAMEPLAN_MODES = [
  { id: 'combo', name: 'COMBO', desc: 'Priority + Deadline' },
  { id: 'priority', name: 'PRIORITY', desc: 'Urgency First' },
  { id: 'deadline', name: 'DEADLINE', desc: 'Due Date First' },
  { id: 'manual', name: 'MANUAL', desc: 'Your Order' },
  { id: 'pastdue', name: 'PAST DUE', desc: 'Overdue Items' },
];

export const XP_LIMITS = {
  FREE_DAILY_XP: 500,      // Free users: 500 XP cap per day
  PREMIUM_DAILY_XP: 1000,  // Premium users: 1000 XP cap per day (2x)
  ROUTINES_PER_DAY: 10,    // Max 10 routines on screen, first 6 earn XP (unlimited completions allowed)
  ACTIONS_PER_DAY: 6,      // Only 6 objectives can earn XP per day (matches routine limit)
  // XP Per Completion:
  // Free: Routines = 50 XP, Objectives = 50 XP
  // Premium: Routines = 100 XP, Objectives = 100 XP (2x)
};

// ============================================
// HOOK 1: DATA MANAGEMENT
// ============================================
export function useAttributesData(userId) {
  const [routines, setRoutines] = useState([]);
  const [actions, setActions] = useState([]);
  const [pastDueActions, setPastDueActions] = useState([]);
  const [availableAttributes, setAvailableAttributes] = useState([]);
  const [completedRoutines, setCompletedRoutines] = useState([]);
  const [cardVaultRank, setCardVaultRank] = useState(0);
  const [loginStreak, setLoginStreak] = useState(0);
  const [dopamineSchedules, setDopamineSchedules] = useState([]);

  const loadRoutines = async () => {
    if (!userId) return;
    
    try {
      const { data, error } = await supabase
        .from('routines')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true)
        .neq('type', 'distraction')
        .order('created_at', { ascending: false });
      
      if (error) {
        console.error('❌ [LOAD-ROUTINES] Supabase error:', error);
        throw error;
      }
      
      const mappedRoutines = (data || []).map(routine => ({
        ...routine,
        active_days: routine.active_days || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']
      }));
      
      setRoutines(mappedRoutines);
      
      // 🔥 CRITICAL FIX: Also reload completed routines to update UI
      await loadCompletedRoutines();
    } catch (error) {
      console.error('❌ [LOAD-ROUTINES] Error loading routines:', error.message);
      Alert.alert('Error', 'Failed to load routines: ' + error.message);
    }
  };

  // 🔄 Reset hidden routines at midnight (12 AM daily fallback)
  const resetHiddenRoutinesAtMidnight = async () => {
    if (!userId) return;
    
    try {
      // Get today's date string for tracking
      const today = new Date();
      const todayStr = today.toISOString().split('T')[0]; // YYYY-MM-DD
      
      // Check if we already reset hidden routines today
      const lastResetDate = await AsyncStorage.getItem(`hiddenRoutinesResetDate_${userId}`);
      
      if (lastResetDate === todayStr) {
        // Already reset today, skip
        console.log('🔄 [HIDDEN-RESET] Already reset hidden routines today');
        return;
      }
      
      console.log('🔄 [HIDDEN-RESET] Resetting all hidden routines at midnight...');
      
      // Reset all hidden routines to visible
      const { data, error } = await supabase
        .from('routines')
        .update({ is_hidden: false })
        .eq('user_id', userId)
        .eq('is_hidden', true)
        .eq('is_active', true);
      
      if (error) {
        console.error('❌ [HIDDEN-RESET] Error resetting hidden routines:', error);
        return;
      }
      
      // Store today's date as last reset date
      await AsyncStorage.setItem(`hiddenRoutinesResetDate_${userId}`, todayStr);
      
      console.log('✅ [HIDDEN-RESET] All hidden routines have been reset to visible');
    } catch (error) {
      console.error('❌ [HIDDEN-RESET] Error in resetHiddenRoutinesAtMidnight:', error);
    }
  };

  // 🔓 Unhide routines whose end_time has passed (called periodically)
  const unhideExpiredRoutines = async () => {
    if (!userId) return;
    
    try {
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      
      // Get all hidden routines for this user
      const { data: hiddenRoutines, error: fetchError } = await supabase
        .from('routines')
        .select('id, end_time')
        .eq('user_id', userId)
        .eq('is_hidden', true)
        .eq('is_active', true);
      
      if (fetchError) {
        console.error('❌ [UNHIDE-EXPIRED] Error fetching hidden routines:', fetchError);
        return;
      }
      
      if (!hiddenRoutines || hiddenRoutines.length === 0) {
        return; // No hidden routines
      }
      
      // Find routines whose end_time has passed
      const routinesToUnhide = hiddenRoutines.filter(routine => {
        if (!routine.end_time) return false;
        const [endHour, endMin] = routine.end_time.split(':').map(Number);
        const endMinutes = endHour * 60 + endMin;
        return currentMinutes > endMinutes; // Current time is past end_time
      });
      
      if (routinesToUnhide.length === 0) {
        return; // No routines to unhide yet
      }
      
      const idsToUnhide = routinesToUnhide.map(r => r.id);
      console.log(`🔓 [UNHIDE-EXPIRED] Unhiding ${idsToUnhide.length} routines whose end_time has passed`);
      
      // Unhide these routines
      const { error: updateError } = await supabase
        .from('routines')
        .update({ is_hidden: false })
        .in('id', idsToUnhide);
      
      if (updateError) {
        console.error('❌ [UNHIDE-EXPIRED] Error unhiding routines:', updateError);
        return;
      }
      
      console.log('✅ [UNHIDE-EXPIRED] Successfully unhid expired routines');
    } catch (error) {
      console.error('❌ [UNHIDE-EXPIRED] Error in unhideExpiredRoutines:', error);
    }
  };

  const loadActions = async () => {
    if (!userId) {
      return;
    }
    
    const daysOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const today = daysOfWeek[new Date().getDay()];
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    
    try {
      const { data, error } = await supabase
        .from('actions')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true)
        .eq('is_completed', false)
        .order('created_at', { ascending: false });
      
      if (error) throw error;
      
      const allActions = (data || []).filter(action => {
        if (!action.is_repeatable) return true;
        return action.repeat_days && action.repeat_days.includes(today);
      }).map(action => ({
        ...action,
        action: action.name,
      }));
      
      const pastDue = allActions.filter(action => {
        const createdAt = new Date(action.created_at);
        return createdAt < todayStart;
      });
      
      const current = allActions.filter(action => {
        const createdAt = new Date(action.created_at);
        return createdAt >= todayStart;
      });
      
      setPastDueActions(pastDue);
      setActions(current);
    } catch (error) {
      console.error('❌ Error loading actions:', error);
    }
  };

  const loadAvailableAttributes = async () => {
    if (!userId) {
      return;
    }
    
    try {
      const { data, error } = await supabase
        .from('user_attributes')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true);
      
      if (error) {
        console.error('❌ [LOAD ATTRIBUTES] Supabase error:', error);
        throw error;
      }
      
      setAvailableAttributes(data || []);
    } catch (error) {
      console.error('❌ [LOAD ATTRIBUTES] Error loading attributes:', error);
      setAvailableAttributes([]);
    }
  };

  const loadCompletedRoutines = async () => {
    if (!userId) return;
    
    try {
      const todayDate = new Date().toISOString().split('T')[0];


      const { data, error } = await supabase
        .from('routine_instances')
        .select('routine_id, status, completed_at')
        .eq('user_id', userId)
        .eq('date', todayDate)
        .eq('status', 'completed');

      if (error) throw error;

      const completedIds = (data || []).map(row => row.routine_id);
      setCompletedRoutines(completedIds);
    } catch (error) {
      console.error('❌ [LOAD COMPLETED] Error loading completed routines:', error);
    }
  };

  const loadDopamineSchedules = async () => {
    if (!userId) return;
    
    try {
      const { data, error } = await supabase
        .from('routines')
        .select('*')
        .eq('user_id', userId)
        .eq('type', 'distraction')
        .eq('is_active', true);
      
      if (error) throw error;
      setDopamineSchedules(data || []);
    } catch (error) {
      console.error('Error loading dopamine schedules:', error);
    }
  };

  const loadCardVaultRank = async () => {
    if (!userId) return;
    
    try {
      // First check if user is in top 20
      const { data: leaderboardData, error: leaderboardError } = await supabase
        .from('profiles')
        .select('id, username, card_score')
        .order('card_score', { ascending: false })
        .limit(20);

      if (leaderboardError) throw leaderboardError;

      // Check if user is in top 20
      const userInLeaderboard = leaderboardData?.findIndex(user => user.id === userId);
      
      let actualUserRanking;
      
      if (userInLeaderboard !== -1) {
        // User is in top 20, use their position from leaderboard
        actualUserRanking = userInLeaderboard + 1;
      } else {
        // User NOT in top 20, calculate their position
        const { data: userData, error: userError } = await supabase
          .from('profiles')
          .select('card_score')
          .eq('id', userId)
          .single();
        
        if (userError) throw userError;
        
        const userCardScore = userData?.card_score || 0;
        
        const { count: betterPlayers, error: rankError } = await supabase
          .from('profiles')
          .select('*', { count: 'exact', head: true })
          .gt('card_score', userCardScore);
        
        if (rankError) throw rankError;
        
        actualUserRanking = (betterPlayers || 0) + 1;
      }
      
      setCardVaultRank(actualUserRanking);
    } catch (error) {
      console.error('Error loading card vault rank:', error);
    }
  };

  const loadLoginStreak = async () => {
    if (!userId) return;
    
    try {
      // Try to get streak from profile
      const { data, error } = await supabase
        .from('profiles')
        .select('login_streak, last_login_date')
        .eq('id', userId)
        .single();
      
      // If columns don't exist yet (error 42703), just set streak to 0
      if (error) {
        if (error.code === '42703') {
          setLoginStreak(0);
          return;
        }
        throw error;
      }
      
      if (data) {
        // Check if streak should be updated
        const today = new Date().toISOString().split('T')[0];
        const lastLogin = data.last_login_date;
        
        if (lastLogin !== today) {
          // Calculate if streak should continue or reset
          const yesterday = new Date();
          yesterday.setDate(yesterday.getDate() - 1);
          const yesterdayStr = yesterday.toISOString().split('T')[0];
          
          let newStreak = data.login_streak || 0;
          
          if (lastLogin === yesterdayStr) {
            // Logged in yesterday, increment streak
            newStreak += 1;
          } else if (lastLogin === today) {
            // Already logged in today, keep streak
            newStreak = data.login_streak || 0;
          } else {
            // Missed a day, reset to 1
            newStreak = 1;
          }
          
          // Update the database
          await supabase
            .from('profiles')
            .update({ 
              login_streak: newStreak,
              last_login_date: today
            })
            .eq('id', userId);
          
          setLoginStreak(newStreak);
        } else {
          // Already logged in today
          setLoginStreak(data.login_streak || 0);
        }
      }
    } catch (error) {
      console.error('Error loading login streak:', error);
      setLoginStreak(0);
    }
  };
  const loadAllData = React.useCallback(async () => {
    if (!userId) return;
    
    // 🔄 First, reset hidden routines at midnight (daily fallback)
    await resetHiddenRoutinesAtMidnight();
    
    // 🔓 Also unhide routines whose end_time has passed
    await unhideExpiredRoutines();
    
    await Promise.all([
      loadRoutines(),
      loadActions(),
      loadAvailableAttributes(),
      loadCompletedRoutines(),
      loadDopamineSchedules(),
      loadCardVaultRank(),
      loadLoginStreak(),
    ]);
  }, [userId]);

  return {
    routines,
    actions,
    pastDueActions,
    availableAttributes,
    completedRoutines,
    cardVaultRank,
    loginStreak,
    dopamineSchedules,
    loadAllData,
    loadRoutines, // Export loadRoutines function
    resetHiddenRoutinesAtMidnight, // Export for manual calls if needed
    unhideExpiredRoutines, // Export to unhide routines after end_time
  };
}

// ============================================
// HOOK 2: ACTION HANDLERS
// ============================================
export function useAttributesHandlers(userId, updateXP, awardScreenTime, loadAllData, showCustomAlert, setAlertConfig, showCompletionRewardModal, setLevelUpTriggeredByAction, awardScreenTimeWithUnblockPrompt, navigation, profile) {
  
  // Get premium status from profile
  const isPremium = profile?.is_premium || false;
  
  // Helper: Check if daily XP cap is reached
  const checkDailyXPCap = React.useCallback(async () => {
    if (!userId) return { capReached: false, currentXP: 0 };
    
    const today = new Date().toISOString().split('T')[0];
    // XP cap: Premium = 1000, Free = 500
    const dailyLimit = isPremium ? XP_LIMITS.PREMIUM_DAILY_XP : XP_LIMITS.FREE_DAILY_XP;
    
    try {
      const { data, error } = await supabase
        .from('activity_log')
        .select('xp_earned')
        .eq('user_id', userId)
        .eq('completion_date', today);
      
      if (error) throw error;
      
      const totalXP = (data || []).reduce((sum, log) => sum + (log.xp_earned || 0), 0);
      
      return {
        capReached: totalXP >= dailyLimit,
        currentXP: totalXP,
        dailyLimit: dailyLimit,
        remainingXP: Math.max(0, dailyLimit - totalXP)
      };
    } catch (error) {
      console.error('❌ Error checking daily XP cap:', error);
      return { capReached: false, currentXP: 0 };
    }
  }, [userId, isPremium]);
  
  // Helper: Show XP cap alert
  const showXPCapAlert = React.useCallback((taskType, taskName) => {
    const dailyLimit = isPremium ? XP_LIMITS.PREMIUM_DAILY_XP : XP_LIMITS.FREE_DAILY_XP;
    
    // Different messages for free vs premium users
    const title = 'Daily XP Ceiling Reached!';
    
    const freeUserMessage = [
      { text: `${taskType === 'routine' ? 'Routine' : 'Objective'} "${taskName}" completed!\n\n`, style: { fontWeight: 'bold' } },
      { text: `You've earned `, style: {} },
      { text: `${dailyLimit} XP`, style: { fontWeight: 'bold' } },
      { text: ` today.\n\n`, style: {} },
      { text: 'You can still earn Screen Time rewards and complete tasks.\n\n', style: {} },
      { text: 'Subscribe to Premium to Double your XP Ceiling!', style: { fontWeight: 'bold' } },
    ];
    
    const premiumUserMessage = [
      { text: `${taskType === 'routine' ? 'Routine' : 'Objective'} "${taskName}" completed!\n\n`, style: { fontWeight: 'bold' } },
      { text: `You've earned `, style: {} },
      { text: `${dailyLimit} XP`, style: { fontWeight: 'bold' } },
      { text: ` today.\n\n`, style: {} },
      { text: 'You can still earn Screen Time rewards and complete tasks.\n\n', style: {} },
      { text: 'Come back tomorrow to earn more XP!', style: { fontStyle: 'italic' } },
    ];
    
    if (showCustomAlert && setAlertConfig) {
      setAlertConfig({
        visible: true,
        title: title,
        message: isPremium ? premiumUserMessage : freeUserMessage,
        buttons: [
          {
            text: 'Got It!',
            onPress: () => setAlertConfig({ visible: false }),
            style: 'default'
          }
        ],
        onClose: () => setAlertConfig({ visible: false })
      });
      
      showCustomAlert();
    }
  }, [showCustomAlert, setAlertConfig, isPremium]);
  
  // Ensure routine_instances exist for today for each active routine
  const ensureDailyInstancesForToday = React.useCallback(async () => {
    if (!userId) return;
    const todayDate = new Date().toISOString().split('T')[0];
    try {
      // Fetch active non-distraction routines
      const { data: routines, error: rErr } = await supabase
        .from('routines')
        .select('id')
        .eq('user_id', userId)
        .eq('is_active', true)
        .neq('type', 'distraction');
      if (rErr) throw rErr;

      if (!routines || routines.length === 0) return;

      // Fetch existing instances for today
      const { data: instances, error: iErr } = await supabase
        .from('routine_instances')
        .select('routine_id')
        .eq('user_id', userId)
        .eq('date', todayDate);
      if (iErr) throw iErr;

      const existing = new Set((instances || []).map(i => i.routine_id));
      const toInsert = routines.filter(r => !existing.has(r.id)).map(r => ({
        user_id: userId,
        routine_id: r.id,
        date: todayDate,
        status: 'pending',
      }));

      if (toInsert.length > 0) {
        const { error: insErr } = await supabase.from('routine_instances').insert(toInsert);
        
        // Ignore duplicate key errors (23505) - instances already exist
        if (insErr && insErr.code !== '23505') {
          throw insErr;
        } else if (insErr && insErr.code === '23505') {
        } else {
        }
      }
    } catch (e) {
      // Only log errors that aren't duplicate key violations
      if (e.code !== '23505') {
        console.error('❌ ensureDailyInstancesForToday failed:', e);
      }
    }
  }, [userId]);

  // Check for TODAY's late routines (red arrows) and apply HP penalty once per session
  const checkTodayLateRoutines = React.useCallback(async () => {
    if (!userId) return { penaltyApplied: false };

    try {
      const today = new Date().toISOString().split('T')[0];
      const now = new Date();
      const currentMinutes = now.getHours() * 60 + now.getMinutes();

      // Get today's routine instances that are NOT completed
      const { data: todayInstances, error: fetchErr } = await supabase
        .from('routine_instances')
        .select('id, routine_id, late_penalty_applied')
        .eq('user_id', userId)
        .eq('date', today)
        .eq('status', 'pending');

      if (fetchErr) throw fetchErr;

      if (!todayInstances || todayInstances.length === 0) {
        return { penaltyApplied: false, lateCount: 0 };
      }

      // Get routine details to check time windows
      const routineIds = todayInstances.map(i => i.routine_id);
      const { data: routines, error: routineErr } = await supabase
        .from('routines')
        .select('id, name, end_time')
        .in('id', routineIds);

      if (routineErr) throw routineErr;

      // Check which routines are late (past their end time)
      const lateRoutines = [];
      for (const instance of todayInstances) {
        const routine = routines?.find(r => r.id === instance.routine_id);
        if (!routine || !routine.end_time) continue;

        const [endHour, endMin] = routine.end_time.split(':').map(Number);
        const endMinutes = endHour * 60 + endMin;

        // If current time is past end time and no late penalty applied yet
        if (currentMinutes > endMinutes && !instance.late_penalty_applied) {
          lateRoutines.push({ instance, routine });
        }
      }

      if (lateRoutines.length === 0) {
        return { penaltyApplied: false, lateCount: 0 };
      }

      // Apply 20 HP penalty per late routine
      const penaltyPerRoutine = 20;
      const totalPenalty = lateRoutines.length * penaltyPerRoutine;

      // Get current HP
      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select('current_hp')
        .eq('id', userId)
        .single();

      if (profileErr) throw profileErr;

      const newHp = Math.max(0, (profile?.current_hp || 100) - totalPenalty);

      // Update HP
      const { error: hpUpdateErr } = await supabase
        .from('profiles')
        .update({ current_hp: newHp })
        .eq('id', userId);

      if (hpUpdateErr) throw hpUpdateErr;

      // Mark instances as having late penalty applied
      for (const { instance } of lateRoutines) {
        await supabase
          .from('routine_instances')
          .update({ late_penalty_applied: true })
          .eq('id', instance.id);
      }


      return {
        penaltyApplied: true,
        lateCount: lateRoutines.length,
        totalPenalty,
        newHp,
        routineNames: lateRoutines.map(({ routine }) => routine.name),
      };
    } catch (error) {
      console.error('Error checking today late routines:', error);
      return { penaltyApplied: false };
    }
  }, [userId]);

  // Recover HP when a routine is completed late
  const recoverHPFromLateCompletion = React.useCallback(async (routineId) => {
    if (!userId) return { recovered: false };

    try {
      
      // Check if there's an unapplied penalty for this routine from a past date
      const { data: unrecoveredPenalty, error: fetchErr } = await supabase
        .from('hp_penalties')
        .select('id, penalty_amount, routine_instance_id')
        .eq('user_id', userId)
        .eq('routine_id', routineId)
        .eq('is_recovered', false)
        .is('recovered_at', null)
        .order('applied_at', { ascending: true })
        .limit(1)
        .single();

      if (fetchErr && fetchErr.code !== 'PGRST116') {
        // PGRST116 = no rows found, which is fine
        throw fetchErr;
      }

      if (!unrecoveredPenalty) {
        return { recovered: false };
      }

      // Mark penalty as recovered
      const { error: updateErr } = await supabase
        .from('hp_penalties')
        .update({
          is_recovered: true,
          recovered_at: new Date().toISOString(),
        })
        .eq('id', unrecoveredPenalty.id);

      if (updateErr) throw updateErr;

      // Recover HP
      const { data: currentProfile, error: profileFetchErr } = await supabase
        .from('profiles')
        .select('current_hp')
        .eq('id', userId)
        .single();

      if (profileFetchErr) throw profileFetchErr;

      // Recovery: Give back 10 HP for completing late (not the full 15 HP penalty)
      const recoveryAmount = 10; // Fixed amount for late completions
      const recoveredHp = Math.min(100, (currentProfile?.current_hp || 0) + recoveryAmount);

      const { error: hpUpdateErr } = await supabase
        .from('profiles')
        .update({ current_hp: recoveredHp })
        .eq('id', userId);

      if (hpUpdateErr) throw hpUpdateErr;

      // Also mark routine_instance penalty as recovered
      if (unrecoveredPenalty.routine_instance_id) {
        await supabase
          .from('routine_instances')
          .update({
            penalty_recovered: true,
            penalty_recovery_date: new Date().toISOString(),
          })
          .eq('id', unrecoveredPenalty.routine_instance_id);
      }


      return {
        recovered: true,
        recoveredAmount: recoveryAmount,
        newHp: recoveredHp,
      };
    } catch (error) {
      console.error('❌ Error recovering HP:', error);
      return { recovered: false };
    }
  }, [userId]);
  
  // Using centralized RoutineInteractionService for completion logic
  const handleCompleteRoutine = React.useCallback(async (routineId) => {
    console.log('🟠 [useAttributesLogic] handleCompleteRoutine called with routineId:', routineId);
    console.log('🟠 [useAttributesLogic] isPremium:', isPremium);
    
    // Check XP cap before completing
    const xpCapStatus = await checkDailyXPCap();
    console.log('🟠 [useAttributesLogic] XP cap status:', xpCapStatus);
    
    // Flag that a level up could be triggered by this routine completion
    if (setLevelUpTriggeredByAction) {
      setLevelUpTriggeredByAction(true);
    }
    
    const result = await completeRoutineService({
      userId,
      routineId,
      isPremium, // Pass premium status for XP calculation
      updateXP,
      awardScreenTime,
      awardScreenTimeWithUnblockPrompt, // 🆕 Pass the unblock prompt function
      showCompletionRewardModal,
      // 🆕 Navigate to ScreenTime screen after successful unblock
      onUnblockSuccess: navigation ? () => navigation.navigate('ScreenTime') : null,
    });
    
    console.log('🟠 [useAttributesLogic] Service result:', JSON.stringify(result));
    
    // If level up occurred, ensure the flag is set (reinforce it after async operation)
    if (result.success && result.leveledUp && setLevelUpTriggeredByAction) {
      console.log('🎉 [useAttributesLogic] Level up detected from routine! Ensuring flag is set...');
      setLevelUpTriggeredByAction(true);
    }
    
    // If XP cap was reached and routine earned XP, show cap alert
    if (result.success && xpCapStatus.capReached && result.xpEarned > 0) {
      // Get routine name from database
      try {
        const { data: routine } = await supabase
          .from('routines')
          .select('name')
          .eq('id', routineId)
          .single();
        
        showXPCapAlert('routine', routine?.name || 'Routine');
      } catch (error) {
        console.error('Error fetching routine name for alert:', error);
        showXPCapAlert('routine', 'Routine');
      }
    }
    
    return result;
  }, [userId, showCompletionRewardModal, updateXP, awardScreenTime, awardScreenTimeWithUnblockPrompt, checkDailyXPCap, showXPCapAlert, setLevelUpTriggeredByAction, navigation, isPremium]);

  const handleCompleteAction = React.useCallback(async (actionId) => {
    if (!userId) {
      console.error('❌ No userId provided');
      return { success: false, error: 'No user ID' };
    }
    
    // Flag that a level up could be triggered by this action completion
    if (setLevelUpTriggeredByAction) {
      setLevelUpTriggeredByAction(true);
    }
    
    try {
      // Fetch fresh action data from database
      // Ensure actionId is a string
      const actionIdString = typeof actionId === 'object' ? actionId.id : actionId;
      
      if (!actionIdString) {
        console.error('❌ Invalid action ID:', actionId);
        Alert.alert('Error', 'Invalid action ID');
        return { success: false, error: 'Invalid action ID' };
      }

      const { data: action, error: fetchError } = await supabase
        .from('actions')
        .select('*')
        .eq('id', actionIdString)
        .eq('user_id', userId)
        .single();
      
      if (fetchError || !action) {
        console.error('❌ Error fetching action:', fetchError);
        Alert.alert('Error', 'Action not found');
        return { success: false, error: 'Action not found' };
      }
      
      // Check if daily XP cap is reached BEFORE calculating XP
      const xpCapStatus = await checkDailyXPCap();
      
      // ✅ OBJECTIVES XP: Premium = 100 XP, Free = 50 XP (matches routines)
      const baseXP = isPremium ? 100 : 50;
      const xpToAward = xpCapStatus.capReached ? 0 : baseXP;
      
      const now = new Date();
      const completionDate = now.toISOString().split('T')[0];
      
      // ✅ Objectives grant XP based on premium status (if under cap)
      const actualXP = xpToAward;
      console.log('🎯 [OBJECTIVE_COMPLETE] XP to award:', actualXP, '(isPremium:', isPremium, ', capReached:', xpCapStatus.capReached, ')');

      // Prepare metadata based on game mode
      let metadata = { priority: action.priority };
      let rewardResult = null;
      
      // Award screen time rewards AND XP with unblock prompt if blocking is active
      // Use awardScreenTimeWithUnblockPrompt if available (same workflow as routines)
      console.log('🎯 [OBJECTIVE_COMPLETE] Starting reward flow...');
      console.log('🎯 [OBJECTIVE_COMPLETE] awardScreenTimeWithUnblockPrompt available:', !!awardScreenTimeWithUnblockPrompt);
      console.log('🎯 [OBJECTIVE_COMPLETE] awardScreenTime available:', !!awardScreenTime);
      
      const awardFn = awardScreenTimeWithUnblockPrompt || awardScreenTime;
      console.log('🎯 [OBJECTIVE_COMPLETE] Using function:', awardFn === awardScreenTimeWithUnblockPrompt ? 'awardScreenTimeWithUnblockPrompt' : 'awardScreenTime');
      console.log('🎯 [OBJECTIVE_COMPLETE] Calling award function with:', {
        source: action.name || action.action,
        sourceType: 'action',
        xpEarned: actualXP
      });
      
      rewardResult = await awardFn(null, action.name || action.action, 'action', actualXP, null);
      
      console.log('🎯 [OBJECTIVE_COMPLETE] Award function returned:', JSON.stringify(rewardResult, null, 2));
      
      // Award XP to user and check for level up
      if (actualXP > 0 && updateXP) {
        const xpResult = await updateXP(actualXP);
        console.log('🎯 [OBJECTIVE_COMPLETE] XP update result:', xpResult);
        
        // If level up occurred, ensure the flag is set (it should already be set, but reinforce it)
        if (xpResult?.leveledUp && setLevelUpTriggeredByAction) {
          console.log('🎉 [OBJECTIVE_COMPLETE] Level up detected! Setting flag...');
          setLevelUpTriggeredByAction(true);
        }
      }
      
      // Update metadata with rewards
      if (rewardResult?.rewards) {
        metadata.screentime_awarded = rewardResult.rewards.screenTime;
        if (rewardResult.rewards.money > 0) {
          metadata.money_awarded = rewardResult.rewards.money;
        }
        if (rewardResult.rewards.vicePoints > 0) {
          metadata.vice_punch = true;
        }
      }
      
      // Show completion reward modal (no XP shown)
      if (showCompletionRewardModal && rewardResult?.rewards) {
        showCompletionRewardModal({
          gameMode: 'multi',
          taskType: 'action',
          taskName: action.name || action.action,
          rewards: rewardResult.rewards,
          xpEarned: 0, // Promises don't grant XP
          hpRecovered: 0,
        });
      }

      // Log completion (always log, with 0 XP since promises don't grant XP)
      const { error: logError } = await supabase.from('activity_log').insert({
        user_id: userId,
        activity_type_id: action.activity_type_id || 'custom',
        attribute_id: action.attribute_id,
        reference_id: actionIdString,
        title: action.name || action.action,
        description: action.description || null,
        xp_earned: actualXP, // Use actualXP (0 if limit reached)
        completed_at: now.toISOString(),
        completion_date: completionDate,
        location: action.location || 'home',
        metadata: metadata
      });
      
      if (logError) {
        console.error('❌ Error logging completion:', logError);
        throw logError;
      }
      

      // ALWAYS restore 5 HP for promise completion
      let hpRecovered = 0;
      try {
        
        // Get current HP
        const { data: currentProfile, error: profileFetchErr } = await supabase
          .from('profiles')
          .select('current_hp')
          .eq('id', userId)
          .single();

        if (profileFetchErr) throw profileFetchErr;

        // Restore 5 HP (capped at 100)
        const hpRestoreAmount = 5;
        const restoredHp = Math.min(100, (currentProfile?.current_hp || 0) + hpRestoreAmount);

        // Update HP
        const { error: hpUpdateErr } = await supabase
          .from('profiles')
          .update({ current_hp: restoredHp })
          .eq('id', userId);

        if (hpUpdateErr) throw hpUpdateErr;

        hpRecovered = hpRestoreAmount;
      } catch (e) {
        console.warn('⚠️ HP restore failed (non-critical):', e);
      }

      // Mark as completed if not repeatable
      if (!action.is_repeatable) {
        const { error: updateError } = await supabase.from('actions').update({ 
          is_completed: true,
          completed_at: now.toISOString()
        }).eq('id', actionId);
        
        if (updateError) {
          console.error('❌ Error updating action:', updateError);
          throw updateError;
        }
        
      }

      // Reload data
      if (loadAllData) {
        await loadAllData();
      }
      
      // Show XP cap alert if cap was reached (only if this action would have earned XP)
      if (xpCapStatus.capReached && baseXP > 0) {
        showXPCapAlert('promise', action.name || action.action);
      }
      
      
      return { 
          success: true, 
          xpEarned: actualXP, 
          minutesAwarded: rewardResult?.minutesAwarded || 0,
          rewards: rewardResult?.rewards
      };
    } catch (error) {
      console.error('❌ Error in handleCompleteAction:', error);
      Alert.alert('Error', 'Failed to complete action: ' + error.message);
      return { success: false, error: error.message || 'Unknown error' };
    }
  }, [userId, updateXP, awardScreenTime, awardScreenTimeWithUnblockPrompt, loadAllData, showCustomAlert, setAlertConfig, checkDailyXPCap, showXPCapAlert, setLevelUpTriggeredByAction]);

  const handleDeleteRoutine = React.useCallback(async (routineId) => {
    if (!userId) return;
    
    try {
      const { error } = await supabase
        .from('routines')
        .update({ is_active: false })
        .eq('id', routineId)
        .eq('user_id', userId);
      
      if (error) throw error;
      
      Alert.alert('✅ Deleted', 'Routine has been deleted');
      if (loadAllData) await loadAllData();
    } catch (error) {
      console.error('Error deleting routine:', error);
      Alert.alert('Error', 'Failed to delete routine');
    }
  }, [userId, loadAllData]);

  const handleRoutineSave = React.useCallback(async (routineData, editingRoutine) => {
    
    if (!userId) {
      console.error('❌ [HANDLER] No user ID - rejecting');
      Alert.alert('Error', 'User not authenticated');
      return Promise.reject(new Error('No user ID'));
    }
    
    return new Promise(async (resolve, reject) => {
      try {
        const isValidUUID = (val) => typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(val);

        const activeDays = routineData.active_days || routineData.activeDays || 
          ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];

        const supabaseData = {
          type: routineData.type,
          name: routineData.name,
          location: routineData.location || 'home',
          tasks: routineData.tasks,
          start_time: routineData.start_time || routineData.startTime,
          end_time: routineData.end_time || routineData.endTime,
          active_days: activeDays,
          duration: routineData.duration || 30,
          xp_reward: routineData.xp_reward || 100,
          screen_time_reward: routineData.screen_time_reward || 15,
          is_active: true,
          has_time_window: routineData.has_time_window,
          window_start_time: routineData.window_start_time,
          window_end_time: routineData.window_end_time,
          is_repeatable: routineData.is_repeatable || false,
        };


        const canUpdate = routineData.id && editingRoutine && isValidUUID(routineData.id);

        // Helper function to perform Supabase operation with retry
        const performSupabaseOperation = async (operation, maxRetries = 3) => {
          for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
              
              const result = await operation();
              
              if (result.error) {
                // If it's a network error and we have retries left
                if (result.error.message?.includes('Network request failed') && attempt < maxRetries) {
                  console.warn(`⚠️ [HANDLER] Network error on attempt ${attempt}, retrying in ${attempt}s...`);
                  await new Promise(resolve => setTimeout(resolve, attempt * 1000));
                  continue;
                }
                throw result.error;
              }
              
              return result;
            } catch (error) {
              if (attempt === maxRetries) {
                throw error;
              }
              console.warn(`⚠️ [HANDLER] Error on attempt ${attempt}:`, error.message);
              await new Promise(resolve => setTimeout(resolve, attempt * 1000));
            }
          }
        };

        if (canUpdate) {
          
          // ============================================
          // STREAK RESET LOGIC: When routine is edited
          // ============================================
          // Fetch current edit count
          const { data: currentRoutine, error: fetchError } = await supabase
            .from('routines')
            .select('edit_count, routine_streak')
            .eq('id', routineData.id)
            .single();
          
          if (fetchError) {
            console.warn('⚠️ [HANDLER] Failed to fetch routine for streak reset:', fetchError);
          } else {
            const newEditCount = (currentRoutine?.edit_count || 0) + 1;
            const newStreakValue = 1.0 + (newEditCount * 0.5); // 1.0, 1.5, 2.0, 2.5, 3.0, etc.
            
            
            // Add streak reset data to the update
            supabaseData.edit_count = newEditCount;
            supabaseData.routine_streak = newStreakValue;
            supabaseData.last_streak_reset_at = new Date().toISOString();
          }
          
          const result = await performSupabaseOperation(() => 
            supabase
              .from('routines')
              .update({ ...supabaseData, user_id: userId })
              .eq('id', routineData.id)
              .select()
          );
          
        } else {
          
          const result = await performSupabaseOperation(() =>
            supabase
              .from('routines')
              .insert({ ...supabaseData, user_id: userId })
              .select()
          );
          
        }

        if (loadAllData) {
          await loadAllData();
        } else {
          console.warn('⚠️ [HANDLER] loadAllData is not available!');
        }
        
        Alert.alert(
          '✅ Success', 
          editingRoutine ? 'Routine updated!' : 'Routine created!'
        );
        
        resolve(); // Resolve the promise on success

      } catch (error) {
        console.error('❌ [HANDLER] Error in handleRoutineSave:', error);
        console.error('❌ [HANDLER] Error message:', error.message);
        console.error('❌ [HANDLER] Error stack:', error.stack);
        Alert.alert('Save Error', `Failed to save routine: ${error.message}`);
        reject(error); // Reject the promise on error
      } finally {
      }
    });
  }, [userId, loadAllData]);

  const handleDopamineSave = React.useCallback(async (dopamineData, editingDopamine) => {
    if (!userId) {
      Alert.alert('Error', 'User not authenticated');
      return;
    }
    
    try {
      const supabaseData = {
        type: 'distraction',
        name: dopamineData.name,
        distraction_category: dopamineData.distraction_category,
        location: dopamineData.location || 'home',
        start_time: dopamineData.start_time,
        end_time: dopamineData.end_time,
        active_days: dopamineData.active_days,
        is_active: dopamineData.is_active !== false,
        tasks: [],
        xp_reward: 0,
        screen_time_reward: 0, // Ensure distraction routines default to 0 (consistent column name)
      };

      if (editingDopamine?.id) {
        const { error } = await supabase
          .from('routines')
          .update(supabaseData)
          .eq('id', editingDopamine.id)
          .eq('user_id', userId);
        if (error) throw error;
        Alert.alert('✅ Success', 'Distraction schedule updated!');
      } else {
        const { error } = await supabase
          .from('routines')
          .insert({ ...supabaseData, user_id: userId });
        if (error) throw error;
        Alert.alert('✅ Success', 'Distraction schedule created!');
      }

      if (loadAllData) await loadAllData();
    } catch (error) {
      console.error('Error saving dopamine schedule:', error);
      Alert.alert('Error', 'Failed to save distraction schedule');
    }
  }, [userId, loadAllData]);

  const handleDeleteDopamine = React.useCallback(async (dopamineId) => {
    if (!userId) return;
    
    try {
      const { error } = await supabase
        .from('routines')
        .update({ is_active: false })
        .eq('id', dopamineId)
        .eq('user_id', userId);
      
      if (error) throw error;
      
      Alert.alert('✅ Deleted', 'Distraction schedule has been deleted');
      if (loadAllData) await loadAllData();
    } catch (error) {
      console.error('Error deleting dopamine schedule:', error);
      Alert.alert('Error', 'Failed to delete distraction schedule');
    }
  }, [userId, loadAllData]);

  // Using centralized RoutineInteractionService for reset logic (keeps XP)
  const handleUndoCompleteRoutine = React.useCallback(async (routineId) => {
    if (!userId) return;
    
    
    const result = await resetRoutineKeepXP(userId, routineId);
    
    
    if (result.success) {
      // Reload all data to refresh UI
      if (loadAllData) {
        await loadAllData();
      }
      Alert.alert('✅ Reset Complete', 'Routine reset for today. XP preserved!');
    } else {
      console.error('❌ [HANDLER] Reset failed:', result.error);
      Alert.alert('Error', 'Failed to reset routine: ' + (result.error?.message || 'Unknown error'));
    }
  }, [userId, loadAllData]);

  return {
    handleCompleteRoutine,
    handleCompleteAction,
    handleDeleteRoutine,
    handleRoutineSave,
    handleDopamineSave,
    handleDeleteDopamine,
    handleUndoCompleteRoutine,
    ensureDailyInstancesForToday,
    checkTodayLateRoutines,
    recoverHPFromLateCompletion,
  };
}

// ============================================
// HOOK 3: XP LIMITS
// ============================================
export function useXPLimits(userId, profile) {
  const [dailyXP, setDailyXP] = useState(0);
  const [routineXP, setRoutineXP] = useState(0);
  const [actionXP, setActionXP] = useState(0);

  const isPremium = profile?.is_premium || false;
  const dailyLimit = isPremium ? XP_LIMITS.PREMIUM_DAILY_XP : XP_LIMITS.FREE_DAILY_XP;

  useEffect(() => {
    const loadDailyXP = async () => {
      if (!userId) return;

      const today = new Date().toISOString().split('T')[0];

      try {
        const { data, error } = await supabase
          .from('activity_log')
          .select('xp_earned, activity_type_id')
          .eq('user_id', userId)
          .eq('completion_date', today);

        if (error) throw error;

        const totalXP = (data || []).reduce((sum, log) => sum + (log.xp_earned || 0), 0);
        const routineXPTotal = (data || []).filter(log => log.activity_type_id === 'routine').reduce((sum, log) => sum + (log.xp_earned || 0), 0);
        const actionXPTotal = (data || []).filter(log => log.activity_type_id === 'action').reduce((sum, log) => sum + (log.xp_earned || 0), 0);

        setDailyXP(totalXP);
        setRoutineXP(routineXPTotal);
        setActionXP(actionXPTotal);
      } catch (error) {
        console.error('Error loading daily XP:', error);
      }
    };

    loadDailyXP();
  }, [userId]);

  return {
    dailyXP,
    routineXP,
    actionXP,
    dailyLimit,
    canEarnXP: dailyXP < dailyLimit,
    percentageUsed: (dailyXP / dailyLimit) * 100,
  };
}