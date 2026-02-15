/**
 * repeatableRoutineHelpers.js
 * 
 * Centralized logic for repeatable routine behavior
 * Handles completion tracking, visual states, and validation
 */

// ============================================
// CONSTANTS
// ============================================

export const REPEATABLE_CONSTANTS = {
  MAX_COMPLETIONS: 5,
  COMPLETION_OPACITY_THRESHOLD: 5, // Only fade after this many completions
  REGULAR_OPACITY: 1.0,
  COMPLETED_OPACITY: 0.9,
  NON_INTERACTIVE_OPACITY: 0.5,
};

// ============================================
// STATE HELPERS
// ============================================

/**
 * Calculate visual state for a repeatable routine
 * @param {Object} params
 * @param {boolean} params.isRepeatable - Is this a repeatable routine?
 * @param {boolean} params.isCompleted - Has routine been completed at least once?
 * @param {number} params.completionCount - Number of completions (0-5)
 * @param {boolean} params.isInteractive - Is the card interactive (today's date)?
 * @returns {Object} Visual state properties
 */
export function getRepeatableVisualState({ 
  isRepeatable, 
  isCompleted, 
  completionCount = 0,
  isInteractive = true 
}) {
  // Non-interactive cards always faded
  if (!isInteractive) {
    const result = {
      cardOpacity: REPEATABLE_CONSTANTS.NON_INTERACTIVE_OPACITY,
      textOpacity: REPEATABLE_CONSTANTS.NON_INTERACTIVE_OPACITY,
      shouldShowAsComplete: isCompleted,
      isMaxedOut: false,
    };
    return result;
  }

  // Non-repeatable routines: standard behavior
  if (!isRepeatable) {
    const result = {
      cardOpacity: isCompleted 
        ? REPEATABLE_CONSTANTS.COMPLETED_OPACITY 
        : REPEATABLE_CONSTANTS.REGULAR_OPACITY,
      textOpacity: isCompleted 
        ? REPEATABLE_CONSTANTS.COMPLETED_OPACITY 
        : REPEATABLE_CONSTANTS.REGULAR_OPACITY,
      shouldShowAsComplete: isCompleted,
      isMaxedOut: isCompleted,
    };
    return result;
  }

  // Repeatable routines: special logic
  const isMaxedOut = completionCount >= REPEATABLE_CONSTANTS.MAX_COMPLETIONS;
  const shouldFade = isMaxedOut;

  const result = {
    cardOpacity: shouldFade 
      ? REPEATABLE_CONSTANTS.COMPLETED_OPACITY 
      : REPEATABLE_CONSTANTS.REGULAR_OPACITY,
    textOpacity: shouldFade 
      ? REPEATABLE_CONSTANTS.COMPLETED_OPACITY 
      : REPEATABLE_CONSTANTS.REGULAR_OPACITY,
    shouldShowAsComplete: isMaxedOut,
    isMaxedOut,
  };
  
  
  return result;
}

/**
 * Get button properties for repeatable routine
 * @param {Object} params
 * @param {boolean} params.isRepeatable - Is this a repeatable routine?
 * @param {boolean} params.isCompleted - Has routine been completed?
 * @param {number} params.completionCount - Number of completions
 * @param {boolean} params.isInteractive - Is the card interactive?
 * @returns {Object} Button state
 */
