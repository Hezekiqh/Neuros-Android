import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  SafeAreaView,
  ScrollView,
  Dimensions,
  AppState,
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { useBackground } from '../../BackgroundContext';
import { useUser } from '../../UserContext';
import { useScreenTime } from '../ScreenTime/ScreenTimeContext';
import { supabase } from '../../Superbase/supabaseClient';
import { fonts } from '../../../utils/fonts';
import ExitRoutineModal from './ExitRoutineModal';
import { completeFocusedRoutine } from './services/RoutineInteractionService';
import { startRoutineTimer, updateRoutineTimer, completeRoutineTimer, cancelRoutineTimer } from '../ScreenTime/services/routineTimerService';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Using Orbitron font families to match OnboardingScreen
const FONT = {
  TITLE: fonts.orbitronBold,
  BUTTON: fonts.orbitronBold,
  REGULAR: fonts.orbitronRegular,
  BLACK: fonts.orbitronBlack,
  BOLD: fonts.orbitronBold,
};

export default function RoutineRunnerScreen({ navigation, route }) {
  const { routine, onComplete } = route.params; // Get optional callback from params
  const { currentBackground } = useBackground();
  const { profile, updateXP } = useUser();
  const { awardScreenTime, awardScreenTimeWithUnblockPrompt, refreshFocusTime } = useScreenTime();
  
  // Detect light themes (Minimal White, Pastel)
  const isMinimalWhite = currentBackground?.id === 'minimalWhite';
  const isPastelTheme = currentBackground?.id === 'pastel';
  const isLightTheme = isMinimalWhite || isPastelTheme;
  
  // For light themes, use black instead of green for completion states
  const completeColor = isMinimalWhite ? '#000000' : '#00ff88';
  
  // Focus Timer States
  const routineDuration = (routine.duration || 30) * 60; // Convert minutes to seconds
  // New stopwatch based timing (replaces countdown focus for per-task durations)
  const [elapsedTime, setElapsedTime] = useState(0); // total elapsed seconds since routine start (excluding paused duration)
  const [currentTaskStartTime, setCurrentTaskStartTime] = useState(Date.now()); // timestamp when current task started (adjusted on pause/resume)
  const [taskDurations, setTaskDurations] = useState([]); // array of { index, task, durationSeconds }
  const [timeRemaining, setTimeRemaining] = useState(routineDuration);
  const [isRunning, setIsRunning] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [currentTaskIndex, setCurrentTaskIndex] = useState(0);
  const [completedTasks, setCompletedTasks] = useState([]);
  const [viewMode, setViewMode] = useState('focus'); // 'focus' or 'tasklist'
  const [startTime, setStartTime] = useState(Date.now()); // Track when timer started
  const [pausedTime, setPausedTime] = useState(null); // Track when paused
  const [hasExited, setHasExited] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false); // Exit modal state
  const [supabaseSessionId, setSupabaseSessionId] = useState(null); // ✅ Track Supabase timer session
  
  const focusTimerRef = useRef(null);
  const appState = useRef(AppState.currentState);
  
  const currentTask = routine.tasks?.[currentTaskIndex] || { text: 'No tasks available' };
  const totalTasks = routine.tasks?.length || 0;
  const currentTaskElapsedSeconds = Math.floor((Date.now() - currentTaskStartTime) / 1000);
  // Progress now based on tasks completed proportion
  const progress = totalTasks > 0 ? (completedTasks.length / totalTasks) * 100 : 0;
  const isComplete = completedTasks.length === totalTasks && totalTasks > 0;
  
  const STORAGE_KEY = `routine_timer_${routine.id}_${profile?.id}`;
  
  // Format time display
  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };
  
  // Save timer state to AsyncStorage
  const saveTimerState = async () => {
    try {
      const timerState = {
        startTime: startTime,
        pausedTime: pausedTime,
        isPaused: isPaused,
        routineDuration: routineDuration,
        currentTaskIndex: currentTaskIndex,
        completedTasks: completedTasks,
        viewMode: viewMode,
        // Added per-task stopwatch fields
        elapsedTime: elapsedTime,
        currentTaskStartTime: currentTaskStartTime,
        taskDurations: taskDurations,
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(timerState));
    } catch (error) {
      console.error('Error saving timer state:', error);
    }
  };
  
  // Load timer state from AsyncStorage
  const loadTimerState = async () => {
    try {
      const savedState = await AsyncStorage.getItem(STORAGE_KEY);
      
      if (savedState) {
        const state = JSON.parse(savedState);
        
        const now = Date.now();
        let elapsed = 0;
        if (state.isPaused && state.pausedTime) {
          elapsed = Math.floor((state.pausedTime - state.startTime) / 1000);
        } else {
          elapsed = Math.floor((now - state.startTime) / 1000);
        }
        
        // Calculate how long we've been on the current task
        // Get the total time spent on completed tasks
        const completedTasksTime = (state.taskDurations || []).reduce((acc, d) => acc + d.durationSeconds, 0);
        const currentTaskElapsed = (state.elapsedTime || elapsed) - completedTasksTime;
        
        // Set currentTaskStartTime to reflect the current task's elapsed time
        const adjustedCurrentTaskStartTime = state.isPaused 
          ? (state.pausedTime - (currentTaskElapsed * 1000))
          : (now - (currentTaskElapsed * 1000));
        
        setElapsedTime(state.elapsedTime !== undefined ? state.elapsedTime : elapsed);
        setCurrentTaskStartTime(adjustedCurrentTaskStartTime);
        setTaskDurations(state.taskDurations || []);
        setStartTime(state.startTime);
        setPausedTime(state.pausedTime);
        setTimeRemaining(Math.max(0, state.routineDuration - elapsed));
        setIsPaused(state.isPaused);
        setCurrentTaskIndex(state.currentTaskIndex || 0);
        setCompletedTasks(state.completedTasks || []);
        setViewMode(state.viewMode || 'focus');
        
        
        // If timer expired while app was closed
        if (timeRemaining === 0) {
          setIsRunning(false);
        }
      } else {
        // First time - state is already initialized to defaults, just save it
        // Don't save immediately - let the useEffect that watches state changes handle it
      }
    } catch (error) {
      console.error('❌ [LOAD] Error loading timer state:', error);
    }
  };
  
  // Clear timer state when routine completes
  const clearTimerState = async () => {
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error('❌ [CLEAR] Error clearing timer state:', error);
    }
  };
  
  // Reset routine state
  const resetRoutineState = () => {
    const now = Date.now();
    setElapsedTime(0);
    setCurrentTaskStartTime(now);
    setTaskDurations([]);
    setTimeRemaining(routineDuration);
    setIsRunning(true);
    setIsPaused(false);
    setCurrentTaskIndex(0);
    setCompletedTasks([]);
    setStartTime(now);
    setPausedTime(null);
    setViewMode('focus');
  };
  
  // Initialize timer on mount
  useEffect(() => {
    loadTimerState();
    
    // ✅ Start Supabase timer session on mount
    const initSupabaseSession = async () => {
      if (profile?.id && routine?.id) {
        const result = await startRoutineTimer(profile.id, routine.id, routineDuration);
        if (result.success && result.sessionId) {
          setSupabaseSessionId(result.sessionId);
          console.log('✅ [ROUTINE RUNNER] Supabase timer session started:', result.sessionId);
        } else {
          console.warn('⚠️ [ROUTINE RUNNER] Failed to start Supabase session:', result.error);
        }
      }
    };
    initSupabaseSession();
    
    return () => {
      if (!hasExited) {
        saveTimerState();
      }
    };
  }, []);
  
  // Save state whenever important values change
  useEffect(() => {
    if (startTime && !hasExited) {
      saveTimerState();
    }
  }, [isPaused, currentTaskIndex, completedTasks, viewMode, taskDurations, elapsedTime]);
  
  // Handle app state changes (background/foreground)
  useEffect(() => {
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (
        appState.current.match(/inactive|background/) &&
        nextAppState === 'active'
      ) {
        // App came to foreground - recalculate timer
        loadTimerState();
      } else if (nextAppState.match(/inactive|background/)) {
        // App going to background - save state
        saveTimerState();
        // Also save focus time to storage
        if (saveFocusTime) {
          saveFocusTime();
        }
      }
      
      appState.current = nextAppState;
    });
    
    return () => {
      subscription?.remove();
    };
  }, []);
  
  // Focus countdown timer -> replaced with stopwatch elapsed time
  // Focus time is now tracked via Supabase in routine_timer_results
  useEffect(() => {
    if (isRunning && !isPaused) {
      focusTimerRef.current = setInterval(() => {
        setElapsedTime(prev => prev + 1);
      }, 1000);
    }
    return () => {
      if (focusTimerRef.current) clearInterval(focusTimerRef.current);
    };
  }, [isRunning, isPaused]);
  
  // Handle task completion (marking tasks done during focus)
  const handleMarkTaskDone = () => {
    const nowTs = Date.now();
    const durationSeconds = Math.floor((nowTs - currentTaskStartTime) / 1000);
    const baseTaskObj = { task: currentTask.text || currentTask, completedAt: nowTs, index: currentTaskIndex };
    const durationEntry = { index: currentTaskIndex, task: currentTask.text || currentTask, durationSeconds };
    if (currentTaskIndex < totalTasks - 1) {
      setCompletedTasks([...completedTasks, baseTaskObj]);
      setTaskDurations([...taskDurations, durationEntry]);
      setCurrentTaskIndex(currentTaskIndex + 1);
      setCurrentTaskStartTime(Date.now());
      // Explicitly save state after marking task done
      setTimeout(() => saveTimerState(), 100);
    } else {
      // Last task completed - auto-complete routine
      const updatedCompletedTasks = [...completedTasks, baseTaskObj];
      const updatedTaskDurations = [...taskDurations, durationEntry];
      setCompletedTasks(updatedCompletedTasks);
      setTaskDurations(updatedTaskDurations);
      
      // Save state before completing
      setTimeout(() => saveTimerState(), 100);
      
      // Trigger auto-completion after a brief delay for visual feedback
      setTimeout(() => {
        handleAutoCompleteAfterFinalTask(updatedTaskDurations);
      }, 500);
    }
  };
  
  // Toggle pause
  const handleTogglePause = () => {
    if (isPaused) {
      const pauseDuration = Date.now() - pausedTime;
      // Shift start times forward by pauseDuration
      setStartTime(startTime + pauseDuration);
      setCurrentTaskStartTime(currentTaskStartTime + pauseDuration);
      setPausedTime(null);
      setIsPaused(false);
      // Save state after resuming
      setTimeout(() => saveTimerState(), 100);
    } else {
      setPausedTime(Date.now());
      setIsPaused(true);
      // Save focus time to storage when pausing
      if (saveFocusTime) {
        saveFocusTime();
      }
      // Save state after pausing
      setTimeout(() => saveTimerState(), 100);
    }
  };
  
  // Skip current task without completing it
  const handleSkipTask = () => {
    if (currentTaskIndex < totalTasks - 1) {
      // Record skipped task duration
      const nowTs = Date.now();
      const durationSeconds = Math.floor((nowTs - currentTaskStartTime) / 1000);
      const durationEntry = { index: currentTaskIndex, task: currentTask.text || currentTask, durationSeconds, skipped: true };
      setTaskDurations([...taskDurations, durationEntry]);
      
      // Move to next task
      setCurrentTaskIndex(currentTaskIndex + 1);
      setCurrentTaskStartTime(Date.now());
      // Save state after skipping
      setTimeout(() => saveTimerState(), 100);
    }
  };
  
  // Toggle view mode
  const handleToggleView = () => {
    setViewMode(viewMode === 'focus' ? 'tasklist' : 'focus');
  };
  
  // Handle marking a specific task as done (for task list view)
  const handleToggleTask = (taskIndex) => {
    const isAlreadyCompleted = completedTasks.some(t => t.index === taskIndex);
    if (isAlreadyCompleted) {
      const completedIndices = completedTasks.map(t => t.index).sort((a, b) => b - a);
      const mostRecentCompletedIndex = completedIndices[0];
      if (taskIndex !== mostRecentCompletedIndex) {
        Alert.alert('⚠️ Uncomplete Tasks in Order','You can only uncomplete the most recently completed task. Complete tasks must be undone in reverse order.',[{ text: 'OK' }]);
        return;
      }
      // Remove duration entry for that task as well
      setTaskDurations(taskDurations.filter(d => d.index !== taskIndex));
      setCompletedTasks(completedTasks.filter(t => t.index !== taskIndex));
      setCurrentTaskIndex(taskIndex);
      setCurrentTaskStartTime(Date.now() - (taskDurations.find(d => d.index === taskIndex)?.durationSeconds || 0) * 1000); // allow continuing timing
      // Explicitly save state after uncompleting task
      setTimeout(() => saveTimerState(), 100);
      return;
    }
    if (taskIndex !== currentTaskIndex) {
      Alert.alert('⚠️ Complete Tasks in Order','Please complete tasks sequentially. Finish the current task first.',[{ text: 'OK' }]);
      return;
    }
    const nowTs = Date.now();
    const durationSeconds = Math.floor((nowTs - currentTaskStartTime) / 1000);
    const taskObj = routine.tasks[taskIndex];
    const newCompletedTasks = [...completedTasks, { task: taskObj.text || taskObj, completedAt: nowTs, index: taskIndex }];
    const durationEntry = { index: taskIndex, task: taskObj.text || taskObj, durationSeconds };
    const updatedCompletedTasks = newCompletedTasks;
    const updatedTaskDurations = [...taskDurations, durationEntry];
    
    setCompletedTasks(updatedCompletedTasks);
    setTaskDurations(updatedTaskDurations);
    
    if (taskIndex < totalTasks - 1) {
      setCurrentTaskIndex(taskIndex + 1);
      setCurrentTaskStartTime(Date.now());
      // Explicitly save state after marking task done
      setTimeout(() => saveTimerState(), 100);
    } else {
      // Last task completed - auto-complete routine
      // Save state before completing
      setTimeout(() => saveTimerState(), 100);
      setTimeout(() => {
        handleAutoCompleteAfterFinalTask(updatedTaskDurations);
      }, 500);
    }
  };
  
  // Auto-complete after final task is done
  const handleAutoCompleteAfterFinalTask = async (taskDurationsArray) => {
    const totalElapsedSeconds = taskDurationsArray.reduce((acc, d) => acc + d.durationSeconds, 0);
    
    // ✅ Complete Supabase timer session
    if (supabaseSessionId) {
      const result = await completeRoutineTimer(supabaseSessionId, totalElapsedSeconds, taskDurationsArray);
      if (result.success) {
        console.log('✅ [ROUTINE RUNNER] Supabase timer session completed');
        // Refresh focus time in ScreenTimeContext
        if (refreshFocusTime) await refreshFocusTime();
      } else {
        console.warn('⚠️ [ROUTINE RUNNER] Failed to complete Supabase session:', result.error);
      }
    }
    
    // Build enriched completed tasks
    const enrichedCompletedTasks = completedTasks.map(t => {
      const dur = taskDurationsArray.find(d => d.index === t.index)?.durationSeconds || 0;
      return { ...t, durationSeconds: dur };
    });
    
    // Clear saved state
    setIsRunning(false);
    await clearTimerState();
    
    try {
      const xpReward = routine.xp_reward || 100;
      const screentimeMinutes = routine.screen_time_reward || 0;
      const now = new Date();
      const completionDate = now.toISOString().split('T')[0];
      
      // Calculate on-time/late for focused completions
      let isOnTime = false;
      let isLate = false;
      let windowStatus = 'no_window';

      if (routine.has_time_window && routine.window_start_time && routine.window_end_time) {
        const completionTime = now.toTimeString().slice(0, 8);
        const startTime = routine.window_start_time;
        const endTime = routine.window_end_time;
        
        if (completionTime >= startTime && completionTime <= endTime) {
          isOnTime = true;
          windowStatus = 'on_time';
        } else {
          isLate = true;
          windowStatus = 'late';
        }
      }
      
      const { data: insertData, error: insertError } = await supabase.from('activity_log').insert({
        user_id: profile?.id,
        activity_type_id: 'routine',
        routine_type_id: null,
        reference_id: routine.id,
        title: routine.name,
        xp_earned: xpReward,
        completed_at: now.toISOString(),
        completion_date: completionDate,
        location: routine.location || 'home',
        metadata: {
          tasks_completed: enrichedCompletedTasks,
          focus_duration: totalElapsedSeconds,
          focus_duration_minutes: Math.round(totalElapsedSeconds/60),
          screentime_awarded: screentimeMinutes,
          routine_type: routine.type,
          completed_focused: true,
          on_time: isOnTime,
          late: isLate,
          window_status: windowStatus,
          completion_time: now.toTimeString().slice(0, 8),
          has_time_window: routine.has_time_window || false,
          window_start: routine.window_start_time,
          window_end: routine.window_end_time
        }
      });
      
      if (insertError) {
        console.error('❌ Database insert error:', insertError);
        throw insertError;
      }
      
      // Mark routine instance as completed
      try {
        const { error: instErr } = await supabase
          .from('routine_instances')
          .upsert({
            user_id: profile?.id,
            routine_id: routine.id,
            date: completionDate,
            status: 'completed',
            completed_at: now.toISOString(),
          }, { onConflict: 'user_id,routine_id,date' });
        if (instErr) {
          console.error('❌ Failed to upsert routine_instances:', instErr);
        }
      } catch (e) {
        console.error('❌ Exception updating routine_instances:', e);
      }

      // Update XP and screen time
      await updateXP(xpReward);
      
      if (screentimeMinutes > 0) {
        await awardScreenTime(screentimeMinutes, routine.name, 'routine');
      }
      
      // Show completion alert
      const summaryLines = taskDurationsArray.map(d => `${d.index+1}. ${d.task} - ${formatTime(d.durationSeconds)}`);
      const summaryMessage = `🎉 All tasks completed!\n\nTotal Focus: ${formatTime(totalElapsedSeconds)}\n\n${summaryLines.join('\n')}`;
      
      Alert.alert(
        '✨ Routine Complete!',
        summaryMessage,
        [
          {
            text: 'Done',
            onPress: () => {
              setHasExited(true);
              if (onComplete) onComplete();
              navigation.goBack();
            }
          }
        ]
      );
    } catch (error) {
      console.error('❌ Error completing routine:', error);
      Alert.alert('Error', 'Failed to save routine completion. Please try again.');
    }
  };
  
  // Handle routine completion - using centralized RoutineInteractionService
  const handleRoutineComplete = async () => {
    // Build summary
    const totalElapsedSeconds = taskDurations.reduce((acc,d)=>acc + d.durationSeconds,0) + (isComplete ? 0 : Math.floor((Date.now() - currentTaskStartTime)/1000));
    const summaryLines = taskDurations.map(d => `${d.index+1}. ${d.task} - ${formatTime(d.durationSeconds)}`);
    const summaryMessage = `Total Focus: ${formatTime(totalElapsedSeconds)}\n\n` + summaryLines.join('\n');
    Alert.alert('Routine Complete', summaryMessage, [{ text: 'OK' }]);
    
    // ✅ Complete Supabase timer session
    if (supabaseSessionId) {
      const result = await completeRoutineTimer(supabaseSessionId, totalElapsedSeconds, taskDurations);
      if (result.success) {
        console.log('✅ [ROUTINE RUNNER] Supabase timer session completed');
        // Refresh focus time in ScreenTimeContext
        if (refreshFocusTime) await refreshFocusTime();
      } else {
        console.warn('⚠️ [ROUTINE RUNNER] Failed to complete Supabase session:', result.error);
      }
    }
    
    // Clear saved state
    setIsRunning(false);
    await clearTimerState();
    
    try {
      
      const result = await completeFocusedRoutine({
        userId: profile?.id,
        routineId: routine.id,
        routine: routine,
        completedTasks: completedTasks,
        taskDurations: taskDurations,
        totalFocusSeconds: totalElapsedSeconds,
        updateXP: updateXP,
        awardScreenTime: awardScreenTime,
        awardScreenTimeWithUnblockPrompt: awardScreenTimeWithUnblockPrompt, // 🆕 Pass unblock prompt function
        // 🆕 Navigate to ScreenTime after successful unblock
        onUnblockSuccess: () => navigation.navigate('Main', { screen: 'ScreenTime' }),
        onComplete: onComplete,
      });
      
      if (!result.success) {
        throw new Error(result.error || 'Failed to complete routine');
      }
      
      
      // Navigate to main screen with gains animation
      const xpReward = result.xpEarned || routine.xp_reward || 100;
      const screentimeMinutes = result.screenTimeAwarded || routine.screen_time_reward || 0;
      
      navigation.navigate('Main', {
        screen: '+1',
        params: {
          xpGainTrigger: {
            xpGained: xpReward,
            screentimeGained: screentimeMinutes,
          },
          routineCompleted: true,
        },
      });
      
    } catch (error) {
      console.error('Error completing routine:', error);
      Alert.alert('Error', 'Failed to save routine completion');
      navigation.goBack();
    }
  };
  
  
  // Handle exit/pause
  const handleExit = () => {
    setShowExitModal(true);
  };

  // Handle completing routine early
  const handleCompleteEarly = () => {
    Alert.alert(
      '✅ Complete Routine Early?',
      `You still have ${formatTime(timeRemaining)} remaining. Complete now and get your full rewards?`,
      [
        { text: 'Keep Going', style: 'cancel' },
        { 
          text: 'Complete Now',
          onPress: async () => {
            // Stop the timer
            setIsRunning(false);
            setTimeRemaining(0);
            // Trigger completion
            await handleRoutineComplete();
          }
        }
      ]
    );
  };
  
  return (
    <DynamicBackgroundWrapper>
      <SafeAreaView style={styles.container}>
        {/* Header - HeaderBlock Style */}
        <View style={[styles.header, {
          borderColor: isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7'),
          backgroundColor: isLightTheme ? 'rgba(255,255,255,0.95)' : '#000',
          shadowColor: isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7'),
        }]}>
          <TouchableOpacity onPress={handleExit} style={styles.exitButton}>
            <FontAwesome5 name="chevron-left" size={20} color={isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7')} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={[styles.routineName, { 
              color: isLightTheme ? '#000' : '#fff',
              textShadowColor: isMinimalWhite ? 'transparent' : (currentBackground?.accentColor || '#00fff7'),
            }]}>
              {routine.name.toUpperCase()}
            </Text>
            <View style={styles.headerStats}>
              <View style={styles.headerStatItem}>
                <FontAwesome5 name="tasks" size={10} color={isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7')} />
                <Text style={[styles.headerStatText, { color: isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7') }]}>
                  {completedTasks.length}/{totalTasks}
                </Text>
              </View>
            </View>
          </View>
          <TouchableOpacity onPress={handleTogglePause} style={[styles.pauseButton, {
            backgroundColor: isPaused ? (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7')) : (isLightTheme ? 'rgba(0,0,0,0.1)' : 'rgba(0,0,0,0.3)'),
            borderColor: isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7'),
          }]}>
            <FontAwesome5 
              name={isPaused ? "play" : "pause"} 
              size={14} 
              color={isPaused ? (isMinimalWhite ? '#fff' : '#000') : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7'))} 
            />
          </TouchableOpacity>
        </View>
        
        {/* View Toggle - HeaderBlock Style */}
        <View style={styles.viewToggleContainer}>
          <TouchableOpacity 
            style={[styles.viewToggleButton, {
              backgroundColor: viewMode === 'focus' ? (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7')) : (isLightTheme ? '#fff' : '#000'),
              borderColor: isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7'),
              shadowColor: viewMode === 'focus' ? (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7')) : 'transparent',
            }]}
            onPress={() => setViewMode('focus')}
          >
            <FontAwesome5 
              name="crosshairs" 
              size={14} 
              color={viewMode === 'focus' ? (isMinimalWhite ? '#fff' : '#000') : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7'))} 
            />
            <Text style={[
              styles.viewToggleText,
              { color: viewMode === 'focus' ? (isMinimalWhite ? '#fff' : '#000') : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7')) }
            ]}>
              FOCUS
            </Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={[styles.viewToggleButton, {
              backgroundColor: viewMode === 'tasklist' ? (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7')) : (isLightTheme ? '#fff' : '#000'),
              borderColor: isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7'),
              shadowColor: viewMode === 'tasklist' ? (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7')) : 'transparent',
            }]}
            onPress={() => setViewMode('tasklist')}
          >
            <FontAwesome5 
              name="list-ul" 
              size={14} 
              color={viewMode === 'tasklist' ? (isMinimalWhite ? '#fff' : '#000') : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7'))} 
            />
            <Text style={[
              styles.viewToggleText,
              { color: viewMode === 'tasklist' ? (isMinimalWhite ? '#fff' : '#000') : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00fff7')) }
            ]}>
              TASKS
            </Text>
          </TouchableOpacity>
        </View>
        
        {/* Progress Bar - Pokemon Style */}
        <View style={styles.progressBarContainer}>
          <View style={styles.progressBarHeader}>
            <Text style={[styles.progressLabel, { 
              color: isComplete ? completeColor : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')),
              textShadowColor: isComplete ? completeColor : (isMinimalWhite ? 'transparent' : (currentBackground?.accentColor || '#00d9ff')),
            }]}>
              PROGRESS
            </Text>
            <Text style={[styles.progressPercentage, { 
              color: isLightTheme ? '#000' : '#fff',
              textShadowColor: isComplete ? completeColor : (isMinimalWhite ? 'transparent' : (currentBackground?.accentColor || '#00d9ff')),
            }]}>
              {Math.round(progress)}%
            </Text>
          </View>
          <View style={[styles.progressBarBg, {
            borderColor: isComplete ? completeColor : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')),
            shadowColor: isComplete ? completeColor : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')),
          }]}>
            <View style={styles.progressBarInner}>
              <View 
                style={[
                  styles.progressFill,
                  { 
                    width: `${progress}%`,
                    backgroundColor: isComplete ? completeColor : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')),
                    shadowColor: isComplete ? completeColor : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')),
                  }
                ]}
              >
                <View style={[styles.progressHighlight, {
                  backgroundColor: isComplete ? (isMinimalWhite ? 'rgba(0, 0, 0, 0.3)' : 'rgba(0, 255, 136, 0.5)') : (isMinimalWhite ? 'rgba(0, 0, 0, 0.3)' : 'rgba(0, 234, 255, 0.5)'),
                }]} />
              </View>
            </View>
          </View>
        </View>
        
        {/* FOCUS VIEW */}
        {viewMode === 'focus' && (
          <View style={styles.focusViewContainer}>
            {/* Main Timer Display - Routine Time */}
            <View style={styles.focusTimerContainer}>
              <View style={[styles.timerCard, {
                backgroundColor: isLightTheme ? 'rgba(255,255,255,0.95)' : '#000',
                borderColor: isComplete ? completeColor : isPaused ? (isLightTheme ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.3)') : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')),
                shadowColor: isComplete ? completeColor : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')),
              }]}>
                {/* Main Routine Timer */}
                <Text style={[styles.timerDisplay, {
                  color: isLightTheme ? '#000' : '#fff',
                  textShadowColor: isComplete ? completeColor : (isMinimalWhite ? 'transparent' : (currentBackground?.accentColor || '#00d9ff')),
                }]}>
                  {formatTime(elapsedTime)}
                </Text>
                <Text style={[styles.timerStatus, {
                  color: isComplete ? completeColor : isPaused ? (isLightTheme ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.5)') : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')),
                }]}>
                  {isComplete ? 'ALL TASKS COMPLETE!' : isPaused ? 'PAUSED' : 'ROUTINE TIME'}
                </Text>
              </View>
            </View>
            
            {/* Current Task Card - HeaderBlock Style */}
            {totalTasks > 0 && (
              <View style={styles.taskSection}>
                <View style={styles.taskSectionHeader}>
                  <Text style={[styles.taskSectionTitle, { 
                    color: isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff'),
                    textShadowColor: isMinimalWhite ? 'transparent' : (currentBackground?.accentColor || '#00d9ff'),
                  }]}>
                    TASK {currentTaskIndex + 1} OF {totalTasks}
                  </Text>
                </View>
                
                <View style={[styles.taskCard, { 
                  backgroundColor: isLightTheme ? 'rgba(255,255,255,0.95)' : '#000',
                  borderColor: completedTasks.some(t => t.index === currentTaskIndex)
                    ? completeColor
                    : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')),
                  shadowColor: completedTasks.some(t => t.index === currentTaskIndex)
                    ? completeColor
                    : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')),
                }]}>
                  <Text style={[styles.taskText, { 
                    color: isLightTheme ? '#000' : '#fff',
                    textShadowColor: isLightTheme ? 'transparent' : 'rgba(255, 255, 255, 0.3)',
                  }]}>
                    {currentTask.text || currentTask}
                  </Text>
                  
                  {!completedTasks.some(t => t.index === currentTaskIndex) ? (
                    <View style={styles.taskButtonsRow}>
                      {/* Skip Button - Red X */}
                      {currentTaskIndex < totalTasks - 1 && (
                        <TouchableOpacity 
                          style={[styles.skipTaskButton, {
                            backgroundColor: 'rgba(255, 59, 48, 0.15)',
                            borderColor: '#ff3b30',
                          }]}
                          onPress={handleSkipTask}
                        >
                          <FontAwesome5 name="forward" size={14} color="#ff3b30" solid />
                          <Text style={[styles.skipTaskText, { color: '#ff3b30' }]}>SKIP</Text>
                        </TouchableOpacity>
                      )}
                      
                      {/* Complete Button */}
                      <TouchableOpacity 
                        style={[styles.checkTaskButton, {
                          backgroundColor: isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff'),
                          borderColor: isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff'),
                          shadowColor: isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff'),
                          flex: currentTaskIndex < totalTasks - 1 ? 1 : undefined,
                        }]}
                        onPress={handleMarkTaskDone}
                      >
                        <FontAwesome5 name="check" size={16} color={isMinimalWhite ? '#fff' : '#000'} solid />
                        <Text style={[styles.checkTaskText, { color: isMinimalWhite ? '#fff' : '#000' }]}>COMPLETE</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={[styles.taskCompleteBadge, {
                      backgroundColor: isMinimalWhite ? 'rgba(0, 0, 0, 0.1)' : 'rgba(0, 255, 136, 0.1)',
                      borderColor: completeColor,
                    }]}>
                      <FontAwesome5 name="check-circle" size={18} color={completeColor} solid />
                      <Text style={[styles.taskCompleteText, { 
                        color: completeColor,
                        textShadowColor: completeColor,
                      }]}>
                        COMPLETED
                      </Text>
                    </View>
                  )}
                </View>
                
                {/* Next Task Preview with Current Task Timer */}
                {currentTaskIndex < totalTasks - 1 && !completedTasks.some(t => t.index === currentTaskIndex) && (
                  <View style={[styles.nextTaskContainer, {
                    backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.5)',
                    borderColor: isLightTheme ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.1)',
                  }]}>
                    <View style={styles.nextTaskRow}>
                      <View style={styles.nextTaskLeftSection}>
                        <Text style={[styles.nextTaskLabel, { 
                          color: isLightTheme ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.5)',
                        }]}>
                          UP NEXT
                        </Text>
                        <Text style={[styles.nextTaskText, { 
                          color: isLightTheme ? '#000' : '#fff',
                          textShadowColor: isLightTheme ? 'transparent' : 'rgba(255,255,255,0.3)',
                        }]}>
                          {routine.tasks[currentTaskIndex + 1].text || routine.tasks[currentTaskIndex + 1]}
                        </Text>
                      </View>
                      <View style={styles.currentTaskTimerSection}>
                        <Text style={[styles.currentTaskTimerLabel, { 
                          color: isLightTheme ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.5)',
                        }]}>
                          CURRENT TASK
                        </Text>
                        <Text style={[styles.currentTaskTimerValue, { 
                          color: isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff'),
                          textShadowColor: isMinimalWhite ? 'transparent' : (currentBackground?.accentColor || '#00d9ff'),
                        }]}>
                          {formatTime(currentTaskElapsedSeconds)}
                        </Text>
                      </View>
                    </View>
                  </View>
                )}

                {/* Complete Early Button */}
                {isComplete && (
                  <TouchableOpacity 
                    style={[styles.completeButton, {
                      backgroundColor: completeColor,
                      shadowColor: completeColor,
                    }]}
                    onPress={handleCompleteEarly}
                  >
                    <FontAwesome5 name="trophy" size={18} color={isMinimalWhite ? '#fff' : '#000'} solid />
                    <Text style={[styles.completeButtonText, { color: isMinimalWhite ? '#fff' : '#000' }]}>
                      CLAIM REWARDS
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>
        )}
        
        {/* TASK LIST VIEW */}
        {viewMode === 'tasklist' && (
          <View style={styles.taskListViewContainer}>
            <Text style={[styles.taskListSubtitle, { 
              color: isLightTheme ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.6)',
            }]}>
              Complete tasks sequentially to earn rewards
            </Text>
            
            <ScrollView 
              style={styles.taskListScrollContainer}
              showsVerticalScrollIndicator={false}
            >
              {routine.tasks?.map((task, index) => {
                const isCompleted = completedTasks.some(t => t.index === index);
                const isCurrent = index === currentTaskIndex;
                const isLocked = index > currentTaskIndex;
                
                const completedIndices = completedTasks.map(t => t.index).sort((a, b) => b - a);
                const mostRecentCompletedIndex = completedIndices[0];
                const canUncomplete = isCompleted && index === mostRecentCompletedIndex;
                
                // Get elapsed time for this task
                const taskDuration = taskDurations.find(d => d.index === index);
                const elapsedSeconds = isCompleted 
                  ? (taskDuration?.durationSeconds || 0)
                  : isCurrent 
                    ? currentTaskElapsedSeconds
                    : 0;
                
                return (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.taskListItem,
                      {
                        backgroundColor: isLightTheme ? 'rgba(255,255,255,0.95)' : '#000',
                        borderColor: isCompleted 
                          ? completeColor
                          : isCurrent 
                            ? (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff'))
                            : isLightTheme ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.15)',
                        shadowColor: isCompleted 
                          ? completeColor
                          : isCurrent
                            ? (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff'))
                            : 'transparent',
                        opacity: isLocked ? 0.5 : 1,
                      }
                    ]}
                    onPress={() => handleToggleTask(index)}
                    disabled={isCompleted && !canUncomplete}
                  >
                    <View style={styles.taskListItemLeft}>
                      <View style={[
                        styles.taskCheckbox,
                        {
                          backgroundColor: isCompleted ? completeColor : 'transparent',
                          borderColor: isCompleted 
                            ? completeColor
                            : isCurrent
                              ? (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff'))
                              : isLightTheme ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.3)',
                        }
                      ]}>
                        {isCompleted && (
                          <FontAwesome5 name="check" size={12} color={isMinimalWhite ? '#fff' : '#000'} solid />
                        )}
                        {isLocked && !isCompleted && (
                          <FontAwesome5 name="lock" size={10} color={isLightTheme ? 'rgba(0,0,0,0.3)' : 'rgba(255,255,255,0.3)'} />
                        )}
                      </View>
                      <View style={styles.taskListItemContent}>
                        <View style={styles.taskListItemHeader}>
                          <Text style={[styles.taskNumber, {
                            color: isCompleted 
                              ? completeColor
                              : isCurrent
                                ? (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff'))
                                : isLightTheme ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.5)',
                          }]}>
                            #{index + 1}
                          </Text>
                          <Text style={[
                            styles.taskListItemText,
                            {
                              color: isCompleted 
                                ? (isLightTheme ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.6)')
                                : (isLightTheme ? '#000' : '#fff'),
                              textDecorationLine: isCompleted ? 'line-through' : 'none',
                            }
                          ]}>
                            {task.text || task}
                          </Text>
                        </View>
                        {isCurrent && !isCompleted && (
                          <View style={[styles.taskBadge, {
                            backgroundColor: isMinimalWhite ? 'rgba(0,0,0,0.1)' : `${currentBackground?.accentColor || '#00d9ff'}22`,
                          }]}>
                            <FontAwesome5 name="clock" size={10} color={isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')} style={{ marginRight: 6 }} />
                            <Text style={[styles.taskBadgeText, {
                              color: isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')
                            }]}>
                              {formatTime(elapsedSeconds)} - TAP TO COMPLETE
                            </Text>
                          </View>
                        )}
                        {isCompleted && (
                          <View style={[styles.taskBadge, {
                            backgroundColor: isMinimalWhite ? 'rgba(0,0,0,0.1)' : '#00ff8822',
                          }]}>
                            <FontAwesome5 name="check" size={10} color={completeColor} style={{ marginRight: 6 }} />
                            <Text style={[styles.taskBadgeText, { color: completeColor }]}>
                              COMPLETED - {formatTime(elapsedSeconds)}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                    <View style={styles.taskListItemRight}>
                      {(isCompleted || isCurrent) && (
                        <Text style={[styles.taskTimeDisplay, {
                          color: isCompleted ? completeColor : (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff')),
                          textShadowColor: isCompleted ? completeColor : (isMinimalWhite ? 'transparent' : (currentBackground?.accentColor || '#00d9ff')),
                        }]}>
                          {formatTime(elapsedSeconds)}
                        </Text>
                      )}
                      <FontAwesome5 
                        name={isCompleted ? "check-circle" : isLocked ? "lock" : "circle"} 
                        size={18} 
                        color={isCompleted 
                          ? completeColor
                          : isCurrent
                            ? (isMinimalWhite ? '#000' : (currentBackground?.accentColor || '#00d9ff'))
                            : isLightTheme ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.2)'
                        } 
                        solid={isCompleted}
                      />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Complete Button in Task List View */}
            {isComplete && (
              <View style={styles.taskListCompleteContainer}>
                <TouchableOpacity 
                  style={[styles.completeButton, {
                    backgroundColor: completeColor,
                    shadowColor: completeColor,
                  }]}
                  onPress={handleCompleteEarly}
                >
                  <FontAwesome5 name="trophy" size={18} color={isMinimalWhite ? '#fff' : '#000'} solid />
                  <Text style={[styles.completeButtonText, { color: isMinimalWhite ? '#fff' : '#000' }]}>
                    CLAIM REWARDS
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </SafeAreaView>

      {/* Custom Exit Modal */}
      <ExitRoutineModal
        visible={showExitModal}
        onClose={() => setShowExitModal(false)}
        tasksCompleted={completedTasks.length}
        totalTasks={totalTasks}
        accentColor={currentBackground?.accentColor || '#00fff7'}
        onKeepGoing={() => setShowExitModal(false)}
        onContinueLater={async () => {
          // ✅ Update Supabase timer session (paused, but not cancelled)
          if (supabaseSessionId) {
            const result = await updateRoutineTimer(supabaseSessionId, elapsedTime, taskDurations);
            if (result.success) {
              console.log('✅ [ROUTINE RUNNER] Supabase timer session updated (continue later)');
            }
          }
          await saveTimerState();
          setHasExited(true);
          setShowExitModal(false);
          navigation.goBack();
        }}
        onResetExit={async () => {
          // ✅ Cancel Supabase timer session
          if (supabaseSessionId) {
            const result = await cancelRoutineTimer(supabaseSessionId, elapsedTime, taskDurations);
            if (result.success) {
              console.log('✅ [ROUTINE RUNNER] Supabase timer session cancelled');
              // Refresh focus time (even cancelled time counts)
              if (refreshFocusTime) await refreshFocusTime();
            }
          }
          
          // First, set hasExited to prevent auto-save
          setHasExited(true);
          
          // Clear saved state from AsyncStorage
          await clearTimerState();
          
          // Clear any completion records from the database for today
          try {
            const todayDate = new Date().toISOString().split('T')[0];
            
            
            // Delete activity log entry for today if it exists
            const { error: logError } = await supabase
              .from('activity_log')
              .delete()
              .eq('user_id', profile?.id)
              .eq('reference_id', routine.id)
              .eq('completion_date', todayDate)
              .eq('activity_type_id', 'routine');
            
            if (logError) {
              console.error('❌ [EXIT] Error deleting activity log:', logError);
            } else {
            }
            
            // Reset routine_instances status to pending for today
            const { error: instanceError } = await supabase
              .from('routine_instances')
              .update({ status: 'pending', completed_at: null })
              .eq('user_id', profile?.id)
              .eq('routine_id', routine.id)
              .eq('date', todayDate);
            
            if (instanceError) {
              console.error('❌ [EXIT] Error updating routine_instances:', instanceError);
            } else {
            }
          } catch (error) {
            console.error('❌ [EXIT] Error clearing database records:', error);
          }
          
          // Reset all state variables to initial values
          resetRoutineState();
          
          // Close modal
          setShowExitModal(false);
          
          // Navigate back
          navigation.goBack();
        }}
      />
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 10,
  },
  // Header - Pokemon/HeaderBlock Style
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginHorizontal: 16,
    marginBottom: 16,
    marginTop: 8,
    borderRadius: 12,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 5,
  },
  exitButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  routineName: {
    fontSize: 18,
    fontFamily: FONT.BLACK,
    letterSpacing: 2,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  headerStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerStatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  headerStatText: {
    fontSize: 11,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  pauseButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
  },
  // View Toggle - HeaderBlock Style
  viewToggleContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 16,
  },
  viewToggleButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    gap: 6,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 3,
  },
  viewToggleText: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
  },
  // Progress Bar - Pokemon Style
  progressBarContainer: {
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  progressBarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 11,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  progressPercentage: {
    fontSize: 11,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  progressBarBg: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 12,
    padding: 2,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  progressBarInner: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 10,
    height: 10,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 8,
    position: 'relative',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 15,
  },
  progressHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  // Focus View
  focusViewContainer: {
    flex: 1,
    paddingHorizontal: 16,
  },
  focusTimerContainer: {
    alignItems: 'center',
    paddingVertical: 24,
    marginBottom: 16,
  },
  timerCard: {
    width: SCREEN_WIDTH - 64,
    maxWidth: 400,
    paddingVertical: 20,
    paddingHorizontal: 32,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 25,
    elevation: 10,
    position: 'relative',
  },
  timerDisplay: {
    fontSize: 64,
    fontFamily: FONT.BLACK,
    letterSpacing: 3,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 15,
    marginBottom: 8,
  },
  timerStatus: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  // Task Section
  taskSection: {
    flex: 1,
  },
  taskSectionHeader: {
    alignItems: 'center',
    marginBottom: 12,
  },
  taskSectionTitle: {
    fontSize: 10,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  taskCard: {
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: 12,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 8,
  },
  taskText: {
    fontSize: 17,
    fontFamily: FONT.REGULAR,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 26,
    letterSpacing: 0.5,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 3,
  },
  taskButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
  },
  skipTaskButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    gap: 6,
    borderWidth: 1,
  },
  skipTaskText: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  checkTaskButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 5,
  },
  checkTaskText: {
    fontSize: 13,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
    color: '#000',
  },
  taskCompleteBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    gap: 8,
    borderWidth: 1,
  },
  taskCompleteText: {
    fontSize: 13,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  nextTaskContainer: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 8,
  },
  nextTaskRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  nextTaskLeftSection: {
    flex: 1,
  },
  nextTaskLabel: {
    fontSize: 9,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  nextTaskText: {
    fontSize: 17,
    fontFamily: FONT.BLACK,
    letterSpacing: 1,
    lineHeight: 24,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 3,
  },
  currentTaskTimerSection: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  currentTaskTimerLabel: {
    fontSize: 7,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  currentTaskTimerValue: {
    fontSize: 20,
    fontFamily: FONT.BLACK,
    letterSpacing: 2,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  completeButton: {
    lineHeight: 24,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 3,
  },
  completeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 10,
    marginTop: 16,
    gap: 10,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 8,
  },
  completeButtonText: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
    color: '#000',
  },
  // Task List View
  taskListViewContainer: {
    flex: 1,
    paddingHorizontal: 16,
  },
  taskListSubtitle: {
    fontSize: 13,
    fontFamily: FONT.REGULAR,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 16,
    fontStyle: 'italic',
  },
  taskListScrollContainer: {
    flex: 1,
  },
  taskListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    marginBottom: 10,
    borderRadius: 12,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 5,
  },
  taskListItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  taskListItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  taskTimeDisplay: {
    fontSize: 14,
    fontFamily: FONT.BLACK,
    letterSpacing: 1,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  taskCheckbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskListItemContent: {
    flex: 1,
  },
  taskListItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  taskNumber: {
    fontSize: 11,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  taskListItemText: {
    fontSize: 15,
    fontFamily: FONT.REGULAR,
    fontWeight: '600',
    lineHeight: 20,
    flex: 1,
  },
  taskBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  taskBadgeText: {
    fontSize: 9,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  taskListCompleteContainer: {
    paddingVertical: 16,
  },
});