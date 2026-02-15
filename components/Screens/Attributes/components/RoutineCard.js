import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Animated, Dimensions } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { useBackground } from '../../../BackgroundContext';
import RepeatableRoutineHelpers from '../utils/repeatableRoutineHelpers';
import { ROUTINE_CATEGORIES } from '../constants';
import * as Haptics from '../../../../utils/haptics';

// iPad responsive constants
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IS_TABLET = SCREEN_WIDTH >= 768;
const CARD_PADDING = IS_TABLET ? 14 : 10;
const FONT_SCALE = IS_TABLET ? 1.15 : 1;

// ============================================
// STEP TIMER HELPER FUNCTION
// ============================================
const formatStepTimer = (totalSeconds) => {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
};

const DAYS_SHORT = {
  monday: 'M',
  tuesday: 'T',
  wednesday: 'W',
  thursday: 'T',
  friday: 'F',
  saturday: 'S',
  sunday: 'S',
};

const LOCATION_ICONS = {
  home: 'home',
  work: 'briefcase',
  school: 'graduation-cap',
  out: 'walking',
  gym: 'dumbbell',
  other: 'map-marker-alt',
};

export default function RoutineCard({
  routine,
  isExpanded,
  completedTaskIndices = [],
  isFullyCompleted,
  isCompleted = false, // Track if the entire routine is completed
  isMissed = false, // Track if this is a missed past routine (RED indicator)
  isCurrent = false, // NEW: Track if this is the current routine (neon white highlight)
  isInteractive = true, // NEW: Controls if the card is clickable (false for past/future dates)
  completionCount = 0, // For repeatable routines
  streak = 0, // NEW: Current routine streak count
  selectedDate, // NEW: The date being viewed (to check if future/past/today)
  currentBackground,
  isPremium = false, // Whether user is premium (affects XP display: 100 vs 50)
  onToggleExpand,
  onCompleteTask,
  onUndoTask, // NEW: Handler to undo a completed task (focus mode only)
  onEdit,
  onDelete,
  onComplete,
  onUnlockScreentime, // NEW: Handler to complete routine AND unlock screentime
  categoryData, // { icon, color, name }
  onRoutinePress, // Assuming this triggers the Options Modal (which has the "Start" button)
  // ============================================
  // FOCUS MODE PROPS
  // ============================================
  isActiveInFocusMode = false, // Is this the routine currently in focus mode?
  isLockedByFocusMode = false, // Is this routine locked because another is in focus mode?
  focusModeActive = false, // Is any routine in focus mode?
  onStartFocusMode, // Handler to start focus mode for this routine
  currentFocusStepIndex = null, // Which step is currently being timed (sequential)
  stepTimes = {}, // { stepIndex: elapsedSeconds } - Time recorded per step (frozen for completed steps)
  stepStartTime = null, // When current step started (Date object or ISO string) - for calculating live step timer
  routineElapsedSeconds = 0, // Total time elapsed in focus mode
  averageStepTimes = {}, // { stepIndex: averageSeconds } - Average time per step from past completions
}) {
  const { theme } = useBackground();
  const [showActions, setShowActions] = useState(false);
  const [showSteps, setShowSteps] = useState(false); // New state for steps dropdown
  const [currentStepElapsed, setCurrentStepElapsed] = useState(0); // Live timer for current step
  
  // Step timer animation
  const stepPulseAnim = useRef(new Animated.Value(1)).current;
  const startButtonPulseAnim = useRef(new Animated.Value(1)).current;
  const stepTimerRef = useRef(null);
  
  // Auto-expand steps when in focus mode
  useEffect(() => {
    if (isActiveInFocusMode && !showSteps) {
      setShowSteps(true);
    }
  }, [isActiveInFocusMode]);

  // Calculate current step elapsed time from stepStartTime (timestamp-based)
  useEffect(() => {
    if (isActiveInFocusMode && stepStartTime && currentFocusStepIndex !== null) {
      const calculateStepElapsed = () => {
        const startTime = typeof stepStartTime === 'string' ? new Date(stepStartTime) : stepStartTime;
        const now = new Date();
        const elapsed = Math.floor((now - startTime) / 1000);
        setCurrentStepElapsed(elapsed);
      };
      
      // Calculate immediately
      calculateStepElapsed();
      
      // Update every second
      stepTimerRef.current = setInterval(calculateStepElapsed, 1000);
    } else {
      setCurrentStepElapsed(0);
    }
    
    return () => {
      if (stepTimerRef.current) {
        clearInterval(stepTimerRef.current);
        stepTimerRef.current = null;
      }
    };
  }, [isActiveInFocusMode, stepStartTime, currentFocusStepIndex]);
  
  // Pulse animation for current step timer
  useEffect(() => {
    if (isActiveInFocusMode && currentFocusStepIndex !== null) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(stepPulseAnim, {
            toValue: 1.05,
            duration: 800,
            useNativeDriver: true,
          }),
          Animated.timing(stepPulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      stepPulseAnim.setValue(1);
    }
  }, [isActiveInFocusMode, currentFocusStepIndex]);

  // Pulse animation for START button when steps dropdown is open
  useEffect(() => {
    if (showSteps && !focusModeActive && !isCompleted) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(startButtonPulseAnim, {
            toValue: 1.08,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(startButtonPulseAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      startButtonPulseAnim.setValue(1);
    }
  }, [showSteps, focusModeActive, isCompleted]);

  // --- XP CALCULATION ---
  // Calculate XP reward based on routine type and premium status
  const getXPReward = () => {
    if (routine.is_repeatable) {
      // Repeatable routines: Premium = 25 XP, Free = 12 XP
      return isPremium ? 25 : 12;
    }
    // Regular routines: Free = 50 XP, Premium = 100 XP
    return isPremium ? 100 : 50;
  };
  const xpReward = getXPReward();

  // --- COLOR DEFINITIONS ---
  // 🎨 Dynamic accent color - use purple for pastel theme (better contrast), darker green for others
  const isPastelTheme = currentBackground?.id === 'pastel';
  const completeColor = isPastelTheme ? '#9933ff' : '#00aa55'; // Purple for pastel, darker green for others
  const incompleteColor = '#ff4757'; // Red/Reddish-Orange for incomplete
  const whiteNeon = '#ffffff'; // White neon border
  
  const accentCyan = isPastelTheme ? '#9933ff' : '#00d9ff'; // Purple for pastel, cyan for others
  // -----------------------------
  
  // Get category info - match routine.type against ROUTINE_CATEGORIES for consistent colors/icons
  const getCategory = () => {
    // First try to match routine.type against ROUTINE_CATEGORIES
    if (routine.type) {
      const categoryMatch = ROUTINE_CATEGORIES.find(cat => 
        cat.id?.toLowerCase() === routine.type?.toLowerCase() ||
        cat.name?.toLowerCase() === routine.type?.toLowerCase()
      );
      if (categoryMatch) {
        return {
          icon: categoryMatch.icon,
          color: categoryMatch.color,
          name: categoryMatch.name
        };
      }
    }
    // Fall back to categoryData from parent if provided
    if (categoryData) {
      return categoryData;
    }
    // Default fallback
    return { 
      icon: routine.type === 'protocol' ? 'shield-check' : 'clipboard',
      color: currentBackground.accentColor,
      name: routine.type?.toUpperCase() || 'ROUTINE'
    };
  };
  const category = getCategory();
  
  // Determine if routine is late (past end time OR on a past date and not completed)
  // NOTE: Returns false if already completed - late completion still shows as complete
  // ALSO: Returns false for FUTURE dates - can't be late if it hasn't happened yet!
  // ALSO: Returns false if routine was created today (grace period for new routines)
  const isLate = () => {
    if (isCompleted || !routine.end_time) return false; // ✅ Completed late = still green
    
    // 🆕 Grace period: If routine was created today, don't mark as late
    // This allows users to create routines past their window time without penalty
    if (routine.created_at) {
      const createdDate = new Date(routine.created_at);
      createdDate.setHours(0, 0, 0, 0);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      // If created today, give a grace period - don't mark as late
      if (createdDate.getTime() === today.getTime()) {
        return false;
      }
    }
    
    // 🔥 Check if viewing a past/present/future date
    if (selectedDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const viewingDate = new Date(selectedDate);
      viewingDate.setHours(0, 0, 0, 0);
      
      // If viewing a FUTURE date, routine can't be late yet
      if (viewingDate > today) {
        return false;
      }
      
      // 🔴 If viewing a PAST date (not today), and routine is not completed = RED (missed)
      if (viewingDate < today) {
        return true; // Past incomplete routine = always late/red
      }
      
      // For TODAY only, check if past the end time
      if (viewingDate.getTime() === today.getTime()) {
        const now = new Date();
        const [hours, minutes] = routine.end_time.split(':');
        const endTime = new Date();
        endTime.setHours(parseInt(hours), parseInt(minutes), 0);
        return now > endTime;
      }
    }
    
    // Fallback: Check current time against end time (for today)
    const now = new Date();
    const [hours, minutes] = routine.end_time.split(':');
    const endTime = new Date();
    endTime.setHours(parseInt(hours), parseInt(minutes), 0);
    return now > endTime;
  };
  
  const routineIsLate = isLate();

  // Format time for display in 12-hour format with AM/PM
  const formatTime = (timeStr) => {
    if (!timeStr) return '';
    let [hours, minutes] = timeStr.split(':');
    let hour = parseInt(hours, 10);
    let ampm = hour >= 12 ? 'PM' : 'AM';
    let displayHour = hour % 12;
    if (displayHour === 0) displayHour = 12;
    return `${displayHour}:${minutes.padStart(2, '0')} ${ampm}`;
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete Routine',
      `Are you sure you want to delete "${routine.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: () => onDelete && onDelete(routine.id)
        }
      ]
    );
  };
  
  // Note: isInteractive is now passed as a prop from RoutinesView (based on selected date)

  // ============================================
  // REPEATABLE ROUTINE LOGIC (using helpers)
  // ============================================
  
  // Get visual state for the card (opacity, styling)
  const visualState = RepeatableRoutineHelpers.getVisualState({
    isRepeatable: routine.is_repeatable,
    isCompleted,
    completionCount,
    isInteractive,
  });
  
  // Get button state (enabled, text, opacity)
  const buttonState = RepeatableRoutineHelpers.getButtonState({
    isRepeatable: routine.is_repeatable,
    isCompleted,
    completionCount,
    isInteractive,
  });
  
  // Get completion dots data
  const completionDots = routine.is_repeatable 
    ? RepeatableRoutineHelpers.getCompletionDots(
        completionCount, 
        completeColor, 
        'rgba(255,255,255,0.1)',
        theme.repeatDotBorder || '#000000' // Use theme border or default to black
      )
    : [];
  
  // Check if routine can be completed
  const canComplete = RepeatableRoutineHelpers.canComplete({
    isRepeatable: routine.is_repeatable,
    isCompleted,
    completionCount,
    isInteractive,
  });
  
  // ============================================

  // --- 💣 ULTIMATE NUCLEAR OPTION: ALL INDICATORS THE SAME COLOR! 💣 ---
  // No green, no red, no status colors - just accent color for EVERYTHING!
  const indicatorColor = currentBackground.accentColor; // Same color always, no matter what!
  
  // --- INDICATOR GLOW STYLE ---
  const indicatorGlowStyle = {
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 12,
    elevation: 10,
  };

  // --- CARD BORDER & GLOW LOGIC ---
  // 🚨 STRICT PRIORITY ORDER - DO NOT REORDER!
  // 1. Completed (green) - HIGHEST PRIORITY
  // 2. Late/Missed (red) - Only if NOT completed
  // 3. Current (white) - Only if NOT completed or late
  // 4. Default (theme) - Fallback
  
  let cardBorderColor = theme.cardBorder; // Default
  let cardGlowStyle = {
    shadowColor: theme.cardShadow,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  };

  // 🟢 PRIORITY 1: COMPLETED - Always show green if completed (overrides everything)
  if (isCompleted || visualState.shouldShowAsComplete) {
    cardBorderColor = '#00ff88'; // Neon green
    cardGlowStyle = {
      shadowColor: '#00ff88',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.35,
      shadowRadius: 8,
      elevation: 6,
      borderWidth: 2,
    };
  }
  // 🔴 PRIORITY 2: LATE/MISSED - Only if NOT completed
  else if ((routineIsLate || isMissed) && !isCompleted && !visualState.shouldShowAsComplete) {
    cardBorderColor = '#ff0844'; // Neon red
    cardGlowStyle = {
      shadowColor: '#ff0844',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.35,
      shadowRadius: 8,
      elevation: 6,
      borderWidth: 2,
    };
  }
  // ⚪ PRIORITY 3: CURRENT - Only if NOT completed and NOT late
  else if (isCurrent && !isCompleted && !routineIsLate && !isMissed) {
    cardBorderColor = '#ffffff'; // Neon white
    cardGlowStyle = {
      shadowColor: '#ffffff',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.35,
      shadowRadius: 8,
      elevation: 6,
      borderWidth: 2,
    };
  }
  
  const cardBackgroundColor = theme.cardBg;
  // -----------------------------
  
  // Combined Press Handler
  const handleCardPress = () => {
    if (!isInteractive) {
      return;
    }
    
    // Haptic feedback on card press
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    if (onRoutinePress) {
      onRoutinePress(routine);
    }
  };

  return (
    <View style={[
      styles.card,
      {
        borderColor: cardBorderColor,
        backgroundColor: cardBackgroundColor,
        // Use helper to determine opacity
        opacity: visualState.cardOpacity,
        ...cardGlowStyle,
      },
    ]}>
      {/* Header - The main tap target */}
      <TouchableOpacity 
        style={[styles.header, visualState.shouldShowAsComplete && styles.headerCompleted]}
        onPress={handleCardPress} // This calls the function with the logs
        activeOpacity={isInteractive ? 0.7 : 1} // No press effect if not interactive
        disabled={!isInteractive} // Completely disable touch on non-interactive cards
      >
        <View style={styles.headerLeft}>
          {/* Time Window Display */}
          <View style={styles.timeWindow}>
            <Text style={[
              styles.timeText, 
              { 
                color: theme.textPrimary,
                // Only apply text shadow for dark themes (not pastel or minimalWhite)
                ...(currentBackground?.id !== 'pastel' && currentBackground?.id !== 'minimalWhite' ? {
                  textShadowColor: theme.cardShadow,
                  textShadowOffset: { width: 0, height: 0 },
                  textShadowRadius: 4,
                } : {}),
              }
            ]}>
              {formatTime(routine.start_time || routine.startTime)}
            </Text>
            <Text style={[
              styles.timeText, 
              { 
                color: theme.textSecondary,
                fontSize: 13,
                opacity: 0.8,
                // Only apply text shadow for dark themes (not pastel or minimalWhite)
                ...(currentBackground?.id !== 'pastel' && currentBackground?.id !== 'minimalWhite' ? {
                  textShadowColor: theme.cardShadow,
                  textShadowOffset: { width: 0, height: 0 },
                  textShadowRadius: 4,
                } : {}),
              }
            ]}>
              {formatTime(routine.end_time || routine.endTime)}
            </Text>
          </View>
          <View style={styles.headerInfo}>
            <Text 
              style={[
                styles.routineName, 
                { 
                  // Only apply text shadow for dark themes (not pastel or minimalWhite)
                  ...(currentBackground?.id !== 'pastel' && currentBackground?.id !== 'minimalWhite' ? {
                    textShadowColor: theme.cardShadow,
                    textShadowOffset: { width: 0, height: 0 },
                    textShadowRadius: 4,
                  } : {}),
                  // For repeatable: only strikethrough after 5th completion
                  textDecorationLine: visualState.shouldShowAsComplete ? 'line-through' : 'none',
                  // Use theme text color (black for pastel, white for others)
                  color: theme.textPrimary,
                  // Use helper to determine text opacity
                  opacity: (isCompleted || visualState.shouldShowAsComplete) ? 0.8 : 1,
                }
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {routine.name}
            </Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          {/* Category Circle Icon - Only show if category was explicitly set */}
          {(routine.type || categoryData) && category && category.icon && (
            <View style={[styles.categoryCircle, { 
              backgroundColor: category.color + '20',
              borderColor: category.color + '60',
            }]}>
              <FontAwesome5 
                name={category.icon} 
                size={IS_TABLET ? 12 : 10} 
                color={category.color}
                solid
              />
            </View>
          )}
          
          {/* Streak Flame Indicator */}
          {streak > 0 && (
            <View style={[styles.streakIndicator, { 
              backgroundColor: streak >= 30 ? '#e85500' + '25' : streak >= 7 ? '#ff6600' + '20' : '#ff8800' + '15',
              borderColor: streak >= 30 ? '#e85500' + '70' : streak >= 7 ? '#ff6600' + '60' : '#ff8800' + '50',
            }]}>
              <FontAwesome5 
                name="fire-alt" 
                size={IS_TABLET ? 12 : 10} 
                color={streak >= 30 ? '#e85500' : streak >= 7 ? '#ff6600' : '#ff8800'}
                solid
              />
              <Text style={[styles.streakText, { 
                color: streak >= 30 ? '#e85500' : streak >= 7 ? '#ff6600' : '#ff8800' 
              }]}>
                {Math.floor(streak)}
              </Text>
            </View>
          )}
          
          {/* Steps Dropdown Toggle - Only show if routine has tasks */}
          {routine.tasks && routine.tasks.length > 0 && (
            <TouchableOpacity
              style={[styles.stepsDropdownButton, {
                backgroundColor: category.color + '20',
                borderColor: category.color + '50',
              }]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setShowSteps(!showSteps);
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <FontAwesome5
                name={showSteps ? 'chevron-up' : 'chevron-down'}
                size={IS_TABLET ? 12 : 10}
                color={category.color}
              />
            </TouchableOpacity>
          )}
        </View>
      </TouchableOpacity>

      {/* Collapsible Steps Dropdown - Shows outside of expanded view */}
      {showSteps && routine.tasks && routine.tasks.length > 0 && (
        <View style={[styles.stepsDropdown, { backgroundColor: theme.cardBg, borderTopColor: accentCyan }]}>
          {/* Steps Header with Start Focus Mode Button */}
          <View style={[styles.stepsHeader, { borderBottomColor: accentCyan }]}>
            <Text style={[styles.stepsHeaderText, { color: isActiveInFocusMode ? accentCyan : theme.textAccent }]}>
              {isActiveInFocusMode ? '⏱️ FOCUS MODE ACTIVE' : 'ROUTINE STEPS'}
            </Text>
          </View>
          
          {/* Step Items */}
          {routine.tasks.map((task, index) => {
            const isTaskCompleted = completedTaskIndices.includes(index);
            const totalSteps = routine.tasks.length;
            const allStepsCompleted = isActiveInFocusMode && currentFocusStepIndex >= totalSteps;
            
            const isCurrentStep = isActiveInFocusMode && currentFocusStepIndex === index && !allStepsCompleted;
            const isPastStep = isActiveInFocusMode && (index < currentFocusStepIndex || allStepsCompleted) && isTaskCompleted;
            const isFutureStep = isActiveInFocusMode && index > currentFocusStepIndex && !allStepsCompleted;
            
            // For completed steps, use frozen stepTimes; for current step, use live timer
            // Handle both old format (number) and new format (object with elapsed property)
            const savedStepTime = stepTimes[index];
            const stepTimeValue = typeof savedStepTime === 'object' ? savedStepTime.elapsed : savedStepTime;
            const stepTime = isCurrentStep ? currentStepElapsed : (stepTimeValue || 0);
            
            // In focus mode: current step is clickable to complete, last completed step is clickable to undo
            const isLastCompletedStep = isActiveInFocusMode && index === (currentFocusStepIndex - 1) && isTaskCompleted;
            
            // 🔒 IMPORTANT: Steps can ONLY be interacted with when focus mode is active for this routine
            // Outside of focus mode, steps are display-only (not clickable)
            const stepIsInteractive = isActiveInFocusMode 
              ? (isCurrentStep && !isTaskCompleted) || isLastCompletedStep // Can complete current OR undo last completed
              : false; // Steps are NOT interactive outside of focus mode
            
            return (
              <Animated.View 
                key={index}
                style={[
                  { transform: [{ scale: isCurrentStep ? stepPulseAnim : 1 }] }
                ]}
              >
                <TouchableOpacity
                  style={[styles.stepItem, { 
                    borderColor: isTaskCompleted 
                      ? completeColor
                      : isCurrentStep 
                        ? accentCyan
                        : isFutureStep
                          ? theme.cardBorder + '60'
                          : theme.cardBorder,
                    backgroundColor: isTaskCompleted 
                      ? completeColor + '15'
                      : isCurrentStep
                        ? accentCyan + '15'
                        : theme.cardBg,
                    borderWidth: isTaskCompleted || isCurrentStep ? 2 : 1,
                    opacity: isFutureStep ? 0.5 : (isActiveInFocusMode ? 1 : 0.7), // Dim steps when not in focus mode
                  }]}
                  onPress={() => {
                    if (stepIsInteractive) {
                      if (isLastCompletedStep) {
                        // Undo the last completed step
                        onUndoTask && onUndoTask(index);
                      } else {
                        // Complete the current step
                        onCompleteTask && onCompleteTask(index);
                      }
                    }
                  }}
                  activeOpacity={stepIsInteractive ? 0.7 : 1}
                  disabled={!stepIsInteractive}
                >
                  {/* Step Number */}
                  <Text style={[
                    styles.stepNumber,
                    { color: isTaskCompleted 
                      ? completeColor
                      : isCurrentStep
                        ? accentCyan
                        : theme.textSecondary
                    }
                  ]}>
                    {index + 1}.
                  </Text>
                  
                  {/* Step Text */}
                  <Text style={[
                    styles.stepText, 
                    { color: isTaskCompleted 
                      ? completeColor
                      : isCurrentStep
                        ? accentCyan
                        : theme.textAccent,
                      flex: 1,
                    },
                    isTaskCompleted && styles.stepTextCompleted
                  ]}>
                    {typeof task === 'string' ? task : (task?.text || task?.name || 'Step')}
                  </Text>
                  
                  {/* Step Timer Badges Container - Show for completed steps or current step in focus mode */}
                  {isActiveInFocusMode && (isTaskCompleted || isCurrentStep) && (
                    <View style={styles.stepTimerContainer}>
                      {/* Current Time Badge */}
                      <View style={[
                        styles.stepTimerBadge,
                        { 
                          backgroundColor: isTaskCompleted ? completeColor + '20' : accentCyan + '20',
                          borderColor: isTaskCompleted ? completeColor : accentCyan,
                        }
                      ]}>
                        <FontAwesome5 
                          name={isTaskCompleted ? 'check' : 'clock'} 
                          size={8} 
                          color={isTaskCompleted ? completeColor : accentCyan} 
                        />
                        <Text style={[
                          styles.stepTimerText,
                          { color: isTaskCompleted ? completeColor : accentCyan }
                        ]}>
                          {formatStepTimer(stepTime)}
                        </Text>
                      </View>
                      
                      {/* Average Time Badge - Show if we have average data for this step */}
                      {averageStepTimes[index] !== undefined && averageStepTimes[index] > 0 && (
                        <View style={[
                          styles.stepTimerBadge,
                          { 
                            backgroundColor: theme.textSecondary + '20',
                            borderColor: theme.textSecondary,
                          }
                        ]}>
                          <FontAwesome5 
                            name="chart-line" 
                            size={8} 
                            color={theme.textSecondary} 
                          />
                          <Text style={[
                            styles.stepTimerText,
                            { color: theme.textSecondary }
                          ]}>
                            {formatStepTimer(averageStepTimes[index])}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}
                  
                  {/* Undo Icon for last completed step (focus mode only) */}
                  {isActiveInFocusMode && isLastCompletedStep && (
                    <TouchableOpacity 
                      style={styles.undoStepButton}
                      onPress={() => onUndoTask && onUndoTask(index)}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <FontAwesome5 
                        name="undo" 
                        size={12} 
                        color="#FFD700"
                        style={{ marginLeft: 8 }}
                      />
                    </TouchableOpacity>
                  )}
                  
                  {/* Lock icon for future steps in focus mode */}
                  {isActiveInFocusMode && isFutureStep && (
                    <FontAwesome5 
                      name="lock" 
                      size={12} 
                      color={theme.textSecondary}
                      style={styles.stepCheckIcon}
                    />
                  )}
                </TouchableOpacity>
              </Animated.View>
            );
          })}
        </View>
      )}

      {/* Complete Routine Buttons - Show when steps dropdown is open AND all steps are done */}
      {showSteps && (() => {
        const shouldShowButton = routine.tasks && routine.tasks.length > 0 && completedTaskIndices.length === routine.tasks.length;
        return shouldShowButton;
      })() && (
        <View style={styles.completeButtonContainer}>
          {/* Standard Complete Button */}
          <TouchableOpacity
            style={[
              styles.completeRoutineButton,
              {
                borderColor: completeColor + '60',
                backgroundColor: completeColor + '20',
                // Use helper to determine button opacity
                opacity: buttonState.opacity,
              }
            ]}
            onPress={() => {
              if (canComplete && onComplete) {
                onComplete(routine);
              }
            }}
            // Use helper-provided activeOpacity
            activeOpacity={buttonState.activeOpacity}
            disabled={!buttonState.isEnabled}
          >
            <FontAwesome5 
              name="check-circle" 
              size={16} 
              color={completeColor}
            />
            <Text style={[
              styles.completeRoutineButtonText,
              { color: completeColor }
            ]}>
              {buttonState.buttonText}
            </Text>
            <Text style={[
              styles.xpRewardText,
              { color: completeColor }
            ]}>
              +{xpReward} XP
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Expanded Content */}
      {isExpanded && (
        <View style={styles.expandedContent}>
          {/* Content removed - only steps dropdown is used */}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: IS_TABLET ? 18 : 14, // Slightly smaller rounded corners
    borderWidth: 1,
    overflow: 'hidden', // Contain dropdown within card borders
    marginBottom: IS_TABLET ? 7 : 6,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 5,
  },
  statusIndicator: {
    position: 'absolute',
    top: IS_TABLET ? -8 : -6,
    left: IS_TABLET ? 14 : 12,
    width: IS_TABLET ? 18 : 16,
    height: IS_TABLET ? 18 : 16,
    borderRadius: IS_TABLET ? 9 : 8,
    borderWidth: 3,
    zIndex: 10,
  },
  completedBadge: {
    position: 'absolute',
    top: IS_TABLET ? 6 : 4,
    right: IS_TABLET ? 6 : 4,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: IS_TABLET ? 6 : 4,
    paddingVertical: IS_TABLET ? 3 : 2,
    borderRadius: IS_TABLET ? 12 : 10,
    zIndex: 10,
  },
  completedBadgeText: {
    fontSize: IS_TABLET ? 12 : 11,
    fontWeight: '700',
    color: '#000',
    marginLeft: IS_TABLET ? 4 : 3,
    letterSpacing: 0.5,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: IS_TABLET ? 7 : 6,
    paddingHorizontal: IS_TABLET ? 12 : 10,
  },
  headerCompleted: {
    opacity: 0.9,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  timeWindow: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    justifyContent: 'center',
    marginRight: IS_TABLET ? 10 : 8,
    minWidth: IS_TABLET ? 54 : 46,
    maxWidth: IS_TABLET ? 54 : 46,
  },
  timeText: {
    fontSize: IS_TABLET ? 12 : 10,
    fontWeight: '900',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.1,
    lineHeight: IS_TABLET ? 16 : 13,
    textAlign: 'left',
  },
  headerInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  routineName: {
    fontSize: IS_TABLET ? 17 : 14,
    fontWeight: '900',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.2,
    lineHeight: IS_TABLET ? 22 : 19,
    color: '#fff',
  },
  completedText: {
    opacity: 0.8,
  },
  pillsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap', // Allow pills to wrap to next line
    gap: IS_TABLET ? 3 : 2,
    marginTop: IS_TABLET ? 2 : 1,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: IS_TABLET ? 4 : 3,
    paddingVertical: IS_TABLET ? 2 : 1,
    borderRadius: IS_TABLET ? 6 : 5,
    borderWidth: 1,
    gap: IS_TABLET ? 2 : 1,
  },
  pillIcon: {
    marginRight: 1,
  },
  pillText: {
    fontSize: IS_TABLET ? 10 : 8,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.2,
  },
  categoryName: {
    fontSize: IS_TABLET ? 14 : 12,
    fontWeight: '600',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.6,
    lineHeight: IS_TABLET ? 19 : 17,
    color: '#fff',
    opacity: 0.7,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 8 : 6,
  },
  categoryCircle: {
    width: IS_TABLET ? 20 : 17,
    height: IS_TABLET ? 20 : 17,
    borderRadius: IS_TABLET ? 10 : 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: IS_TABLET ? 6 : 4,
    paddingVertical: IS_TABLET ? 3 : 2,
    borderRadius: IS_TABLET ? 12 : 10,
    borderWidth: 1.5,
    gap: IS_TABLET ? 3 : 2,
  },
  streakText: {
    fontSize: IS_TABLET ? 13 : 11,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  headerStatusIndicator: {
    width: IS_TABLET ? 14 : 12,
    height: IS_TABLET ? 14 : 12,
    borderRadius: IS_TABLET ? 7 : 6,
    borderWidth: 2,
  },
  // --- Repeatable Routine Styles ---
  repeatableTracker: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: IS_TABLET ? 8 : 7,
    paddingVertical: IS_TABLET ? 7 : 6,
    paddingHorizontal: IS_TABLET ? 10 : 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
  },
  repDot: {
    width: IS_TABLET ? 10 : 8,
    height: IS_TABLET ? 10 : 8,
    borderRadius: IS_TABLET ? 5 : 4,
    borderWidth: 1.5,
  },
  // New styles for steps dropdown
  stepsDropdownButton: {
    width: IS_TABLET ? 20 : 17,
    height: IS_TABLET ? 20 : 17,
    borderRadius: IS_TABLET ? 10 : 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepsDropdown: {
    paddingHorizontal: IS_TABLET ? 8 : 7,
    paddingBottom: IS_TABLET ? 8 : 7,
    borderTopWidth: 1,
    borderTopColor: '#00fff7',
  },
  stepsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: IS_TABLET ? 7 : 6,
    borderBottomWidth: 1,
    borderBottomColor: '#00fff7',
    marginBottom: IS_TABLET ? 4 : 4,
  },
  stepsHeaderText: {
    fontSize: IS_TABLET ? 12 : 11,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  // Focus Mode Styles
  startFocusButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: IS_TABLET ? 6 : 4,
    paddingHorizontal: IS_TABLET ? 10 : 8,
    borderRadius: IS_TABLET ? 10 : 8,
    borderWidth: 1.5,
    gap: IS_TABLET ? 6 : 4,
  },
  startFocusButtonText: {
    fontSize: IS_TABLET ? 12 : 11,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  stepTimerContainer: {
    flexDirection: 'column',
    alignItems: 'flex-end',
    gap: IS_TABLET ? 3 : 2,
    marginLeft: 'auto',
  },
  stepTimerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: IS_TABLET ? 4 : 3,
    paddingVertical: IS_TABLET ? 1 : 1,
    borderRadius: IS_TABLET ? 5 : 4,
    borderWidth: 1,
    gap: IS_TABLET ? 2 : 1,
  },
  stepTimerText: {
    fontSize: IS_TABLET ? 12 : 10,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  undoStepButton: {
    padding: IS_TABLET ? 4 : 3,
    borderRadius: IS_TABLET ? 6 : 5,
    backgroundColor: 'rgba(255, 215, 0, 0.2)',
  },
  stepItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: IS_TABLET ? 6 : 4,
    paddingHorizontal: IS_TABLET ? 7 : 6,
    borderRadius: IS_TABLET ? 10 : 8,
    marginBottom: IS_TABLET ? 3 : 2,
    gap: IS_TABLET ? 4 : 3,
  },
  stepNumber: {
    fontSize: IS_TABLET ? 16 : 13,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.3,
  },
  stepText: {
    fontSize: IS_TABLET ? 16 : 13,
    flex: 1,
    lineHeight: IS_TABLET ? 22 : 18,
    fontWeight: '500',
    fontFamily: 'Orbitron_700Bold',
  },
  stepTextCompleted: {
    opacity: 0.8,
  },
  stepCheckIcon: {
    marginLeft: 'auto',
  },
  actionButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: IS_TABLET ? 8 : 7,
    paddingTop: IS_TABLET ? 8 : 7,
    borderTopWidth: 1,
    borderTopColor: '#222',
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 6 : 4,
    paddingVertical: IS_TABLET ? 7 : 6,
    paddingHorizontal: IS_TABLET ? 10 : 8,
    borderRadius: IS_TABLET ? 10 : 8,
    borderWidth: 1,
  },
  actionButtonText: {
    fontSize: IS_TABLET ? 17 : 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  completeButtonContainer: {
    paddingHorizontal: IS_TABLET ? 7 : 6,
    paddingBottom: IS_TABLET ? 7 : 6,
    paddingTop: IS_TABLET ? 4 : 3,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    gap: IS_TABLET ? 6 : 4,
  },
  completeRoutineButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: IS_TABLET ? 8 : 7,
    borderRadius: IS_TABLET ? 10 : 8,
    borderWidth: 2,
    gap: IS_TABLET ? 7 : 6,
  },
  unlockScreentimeButton: {
    marginTop: 0, // No extra margin, gap handles spacing
  },
  completeRoutineButtonText: {
    fontSize: IS_TABLET ? 14 : 12,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  xpRewardText: {
    fontSize: IS_TABLET ? 13 : 11,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
    marginLeft: IS_TABLET ? 4 : 3,
    opacity: 0.9,
  },
  expandedContent: {
    padding: IS_TABLET ? 13 : 11,
    paddingTop: 0,
  },
  completedNoteContainer: {
    marginBottom: IS_TABLET ? 13 : 11,
    padding: IS_TABLET ? 10 : 8,
    borderRadius: IS_TABLET ? 10 : 8,
    backgroundColor: 'rgba(0, 255, 136, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(0, 255, 136, 0.3)',
    alignItems: 'center',
  },
  completedNoteText: {
    fontSize: IS_TABLET ? 18 : 16,
    fontWeight: '600',
  },
  whyContainer: {
    padding: IS_TABLET ? 10 : 8,
    borderRadius: IS_TABLET ? 12 : 10,
    marginBottom: IS_TABLET ? 13 : 11,
    borderWidth: 1,
  },
  whyLabel: {
    fontSize: IS_TABLET ? 16 : 13,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: IS_TABLET ? 6 : 4,
  },
  whyText: {
    fontSize: IS_TABLET ? 19 : 17,
    lineHeight: IS_TABLET ? 26 : 24,
  },
  metaContainer: {
    gap: IS_TABLET ? 8 : 7,
    marginBottom: IS_TABLET ? 13 : 11,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaIcon: {
    marginRight: IS_TABLET ? 7 : 6,
    width: IS_TABLET ? 18 : 16,
  },
  metaText: {
    fontSize: IS_TABLET ? 18 : 16,
    fontWeight: '500',
  },
  daysContainer: {
    flexDirection: 'row',
    gap: IS_TABLET ? 6 : 4,
    flexWrap: 'wrap',
  },
  dayPill: {
    paddingHorizontal: IS_TABLET ? 7 : 6,
    paddingVertical: IS_TABLET ? 4 : 3,
    borderRadius: IS_TABLET ? 10 : 8,
    borderWidth: 1,
  },
  dayText: {
    fontSize: IS_TABLET ? 16 : 13,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  tasksContainer: {
    marginBottom: IS_TABLET ? 13 : 11,
  },
  tasksLabel: {
    fontSize: IS_TABLET ? 16 : 13,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: IS_TABLET ? 8 : 7,
  },
  taskItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: IS_TABLET ? 8 : 7,
    borderRadius: IS_TABLET ? 10 : 8,
    marginBottom: IS_TABLET ? 6 : 4,
    borderWidth: 1,
  },
  taskCheckbox: {
    width: IS_TABLET ? 18 : 15,
    height: IS_TABLET ? 18 : 15,
    borderRadius: IS_TABLET ? 9 : 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: IS_TABLET ? 8 : 7,
  },
  taskText: {
    fontSize: IS_TABLET ? 19 : 17,
    flex: 1,
    lineHeight: IS_TABLET ? 25 : 22,
  },
  taskTextCompleted: {
    opacity: 0.6,
    textDecorationLine: 'line-through',
  },
  actionsContainer: {
    flexDirection: 'row',
    gap: IS_TABLET ? 7 : 6,
    marginTop: IS_TABLET ? 4 : 3,
  },
  actionButton: {
    flex: 1,
    paddingVertical: IS_TABLET ? 8 : 7,
    paddingHorizontal: IS_TABLET ? 10 : 8,
    borderRadius: IS_TABLET ? 12 : 10,
    borderWidth: 1.5,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
  },
  actionButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonIcon: {
    marginRight: IS_TABLET ? 8 : 6,
  },
  actionButtonText: {
    fontSize: IS_TABLET ? 16 : 13,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  completeButton: {},
  editButton: {},
  deleteButton: {},
});