export function getRepeatableButtonState({ 
  isRepeatable, 
  isCompleted, 
  completionCount = 0,
  isInteractive = true 
}) {
  // Non-interactive: always disabled
  if (!isInteractive) {
    const result = {
      isEnabled: false,
      opacity: REPEATABLE_CONSTANTS.NON_INTERACTIVE_OPACITY,
      activeOpacity: 1,
      buttonText: isCompleted ? 'COMPLETED ✓' : 'COMPLETE ROUTINE',
    };
    return result;
  }

  // Non-repeatable: disable after first completion
  if (!isRepeatable) {
    const result = {
      isEnabled: !isCompleted,
      opacity: isCompleted 
        ? REPEATABLE_CONSTANTS.NON_INTERACTIVE_OPACITY 
        : REPEATABLE_CONSTANTS.REGULAR_OPACITY,
      activeOpacity: isCompleted ? 1 : 0.7,
      buttonText: isCompleted ? 'COMPLETED ✓' : 'COMPLETE ROUTINE',
    };
    return result;
  }

  // Repeatable: can complete up to 5 times
  const isMaxedOut = completionCount >= REPEATABLE_CONSTANTS.MAX_COMPLETIONS;
  const canComplete = !isMaxedOut;

  let buttonText;
  if (isMaxedOut) {
    buttonText = 'COMPLETED ✓';
  } else if (completionCount > 0) {
    buttonText = `COMPLETE AGAIN (${completionCount}/${REPEATABLE_CONSTANTS.MAX_COMPLETIONS})`;
  } else {
    buttonText = 'COMPLETE ROUTINE';
  }

  const result = {
    isEnabled: canComplete,
    opacity: isMaxedOut 
      ? REPEATABLE_CONSTANTS.NON_INTERACTIVE_OPACITY 
      : REPEATABLE_CONSTANTS.REGULAR_OPACITY,
    activeOpacity: isMaxedOut ? 1 : 0.7,
    buttonText,
  };
  
  
  return result;
}

/**
 * Check if a routine can be completed
 * @param {Object} params
 * @param {boolean} params.isRepeatable - Is this a repeatable routine?
 * @param {boolean} params.isCompleted - Has routine been completed?
 * @param {number} params.completionCount - Number of completions
 * @param {boolean} params.isInteractive - Is the card interactive?
 * @returns {boolean} Can the routine be completed?
 */
export function canCompleteRoutine({ 
  isRepeatable, 
  isCompleted, 
  completionCount = 0,
  isInteractive = true 
}) {
  if (!isInteractive) return false;
  
  if (!isRepeatable) {
    return !isCompleted;
  }
  
  return completionCount < REPEATABLE_CONSTANTS.MAX_COMPLETIONS;
}

/**
 * Get completion tracker dots data
 * @param {number} completionCount - Current completion count
 * @param {string} completeColor - Color for completed dots
 * @param {string} incompleteColor - Color for incomplete dots
 * @param {string} borderColor - Optional border color (defaults to black for empty dots)
 * @returns {Array} Array of dot states
 */
export function getCompletionDots(completionCount = 0, completeColor = '#00ff88', incompleteColor = 'rgba(255,255,255,0.1)', borderColor = null) {
  return Array.from({ length: REPEATABLE_CONSTANTS.MAX_COMPLETIONS }).map((_, index) => {
    const isCompleted = index < completionCount;
    return {
      index,
      isCompleted,
      backgroundColor: isCompleted ? completeColor : incompleteColor,
      borderColor: borderColor || (isCompleted ? completeColor : '#000000'), // Use black border for empty dots
    };
  });
}

/**
 * Get human-readable status message
 * @param {Object} params
 * @param {boolean} params.isRepeatable - Is this a repeatable routine?
 * @param {number} params.completionCount - Number of completions
 * @returns {string} Status message
 */
export function getStatusMessage({ isRepeatable, completionCount = 0 }) {
  if (!isRepeatable) {
    return completionCount > 0 ? 'Completed' : 'Not completed';
  }

  if (completionCount === 0) {
    return 'Ready to complete';
  } else if (completionCount < REPEATABLE_CONSTANTS.MAX_COMPLETIONS) {
    return `${completionCount}/${REPEATABLE_CONSTANTS.MAX_COMPLETIONS} completions`;
  } else {
    return 'All repetitions complete';
  }
}

/**
 * Validate completion count
 * @param {number} count - Completion count to validate
 * @returns {number} Validated count (0-5)
 */
export function validateCompletionCount(count) {
  const parsed = parseInt(count) || 0;
  return Math.max(0, Math.min(REPEATABLE_CONSTANTS.MAX_COMPLETIONS, parsed));
}

// ============================================
// EXPORTS
// ============================================

export const RepeatableRoutineHelpers = {
  CONSTANTS: REPEATABLE_CONSTANTS,
  getVisualState: getRepeatableVisualState,
  getButtonState: getRepeatableButtonState,
  canComplete: canCompleteRoutine,
  getCompletionDots,
  getStatusMessage,
  validateCompletionCount,
};

export default RepeatableRoutineHelpers;
