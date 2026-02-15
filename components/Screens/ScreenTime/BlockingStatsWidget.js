import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

/**
 * BlockingStatsWidget - Reusable widget showing daily blocked vs unblocked time
 * 
 * @param {Object} stats - Stats object with blockedSeconds, unblockedSeconds, etc.
 * @param {string} accentColor - The accent color from the current background
 * @param {function} formatTime - Function to format seconds into readable time (e.g., "7h 34m")
 * @param {number} blockGoalPercentage - The user's daily block goal percentage (e.g., 70)
 * @param {Object} theme - Theme object from useBackground for dynamic styling
 * @param {Object} currentBackground - The current background object to check for theme name
 */
export default function BlockingStatsWidget({ 
  stats, 
  accentColor = '#00bfff',
  formatTime,
  blockGoalPercentage = 70,
  theme = {},
  currentBackground = {},
}) {
  const {
    blockedSeconds = 0,
    unblockedSeconds = 0,
    totalSeconds = 0,
    blockedPercentage = 0,
    unblockedPercentage = 0,
  } = stats || {};

  // Calculate how much more blocking is needed to reach goal
  const percentageNeeded = Math.max(0, blockGoalPercentage - blockedPercentage);
  const reachedGoal = blockedPercentage >= blockGoalPercentage;

  // Determine blocked meter color - black for Pastel Dreams, green for all other themes
  const isPastelDreams = currentBackground?.name?.toLowerCase()?.includes('pastel') || 
                         currentBackground?.id?.toLowerCase()?.includes('pastel');
  const blockedMeterColor = isPastelDreams ? '#000000' : '#00ff88';

  return (
    <View style={[styles.container, { backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.3)' }]}>
      {/* Header with Title Only (Daily Goal) */}
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.textPrimary || '#fff' }]}>DAILY APP BLOCK GOAL</Text>
      </View>

      {/* Percentage Bar */}
      <View style={styles.percentageSection}>
        {/* Visual Bar with Goal Indicator */}
        <View style={styles.barContainer}>
          <View style={styles.visualBar}>
            <View 
              style={[
                styles.blockedSegment,
                { 
                  width: `${Math.min(blockedPercentage, 100)}%`,
                  backgroundColor: blockedMeterColor,
                  borderTopLeftRadius: 7,
                  borderBottomLeftRadius: 7,
                  borderTopRightRadius: blockedPercentage >= 100 ? 7 : 0,
                  borderBottomRightRadius: blockedPercentage >= 100 ? 7 : 0,
                }
              ]} 
            />
            <View 
              style={[
                styles.unblockedSegment,
                { width: `${Math.min(unblockedPercentage, 100 - Math.min(blockedPercentage, 100))}%` }
              ]} 
            />
          </View>
          
          {/* Goal Indicator Line */}
          <View 
            style={[
              styles.goalIndicator,
              { 
                left: `${blockGoalPercentage}%`,
                backgroundColor: reachedGoal ? blockedMeterColor : accentColor,
              }
            ]} 
          />
        </View>

        {/* Stats Row - Clean layout */}
        <View style={styles.percentageRow}>
          {/* Blocked stats - left aligned */}
          <View style={styles.statItem}>
            <View style={styles.statHeader}>
              <View style={[styles.colorBox, { backgroundColor: blockedMeterColor }]} />
              <Text style={[styles.statLabel, { color: blockedMeterColor + 'CC' }]}>BLOCKED</Text>
            </View>
            <Text style={[styles.percentageValue, { color: blockedMeterColor }]}>{blockedPercentage}%</Text>
            <Text style={[styles.timeSubtext, { color: blockedMeterColor + '99' }]}>
              {formatTime ? formatTime(blockedSeconds) : `${Math.floor(blockedSeconds / 60)}m`}
            </Text>
          </View>
          
          {/* Goal in center */}
          <View style={styles.goalCenter}>
            {reachedGoal && (
              <Ionicons 
                name="checkmark-circle" 
                size={18} 
                color={blockedMeterColor} 
                style={{ marginBottom: 2 }} 
              />
            )}
            <Text style={[
              styles.goalCenterText,
              { color: reachedGoal ? blockedMeterColor : accentColor }
            ]}>
              {reachedGoal ? 'GOAL!' : `${blockGoalPercentage}%`}
            </Text>
            {!reachedGoal && (
              <Text style={[styles.goalSubtext, { color: accentColor + '80' }]}>GOAL</Text>
            )}
          </View>
          
          {/* Unblocked stats - right aligned */}
          <View style={[styles.statItem, { alignItems: 'flex-end' }]}>
            <View style={styles.statHeader}>
              <View style={[styles.colorBox, { backgroundColor: '#ff4444' }]} />
              <Text style={[styles.statLabel, { color: '#ff4444' + 'CC' }]}>UNBLOCKED</Text>
            </View>
            <Text style={[styles.percentageValue, { color: '#ff4444' }]}>
              {unblockedPercentage}%
            </Text>
            <Text style={[styles.timeSubtext, { color: '#ff4444' + '99' }]}>
              {formatTime ? formatTime(unblockedSeconds) : `${Math.floor(unblockedSeconds / 60)}m`}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 10,
    padding: 12,
    marginBottom: 0,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden',
  },
  
  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  title: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  
  // Toggle Buttons
  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 6,
    padding: 2,
  },
  toggleButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  toggleButtonActive: {
    backgroundColor: 'rgba(0, 191, 255, 0.2)',
  },
  toggleText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 9,
    fontWeight: '700',
  },
  
  // Percentage Section
  percentageSection: {
    marginTop: 0,
    width: '100%',
    overflow: 'hidden',
  },
  percentageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    width: '100%',
    overflow: 'hidden',
    paddingTop: 4,
  },
  statItem: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    flex: 1,
    minWidth: 0,
  },
  statHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  statLabel: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 8,
    fontWeight: '600',
    fontFamily: 'Orbitron_600SemiBold',
    letterSpacing: 0.5,
  },
  colorBox: {
    width: 6,
    height: 6,
    borderRadius: 1,
    flexShrink: 0,
  },
  percentageValue: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  timeSubtext: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 10,
    fontFamily: 'Orbitron_400Regular',
    marginTop: 1,
  },
  
  // Goal Center
  goalCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  goalCenterText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  goalSubtext: {
    fontSize: 8,
    fontWeight: '600',
    fontFamily: 'Orbitron_600SemiBold',
    letterSpacing: 1,
    marginTop: 1,
  },
  
  // Bar Container with Goal Indicator
  barContainer: {
    position: 'relative',
    marginBottom: 12,
    marginTop: 4,
    width: '100%',
    overflow: 'visible',
  },
  
  // Visual Bar
  visualBar: {
    height: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 8,
    overflow: 'hidden',
    flexDirection: 'row',
    width: '100%',
    maxWidth: '100%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  blockedSegment: {
    height: '100%',
    backgroundColor: '#888',
  },
  unblockedSegment: {
    height: '100%',
    backgroundColor: '#ff4444',
  },
  
  // Goal Indicator
  goalIndicator: {
    position: 'absolute',
    top: -4,
    width: 3,
    height: 18,
    borderRadius: 2,
    marginLeft: -1.5,
    zIndex: 10,
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 5,
  },
});
