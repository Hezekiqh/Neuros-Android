// Main AttributesScreen - Orchestrator Component
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Animated,
  Easing,
  ScrollView,
  AppState,
  Alert,
  Modal,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from '../../../utils/haptics';

// Components
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import EnhancedSmallWinModal from './EnhancedSmallWinModal';
import RoutineBuilder from './RoutineBuilder';
import CardSelectionModal from './CardSelectionModal';
import LevelUpModal from './LevelUpModal';
import DopamineBuilder from './Yep';
import RoutineOptionsModal from './RoutineOptionsModal';
import RoutineStatsModal from './RoutineStatsModal';
import CustomAlert from '../../CustomAlert';
import HPSurveyModal from './HPSurveyModal';
import MusicBox from '../../MusicBox';
import PaywallScreen from '../../Premium/PaywallScreen';
// import CompletionRewardModal from './CompletionRewardModal'; // REMOVED - Modal disabled


// Split Components
import HeaderBlock from './components/HeaderBlock';
import RoutinesView from './components/RoutinesView';
import ActionsView from './components/ActionsView';
import GameCalendar from './components/GameCalendar';

// Contexts
import { useCards } from '../../../CardContext';
import { useUser } from '../../UserContext';
import { useScreenTime } from '../ScreenTime/ScreenTimeContext';
import { useBackground } from '../../BackgroundContext';
import { useFocusMode } from '../../FocusModeContext';

// Database
import { supabase } from '../../Superbase/supabaseClient';

// Hooks and Logic
import { 
  useAttributesData,
  useAttributesHandlers,
  useXPLimits,
  LOCATIONS,
  GAMEPLAN_MODES,
  XP_LIMITS,
} from './hooks/useAttributesLogic';

import { DEFAULT_CATEGORIES } from './constants';

// Styles
import { mainStyles, demoBlockerStyles } from './styles/AttributesStyles';

