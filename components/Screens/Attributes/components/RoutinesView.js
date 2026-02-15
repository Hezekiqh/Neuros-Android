// RoutinesView.js - Complete Routines Display Component (With Time Always Visible)
import React, { useState, useEffect, useRef, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView, Animated, Dimensions } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import RoutineCard from './RoutineCard';
import { supabase } from '../../../Superbase/supabaseClient';
import { useBackground } from '../../../BackgroundContext';
import { useFocusMode } from '../../../FocusModeContext';
import { useScreenTime } from '../../ScreenTime/ScreenTimeContext';
import { ROUTINE_CATEGORIES } from '../constants';
import { getAverageStepTimes } from '../../ScreenTime/services/routineTimerService';

// iPad responsive constants
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IS_TABLET = SCREEN_WIDTH >= 768;
const CARD_PADDING = IS_TABLET ? 20 : 14;
const FONT_SCALE = IS_TABLET ? 1.15 : 1;

// ============================================
// ROUTINE TIMER HELPER FUNCTIONS
// ============================================
const formatTimerDisplay = (totalSeconds) => {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

export default function RoutinesView({
  routines = [],
  dopamineSchedules = [],
  completedRoutines = [],
  availableAttributes = [],
  selectedDate,
  setSelectedDate,
  currentBackground,
  onRoutinePress,
  onRoutineQuickView,
  onAddRoutine,
  onAddDopamine,
  onDopaminePress,
  onDeleteDopamine,
  onCompleteRoutine, // The actual handler function from parent
  loadRoutines, // Separate function to reload routines
  animateRoutineCompletion, // Animation handler for sequential XP and screen time animations
  userId,
  profile,
  updateXP,
  awardScreenTime,
  routineViewFilter = 'all', // NEW: Filter prop
  showCustomAlert, // Custom alert function
  setAlertConfig, // Alert config setter
}) {
  const { theme } = useBackground();
  const navigation = useNavigation();
  const { toggleBlockingWithTimer, isBlockingActive, refreshFocusTime } = useScreenTime();
  // Initialize all routines as expanded (true) by default
  const [expandedRoutines, setExpandedRoutines] = useState(() => {
    const expanded = {};
    routines.forEach(routine => {
      expanded[routine.id] = true;
    });
    return expanded;
  });
  const [completedTaskIndices, setCompletedTaskIndices] = useState({});

  // Animation refs for floating arrow
  const arrowFloatAnim = useRef(new Animated.Value(0)).current;
  const arrowRotateAnim = useRef(new Animated.Value(0)).current;

  // Load completedTaskIndices from AsyncStorage on mount
  useEffect(() => {
    const loadCompletedTaskIndices = async () => {
      try {
        const stored = await AsyncStorage.getItem('completedTaskIndices');
        if (stored) {
          setCompletedTaskIndices(JSON.parse(stored));
        }
      } catch (e) {
        console.error('Failed to load completed task indices:', e);
      }
    };
    loadCompletedTaskIndices();
  }, []);

  // Persist completedTaskIndices to AsyncStorage on every change
  useEffect(() => {
    AsyncStorage.setItem('completedTaskIndices', JSON.stringify(completedTaskIndices)).catch(e => {
      console.error('Failed to save completed task indices:', e);
    });
  }, [completedTaskIndices]);

  // Keep all routines expanded when routines array updates
  useEffect(() => {
    setExpandedRoutines(prev => {
      const updated = { ...prev };
      routines.forEach(routine => {
        if (!(routine.id in updated)) {
          updated[routine.id] = true; // Expand any new routines
        }
      });
      return updated;
    });
  }, [routines]);

  const [selectedDateCompletions, setSelectedDateCompletions] = useState([]);
  const [routineCompletionCounts, setRoutineCompletionCounts] = useState({}); // Track completion counts for repeatable routines
  const [averageStepTimes, setAverageStepTimes] = useState({}); // { routineId: { stepIndex: averageSeconds } }
  
  // ============================================
  // FOCUS MODE - USE GLOBAL CONTEXT
  // This allows timer to persist across tab navigation
  // ============================================
  const {
    activeRoutineId,
    activeRoutineData,
    routineStartTime,
    routineElapsedSeconds,
    currentStepIndex,
    stepTimes,
    stepStartTime,
    timerSessionId,
    isFocusModeActive,
    isPaused,
    startFocusMode: contextStartFocusMode,
    completeCurrentStep: contextCompleteStep,
    undoLastStep: contextUndoStep,
    endFocusMode: contextEndFocusMode,
    togglePause,
    setActiveRoutineId,
    setActiveRoutineData,
    setCurrentStepIndex,
    setStepTimes,
    setStepStartTime,
    setTimerSessionId,
  } = useFocusMode();
  
  // Timer refs (for UI animations only - actual timing is in context)
  const routineTimerRef = useRef(null);
  const timerPulseAnim = useRef(new Animated.Value(1)).current;
  
  // Get today's date at render time - this ensures accuracy
  const getTodayDate = () => {
    const d = new Date();
    // Reset time to midnight to ensure consistent date comparison
    d.setHours(0, 0, 0, 0);
    return d;
  };
  
  const today = getTodayDate();

  // Load completions for the selected date
  const loadCompletionsForDate = async () => {
    console.log('🔄 [LOAD COMPLETIONS] Called with userId:', userId, 'selectedDate:', selectedDate?.toISOString());
    if (!userId || !selectedDate) {
      console.log('🔄 [LOAD COMPLETIONS] Missing userId or selectedDate, returning');
      return;
    }
    try {
      // Use LOCAL date string (not UTC) to match how completions are stored
      const year = selectedDate.getFullYear();
      const month = String(selectedDate.getMonth() + 1).padStart(2, '0');
      const day = String(selectedDate.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;
      console.log('🔄 [LOAD COMPLETIONS] Querying for LOCAL date:', dateStr);
      
      const { data, error } = await supabase
        .from('routine_instances')
        .select('*')
        .eq('user_id', userId)
        .eq('date', dateStr)
        .eq('status', 'completed');
        
      if (error) {
        console.error('❌ [LOAD COMPLETIONS] Error:', error);
        throw error;
      }
      
      console.log('🔄 [LOAD COMPLETIONS] Raw data from DB:', JSON.stringify(data));
      console.log('🔄 [LOAD COMPLETIONS] Found', (data || []).length, 'completed instances');
      
      // Build completion counts for repeatable routines
      const counts = {};
      const completedIds = [];
      
      (data || []).forEach(row => {
        if (!completedIds.includes(row.routine_id)) {
          completedIds.push(row.routine_id);
        }
        // Count completions for each routine
        counts[row.routine_id] = (counts[row.routine_id] || 0) + 1;
      });
      
      console.log('🔄 [LOAD COMPLETIONS] completedIds:', completedIds);
      console.log('🔄 [LOAD COMPLETIONS] counts:', counts);
      
      setSelectedDateCompletions(completedIds);
      setRoutineCompletionCounts(counts);
      
    } catch (error) {
      console.error('❌ [LOAD COMPLETIONS] Error:', error);
      setSelectedDateCompletions([]);
      setRoutineCompletionCounts({});
    }
  };

  useEffect(() => {
    console.log('🔄 [EFFECT] selectedDate or userId changed, reloading completions');
    console.log('🔄 [EFFECT] selectedDate:', selectedDate?.toISOString(), 'userId:', userId);
    loadCompletionsForDate();
  }, [selectedDate, userId]);

  // Floating arrow animation - pulsing up and down
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(arrowFloatAnim, {
          toValue: -10,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(arrowFloatAnim, {
          toValue: 0,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  // Gentle rotation pulse for the arrow
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(arrowRotateAnim, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: true,
        }),
        Animated.timing(arrowRotateAnim, {
          toValue: 0,
          duration: 1500,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  // ============================================
  // FOCUS MODE TIMER FUNCTIONS
  // ============================================
  
  // Pulse animation for active timer
  useEffect(() => {
    if (activeRoutineId) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(timerPulseAnim, {
            toValue: 1.05,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(timerPulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      timerPulseAnim.setValue(1);
    }
  }, [activeRoutineId]);

  // Note: The main routine timer is now handled by FocusModeContext
  // The context automatically calculates routineElapsedSeconds from routineStartTime

  // 🆕 Handle "START AGAIN" for repeatable routines (completed routines)
  const handleStartAgainRepeatable = async (routine) => {
    console.log('🔄 [START AGAIN] Starting repeatable routine again:', routine.name);
    
    // For repeatable routines, we increment the completion count on each completion
    // No need to reset status - we just start a new focus session
    // The completion logic in handleCompleteRoutine handles incrementing the count
    
    // Start focus mode
    await startFocusMode(routine);
  };

  // Start Focus Mode for a routine
  const startFocusMode = async (routine) => {
    console.log('🎯 [FOCUS MODE] Starting for routine:', routine.name);
    
    // Fetch average step times for this routine
    try {
      const { success, averages } = await getAverageStepTimes(userId, routine.id);
      if (success && averages) {
        console.log('📊 [FOCUS MODE] Loaded average step times:', averages);
        setAverageStepTimes(prev => ({
          ...prev,
          [routine.id]: averages
        }));
      }
    } catch (err) {
      console.error('❌ [FOCUS MODE] Error fetching average step times:', err);
    }
    
    // Calculate scheduled duration
    let scheduledDurationSeconds = null;
    if (routine.start_time && routine.end_time) {
      const [startH, startM] = routine.start_time.split(':').map(Number);
      const [endH, endM] = routine.end_time.split(':').map(Number);
      scheduledDurationSeconds = ((endH * 60 + endM) - (startH * 60 + startM)) * 60;
    }
    
    // Create timer session in Supabase
    let sessionId = null;
    try {
      const { data: sessionData, error } = await supabase
        .from('routine_timer_results')
        .insert({
          user_id: userId,
          routine_id: routine.id,
          started_at: new Date().toISOString(),
          scheduled_duration_seconds: scheduledDurationSeconds,
          step_times: [],
        })
        .select()
        .single();
      
      if (error) {
        console.error('❌ [FOCUS MODE] Error creating session:', error);
        // Continue without session - we'll save locally
      } else {
        console.log('✅ [FOCUS MODE] Session created:', sessionData.id);
        sessionId = sessionData.id;
      }
    } catch (err) {
      console.error('❌ [FOCUS MODE] Supabase error:', err);
    }
    
    // Start focus mode using the global context
    contextStartFocusMode(routine, sessionId);
    
    // Clear any existing completed task indices for this routine (start fresh)
    setCompletedTaskIndices(prev => ({
      ...prev,
      [routine.id]: []
    }));
  };

  // Complete a step in focus mode (sequential only)
  const completeStepInFocusMode = async (stepIndex) => {
    if (!activeRoutineId || stepIndex !== currentStepIndex) {
      console.log('🚫 [FOCUS MODE] Cannot complete step - not current step or no active routine');
      return;
    }
    
    // Use context to complete the step (handles timing internally)
    const result = contextCompleteStep();
    if (!result) return;
    
    const { stepIndex: completedStepIndex, elapsedSeconds } = result;
    console.log(`✅ [FOCUS MODE] Step ${completedStepIndex + 1} completed in ${elapsedSeconds}s`);
    
    // Mark step as completed in task indices
    setCompletedTaskIndices(prev => ({
      ...prev,
      [activeRoutineId]: [...(prev[activeRoutineId] || []), stepIndex]
    }));
    
    // Save step to Supabase session
    if (timerSessionId && activeRoutineData?.tasks) {
      try {
        const { data: currentSession } = await supabase
          .from('routine_timer_results')
          .select('step_times')
          .eq('id', timerSessionId)
          .single();
        
        const existingStepTimes = currentSession?.step_times || [];
        existingStepTimes.push({
          step_index: completedStepIndex,
          step_name: activeRoutineData.tasks[completedStepIndex] || `Step ${completedStepIndex + 1}`,
          elapsed_seconds: elapsedSeconds,
          started_at: stepStartTime?.toISOString(),
          completed_at: new Date().toISOString(),
        });
        
        await supabase
          .from('routine_timer_results')
          .update({ step_times: existingStepTimes })
          .eq('id', timerSessionId);
          
        console.log('✅ [FOCUS MODE] Step saved to Supabase');
      } catch (err) {
        console.error('❌ [FOCUS MODE] Error saving step:', err);
      }
    }
    // The context already handles moving to next step
  };

  // Undo/Uncomplete a step in focus mode (only last completed step)
  const undoStepInFocusMode = async (stepIndex) => {
    if (!activeRoutineId) {
      console.log('🚫 [FOCUS MODE] No active routine');
      return;
    }
    
    // Only allow undoing the most recently completed step (maintain sequential order)
    const lastCompletedStepIndex = currentStepIndex - 1;
    
    if (stepIndex !== lastCompletedStepIndex) {
      console.log('🚫 [FOCUS MODE] Can only undo the most recently completed step');
      Alert.alert(
        'Cannot Undo',
        'You can only undo the most recently completed step to maintain sequential order.',
        [{ text: 'OK' }]
      );
      return;
    }
    
    console.log(`↩️ [FOCUS MODE] Undoing step ${stepIndex + 1}`);
    
    // Remove step from completed task indices
    setCompletedTaskIndices(prev => ({
      ...prev,
      [activeRoutineId]: (prev[activeRoutineId] || []).filter(idx => idx !== stepIndex)
    }));
    
    // Use context to undo the step
    contextUndoStep();
    
    // Update Supabase session to remove this step
    if (timerSessionId) {
      try {
        const { data: currentSession } = await supabase
          .from('routine_timer_results')
          .select('step_times')
          .eq('id', timerSessionId)
          .single();
        
        const existingStepTimes = (currentSession?.step_times || []).filter(
          step => step.step_index !== stepIndex
        );
        
        await supabase
          .from('routine_timer_results')
          .update({ step_times: existingStepTimes })
          .eq('id', timerSessionId);
          
        console.log('✅ [FOCUS MODE] Step removed from Supabase');
      } catch (err) {
        console.error('❌ [FOCUS MODE] Error removing step:', err);
      }
    }
  };

  // Cancel Focus Mode
  const cancelFocusMode = async () => {
    if (!activeRoutineId) return;
    
    console.log('❌ [FOCUS MODE] Cancelling...');
    
    // Save cancelled session to Supabase
    if (timerSessionId) {
      try {
        await supabase
          .from('routine_timer_results')
          .update({
            completed_at: new Date().toISOString(),
            total_elapsed_seconds: routineElapsedSeconds,
            was_completed: false,
            was_cancelled: true,
          })
          .eq('id', timerSessionId);
        
        console.log('✅ [FOCUS MODE] Cancelled session saved');
        
        // ✅ Refresh focus time in ScreenTimeContext (cancelled time still counts)
        if (refreshFocusTime) await refreshFocusTime();
      } catch (err) {
        console.error('❌ [FOCUS MODE] Error saving cancelled session:', err);
      }
    }
    
    // Reset focus mode state using context
    contextEndFocusMode();
  };

  // Complete Focus Mode (when routine is fully completed)
  const completeFocusMode = async () => {
    if (!activeRoutineId) return;
    
    console.log('🎉 [FOCUS MODE] Completing routine!');
    
    // Save completed session to Supabase
    if (timerSessionId) {
      try {
        await supabase
          .from('routine_timer_results')
          .update({
            completed_at: new Date().toISOString(),
            total_elapsed_seconds: routineElapsedSeconds,
            was_completed: true,
            was_cancelled: false,
            completion_count: (routineCompletionCounts[activeRoutineId] || 0) + 1,
          })
          .eq('id', timerSessionId);
        
        console.log('✅ [FOCUS MODE] Completed session saved with total time:', routineElapsedSeconds);
        
        // ✅ Refresh focus time in ScreenTimeContext after saving
        if (refreshFocusTime) await refreshFocusTime();
      } catch (err) {
        console.error('❌ [FOCUS MODE] Error saving completed session:', err);
      }
    }
    
    // Reset focus mode state using context - pass true for completed to dismiss Live Activity immediately
    contextEndFocusMode(true);
  };

  // Reset focus mode state (legacy function for any remaining usages)
  const resetFocusMode = () => {
    if (routineTimerRef.current) {
      clearInterval(routineTimerRef.current);
      routineTimerRef.current = null;
    }
    contextEndFocusMode();
  };

  // Handle routine completion with focus mode support
  const handleCompleteRoutineWithTimer = async (routine) => {
    // If this routine was in focus mode, complete the timer session first
    if (activeRoutineId === routine.id) {
      await completeFocusMode();
    }
    
    // Call the original completion handler
    await handleCompleteRoutine(routine);
  };

  // Handle unlock screentime - completes routine AND navigates to App Blocker to toggle off blocking
  const handleUnlockScreentime = async (routine) => {
    // If this routine was in focus mode, complete the timer session first
    if (activeRoutineId === routine.id) {
      await completeFocusMode();
    }
    
    // Complete the routine first
    await handleCompleteRoutine(routine);
    
    // Navigate to ScreenTime (App Blocker) tab
    navigation.navigate('ScreenTime');
    
    // If blocking is active, show alert to confirm unblock with their unblock time setting
    if (isBlockingActive) {
      // Get the user's unblock time setting from AsyncStorage (default 5 minutes)
      let unblockMinutes = 5;
      try {
        const storedMinutes = await AsyncStorage.getItem('unblockMinutes');
        if (storedMinutes) {
          unblockMinutes = parseInt(storedMinutes) || 5;
        }
      } catch (e) {
        console.log('Could not load unblock minutes setting, using default');
      }
      
      // Small delay to ensure navigation completes, then trigger unblock
      setTimeout(async () => {
        Alert.alert(
          '🔓 Unlock Apps?',
          `Your routine is complete! Would you like to unblock your apps for ${unblockMinutes} minutes?`,
          [
            { 
              text: 'Not Now', 
              style: 'cancel'
            },
            { 
              text: `Unlock for ${unblockMinutes}m`, 
              onPress: async () => {
                console.log('🔓 [RoutinesView] User confirmed unblock, calling toggleBlockingWithTimer...');
                const result = await toggleBlockingWithTimer(unblockMinutes);
                console.log('🔓 [RoutinesView] toggleBlockingWithTimer result:', result);
                if (result.success) {
                  Alert.alert(
                    'Apps Unblocked!',
                    `Your apps are now unblocked for ${unblockMinutes} minutes. They will be automatically blocked again when the timer ends.`
                  );
                } else {
                  Alert.alert('Error', result.error || 'Failed to unblock apps');
                }
              }
            }
          ]
        );
      }, 500);
    }
  };

  const handleToggleExpand = (routineId) => {
    setExpandedRoutines(prev => ({
      ...prev,
      [routineId]: !prev[routineId]
    }));
  };

  // Old task completion handler - DEPRECATED (now use focus mode)
  const handleCompleteTask = (routineId, taskIndex) => {
    // No-op: Task completion is now only handled through focus mode
    console.log('⚠️ [RoutinesView] handleCompleteTask called but ignored - use focus mode instead');
  };

  const handleCompleteRoutine = async (routine) => {
    console.log('🟡 [RoutinesView] handleCompleteRoutine called');
    console.log('🟡 [RoutinesView] routine:', routine?.name, 'id:', routine?.id);
    console.log('🟡 [RoutinesView] is_repeatable:', routine?.is_repeatable);
    console.log('🟡 [RoutinesView] onCompleteRoutine handler exists:', !!onCompleteRoutine);
    
    if (!onCompleteRoutine) {
      console.log('🔴 [RoutinesView] No onCompleteRoutine handler!');
      Alert.alert('Error', 'Completion handler not available');
      return;
    }
    
    try {
      // Check daily completion limit (Max 6 routines can EARN XP per day)
      const dailyXPLimit = 6; // Fixed at 6 for everyone
      const completedTodayCount = selectedDateCompletions.length;
      
      console.log('🟡 [RoutinesView] Daily limit check:', completedTodayCount, '/', dailyXPLimit);
      console.log('🟡 [RoutinesView] routine.is_repeatable:', routine.is_repeatable);
      
      // Show info alert if past XP limit, but STILL ALLOW completion
      const pastXPLimit = completedTodayCount >= dailyXPLimit;
      if (pastXPLimit && !routine.is_repeatable) {
        // Show info that this won't earn XP, but continue with completion
        Alert.alert(
          '📊 XP Limit Reached',
          `You've already earned XP from ${dailyXPLimit} routines today.\n\nYou can still complete unlimited routines, but only ${dailyXPLimit} will earn XP per day.\n\nThis routine will be marked complete but won't award XP.`,
          [
            { text: 'Cancel', style: 'cancel' },
            { 
              text: 'Complete Anyway', 
              style: 'default',
              onPress: () => continueWithCompletion(routine)
            }
          ]
        );
        return;
      }
      
      await continueWithCompletion(routine);
      
    } catch (error) {
      console.error('❌ [ROUTINE] Error:', error.message);
      // Only show alert for non-duplicate completion errors
      if (error.message !== 'Already completed today') {
        Alert.alert('Error', 'Failed to complete routine: ' + (error.message || 'Unknown error'));
      }
    }
  };
  
  // Separate function to continue with completion (called directly or after alert)
  const continueWithCompletion = async (routine) => {
    try {
      console.log('🟡 [RoutinesView] Calling onCompleteRoutine with routine.id:', routine.id);
      const result = await onCompleteRoutine(routine.id);
      console.log('🟡 [RoutinesView] onCompleteRoutine result:', JSON.stringify(result));
      
      console.log('🟡 [RoutinesView] Checking result.success:', result.success);
      
      if (result.success) {
        console.log('🟡 [RoutinesView] INSIDE result.success block');
        console.log('🟡 [RoutinesView] result.alreadyCompleted:', result.alreadyCompleted);
        
        // ALWAYS reload completions first to update the UI
        console.log('🟡 [RoutinesView] Forcing reload of completions...');
        console.log('🟡 [RoutinesView] Current userId:', userId);
        console.log('🟡 [RoutinesView] Current selectedDate:', selectedDate?.toISOString());
        
        try {
          await loadCompletionsForDate();
          console.log('🟡 [RoutinesView] loadCompletionsForDate completed');
        } catch (loadError) {
          console.error('� [RoutinesView] loadCompletionsForDate error:', loadError);
        }
        
        // Skip animations for already completed
        if (result.alreadyCompleted) {
          console.log('🟡 [RoutinesView] Already completed, skipping rest of flow');
          return;
        }
        
        // Clear the completed task indices for this routine
        setCompletedTaskIndices(prev => {
          const newIndices = { ...prev };
          delete newIndices[routine.id];
          return newIndices;
        });
        
        // Wait for database write
        console.log('🟡 [RoutinesView] Waiting for DB write...');
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Reload routines and completions
        console.log('🟡 [RoutinesView] Reloading routines...');
        if (loadRoutines) {
          await loadRoutines();
        }
        
        console.log('🟡 [RoutinesView] Reloading completions (1st call)...');
        await loadCompletionsForDate();
        await new Promise(resolve => setTimeout(resolve, 100));
        console.log('🟡 [RoutinesView] Reloading completions (2nd call)...');
        await loadCompletionsForDate();
        
        // Get actual rewards - XP already accounts for premium status from service
        // Premium = 100 XP, Free = 50 XP (handled in RoutineInteractionService)
        const xpEarned = result.xpEarned || (isPremium ? 100 : 50);
        const minutesAwarded = result.minutesAwarded || routine.screen_time_reward || 15;
        
        // Trigger the sequential animations
        if (animateRoutineCompletion) {
          await animateRoutineCompletion(xpEarned, minutesAwarded);
        }
      } else {
        // Silently ignore "Already completed today" errors
        if (result.error === 'Already completed today') {
          return;
        }
        throw new Error(result.error || 'Unknown error');
      }
      
    } catch (error) {
      console.error('❌ [ROUTINE] Error:', error.message);
      // Only show alert for non-duplicate completion errors
      if (error.message !== 'Already completed today') {
        Alert.alert('Error', 'Failed to complete routine: ' + (error.message || 'Unknown error'));
      }
    }
  };

  // Helper to format time in 12-hour format with AM/PM
  const formatTime = (timeStr) => {
    if (!timeStr) return '';
    let [hours, minutes] = timeStr.split(':');
    let hour = parseInt(hours, 10);
    let ampm = hour >= 12 ? 'PM' : 'AM';
    let displayHour = hour % 12;
    if (displayHour === 0) displayHour = 12;
    return `${displayHour}:${minutes.padStart(2, '0')} ${ampm}`;
  };
  
  // ... (getWeekDates, getAllScheduledRoutinesForDate, getRoutinesToDisplay, getDopamineForDate functions are unchanged) ...

  const getWeekDates = () => {
    const dates = [];
    // Go back 90 days to allow viewing historical data
    for (let i = -90; i <= 3; i++) {
      const date = new Date(today);
      date.setDate(today.getDate() + i);
      dates.push(date);
    }
    return dates;
  };

  const getAllScheduledRoutinesForDate = (date) => {
    const dayName = date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
    const dateStr = date.toISOString().split('T')[0]; // Get date in YYYY-MM-DD format
    
  // Filter routines that are active and existed on this date
  const scheduled = routines.filter(routine => {
      // Check if routine existed on this date (created_at is before or on this date)
      const routineCreatedDate = new Date(routine.created_at);
      routineCreatedDate.setHours(0, 0, 0, 0);
      const selectedDateOnly = new Date(date);
      selectedDateOnly.setHours(0, 0, 0, 0);
      
      if (routineCreatedDate > selectedDateOnly) {
        return false; // Routine didn't exist yet on this date
      }
      
      // Check if routine is scheduled for this day of the week
      const days = routine.active_days || routine.activeDays || [];
      const activeDays = Array.isArray(days) && days.length > 0 
        ? days 
        : ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
      
      return activeDays.includes(dayName);
    });

    return scheduled;
  };

  const getRoutinesToDisplay = (date, scheduledRoutines) => {
    let filteredRoutines = [...scheduledRoutines];
    
    // Determine if viewing today
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    const isFuture = date > now;

    // Apply filter logic
    if (routineViewFilter === 'completed') {
      // Show only completed routines (green)
      filteredRoutines = filteredRoutines.filter(r => selectedDateCompletions.includes(r.id));
    } else if (routineViewFilter === 'repeatable') {
      // Show only repeatable routines (both completed and incomplete)
      filteredRoutines = filteredRoutines.filter(r => r.is_repeatable === true);
    } else if (routineViewFilter === 'hidden') {
      // Show only hidden routines (only for today)
      if (isToday) {
        filteredRoutines = filteredRoutines.filter(r => r.is_hidden);
      } else {
        // No hidden routines to show for past/future days
        filteredRoutines = [];
      }
    } else if (routineViewFilter === 'in-progress') {
      // Show only routines in their time window (not completed, not late)
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      
      filteredRoutines = filteredRoutines.filter(r => {
        // Don't show completed ones
        if (selectedDateCompletions.includes(r.id)) return false;
        
        // Don't show hidden ones (only applies to today)
        if (isToday && r.is_hidden) return false;
        
        // Only for TODAY
        if (!isToday) return false;
        
        const [startHour, startMin] = (r.start_time || r.startTime || '00:00').split(':').map(Number);
        const [endHour, endMin] = (r.end_time || r.endTime || '23:59').split(':').map(Number);
        const startMinutes = startHour * 60 + startMin;
        const endMinutes = endHour * 60 + endMin;
        
        // In time window
        return currentMinutes >= startMinutes && currentMinutes <= endMinutes;
      });
    } else {
      // 'all' filter - exclude hidden routines ONLY for today
      if (isToday) {
        filteredRoutines = filteredRoutines.filter(r => !r.is_hidden);
      }
      // For future/past days, show all routines (including ones that would be hidden today)
      // Show both incomplete and completed routines - completed ones will be pinned at bottom via sorting
    }

    // Return filtered routines (sorting done after this function call)
    return filteredRoutines;
  };
  
  const getDopamineForDate = (date) => {
    const dayName = date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
    
    return dopamineSchedules.filter(schedule => {
      const days = schedule.active_days || [];
      return days.includes(dayName);
    }).sort((a, b) => {
      const timeA = (a.start_time || '00:00').replace(':', '');
      const timeB = (b.start_time || '00:00').replace(':', '');
      return timeA - timeB;
    });
  };

  const getRoutineStatus = (routine) => {
    // If selected date is in the future, always show as upcoming
    if (!selectedDate || selectedDate > today) {
      return 'upcoming'; 
    }
    
    // Check if routine was completed on the selected date
    const isCompletedOnSelectedDate = selectedDateCompletions.includes(routine.id);
    
    if (isCompletedOnSelectedDate) {
      return 'completed';
    }
    
    // For past dates, if not completed, show as missed (red indicator)
    if (selectedDate.toDateString() !== today.toDateString()) {
      return 'missed'; // New status for incomplete past routines
    }

    // Only for TODAY: check time-based status
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const [startHour, startMin] = (routine.start_time || routine.startTime || '00:00').split(':').map(Number);
    const [endHour, endMin] = (routine.end_time || routine.endTime || '00:00').split(':').map(Number);
    const startMinutes = startHour * 60 + startMin;
    const endMinutes = endHour * 60 + endMin;
    
    if (currentMinutes > endMinutes) {
      return 'late';
    } else if (currentMinutes >= startMinutes && currentMinutes <= endMinutes) {
      return 'current';
    } else {
      return 'upcoming';
    }
  };

  const weekDates = getWeekDates();
  
  // Create ref for calendar scroll
  const calendarScrollRef = useRef(null);
  
  // Auto-center to today when selected
  const handleDateSelect = (date) => {
    setSelectedDate(date);
    
    // If today is selected, scroll to center it
    if (date.toDateString() === today.toDateString()) {
      setTimeout(() => {
        if (calendarScrollRef.current) {
          // Today is at index 90 (90 days back + 90 = 180 total days, day 90 is today)
          const todayIndex = 90;
          const estimatedScrollPosition = todayIndex * 40; // Each day button ~40px wide
          calendarScrollRef.current.scrollTo({ 
            x: estimatedScrollPosition, 
            animated: true 
          });
        }
      }, 0);
    }
  };
  
  // Function to determine routine arrow indicator status
  const getRoutineIndicatorStatus = (routine, isCompleted, allTasksCompleted = false, isFirstIncomplete = false) => {
    const isToday = selectedDate.toDateString() === today.toDateString();
    
    // Only show indicators for today's routines
    if (!isToday) {
      return null;
    }
    
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const [startHour, startMin] = (routine.start_time || routine.startTime || '00:00').split(':').map(Number);
    const [endHour, endMin] = (routine.end_time || routine.endTime || '00:00').split(':').map(Number);
    const startMinutes = startHour * 60 + startMin;
    const endMinutes = endHour * 60 + endMin;
    
    // ✅ PRIORITY 1: If completed in Supabase OR all tasks are completed locally, show green arrow
    if (isCompleted || allTasksCompleted) {
      return 'completed'; // Green arrow - completion in Supabase or all tasks done locally
    }
    
    // ✅ PRIORITY 2: Check if routine is currently happening (within time window) AND NOT completed - WHITE ARROW
    if (currentMinutes >= startMinutes && currentMinutes <= endMinutes) {
      return 'current'; // White arrow (currently in progress, not yet completed)
    }
    
    // ✅ PRIORITY 3: If this is the first incomplete routine and no other routine has an active arrow, show white arrow
    if (isFirstIncomplete) {
      return 'current'; // White arrow (guide user to next routine to complete)
    }
    
    // ✅ PRIORITY 4: Check if routine is outside its time window and not completed - RED ARROW
    if (currentMinutes > endMinutes) {
      return 'late'; // Red arrow (late/missed - outside time window and not completed)
    }
    
    // Routine hasn't started yet - no arrow shown
    if (currentMinutes < startMinutes) {
      return null; // No arrow - not time yet
    }
    
    return null;
  };
  
  const allScheduledRoutines = getAllScheduledRoutinesForDate(selectedDate);
  const dayRoutinesUnsorted = getRoutinesToDisplay(selectedDate, allScheduledRoutines);
  
  // 🆕 Sort with active routine at top (done here to ensure activeRoutineId is current)
  const dayRoutines = [...dayRoutinesUnsorted].sort((a, b) => {
    // PRIORITY 1: Active routine (focus mode) always goes to the TOP
    if (activeRoutineId === a.id) return -1;
    if (activeRoutineId === b.id) return 1;
    
    // Separate completed and incomplete routines
    const aCompleted = selectedDateCompletions.includes(a.id);
    const bCompleted = selectedDateCompletions.includes(b.id);
    
    // Completed routines go to the bottom
    if (aCompleted && !bCompleted) return 1;
    if (!aCompleted && bCompleted) return -1;
    
    // Sort by time within each group
    const timeA = (a.start_time || a.startTime || '00:00').replace(':', '');
    const timeB = (b.start_time || b.startTime || '00:00').replace(':', '');
    return parseInt(timeA) - parseInt(timeB);
  });
  
  const dayDopamine = getDopamineForDate(selectedDate);
  
  // 🔥 NO LIMITS: Display all routines
  const isPremium = profile?.tier === 'premium' || profile?.is_premium;
  const missionLimit = isPremium ? 10 : 5;
  
  // 🎯 SEPARATE ROUTINES INTO ACTIVE AND COMPLETED SECTIONS
  // 🆕 For 'repeatable' filter, we keep all in one list (no separation)
  const isRepeatableFilter = routineViewFilter === 'repeatable';
  const activeRoutines = isRepeatableFilter 
    ? dayRoutines // Show ALL repeatable routines in one list
    : dayRoutines.filter(routine => !selectedDateCompletions.includes(routine.id));
  const completedRoutinesForDay = isRepeatableFilter 
    ? [] // Empty - we don't show a separate completed section for repeatable view
    : dayRoutines.filter(routine => selectedDateCompletions.includes(routine.id));
  
  // Show ALL routines, no slicing
  const displayedRoutines = dayRoutines;
  const displayedDopamine = dayDopamine.slice(0, missionLimit);
  
  // Check if there are more than what's displayed
  const hasMoreRoutines = false; // Never show "more" button for routines
  const hasMoreDopamine = dayDopamine.length > missionLimit;
  
  // Check if there are any red arrows (late/missed routines) on screen
  const hasRedArrows = displayedRoutines.some(routine => {
    const isCompleted = selectedDateCompletions.includes(routine.id);
    const indicatorStatus = getRoutineIndicatorStatus(routine, isCompleted, false);
    return indicatorStatus === 'late';
  });
  
  // Track if HP penalty has been applied for this day
  const hpPenaltyRef = useRef(false);
  
  // Apply HP penalty if red arrows exist
  useEffect(() => {
    const isToday = selectedDate?.toDateString() === today.toDateString();
    
    if (isToday && hasRedArrows && profile?.hp !== undefined && !hpPenaltyRef.current) {
      hpPenaltyRef.current = true;
      
      // Decrease HP by 20
      const newHP = Math.max(0, profile.hp - 20);
      // TODO: Call API/Supabase to update user HP
      
      // Optional: Show visual feedback to user
      Alert.alert(
        '⚠️ Missed Routine!',
        'You have incomplete routines outside their time window.\nHP decreased by 20'
      );
    }
  }, [hasRedArrows, selectedDate, today]);

  const dopamineColors = {
    social_media: '#E1306C',
    dating_apps: '#FF4458',
    texting: '#00D9FF',
    streaming: '#9146FF',
    partying: '#FF8C00',
    other: '#808080',
  };

  const dopamineIcons = {
    social_media: 'instagram',
    dating_apps: 'heart',
    texting: 'comments',
    streaming: 'tv',
    partying: 'glass-cheers',
    other: 'ellipsis-h',
  };

  // Auto-focus to today when component mounts or comes into focus
  useEffect(() => {
    // Small delay to ensure scroll ref is ready
    setTimeout(() => {
      if (calendarScrollRef.current) {
        const todayIndex = 90;
        const estimatedScrollPosition = todayIndex * 40;
        calendarScrollRef.current.scrollTo({ 
          x: estimatedScrollPosition, 
          animated: false 
        });
      }
    }, 50);
  }, []);

  // Determine focus mode accent color based on background
  // Pastel background needs a darker color for contrast
  // Pixel Dreams uses white accent
  const isPastelTheme = currentBackground?.id === 'pastel';
  const isPixelTheme = currentBackground?.id === 'pixel';
  const focusModeColor = isPastelTheme ? '#9933ff' : isPixelTheme ? '#ffffff' : '#00ff88'; // Purple for pastel, white for pixel, green for others

  return (
    <View style={styles.container}>
      {/* ============================================ */}
      {/* FOCUS MODE GLOBAL TIMER DISPLAY */}
      {/* Shows between calendar and routine toggle when active */}
      {/* ============================================ */}
      {activeRoutineId && activeRoutineData && (
        <View style={[styles.focusTimerContainer, { borderColor: focusModeColor + '60', backgroundColor: theme.cardBg }]}>
          {/* Timer Header */}
          <View style={styles.focusTimerHeader}>
            <FontAwesome5 name="stopwatch" size={14} color={focusModeColor} />
            <Text style={[styles.focusTimerLabel, { color: focusModeColor }]}>
              FOCUS MODE {isPaused ? '(PAUSED)' : ''}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {/* Pause/Resume Button */}
              <TouchableOpacity
                style={[styles.cancelFocusButton, { 
                  backgroundColor: isPaused ? focusModeColor + '30' : 'transparent',
                  borderColor: focusModeColor + '60',
                }]}
                onPress={togglePause}
              >
                <FontAwesome5 
                  name={isPaused ? "play" : "pause"} 
                  size={12} 
                  color={focusModeColor} 
                />
              </TouchableOpacity>
              {/* Cancel Button */}
              <TouchableOpacity
                style={styles.cancelFocusButton}
                onPress={() => {
                  Alert.alert(
                    '❌ Cancel Focus Mode?',
                    'Your timer progress will be saved but marked as incomplete.',
                    [
                      { text: 'Keep Going', style: 'cancel' },
                      { text: 'Cancel', style: 'destructive', onPress: cancelFocusMode }
                    ]
                  );
                }}
              >
                <FontAwesome5 name="times" size={12} color="#ff4757" />
              </TouchableOpacity>
            </View>
          </View>
          
          {/* Routine Name */}
          <Text style={[styles.focusRoutineName, { color: theme.textPrimary }]} numberOfLines={1}>
            {activeRoutineData.name}
          </Text>
          
          {/* Main Timer Display */}
          <Animated.View style={[
            styles.focusTimerDisplay,
            { 
              transform: [{ scale: timerPulseAnim }],
              borderColor: focusModeColor,
            }
          ]}>
            <Text style={[styles.focusTimerText, { color: focusModeColor }]}>
              {formatTimerDisplay(routineElapsedSeconds)}
            </Text>
          </Animated.View>
          
          {/* Step Progress */}
          {activeRoutineData.tasks && activeRoutineData.tasks.length > 0 && (
            <View style={styles.focusStepProgress}>
              <Text style={[styles.focusStepText, { color: theme.textAccent }]}>
                STEP {Math.min(currentStepIndex + 1, activeRoutineData.tasks.length)} OF {activeRoutineData.tasks.length}
              </Text>
              <View style={styles.focusProgressDots}>
                {activeRoutineData.tasks.map((_, idx) => (
                  <View 
                    key={idx}
                    style={[
                      styles.focusProgressDot,
                      { 
                        backgroundColor: idx < currentStepIndex 
                          ? focusModeColor 
                          : idx === currentStepIndex 
                            ? focusModeColor + '60'
                            : theme.cardBorder,
                        borderColor: idx === currentStepIndex ? focusModeColor : 'transparent',
                      }
                    ]} 
                  />
                ))}
              </View>
            </View>
          )}
          
          {/* Current Step Name & Complete Button */}
          {activeRoutineData.tasks && activeRoutineData.tasks.length > 0 && currentStepIndex < activeRoutineData.tasks.length && (
            <View style={styles.focusCurrentStepContainer}>
              <Text style={[styles.focusCurrentStepName, { color: theme.textSecondary }]} numberOfLines={2}>
                {activeRoutineData.tasks[currentStepIndex]}
              </Text>
              <TouchableOpacity
                style={[styles.focusCompleteButton, { 
                  backgroundColor: focusModeColor,
                  opacity: isPaused ? 0.5 : 1,
                }]}
                onPress={() => completeStepInFocusMode(currentStepIndex)}
                disabled={isPaused}
              >
                <FontAwesome5 name="check" size={14} color="#000" />
                <Text style={styles.focusCompleteButtonText}>COMPLETE STEP</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {/* Routines Cards */}
      <View style={styles.cardsContainer}>
        {displayedRoutines.length === 0 && displayedDopamine.length === 0 ? (
          <TouchableOpacity 
            style={[styles.emptyState, { borderColor: theme.cardBorder, backgroundColor: theme.cardBg }]}
            onPress={onAddRoutine}
          >
            <FontAwesome5 
              name="redo"
              size={32}
              color={theme.textPrimary}
              style={{
                textShadowColor: theme.cardShadow,
                textShadowOffset: { width: 0, height: 0 },
                textShadowRadius: 20,
                marginBottom: 12,
              }}
            />
            <Text style={[styles.emptyStateText, { color: theme.textAccent }]}> 
              NO ROUTINES
            </Text>
            <Text style={[styles.emptyStateSubtext, { color: theme.textSecondary }]}> 
              Tap to create a routine
            </Text>
          </TouchableOpacity>
        ) : (
          <>
            {/* 🎯 ACTIVE ROUTINES SECTION */}
            {activeRoutines.length > 0 && (
              <>
                {activeRoutines.map((routine, index) => {
                  // Match routine type by name (case-insensitive) - first check user attributes, then fall back to ROUTINE_CATEGORIES
                  let routineAttribute = availableAttributes.find(attr => 
                    attr.name?.toLowerCase() === routine.type?.toLowerCase()
                  );
                  
                  // If not found in user attributes, check ROUTINE_CATEGORIES constant
                  if (!routineAttribute && routine.type) {
                    const categoryMatch = ROUTINE_CATEGORIES.find(cat => 
                      cat.id?.toLowerCase() === routine.type?.toLowerCase() ||
                      cat.name?.toLowerCase() === routine.type?.toLowerCase()
                    );
                    if (categoryMatch) {
                      routineAttribute = {
                        icon: categoryMatch.icon,
                        color: categoryMatch.color,
                        name: categoryMatch.name
                      };
                    }
                  }
                  
                  // Check if completed on the selected date (works for past, present, and future)
                  const isCompleted = selectedDateCompletions.includes(routine.id);
                  
                  // 🔥 NEW: Determine if this is the first incomplete routine (to always show arrow)
                  const isFirstIncomplete = activeRoutines.findIndex((r) => {
                    const rCompleted = selectedDateCompletions.includes(r.id);
                    return !rCompleted;
                  }) === index;
                  
                  // 🔥 NEW: Check if ANY routine has a 'current' or 'late' status (active arrow)
                  const hasActiveArrow = activeRoutines.some((r) => {
                    const rCompleted = selectedDateCompletions.includes(r.id);
                    const tempStatus = getRoutineIndicatorStatus(r, rCompleted, false, false);
                    return tempStatus === 'current' || tempStatus === 'late';
                  });
                  
                  const categoryIcon = routineAttribute?.icon || 'clipboard';
                  const categoryColor = routineAttribute?.color || currentBackground?.accentColor || '#00d9ff';
                  const status = getRoutineStatus(routine);
                  const isMissed = status === 'missed'; // Track if this is a missed past routine
                  
                  // Get arrow indicator status based on completion and time
                  // Pass isFirstIncomplete only if no other routine has an active arrow
                  const indicatorStatus = getRoutineIndicatorStatus(
                    routine, 
                    isCompleted, 
                    false, 
                    !hasActiveArrow && isFirstIncomplete
                  );
                  
                  // 🔥 UPDATED: Allow clicking for today AND future dates (for planning/editing)
                  const isToday = selectedDate.toDateString() === today.toDateString();
                  const isFuture = selectedDate > today;
                  // When focus mode is active, only the active routine is interactive
                  const isLockedByFocusMode = activeRoutineId && activeRoutineId !== routine.id;
                  const isInteractive = (isToday || isFuture) && !isLockedByFocusMode;
                  
                  // Check if this routine is the active one in focus mode
                  const isActiveInFocusMode = activeRoutineId === routine.id;
                  
                  return (
                    <View key={routine.id} style={{ position: 'relative', opacity: isLockedByFocusMode ? 0.4 : 1 }}>
                      <RoutineCard
                        routine={routine}
                        isExpanded={expandedRoutines[routine.id] || false}
                        completedTaskIndices={isActiveInFocusMode ? (completedTaskIndices[routine.id] || []) : []}
                        isCompleted={isCompleted}
                        isMissed={isMissed}
                        isInteractive={isInteractive}
                        completionCount={routineCompletionCounts[routine.id] || 0}
                        streak={routine.routine_streak || 0}
                        selectedDate={selectedDate}
                        currentBackground={currentBackground}
                        isPremium={isPremium}
                        onToggleExpand={() => handleToggleExpand(routine.id)}
                        onCompleteTask={(taskIndex) => {
                          // Only allow task completion in focus mode
                          if (isActiveInFocusMode) {
                            completeStepInFocusMode(taskIndex);
                          }
                        }}
                        onUndoTask={(taskIndex) => {
                          // Only allow undo in focus mode
                          if (isActiveInFocusMode) {
                            undoStepInFocusMode(taskIndex);
                          }
                        }}
                        onEdit={() => {
                        }}
                        onDelete={(routineId) => {
                        }}
                        onComplete={() => handleCompleteRoutineWithTimer(routine)}
                        onUnlockScreentime={() => handleUnlockScreentime(routine)}
                        categoryData={{
                          icon: categoryIcon,
                          color: categoryColor,
                          name: routine.type?.toUpperCase() || 'ROUTINE'
                        }}
                        onRoutinePress={onRoutinePress}
                        // Focus Mode Props
                        isActiveInFocusMode={isActiveInFocusMode}
                        isLockedByFocusMode={isLockedByFocusMode}
                        focusModeActive={!!activeRoutineId}
                        onStartFocusMode={() => startFocusMode(routine)}
                        currentFocusStepIndex={isActiveInFocusMode ? currentStepIndex : null}
                        stepTimes={isActiveInFocusMode ? stepTimes : {}}
                        stepStartTime={isActiveInFocusMode ? stepStartTime : null}
                        routineElapsedSeconds={isActiveInFocusMode ? routineElapsedSeconds : 0}
                        averageStepTimes={isActiveInFocusMode ? (averageStepTimes[routine.id] || {}) : {}}
                      />
                    </View>
                  );
                })}
              </>
            )}

            {/* 🎯 COMPLETED ROUTINES SECTION - Hidden for repeatable filter */}
            {completedRoutinesForDay.length > 0 && !isRepeatableFilter && (
              <>
                <Text style={[styles.sectionHeader, styles.completedSectionHeader, { color: '#00ff88' }]}>
                  ✓ COMPLETED ({completedRoutinesForDay.length})
                </Text>
                {completedRoutinesForDay.map((routine, index) => {
                  // Match routine type by name (case-insensitive) - first check user attributes, then fall back to ROUTINE_CATEGORIES
                  let routineAttribute = availableAttributes.find(attr => 
                    attr.name?.toLowerCase() === routine.type?.toLowerCase()
                  );
                  
                  // If not found in user attributes, check ROUTINE_CATEGORIES constant
                  if (!routineAttribute && routine.type) {
                    const categoryMatch = ROUTINE_CATEGORIES.find(cat => 
                      cat.id?.toLowerCase() === routine.type?.toLowerCase() ||
                      cat.name?.toLowerCase() === routine.type?.toLowerCase()
                    );
                    if (categoryMatch) {
                      routineAttribute = {
                        icon: categoryMatch.icon,
                        color: categoryMatch.color,
                        name: categoryMatch.name
                      };
                    }
                  }
                  
                  // Check if completed on the selected date (works for past, present, and future)
                  const isCompleted = true; // Always true in this section
                  
                  const categoryIcon = routineAttribute?.icon || 'clipboard';
                  const categoryColor = routineAttribute?.color || currentBackground?.accentColor || '#00d9ff';
                  const status = getRoutineStatus(routine);
                  const isMissed = status === 'missed';
                  
                  const isToday = selectedDate.toDateString() === today.toDateString();
                  const isFuture = selectedDate > today;
                  // Completed routines are locked during focus mode
                  const isLockedByFocusMode = !!activeRoutineId;
                  const isInteractive = (isToday || isFuture) && !isLockedByFocusMode;
                  
                  return (
                    <View key={routine.id} style={{ position: 'relative', opacity: isLockedByFocusMode ? 0.4 : 1 }}>
                      <RoutineCard
                        routine={routine}
                        isExpanded={expandedRoutines[routine.id] || false}
                        completedTaskIndices={[]}
                        isCompleted={isCompleted}
                        isMissed={isMissed}
                        isInteractive={isInteractive}
                        completionCount={routineCompletionCounts[routine.id] || 0}
                        streak={routine.routine_streak || 0}
                        selectedDate={selectedDate}
                        currentBackground={currentBackground}
                        isPremium={isPremium}
                        onToggleExpand={() => handleToggleExpand(routine.id)}
                        onCompleteTask={(taskIndex) => handleCompleteTask(routine.id, taskIndex)}
                        onEdit={() => {
                        }}
                        onDelete={(routineId) => {
                        }}
                        onComplete={() => handleCompleteRoutineWithTimer(routine)}
                        onUnlockScreentime={() => handleUnlockScreentime(routine)}
                        categoryData={{
                          icon: categoryIcon,
                          color: categoryColor,
                          name: routine.type?.toUpperCase() || 'ROUTINE'
                        }}
                        onRoutinePress={onRoutinePress}
                        // Focus Mode Props - 🆕 Enable START AGAIN for repeatable routines
                        isActiveInFocusMode={false}
                        isLockedByFocusMode={isLockedByFocusMode}
                        focusModeActive={!!activeRoutineId}
                        onStartFocusMode={routine.is_repeatable ? () => handleStartAgainRepeatable(routine) : undefined}
                        currentFocusStepIndex={null}
                        stepTimes={{}}
                        routineElapsedSeconds={0}
                      />
                    </View>
                  );
                })}
              </>
            )}

            {/* Show message if more routines exist */}
            {hasMoreRoutines && (
              <TouchableOpacity 
                style={[styles.limitWarning, { borderColor: theme.cardBorder, backgroundColor: theme.cardBg }]}
                onPress={() => {
                  Alert.alert(
                    '📊 Maximum Routines Displayed',
                    `You have ${dayRoutines.length} total routines today.\n\nShowing maximum of ${routineLimit} on screen for focus and consistency.\n\nAll ${routineLimit} can earn XP when completed!`,
                    [
                      { text: 'OK', style: 'default' }
                    ]
                  );
                }}
              >
                <FontAwesome5 name="info-circle" size={14} color={theme.textAccent} />
                <Text style={[styles.limitWarningText, { color: theme.textAccent }]}>
                  +{dayRoutines.length - routineLimit} more routines (max {routineLimit} displayed)
                </Text>
              </TouchableOpacity>
            )}

            {/* Dopamine Schedules */}
            {displayedDopamine.map((schedule) => {
              const scheduleColor = dopamineColors[schedule.distraction_category] || currentBackground?.accentColor || '#00d9ff';
              const scheduleIcon = dopamineIcons[schedule.distraction_category] || 'mobile-alt';
              
              return (
                <TouchableOpacity
                  key={schedule.id}
                  style={[
                    styles.routineCard,
                    { borderColor: scheduleColor + '60' }
                  ]}
                  onPress={() => onDopaminePress(schedule)}
                >
                  <View style={styles.routineCardHeader}>
                    <View style={[styles.routineIcon, { backgroundColor: scheduleColor + '20' }]}>
                      <FontAwesome5 name={scheduleIcon} size={18} color={scheduleColor} />
                    </View>
                    <View style={styles.routineInfo}>
                      <Text style={[styles.routineTitle, { color: scheduleColor }]}>
                        {schedule.name}
                      </Text>
                      <Text style={[styles.routineSubtitle, { color: theme.textSecondary }]}>
                        Distraction
                      </Text>
                    </View>
                    <View style={styles.routineTimeContainer}>
                      <Text style={[styles.routineTime, { color: scheduleColor }]}>
                        {schedule.start_time}
                      </Text>
                      <Text style={[styles.routineTimeSeparator, { color: theme.textSecondary }]}>
                        →
                      </Text>
                      <Text style={[styles.routineTime, { color: scheduleColor }]}>
                        {schedule.end_time}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.deleteButton}
                      onPress={(e) => {
                        e.stopPropagation();
                        onDeleteDopamine(schedule.id);
                      }}
                    >
                      <FontAwesome5 name="trash" size={12} color="#ff6666" />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            })}
            
            {/* Show message if more dopamine schedules exist */}
            {hasMoreDopamine && (
              <TouchableOpacity 
                style={[styles.limitWarning, { borderColor: theme.cardBorder, backgroundColor: theme.cardBg }]}
                onPress={() => {
                  Alert.alert(
                    isPremium ? '🎯 All Objectives' : '🎯 Daily Limit Reached',
                    isPremium 
                      ? `You have ${dayDopamine.length} total objectives today.\nShowing ${missionLimit} on screen.`
                      : `Free version: ${missionLimit} objectives per day\n\nYou have ${dayDopamine.length} objectives scheduled.\n\n🎯 Upgrade to PREMIUM for:\n• 10 routines per day\n• 10 objectives per day\n• 2x XP gains`,
                    [
                      { text: 'OK', style: 'default' },
                      ...((!isPremium) ? [{ text: 'Upgrade', style: 'default', onPress: () => {
                      }}] : [])
                    ]
                  );
                }}
              >
                <FontAwesome5 name="info-circle" size={14} color={theme.textAccent} />
                <Text style={[styles.limitWarningText, { color: theme.textAccent }]}>
                  +{dayDopamine.length - missionLimit} more objectives (Premium: View all)
                </Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
    </View>
  );
}

// FULL STYLESHEET DEFINITION 
const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  // ============================================
  // FOCUS MODE TIMER STYLES
  // ============================================
  focusTimerContainer: {
    marginBottom: IS_TABLET ? 20 : 16,
    padding: IS_TABLET ? 20 : 16,
    borderRadius: IS_TABLET ? 20 : 16,
    borderWidth: 2,
    backgroundColor: '#000',
    shadowColor: '#00ff88',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 8,
  },
  focusTimerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: IS_TABLET ? 10 : 8,
    marginBottom: IS_TABLET ? 10 : 8,
    width: '100%',
  },
  focusTimerLabel: {
    fontSize: IS_TABLET ? 13 : 11,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 2,
    flex: 1,
  },
  cancelFocusButton: {
    padding: IS_TABLET ? 10 : 8,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 71, 87, 0.2)',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  focusRoutineName: {
    fontSize: IS_TABLET ? 16 : 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    textAlign: 'center',
    marginBottom: IS_TABLET ? 14 : 12,
    letterSpacing: 0.5,
  },
  focusTimerDisplay: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: IS_TABLET ? 20 : 16,
    paddingHorizontal: IS_TABLET ? 28 : 24,
    borderRadius: IS_TABLET ? 14 : 12,
    borderWidth: 2,
    backgroundColor: 'rgba(0, 255, 136, 0.1)',
    marginBottom: IS_TABLET ? 14 : 12,
  },
  focusTimerText: {
    fontSize: IS_TABLET ? 48 : 42,
    fontWeight: '900',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 3,
    textShadowColor: '#00ff88',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 15,
  },
  focusStepProgress: {
    alignItems: 'center',
    gap: IS_TABLET ? 10 : 8,
  },
  focusStepText: {
    fontSize: IS_TABLET ? 12 : 10,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.5,
  },
  focusProgressDots: {
    flexDirection: 'row',
    gap: IS_TABLET ? 8 : 6,
  },
  focusProgressDot: {
    width: IS_TABLET ? 12 : 10,
    height: IS_TABLET ? 12 : 10,
    borderRadius: IS_TABLET ? 6 : 5,
    borderWidth: 1.5,
  },
  focusCurrentStepContainer: {
    marginTop: IS_TABLET ? 12 : 10,
    alignItems: 'center',
    gap: IS_TABLET ? 10 : 8,
    paddingHorizontal: IS_TABLET ? 12 : 8,
  },
  focusCurrentStepName: {
    fontSize: IS_TABLET ? 13 : 11,
    fontWeight: '600',
    textAlign: 'center',
    opacity: 0.8,
  },
  focusCompleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: IS_TABLET ? 12 : 10,
    paddingHorizontal: IS_TABLET ? 24 : 20,
    borderRadius: IS_TABLET ? 12 : 10,
    minWidth: IS_TABLET ? 180 : 160,
  },
  focusCompleteButtonText: {
    color: '#000',
    fontSize: IS_TABLET ? 13 : 11,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  // ============================================
  sectionHeader: {
    fontSize: IS_TABLET ? 13 : 11,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginTop: IS_TABLET ? 10 : 8,
    marginBottom: IS_TABLET ? 14 : 12,
    paddingHorizontal: 4,
    fontFamily: 'Orbitron_700Bold',
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  completedSectionHeader: {
    marginTop: IS_TABLET ? 24 : 20, // Extra spacing before completed section
  },
  toggleButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: IS_TABLET ? 8 : 6,
    paddingHorizontal: IS_TABLET ? 8 : 6,
    borderRadius: IS_TABLET ? 12 : 10,
    borderWidth: 1,
    backgroundColor: '#000',
    gap: IS_TABLET ? 6 : 4,
    minWidth: 0,
    maxWidth: '100%',
    shadowColor: '#00d9ff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 3,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: IS_TABLET ? 14 : 12,
    marginBottom: IS_TABLET ? 18 : 16,
  },
  toggleButtonText: {
    flex: 1,
    fontSize: IS_TABLET ? 12 : 10,
    fontWeight: '700',
    letterSpacing: 0.2,
    marginLeft: IS_TABLET ? 6 : 4,
    textAlign: 'left',
    includeFontPadding: false,
    paddingVertical: 0,
    paddingHorizontal: 0,
    lineHeight: IS_TABLET ? 16 : 14,
  },
  cardsContainer: {
    width: '100%',
    flex: 1,
    gap: IS_TABLET ? 14 : 12,
  },
  routineCard: {
    backgroundColor: '#000',
    borderRadius: IS_TABLET ? 14 : 12,
    padding: IS_TABLET ? 18 : 14,
    marginBottom: IS_TABLET ? 14 : 12,
    borderWidth: 2,
    borderColor: '#00fff7',
    shadowColor: '#00fff7',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  },
  routineCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 10 : 8,
  },
  routineInfo: {
    flex: 1,
  },
  routineTitle: {
    fontSize: IS_TABLET ? 17 : 15,
    fontWeight: '700',
    marginBottom: 0,
    color: '#fff',
    textShadowColor: '#00fff7',
    textShadowOffset: {width: 0, height: 0},
    textShadowRadius: 8,
  },
  routineSubtitle: {
    fontSize: IS_TABLET ? 15 : 13,
  },
  routineTimeContainer: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: IS_TABLET ? 10 : 8,
  },
  timeSchedule: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: IS_TABLET ? 6 : 4,
  },
  quickViewButton: {
    padding: IS_TABLET ? 10 : 8,
    borderRadius: IS_TABLET ? 24 : 20,
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  routineTime: {
    fontSize: IS_TABLET ? 16 : 14,
    fontWeight: '600',
  },
  routineTimeSeparator: {
    fontSize: IS_TABLET ? 16 : 14,
  },
  statusDot: {
    width: IS_TABLET ? 14 : 12,
    height: IS_TABLET ? 14 : 12,
    borderRadius: IS_TABLET ? 7 : 6,
    marginLeft: IS_TABLET ? 14 : 12,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
  },
  deleteButton: {
    marginLeft: IS_TABLET ? 10 : 8,
    padding: IS_TABLET ? 10 : 8,
  },
  emptyState: {
    padding: IS_TABLET ? 48 : 40,
    alignItems: 'center',
    borderRadius: IS_TABLET ? 14 : 12,
    borderWidth: 1,
    borderStyle: 'solid',
    backgroundColor: '#000',
    shadowColor: '#00d9ff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 5,
  },
  emptyStateText: {
    fontSize: IS_TABLET ? 17 : 15,
    fontWeight: '700',
    marginBottom: IS_TABLET ? 6 : 4,
    textAlign: 'center',
  },
  emptyStateSubtext: {
    fontSize: IS_TABLET ? 14 : 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  sideArrowIndicator: {
    position: 'absolute',
    left: IS_TABLET ? -48 : -40,
    top: '50%',
    marginTop: IS_TABLET ? -24 : -20,
    width: IS_TABLET ? 42 : 36,
    height: IS_TABLET ? 42 : 36,
    borderRadius: IS_TABLET ? 21 : 18,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    borderWidth: 2,
    borderColor: '#000',
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 12,
  },
  currentArrow: {
    borderWidth: 2.5,
    borderColor: '#000',
    shadowRadius: 16,
  },
  limitWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 12 : 10,
    padding: IS_TABLET ? 14 : 12,
    marginBottom: IS_TABLET ? 14 : 12,
    borderRadius: IS_TABLET ? 14 : 12,
    borderWidth: 1.5,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderStyle: 'dashed',
  },
  limitWarningText: {
    fontSize: IS_TABLET ? 14 : 12,
    fontWeight: '600',
    flex: 1,
  },

});