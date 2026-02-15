import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, Dimensions } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { useBackground } from '../../../BackgroundContext';
import { PRIORITY_COLORS, LOCATION_ICONS } from '../constants';
import * as Haptics from '../../../../utils/haptics';

// iPad responsive constants
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IS_TABLET = SCREEN_WIDTH >= 768;
const CARD_PADDING = IS_TABLET ? 18 : 14;
const FONT_SCALE = IS_TABLET ? 1.15 : 1;

const getDeadlineDisplay = (deadline) => {
  if (!deadline) return null;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  
  const deadlineDate = new Date(deadline);
  const deadlineDay = new Date(deadlineDate.getFullYear(), deadlineDate.getMonth(), deadlineDate.getDate());
  
  // Convert to 12-hour format with AM/PM, no leading zeros
  let hours = deadlineDate.getHours();
  const minutes = String(deadlineDate.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; // Convert 0 to 12
  const timeStr = `${hours}:${minutes} ${ampm}`; // No leading zero for hours

  const month = deadlineDate.toLocaleString('en-US', { month: 'short' }).toUpperCase();
  const day = deadlineDate.getDate();

  if (deadlineDay < today) {
    return { label: `${month} ${day}`, time: timeStr }; // Show actual date instead of OVR
  }
  if (deadlineDay.getTime() === today.getTime()) {
    return { label: 'TDY', time: timeStr }; // Abbreviated from TODAY
  }
  if (deadlineDay.getTime() === tomorrow.getTime()) {
    return { label: 'TMW', time: timeStr }; // Abbreviated from TOMORROW
  }
  
  return { label: `${month} ${day}`, time: timeStr };
};

export default function ActionCard({
  action,
  currentBackground,
  onDelete,
  onComplete,
  onEdit,
  onToggleExpand,
  categoryData,
  isCompletedToday = false,
  isExpanded = false,
  isCurrent = false, // NEW: Track if this is the current (highest priority) action
  rankNumber,
  isPastDue,
  gameplanMode = 'all', // Default to showing all pills
  locationFilter = 'all', // Default to all locations
}) {
  const { theme } = useBackground();
  
  // NEW: Try to get category directly from action first (like location/priority)
  // Falls back to categoryData prop if direct fields don't exist
  const category = action.category_name ? {
    name: action.category_name,
    icon: action.category_icon,
    color: action.category_color,
  } : categoryData;

  const priorityInfo = PRIORITY_COLORS[action.priority || 3];
  const deadlineDisplay = getDeadlineDisplay(action.deadline);
  const locationIcon = LOCATION_ICONS[action.location];

  // Determine which pills to show based on gameplanMode filter
  const shouldShowCategory = gameplanMode === 'all' || gameplanMode === 'combo';
  const shouldShowPriority = gameplanMode === 'all' || gameplanMode === 'priority' || gameplanMode === 'combo';
  // Location pill always shows if the action has a location
  const shouldShowLocation = !!action.location;
  const shouldShowDeadline = gameplanMode === 'all' || gameplanMode === 'deadline' || gameplanMode === 'combo' || gameplanMode === 'pastdue';
  // Show expanded deadline bubble with date/time in deadline mode
  const shouldShowDeadlineBubble = gameplanMode === 'deadline' || gameplanMode === 'date-oldest' || gameplanMode === 'date-newest';

  // 🟡 LOG: On component mount/update, log what this ActionCard received
  React.useEffect(() => {
  }, [action, categoryData, category]);
  
  const isLate = () => {
    if (isCompletedToday || !action.deadline) return false;
    return new Date(action.deadline) < new Date();
  };
  
  const actionIsLate = isLate();
  
  // Dynamic border color and glow: priority order
  // 1. Completed (green)
  // 2. Past Due (red) - 24+ hours old - ONLY if not in 'all' mode
  // 3. Current/Highest Priority (neon white)
  // 4. Late (red) - ONLY if not in 'all' mode
  // 5. Default (theme border)
  // Note: In 'all' mode, late promises blend in with regular promises (no red border)
  let cardBorderColor;
  let cardGlowStyle;
  
  if (isCompletedToday) {
    // 🟢 Completed - green glow
    cardBorderColor = '#00ff88';
    cardGlowStyle = {
      shadowColor: '#00ff88',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.6,
      shadowRadius: 12,
      elevation: 5,
      borderWidth: 2,
    };
  } else if (isPastDue && gameplanMode !== 'all') {
    // 🔴 Past Due (24+ hours) - red glow - NOT in 'all' mode
    cardBorderColor = '#ff4757';
    cardGlowStyle = {
      shadowColor: '#ff4757',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.6,
      shadowRadius: 12,
      elevation: 5,
      borderWidth: 2,
    };
  } else if (isCurrent) {
    // ⚪ Current/Highest Priority - neon white highlight
    cardBorderColor = '#ffffff';
    cardGlowStyle = {
      shadowColor: '#ffffff',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.675,
      shadowRadius: 15,
      elevation: 8,
      borderWidth: 3,
    };
  } else if (actionIsLate && gameplanMode !== 'all') {
    // 🔴 Late - red glow - NOT in 'all' mode
    cardBorderColor = '#ff4757';
    cardGlowStyle = {
      shadowColor: '#ff4757',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.6,
      shadowRadius: 12,
      elevation: 5,
      borderWidth: 2,
    };
  } else {
    // Default - theme border
    cardBorderColor = theme.cardBorder;
    cardGlowStyle = {
      shadowColor: theme.cardShadow,
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.15,
      shadowRadius: 12,
      elevation: 4,
    };
  }
  
  const indicatorColor = isCompletedToday ? '#00ff88' : (isPastDue || actionIsLate ? '#ff4757' : category?.color || currentBackground.accentColor);
  
  const indicatorGlowStyle = {
    shadowColor: indicatorColor,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
    elevation: 10,
  };

  return (
    <TouchableOpacity 
      style={[
        styles.card,
        {
          borderColor: cardBorderColor,
          backgroundColor: theme.cardBg,
          ...(isCompletedToday ? styles.completedCard : {}),
          ...cardGlowStyle,
        },
      ]}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onToggleExpand && onToggleExpand();
      }}
      activeOpacity={0.8}
    >
      {/* Header - Single Row with Name and Icons */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.headerInfo}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 2 }}>
              <Text style={[
                styles.actionName,
                {
                  color: theme.textPrimary,
                  // Only apply text shadow for non-pastel and non-minimalWhite themes
                  ...(currentBackground?.id !== 'pastel' && currentBackground?.id !== 'minimalWhite' ? {
                    textShadowColor: currentBackground?.accentColor || '#00fff7',
                    textShadowOffset: { width: 0, height: 0 },
                    textShadowRadius: 4,
                  } : {}),
                }
              ]}>
                {action.name || action.action}
              </Text>
            </View>
          </View>
        </View>
        
        {/* Right side icons - Location & Priority */}
        <View style={styles.headerRight}>
          {/* Location Circle Icon */}
          {action.location && locationIcon && (
            <View style={[styles.circleIcon, { 
              backgroundColor: currentBackground.accentColor + '20',
              borderColor: currentBackground.accentColor + '60',
            }]}>
              <FontAwesome5 
                name={locationIcon} 
                size={IS_TABLET ? 12 : 10} 
                color={currentBackground.accentColor}
              />
            </View>
          )}
          
          {/* Priority Circle Icon with ! marks based on priority level */}
          {priorityInfo.label && (
            <View style={[styles.circleIcon, { 
              backgroundColor: priorityInfo.color + '20',
              borderColor: priorityInfo.color + '60',
            }]}>
              <Text style={[styles.priorityBang, { color: priorityInfo.color }]}>
                {priorityInfo.label}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Expanded Content with Action Buttons */}
      {isExpanded && (
        <View style={styles.expandedContent}>
          {/* Due Date and Time Display */}
          {deadlineDisplay && (
            <View style={[styles.dueDateTime, { borderTopColor: currentBackground.accentColor + '40' }]}>
              <FontAwesome5 
                name="calendar-alt" 
                size={14} 
                color={currentBackground.accentColor}
                style={{ marginRight: 8 }}
              />
              <View style={styles.dueTextContainer}>
                <Text style={[styles.dueDateLabel, { color: currentBackground.accentColor }]}>
                  {deadlineDisplay.label}
                </Text>
                <Text style={[styles.dueTime, { color: currentBackground.accentColor + 'BB' }]}>
                  {deadlineDisplay.time}
                </Text>
              </View>
            </View>
          )}
          
          <View style={styles.actionsContainer}>
            {/* Complete Button */}
            {!isCompletedToday && (
              <TouchableOpacity
                style={[styles.actionButton, styles.completeButton, { borderColor: '#00ff88' + '90' }]}
                onPress={() => {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  onComplete && onComplete(action.id);
                }}
              >
                <FontAwesome5 name="check" size={16} color={'#00ff88'} />
                <Text style={[styles.actionButtonText, { color: '#00ff88' }]}>DONE</Text>
              </TouchableOpacity>
            )}
            {/* Edit Button */}
            {!isCompletedToday && (
              <TouchableOpacity
                style={[styles.actionButton, styles.editButton, { borderColor: '#00d9ff' + '90' }]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onEdit && onEdit(action);
                }}
              >
                <FontAwesome5 name="edit" size={16} color={'#00d9ff'} />
                <Text style={[styles.actionButtonText, { color: '#00d9ff' }]}>EDIT</Text>
              </TouchableOpacity>
            )}
            {/* Delete Button */}
            <TouchableOpacity
              style={[styles.actionButton, styles.deleteButton, { borderColor: '#ff4444' + '90' }]}
              onPress={() => {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                onDelete && onDelete(action.id);
              }}
            >
              <FontAwesome5 name="trash-alt" size={16} color={'#ff4444'} />
              <Text style={[styles.actionButtonText, { color: '#ff4444' }]}>DELETE</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: IS_TABLET ? 18 : 14,
    borderWidth: 2,
    overflow: 'visible',
    marginBottom: IS_TABLET ? 7 : 6,
    padding: IS_TABLET ? 10 : 8,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 5,
  },
  completedCard: {
    opacity: 0.75,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 0,
  },
  headerLeft: {
    flex: 1,
    paddingRight: IS_TABLET ? 7 : 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 7 : 6,
  },
  categoryIndicator: {
    width: IS_TABLET ? 20 : 17,
    height: IS_TABLET ? 20 : 17,
    borderRadius: IS_TABLET ? 10 : 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 6,
    elevation: 5,
  },
  actionName: {
    fontSize: IS_TABLET ? 17 : 14,
    fontWeight: '900',
    fontFamily: 'Orbitron_700Bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
    lineHeight: IS_TABLET ? 22 : 19,
    flex: 1,
  },
  headerInfo: {
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 8 : 6,
  },
  circleIcon: {
    width: IS_TABLET ? 24 : 20,
    height: IS_TABLET ? 24 : 20,
    borderRadius: IS_TABLET ? 12 : 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  priorityBang: {
    fontSize: IS_TABLET ? 10 : 8,
    fontWeight: '900',
    fontFamily: 'Orbitron_700Bold',
    textAlign: 'center',
    includeFontPadding: false,
  },
  headerStatusIndicator: {
    width: IS_TABLET ? 14 : 12,
    height: IS_TABLET ? 14 : 12,
    borderRadius: IS_TABLET ? 7 : 6,
    borderWidth: 2,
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
    letterSpacing: 0.3,
  },
  priorityText: {
    fontSize: IS_TABLET ? 12 : 11,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  expandedContent: {
    marginTop: IS_TABLET ? 10 : 8,
    paddingTop: IS_TABLET ? 10 : 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  dueDateTime: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: IS_TABLET ? 10 : 8,
    marginBottom: IS_TABLET ? 10 : 8,
    borderTopWidth: 1,
  },
  dueTextContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 7 : 6,
  },
  dueDateLabel: {
    fontSize: IS_TABLET ? 17 : 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  dueTime: {
    fontSize: IS_TABLET ? 16 : 13,
    fontWeight: '600',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  actionsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: IS_TABLET ? 7 : 6,
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: IS_TABLET ? 8 : 7,
    paddingHorizontal: IS_TABLET ? 7 : 6,
    borderRadius: IS_TABLET ? 10 : 8,
    borderWidth: 2,
    gap: IS_TABLET ? 6 : 4,
  },
  actionButtonText: {
    fontSize: IS_TABLET ? 14 : 12,
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  xpRewardText: {
    fontSize: IS_TABLET ? 14 : 12,
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
    marginLeft: IS_TABLET ? 2 : 1,
    opacity: 0.9,
  },
  completeButton: {},
  editButton: {},
  deleteButton: {},
});