export default function AttributesScreen({ navigation, route }) {
  const navigationHook = useNavigation();
  const nav = navigation || navigationHook;
  const insets = useSafeAreaInsets();
  
  // Contexts
  const { allCards, getRandomCards, getUnownedRandomCards, getRandomCardsWithGuaranteedNew, addCard, loadAllCards, loadUserCards } = useCards();
  const { profile, updateXP, getXPForLevel, isLoading: userLoading, updateHP, refreshHP, needsHPSurvey, recalculateLevel, updatePremiumStatus, useRedeal, useReshuffle, claimDailyCard, hasDailyCardBeenClaimed } = useUser();
  const { 
    awardScreenTime, 
    awardScreenTimeWithUnblockPrompt, // 🆕 For routine completion with unblock prompt
    bankedMinutes, 
    screenTimeCap, 
    toggleBlocking,
    blockerTimerSeconds,
    unblockedSessionSeconds,
    todayStats,
    formatBlockerTime,
  } = useScreenTime();
  const { currentBackground, theme } = useBackground();
  const { isFocusModeActive, startFocusMode: contextStartFocusMode } = useFocusMode();

  const userId = profile?.id;
  const currentXp = profile?.current_xp || 0;
  const level = profile?.level || 1;
  const username = profile?.username || 'Player';
  const maxXp = getXPForLevel(level);
  
  // 💎 Premium status from profile
  const isPremium = profile?.is_premium || false;

  // Track previous level to detect level ups
  const [prevLevel, setPrevLevel] = useState(null); 
  const [levelInitialized, setLevelInitialized] = useState(false);
  const [levelUpTriggeredByAction, setLevelUpTriggeredByAction] = useState(false); // Track if level up was from user action
  const [skipHPCheckOnFirstFocus, setSkipHPCheckOnFirstFocus] = useState(true); // Skip HP check on first focus (after onboarding)

  // View State
  // Default to 'routines' view
  const [viewMode, setViewMode] = useState('routines');
  const [gameplanMode, setGameplanMode] = useState('all');
  const [showGameplanMenu, setShowGameplanMenu] = useState(false);
  const [locationFilter, setLocationFilter] = useState('all');
  const [showLocationMenu, setShowLocationMenu] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [showCategoryMenu, setShowCategoryMenu] = useState(false);
  const [hiddenCategories, setHiddenCategories] = useState([]);
  const [calendarExpanded, setCalendarExpanded] = useState(false);

  // Load hidden categories from AsyncStorage on mount
  useEffect(() => {
    if (!userId) return;
    const loadHidden = async () => {
      try {
        const stored = await AsyncStorage.getItem(`hiddenObjectiveCategories_${userId}`);
        if (stored) {
          setHiddenCategories(JSON.parse(stored));
        }
      } catch (error) {
        console.error('Error loading hidden categories:', error);
      }
    };
    loadHidden();
  }, [userId]);
  
  // Combined filter modal for Side Missions
  const [showCombinedFilterModal, setShowCombinedFilterModal] = useState(false);
  
  // Routine view filter state (moved from RoutinesView to make it static)
  const [routineViewFilter, setRoutineViewFilter] = useState('all');
  const [showRoutineViewMenu, setShowRoutineViewMenu] = useState(false);
  
  // Block goal state
  const [blockGoalPercentage, setBlockGoalPercentage] = useState(70);

  // Calculate dynamic header height based on expanded states
  const getHeaderHeight = () => {
    // Base components (always visible):
    // - HeaderBlock: ~180px (XP bars, completion, blocking widget, etc.)
    // - Calendar toggle button: ~35px - REDUCED
    // - View toggle (Routines/Side Missions): ~40px - REDUCED
    // - Filter button: ~50px
    let baseHeight = 390; // Adjusted base for header with embedded widget
    
    if (calendarExpanded) {
      baseHeight += 100; // Calendar height when expanded - REDUCED for tighter spacing
    }
    
    if (viewMode === 'routines' && showRoutineViewMenu) {
      baseHeight += 260; // Routine dropdown menu (4 items with padding + margins)
    }
    
    if (viewMode === 'actions') {
      if (showGameplanMenu) {
        baseHeight += 300; // Gameplan dropdown (5 items)
      }
      if (showLocationMenu) {
        baseHeight += 340; // Location dropdown (6 items)
      }
      if (showCategoryMenu) {
        baseHeight += 590; // Category dropdown (11 items)
      }
    }
    
    return baseHeight;
  };
  
  // Initialize selectedDate to TODAY with time reset to midnight for consistent date comparisons
  const getTodayDate = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  };
  const [selectedDate, setSelectedDate] = useState(() => getTodayDate());

  // Custom bounce effect state
  const scrollViewRef = useRef(null);
  const bounceAnimValue = useRef(new Animated.Value(0)).current;
  const TOGGLE_POSITION = 370; // Approximate Y position where toggle goes off screen (adjusted for header + calendar)
  const MAX_BOUNCE_DISTANCE = 150; // Maximum pixels to allow bouncing
  const BOUNCE_BACK_DURATION = 400; // Duration of bounce-back animation
  const [currentScrollY, setCurrentScrollY] = useState(0);
  const hasScrolledPastToggleRef = useRef(false); // Track if user has ever scrolled past toggle
  
  const [expandedActions, setExpandedActions] = useState({});
  const [xpGainTrigger, setXpGainTrigger] = useState(null);
  const [showCenteredHeader, setShowCenteredHeader] = useState(false);
  const [calendarCompletionData, setCalendarCompletionData] = useState({}); // { 'YYYY-MM-DD': { completed: 5, total: 10 } }
  
  // State for modals
  const [editingAction, setEditingAction] = useState(null);
  const [showRoutineOptions, setShowRoutineOptions] = useState(false);
  const [showRoutineStats, setShowRoutineStats] = useState(false);
  const [selectedRoutine, setSelectedRoutine] = useState(null);
  const [isRoutineCompletedForModal, setIsRoutineCompletedForModal] = useState(false);
  const [routineCompletionCountForModal, setRoutineCompletionCountForModal] = useState(0);
  const [cardChoices, setCardChoices] = useState([]);
  const [editingRoutine, setEditingRoutine] = useState(null);
  const [editingDopamine, setEditingDopamine] = useState(null);
  const [showDopamineOptions, setShowDopamineOptions] = useState(false);
  const [selectedDopamine, setSelectedDopamine] = useState(null);
  const [selectedCardToKeep, setSelectedCardToKeep] = useState(null);
  
  // Daily card claim tracking - now from Supabase via context
  const dailyCardClaimed = hasDailyCardBeenClaimed();
  
  // Redeal/Reshuffle counts come from profile (Supabase)
  // New users: Start with 3 redeals and 3 reshuffles
  // Premium users: Get 3/day
  const redealsRemaining = profile?.redeals_remaining ?? 3;
  const reshufflesRemaining = profile?.reshuffles_remaining ?? 3;
  
  // Premium upgrade paywall modal
  const [showPaywall, setShowPaywall] = useState(false);

  // Custom bounce handler - only activates when toggle is off screen
  const handleScroll = (event) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    setCurrentScrollY(offsetY);
    
    // Track if user has scrolled past the toggle position
    if (offsetY >= TOGGLE_POSITION) {
      hasScrolledPastToggleRef.current = true;
    }
    
    // Custom bounce control: prevent bounce before toggle, limit it after
    if (!hasScrolledPastToggleRef.current && offsetY < 0) {
      // Haven't reached toggle yet - prevent bounce by locking to 0
      scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    }
    // After toggle is reached, iOS native bounce handles it naturally
    // We just limit the maximum bounce distance
    else if (hasScrolledPastToggleRef.current && offsetY < -MAX_BOUNCE_DISTANCE) {
      // Limit bounce to MAX_BOUNCE_DISTANCE
      scrollViewRef.current?.scrollTo({ y: -MAX_BOUNCE_DISTANCE, animated: false });
    }
  };

  const handleScrollEndDrag = (event) => {
    const offsetY = event.nativeEvent.contentOffset.y;
    
    // Custom bounce-back only if we've scrolled past toggle and pulled beyond limit
    if (hasScrolledPastToggleRef.current && offsetY < -50) {
      // Add extra bouncy spring animation for dramatic effect
      Animated.spring(bounceAnimValue, {
        toValue: 0,
        tension: 40, // Lower = more bouncy
        friction: 7,  // Lower = more oscillation
        useNativeDriver: true,
      }).start();
    }
    // Note: ScrollView's native bounce will handle returning to 0
    // We don't force it with scrollTo to allow natural iOS bounce behavior
  };

  const handleRerollAttempt = async () => {
    await handleReroll();
  };
  
  // Force refresh key for RoutinesView when undo happens
  const [routinesViewRefreshKey, setRoutinesViewRefreshKey] = useState(0);

  // Animations
  const fadeAnimation = useRef(new Animated.Value(0)).current;
  const xpBarAnim = useRef(new Animated.Value(0)).current;
  const screenTimeBarAnim = useRef(new Animated.Value(0)).current; // Animation for screen time bar
  const centeredHeaderScale = useRef(new Animated.Value(0)).current;
  const centeredHeaderOpacity = useRef(new Animated.Value(0)).current;
  // FIX 2: Initialize xpNumberAnim and displayedXp with the actual currentXp
  const xpNumberAnim = useRef(new Animated.Value(currentXp)).current;
  const [displayedXp, setDisplayedXp] = useState(currentXp);
  const [displayedScreenTime, setDisplayedScreenTime] = useState(bankedMinutes);

  // Calculate Routine Completion Percentage
  const [routineCompletionPercentage, setRoutineCompletionPercentage] = useState(0);
  const [routineCompletedCount, setRoutineCompletedCount] = useState(0);
  const [routineTotalCount, setRoutineTotalCount] = useState(0);
  
  // TODAY'S completion for header (independent of selectedDate)
  const [todayCompletedCount, setTodayCompletedCount] = useState(0);
  const [todayTotalCount, setTodayTotalCount] = useState(0);

  useEffect(() => {
    // This logic now correctly uses `selectedDate` instead of `today`
    const dayName = selectedDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

    // Get all routines scheduled for the day, including base routines
    const allScheduledRoutines = routines.filter(routine => {
      const days = routine.active_days || routine.activeDays || [];
      return Array.isArray(days) && days.includes(dayName);
    });

    // Manually add base/placeholder routines for the selected date
    const createBasePlaceholders = (date) => {
      const weekday = date.toLocaleDateString('en-US', { weekday: 'long' });
      const slots = [
        { label: 'Morning', start: '06:00', end: '09:00' },
        { label: 'Mid Day 1', start: '11:00', end: '12:30' },
        { label: 'Mid Day 2', start: '14:00', end: '15:30' },
        { label: 'Evening', start: '19:00', end: '21:00' },
      ];
      return slots.map((slot, idx) => ({
        id: `base-${weekday}-${slot.label}-${idx}`,
        name: `${weekday} ${slot.label}`,
        isPlaceholder: true,
        active_days: [weekday.toLowerCase()],
      }));
    };

    const placeholders = createBasePlaceholders(selectedDate);
    const todaysRoutinesWithBase = [...allScheduledRoutines];

    placeholders.forEach(ph => {
      const exists = todaysRoutinesWithBase.some(routine => routine.name?.toLowerCase() === ph.name.toLowerCase());
      if (!exists) {
        todaysRoutinesWithBase.push(ph);
      }
    });


    if (todaysRoutinesWithBase.length > 0) {
      const fetchCompletionsForDate = async () => {
        if (!userId) return;
        try {
          const dateStr = selectedDate.toISOString().split('T')[0];
          const { data, error } = await supabase
            .from('routine_instances')
            .select('routine_id')
            .eq('user_id', userId)
            .eq('date', dateStr)
            .eq('status', 'completed');

          if (error) throw error;

          const completedRoutineIds = data.map(row => row.routine_id);
          
          // Count how many scheduled routines are in the completed list (using IDs, not names)
          // This fixes the discrepancy where green dots showed but percentage was wrong
          const completedCount = todaysRoutinesWithBase.filter(routine => 
            completedRoutineIds.includes(routine.id)
          ).length;
          
          const totalCount = todaysRoutinesWithBase.length;
          
          const percentage = totalCount > 0 ? (completedCount / totalCount) * 100 : 100;
          setRoutineCompletedCount(completedCount);
          setRoutineTotalCount(totalCount);
          setRoutineCompletionPercentage(percentage);

        } catch (error) {
          console.error('Error fetching routine completions for date:', error);
          setRoutineCompletionPercentage(0); // Fallback to 0 on error
        }
      };

      fetchCompletionsForDate();

    } else {
      // If there are no routines scheduled for the selected day, it's 100% complete.
      setRoutineCompletedCount(0);
      setRoutineTotalCount(0);
      setRoutineCompletionPercentage(100);
    }
  }, [routines, selectedDate, userId]); // Re-run when selectedDate changes

  // Load completion data for calendar (past 7 days + today + future 7 days)
  useEffect(() => {
    const loadCalendarCompletionData = async () => {
      if (!userId || !routines) return;
      
      try {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const startDate = new Date(today);
        startDate.setDate(today.getDate() - 7); // 7 days ago
        
        const dateStr = startDate.toISOString().split('T')[0];
        const todayStr = today.toISOString().split('T')[0];
        
        // Fetch all routine instances for the past 7 days
        const { data: instances, error } = await supabase
          .from('routine_instances')
          .select('routine_id, date, status')
          .eq('user_id', userId)
          .gte('date', dateStr)
          .lte('date', todayStr);
        
        if (error) throw error;
        
        // Build completion data by date
        const completionMap = {};
        
        // Initialize all dates and count user's routines scheduled for each day (NO placeholders)
        for (let i = -7; i <= 7; i++) {
          const date = new Date(today);
          date.setDate(today.getDate() + i);
          const dateKey = date.toISOString().split('T')[0];
          const dayName = date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
          
          // Get only user-created routines scheduled for this day
          // Check all possible field names for days
          const scheduledRoutineIds = [];
          
          routines.forEach(routine => {
            const days = routine.repeat_days || routine.active_days || routine.activeDays || [];
            if (Array.isArray(days) && days.includes(dayName)) {
              scheduledRoutineIds.push(routine.id);
            }
          });
          
          completionMap[dateKey] = { 
            completed: 0, 
            total: scheduledRoutineIds.length,
            scheduledRoutineIds: scheduledRoutineIds
          };
        }
        
        // Count completed routines for each date
        instances.forEach(instance => {
          if (instance.status === 'completed' && completionMap[instance.date]) {
            completionMap[instance.date].completed++;
          }
        });
        
        console.log('📊 Calendar completion data:', JSON.stringify(completionMap, null, 2));
        console.log('📊 Total instances fetched:', instances?.length, 'Completed:', instances?.filter(i => i.status === 'completed').length);
        
        // Clean up the scheduledRoutineIds from the final data (not needed by calendar)
        Object.keys(completionMap).forEach(dateKey => {
          delete completionMap[dateKey].scheduledRoutineIds;
        });
        
        setCalendarCompletionData(completionMap);
      } catch (error) {
        console.error('Error loading calendar completion data:', error);
      }
    };
    
    loadCalendarCompletionData();
  }, [routines, userId, completedRoutines]); // Reload when routines change or completions change

  // Show completion reward modal - DISABLED
  const showCompletionRewardModal = useCallback(async (data) => {
    // Modal functionality disabled - just reload routines
    try {
      await loadRoutines();
    } catch (error) {
      console.error('❌ [COMPLETION MODAL] Error reloading routines:', error);
    }
  }, [loadRoutines]);

  // Use custom hooks for data and handlers
  const {
    routines,
    actions,
    pastDueActions,
    availableAttributes,
    completedRoutines,
    cardVaultRank,
    loginStreak,
    dopamineSchedules,
    loadAllData,
    loadRoutines, // Add loadRoutines here
  } = useAttributesData(userId);

  const {
    handleCompleteRoutine,
    handleCompleteAction,
    handleDeleteRoutine,
    handleRoutineSave,
    handleDopamineSave,
    handleDeleteDopamine,
    handleUndoCompleteRoutine, // Add the new handler
    ensureDailyInstancesForToday,
    checkTodayLateRoutines,
  } = useAttributesHandlers(userId, updateXP, awardScreenTime, loadAllData, showAlert, setAlertConfig, showCompletionRewardModal, setLevelUpTriggeredByAction, awardScreenTimeWithUnblockPrompt, nav, profile);

  const { canEarnXp, showXpLimitAlert } = useXPLimits(userId, profile);

  // Calculate TODAY'S completion percentage (independent of selectedDate)
  useEffect(() => {
    const calculateTodaysCompletion = () => {
      if (!userId || !routines || routines.length === 0) {
        setTodayCompletedCount(0);
        setTodayTotalCount(0);
        return;
      }

      try {
        const today = new Date();
        const dayName = today.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();

        // Get all routines scheduled for today
        const todaysRoutines = routines.filter(routine => 
          routine.active && routine.repeat_days && routine.repeat_days.includes(dayName)
        );

        // Define time period patterns to match routines
        const timePeriods = [
          { pattern: /morning/i, label: 'Morning' },
          { pattern: /afternoon|midday|lunch|sfdaa/i, label: 'Afternoon' },
          { pattern: /evening|dinner/i, label: 'Evening' },
          { pattern: /night/i, label: 'Night' }
        ];
        
        // Find ALL routines that match each time period, prioritizing completed ones
        const todaysRoutinesWithBase = [...todaysRoutines];
        
        timePeriods.forEach(({ pattern, label }) => {
          // Check if we already have a routine for this time period in today's scheduled routines
          const existsInScheduled = todaysRoutinesWithBase.some(routine => 
            pattern.test(routine.name || '')
          );
          
          if (!existsInScheduled) {
            // Find ALL routines that match this time period
            const matchingRoutines = routines.filter(r => pattern.test(r.name || ''));
            
            if (matchingRoutines.length > 0) {
              // Prioritize completed routines
              const completedMatch = matchingRoutines.find(r => completedRoutines.includes(r.id));
              const routineToAdd = completedMatch || matchingRoutines[0];
              
              todaysRoutinesWithBase.push(routineToAdd);
            }
          }
        });

        // Count completed routines using the completedRoutines array from the hook
        const completedFromList = todaysRoutinesWithBase.filter(routine => 
          routine.id && completedRoutines.includes(routine.id)
        );
        
        const completedCount = completedFromList.length;
        const totalCount = todaysRoutinesWithBase.length;

        setTodayCompletedCount(completedCount);
        setTodayTotalCount(totalCount);
      } catch (error) {
        console.error('❌ [CALC COMPLETION] Error calculating today\'s completion:', error);
        setTodayCompletedCount(0);
        setTodayTotalCount(0);
      }
    };

    calculateTodaysCompletion();
  }, [routines, userId, completedRoutines]); // Calculate when routines change or when routines are completed

  // Modal State
  const [showSmallWinModal, setShowSmallWinModal] = useState(false);
  const [showRoutineBuilder, setShowRoutineBuilder] = useState(false);
  const [showDopamineBuilder, setShowDopamineBuilder] = useState(false);
  const [showCardSelection, setShowCardSelection] = useState(false);
  const [showLevelUpModal, setShowLevelUpModal] = useState(false);
  const [showHPSurvey, setShowHPSurvey] = useState(false);
  const [showDemoBlocker, setShowDemoBlocker] = useState(false); // Demo blocker state
  const [alertConfig, setAlertConfig] = useState({
    visible: false,
    title: '',
    message: '',
    details: '',
    icon: null,
    buttons: [],
  });
  
  // Completion Reward Modal State - DISABLED (kept for compatibility)
  // const [showCompletionReward, setShowCompletionReward] = useState(false);
  // const [completionRewardData, setCompletionRewardData] = useState({...});
  
  const [alertStep, setAlertStep] = useState(0); // 0: none, 1: card, 2: rank
  const [rankChangeInfo, setRankChangeInfo] = useState(null); // { old, new }

  // Refs
  const appState = useRef(AppState.currentState);
  
  const showAlert = (title, message, buttons) => {
    setAlertConfig({
      visible: true,
      title,
      message,
      buttons: buttons || [{ text: 'OK', onPress: () => setAlertConfig(prev => ({ ...prev, visible: false })) }],
      details: '',
      icon: null,
    });
  };
  
  // TEMP: For testing - set initial date to yesterday
  // useEffect(() => {
  //   const setDate = async () => {
  //     const yesterday = new Date();
  //     yesterday.setDate(yesterday.getDate() - 1);
  //     await AsyncStorage.setItem('lastRoutineLoadDate', yesterday.toISOString().split('T')[0]);
  //   };
  //   setDate();
  // }, []);

  // Re-run logic if userId or level changes
  useEffect(() => {
    if (!userId || !level) return;
    
    const checkLevelUp = async () => {
      try {
        const storedLevelStr = await AsyncStorage.getItem('lastKnownLevel');
        const storedLevel = storedLevelStr ? parseInt(storedLevelStr, 10) : 0; 

        // 🔧 Check if level has increased (from any source)
        // Show level up modal when level increased AND user action triggered it
        // OR when level increased and modal wasn't shown yet for this level
        if (storedLevel !== 0 && level > storedLevel) {
          if (levelUpTriggeredByAction) {
            // Show level up modal when level increased from user action
            console.log('🎉 [LEVEL_UP] Level increased from', storedLevel, 'to', level, '- showing modal!');
            setShowLevelUpModal(true);
            // Reset the flag after showing modal
            setLevelUpTriggeredByAction(false);
            // Update stored level immediately to prevent re-triggering
            await AsyncStorage.setItem('lastKnownLevel', level.toString());
            setPrevLevel(level);
            setLevelInitialized(true);
            return;
          }
        }

        // 2. Update Baseline and State
        if (level !== storedLevel || !storedLevelStr) {
           await AsyncStorage.setItem('lastKnownLevel', level.toString());
        }
        
        setPrevLevel(level); 
        setLevelInitialized(true);
        
      } catch (error) {
        console.error('❌ Error handling level up logic:', error);
        setPrevLevel(level);
        setLevelInitialized(true);
      }
    };

    checkLevelUp();
  }, [level, userId, levelUpTriggeredByAction]); // Simplified dependencies


  useFocusEffect(
    React.useCallback(() => {
      if (userId) {
        const checkAndRefresh = async () => {
          // HP Survey is now optional and not shown on focus.
          // Users can trigger it manually via the heart icon.

          // Ensure daily instances are created for active routines
          await ensureDailyInstancesForToday();
          
          // Check for TODAY's late routines (red arrows) and apply HP penalty
          await checkTodayLateRoutines();

          // Full data refresh
          await loadAllData();
          
          // Refresh HP from profile
          await refreshHP();
        };
        
        checkAndRefresh();
      }
    }, [userId]) // <-- FIX: Only depend on userId
  );

  // Load data on mount only
  useEffect(() => {
    if (userId) {
      loadAllData();
    }
  }, [userId, loadAllData]);

  // Daily card claim is now handled by Supabase via UserContext (hasDailyCardBeenClaimed)

  // Check for first card selection flag from onboarding
  useEffect(() => {
    const checkFirstCardFlag = async () => {
      try {
        const shouldShowFirstCard = await AsyncStorage.getItem('shouldShowFirstCard');
        
        if (shouldShowFirstCard === 'true') {
          // Clear the flag so it doesn't show again
          await AsyncStorage.removeItem('shouldShowFirstCard');
          
          // Delay slightly to ensure the screen is fully loaded
          setTimeout(async () => {
            // Load user's owned cards first so the modal shows accurate "Owned" badges
            if (userId) {
              await loadUserCards(userId);
            }
            
            // Get 5 random cards
            const cards = await getRandomCards(5);
            
            if (cards && cards.length > 0) {
              setCardChoices(cards);
              setSelectedCardToKeep(cards[0]); // Pre-select the first card
              setShowCardSelection(true);
            } else {
              console.error('❌ No cards available for first selection');
            }
          }, 500);
        }
      } catch (error) {
        console.error('❌ Error checking first card flag:', error);
      }
    };
    
    if (userId) {
      checkFirstCardFlag();
    }
  }, [userId, getRandomCards, loadUserCards]);

  // Listen for app state changes to refresh on new day
  useEffect(() => {
    let lastCheckDate = new Date().toISOString().split('T')[0];
    
    const subscription = AppState.addEventListener('change', async (nextAppState) => {
      if (nextAppState === 'active') {
        const today = new Date().toISOString().split('T')[0];
        
        if (lastCheckDate !== today) {
          lastCheckDate = today;
          
          // Reset selectedDate to today
          setSelectedDate(new Date());
          
          // Daily card claim is now handled by Supabase - hasDailyCardBeenClaimed() auto-checks
          
          if (userId) {
            try {
              // Ensure instances exist when app returns to foreground on a new day
              await ensureDailyInstancesForToday();
              
              await loadAllData();
            } catch (error) {
              console.error('Error processing new day:', error);
              await loadAllData();
            }
          }
        }
      }
    });

    return () => {
      subscription?.remove();
    };
  }, [userId, loadAllData]);



  // Handle level up modal completion (triggers card selection)
  const handleLevelUpComplete = async () => {
    setShowLevelUpModal(false);
    
    // Load user's owned cards first so the modal shows accurate "Owned" badges
    if (userId) {
      await loadUserCards(userId);
    }
    
    // Get 5 random cards
    const cards = await getRandomCards(5);
    
    if (cards && cards.length > 0) {
      setCardChoices(cards);
      setSelectedCardToKeep(cards[0]); // Pre-select the first card
      setShowCardSelection(true);
    } else {
      console.error('No cards available for selection');
      showAlert('Error', 'No cards available for selection. Please try again later.');
    }
  };

  // Handler: Stores the card that was clicked (revealed)
  const handleCardSelected = (selectedCards) => {
    // selectedCards is now an array of 3 cards
    setSelectedCardToKeep(selectedCards);
  };
  
  // Handler: Final Keep action
  const handleKeepCard = async (cardsFromModal) => {
    // Use cards passed directly from modal, or fall back to state
    const cardsToProcess = cardsFromModal || selectedCardToKeep;
    
    if (!cardsToProcess || cardsToProcess.length === 0) {
      console.warn('Cards not selected');
      showAlert('Error', 'Please select cards first.');
      setAlertStep(1);
      return;
    }
    
    if (!userId) {
      console.error('No user ID available for adding cards');
      showAlert('Error', 'User not logged in. Please restart the app.');
      setAlertStep(1);
      return;
    }
    
    try {
      // Ensure cardsToProcess is always an array
      const cardsToAdd = Array.isArray(cardsToProcess) ? cardsToProcess : [cardsToProcess];

      // Add all cards (1 or 3) - pass userId explicitly
      for (const card of cardsToAdd) {
        await addCard(userId, card.id);
      }

      // CLOSE CARD SELECTION MODAL FIRST - This is critical!
      setShowCardSelection(false);
      
      // Refresh data to get the updated rank
      await loadAllData(); 
      
      // Calculate total value increase from all cards
      const totalValueIncrease = cardsToAdd.reduce((sum, card) => sum + (card.points || 0), 0);
      
      // Get rarity names for display
      const getRarityName = (rarity) => {
        const names = { 5: 'LEGENDARY', 4: 'EPIC', 3: 'RARE', 2: 'UNCOMMON', 1: 'COMMON' };
        return names[rarity] || 'COMMON';
      };
      
      // Get rarity color
      const getRarityColor = (rarity) => {
        const colors = { 5: '#FFD700', 4: '#9d4edd', 3: '#4d94ff', 2: '#00ff88', 1: '#999999' };
        return colors[rarity] || '#999999';
      };
      
      const accentColor = currentBackground?.accentColor || '#00d9ff';
      const textPrimary = theme?.textPrimary || '#ffffff';
      const textSecondary = theme?.textSecondary || '#888888';
      
      // Get background color based on theme - use first gradient color with slight transparency
      // Special handling for Pastel Dreams (pink theme) and Spacetime (blue theme)
      const isPastelTheme = currentBackground?.id === 'pastel';
      const isSpacetime = currentBackground?.id === 'spacetime';
      const alertBgColor = isPastelTheme 
        ? 'rgba(224, 191, 255, 0.98)' // Lavender for Pastel Dreams
        : isSpacetime 
          ? 'rgba(0, 26, 77, 0.98)' // Dark blue for Spacetime
          : currentBackground?.colors?.[0] 
            ? currentBackground.colors[0] + 'F8' // Use first gradient color with high opacity
            : '#0a0a0a'; // Fallback dark
      
      // Build the message with card details
      const messageArray = [
        { text: 'Cards Added to Vault!\n\n', style: { fontWeight: 'bold', color: accentColor } },
      ];
      
      cardsToAdd.forEach((card, index) => {
        const rarityColor = getRarityColor(card.rarity);
        messageArray.push(
          { text: `${card.name}`, style: { color: rarityColor, fontWeight: 'bold' } },
          { text: ` (${card.rarity}★ ${getRarityName(card.rarity)})`, style: { color: rarityColor } },
          { text: `\n   Power: `, style: { color: textSecondary } },
          { text: `+${card.points || 0}`, style: { color: accentColor, fontWeight: 'bold' } },
          { text: '\n' }
        );
      });
      
      messageArray.push(
        { text: '\n─────────────────\n', style: { color: textSecondary + '60' } },
        { text: `Total Power Added: `, style: { color: textPrimary } },
        { text: `+${totalValueIncrease}`, style: { color: accentColor, fontWeight: 'bold' } },
        { text: '\n\n', style: {} },
        { text: 'Card Vault Score Updated!', style: { color: accentColor, fontWeight: 'bold' } },
        { text: '\n\n', style: {} },
        { text: 'See your new rank on the Leaderboard!', style: { color: textSecondary, fontSize: 12 } }
      );

      // Handler to navigate directly to Leaderboard
      const handleAwesomeAndViewRank = () => {
        // Close the alert
        setAlertConfig({
          visible: false,
          title: '',
          message: '',
          details: '',
          icon: null,
          buttons: [],
        });
        setAlertStep(0);
        setRankChangeInfo(null);
        setCardChoices([]);
        setSelectedCardToKeep(null);
        
        // Navigate to Leaderboard after a short delay
        setTimeout(() => {
          nav.navigate('Leaderboard');
        }, 200);
      };

      // Delay the alert slightly to ensure modal is fully closed
      setTimeout(() => {
        setAlertConfig({
          visible: true,
          title: 'New Cards Collected!',
          message: messageArray,
          buttons: [{ text: 'AWESOME!', onPress: handleAwesomeAndViewRank }],
          details: '',
          icon: 'sparkles',
          iconColor: accentColor,
          accentColor: isPastelTheme ? '#ff9ebb' : accentColor,
          backgroundColor: alertBgColor,
        });
        setAlertStep(1);
      }, 400);
      
    } catch (error) {
      console.error('Error adding cards to vault:', error);
      showAlert('Error', 'Failed to add cards to vault: ' + error.message);
      setAlertStep(1);
    }
  };

  const handleCloseAlert = async () => {
    
    if (alertStep === 1) {
      // After the first alert (card congrats), show the second alert (rank)
      const newRank = cardVaultRank; // This is the updated rank from loadAllData()

      // Get theme colors for consistent styling
      const isPastelTheme = currentBackground?.id === 'pastel';
      const isSpacetime = currentBackground?.id === 'spacetime';
      const accentColor = isPastelTheme ? '#ff9ebb' : (currentBackground?.accentColor || '#00d9ff');
      const alertBgColor = isPastelTheme 
        ? 'rgba(224, 191, 255, 0.98)' // Lavender for Pastel Dreams
        : isSpacetime 
          ? 'rgba(0, 26, 77, 0.98)' // Dark blue for Spacetime
          : currentBackground?.colors?.[0] 
            ? currentBackground.colors[0] + 'F8' 
            : '#0a0a0a';
      
      // Show current rank without movement comparison
      // Movement arrows are shown on the leaderboard based on yesterday's position at daily refresh
      const rankMessageArray = [
        { text: 'Your current ' },
        { text: `Card Vault Rank is #${newRank}`, style: { color: accentColor, fontWeight: 'bold' } },
        { text: '.\n\n' },
        { text: 'View your new ranking on the Leaderboard!', style: { color: theme?.textSecondary || '#888888', fontSize: 12 } }
      ];

      // Handler to navigate to leaderboard after closing alert
      const handleViewLeaderboard = () => {
        handleFinalClose();
        // Navigate to Leaderboard tab after a short delay to allow modal to close
        setTimeout(() => {
          nav.navigate('Leaderboard');
        }, 300);
      };

      setAlertConfig({
        visible: true,
        title: 'Global Card Vault Update',
        message: rankMessageArray,
        buttons: [
          { text: 'VIEW RANKING', onPress: handleViewLeaderboard },
          { text: 'Later', onPress: handleFinalClose, style: 'cancel' }
        ],
        details: '',
        icon: 'trophy-outline',
        accentColor: accentColor,
        backgroundColor: alertBgColor,
      });
      setAlertStep(2);
      // Keep isAlertVisible true to show the next alert
    } else {
      // After the second alert (or any single alert), close everything
      handleFinalClose();
    }
  };
  
  const handleFinalClose = async () => {
    
    try {
      // Close everything and return to normal state
      setAlertConfig({
        visible: false,
        title: '',
        message: '',
        details: '',
        icon: null,
        buttons: [],
      });
      
      setAlertStep(0);
      
      setRankChangeInfo(null);
      
      // Clear card selection states
      setCardChoices([]);
      setSelectedCardToKeep(null);
      
      await loadAllData(); // Final refresh if needed
      
    } catch (error) {
      console.error('❌ [FINAL CLOSE] Error in handleFinalClose:', error);
    }
  };
  
  // Handles the completion of adding/editing a side mission from the modal
  const handleActionCompleted = () => {
    loadAllData();
  };

  // 🔥 NEW REROLL LOGIC HANDLER
  const handleReroll = async () => {
      // 1. Use reroll from UserContext (decrements and saves to DB)
      const result = await useReroll();
      
      if (!result.success) {
          Alert.alert('No Rerolls', 'You have no rerolls remaining today. Rerolls reset daily at midnight!');
          return;
      }
      
      // 2. Refresh user cards to show accurate "Owned" badges
      if (userId) {
        await loadUserCards(userId);
      }
      
      // 3. Fetch five new random cards
      const newCards = await getRandomCards(5);

      // 4. Update the state to display the new set
      setCardChoices(newCards);
  };

  // Placeholder for buying rerolls
  const handleBuyReroll = () => {
    Alert.alert('Coming Soon', '3 Reroll packs will be available for purchase in a future update!', [
      { text: 'OK' }
    ]);
  };

  // HP Survey Handler
  const handleHPSurveyComplete = async (hp, surveyAnswers) => {
    
    setShowHPSurvey(false);
    
    if (hp !== null && hp !== undefined) {
      const result = await updateHP(hp, surveyAnswers);
    } else {
    }
  };


  // SIMPLIFIED: Routine Options Handlers - No callback needed with useFocusEffect
  const handleStartRoutine = () => {
    if (!selectedRoutine) return;
    
    setShowRoutineOptions(false);
    
    nav.navigate('RoutineRunner', { routine: selectedRoutine });
  };

  const handleEditRoutine = async () => {
    if (!selectedRoutine) return;
    
    setShowRoutineOptions(false);
    setEditingRoutine(selectedRoutine);
    setShowRoutineBuilder(true);
  };

  const handleDeleteRoutineFromMenu = async () => {
    if (!selectedRoutine) return;
    
    Alert.alert(
      '⚠️ Delete Routine',
      `Are you sure you want to delete "${selectedRoutine.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setShowRoutineOptions(false);
            await handleDeleteRoutine(selectedRoutine.id);
            setSelectedRoutine(null);
          }
        }
      ]
    );
  };

  const handleUndoRoutineFromMenu = async () => {
    if (!selectedRoutine) return;
    
    
    // Close modal first
    setShowRoutineOptions(false);
    
    // Store routine ID before clearing
    const routineIdToReset = selectedRoutine.id;
    
    // Clear selected routine immediately
    setSelectedRoutine(null);
    
    // Reset the routine in database
    await handleUndoCompleteRoutine(routineIdToReset);
    
    // CRITICAL: Wait for React state to fully propagate
    // This ensures the parent's completedRoutines state is updated before remount
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Force RoutinesView to remount with fresh data
    setRoutinesViewRefreshKey(prev => prev + 1);
    
  };

  const handleHideRoutine = async () => {
    if (!selectedRoutine) return;
    
    const isCurrentlyHidden = selectedRoutine.is_hidden || false;
    const actionText = isCurrentlyHidden ? 'Show' : 'Hide';
    
    try {
      
      // Toggle is_hidden in database
      const { error } = await supabase
        .from('routines')
        .update({ is_hidden: !isCurrentlyHidden })
        .eq('id', selectedRoutine.id)
        .eq('user_id', userId);
      
      if (error) {
        console.error(`❌ [HIDE] Error ${actionText.toLowerCase()}ing routine:`, error);
        Alert.alert('Error', `Failed to ${actionText.toLowerCase()} routine. Please try again.`);
        return;
      }
      
      
      // Close modal
      setShowRoutineOptions(false);
      setSelectedRoutine(null);
      
      // Reload routines to reflect the change
      await loadAllData();
      
      // Force RoutinesView refresh
      setRoutinesViewRefreshKey(prev => prev + 1);
      
      // Show success message
      Alert.alert(
        `✅ Routine ${actionText}d`,
        `"${selectedRoutine.name}" ${isCurrentlyHidden ? 'is now visible in the main list' : 'has been moved to the hidden dropdown'}.`
      );
      
    } catch (error) {
      console.error(`❌ [HIDE] Error in handle${actionText}Routine:`, error);
      Alert.alert('Error', 'Something went wrong. Please try again.');
    }
  };

  const handlePinRoutine = async () => {
    if (!selectedRoutine) return;
    
    const isCurrentlyPinned = selectedRoutine.is_pinned || false;
    const actionText = isCurrentlyPinned ? 'Unpin' : 'Pin';
    
    try {
      
      // Toggle is_pinned in database
      const { error } = await supabase
        .from('routines')
        .update({ is_pinned: !isCurrentlyPinned })
        .eq('id', selectedRoutine.id)
        .eq('user_id', userId);
      
      if (error) {
        console.error(`❌ [PIN] Error ${actionText.toLowerCase()}ning routine:`, error);
        Alert.alert('Error', `Failed to ${actionText.toLowerCase()} routine. Please try again.`);
        return;
      }
      
      
      // Close modal
      setShowRoutineOptions(false);
      setSelectedRoutine(null);
      
      // Reload routines to reflect the change
      await loadAllData();
      
      // Force RoutinesView refresh
      setRoutinesViewRefreshKey(prev => prev + 1);
      
      // Show success message
      Alert.alert(
        `📌 Routine ${actionText}ned`,
        `"${selectedRoutine.name}" ${isCurrentlyPinned ? 'is no longer pinned' : 'is now pinned to the top'}.`
      );
      
    } catch (error) {
      console.error(`❌ [PIN] Error in handle${actionText}Routine:`, error);
      Alert.alert('Error', 'Something went wrong. Please try again.');
    }
  };

  // Handler for showing routine stats modal
  const handleShowRoutineStats = () => {
    if (!selectedRoutine) return;
    
    // Close the options modal first
    setShowRoutineOptions(false);
    
    // Show the stats modal (keep selectedRoutine set)
    setShowRoutineStats(true);
  };

  // Listen for XP gain from route params
  useEffect(() => {
    if (route?.params?.xpGainTrigger) {
      const { xpGained, screentimeGained } = route.params.xpGainTrigger;
      
      // Trigger the animation
      if (xpGained > 0 || screentimeGained > 0) {
        animateRoutineCompletion(xpGained || 0, screentimeGained || 0);
      }
      
      // Set the trigger for the popup
      setXpGainTrigger(route.params.xpGainTrigger);
      
      // Clear the params
      nav.setParams({ xpGainTrigger: null });
    }
  }, [route?.params?.xpGainTrigger]);

  // Animations
  useEffect(() => {
    Animated.timing(fadeAnimation, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true
    }).start();
  }, []);

  // FIX 2: XP Bar Animation and Synchronization
  useEffect(() => {
    // Clamp currentXp to ensure it's never negative (prevents negative XP bar flash on level up)
    const clampedXp = Math.max(0, currentXp);
    
    // 1. Animate the Visual Bar (0-100%) - SLOWER
    const targetPercentage = Math.min((clampedXp / maxXp) * 100, 100);
    Animated.spring(xpBarAnim, {
      toValue: targetPercentage,
      tension: 30,  // Reduced from 60 (slower)
      friction: 10,  // Increased from 7 (more gradual)
      useNativeDriver: false,
    }).start();

    // 2. Animate the Displayed Number (0-currentXp) - SLOWER
    Animated.timing(xpNumberAnim, {
      toValue: clampedXp,
      duration: 1500,  // Increased from 800ms (slower)
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [currentXp, maxXp]);

  // Screen Time Bar Animation
  useEffect(() => {
    const targetPercentage = Math.min((bankedMinutes / screenTimeCap) * 100, 100);
    Animated.spring(screenTimeBarAnim, {
      toValue: targetPercentage,
      tension: 60,
      friction: 7,
      useNativeDriver: false,
    }).start();
    setDisplayedScreenTime(bankedMinutes);
  }, [bankedMinutes, screenTimeCap]);

  // Sequential Animation Handler for Routine Completion
  const animateRoutineCompletion = (xpEarned, minutesAwarded) => {
    return new Promise((resolve) => {
      // Show centered header
      setShowCenteredHeader(true);
      
      // The currentXp and bankedMinutes already include the earned amounts
      // because they were updated by the RoutineRunnerScreen
      // So we animate FROM (current - earned) TO current
      // Clamp startXp to 0 to prevent negative values when leveling up
      const startXp = Math.max(0, currentXp - xpEarned);
      const startScreenTime = bankedMinutes - minutesAwarded;
      
      // Clamp currentXp to prevent negative display
      const clampedCurrentXp = Math.max(0, currentXp);
      
      const startXpPercentage = Math.min((startXp / maxXp) * 100, 100);
      const targetXpPercentage = Math.min((clampedCurrentXp / maxXp) * 100, 100);
      
      const startScreenTimePercentage = Math.min((startScreenTime / screenTimeCap) * 100, 100);
      const targetScreenTimePercentage = Math.min((bankedMinutes / screenTimeCap) * 100, 100);
      
      // Reset animations to start values
      xpBarAnim.setValue(startXpPercentage);
      xpNumberAnim.setValue(startXp);
      screenTimeBarAnim.setValue(startScreenTimePercentage);
      setDisplayedXp(startXp);
      setDisplayedScreenTime(startScreenTime);
      
      // Animate header appearing in center
      Animated.parallel([
        Animated.spring(centeredHeaderScale, {
          toValue: 1,
          tension: 50,
          friction: 10,
          useNativeDriver: true,
        }),
        Animated.timing(centeredHeaderOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start(() => {
        // Step 1: Animate XP Bar (with delay to let user see the header)
        setTimeout(() => {
          Animated.parallel([
            Animated.spring(xpBarAnim, {
              toValue: targetXpPercentage,
              tension: 30,  // Reduced from 60 (slower)
              friction: 10,  // Increased from 7 (more gradual)
              useNativeDriver: false,
            }),
            Animated.timing(xpNumberAnim, {
              toValue: clampedCurrentXp,
              duration: 1500,  // Increased from 800ms (slower)
              easing: Easing.out(Easing.cubic),
              useNativeDriver: false,
            })
          ]).start(() => {
            // Step 2: Animate Screen Time Bar (after XP is done)
            Animated.spring(screenTimeBarAnim, {
              toValue: targetScreenTimePercentage,
              tension: 60,
              friction: 7,
              useNativeDriver: false,
            }).start(() => {
              setDisplayedScreenTime(bankedMinutes);
              
              // Hide centered header after animations
              setTimeout(() => {
                Animated.parallel([
                  Animated.timing(centeredHeaderOpacity, {
                    toValue: 0,
                    duration: 300,
                    useNativeDriver: true,
                  }),
                  Animated.spring(centeredHeaderScale, {
                    toValue: 0.8,
                    tension: 50,
                    friction: 10,
                    useNativeDriver: true,
                  }),
                ]).start(() => {
                  setShowCenteredHeader(false);
                  centeredHeaderScale.setValue(0);
                  resolve();
                });
              }, 1000);
            });
          });
        }, 500);
      });
    });
  };

  // 3. Listener to update the state from the animated value
  useEffect(() => {
    const listener = xpNumberAnim.addListener((state) => {
      // Round the animated value to a whole number and clamp to prevent negative display
      setDisplayedXp(Math.max(0, Math.round(state.value))); 
    });

    // Cleanup the listener when the component unmounts
    return () => {
      xpNumberAnim.removeListener(listener);
    };
  }, [xpNumberAnim]);

  if (userLoading) {
    return (
      <DynamicBackgroundWrapper>
        <View style={mainStyles.loadingContainer}>
          <Text style={[mainStyles.loadingText, { color: currentBackground?.accentColor || '#00d9ff' }]}>
            LOADING...
          </Text>
        </View>
      </DynamicBackgroundWrapper>
    );
  }

  return (
    <>
      <DynamicBackgroundWrapper>
        {/* Scrollable Content - Everything scrolls together */}
        <ScrollView 
          ref={scrollViewRef}
          style={[mainStyles.mainScrollView, { paddingTop: insets.top }]}
          contentContainerStyle={[
            mainStyles.scrollContent,
            { paddingTop: 16, paddingBottom: 100 }
          ]}
          showsVerticalScrollIndicator={false}
          bounces={true}
          alwaysBounceVertical={true}
          onScroll={handleScroll}
          onScrollEndDrag={handleScrollEndDrag}
          scrollEventThrottle={16}
        >
          {/* Header Block */}
          <Animated.View style={[
            mainStyles.fixedHeaderContainer,
            { 
              opacity: fadeAnimation,
              paddingHorizontal: 16,
              marginHorizontal: 0,
              marginBottom: 0,
            }
          ]}>
            <HeaderBlock
              level={level}
              currentXp={displayedXp}
              maxXp={maxXp}
              xpBarAnim={xpBarAnim}
              bankedMinutes={displayedScreenTime}
              screenTimeCap={screenTimeCap}
              screenTimeBarAnim={screenTimeBarAnim}
              cardVaultRank={cardVaultRank}
              loginStreak={loginStreak}
              currentBackground={currentBackground}
              xpGainTrigger={xpGainTrigger}
              completedRoutines={todayCompletedCount}
              totalRoutines={todayTotalCount}
            />
          </Animated.View>
          
          {/* GAME-STYLE CALENDAR - Always Visible */}
          <View style={{ marginTop: 0, marginHorizontal: 16, marginBottom: 16 }}>
            <GameCalendar
              selectedDate={selectedDate}
              onDateSelect={setSelectedDate}
              currentBackground={currentBackground}
              completionData={calendarCompletionData}
            />
          </View>

          {/* Toggle Buttons */}
          <View style={{ 
            width: '100%', 
            paddingHorizontal: 16,
            marginTop: 0,
            marginBottom: 12,
          }}>
            <View style={[mainStyles.toggleContainer, { 
              borderColor: currentBackground?.accentColor || '#00d9ff',
              shadowColor: currentBackground?.accentColor || '#00d9ff',
            }]}>
              <View style={[mainStyles.toggleGlow, { backgroundColor: currentBackground?.accentColor || '#00d9ff' }]} />
            
            <TouchableOpacity
              style={[
                mainStyles.toggleButton,
                viewMode === 'routines' && [mainStyles.toggleButtonActive, { 
                  backgroundColor: theme.cardBg || '#e0bfff',
                  borderColor: theme.cardBorder || 'rgba(200, 170, 230, 0.8)',
                }]
              ]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setViewMode('routines');
              }}
            >
              <Text 
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[mainStyles.toggleText, { 
                  color: viewMode === 'routines' ? theme.textPrimary : (theme.textSecondary || '#666666'),
                  fontWeight: viewMode === 'routines' ? '900' : '700',
                }]}
              >
                ROUTINES
              </Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[
                mainStyles.toggleButton,
                viewMode === 'actions' && [mainStyles.toggleButtonActive, { 
                  backgroundColor: theme.cardBg || '#e0bfff',
                  borderColor: theme.cardBorder || 'rgba(200, 170, 230, 0.8)',
                }]
              ]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setViewMode('actions');
              }}
            >
              <Text 
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[mainStyles.toggleText, { 
                  color: viewMode === 'actions' ? theme.textPrimary : (theme.textSecondary || '#666666'),
                  fontWeight: viewMode === 'actions' ? '900' : '700',
                }]}
              >
                OBJECTIVES
              </Text>
            </TouchableOpacity>
            </View>
          </View>

          {/* STATIC FILTERS - Below toggle buttons */}
          {viewMode === 'routines' ? (
            /* Routine View Filter */
            <View style={{ width: '100%', paddingHorizontal: 16, marginTop: 0, marginBottom: 12 }}>
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 10,
                  paddingHorizontal: 16,
                  borderRadius: theme.cardRadius || 10,
                  borderWidth: 1,
                  borderColor: currentBackground?.accentColor || '#00d9ff',
                  backgroundColor: theme.cardBg,
                  gap: 8,
                  shadowColor: currentBackground?.accentColor || '#00d9ff',
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.2,
                  shadowRadius: 8,
                  elevation: 3,
                }}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setShowRoutineViewMenu(!showRoutineViewMenu);
                }}
              >
                <FontAwesome5 
                  name={
                    routineViewFilter === 'all' ? 'expand' :
                    routineViewFilter === 'completed' ? 'check-circle' :
                    routineViewFilter === 'repeatable' ? 'redo' :
                    'eye-slash'
                  } 
                  size={14} 
                  color={theme.textAccent} 
                />
                <Text style={{
                  fontSize: 11,
                  fontWeight: '700',
                  fontFamily: 'Orbitron_700Bold',
                  letterSpacing: 0.5,
                  color: theme.textAccent,
                }}>
                  {
                    routineViewFilter === 'all' ? 'ALL' :
                    routineViewFilter === 'completed' ? 'COMPLETED' :
                    routineViewFilter === 'repeatable' ? 'REPEATABLE' :
                    'HIDDEN'
                  }
                </Text>
                <FontAwesome5 name={showRoutineViewMenu ? "chevron-up" : "chevron-down"} size={10} color={theme.textSecondary} />
              </TouchableOpacity>
              
              {/* Routine View Dropdown Menu */}
              {showRoutineViewMenu && (
                <View style={{
                  marginTop: 8,
                  borderRadius: theme.cardRadius || 10,
                  borderWidth: 1,
                  borderColor: currentBackground?.accentColor || '#00d9ff',
                  backgroundColor: theme.cardBg,
                  overflow: 'hidden',
                  shadowColor: currentBackground?.accentColor || '#00d9ff',
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.3,
                  shadowRadius: 12,
                  elevation: 5,
                }}>
                  {[
                    { id: 'all', name: 'ALL', icon: 'expand' },
                    { id: 'completed', name: 'COMPLETED', icon: 'check-circle' },
                    { id: 'repeatable', name: 'REPEATABLE', icon: 'redo' },
                    { id: 'hidden', name: 'HIDDEN', icon: 'eye-slash' },
                  ].map((option, index, arr) => (
                    <TouchableOpacity
                      key={option.id}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setRoutineViewFilter(option.id);
                        setShowRoutineViewMenu(false);
                      }}
                      style={{
                        padding: 12,
                        borderBottomWidth: option.id !== 'hidden' ? 1 : 0,
                        borderBottomColor: currentBackground?.accentColor + '30' || 'rgba(0, 217, 255, 0.3)',
                        backgroundColor: routineViewFilter === option.id ? theme.buttonBg : 'transparent',
                        // Add border radius to first/last items to match container
                        borderTopLeftRadius: index === 0 ? (theme.cardRadius || 10) - 1 : 0,
                        borderTopRightRadius: index === 0 ? (theme.cardRadius || 10) - 1 : 0,
                        borderBottomLeftRadius: index === arr.length - 1 ? (theme.cardRadius || 10) - 1 : 0,
                        borderBottomRightRadius: index === arr.length - 1 ? (theme.cardRadius || 10) - 1 : 0,
                      }}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <FontAwesome5 name={option.icon} size={12} color={theme.textAccent} />
                        <Text style={{ 
                          fontSize: 11, 
                          fontWeight: routineViewFilter === option.id ? '700' : '500',
                          fontFamily: 'Orbitron_700Bold',
                          letterSpacing: 0.2,
                          color: routineViewFilter === option.id ? theme.buttonText : theme.textPrimary
                        }}>
                          {option.name}
                        </Text>
                        {routineViewFilter === option.id && (
                          <Text style={{ marginLeft: 'auto', color: theme.textAccent }}>✓</Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          ) : (
            /* Side Missions - Single Combined Filter Button */
            <View style={{ width: '100%', paddingHorizontal: 16, marginTop: 0, marginBottom: 12 }}>
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 12,
                  paddingHorizontal: 16,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: currentBackground?.accentColor || '#00d9ff',
                  backgroundColor: theme.cardBg,
                  gap: 8,
                }}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setShowCombinedFilterModal(true);
                }}
              >
                <FontAwesome5 name="filter" size={14} color={theme.textAccent} solid />
                <Text style={{ fontSize: 12, fontWeight: '700', fontFamily: 'Orbitron_700Bold', color: theme.textAccent, letterSpacing: 0.5 }}>
                  FILTERS
                </Text>
                {/* Show active filter count */}
                {(gameplanMode !== 'all' || locationFilter !== 'all') && (
                  <View style={{
                    backgroundColor: currentBackground?.accentColor || '#00d9ff',
                    borderRadius: 10,
                    paddingHorizontal: 6,
                    paddingVertical: 2,
                    marginLeft: 4,
                  }}>
                    <Text style={{ fontSize: 10, fontWeight: '700', color: '#000' }}>
                      {[gameplanMode !== 'all', locationFilter !== 'all'].filter(Boolean).length}
                    </Text>
                  </View>
                )}
                <FontAwesome5 name="chevron-down" size={10} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>
          )}

          {/* Content Views */}
          <View style={[mainStyles.mainContainer, { marginTop: 0 }]}>
            {/* ROUTINES VIEW - Using RoutinesView + RoutineCard */}
            {viewMode === 'routines' && (
              <RoutinesView
                key={routinesViewRefreshKey}
                routines={routines}
                completedRoutines={completedRoutines}
                selectedDate={selectedDate}
                userId={userId}
                currentBackground={currentBackground}
                routineViewFilter={routineViewFilter}
                showCustomAlert={showAlert}
                setAlertConfig={setAlertConfig}
                onRoutinePress={(routine) => {
                  setSelectedRoutine(routine);
                  setShowRoutineOptions(true);
                }}
                onAddRoutine={() => {
                  // Open the routine builder for creating a new routine
                  setEditingRoutine(null);
                  setShowRoutineBuilder(true);
                }}
                onCompleteRoutine={handleCompleteRoutine}
                updateXP={updateXP}
                awardScreenTime={awardScreenTime}
                toggleBlocking={toggleBlocking}
              />
            )}

            {viewMode === 'actions' && (
              <ActionsView
                actions={actions}
                pastDueActions={pastDueActions}
                availableAttributes={availableAttributes}
                gameplanMode={gameplanMode}
                setGameplanMode={setGameplanMode}
                showGameplanMenu={false}
                setShowGameplanMenu={() => {}}
                locationFilter={locationFilter}
                setLocationFilter={setLocationFilter}
                showLocationMenu={false}
                setShowLocationMenu={() => {}}
                categoryFilter={categoryFilter}
                setCategoryFilter={setCategoryFilter}
                showCategoryMenu={false}
                setShowCategoryMenu={() => {}}
                currentBackground={currentBackground}
                onCompleteAction={handleCompleteAction}
                onAddAction={() => {
                  setEditingAction(null);
                  setShowSmallWinModal(true);
                }}
                onEditAction={(action) => {
                  setEditingAction(action);
                  setShowSmallWinModal(true);
                }}
                userId={userId}
                expandedActions={expandedActions}
                setExpandedActions={setExpandedActions}
                loadActions={loadAllData}
                hiddenCategories={hiddenCategories}
              />
            )}
          </View>
  </ScrollView>

        <TouchableOpacity
          style={[mainStyles.fab, {
            backgroundColor: theme.buttonBg || (currentBackground?.accentColor || '#00d9ff'),
            shadowColor: theme.buttonShadow || (currentBackground?.accentColor || '#00d9ff'),
            borderColor: theme.cardBorder || 'rgba(200, 170, 230, 0.8)',
            borderWidth: 2,
          }]}
          onPress={() => {
            if (viewMode === 'routines') {
              setEditingRoutine(null);
              setShowRoutineBuilder(true);
            } else {
              setEditingAction(null);
              setShowSmallWinModal(true);
            }
          }}
        >
          <View style={[mainStyles.fabGlow, { backgroundColor: theme.buttonBg || (currentBackground?.accentColor || '#00d9ff') }]} />
          <FontAwesome5 name="plus" size={22} color={theme.textPrimary || "#000"} solid />
        </TouchableOpacity>

        {/* Daily Card Selection Button - Bottom Left */}
        {/* Logic: 
            1. If daily card NOT claimed: Show Fire Icon (Everyone)
            2. If daily card CLAIMED:
               - If Free: Show Crown Icon (Upgrade Prompt)
               - If Premium: Show nothing
        */}
        {!dailyCardClaimed ? (
          // EVERYONE - Daily card drop available (once per day)
          <TouchableOpacity
            style={[mainStyles.fab, {
              left: 20,
              right: undefined,
              backgroundColor: currentBackground?.id === 'pastel' ? '#ff8800' : '#ff69b4',
              shadowColor: currentBackground?.id === 'pastel' ? '#ff6600' : '#ff1493',
              borderColor: currentBackground?.id === 'pastel' ? '#ff6600' : '#ff1493',
              borderWidth: 2,
            }]}
            onPress={async () => {
              // Load user's owned cards first
              if (userId) {
                await loadUserCards(userId);
              }
              // Get 5 random cards with weighted rarity, guaranteeing at least 1 NEW card
              const cards = getRandomCardsWithGuaranteedNew(5, isPremium);
              if (cards && cards.length > 0) {
                setCardChoices(cards);
                setSelectedCardToKeep(cards[0]);
                setShowCardSelection(true);
                
                // Mark as claimed for today (Supabase)
                await claimDailyCard();
              }
            }}
            activeOpacity={0.7}
          >
            <View style={[mainStyles.fabGlow, { backgroundColor: currentBackground?.id === 'pastel' ? '#ff8800' : '#ff69b4' }]} />
            <FontAwesome5 name="brain" size={22} color="#fff" solid />
          </TouchableOpacity>
        ) : (
          // AFTER CLAIM - Show Crown for Free Users only (Premium users see nothing)
          !isPremium && (
            <TouchableOpacity
              style={[mainStyles.fab, {
                left: 20,
                right: undefined,
                backgroundColor: currentBackground?.id === 'pastel' ? 'rgba(255, 136, 0, 0.25)' : 'rgba(255, 105, 180, 0.25)',
                shadowColor: currentBackground?.id === 'pastel' ? '#ff8800' : '#ff69b4',
                borderColor: currentBackground?.id === 'pastel' ? 'rgba(255, 136, 0, 0.5)' : 'rgba(255, 105, 180, 0.5)',
                borderWidth: 2,
              }]}
              onPress={() => {
                setShowPaywall(true);
              }}
              activeOpacity={0.7}
            >
              <View style={[mainStyles.fabGlow, { backgroundColor: currentBackground?.id === 'pastel' ? 'rgba(255, 136, 0, 0.3)' : 'rgba(255, 105, 180, 0.3)' }]} />
              <FontAwesome5 name="brain" size={22} color={currentBackground?.id === 'pastel' ? '#ff8800' : '#ff69b4'} solid />
            </TouchableOpacity>
          )
        )}

        {/* 💎 DEV ONLY - Premium Toggle Button - COMMENTED OUT
        {__DEV__ && (
          <TouchableOpacity
            style={{
              position: 'absolute',
              left: 90,
              bottom: 26,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 8,
              backgroundColor: isPremium ? '#00ff88' : '#ff4444',
              borderWidth: 2,
              borderColor: '#fff',
              shadowColor: isPremium ? '#00ff88' : '#ff4444',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.5,
              shadowRadius: 4,
              elevation: 5,
            }}
            onPress={async () => {
              const newStatus = !isPremium;
              const result = await updatePremiumStatus(newStatus, newStatus ? 'lifetime' : null);
              
              if (result.success) {
                Alert.alert(
                  newStatus ? '👑 Premium Enabled' : '💔 Premium Disabled',
                  newStatus 
                    ? 'You now have:\n\n• 3 Redeals per card draw\n• 1 Reshuffle per card draw\n• 2x XP for all activities\n• Better card drop rates' 
                    : 'Premium features have been disabled for testing.'
                );
              } else {
                Alert.alert('Error', 'Failed to update premium status');
              }
            }}
            activeOpacity={0.7}
          >
            <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 10 }}>
              {isPremium ? '👑 PREMIUM' : '🆓 FREE'}
            </Text>
          </TouchableOpacity>
        )}
        */}

        {/* Status Effects Button - Lower Left - HIDDEN
        <TouchableOpacity
          style={[mainStyles.hpHeartButton, {
            backgroundColor: currentBackground?.accentColor || '#00d9ff',
            shadowColor: currentBackground?.accentColor || '#00d9ff',
          }]}
          onPress={() => {
            setShowHPSurvey(true);
          }}
          activeOpacity={0.7}
        >
          <View style={[mainStyles.fabGlow, { backgroundColor: currentBackground?.accentColor || '#00d9ff' }]} />
          <FontAwesome5 name="heart" size={24} color="#ff4444" solid />
        </TouchableOpacity>
        */}

        {/* Demo Blocker Button - HIDDEN FOR NOW */}
        {/* 
        <TouchableOpacity
          style={[
            mainStyles.demoBlockerButton,
          ]}
          onPress={() => setShowDemoBlocker(true)}
          activeOpacity={0.7}
        >
          <Ionicons name="lock-closed" size={24} color="#ff4444" />
        </TouchableOpacity>
        */}
      </DynamicBackgroundWrapper>

      {/* Modals */}
      <EnhancedSmallWinModal
        visible={showSmallWinModal}
        onClose={() => {
          setShowSmallWinModal(false);
          setEditingAction(null);
        }}
        onCompleteWin={handleActionCompleted}
        currentBackground={currentBackground}
        attributes={availableAttributes}
        editingAction={editingAction}
        userId={userId}
        onCategoriesChanged={(newHidden) => setHiddenCategories(newHidden)}
      />

      <RoutineBuilder
        visible={showRoutineBuilder}
        onClose={() => {
          setShowRoutineBuilder(false);
          setEditingRoutine(null);
          // Reset to today's date to show newly created routine
          setSelectedDate(getTodayDate());
          loadAllData();
        }}
        onSaveRoutine={handleRoutineSave}
        currentBackground={currentBackground}
        editingRoutine={editingRoutine}
        userId={userId}
      />

      {showDopamineBuilder && (
        <DopamineBuilder
          visible={showDopamineBuilder}
          onClose={() => {
            setShowDopamineBuilder(false);
            setEditingDopamine(null);
            loadAllData();
          }}
          onSaveDopamine={handleDopamineSave}
          currentBackground={currentBackground}
          editingDopamine={editingDopamine}
          userId={userId}
        />
      )}

      {/* Routine Options Modal */}
      <RoutineOptionsModal
        visible={showRoutineOptions}
        routine={selectedRoutine}
        currentBackground={currentBackground}
        isCompleted={isRoutineCompletedForModal} 
        completionCount={routineCompletionCountForModal}
        focusModeActive={isFocusModeActive}
        onStartFocusMode={() => {
          if (selectedRoutine?.tasks?.length > 0) {
            setShowRoutineOptions(false);
            contextStartFocusMode(selectedRoutine, `session_${Date.now()}`);
          }
        }}
        onClose={() => {
          setShowRoutineOptions(false);
          setSelectedRoutine(null);
          setIsRoutineCompletedForModal(false);
          setRoutineCompletionCountForModal(0);
        }}
        onEdit={handleEditRoutine}
        onDelete={handleDeleteRoutineFromMenu}
        onReset={handleUndoRoutineFromMenu}
        onHide={handleHideRoutine}
        onPin={handlePinRoutine}
        onStats={handleShowRoutineStats}
      />

      {/* Routine Stats Modal */}
      <RoutineStatsModal
        visible={showRoutineStats}
        routine={selectedRoutine}
        userId={userId}
        currentBackground={currentBackground}
        onClose={() => {
          setShowRoutineStats(false);
          setSelectedRoutine(null);
        }}
      />

      <LevelUpModal
        visible={showLevelUpModal}
        level={level}
        onComplete={handleLevelUpComplete}
      />

      {/* Card Selection Modal - Level Up Reward */}
      <CardSelectionModal
        visible={showCardSelection}
        cardChoices={cardChoices}
        onCardSelected={handleCardSelected}
        currentBackground={currentBackground}
        rerollsRemaining={redealsRemaining}
        reshufflesRemaining={reshufflesRemaining}
        redealsRemaining={redealsRemaining}
        isPremium={isPremium}
        onKeep={handleKeepCard} 
        onReroll={async () => {
          console.log('🎴 [AttributesScreen] onReroll called for Level Up Modal');
          const result = await useRedeal();
          console.log('🎴 [AttributesScreen] useRedeal result:', JSON.stringify(result));
          if (result?.success) {
            await handleRerollAttempt();
          }
          return result;
        }}
        onRedeal={async () => {
          console.log('🎴 [AttributesScreen] onRedeal called for Level Up Modal');
          const result = await useRedeal();
          console.log('🎴 [AttributesScreen] useRedeal result:', JSON.stringify(result));
          return result;
        }}
        onReshuffle={async () => {
          console.log('🔀 [AttributesScreen] onReshuffle called for Level Up Modal');
          const result = await useReshuffle();
          console.log('🔀 [AttributesScreen] useReshuffle result:', JSON.stringify(result));
          if (result?.success && userId) {
            await loadUserCards(userId);
            const randomCards = getRandomCardsWithGuaranteedNew(5, isPremium);
            if (randomCards && randomCards.length > 0) {
              setCardChoices(randomCards);
            }
          }
          return result;
        }}
        onBuyReroll={handleBuyReroll}
        onPremiumPurchased={async (premiumType) => {
          await updatePremiumStatus(true, premiumType);
          await loadAllData();
        }}
      />

      <CustomAlert
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        details={alertConfig.details}
        icon={alertConfig.icon}
        iconColor={alertConfig.iconColor}
        accentColor={alertConfig.accentColor || (currentBackground?.accentColor || '#00d9ff')}
        backgroundColor={alertConfig.backgroundColor}
        buttons={alertConfig.buttons}
        onClose={() => setAlertConfig(prev => ({ ...prev, visible: false }))}
        isLightTheme={currentBackground?.id === 'pastel' || currentBackground?.id === 'minimalWhite'}
      />

      {/* Completion Reward Modal - DISABLED */}

      {/* HP Survey Modal - Daily Health Check - HIDDEN
      <HPSurveyModal
        visible={showHPSurvey}
        onComplete={handleHPSurveyComplete}
        currentBackground={currentBackground}
      />
      */}

      {/* Combined Filter Modal for Side Missions */}
      <Modal
        visible={showCombinedFilterModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowCombinedFilterModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.7)', justifyContent: 'flex-end' }}>
          <View style={{
            backgroundColor: theme.cardBg || '#1a1a2e',
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            maxHeight: '80%',
            borderWidth: 1,
            borderColor: currentBackground?.accentColor || '#00d9ff',
            borderBottomWidth: 0,
          }}>
            {/* Modal Header */}
            <View style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: 16,
              borderBottomWidth: 1,
              borderBottomColor: currentBackground?.accentColor + '30' || 'rgba(0, 217, 255, 0.3)',
            }}>
              <Text style={{ fontSize: 16, fontWeight: '700', fontFamily: 'Orbitron_700Bold', color: '#FFFFFF', letterSpacing: 1 }}>
                FILTERS
              </Text>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                {/* Reset Button */}
                <TouchableOpacity
                  onPress={() => {
                    setGameplanMode('all');
                    setLocationFilter('all');
                  }}
                  style={{ paddingHorizontal: 12, paddingVertical: 6 }}
                >
                  <Text style={{ fontSize: 12, fontWeight: '600', color: '#ff6b6b' }}>RESET</Text>
                </TouchableOpacity>
                {/* Close Button */}
                <TouchableOpacity
                  onPress={() => setShowCombinedFilterModal(false)}
                  style={{ padding: 4 }}
                >
                  <FontAwesome5 name="times" size={20} color={theme.textSecondary} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Scrollable Filter Content */}
            <ScrollView style={{ padding: 16 }} showsVerticalScrollIndicator={false}>
              
              {/* LIST VIEW Section */}
              <View style={{ marginBottom: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 }}>
                  <FontAwesome5 name="bolt" size={14} color={theme.textAccent} solid />
                  <Text style={{ fontSize: 12, fontWeight: '700', fontFamily: 'Orbitron_700Bold', color: theme.textAccent, letterSpacing: 1 }}>
                    LIST VIEW
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[
                    { id: 'all', name: 'ALL' },
                    { id: 'priority', name: 'PRIORITY' },
                    { id: 'deadline', name: 'DEADLINE' },
                    { id: 'date-newest', name: 'NEWEST' },
                    { id: 'date-oldest', name: 'OLDEST' },
                    { id: 'combo', name: 'COMBO' },
                    { id: 'pastdue', name: 'PAST DUE' },
                  ].map((option) => (
                    <TouchableOpacity
                      key={option.id}
                      onPress={() => setGameplanMode(option.id)}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: gameplanMode === option.id ? (currentBackground?.accentColor || '#00d9ff') : theme.cardBorder || '#333',
                        backgroundColor: gameplanMode === option.id ? (currentBackground?.accentColor + '30' || 'rgba(0, 217, 255, 0.3)') : 'transparent',
                      }}
                    >
                      <Text style={{
                        fontSize: 11,
                        fontWeight: gameplanMode === option.id ? '700' : '500',
                        fontFamily: 'Orbitron_700Bold',
                        color: gameplanMode === option.id ? theme.textAccent : theme.textPrimary,
                      }}>
                        {option.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* LOCATION Section */}
              <View style={{ marginBottom: 16 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 8 }}>
                  <FontAwesome5 name="map-marker-alt" size={14} color={theme.textAccent} solid />
                  <Text style={{ fontSize: 12, fontWeight: '700', fontFamily: 'Orbitron_700Bold', color: theme.textAccent, letterSpacing: 1 }}>
                    LOCATION
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {[
                    { id: 'all', name: 'ALL', icon: 'globe' },
                    { id: 'home', name: 'HOME', icon: 'home' },
                    { id: 'work', name: 'WORK', icon: 'briefcase' },
                    { id: 'out', name: 'OUT', icon: 'walking' },
                    { id: 'gym', name: 'GYM', icon: 'dumbbell' },
                    { id: 'other', name: 'OTHER', icon: 'ellipsis-h' },
                  ].map((loc) => (
                    <TouchableOpacity
                      key={loc.id}
                      onPress={() => setLocationFilter(loc.id)}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingHorizontal: 14,
                        paddingVertical: 10,
                        borderRadius: 8,
                        borderWidth: 1,
                        borderColor: locationFilter === loc.id ? (currentBackground?.accentColor || '#00d9ff') : theme.cardBorder || '#333',
                        backgroundColor: locationFilter === loc.id ? (currentBackground?.accentColor + '30' || 'rgba(0, 217, 255, 0.3)') : 'transparent',
                        gap: 6,
                      }}
                    >
                      <FontAwesome5 name={loc.icon} size={12} color={locationFilter === loc.id ? theme.textAccent : theme.textSecondary} />
                      <Text style={{
                        fontSize: 11,
                        fontWeight: locationFilter === loc.id ? '700' : '500',
                        fontFamily: 'Orbitron_700Bold',
                        color: locationFilter === loc.id ? theme.textAccent : theme.textPrimary,
                      }}>
                        {loc.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Apply Button */}
              <TouchableOpacity
                onPress={() => setShowCombinedFilterModal(false)}
                style={{
                  backgroundColor: currentBackground?.accentColor || '#00d9ff',
                  paddingVertical: 14,
                  borderRadius: 10,
                  alignItems: 'center',
                  marginBottom: 16,
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '700', fontFamily: 'Orbitron_700Bold', color: '#000', letterSpacing: 1 }}>
                  APPLY FILTERS
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Demo Blocker Modal */}
      <Modal
        visible={showDemoBlocker}
        animationType="fade"
        transparent={false}
      >
        <View style={demoBlockerStyles.blockerContainer}>
          <View style={demoBlockerStyles.blockerHeader}>
            <Ionicons name="lock-closed" size={80} color="#ff4444" />
          </View>
          
          <View style={demoBlockerStyles.blockerContent}>
            <Text style={demoBlockerStyles.blockerTitle}>App Blocked</Text>
            <Text style={demoBlockerStyles.blockerSubtitle}>Instagram is currently blocked</Text>
            <Text style={demoBlockerStyles.blockerDescription}>
              This is a demo of what you'll see when trying to open a blocked app. {'\n\n'}
              You can choose which reward type to earn when unblocking.
            </Text>

            <View style={demoBlockerStyles.statsContainer}>
              <View style={demoBlockerStyles.statBox}>
                <Ionicons name="hand-left-outline" size={24} color="#ff4444" />
                <Text style={demoBlockerStyles.statValue}>12</Text>
                <Text style={demoBlockerStyles.statLabel}>Times Blocked Today</Text>
              </View>

              <View style={demoBlockerStyles.statBox}>
                <Ionicons name="time-outline" size={24} color="#00d9ff" />
                <Text style={demoBlockerStyles.statValue}>{bankedMinutes} min</Text>
                <Text style={demoBlockerStyles.statLabel}>Available</Text>
              </View>
            </View>
          </View>

          <TouchableOpacity 
            style={demoBlockerStyles.closeButton}
            onPress={() => setShowDemoBlocker(false)}
            activeOpacity={0.7}
          >
            <Text style={demoBlockerStyles.closeButtonText}>Close Demo</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* Premium Upgrade Paywall Modal */}
      <Modal
        visible={showPaywall}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setShowPaywall(false)}
      >
        <PaywallScreen
          onClose={() => setShowPaywall(false)}
          onPurchaseSuccess={async () => {
            setShowPaywall(false);
            await loadAllData();
            Alert.alert(
              '👑 Welcome to Premium!',
              'You now have access to:\n\n▸ Unlimited Routines & Objectives\n▸ Double XP per Routine and Objective\n▸ 3 Daily Redeals & 1 Daily Reshuffle\n▸ Unlock Premium Backgrounds, Cards, and Stats\n▸ Early Access to New Features'
            );
          }}
        />
      </Modal>
    </>
  );
}