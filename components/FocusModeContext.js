import React, { createContext, useContext, useState, useEffect, useRef, useMemo, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FocusModeLiveActivity } from '../utils/FocusModeLiveActivity';

// ============================================
// FOCUS MODE CONTEXT
// Manages routine focus mode state globally so it persists across tab navigation
// Integrates with Apple Live Activities to show progress on Lock Screen
// ============================================

const FocusModeContext = createContext();

const FOCUS_MODE_STORAGE_KEY = 'phoenix_focus_mode_state';

export function FocusModeProvider({ children }) {
  // ============================================
  // FOCUS MODE TIMER STATE
  // Uses timestamp-based timing so it persists across app backgrounds/closes
  // ============================================
  const [activeRoutineId, setActiveRoutineId] = useState(null); // Which routine is in focus mode
  const [activeRoutineData, setActiveRoutineData] = useState(null); // Store the full routine object
  const [routineStartTime, setRoutineStartTime] = useState(null); // When the routine timer started (Date object)
  const [routineElapsedSeconds, setRoutineElapsedSeconds] = useState(0); // Total elapsed seconds (calculated from startTime)
  const [currentStepIndex, setCurrentStepIndex] = useState(0); // Which step is currently being timed (sequential)
  const [stepTimes, setStepTimes] = useState({}); // { stepIndex: elapsedSeconds } - frozen times for completed steps
  const [stepStartTime, setStepStartTime] = useState(null); // When current step started (Date object)
  const [timerSessionId, setTimerSessionId] = useState(null); // Supabase session ID for saving results
  const [isRestored, setIsRestored] = useState(false); // Track if state has been restored from storage
  const [isPaused, setIsPaused] = useState(false); // Track if timer is paused
  const [pausedElapsedSeconds, setPausedElapsedSeconds] = useState(0); // Elapsed seconds when paused
  const [pausedStepElapsedSeconds, setPausedStepElapsedSeconds] = useState(0); // Step elapsed seconds when paused

  // Timer ref for updating elapsed time
  const routineTimerRef = useRef(null);

  // ============================================
  // PERSIST FOCUS MODE STATE TO ASYNCSTORAGE
  // This allows timer to survive app closure and tab navigation
  // ============================================

  // Save focus mode state to AsyncStorage whenever it changes
  useEffect(() => {
    const saveFocusModeState = async () => {
      if (activeRoutineId && routineStartTime) {
        const stateToSave = {
          activeRoutineId,
          activeRoutineData,
          routineStartTime: routineStartTime.toISOString(),
          currentStepIndex,
          stepTimes,
          stepStartTime: stepStartTime?.toISOString() || null,
          timerSessionId,
        };
        try {
          await AsyncStorage.setItem(FOCUS_MODE_STORAGE_KEY, JSON.stringify(stateToSave));
          console.log('💾 [FOCUS MODE CONTEXT] State saved to AsyncStorage');
        } catch (e) {
          console.error('❌ [FOCUS MODE CONTEXT] Failed to save state:', e);
        }
      } else if (!activeRoutineId && isRestored) {
        // Clear saved state when focus mode ends (but only after initial restore)
        try {
          await AsyncStorage.removeItem(FOCUS_MODE_STORAGE_KEY);
          console.log('🗑️ [FOCUS MODE CONTEXT] State cleared from AsyncStorage');
        } catch (e) {
          console.error('❌ [FOCUS MODE CONTEXT] Failed to clear state:', e);
        }
      }
    };
    saveFocusModeState();
  }, [activeRoutineId, routineStartTime, currentStepIndex, stepTimes, stepStartTime, timerSessionId, isRestored]);

  // Restore focus mode state on mount
  useEffect(() => {
    const restoreFocusModeState = async () => {
      try {
        const savedState = await AsyncStorage.getItem(FOCUS_MODE_STORAGE_KEY);
        if (savedState) {
          const parsed = JSON.parse(savedState);
          console.log('🔄 [FOCUS MODE CONTEXT] Restoring saved state:', parsed.activeRoutineId);
          
          // Check if the session is from today (don't restore old sessions)
          const savedDate = new Date(parsed.routineStartTime);
          const today = new Date();
          const isSameDay = savedDate.toDateString() === today.toDateString();
          
          if (isSameDay) {
            setActiveRoutineId(parsed.activeRoutineId);
            setActiveRoutineData(parsed.activeRoutineData);
            setRoutineStartTime(new Date(parsed.routineStartTime));
            setCurrentStepIndex(parsed.currentStepIndex || 0);
            setStepTimes(parsed.stepTimes || {});
            setStepStartTime(parsed.stepStartTime ? new Date(parsed.stepStartTime) : new Date());
            setTimerSessionId(parsed.timerSessionId);
            console.log('✅ [FOCUS MODE CONTEXT] State restored successfully');
          } else {
            // Old session, clear it
            console.log('🗑️ [FOCUS MODE CONTEXT] Old session detected, clearing...');
            await AsyncStorage.removeItem(FOCUS_MODE_STORAGE_KEY);
          }
        }
      } catch (e) {
        console.error('❌ [FOCUS MODE CONTEXT] Failed to restore state:', e);
      }
      setIsRestored(true);
    };
    restoreFocusModeState();
  }, []);

  // Update elapsed seconds continuously when timer is active
  useEffect(() => {
    if (activeRoutineId && routineStartTime && stepStartTime && activeRoutineData && !isPaused) {
      // Calculate elapsed immediately
      const calculateElapsed = () => {
        const now = new Date();
        const routineElapsed = Math.floor((now - routineStartTime) / 1000);
        const stepElapsed = Math.floor((now - stepStartTime) / 1000);
        setRoutineElapsedSeconds(routineElapsed);
        
        // 🔔 Update Live Activity with current step elapsed time
        const tasks = activeRoutineData.tasks || [];
        if (tasks.length > 0) {
          FocusModeLiveActivity.updateStep({
            stepElapsedSeconds: stepElapsed,
            currentStepIndex: currentStepIndex,
            totalSteps: tasks.length,
            currentStepName: tasks[currentStepIndex] || 'Step',
            isRunning: true,
          }).catch(() => {}); // Silently fail - don't spam console
        }
      };
      calculateElapsed();
      
      // Update every second
      routineTimerRef.current = setInterval(calculateElapsed, 1000);
    } else if (!isPaused) {
      setRoutineElapsedSeconds(0);
    }
    
    return () => {
      if (routineTimerRef.current) {
        clearInterval(routineTimerRef.current);
        routineTimerRef.current = null;
      }
    };
  }, [activeRoutineId, routineStartTime, stepStartTime, currentStepIndex, activeRoutineData, isPaused]);

  // ============================================
  // FOCUS MODE ACTIONS
  // ============================================

  // Start focus mode for a routine
  const startFocusMode = async (routine, sessionId = null) => {
    console.log('🚀 [FOCUS MODE CONTEXT] Starting focus mode for routine:', routine.id);
    setActiveRoutineId(routine.id);
    setActiveRoutineData(routine);
    setRoutineStartTime(new Date());
    setCurrentStepIndex(0);
    setStepTimes({});
    setStepStartTime(new Date());
    setTimerSessionId(sessionId);
    
    // 🔔 Start Live Activity on Lock Screen
    try {
      const liveActivityResult = await FocusModeLiveActivity.start(routine);
      if (liveActivityResult.success) {
        console.log('🔔 [FOCUS MODE CONTEXT] Live Activity started on Lock Screen');
      }
    } catch (error) {
      console.warn('⚠️ [FOCUS MODE CONTEXT] Live Activity not available:', error);
    }
  };

  // Complete current step and move to next
  const completeCurrentStep = () => {
    if (!activeRoutineId || stepStartTime === null) return;
    
    const now = new Date();
    const stepElapsedSeconds = stepStartTime 
      ? Math.floor((now - stepStartTime) / 1000) 
      : 0;
    
    console.log(`✅ [FOCUS MODE CONTEXT] Completing step ${currentStepIndex}, elapsed: ${stepElapsedSeconds}s`);
    
    // Freeze the time for this step AND store the step start time for undo
    const newStepTimes = {
      ...stepTimes,
      [currentStepIndex]: {
        elapsed: stepElapsedSeconds,
        startTime: stepStartTime.toISOString(), // Store for undo restoration
      },
    };
    setStepTimes(newStepTimes);
    
    // Move to next step
    const nextStepIndex = currentStepIndex + 1;
    setCurrentStepIndex(nextStepIndex);
    setStepStartTime(new Date()); // Start timing next step
    
    // 🔔 Update Live Activity with new step (elapsed time starts at 0)
    if (activeRoutineData?.tasks) {
      const tasks = activeRoutineData.tasks;
      
      FocusModeLiveActivity.updateStep({
        stepElapsedSeconds: 0,  // New step starts at 0
        currentStepIndex: nextStepIndex,
        totalSteps: tasks.length,
        currentStepName: tasks[nextStepIndex] || 'Finishing...',
        isRunning: true,
      }).catch(err => console.warn('Live Activity update failed:', err));
    }
    
    return { stepIndex: currentStepIndex, elapsedSeconds: stepElapsedSeconds };
  };

  // Undo the last completed step (restore timer where it left off)
  const undoLastStep = () => {
    if (!activeRoutineId || currentStepIndex === 0) return;
    
    console.log(`↩️ [FOCUS MODE CONTEXT] Undoing step ${currentStepIndex - 1}`);
    
    const prevStepIndex = currentStepIndex - 1;
    
    // Get the saved step data for restoration
    const savedStepData = stepTimes[prevStepIndex];
    const savedElapsed = typeof savedStepData === 'object' ? savedStepData.elapsed : savedStepData;
    const savedStartTime = typeof savedStepData === 'object' && savedStepData.startTime 
      ? new Date(savedStepData.startTime) 
      : null;
    
    // Remove the frozen time for the step being undone
    const newStepTimes = { ...stepTimes };
    delete newStepTimes[prevStepIndex];
    setStepTimes(newStepTimes);
    
    // Move back to previous step
    setCurrentStepIndex(prevStepIndex);
    
    // Restore the step start time to continue where we left off
    // Calculate what the start time should be to preserve the elapsed time
    if (savedElapsed && savedElapsed > 0) {
      const now = new Date();
      const restoredStartTime = new Date(now.getTime() - (savedElapsed * 1000));
      setStepStartTime(restoredStartTime);
      console.log(`↩️ [FOCUS MODE CONTEXT] Restored timer at ${savedElapsed}s`);
    } else if (savedStartTime) {
      setStepStartTime(savedStartTime);
    } else {
      setStepStartTime(new Date());
    }
    
    // 🔔 Update Live Activity when undoing (show restored elapsed time)
    if (activeRoutineData?.tasks) {
      const tasks = activeRoutineData.tasks;
      
      FocusModeLiveActivity.updateStep({
        stepElapsedSeconds: savedElapsed || 0,
        currentStepIndex: prevStepIndex,
        totalSteps: tasks.length,
        currentStepName: tasks[prevStepIndex] || 'Step',
        isRunning: true,
      }).catch(err => console.warn('Live Activity update failed:', err));
    }
    
    return prevStepIndex;
  };

  // Toggle pause/resume for focus mode timer
  const togglePause = useCallback(() => {
    if (!activeRoutineId) return;
    
    if (isPaused) {
      // Resuming - adjust start times to account for pause duration
      const pauseDuration = routineElapsedSeconds - pausedElapsedSeconds;
      const now = new Date();
      
      // Adjust routine start time
      const newRoutineStartTime = new Date(now.getTime() - (pausedElapsedSeconds * 1000));
      setRoutineStartTime(newRoutineStartTime);
      
      // Adjust step start time
      const newStepStartTime = new Date(now.getTime() - (pausedStepElapsedSeconds * 1000));
      setStepStartTime(newStepStartTime);
      
      console.log('▶️ [FOCUS MODE CONTEXT] Resumed timer');
      setIsPaused(false);
    } else {
      // Pausing - save current elapsed times
      const stepElapsed = stepStartTime ? Math.floor((new Date() - stepStartTime) / 1000) : 0;
      setPausedElapsedSeconds(routineElapsedSeconds);
      setPausedStepElapsedSeconds(stepElapsed);
      console.log('⏸️ [FOCUS MODE CONTEXT] Paused timer at', routineElapsedSeconds, 'seconds');
      setIsPaused(true);
    }
  }, [activeRoutineId, isPaused, routineElapsedSeconds, pausedElapsedSeconds, pausedStepElapsedSeconds, stepStartTime]);

  // End focus mode (complete or cancel)
  const endFocusMode = async (completed = false) => {
    console.log('🏁 [FOCUS MODE CONTEXT] Ending focus mode');
    
    // Calculate total elapsed time
    const totalElapsed = routineStartTime 
      ? Math.floor((new Date() - routineStartTime) / 1000)
      : 0;
    
    // 🔔 End Live Activity
    try {
      await FocusModeLiveActivity.end(completed, totalElapsed);
      console.log('🔔 [FOCUS MODE CONTEXT] Live Activity ended');
    } catch (error) {
      console.warn('⚠️ [FOCUS MODE CONTEXT] Failed to end Live Activity:', error);
    }
    
    setActiveRoutineId(null);
    setActiveRoutineData(null);
    setRoutineStartTime(null);
    setRoutineElapsedSeconds(0);
    setCurrentStepIndex(0);
    setStepTimes({});
    setStepStartTime(null);
    setTimerSessionId(null);
    setIsPaused(false);
    setPausedElapsedSeconds(0);
    setPausedStepElapsedSeconds(0);
  };

  // Get the total time for all steps
  const getTotalStepTime = useCallback(() => {
    return Object.values(stepTimes).reduce((sum, time) => sum + time, 0);
  }, [stepTimes]);

  // Check if a specific routine is in focus mode
  const isRoutineInFocusMode = useCallback((routineId) => {
    return activeRoutineId === routineId;
  }, [activeRoutineId]);

  // Memoize context value to prevent unnecessary re-renders
  // routineElapsedSeconds changes every second, but most consumers don't need it
  const value = useMemo(() => ({
    // State
    activeRoutineId,
    activeRoutineData,
    routineStartTime,
    routineElapsedSeconds,
    currentStepIndex,
    stepTimes,
    stepStartTime,
    timerSessionId,
    isRestored,
    isPaused,
    
    // Computed
    isFocusModeActive: !!activeRoutineId,
    
    // Actions
    startFocusMode,
    completeCurrentStep,
    undoLastStep,
    endFocusMode,
    getTotalStepTime,
    isRoutineInFocusMode,
    togglePause,
    
    // Direct setters (for advanced use cases)
    setActiveRoutineId,
    setActiveRoutineData,
    setCurrentStepIndex,
    setStepTimes,
    setStepStartTime,
    setTimerSessionId,
  }), [
    activeRoutineId,
    activeRoutineData,
    routineStartTime,
    routineElapsedSeconds,
    currentStepIndex,
    stepTimes,
    stepStartTime,
    timerSessionId,
    isRestored,
    isPaused,
    startFocusMode,
    completeCurrentStep,
    undoLastStep,
    endFocusMode,
    togglePause,
    getTotalStepTime,
    isRoutineInFocusMode,
  ]);

  return (
    <FocusModeContext.Provider value={value}>
      {children}
    </FocusModeContext.Provider>
  );
}

export function useFocusMode() {
  const context = useContext(FocusModeContext);
  if (!context) {
    throw new Error('useFocusMode must be used within a FocusModeProvider');
  }
  return context;
}

export default FocusModeContext;
