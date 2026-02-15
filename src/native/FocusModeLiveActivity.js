/**
 * FocusModeLiveActivity.js
 * 
 * JavaScript wrapper for iOS Live Activities during Focus Mode.
 * Shows routine progress on Lock Screen and Dynamic Island.
 * 
 * Only works on iOS 16.1+ devices. Gracefully degrades on older iOS and Android.
 */

import { Platform, NativeModules } from 'react-native';

const { NeurosLiveActivity } = NativeModules;

/**
 * Check if Live Activities are available and enabled
 */
const isAvailable = () => {
  return Platform.OS === 'ios' && NeurosLiveActivity != null;
};

/**
 * Start a Focus Mode Live Activity
 * 
 * @param {Object} params - Activity parameters
 * @param {string} params.routineId - Unique identifier for the routine
 * @param {string} params.routineName - Display name of the routine
 * @param {Array} params.steps - Array of step objects with { name, id }
 * @param {Array} params.stepDurations - Array of step durations in seconds
 * @returns {Promise<{ activityId: string, success: boolean }>}
 */
const startActivity = async ({ routineId, routineName, steps, stepDurations = [] }) => {
  if (!isAvailable()) {
    console.log('[FocusModeLiveActivity] Not available on this platform');
    return { success: false, reason: 'not_available' };
  }

  if (!steps || steps.length === 0) {
    console.warn('[FocusModeLiveActivity] No steps provided');
    return { success: false, reason: 'no_steps' };
  }

  try {
    const firstStepName = steps[0]?.name || steps[0] || 'Step 1';
    const firstStepDuration = stepDurations[0] || 60;

    const result = await NeurosLiveActivity.startRoutineActivity(
      routineName,           // routineTitle
      routineId,             // routineId
      firstStepName,         // currentStepName
      firstStepDuration,     // stepDuration (seconds)
      steps.length,          // totalSteps
      0                      // currentStepIndex (0-based)
    );

    console.log('[FocusModeLiveActivity] Started:', result);
    return result;
  } catch (error) {
    console.error('[FocusModeLiveActivity] Failed to start:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Update the Live Activity with new step progress
 * 
 * @param {Object} params - Update parameters
 * @param {number} params.currentStepIndex - Current step index (0-based)
 * @param {string} params.currentStepName - Name of the current step
 * @param {number} params.totalSteps - Total number of steps
 * @param {number} params.timeRemaining - Seconds remaining in current step
 * @param {number} params.stepTotalTime - Total seconds for current step
 * @param {boolean} params.isRunning - Whether timer is running (not paused)
 * @returns {Promise<{ success: boolean }>}
 */
const updateActivity = async ({
  currentStepIndex,
  currentStepName,
  totalSteps,
  timeRemaining,
  stepTotalTime,
  isRunning = true
}) => {
  if (!isAvailable()) {
    return { success: false, reason: 'not_available' };
  }

  try {
    const result = await NeurosLiveActivity.updateActivity(
      timeRemaining,
      stepTotalTime,
      currentStepIndex,
      totalSteps,
      currentStepName,
      isRunning
    );

    console.log('[FocusModeLiveActivity] Updated to step', currentStepIndex);
    return result;
  } catch (error) {
    // Silently handle "no active activity" - this is expected if user dismissed it
    if (error?.message?.includes('No active Live Activity') || error?.code === 'NO_ACTIVITY') {
      console.log('[FocusModeLiveActivity] No active activity to update (user may have dismissed it)');
      return { success: false, reason: 'no_activity' };
    }
    console.error('[FocusModeLiveActivity] Failed to update:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Update the paused state of the Live Activity
 * 
 * @param {boolean} isPaused - Whether the timer is paused
 * @param {Object} currentState - Current activity state
 * @returns {Promise<{ success: boolean }>}
 */
const setPausedState = async (isPaused, currentState = {}) => {
  if (!isAvailable()) {
    return { success: false, reason: 'not_available' };
  }

  try {
    const result = await NeurosLiveActivity.updateActivity(
      currentState.timeRemaining || 0,
      currentState.stepTotalTime || 60,
      currentState.currentStepIndex || 0,
      currentState.totalSteps || 1,
      currentState.currentStepName || 'Step',
      !isPaused
    );

    console.log('[FocusModeLiveActivity] Paused state:', isPaused);
    return result;
  } catch (error) {
    // Silently handle "no active activity" - this is expected if user dismissed it
    if (error?.message?.includes('No active Live Activity') || error?.code === 'NO_ACTIVITY') {
      console.log('[FocusModeLiveActivity] No active activity to pause (user may have dismissed it)');
      return { success: false, reason: 'no_activity' };
    }
    console.error('[FocusModeLiveActivity] Failed to set paused state:', error);
    return { success: false, error: error.message };
  }
};

/**
 * End the Focus Mode Live Activity
 * 
 * @param {boolean} completed - Whether the routine was completed (vs cancelled)
 * @param {number} totalElapsedSeconds - Total elapsed time in seconds
 * @returns {Promise<{ success: boolean }>}
 */
const endActivity = async (completed = false, totalElapsedSeconds = 0) => {
  if (!isAvailable()) {
    return { success: false, reason: 'not_available' };
  }

  try {
    const result = await NeurosLiveActivity.endActivity();

    console.log('[FocusModeLiveActivity] Ended (completed:', completed, ')');
    return result;
  } catch (error) {
    console.error('[FocusModeLiveActivity] Failed to end:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Check if Live Activities are enabled by the user
 * 
 * @returns {Promise<{ enabled: boolean }>}
 */
const areActivitiesEnabled = async () => {
  if (!isAvailable()) {
    return { enabled: false };
  }

  try {
    return await NeurosLiveActivity.areActivitiesEnabled();
  } catch (error) {
    console.error('[FocusModeLiveActivity] Error checking enabled:', error);
    return { enabled: false };
  }
};

/**
 * End all Live Activities (cleanup)
 * 
 * @returns {Promise<{ success: boolean }>}
 */
const endAllActivities = async () => {
  if (!isAvailable()) {
    return { success: false };
  }

  try {
    return await NeurosLiveActivity.endAllActivities();
  } catch (error) {
    console.error('[FocusModeLiveActivity] Error ending all:', error);
    return { success: false };
  }
};

const FocusModeLiveActivity = {
  isAvailable,
  startActivity,
  updateActivity,
  setPausedState,
  endActivity,
  areActivitiesEnabled,
  endAllActivities,
};

export default FocusModeLiveActivity;
