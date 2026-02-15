// ActionsView.js - Complete Actions Display Component
import React, { useState, useRef, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  Alert,
  Animated,
  PanResponder,
  Dimensions,
  ScrollView
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import ActionCard from './ActionCard';
import { supabase } from '../../../Superbase/supabaseClient';
import { GAMEPLAN_MODES, LOCATION_FILTER_OPTIONS, CATEGORY_FILTER_OPTIONS } from '../constants';
import * as Haptics from '../../../../utils/haptics';

// iPad responsive constants
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IS_TABLET = SCREEN_WIDTH >= 768;
const CARD_PADDING = IS_TABLET ? 20 : 14;
const FONT_SCALE = IS_TABLET ? 1.15 : 1;

export default function ActionsView({
  actions = [],
  pastDueActions = [],
  availableAttributes = [],
  gameplanMode,
  setGameplanMode,
  showGameplanMenu,
  setShowGameplanMenu,
  locationFilter,
  setLocationFilter,
  showLocationMenu,
  setShowLocationMenu,
  categoryFilter,
  setCategoryFilter,
  showCategoryMenu,
  setShowCategoryMenu,
  currentBackground,
  onCompleteAction,
  onAddAction,
  onEditAction,
  userId,
  expandedActions = {},
  setExpandedActions,
  loadActions,
  hiddenCategories = [],
}) {

  // 🟠 LOG: Component receives these props
  useEffect(() => {
  }, [actions, availableAttributes]);

  const handleAddActionPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    // Total active actions = current day actions + past due actions
    const totalActiveActions = actions.length + pastDueActions.length;
    if (totalActiveActions >= 12) {
      Alert.alert(
        "Limit Reached", 
        "You can only have 12 active objectives at a time.\n\nComplete or delete existing objectives to add more."
      );
    } else {
      onAddAction();
    }
  };

  // Get today's date at render time - this ensures accuracy
  const getTodayDate = () => {
    const d = new Date();
    // Reset time to midnight to ensure consistent date comparison
    d.setHours(0, 0, 0, 0);
    return d;
  };
  
  const today = getTodayDate();

  // Calendar/Week Strip State
  const [selectedDate, setSelectedDate] = useState(today);
  const calendarScrollRef = useRef(null);
  
  // Past Due visibility toggle
  const [showPastDueSection, setShowPastDueSection] = useState(true);

  // Collapsed categories state - tracks which categories are collapsed
  const [collapsedCategories, setCollapsedCategories] = useState({});

  // "ALL" view toggle - shows flat list instead of category groups
  const [showAllObjectives, setShowAllObjectives] = useState(false);

  // Initialize all categories as expanded when actions change
  useEffect(() => {
    // Build category groups to get all category names
    const groupedActions = {};
    const allDisplayActions = [...actions, ...pastDueActions];
    
    allDisplayActions.forEach(action => {
      const categoryName = action.category_name || 'Uncategorized';
      if (!groupedActions[categoryName]) {
        groupedActions[categoryName] = true;
      }
    });
    
    // Set all categories to expanded (false = not collapsed)
    const expandedState = {};
    Object.keys(groupedActions).forEach(categoryName => {
      expandedState[categoryName] = false; // false = expanded
    });
    
    setCollapsedCategories(prev => ({ ...expandedState, ...prev }));
  }, [actions, pastDueActions]);

  // Helper to get week dates (Sun-Sat, centered on today)
  const getWeekDates = () => {
    const dates = [];
    // Go back 90 days to allow viewing historical data
    for (let i = -90; i <= 90; i++) {
      const date = new Date(today);
      date.setDate(today.getDate() + i);
      dates.push(date);
    }
    return dates;
  };
  const weekDates = getWeekDates();

  // Auto-center to today when selected
  const handleDateSelect = (date) => {
    setSelectedDate(date);
    
    // If today is selected, scroll to center it
    if (date.toDateString() === today.toDateString()) {
      setTimeout(() => {
        if (calendarScrollRef.current) {
          // Today is at index 90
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

  // Add date added sort options to GAMEPLAN_MODES (removed CATEGORY from here)
  // Using imported GAMEPLAN_MODES from constants.js
  
  // Using imported LOCATION_FILTER_OPTIONS from constants.js
  const LOCATIONS = LOCATION_FILTER_OPTIONS;
  
  // Build CATEGORIES with dynamic 'all' option using currentBackground
  const CATEGORIES = [
    { id: 'all', name: 'ALL', icon: 'folder-open', color: currentBackground?.accentColor || '#00d9ff' },
    ...CATEGORY_FILTER_OPTIONS,
  ];

  // Get actions completed today (for the COMPLETED section at bottom)
  const getCompletedActionsToday = () => {
    const selectedDayStart = new Date(selectedDate);
    selectedDayStart.setHours(0, 0, 0, 0);
    const selectedDayEnd = new Date(selectedDate);
    selectedDayEnd.setHours(23, 59, 59, 999);
    
    // Get actions completed on the selected day
    let completedToday = actions.filter(action => {
      if (action.is_completed && action.completed_at) {
        const completedDate = new Date(action.completed_at);
        return completedDate >= selectedDayStart && completedDate <= selectedDayEnd;
      }
      return false;
    });
    
    // Apply location filter
    if (locationFilter !== 'all') {
      completedToday = completedToday.filter(action => action.location === locationFilter);
    }
    
    // Apply category filter
    if (categoryFilter && categoryFilter !== 'all') {
      completedToday = completedToday.filter(action => {
        if (action.category_name) {
          return action.category_name.toLowerCase() === categoryFilter.toLowerCase();
        }
        const attr = availableAttributes.find(a => a.id === action.attribute_id);
        return attr && attr.name?.toLowerCase() === categoryFilter.toLowerCase();
      });
    }
    
    return completedToday;
  };

  // Sort actions based on gameplan mode and filters (excludes completed actions - they go in separate section)
  const getSortedActions = () => {
    const selectedDayStart = new Date(selectedDate);
    selectedDayStart.setHours(0, 0, 0, 0);
    const selectedDayEnd = new Date(selectedDate);
    selectedDayEnd.setHours(23, 59, 59, 999);

    // Only show INCOMPLETE actions in main list (completed go to bottom section)
    let dayActions = actions.filter(action => !action.is_completed);

    let filteredActions = locationFilter === 'all' 
      ? [...dayActions]
      : dayActions.filter(action => action.location === locationFilter);
    let filteredPastDue = locationFilter === 'all'
      ? [...pastDueActions]
      : pastDueActions.filter(action => action.location === locationFilter);
    
    // Apply category filter if not 'all'
    // Category filter uses the category_name stored directly on the action
    // Or falls back to looking up via attribute_id
    if (categoryFilter && categoryFilter !== 'all') {
      filteredActions = filteredActions.filter(action => {
        // First try direct category_name on action
        if (action.category_name) {
          return action.category_name.toLowerCase() === categoryFilter.toLowerCase();
        }
        // Fallback: look up attribute by ID
        const attr = availableAttributes.find(a => a.id === action.attribute_id);
        return attr && attr.name?.toLowerCase() === categoryFilter.toLowerCase();
      });
      filteredPastDue = filteredPastDue.filter(action => {
        // First try direct category_name on action
        if (action.category_name) {
          return action.category_name.toLowerCase() === categoryFilter.toLowerCase();
        }
        // Fallback: look up attribute by ID
        const attr = availableAttributes.find(a => a.id === action.attribute_id);
        return attr && attr.name?.toLowerCase() === categoryFilter.toLowerCase();
      });
    }
    
    if (gameplanMode === 'pastdue') {
      return filteredPastDue.sort((a, b) => 
        new Date(a.created_at) - new Date(b.created_at)
      );
    }
    
    // Only show current actions (not past due) in all other modes
    const combinedActions = [...filteredActions];
    if (gameplanMode === 'manual') return combinedActions;
    if (gameplanMode === 'all') {
      // Include past due actions inline with regular actions
      const allActions = [...combinedActions, ...filteredPastDue];
      return allActions.sort((a, b) => {
        if (a.deadline && !b.deadline) return -1;
        if (!a.deadline && b.deadline) return 1;
        if (a.deadline && b.deadline) {
          const dateDiff = new Date(a.deadline) - new Date(b.deadline);
          if (dateDiff !== 0) return dateDiff;
        }
        return new Date(a.created_at) - new Date(b.created_at);
      });
    }
    if (gameplanMode === 'date-oldest') {
      return [...combinedActions].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    }
    if (gameplanMode === 'date-newest') {
      return [...combinedActions].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    }
    let sorted = [...combinedActions];
    if (gameplanMode === 'priority') {
      sorted.sort((a, b) => {
        // Priority 1 = highest priority (most urgent), so lower number = higher priority
        const aPriority = a.priority || 5;
        const bPriority = b.priority || 5;
        if (aPriority !== bPriority) return aPriority - bPriority;
        if (a.deadline && b.deadline) return new Date(a.deadline) - new Date(b.deadline);
        if (a.deadline && !b.deadline) return -1;
        if (!a.deadline && b.deadline) return 1;
        return new Date(a.created_at) - new Date(b.created_at);
      });
    } else if (gameplanMode === 'deadline') {
      sorted.sort((a, b) => {
        if (a.deadline && !b.deadline) return -1;
        if (!a.deadline && b.deadline) return 1;
        if (a.deadline && b.deadline) {
          const dateDiff = new Date(a.deadline) - new Date(b.deadline);
          if (dateDiff !== 0) return dateDiff;
        }
        // Secondary sort by priority (lower number = higher priority)
        const aPriority = a.priority || 5;
        const bPriority = b.priority || 5;
        if (aPriority !== bPriority) return aPriority - bPriority;
        return new Date(a.created_at) - new Date(b.created_at);
      });
    } else if (gameplanMode === 'combo') {
      sorted.sort((a, b) => {
        // Priority 1 = most urgent (highest score), Priority 5 = lowest
        const aPriorityScore = (6 - (a.priority || 5)) * 100;
        const bPriorityScore = (6 - (b.priority || 5)) * 100;
        const aDeadlineScore = a.deadline ? Math.max(0, 500 - Math.ceil((new Date(a.deadline) - new Date()) / (1000 * 60 * 60 * 24)) * 50) : 0;
        const bDeadlineScore = b.deadline ? Math.max(0, 500 - Math.ceil((new Date(b.deadline) - new Date()) / (1000 * 60 * 60 * 24)) * 50) : 0;
        const aScore = aPriorityScore + aDeadlineScore;
        const bScore = bPriorityScore + bDeadlineScore;
        return bScore - aScore;
      });
    }
    return sorted;
  };

  const handleDeleteAction = async (actionId) => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    try {
      const { error } = await supabase
        .from('actions')
        .update({ is_active: false })
        .eq('id', actionId)
        .eq('user_id', userId);
      
      if (error) throw error;
      
      Alert.alert('✓ Deleted', 'Objective has been deleted');
      if (loadActions) await loadActions();
    } catch (error) {
      console.error('Error deleting action:', error);
      Alert.alert('Error', 'Failed to delete objective');
    }
  };

  // State for drag and drop
  const [draggableActions, setDraggableActions] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState(null);
  const pan = useRef(new Animated.ValueXY()).current;
  const scrollRef = useRef(null);
  const actionRefs = useRef([]);

  const sortedActions = getSortedActions();
  const showPastDue = gameplanMode === 'pastdue';

  // Find the attribute data for a given action
  const getCategoryData = (action) => {
    if (!action || !action.attribute_id) return null;
    return availableAttributes.find(attr => attr.id === action.attribute_id);
  };

  // Update draggable actions when sorted actions change
  useEffect(() => {
    if (gameplanMode === 'manual') {
      setDraggableActions(sortedActions);
    }
  }, [sortedActions, gameplanMode]);

  // Pan responder setup for drag and drop
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => gameplanMode === 'manual',
      onMoveShouldSetPanResponder: () => gameplanMode === 'manual',
      onPanResponderGrant: (e, gestureState) => {
        if (gameplanMode !== 'manual') return;
        const y = gestureState.y0;
        const itemHeight = 80; // Approximate height of each action card
        const index = Math.floor(y / itemHeight);
        if (index >= 0 && index < draggableActions.length) {
          setDragging(true);
          setDraggedIndex(index);
          pan.setValue({ x: 0, y: 0 });
          pan.setOffset({
            x: 0,
            y: index * itemHeight
          });
        }
      },
      onPanResponderMove: Animated.event(
        [null, { dx: pan.x, dy: pan.y }],
        { useNativeDriver: false }
      ),
      onPanResponderRelease: async (e, gestureState) => {
        if (!dragging) return;
        
        const itemHeight = 80;
        const newIndex = Math.max(0, Math.min(
          Math.floor((gestureState.moveY) / itemHeight),
          draggableActions.length - 1
        ));

        if (draggedIndex !== newIndex) {
          const newActions = [...draggableActions];
          const [movedItem] = newActions.splice(draggedIndex, 1);
          newActions.splice(newIndex, 0, movedItem);
          
          // Update the order in the database
          try {
            for (let i = 0; i < newActions.length; i++) {
              await supabase
                .from('actions')
                .update({ manual_order: i })
                .eq('id', newActions[i].id);
            }
            setDraggableActions(newActions);
            loadActions(); // Refresh the actions list
          } catch (error) {
            console.error('Error updating action order:', error);
          }
        }

        setDragging(false);
        setDraggedIndex(null);
        pan.flattenOffset();
      }
    })
  ).current;

  // Function to determine if a side mission is current/priority (for indicator)
  const isHighPriorityAction = (action) => {
    // Only show indicator on priority mode or if it's the first side mission overall
    if (sortedActions.length === 0) return false;
    
    // Highlight the first side mission in any sorted mode, but only for today
    if (sortedActions[0].id === action.id && gameplanMode !== 'manual' && gameplanMode !== 'pastdue' && selectedDate.toDateString() === today.toDateString()) {
      return 'priority';
    }
    
    return false;
  };

  // Auto-focus to today when component mounts or comes into focus
  useEffect(() => {
    setSelectedDate(today);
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

  // Floating animation for the side arrow
  const floatAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [floatAnim]);

  const floatingArrowStyle = {
    transform: [
      {
        translateY: floatAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [-2, 2],
        }),
      },
    ],
    shadowColor: currentBackground?.accentColor || '#00d9ff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: floatAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0.3, 0.8],
    }),
    shadowRadius: floatAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [3, 6],
    }),
  };

  return (
    <View style={styles.container}>
      {/* Filter UI moved to parent AttributesScreen - now static */}

      {/* Current Actions or Empty State */}
      {sortedActions.length === 0 && pastDueActions.length === 0 ? (
        <TouchableOpacity 
          style={[styles.emptyState, { 
            borderColor: (currentBackground?.accentColor || '#00d9ff') + '50',
            shadowColor: currentBackground?.accentColor || '#00d9ff',
          }]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            gameplanMode !== 'pastdue' && handleAddActionPress();
          }}
        >
          {gameplanMode === 'pastdue' ? (
            <>
              <Text style={[styles.emptyStateIcon, { color: '#00ff00' }]}>✓</Text>
              <Text style={[styles.emptyStateText, { color: '#00ff00' }]}>
                NO LATE OBJECTIVES
              </Text>
              <Text style={[styles.emptyStateSubtext, { color: 'rgba(0, 255, 0, 0.6)' }]}>
                All caught up!
              </Text>
            </>
          ) : (
            <>
              <View
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 30,
                  backgroundColor: currentBackground?.accentColor || '#00d9ff',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: 16,
                  shadowColor: currentBackground?.accentColor || '#00d9ff',
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.8,
                  shadowRadius: 12,
                }}
              >
                <FontAwesome5 
                  name="plus" 
                  size={24} 
                  color="#000" 
                  solid 
                />
              </View>
              <Text style={[styles.emptyStateText, { color: currentBackground?.accentColor || '#00d9ff' }]}>
                NO OBJECTIVES
              </Text>
              <Text style={[styles.emptyStateSubtext, { color: (currentBackground?.accentColor || '#00d9ff') + '80' }]}>
                Tap to add your first objective
              </Text>
            </>
          )}
        </TouchableOpacity>
      ) : (
        (() => {
          // Group ALL actions by category into collapsible containers
          const allDisplayActions = [...sortedActions];
          // Include past due actions if not in pastdue-only mode
          if (gameplanMode !== 'pastdue') {
            // Add past due that aren't already in sortedActions
            const sortedIds = new Set(sortedActions.map(a => a.id));
            pastDueActions.forEach(a => {
              if (!sortedIds.has(a.id)) allDisplayActions.push(a);
            });
          }

          // Build category groups
          const groupedActions = {};

          allDisplayActions.forEach(action => {
            const categoryData = getCategoryData(action);
            if (categoryData) {
              const categoryName = categoryData.name || 'Uncategorized';
              if (!groupedActions[categoryName]) {
                groupedActions[categoryName] = {
                  category: categoryData,
                  actions: []
                };
              }
              groupedActions[categoryName].actions.push(action);
            } else {
              // Try getting category from action's direct fields
              const catName = action.category_name || 'Uncategorized';
              if (!groupedActions[catName]) {
                groupedActions[catName] = {
                  category: action.category_name ? {
                    name: action.category_name,
                    icon: action.category_icon || 'question-circle',
                    color: action.category_color || (currentBackground?.accentColor || '#00d9ff'),
                  } : null,
                  actions: []
                };
              }
              groupedActions[catName].actions.push(action);
            }
          });

          // Sort category names based on filter/gameplan mode
          // Priority sort: categories with highest priority actions first
          // Deadline sort: categories with earliest deadlines first
          // Default: alphabetical
          const allSortedCategoryNames = Object.keys(groupedActions).sort((a, b) => {
            if (a === 'Uncategorized') return 1;
            if (b === 'Uncategorized') return -1;
            
            const actionsA = groupedActions[a].actions;
            const actionsB = groupedActions[b].actions;
            
            // Sort by priority: highest priority action in each category
            if (gameplanMode === 'priority' || gameplanMode === 'combo') {
              const maxPriorityA = Math.min(...actionsA.map(act => act.priority || 5));
              const maxPriorityB = Math.min(...actionsB.map(act => act.priority || 5));
              if (maxPriorityA !== maxPriorityB) return maxPriorityA - maxPriorityB;
            }
            
            // Sort by deadline: earliest deadline in each category
            if (gameplanMode === 'deadline' || gameplanMode === 'date-oldest') {
              const getEarliestDeadline = (actions) => {
                const deadlines = actions
                  .filter(act => act.deadline)
                  .map(act => new Date(act.deadline).getTime());
                return deadlines.length > 0 ? Math.min(...deadlines) : Infinity;
              };
              const earliestA = getEarliestDeadline(actionsA);
              const earliestB = getEarliestDeadline(actionsB);
              if (earliestA !== earliestB) return earliestA - earliestB;
            }
            
            // Sort by newest deadline
            if (gameplanMode === 'date-newest') {
              const getLatestDeadline = (actions) => {
                const deadlines = actions
                  .filter(act => act.deadline)
                  .map(act => new Date(act.deadline).getTime());
                return deadlines.length > 0 ? Math.max(...deadlines) : 0;
              };
              const latestA = getLatestDeadline(actionsA);
              const latestB = getLatestDeadline(actionsB);
              if (latestA !== latestB) return latestB - latestA;
            }
            
            // Sort by number of actions (most actions first) for engagement
            if (gameplanMode === 'pastdue') {
              const countA = actionsA.length;
              const countB = actionsB.length;
              if (countA !== countB) return countB - countA;
            }
            
            // Default: alphabetical
            return a.localeCompare(b);
          });

          // Helper to check if a category group is hidden
          const isCategoryHidden = (categoryName) => {
            if (!hiddenCategories || hiddenCategories.length === 0) return false;
            const group = groupedActions[categoryName];
            if (!group || !group.category) return false;
            const cat = group.category;
            // Check by id (for custom UUID categories)
            if (cat.id && hiddenCategories.includes(cat.id)) return true;
            // Check by name match against default category ids (e.g. "SPIRITUAL" -> "spiritual")
            if (cat.name && hiddenCategories.includes(cat.name.toLowerCase())) return true;
            // Check by name match against default category ids with hyphens (e.g. "SELF CARE" -> "self-care")
            if (cat.name && hiddenCategories.includes(cat.name.toLowerCase().replace(/\s+/g, '-'))) return true;
            return false;
          };

          // Filter out hidden categories
          const sortedCategoryNames = allSortedCategoryNames.filter(name => !isCategoryHidden(name));

          // Filter allDisplayActions for the ALL view (exclude actions from hidden categories)
          const visibleAllDisplayActions = allDisplayActions.filter(action => {
            const categoryData = getCategoryData(action);
            const catName = categoryData?.name || action.category_name || 'Uncategorized';
            // Build a temporary category name to check
            if (hiddenCategories && hiddenCategories.length > 0) {
              if (categoryData?.id && hiddenCategories.includes(categoryData.id)) return false;
              if (catName && hiddenCategories.includes(catName.toLowerCase())) return false;
              if (catName && hiddenCategories.includes(catName.toLowerCase().replace(/\s+/g, '-'))) return false;
            }
            return true;
          });

          const toggleCategory = (categoryName) => {
            setCollapsedCategories(prev => ({
              ...prev,
              [categoryName]: !prev[categoryName]
            }));
          };

          const accentColor = currentBackground?.accentColor || '#00d9ff';

          return (
            <>
              {/* ALL Objectives Header */}
              <TouchableOpacity 
                style={[styles.collapsibleCategoryHeader, { 
                  backgroundColor: showAllObjectives ? accentColor + '25' : accentColor + '10',
                  borderColor: showAllObjectives ? accentColor : accentColor + '40',
                  shadowColor: accentColor,
                  marginBottom: IS_TABLET ? 16 : 12,
                }]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setShowAllObjectives(!showAllObjectives);
                }}
                activeOpacity={0.7}
              >
                <View style={styles.collapsibleHeaderLeft}>
                  <View style={[styles.categoryIconCircle, { 
                    backgroundColor: accentColor + '25',
                    borderColor: accentColor + '50',
                  }]}>
                    <FontAwesome5 
                      name="list" 
                      size={IS_TABLET ? 16 : 14} 
                      color={accentColor} 
                      solid 
                    />
                  </View>
                  <View style={styles.categoryTitleContainer}>
                    <Text style={[styles.collapsibleCategoryText, { color: accentColor }]}>
                      ALL
                    </Text>
                    <Text style={[styles.categoryCountBadge, { color: accentColor + '90' }]}>
                      {visibleAllDisplayActions.length} {visibleAllDisplayActions.length === 1 ? 'OBJECTIVE' : 'OBJECTIVES'}
                    </Text>
                  </View>
                </View>
                <View style={[styles.chevronContainer, {
                  backgroundColor: accentColor + '15',
                  borderColor: accentColor + '30',
                }]}>
                  <FontAwesome5 
                    name={showAllObjectives ? 'chevron-up' : 'chevron-down'} 
                    size={IS_TABLET ? 13 : 11} 
                    color={accentColor} 
                  />
                </View>
              </TouchableOpacity>

              {/* ALL flat list view */}
              {showAllObjectives && (
                <View style={[styles.categoryActionsContainer, {
                  borderColor: accentColor + '20',
                  marginBottom: IS_TABLET ? 16 : 12,
                }]}>
                  {visibleAllDisplayActions.map((action, index) => {
                    const actionAttribute = availableAttributes.find(attr => attr.id === action.attribute_id);
                    const isExpanded = expandedActions?.[`action-${action.id}`];
                    const isPriority = isHighPriorityAction(action);
                    
                    const now = new Date();
                    const createdAt = new Date(action.created_at);
                    const hoursSinceCreation = (now - createdAt) / (1000 * 60 * 60);
                    const isActionPastDue = hoursSinceCreation >= 24;
                    const isCurrent = isPriority && !isActionPastDue;

                    const catData = actionAttribute ? {
                      name: actionAttribute.name,
                      icon: actionAttribute.icon,
                      color: actionAttribute.color,
                    } : null;

                    return (
                      <View key={action.id} style={{ position: 'relative' }}>
                        <ActionCard
                          action={action}
                          isExpanded={isExpanded}
                          isCurrent={isCurrent}
                          currentBackground={isActionPastDue && gameplanMode !== 'all' ? { ...currentBackground, accentColor: '#ff6b6b' } : currentBackground}
                          onToggleExpand={() => setExpandedActions?.(prev => ({ 
                            ...prev, 
                            [`action-${action.id}`]: !prev?.[`action-${action.id}`] 
                          }))}
                          onDelete={() => handleDeleteAction(action.id)}
                          onComplete={() => onCompleteAction(action.id)}
                          onEdit={onEditAction}
                          categoryData={catData}
                          rankNumber={gameplanMode !== 'manual' && gameplanMode !== 'pastdue' && gameplanMode !== 'all' ? index + 1 : null}
                          isPastDue={isActionPastDue}
                          gameplanMode={gameplanMode}
                          locationFilter={locationFilter}
                        />
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Category-grouped collapsible containers */}
              {!showAllObjectives && sortedCategoryNames.map(categoryName => {
            const { category, actions: categoryActions } = groupedActions[categoryName];
            const isCollapsed = collapsedCategories[categoryName] ?? false; // Default expanded
            const catColor = category?.color || (currentBackground?.accentColor || '#00d9ff');
            
            // Sort actions within category based on filter rules
            const sortedCategoryActions = [...categoryActions].sort((a, b) => {
              // Priority sort
              if (gameplanMode === 'priority' || gameplanMode === 'combo') {
                const priorityDiff = (a.priority || 5) - (b.priority || 5);
                if (priorityDiff !== 0) return priorityDiff;
              }
              // Deadline sort (oldest first)
              if (gameplanMode === 'deadline' || gameplanMode === 'date-oldest') {
                const deadlineA = a.deadline ? new Date(a.deadline).getTime() : Infinity;
                const deadlineB = b.deadline ? new Date(b.deadline).getTime() : Infinity;
                if (deadlineA !== deadlineB) return deadlineA - deadlineB;
              }
              // Deadline sort (newest first)
              if (gameplanMode === 'date-newest') {
                const deadlineA = a.deadline ? new Date(a.deadline).getTime() : 0;
                const deadlineB = b.deadline ? new Date(b.deadline).getTime() : 0;
                if (deadlineA !== deadlineB) return deadlineB - deadlineA;
              }
              // Default: by creation date (newest first)
              return new Date(b.created_at) - new Date(a.created_at);
            });

            return (
              <View key={categoryName} style={styles.categoryGroup}>
                {/* Collapsible Category Header */}
                <TouchableOpacity 
                  style={[styles.collapsibleCategoryHeader, { 
                    backgroundColor: catColor + '15',
                    borderColor: catColor + '40',
                    shadowColor: catColor,
                  }]}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    toggleCategory(categoryName);
                  }}
                  activeOpacity={0.7}
                >
                  <View style={styles.collapsibleHeaderLeft}>
                    <View style={[styles.categoryIconCircle, { 
                      backgroundColor: catColor + '25',
                      borderColor: catColor + '50',
                    }]}>
                      <FontAwesome5 
                        name={category?.icon || 'question-circle'} 
                        size={IS_TABLET ? 16 : 14} 
                        color={catColor} 
                        solid 
                      />
                    </View>
                    <View style={styles.categoryTitleContainer}>
                      <Text style={[styles.collapsibleCategoryText, { color: catColor }]}>
                        {categoryName.toUpperCase()}
                      </Text>
                      <Text style={[styles.categoryCountBadge, { color: catColor + '90' }]}>
                        {sortedCategoryActions.length} {sortedCategoryActions.length === 1 ? 'OBJECTIVE' : 'OBJECTIVES'}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.chevronContainer, {
                    backgroundColor: catColor + '15',
                    borderColor: catColor + '30',
                  }]}>
                    <FontAwesome5 
                      name={isCollapsed ? 'chevron-down' : 'chevron-up'} 
                      size={IS_TABLET ? 13 : 11} 
                      color={catColor} 
                    />
                  </View>
                </TouchableOpacity>

                {/* Actions inside this category - shown when expanded */}
                {!isCollapsed && (
                  <View style={[styles.categoryActionsContainer, {
                    borderColor: catColor + '20',
                    backgroundColor: catColor + '08',
                  }]}>
                    {sortedCategoryActions.map((action, index) => {
                      const actionAttribute = availableAttributes.find(attr => attr.id === action.attribute_id);
                      const isExpanded = expandedActions?.[`action-${action.id}`];
                      const isPriority = isHighPriorityAction(action);
                      
                      const now = new Date();
                      const createdAt = new Date(action.created_at);
                      const hoursSinceCreation = (now - createdAt) / (1000 * 60 * 60);
                      const isActionPastDue = hoursSinceCreation >= 24;
                      const isCurrent = isPriority && !isActionPastDue;

                      const catData = actionAttribute ? {
                        name: actionAttribute.name,
                        icon: actionAttribute.icon,
                        color: actionAttribute.color,
                      } : category;

                      return (
                        <View key={action.id} style={{ position: 'relative' }}>
                          <ActionCard
                            action={action}
                            isExpanded={isExpanded}
                            isCurrent={isCurrent}
                            currentBackground={isActionPastDue && gameplanMode !== 'all' ? { ...currentBackground, accentColor: '#ff6b6b' } : currentBackground}
                            onToggleExpand={() => setExpandedActions?.(prev => ({ 
                              ...prev, 
                              [`action-${action.id}`]: !prev?.[`action-${action.id}`] 
                            }))}
                            onDelete={() => handleDeleteAction(action.id)}
                            onComplete={() => onCompleteAction(action.id)}
                            onEdit={onEditAction}
                            categoryData={catData}
                            rankNumber={null}
                            isPastDue={isActionPastDue}
                            gameplanMode={gameplanMode}
                            locationFilter={locationFilter}
                          />
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })}
            </>
          );
        })()
      )}

      {/* 🎯 COMPLETED PROMISES SECTION - Pinned to bottom with green highlight */}
      {(() => {
        const completedToday = getCompletedActionsToday();
        if (completedToday.length === 0) return null;
        
        return (
          <>
            <Text style={{
              fontSize: IS_TABLET ? 14 : 12,
              fontWeight: '900',
              fontFamily: 'Orbitron_900Black',
              color: '#00ff88',
              marginTop: IS_TABLET ? 20 : 16,
              marginBottom: IS_TABLET ? 12 : 10,
              letterSpacing: 1.5,
            }}>
              ✓ COMPLETED ({completedToday.length})
            </Text>
            {completedToday.map((action) => {
              const actionAttribute = availableAttributes.find(attr => attr.id === action.attribute_id);
              const isExpanded = expandedActions?.[`action-${action.id}`];
              
              const categoryData = actionAttribute ? {
                name: actionAttribute.name,
                icon: actionAttribute.icon,
                color: actionAttribute.color,
              } : null;

              return (
                <View key={action.id} style={{ position: 'relative', opacity: 0.85 }}>
                  <ActionCard
                    action={action}
                    isExpanded={isExpanded}
                    isCurrent={false}
                    isCompletedToday={true}
                    currentBackground={{ ...currentBackground, accentColor: '#00ff88' }}
                    onToggleExpand={() => setExpandedActions?.(prev => ({ 
                      ...prev, 
                      [`action-${action.id}`]: !prev?.[`action-${action.id}`] 
                    }))}
                    onDelete={() => handleDeleteAction(action.id)}
                    onComplete={() => {}}
                    onEdit={onEditAction}
                    categoryData={categoryData}
                    rankNumber={null}
                    isPastDue={false}
                    gameplanMode={gameplanMode}
                    locationFilter={locationFilter}
                  />
                </View>
              );
            })}
          </>
        );
      })()}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  dateDisplay: {
    fontSize: IS_TABLET ? 16 : 14,
    fontWeight: '700',
    marginBottom: IS_TABLET ? 10 : 8,
    letterSpacing: 0.5,
  },
  calendarScroll: {
    marginBottom: IS_TABLET ? 14 : 12,
    borderRadius: IS_TABLET ? 14 : 12,
    borderWidth: 1,
    backgroundColor: '#000',
    shadowColor: '#00d9ff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 5,
  },
  weekStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: IS_TABLET ? 8 : 6,
    paddingVertical: IS_TABLET ? 6 : 4,
    gap: IS_TABLET ? 6 : 4,
  },
  dayButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: IS_TABLET ? 8 : 6,
    paddingHorizontal: IS_TABLET ? 8 : 6,
    borderRadius: IS_TABLET ? 10 : 8,
    minWidth: IS_TABLET ? 52 : 40,
    marginHorizontal: IS_TABLET ? 3 : 2,
  },
  dayContent: {
    alignItems: 'center',
    padding: IS_TABLET ? 6 : 4,
  },
  dayContentSelected: {
    borderWidth: 2,
    borderColor: '#fff',
    borderRadius: IS_TABLET ? 6 : 4,
    paddingVertical: IS_TABLET ? 6 : 4,
    paddingHorizontal: IS_TABLET ? 8 : 6,
  },
  dayButtonSelected: {
  },
  dayLabel: {
    fontSize: IS_TABLET ? 14 : 12,
    fontWeight: '700',
    marginBottom: IS_TABLET ? 3 : 2,
    letterSpacing: 1.2,
  },
  dayNumber: {
    fontSize: IS_TABLET ? 17 : 15,
    fontWeight: '700',
    color: '#fff',
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 4,
    textShadowOffset: { width: 0, height: 0 },
  },
  missionCounter: {
    marginBottom: IS_TABLET ? 14 : 12,
    padding: IS_TABLET ? 16 : 14,
    borderRadius: IS_TABLET ? 12 : 10,
    borderWidth: 1.5,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 5,
  },
  missionCounterContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 10 : 8,
  },
  missionCounterText: {
    fontSize: IS_TABLET ? 15 : 13,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  missionCounterWarning: {
    fontSize: IS_TABLET ? 13 : 11,
    fontWeight: '700',
    marginTop: IS_TABLET ? 8 : 6,
    marginLeft: IS_TABLET ? 26 : 22,
    letterSpacing: 0.3,
  },
  filtersRow: {
    flexDirection: 'row',
    gap: IS_TABLET ? 8 : 6,
    width: '100%',
    marginBottom: IS_TABLET ? 14 : 12,
    alignItems: 'center',
  },
  filterButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: IS_TABLET ? 10 : 8,
    paddingHorizontal: IS_TABLET ? 10 : 8,
    borderRadius: IS_TABLET ? 10 : 8,
    borderWidth: 1.5,
    gap: IS_TABLET ? 6 : 4,
    minWidth: 0,
    maxWidth: '100%',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  filterText: {
    flex: 1,
    fontSize: IS_TABLET ? 12 : 10,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
    marginLeft: IS_TABLET ? 6 : 4,
    textAlign: 'left',
    includeFontPadding: false,
    paddingVertical: 0,
    paddingHorizontal: 0,
    lineHeight: IS_TABLET ? 16 : 14,
  },
  dropdownMenu: {
    marginBottom: IS_TABLET ? 14 : 12,
    borderRadius: IS_TABLET ? 12 : 10,
    borderWidth: 1.5,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 8,
    overflow: 'hidden',
  },
  dropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: IS_TABLET ? 16 : 14,
    borderBottomWidth: 1,
    gap: IS_TABLET ? 14 : 12,
  },
  dropdownOptionText: {
    flex: 1,
    fontSize: IS_TABLET ? 15 : 13,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  dropdownCheckmark: {
    fontSize: IS_TABLET ? 20 : 18,
    fontWeight: '700',
  },
  pastDueToggle: {
    marginBottom: IS_TABLET ? 14 : 12,
    padding: IS_TABLET ? 16 : 14,
    borderRadius: IS_TABLET ? 12 : 10,
    borderWidth: 1.5,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 5,
  },
  pastDueToggleContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 12 : 10,
  },
  pastDueToggleText: {
    flex: 1,
    fontSize: IS_TABLET ? 14 : 12,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  pastDueSection: {
    marginBottom: IS_TABLET ? 28 : 24,
  },
  pastDueInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 12 : 10,
    padding: IS_TABLET ? 16 : 14,
    marginBottom: IS_TABLET ? 14 : 12,
    borderRadius: IS_TABLET ? 10 : 8,
    borderWidth: 1.5,
  },
  pastDueInfoText: {
    flex: 1,
    fontSize: IS_TABLET ? 13 : 11,
    fontWeight: '700',
    lineHeight: IS_TABLET ? 18 : 16,
    letterSpacing: 0.3,
  },
  pastDueHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 10 : 8,
    marginBottom: IS_TABLET ? 18 : 16,
    paddingHorizontal: IS_TABLET ? 6 : 4,
  },
  pastDueTitle: {
    fontSize: IS_TABLET ? 16 : 14,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.5,
  },
  pastDueSubtitle: {
    fontSize: IS_TABLET ? 13 : 11,
    fontWeight: '600',
    marginLeft: 'auto',
  },
  pastDueActionWrapper: {
    marginBottom: IS_TABLET ? 14 : 12,
    opacity: 0.85,
  },
  pastDueDivider: {
    height: 2,
    marginTop: IS_TABLET ? 14 : 12,
    marginBottom: IS_TABLET ? 28 : 24,
    borderRadius: 1,
  },
  pastDueSeparator: {
    height: 2,
    borderRadius: 1,
  },
  emptyState: {
    padding: IS_TABLET ? 48 : 40,
    alignItems: 'center',
    borderRadius: IS_TABLET ? 14 : 12,
    borderWidth: 1.5,
    borderStyle: 'solid',
    backgroundColor: 'rgba(0,0,0,0.4)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 5,
  },
  emptyStateIcon: {
    fontSize: IS_TABLET ? 48 : 40,
    marginBottom: IS_TABLET ? 14 : 12,
  },
  emptyStateText: {
    fontSize: IS_TABLET ? 17 : 15,
    fontWeight: '700',
    marginBottom: IS_TABLET ? 6 : 4,
  },
  emptyStateSubtext: {
    fontSize: IS_TABLET ? 14 : 12,
    fontWeight: '600',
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
  dropdownArrowIndicator: {
    position: 'absolute',
    left: IS_TABLET ? -32 : -28,
    top: '50%',
    marginTop: IS_TABLET ? -14 : -12,
    width: IS_TABLET ? 28 : 24,
    height: IS_TABLET ? 28 : 24,
    borderRadius: IS_TABLET ? 14 : 12,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  categoryGroup: {
    marginBottom: IS_TABLET ? 16 : 12,
  },
  collapsibleCategoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: IS_TABLET ? 64 : 56,
    paddingHorizontal: IS_TABLET ? 18 : 16,
    borderRadius: IS_TABLET ? 16 : 14,
    borderWidth: 2,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 5,
  },
  collapsibleHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: IS_TABLET ? 12 : 10,
  },
  categoryIconCircle: {
    width: IS_TABLET ? 38 : 34,
    height: IS_TABLET ? 38 : 34,
    borderRadius: IS_TABLET ? 19 : 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryTitleContainer: {
    flex: 1,
  },
  collapsibleCategoryText: {
    fontSize: IS_TABLET ? 14 : 12,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 1,
    lineHeight: IS_TABLET ? 18 : 16,
  },
  categoryCountBadge: {
    fontSize: IS_TABLET ? 10 : 9,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.8,
    lineHeight: IS_TABLET ? 14 : 12,
    marginTop: 1,
  },
  chevronContainer: {
    width: IS_TABLET ? 32 : 28,
    height: IS_TABLET ? 32 : 28,
    borderRadius: IS_TABLET ? 16 : 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryActionsContainer: {
    marginTop: IS_TABLET ? 10 : 8,
    paddingLeft: IS_TABLET ? 14 : 12,
    paddingRight: IS_TABLET ? 6 : 4,
    paddingTop: IS_TABLET ? 8 : 6,
    paddingBottom: IS_TABLET ? 4 : 2,
    borderLeftWidth: 2,
    marginLeft: IS_TABLET ? 18 : 15,
    borderRadius: IS_TABLET ? 12 : 10,
    backgroundColor: 'rgba(0, 0, 0, 0.15)',
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: IS_TABLET ? 12 : 10,
    paddingHorizontal: IS_TABLET ? 14 : 12,
    marginBottom: IS_TABLET ? 10 : 8,
    borderRadius: IS_TABLET ? 10 : 8,
    borderLeftWidth: IS_TABLET ? 5 : 4,
    gap: IS_TABLET ? 10 : 8,
  },
  categoryHeaderText: {
    fontSize: IS_TABLET ? 15 : 13,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  categoryCount: {
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 'auto',
  },
});