// EnhancedRoutineStatsCard.js
// Comprehensive routine statistics with all advanced metrics
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Dimensions, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../../Superbase/supabaseClient';
import { fonts } from '../../../../utils/fonts';
import RoutineStreaksCard from '../../Stats/RoutineStreaksCard';
import { useUser } from '../../../UserContext';
import { markStatsResetToday } from '../services/RoutineInteractionService';
import * as Haptics from '../../../../utils/haptics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Days of week starting with Monday
const DAYS_OF_WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// Using Orbitron font families to match OnboardingScreen
const FONT = {
  TITLE: fonts.orbitronBold,
  BUTTON: fonts.orbitronBold,
  REGULAR: fonts.orbitronRegular,
  BLACK: fonts.orbitronBlack,
  BOLD: fonts.orbitronBold,
};

export default function EnhancedRoutineStatsCard({ 
  userId, 
  currentBackground,
  showAllRoutines = true, // If false, show specific routineId
  routineId = null,
}) {
  const { profile } = useUser();
  const isPremium = profile?.is_premium || profile?.premium_type;
  
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState(null); // null = all days
  const [breakdownExpanded, setBreakdownExpanded] = useState(false);
  const [avgTimesExpanded, setAvgTimesExpanded] = useState(false);
  const [avgRoutineTimes, setAvgRoutineTimes] = useState([]);
  const [visibilitySettings, setVisibilitySettings] = useState({});
  const [refreshKey, setRefreshKey] = useState(0); // Used to force refresh child components
  const [hasUsedFreeReset, setHasUsedFreeReset] = useState(false);
  const accentColor = currentBackground?.accentColor || '#00d9ff';
  
  // Reset collapsed state when navigating away from the screen
  useFocusEffect(
    useCallback(() => {
      // When screen comes into focus, reload visibility settings and reset status
      loadVisibilitySettings();
      checkResetStatus();
      return () => {
        // When screen loses focus (navigating away), collapse all sections
        setBreakdownExpanded(false);
        setAvgTimesExpanded(false);
        setSelectedDay(null);
      };
    }, [])
  );

  // Check if user has already used their free reset
  const checkResetStatus = async () => {
    try {
      const hasUsed = await AsyncStorage.getItem('routine_stats_free_reset_used');
      setHasUsedFreeReset(hasUsed === 'true');
    } catch (error) {
      console.error('Error checking reset status:', error);
    }
  };

  // Load visibility settings from AsyncStorage
  const loadVisibilitySettings = async () => {
    try {
      const settings = await AsyncStorage.getItem('routine_visibility_settings');
      if (settings) {
        setVisibilitySettings(JSON.parse(settings));
      }
    } catch (error) {
      console.error('Error loading routine visibility settings:', error);
    }
  };
  
  // Detect if we're on a light theme
  const isLightTheme = currentBackground?.id === 'pastel' || currentBackground?.id === 'minimalWhite';
  
  // Extract theme from currentBackground with fallback defaults
  const theme = currentBackground?.theme || {
    cardBg: 'rgba(0, 0, 0, 0.6)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    cardShadow: '#000',
    textPrimary: '#ffffff',
    textSecondary: '#888888',
  };

  useEffect(() => {
    if (userId) {
      loadVisibilitySettings().then(() => loadEnhancedStats());
      checkResetStatus();
    }
  }, [userId, routineId]);

  const loadEnhancedStats = async () => {
    try {
      setLoading(true);
      
      // Load current visibility settings
      let currentVisibility = visibilitySettings;
      try {
        const settings = await AsyncStorage.getItem('routine_visibility_settings');
        if (settings) {
          currentVisibility = JSON.parse(settings);
          setVisibilitySettings(currentVisibility);
        }
      } catch (e) {
        console.warn('Could not load visibility settings:', e);
      }
      
      // Get all routines for this user
      const { data: allRoutines, error: routinesError } = await supabase
        .from('routines')
        .select('id, name, created_at, stats_start_date, active_days, start_time, end_time')
        .eq('user_id', userId)
        .eq('is_active', true)
        .neq('type', 'distraction');
      
      if (routinesError) throw routinesError;

      // Filter out hidden routines based on visibility settings
      // Default to visible (true) if not set in settings
      const routines = (allRoutines || []).filter(routine => 
        currentVisibility[routine.id] !== false
      );

      // Get routine_instances - PRIMARY SOURCE OF TRUTH for completion stats
      const routineIds = routines.map(r => r.id);
      
      if (routineIds.length === 0) {
        // No visible routines, set empty stats
        setStats({
          consistencyScore: 0,
          totalCompleted: 0,
          totalScheduled: 0,
          totalMissed: 0,
          onTimeCount: 0,
          lateCount: 0,
          onTimePercentage: 0,
          latePercentage: 0,
          missedPercentage: 0,
          routineStats: [],
          mostMissed: [],
        });
        return;
      }
      
      const { data: instances, error: instancesError } = await supabase
        .from('routine_instances')
        .select('routine_id, date, completed_at, status, late')
        .eq('user_id', userId)
        .eq('status', 'completed')
        .in('routine_id', routineIds)
        .order('date', { ascending: true });

      if (instancesError) throw instancesError;


      // Calculate comprehensive stats from single source
      const calculatedStats = calculateComprehensiveStats(routines, instances || []);
      setStats(calculatedStats);
      
      // Load average routine times
      await loadAverageRoutineTimes(routines);
    } catch (error) {
      console.error('Error loading enhanced stats:', error);
    } finally {
      setLoading(false);
    }
  };

  // Load average completion times for routines
  const loadAverageRoutineTimes = async (routines) => {
    try {
      // Get timer results for all routines
      const { data: timerResults, error: timerError } = await supabase
        .from('routine_timer_results')
        .select('routine_id, total_elapsed_seconds, was_completed')
        .eq('user_id', userId)
        .eq('was_completed', true);

      if (timerError) {
        console.error('Error loading timer results:', timerError);
        return;
      }

      if (!timerResults || timerResults.length === 0) {
        setAvgRoutineTimes([]);
        return;
      }

      // Group by routine and calculate averages
      const routineTimesMap = {};
      
      timerResults.forEach(result => {
        if (!routineTimesMap[result.routine_id]) {
          routineTimesMap[result.routine_id] = {
            totalSeconds: 0,
            count: 0,
            times: [],
          };
        }
        routineTimesMap[result.routine_id].totalSeconds += result.total_elapsed_seconds;
        routineTimesMap[result.routine_id].count++;
        routineTimesMap[result.routine_id].times.push(result.total_elapsed_seconds);
      });

      // Create sorted array with routine names
      const avgTimes = Object.entries(routineTimesMap)
        .map(([routineId, data]) => {
          const routine = routines.find(r => r.id === routineId);
          const avgSeconds = Math.round(data.totalSeconds / data.count);
          const minSeconds = Math.min(...data.times);
          const maxSeconds = Math.max(...data.times);
          
          return {
            routineId,
            name: routine?.name || 'Unknown Routine',
            avgSeconds,
            minSeconds,
            maxSeconds,
            completionCount: data.count,
          };
        })
        .filter(item => item.name !== 'Unknown Routine') // Only show active routines
        .sort((a, b) => b.avgSeconds - a.avgSeconds) // Sort by longest first
        .slice(0, 10); // Top 10

      setAvgRoutineTimes(avgTimes);
    } catch (error) {
      console.error('Error calculating average routine times:', error);
    }
  };

  // Format seconds to readable time string
  const formatTime = (seconds) => {
    if (seconds < 60) {
      return `${seconds}s`;
    } else if (seconds < 3600) {
      const mins = Math.floor(seconds / 60);
      const secs = seconds % 60;
      return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
    } else {
      const hours = Math.floor(seconds / 3600);
      const mins = Math.floor((seconds % 3600) / 60);
      return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
    }
  };

  // Reset all routine stats
  const handleResetStats = () => {
    // Check if user can reset
    const canReset = isPremium || !hasUsedFreeReset;
    
    if (!canReset) {
      Alert.alert(
        '🔒 Reset Limit Reached',
        'You\'ve already used your free reset.\n\nUpgrade to Premium for unlimited resets and many more features!',
        [
          { text: 'Maybe Later', style: 'cancel' },
          { 
            text: 'Get Premium', 
            onPress: () => {
              // Navigate to premium/settings screen
              // This would need navigation prop passed in or use navigation hook
            }
          }
        ]
      );
      return;
    }
    
    // Show different warning for free vs premium users
    const warningMessage = isPremium 
      ? 'Are you sure you want to reset all routine statistics? This will delete all completion history and cannot be undone.'
      : '⚠️ WARNING: This is your ONE free reset!\n\nAfter this, you\'ll need Premium for additional resets.\n\nAre you sure you want to reset all routine statistics? This cannot be undone.';
    
    const alertTitle = isPremium ? 'Reset Routine Stats' : '⚠️ One-Time Free Reset';
    
    Alert.alert(
      alertTitle,
      warningMessage,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isPremium ? 'Reset' : 'Use My Free Reset',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              console.log('🔄 [RESET] Starting routine stats reset for user:', userId);
              
              // Clear stats immediately to update UI
              setStats(null);
              
              // 1. Delete all routine_instances for this user
              console.log('🔄 [RESET] Deleting routine_instances...');
              const { data: deletedInstances, error: instancesError, count: instancesCount } = await supabase
                .from('routine_instances')
                .delete()
                .eq('user_id', userId)
                .select();
              
              if (instancesError) {
                console.error('❌ [RESET] Error deleting routine_instances:', instancesError);
                // Check if it's a permissions error
                if (instancesError.code === '42501') {
                  Alert.alert(
                    'Permission Error', 
                    'Unable to delete routine data. Please contact support if this persists.'
                  );
                  return;
                }
                throw instancesError;
              }
              console.log(`✅ [RESET] Deleted ${deletedInstances?.length || 0} routine_instances records`);
              
              // 2. Delete all routine_stats for this user
              console.log('🔄 [RESET] Deleting routine_stats...');
              const { data: deletedStats, error: statsError } = await supabase
                .from('routine_stats')
                .delete()
                .eq('user_id', userId)
                .select();
              
              if (statsError) {
                console.error('⚠️ [RESET] Error deleting routine_stats:', statsError);
                // Don't throw - this table might not exist
              } else {
                console.log(`✅ [RESET] Deleted ${deletedStats?.length || 0} routine_stats records`);
              }
              
              // 3. Delete routine-related activity_log entries
              console.log('🔄 [RESET] Deleting activity_log routine entries...');
              const { data: deletedActivity, error: activityError } = await supabase
                .from('activity_log')
                .delete()
                .eq('user_id', userId)
                .eq('activity_type_id', 'routine')
                .select();
              
              if (activityError) {
                console.error('⚠️ [RESET] Error deleting activity_log:', activityError);
                // Don't throw - might not have this data
              } else {
                console.log(`✅ [RESET] Deleted ${deletedActivity?.length || 0} activity_log records`);
              }
              
              // 4. Reset routine streaks in the routines table
              console.log('🔄 [RESET] Resetting routine_streak values...');
              const { error: routineStreakError } = await supabase
                .from('routines')
                .update({ routine_streak: 0 })
                .eq('user_id', userId);
              
              if (routineStreakError) {
                console.error('⚠️ [RESET] Error resetting routine streaks:', routineStreakError);
              } else {
                console.log('✅ [RESET] Reset routine_streak in routines table');
              }
              
              // 4b. Delete all routine_timer_results (average routine times)
              console.log('🔄 [RESET] Deleting routine_timer_results (average times)...');
              const { data: deletedTimerResults, error: timerResultsError } = await supabase
                .from('routine_timer_results')
                .delete()
                .eq('user_id', userId)
                .select();
              
              if (timerResultsError) {
                console.error('⚠️ [RESET] Error deleting routine_timer_results:', timerResultsError);
                // Don't throw - this table might not exist or be empty
              } else {
                console.log(`✅ [RESET] Deleted ${deletedTimerResults?.length || 0} routine_timer_results records`);
              }
              
              // 5. Reset routine created_at dates to today (to reset scheduled count)
              // Also set stats_start_date to today for more reliable tracking
              console.log('🔄 [RESET] Resetting routine stats_start_date and created_at dates...');
              const today = new Date().toISOString();
              const todayDateOnly = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format
              const { error: createdAtError } = await supabase
                .from('routines')
                .update({ 
                  created_at: today,
                  stats_start_date: todayDateOnly 
                })
                .eq('user_id', userId);
              
              if (createdAtError) {
                console.error('⚠️ [RESET] Error resetting created_at/stats_start_date dates:', createdAtError);
                // If stats_start_date column doesn't exist, try just updating created_at
                const { error: createdAtOnlyError } = await supabase
                  .from('routines')
                  .update({ created_at: today })
                  .eq('user_id', userId);
                  
                if (createdAtOnlyError) {
                  console.error('⚠️ [RESET] Error resetting created_at only:', createdAtOnlyError);
                } else {
                  console.log('✅ [RESET] Reset created_at dates to today (stats_start_date column may not exist)');
                }
              } else {
                console.log('✅ [RESET] Reset stats_start_date and created_at dates to today');
              }
              
              // 6. Clear visibility settings from AsyncStorage
              console.log('🔄 [RESET] Clearing visibility settings...');
              try {
                await AsyncStorage.removeItem('routine_visibility_settings');
                setVisibilitySettings({});
                console.log('✅ [RESET] Cleared visibility settings');
              } catch (e) {
                console.warn('⚠️ [RESET] Could not clear visibility settings:', e);
              }
              
              // 7. Mark free reset as used (only for non-premium users)
              if (!isPremium) {
                console.log('🔄 [RESET] Marking free reset as used...');
                try {
                  await AsyncStorage.setItem('routine_stats_free_reset_used', 'true');
                  setHasUsedFreeReset(true);
                  console.log('✅ [RESET] Free reset marked as used');
                } catch (e) {
                  console.warn('⚠️ [RESET] Could not save free reset status:', e);
                }
              }
              
              // 8. Block XP earning for rest of the day
              console.log('🔄 [RESET] Blocking XP earning for today...');
              try {
                await markStatsResetToday(userId);
                console.log('✅ [RESET] XP blocked for today');
              } catch (e) {
                console.warn('⚠️ [RESET] Could not block XP:', e);
              }
              
              // Force refresh of child components first
              setRefreshKey(prev => prev + 1);
              
              // Clear average routine times state
              setAvgRoutineTimes([]);
              
              // Reload stats from fresh database state
              await loadEnhancedStats();
              
              console.log('✅ [RESET] Routine stats reset complete!');
              Alert.alert('Success', 'Your routine stats have been reset. Your scheduled count now starts fresh from today!');
            } catch (error) {
              console.error('❌ [RESET] Error resetting stats:', error);
              Alert.alert('Error', `Failed to reset stats: ${error.message || 'Unknown error'}`);
            } finally {
              setLoading(false);
            }
          }
        }
      ]
    );
  };

  const calculateComprehensiveStats = (routines, instances) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // Overall metrics
    let totalCompleted = 0;
    let totalScheduled = 0;
    let onTimeCount = 0;
    let lateCount = 0;
    
    // Per-routine tracking
    const routineStats = {};
    
    // Initialize routine stats
    routines.forEach(routine => {
      routineStats[routine.id] = {
        name: routine.name,
        completions: [],
        currentStreak: 0,
        bestStreak: 0,
        totalCompleted: 0,
        totalScheduled: 0,
        missedDays: 0,
        lateCount: 0,
        activeDays: routine.active_days || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
        startTime: routine.start_time || '23:59', // Add start_time for sorting
      };
    });

    // Process completions from routine_instances (SINGLE SOURCE OF TRUTH)
    instances.forEach(instance => {
      const routineId = instance.routine_id;
      if (!routineStats[routineId]) return;
      
      const routine = routines.find(r => r.id === routineId);
      
      // Use the late flag from routine_instances (most reliable)
      // The late flag is set when the routine is completed
      let isOnTime = false;
      let isLate = false;
      
      if (instance.late !== null && instance.late !== undefined) {
        // Use the late flag from the instance (primary source)
        isLate = instance.late;
        isOnTime = !isLate;
      } else if (instance.completed_at && instance.date && routine?.end_time) {
        // Fallback: Calculate based on completion time vs end_time
        const completedDate = new Date(instance.completed_at);
        const scheduledDate = new Date(instance.date);
        
        // Check if completed on the same day
        completedDate.setHours(0, 0, 0, 0);
        scheduledDate.setHours(0, 0, 0, 0);
        
        if (completedDate.getTime() === scheduledDate.getTime()) {
          // Completed on same day - check time against end_time
          const completedTime = new Date(instance.completed_at);
          const completedHours = completedTime.getHours();
          const completedMinutes = completedTime.getMinutes();
          const completedTotalMinutes = completedHours * 60 + completedMinutes;
          
          // Parse end_time (format: "HH:MM")
          const [endHours, endMinutes] = routine.end_time.split(':').map(Number);
          const endTotalMinutes = endHours * 60 + endMinutes;
          
          // If completed before or at end time, it's on-time
          isOnTime = completedTotalMinutes <= endTotalMinutes;
          isLate = !isOnTime;
        } else if (completedDate.getTime() > scheduledDate.getTime()) {
          // Completed on a later day - definitely late
          isLate = true;
          isOnTime = false;
        } else {
          // Completed before scheduled date (early) - count as on-time
          isOnTime = true;
          isLate = false;
        }
      } else {
        // No timing info available - count as on-time by default
        isOnTime = true;
        isLate = false;
      }
      
      // Count statistics
      if (isOnTime) {
        onTimeCount++;
      } else if (isLate) {
        lateCount++;
        routineStats[routineId].lateCount++;
      }
      
      routineStats[routineId].completions.push({
        date: instance.date,
        time: instance.completed_at,
        onTime: isOnTime,
        late: isLate,
      });
      routineStats[routineId].totalCompleted++;
      totalCompleted++;
    });


    // Calculate scheduled days and streaks for each routine
    routines.forEach(routine => {
      const stats = routineStats[routine.id];
      
      // Use stats_start_date if available, otherwise fall back to created_at
      const startDateStr = routine.stats_start_date || routine.created_at;
      const createdDate = new Date(startDateStr);
      createdDate.setHours(0, 0, 0, 0);
      
      const activeDays = routine.active_days || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
      const dayMap = {
        'sunday': 0, 'monday': 1, 'tuesday': 2, 'wednesday': 3,
        'thursday': 4, 'friday': 5, 'saturday': 6
      };
      
      // Count scheduled days from creation to today
      let scheduledDays = 0;
      const currentDate = new Date(createdDate);
      
      // Check if routine was created/reset today
      const todayStr = today.toISOString().split('T')[0];
      const createdStr = createdDate.toISOString().split('T')[0];
      const isCreatedToday = createdStr === todayStr;
      
      // If routine was created/reset today AND has no completions, show 0/0
      // This ensures a fresh start after reset
      if (isCreatedToday && stats.totalCompleted === 0) {
        scheduledDays = 0;
      } else {
        // Normal calculation: count scheduled days from creation to today
        while (currentDate <= today) {
          const dayName = currentDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
          if (activeDays.includes(dayName)) {
            scheduledDays++;
          }
          currentDate.setDate(currentDate.getDate() + 1);
        }
      }
      
      stats.totalScheduled = scheduledDays;
      totalScheduled += scheduledDays;
      stats.missedDays = scheduledDays - stats.totalCompleted;
      
      // Calculate streaks
      const completionDates = stats.completions.map(c => c.date).sort();
      let currentStreak = 0;
      let bestStreak = 0;
      let tempStreak = 0;
      
      // Get all scheduled dates for this routine
      const scheduledDates = [];
      const tempDate = new Date(createdDate);
      while (tempDate <= today) {
        const dayName = tempDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
        if (activeDays.includes(dayName)) {
          scheduledDates.push(tempDate.toISOString().split('T')[0]);
        }
        tempDate.setDate(tempDate.getDate() + 1);
      }
      
      // Calculate streak by checking consecutive scheduled days
      let lastScheduledDate = null;
      scheduledDates.forEach(dateStr => {
        if (completionDates.includes(dateStr)) {
          tempStreak++;
          bestStreak = Math.max(bestStreak, tempStreak);
        } else {
          tempStreak = 0;
        }
        lastScheduledDate = dateStr;
      });
      
      // Current streak is only valid if the last scheduled date was completed
      if (lastScheduledDate && completionDates.includes(lastScheduledDate)) {
        currentStreak = tempStreak;
      }
      
      stats.currentStreak = currentStreak;
      stats.bestStreak = bestStreak;
    });

    // Find most missed routines (Top 10)
    const sortedByMissed = Object.values(routineStats)
      .filter(r => r.missedDays > 0)
      .sort((a, b) => b.missedDays - a.missedDays)
      .slice(0, 10);

    // Find most late routines (Top 10)
    const sortedByLate = Object.values(routineStats)
      .filter(r => r.lateCount > 0)
      .sort((a, b) => b.lateCount - a.lateCount)
      .slice(0, 10);

    // Calculate overall consistency score
    const consistencyScore = totalScheduled > 0 
      ? Math.round((totalCompleted / totalScheduled) * 100) 
      : 0;
    
    // Calculate missed routines separately from late
    const totalMissed = totalScheduled - totalCompleted;
    
    // Calculate percentages based on total scheduled routines
    const onTimePercentage = totalScheduled > 0
      ? Math.round((onTimeCount / totalScheduled) * 100)
      : 0;
    
    const latePercentage = totalScheduled > 0
      ? Math.round((lateCount / totalScheduled) * 100)
      : 0;
    
    const missedPercentage = totalScheduled > 0
      ? Math.round((totalMissed / totalScheduled) * 100)
      : 0;

    return {
      consistencyScore,
      totalCompleted,
      totalScheduled,
      totalMissed,
      onTimeCount,
      lateCount,
      onTimePercentage,
      latePercentage,
      missedPercentage,
      routineStats: Object.values(routineStats),
      mostMissed: sortedByMissed,
      mostLate: sortedByLate,
    };
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={accentColor} />
        <Text style={[styles.loadingText, { color: accentColor }]}>
          Analyzing your routine performance...
        </Text>
      </View>
    );
  }

  if (!stats) {
    return (
      <View style={[styles.noDataContainer, { borderColor: accentColor + '40' }]}>
        <FontAwesome5 name="chart-bar" size={48} color={accentColor + '40'} />
        <Text style={[styles.noDataText, { color: accentColor }]}>
          No routine data available
        </Text>
      </View>
    );
  }

  // Helper to get consistency badge
  const getConsistencyBadge = (score) => {
    if (score >= 90) return { icon: '', color: '#ffffff', label: 'AMAZING' };
    if (score >= 80) return { icon: '', color: '#ffffff', label: 'GREAT' };
    if (score >= 70) return { icon: '', color: '#ffffff', label: 'GOOD' };
    if (score >= 50) return { icon: '', color: '#ffffff', label: 'PROGRESSING' };
    return { icon: '', color: '#ffffff', label: 'GETTING STARTED' };
  };

  const badge = getConsistencyBadge(stats.consistencyScore);
  
  // Determine color based on score: green if >= 50%, red if < 50%
  const scoreColor = stats.consistencyScore >= 50 ? '#00ff88' : '#ff4757';

  return (
    <View style={styles.container}>
      {/* OVERALL CONSISTENCY SCORE - Always visible, includes timing breakdown */}
      <View style={[styles.scoreCard, { 
        borderColor: isLightTheme ? 'rgba(0, 0, 0, 0.2)' : theme.cardBorder,
        backgroundColor: theme.cardBg,
      }]}>
        <View style={styles.scoreHeader}>
          <Text style={[styles.scoreLabel, { 
            color: theme.textPrimary,
            textShadowColor: isLightTheme ? 'transparent' : theme.textPrimary,
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: isLightTheme ? 0 : 8,
          }]}>
            OVERALL CONSISTENCY
          </Text>
        </View>
        <View style={styles.scoreContent}>
          <Text style={[styles.scoreValue, { 
            color: scoreColor,
            textShadowColor: isLightTheme ? 'transparent' : scoreColor,
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: isLightTheme ? 0 : 15,
          }]}>
            {stats.consistencyScore}%
          </Text>
        </View>
        <Text style={[styles.scoreBadge, { 
          color: theme.textPrimary,
          textShadowColor: isLightTheme ? 'transparent' : theme.textPrimary,
          textShadowOffset: { width: 0, height: 0 },
          textShadowRadius: isLightTheme ? 0 : 8,
        }]}>
          {badge.label}
        </Text>
        <View style={styles.scoreDetails}>
          <Text style={[styles.scoreDetailText, { 
            color: theme.textPrimary,
            textShadowColor: isLightTheme ? 'transparent' : theme.textPrimary,
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: isLightTheme ? 0 : 5,
          }]}>
            {stats.totalCompleted} completed of {stats.totalScheduled} scheduled
          </Text>
        </View>

        {/* ON-TIME VS LATE VS MISSED - Integrated into consistency card */}
        <View style={styles.timingSection}>
          <View style={styles.timingSectionHeader}>
            <FontAwesome5 name="clock" size={10} color={theme.textSecondary} />
            <Text style={[styles.timingSectionTitle, { color: theme.textSecondary }]}>
              ON-TIME VS LATE VS MISSED
            </Text>
          </View>
          
          {/* Triple-section fill bar */}
          <View style={styles.dualBarContainer}>
            <View style={styles.tripleBarWrapper}>
              {/* On-Time (green) */}
              <View 
                style={[
                  styles.tripleBarSection, 
                  { 
                    width: `${stats.onTimePercentage}%`,
                    backgroundColor: '#00ff88',
                    shadowColor: isLightTheme ? 'transparent' : '#00ff88',
                    shadowOpacity: isLightTheme ? 0 : 0.4,
                    shadowRadius: isLightTheme ? 0 : 6,
                  }
                ]} 
              />
              {/* Late (yellow) */}
              <View 
                style={[
                  styles.tripleBarSection, 
                  { 
                    width: `${stats.latePercentage}%`,
                    backgroundColor: '#ffcc00',
                    shadowColor: isLightTheme ? 'transparent' : '#ffcc00',
                    shadowOpacity: isLightTheme ? 0 : 0.4,
                    shadowRadius: isLightTheme ? 0 : 6,
                  }
                ]} 
              />
              {/* Missed (red) */}
              <View 
                style={[
                  styles.tripleBarSection, 
                  { 
                    width: `${stats.missedPercentage}%`,
                    backgroundColor: '#ff4444',
                    shadowColor: isLightTheme ? 'transparent' : '#ff4444',
                    shadowOpacity: isLightTheme ? 0 : 0.4,
                    shadowRadius: isLightTheme ? 0 : 6,
                  }
                ]} 
              />
            </View>
          </View>
          
          {/* Labels below the bar */}
          <View style={styles.tripleBarLabels}>
            <View style={styles.tripleBarLabel}>
              <FontAwesome5 name="check-circle" size={10} color="#00ff88" />
              <Text style={[styles.barLabelTextSmall, { color: '#00ff88' }]}>On-Time</Text>
              <Text style={[styles.barPercentage, { 
                color: '#00ff88',
                textShadowColor: isLightTheme ? 'transparent' : '#00ff88',
                textShadowOffset: { width: 0, height: 0 },
                textShadowRadius: isLightTheme ? 0 : 3,
              }]}>
                {stats.onTimePercentage}%
              </Text>
            </View>
            <View style={styles.tripleBarLabel}>
              <FontAwesome5 name="clock" size={10} color="#ffcc00" />
              <Text style={[styles.barLabelTextSmall, { color: '#ffcc00' }]}>Late</Text>
              <Text style={[styles.barPercentage, { 
                color: '#ffcc00',
                textShadowColor: isLightTheme ? 'transparent' : '#ffcc00',
                textShadowOffset: { width: 0, height: 0 },
                textShadowRadius: isLightTheme ? 0 : 3,
              }]}>
                {stats.latePercentage}%
              </Text>
            </View>
            <View style={styles.tripleBarLabel}>
              <FontAwesome5 name="times-circle" size={10} color="#ff4444" />
              <Text style={[styles.barLabelTextSmall, { color: '#ff4444' }]}>Missed</Text>
              <Text style={[styles.barPercentage, { 
                color: '#ff4444',
                textShadowColor: isLightTheme ? 'transparent' : '#ff4444',
                textShadowOffset: { width: 0, height: 0 },
                textShadowRadius: isLightTheme ? 0 : 3,
              }]}>
                {stats.missedPercentage}%
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* ROUTINE COMPLETION BREAKDOWN */}
      <View style={[styles.card, { 
        borderColor: accentColor,
        backgroundColor: theme.cardBg,
      }]}>
        <TouchableOpacity 
          onPress={() => {
            Haptics.selectionAsync();
            setBreakdownExpanded(!breakdownExpanded);
          }}
          style={styles.collapsibleHeader}
          activeOpacity={0.7}
        >
          <View style={styles.titleRow}>
            <FontAwesome5 name="tasks" size={14} color={accentColor} style={{ marginRight: 8 }} />
            <Text style={[styles.cardTitle, { color: accentColor }]}>
              COMPLETION BREAKDOWN
            </Text>
          </View>
          <FontAwesome5 
            name={breakdownExpanded ? 'chevron-up' : 'chevron-down'} 
            size={16} 
            color={accentColor} 
          />
        </TouchableOpacity>
          
        {breakdownExpanded && (
          <>
            <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]}>
              Your completion rates by routine
            </Text>
            
            {/* Day Filter Pills */}
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false} 
              style={styles.dayFilterContainer}
              contentContainerStyle={styles.dayFilterContent}
            >
              <TouchableOpacity
                style={[
                  styles.dayFilterPill,
                  selectedDay === null && styles.dayFilterPillActive,
                  { borderColor: isLightTheme ? 'rgba(0, 0, 0, 0.3)' : accentColor }
                ]}
                onPress={(e) => { e.stopPropagation(); setSelectedDay(null); }}
              >
                <Text style={[
                  styles.dayFilterText,
                  { color: selectedDay === null ? '#000' : theme.textPrimary }
                ]}>All</Text>
              </TouchableOpacity>
              {DAYS_OF_WEEK.map((day, index) => (
                <TouchableOpacity
                  key={day}
                  style={[
                    styles.dayFilterPill,
                    selectedDay === day && styles.dayFilterPillActive,
                    { borderColor: isLightTheme ? 'rgba(0, 0, 0, 0.3)' : accentColor }
                  ]}
                  onPress={(e) => { e.stopPropagation(); setSelectedDay(day); }}
                >
                  <Text style={[
                    styles.dayFilterText,
                    { color: selectedDay === day ? '#000' : theme.textPrimary }
                  ]}>{DAY_LABELS[index]}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            
            {stats.routineStats && stats.routineStats.length > 0 ? (
              <View style={styles.routineBreakdownList}>
                {[...stats.routineStats]
                  .sort((a, b) => {
                    // Sort by start_time (e.g., "06:00", "09:30", "14:00")
                    const timeA = a.startTime || '23:59';
                    const timeB = b.startTime || '23:59';
                    return timeA.localeCompare(timeB);
                  })
                  .filter(routine => {
                    if (selectedDay === null) return true;
                    // Filter by routines active on selected day
                    const activeDays = routine.activeDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
                    return activeDays.includes(selectedDay);
                  })
                  .map((routine, index, filteredArray) => {
                    const completionRate = routine.totalScheduled > 0 
                      ? Math.round((routine.totalCompleted / routine.totalScheduled) * 100) 
                      : 0;
                    const rateColor = completionRate >= 80 ? '#00ff88' : completionRate >= 50 ? '#ffaa00' : '#ff4757';
                    const rateIcon = completionRate >= 80 ? 'check-circle' : completionRate >= 50 ? 'minus-circle' : 'times-circle';
                    
                    return (
                      <View key={index}>
                        <View style={styles.streakRow}>
                          <View style={styles.streakLeft}>
                            <View style={styles.streakIconContainer}>
                              <FontAwesome5 
                                name={rateIcon} 
                                size={16} 
                                color={rateColor}
                                solid
                              />
                            </View>
                            <View style={styles.routineInfo}>
                              <Text style={[styles.routineName, { color: accentColor }]} numberOfLines={1}>
                                {routine.name}
                              </Text>
                              <Text style={[styles.dateWindow, { color: theme.textSecondary }]}>
                                {routine.totalCompleted}/{routine.totalScheduled} completed
                              </Text>
                            </View>
                          </View>
                          <View style={styles.streakRight}>
                            <Text style={[styles.streakNumber, { color: rateColor }]}>
                              {completionRate}
                            </Text>
                            <Text style={[styles.streakLabel, { color: theme.textSecondary }]}>%</Text>
                          </View>
                        </View>
                        {index < filteredArray.length - 1 && (
                          <View style={styles.separator} />
                        )}
                      </View>
                    );
                  })}
                {[...stats.routineStats]
                  .sort((a, b) => {
                    const timeA = a.startTime || '23:59';
                    const timeB = b.startTime || '23:59';
                    return timeA.localeCompare(timeB);
                  })
                  .filter(routine => {
                  if (selectedDay === null) return true;
                  const activeDays = routine.activeDays || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
                  return activeDays.includes(selectedDay);
                }).length === 0 && (
                  <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                    No routines on {selectedDay ? DAY_LABELS[DAYS_OF_WEEK.indexOf(selectedDay)] : 'this day'}
                  </Text>
                )}
              </View>
            ) : (
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                No active routines
              </Text>
            )}
          </>
        )}
      </View>

      {/* TOP 10 AVERAGE ROUTINE TIMES */}
      <View style={[styles.card, { 
        borderColor: accentColor,
        backgroundColor: theme.cardBg,
      }]}>
        <TouchableOpacity 
          onPress={() => {
            Haptics.selectionAsync();
            setAvgTimesExpanded(!avgTimesExpanded);
          }}
          style={styles.collapsibleHeader}
          activeOpacity={0.7}
        >
          <View style={styles.titleRow}>
            <FontAwesome5 name="stopwatch" size={14} color={accentColor} style={{ marginRight: 8 }} />
            <Text style={[styles.cardTitle, { color: accentColor }]}>
              AVG ROUTINE TIMES
            </Text>
          </View>
          <FontAwesome5 
            name={avgTimesExpanded ? 'chevron-up' : 'chevron-down'} 
            size={16} 
            color={accentColor} 
          />
        </TouchableOpacity>
          
        {avgTimesExpanded && (
          <>
            <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]}>
              Top 10 routines by average completion time
            </Text>
            
            {avgRoutineTimes.length > 0 ? (
              <View style={styles.routineBreakdownList}>
                {avgRoutineTimes.map((routine, index) => {
                  // Color based on time - longer = warmer color
                  const timeColor = routine.avgSeconds >= 1800 ? '#ff4444' : // 30+ min = red
                                   routine.avgSeconds >= 600 ? '#ffaa00' :  // 10-30 min = orange
                                   routine.avgSeconds >= 180 ? '#00d9ff' :  // 3-10 min = cyan
                                   '#00ff88'; // < 3 min = green
                  
                  return (
                    <View key={routine.routineId}>
                      <View style={styles.streakRow}>
                        <View style={styles.streakLeft}>
                          <View style={styles.rankBadge}>
                            <Text style={[styles.rankNumber, { color: accentColor }]}>
                              #{index + 1}
                            </Text>
                          </View>
                          <View style={styles.routineInfo}>
                            <Text style={[styles.routineName, { color: accentColor }]} numberOfLines={1}>
                              {routine.name}
                            </Text>
                            <Text style={[styles.dateWindow, { color: theme.textSecondary }]}>
                              {routine.completionCount} timed session{routine.completionCount !== 1 ? 's' : ''}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.timeRight}>
                          <Text style={[styles.avgTimeValue, { color: timeColor }]}>
                            {formatTime(routine.avgSeconds)}
                          </Text>
                          <Text style={[styles.timeRange, { color: theme.textSecondary }]}>
                            {formatTime(routine.minSeconds)} - {formatTime(routine.maxSeconds)}
                          </Text>
                        </View>
                      </View>
                      {index < avgRoutineTimes.length - 1 && (
                        <View style={styles.separator} />
                      )}
                    </View>
                  );
                })}
              </View>
            ) : (
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                Complete routines with the timer to see average times
              </Text>
            )}
          </>
        )}
      </View>

      {/* ROUTINE STREAKS */}
      <RoutineStreaksCard
        userId={userId}
        currentBackground={currentBackground}
        key={refreshKey}
      />

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16, // Consistent gap between all cards - matches RoutineStreaksCard internal gap
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  noDataContainer: {
    padding: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 16,
    borderStyle: 'dashed',
    gap: 12,
  },
  noDataText: {
    fontSize: 16,
    fontFamily: FONT.BOLD,
  },
  
  // ============================================
  // STANDARDIZED CARD STYLES - All cards use these
  // ============================================
  
  // Main consistency score card
  scoreCard: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  scoreLabel: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
  },
  scoreBadge: {
    fontSize: 12,
    fontFamily: FONT.BLACK,
    letterSpacing: 1,
  },
  scoreContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    marginBottom: 8,
  },
  scoreIcon: {
    fontSize: 56,
  },
  scoreValue: {
    fontSize: 56,
    fontFamily: FONT.BLACK,
    letterSpacing: -2,
  },
  scoreDetails: {
    marginTop: 4,
  },
  scoreDetailText: {
    fontSize: 13,
    fontFamily: FONT.REGULAR,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  
  // Timing section integrated into score card
  timingSection: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
    width: '100%',
  },
  timingSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
    justifyContent: 'center',
  },
  timingSectionTitle: {
    fontSize: 10,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  
  // Comparison Cards - Matched to RoutineStreaksCard style
  comparisonCard: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  comparisonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    paddingBottom: 8,
  },
  comparisonTitle: {
    fontSize: 11,
    fontFamily: FONT.BLACK,
    letterSpacing: 1.5,
  },
  comparisonBars: {
    gap: 18,
  },
  
  // Dual-sided bar styles
  dualBarContainer: {
    marginBottom: 12,
  },
  dualBarWrapper: {
    flexDirection: 'row',
    height: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  dualBarLeft: {
    height: '100%',
    backgroundColor: '#00ff88',
  },
  dualBarRight: {
    height: '100%',
    backgroundColor: '#ff4757',
    marginLeft: 'auto',
  },
  dualBarLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  dualBarLabelLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dualBarLabelRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  
  // Triple bar styles for on-time, late, missed
  tripleBarWrapper: {
    flexDirection: 'row',
    height: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  tripleBarSection: {
    height: '100%',
  },
  tripleBarLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
    gap: 8,
  },
  tripleBarLabel: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    gap: 3,
  },
  
  barLabelTextSmall: {
    fontSize: 10,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  barPercentage: {
    fontSize: 14,
    fontFamily: FONT.BLACK,
  },
  
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  barLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: 110,
  },
  barLabelText: {
    fontSize: 13,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  barContainer: {
    flex: 1,
    height: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  bar: {
    height: '100%',
    borderRadius: 8,
  },
  barValue: {
    fontSize: 18,
    fontFamily: FONT.BLACK,
    width: 45,
    textAlign: 'right',
  },
  
  emptyText: {
    fontSize: 14,
    fontFamily: FONT.REGULAR,
    textAlign: 'center',
    padding: 20,
  },
  
  // Routine Breakdown styles
  routineBreakdownList: {
    gap: 8,
  },
  routineBreakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  routineBreakdownLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    maxWidth: '45%',
  },
  routineBreakdownName: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    flex: 1,
  },
  routineBreakdownRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    justifyContent: 'flex-end',
  },
  routineBreakdownMeter: {
    width: 60,
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  routineBreakdownMeterFill: {
    height: '100%',
    backgroundColor: '#9b59b6',
    borderRadius: 3,
  },
  routineBreakdownStats: {
    fontSize: 11,
    fontFamily: FONT.BLACK,
    minWidth: 75,
    textAlign: 'right',
  },
  noRoutineText: {
    fontSize: 12,
    fontFamily: FONT.REGULAR,
    textAlign: 'center',
    paddingVertical: 12,
  },
  
  // ============================================
  // COLLAPSIBLE CARD STYLES - Standardized
  // ============================================
  
  card: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 16,
    padding: 16,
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
  },
  cardTitle: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
    lineHeight: 16,
  },
  cardSubtitle: {
    fontSize: 11,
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
    gap: 4,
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
  },
  separator: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  
  // Day Filter styles
  dayFilterContainer: {
    marginBottom: 12,
  },
  dayFilterContent: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 4,
  },
  dayFilterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: 'transparent',
  },
  dayFilterPillActive: {
    backgroundColor: '#ffffff',
  },
  dayFilterText: {
    fontSize: 10,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  
  // ============================================
  // AVG ROUTINE TIMES STYLES
  // ============================================
  
  rankBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankNumber: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
  },
  timeRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  avgTimeValue: {
    fontSize: 16,
    fontFamily: FONT.BOLD,
  },
  timeRange: {
    fontSize: 9,
    fontFamily: FONT.REGULAR,
  },
  
  // ============================================
  // RESET BUTTON STYLES - Standardized
  // ============================================
  
  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  resetButtonText: {
    color: '#ff4444',
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
  },
});
