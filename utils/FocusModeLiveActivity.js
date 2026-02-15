/**
 * FocusModeLiveActivity.js
 * 
 * JavaScript wrapper for the iOS Live Activity that shows Focus Mode progress
 * on the Lock Screen and Dynamic Island.
 */

import { NativeModules, Platform } from 'react-native';

const { NeurosLiveActivity } = NativeModules;

// Check if the native module is available
const isModuleAvailable = () => {
  if (Platform.OS !== 'ios') {
    return false;
  }
  if (!NeurosLiveActivity) {
    console.warn('⚠️ [FocusModeLiveActivity] Native module not available. Live Activities disabled.');
    return false;
  }
  return true;
};

export const FocusModeLiveActivity = {
  /**
   * Start a Live Activity when Focus Mode begins
   * 
   * @param {Object} routine - The routine object
   * @param {string} routine.id - Routine ID
   * @param {string} routine.name - Routine name
   * @param {Array} routine.tasks - Array of task/step strings
   */
  start: async (routine) => {
    if (!isModuleAvailable()) {
      return { success: false, error: 'Not available on this platform' };
    }

    try {
      const tasks = routine.tasks || [];
      
      if (tasks.length === 0) {
        console.log('⚠️ [FocusModeLiveActivity] No tasks in routine, skipping Live Activity');
        return { success: false, error: 'No tasks in routine' };
      }

      console.log('🚀 [FocusModeLiveActivity] Starting Live Activity for:', routine.name);
      
      const result = await NeurosLiveActivity.startRoutineActivity(
        routine.name,           // routineTitle
        routine.id,             // routineId
        tasks[0] || 'Step 1',   // currentStepName
        tasks.length,           // totalSteps
        0                       // currentStepIndex (0-based)
      );
      
      console.log('✅ [FocusModeLiveActivity] Started:', result);
      return { success: true, activityId: result.activityId };
    } catch (error) {
      console.error('❌ [FocusModeLiveActivity] Failed to start:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Update the Live Activity with elapsed time and step info
   * 
   * @param {Object} params
   * @param {number} params.stepElapsedSeconds - Seconds elapsed in current step
   * @param {number} params.currentStepIndex - Current step index (0-based)
   * @param {number} params.totalSteps - Total number of steps
   * @param {string} params.currentStepName - Current step text
   * @param {boolean} params.isRunning - Whether timer is running (not paused)
   */
  updateStep: async ({
    stepElapsedSeconds,
    currentStepIndex,
    totalSteps,
    currentStepName,
    isRunning = true,
  }) => {
    if (!isModuleAvailable()) {
      return { success: false, error: 'Not available' };
    }

    try {
      const result = await NeurosLiveActivity.updateActivity(
        stepElapsedSeconds,   // stepElapsedSeconds
        currentStepIndex,     // currentStepIndex (0-based)
        totalSteps,           // totalSteps
        currentStepName,      // currentStepName
        isRunning             // isRunning
      );
      
      return { success: true };
    } catch (error) {
      // Silently ignore "No active Live Activity" errors - this is expected
      // when the user hasn't started a Live Activity or it was dismissed
      if (error.message?.includes('No active Live Activity')) {
        return { success: false, error: 'NO_ACTIVITY' };
      }
      console.error('❌ [FocusModeLiveActivity] Failed to update:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * End the Live Activity
   */
  end: async (completed = true, totalElapsedSeconds = 0) => {
    if (!isModuleAvailable()) {
      return { success: false, error: 'Not available' };
    }

    try {
      console.log('🏁 [FocusModeLiveActivity] Ending');
      const result = await NeurosLiveActivity.endActivity();
      console.log('✅ [FocusModeLiveActivity] Ended:', result);
      return { success: true };
    } catch (error) {
      // Silently ignore "No active Live Activity" errors
      if (error.message?.includes('No active Live Activity')) {
        return { success: false, error: 'NO_ACTIVITY' };
      }
      console.error('❌ [FocusModeLiveActivity] Failed to end:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Check if Live Activities are enabled
   */
  isEnabled: async () => {
    if (!isModuleAvailable()) {
      return false;
    }

    try {
      const result = await NeurosLiveActivity.areActivitiesEnabled();
      return result.enabled;
    } catch (error) {
      return false;
    }
  },

  /**
   * End all Live Activities (cleanup)
   */
  endAll: async () => {
    if (!isModuleAvailable()) {
      return { success: false };
    }

    try {
      const result = await NeurosLiveActivity.endAllActivities();
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },
};

export default FocusModeLiveActivity;
