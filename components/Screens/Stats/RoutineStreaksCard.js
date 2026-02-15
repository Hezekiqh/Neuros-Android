/**
 * RoutineStreaksCard.js
 * 
 * Displays routine streaks - tracks consecutive days a routine has been completed
 * without being edited. Edit count multiplier affects new streak starts.
 * 
 * Now shows two sections:
 * 1. Current Routine Streaks - active streaks right now (with glow effect)
 * 2. Longest Routine Streaks - best streaks ever achieved
 */

import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, FlatList, TouchableOpacity, LayoutAnimation, Platform, UIManager } from 'react-native';
import { FontAwesome5, MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../Superbase/supabaseClient';
import { fonts } from '../../../utils/fonts';

// Enable LayoutAnimation for Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const FONT = {
  TITLE: fonts.orbitronBold,
  REGULAR: fonts.orbitronRegular,
  BOLD: fonts.orbitronBold,
};

export default function RoutineStreaksCard({ userId, currentBackground }) {
  const [loading, setLoading] = useState(true);
  const [currentStreaks, setCurrentStreaks] = useState([]);
  const [longestStreaks, setLongestStreaks] = useState([]);
  
  // Collapsible state for each section - default to collapsed
  const [currentStreaksExpanded, setCurrentStreaksExpanded] = useState(false);
  const [longestStreaksExpanded, setLongestStreaksExpanded] = useState(false);

  const accentColor = currentBackground?.accentColor || '#00d9ff';
  
  // Reset collapsed state when navigating away from the screen
  useFocusEffect(
    useCallback(() => {
      // When screen comes into focus, do nothing special
      return () => {
        // When screen loses focus (navigating away), collapse all sections
        setCurrentStreaksExpanded(false);
        setLongestStreaksExpanded(false);
      };
    }, [])
  );
  
  // Extract theme from currentBackground with fallback defaults
  const theme = currentBackground?.theme || {
    cardBg: 'rgba(0, 0, 0, 0.6)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    cardShadow: '#000',
    textPrimary: '#ffffff',
    textSecondary: '#888888',
  };

  // Toggle section with animation
  const toggleSection = (section) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (section === 'current') {
      setCurrentStreaksExpanded(!currentStreaksExpanded);
    } else if (section === 'longest') {
      setLongestStreaksExpanded(!longestStreaksExpanded);
    }
  };

  useEffect(() => {
    if (userId) {
      loadRoutineStreaks();
    }
  }, [userId]);

  const loadRoutineStreaks = async () => {
    try {
      setLoading(true);

      // Get all active routines with their current streak data
      const { data: routines, error: routinesError } = await supabase
        .from('routines')
        .select('id, name, routine_streak, edit_count, last_streak_reset_at')
        .eq('user_id', userId)
        .eq('is_active', true)
        .neq('type', 'distraction')
        .order('routine_streak', { ascending: false });

      if (routinesError) throw routinesError;

      // Get routine stats for best streaks
      const { data: stats, error: statsError } = await supabase
        .from('routine_stats')
        .select('routine_id, best_streak, best_streak_start_date, best_streak_end_date')
        .eq('user_id', userId);

      // Get routine instances to calculate current streak date window
      const routineIds = (routines || []).map(r => r.id);
      const { data: instances, error: instancesError } = await supabase
        .from('routine_instances')
        .select('routine_id, date, completed_at')
        .eq('user_id', userId)
        .eq('status', 'completed')
        .in('routine_id', routineIds)
        .order('date', { ascending: false });

      // Create a map of routine_id to best_streak data
      const bestStreakMap = {};
      if (stats) {
        stats.forEach(stat => {
          bestStreakMap[stat.routine_id] = {
            bestStreak: stat.best_streak || 0,
            startDate: stat.best_streak_start_date,
            endDate: stat.best_streak_end_date,
          };
        });
      }

      // Group instances by routine_id for current streak calculation
      const instancesByRoutine = {};
      (instances || []).forEach(instance => {
        if (!instancesByRoutine[instance.routine_id]) {
          instancesByRoutine[instance.routine_id] = [];
        }
        instancesByRoutine[instance.routine_id].push(instance.date);
      });

      // Helper function to calculate consecutive streak and date window from completion dates
      const calculateStreakWindow = (dates) => {
        if (!dates || dates.length === 0) {
          return { streak: 0, startDate: null, endDate: null };
        }

        // Sort dates descending (most recent first) and remove duplicates
        const uniqueDates = [...new Set(dates)].sort((a, b) => new Date(b) - new Date(a));
        
        if (uniqueDates.length === 0) {
          return { streak: 0, startDate: null, endDate: null };
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        const mostRecentDate = new Date(uniqueDates[0]);
        mostRecentDate.setHours(0, 0, 0, 0);
        
        // Check if most recent completion is today or yesterday (streak is still active)
        const daysSinceLast = Math.floor((today - mostRecentDate) / (1000 * 60 * 60 * 24));
        
        if (daysSinceLast > 1) {
          // Streak is broken - no current streak
          return { streak: 0, startDate: null, endDate: null };
        }

        // Count consecutive days going backwards from most recent
        let streak = 1;
        let streakEndDate = uniqueDates[0];
        let streakStartDate = uniqueDates[0];
        
        for (let i = 1; i < uniqueDates.length; i++) {
          const currentDate = new Date(uniqueDates[i - 1]);
          const prevDate = new Date(uniqueDates[i]);
          currentDate.setHours(0, 0, 0, 0);
          prevDate.setHours(0, 0, 0, 0);
          
          const dayDiff = Math.floor((currentDate - prevDate) / (1000 * 60 * 60 * 24));
          
          if (dayDiff === 1) {
            // Consecutive day
            streak++;
            streakStartDate = uniqueDates[i];
          } else {
            // Gap in dates - streak breaks here
            break;
          }
        }
        
        return { streak, startDate: streakStartDate, endDate: streakEndDate };
      };

      // Format the current streaks data with date windows
      const nameCounts = {};
      const formattedCurrent = (routines || []).map(routine => {
        let displayName = routine.name;
        
        // Track name occurrences
        if (nameCounts[routine.name]) {
          nameCounts[routine.name]++;
          displayName = `${routine.name} (${nameCounts[routine.name]})`;
        } else {
          nameCounts[routine.name] = 1;
        }

        // Calculate current streak date window from actual completion data
        const routineDates = instancesByRoutine[routine.id] || [];
        const { streak: calculatedStreak, startDate: streakStartDate, endDate: streakEndDate } = calculateStreakWindow(routineDates);
        
        // Use the calculated streak for accuracy, but fall back to stored value if no instances
        const actualStreak = routineDates.length > 0 ? calculatedStreak : (routine.routine_streak || 0);
        
        return {
          id: routine.id,
          name: displayName,
          streak: actualStreak,
          editCount: routine.edit_count || 0,
          lastResetDate: routine.last_streak_reset_at,
          streakStartDate,
          streakEndDate,
        };
      }).sort((a, b) => b.streak - a.streak); // Sort by streak value

      // Format the longest streaks data (use best_streak from stats, fall back to current streak)
      const nameCountsLongest = {};
      
      // Helper function to find the longest streak window from all historical dates
      const findLongestStreakWindow = (dates) => {
        if (!dates || dates.length === 0) {
          return { streak: 0, startDate: null, endDate: null };
        }

        // Sort dates ascending (oldest first) and remove duplicates
        const uniqueDates = [...new Set(dates)].sort((a, b) => new Date(a) - new Date(b));
        
        if (uniqueDates.length === 0) {
          return { streak: 0, startDate: null, endDate: null };
        }

        let longestStreak = 1;
        let longestStartDate = uniqueDates[0];
        let longestEndDate = uniqueDates[0];
        
        let currentStreak = 1;
        let currentStartDate = uniqueDates[0];
        
        for (let i = 1; i < uniqueDates.length; i++) {
          const prevDate = new Date(uniqueDates[i - 1]);
          const currentDate = new Date(uniqueDates[i]);
          prevDate.setHours(0, 0, 0, 0);
          currentDate.setHours(0, 0, 0, 0);
          
          const dayDiff = Math.floor((currentDate - prevDate) / (1000 * 60 * 60 * 24));
          
          if (dayDiff === 1) {
            // Consecutive day
            currentStreak++;
            
            if (currentStreak > longestStreak) {
              longestStreak = currentStreak;
              longestStartDate = currentStartDate;
              longestEndDate = uniqueDates[i];
            }
          } else if (dayDiff > 1) {
            // Gap - reset current streak
            currentStreak = 1;
            currentStartDate = uniqueDates[i];
          }
          // dayDiff === 0 means same day (duplicate), ignore
        }
        
        return { streak: longestStreak, startDate: longestStartDate, endDate: longestEndDate };
      };

      const formattedLongest = (routines || []).map(routine => {
        let displayName = routine.name;
        
        // Track name occurrences
        if (nameCountsLongest[routine.name]) {
          nameCountsLongest[routine.name]++;
          displayName = `${routine.name} (${nameCountsLongest[routine.name]})`;
        } else {
          nameCountsLongest[routine.name] = 1;
        }
        
        // Use best_streak from stats if available with dates
        const bestData = bestStreakMap[routine.id];
        let bestStreak = bestData?.bestStreak || 0;
        let streakStartDate = bestData?.startDate || null;
        let streakEndDate = bestData?.endDate || null;
        
        // If no dates stored in stats, calculate from actual completion data
        if (!streakStartDate || !streakEndDate) {
          const routineDates = instancesByRoutine[routine.id] || [];
          const calculated = findLongestStreakWindow(routineDates);
          
          // Use calculated if it's higher or if stats have no best_streak
          if (calculated.streak >= bestStreak) {
            bestStreak = calculated.streak;
            streakStartDate = calculated.startDate;
            streakEndDate = calculated.endDate;
          }
        }
        
        // Fall back to current streak if no best streak
        if (bestStreak === 0) {
          bestStreak = routine.routine_streak || 0;
        }
        
        return {
          id: routine.id,
          name: displayName,
          streak: bestStreak,
          streakStartDate,
          streakEndDate,
        };
      }).sort((a, b) => b.streak - a.streak); // Sort by longest streak

      // Filter current streaks to only show routines with active streaks (streak > 0)
      // This excludes inactive routines and shows only those currently on a streak
      const activeCurrentStreaks = formattedCurrent.filter(r => r.streak > 0);
      
      // Filter longest streaks to only show routines that have had a streak at some point
      const activeLongestStreaks = formattedLongest.filter(r => r.streak > 0);

      // Limit to top 10 routines each
      setCurrentStreaks(activeCurrentStreaks.slice(0, 10));
      setLongestStreaks(activeLongestStreaks.slice(0, 10));
    } catch (error) {
      console.error('Error loading routine streaks:', error);
    } finally {
      setLoading(false);
    }
  };

  const getStreakIcon = (streak) => {
    if (streak === 0) {
      return 'minus-circle'; // No streak
    } else if (streak < 7) {
      return 'fire-alt'; // Small streak
    } else if (streak < 30) {
      return 'fire-alt'; // Medium streak (double)
    } else {
      return 'fire-alt'; // Long streak (triple)
    }
  };

  const getStreakIconCount = (streak) => {
    if (streak === 0) {
      return 1;
    } else if (streak < 7) {
      return 1;
    } else if (streak < 30) {
      return 2;
    } else {
      return 3;
    }
  };

  const getStreakColor = (streak) => {
    if (streak === 0) return '#666';
    if (streak < 7) return '#ff9944';
    if (streak < 30) return '#ff6644';
    return '#ff0000';
  };

  const formatDateWindow = (startDate, endDate) => {
    if (!startDate && !endDate) return null;
    
    const formatDate = (dateStr) => {
      if (!dateStr) return '';
      const date = new Date(dateStr);
      return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    };
    
    if (startDate === endDate || !endDate) {
      return formatDate(startDate);
    }
    
    return `${formatDate(startDate)} - ${formatDate(endDate)}`;
  };

  const renderStreakItem = ({ item }) => {
    const streakColor = getStreakColor(item.streak);
    const streakIconName = getStreakIcon(item.streak);
    const streakIconCount = getStreakIconCount(item.streak);
    const dateWindow = formatDateWindow(item.streakStartDate, item.streakEndDate);

    return (
      <View style={styles.streakRow}>
        <View style={styles.streakLeft}>
          <View style={styles.streakIconContainer}>
            {[...Array(streakIconCount)].map((_, idx) => (
              <FontAwesome5 
                key={idx} 
                name={streakIconName} 
                size={16} 
                color={streakColor}
                solid
              />
            ))}
          </View>
          <View style={styles.routineInfo}>
            <Text style={[styles.routineName, { color: accentColor }]} numberOfLines={1}>
              {item.name}
            </Text>
            {dateWindow && item.streak > 0 && (
              <Text style={[styles.dateWindow, { color: theme.textSecondary }]}>
                {dateWindow}
              </Text>
            )}
          </View>
        </View>
        <View style={styles.streakRight}>
          <Text style={[styles.streakNumber, { color: streakColor }]}>
            {item.streak}
          </Text>
          <Text style={[styles.streakLabel, { color: theme.textSecondary }]}>day{item.streak !== 1 ? 's' : ''}</Text>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={[styles.card, { borderColor: accentColor }]}>
        <ActivityIndicator size="large" color={accentColor} />
      </View>
    );
  }

  return (
    <>
      {/* CURRENT ROUTINE STREAKS */}
      <View style={[styles.card, { 
        borderColor: accentColor, 
        backgroundColor: theme.cardBg,
      }]}>
        <TouchableOpacity 
          onPress={() => toggleSection('current')} 
          style={styles.collapsibleHeader}
          activeOpacity={0.7}
        >
          <View style={styles.titleRow}>
            <FontAwesome5 name="fire-alt" size={14} color={accentColor} style={{ marginRight: 8 }} />
            <Text style={[styles.title, { color: accentColor }]}>
              CURRENT ROUTINE STREAKS
            </Text>
          </View>
          <Ionicons 
            name={currentStreaksExpanded ? "chevron-up" : "chevron-down"} 
            size={20} 
            color={accentColor} 
          />
        </TouchableOpacity>

        {currentStreaksExpanded && (
          <>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
              Your active streaks right now
            </Text>

            {currentStreaks.length > 0 ? (
              <FlatList
                data={currentStreaks}
                keyExtractor={item => `current-${item.id}`}
                renderItem={renderStreakItem}
                scrollEnabled={false}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
              />
            ) : (
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                Complete routines to start building streaks!
              </Text>
            )}
          </>
        )}
      </View>

      {/* LONGEST ROUTINE STREAKS */}
      <View style={[styles.card, { 
        borderColor: accentColor, 
        backgroundColor: theme.cardBg,
      }]}>
        <TouchableOpacity 
          onPress={() => toggleSection('longest')} 
          style={styles.collapsibleHeader}
          activeOpacity={0.7}
        >
          <View style={styles.titleRow}>
            <Ionicons name="trophy" size={14} color={accentColor} style={{ marginRight: 8 }} />
            <Text style={[styles.title, { color: accentColor }]}>
              LONGEST ROUTINE STREAKS
            </Text>
          </View>
          <Ionicons 
            name={longestStreaksExpanded ? "chevron-up" : "chevron-down"} 
            size={20} 
            color={accentColor} 
          />
        </TouchableOpacity>

        {longestStreaksExpanded && (
          <>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
              Your best streaks ever achieved
            </Text>

            {longestStreaks.length > 0 ? (
              <FlatList
                data={longestStreaks}
                keyExtractor={item => `longest-${item.id}`}
                renderItem={renderStreakItem}
                scrollEnabled={false}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
              />
            ) : (
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                Complete routines to set your records!
              </Text>
            )}
          </>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  // ============================================
  // STANDARDIZED CARD STYLES - Match EnhancedRoutineStatsCard
  // ============================================
  
  card: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 0,
    borderWidth: 1.5,
  },
  collapsibleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 24,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 0,
  },
  title: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
    lineHeight: 16,
  },
  subtitle: {
    fontSize: 11,
    color: '#999',
    fontFamily: FONT.REGULAR,
    marginTop: 8,
    marginBottom: 16,
    lineHeight: 14,
  },
  streakRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  streakLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  streakIconContainer: {
    flexDirection: 'row',
    gap: -4,
    alignItems: 'center',
  },
  streakEmoji: {
    fontSize: 20,
  },
  routineInfo: {
    flex: 1,
  },
  routineName: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
  },
  dateWindow: {
    fontSize: 10,
    fontFamily: FONT.REGULAR,
    marginTop: 2,
  },
  streakRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  streakNumber: {
    fontSize: 18,
    fontFamily: FONT.BOLD,
    minWidth: 28,
    textAlign: 'right',
  },
  streakLabel: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    color: '#999',
    marginLeft: 4,
  },
  editBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 8,
  },
  editBadgeText: {
    fontSize: 10,
    fontFamily: FONT.BOLD,
  },
  separator: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  emptyText: {
    fontSize: 12,
    color: '#999',
    fontFamily: FONT.REGULAR,
    textAlign: 'center',
    marginVertical: 20,
  },
  legend: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  legendTitle: {
    fontSize: 11,
    fontFamily: FONT.BOLD,
    color: '#ccc',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  legendItem: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    marginBottom: 6,
    color: '#aaa',
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendText: {
    color: '#888',
  },
});
