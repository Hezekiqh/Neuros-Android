/**
 * CategoryRankingsCard.js
 * 
 * Shows routine categories ranked by completion rate.
 * Displays visual comparison of which categories the user completes most consistently.
 */

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { supabase } from '../../Superbase/supabaseClient';

export default function CategoryRankingsCard({ userId, currentBackground = {} }) {
  const [loading, setLoading] = useState(true);
  const [categoryRankings, setCategoryRankings] = useState([]);
  const [isExpanded, setIsExpanded] = useState(true);

  const accentColor = currentBackground?.accentColor || '#00d9ff';

  useEffect(() => {
    if (userId) {
      loadCategoryRankings();
    }
  }, [userId]);

  const loadCategoryRankings = async () => {
    try {
      setLoading(true);


      // Get all active routines for this user
      const { data: routines, error: routinesError } = await supabase
        .from('routines')
        .select('id, type, active_days, name, created_at, stats_start_date')
        .eq('user_id', userId)
        .eq('is_active', true)
        .neq('type', 'distraction');

      if (routinesError) throw routinesError;
      

      if (!routines || routines.length === 0) {
        setCategoryRankings([]);
        setLoading(false);
        return;
      }

      const routineIds = routines.map(r => r.id);

      // Get all activity logs AND routine instances
      const { data: logs, error: logsError } = await supabase
        .from('activity_log')
        .select('reference_id, completion_date, xp_earned')
        .eq('user_id', userId)
        .in('reference_id', routineIds);

      if (logsError) throw logsError;
      

      // Also check routine_instances for completions
      const { data: instances, error: instancesError } = await supabase
        .from('routine_instances')
        .select('routine_id, date, completed_at')
        .eq('user_id', userId)
        .eq('status', 'completed')
        .in('routine_id', routineIds);

      if (instancesError) {
      } else {
      }

      // Calculate stats per category
      const categoryStats = {};

      routines.forEach(routine => {
        const category = routine.type;
        if (!categoryStats[category]) {
          categoryStats[category] = {
            categoryId: category,
            totalScheduled: 0,
            totalCompleted: 0,
            totalXP: 0,
            routineIds: [],
            completionDates: [],
          };
        }

        categoryStats[category].routineIds.push(routine.id);
        
        // Use stats_start_date if available, otherwise fall back to created_at
        const statsStartDate = routine.stats_start_date || routine.created_at;
        
        // Count scheduled days from creation date up to today
        if (routine.active_days && routine.active_days.length > 0) {
          if (!statsStartDate) {
            // Fallback: assume created today
            const today = new Date();
            routine.created_at = today.toISOString();
          }
          
          const startDate = new Date(statsStartDate || routine.created_at);
          startDate.setHours(0, 0, 0, 0); // Use local timezone
          const today = new Date();
          today.setHours(0, 0, 0, 0); // Use local timezone
          
          // Check if routine was created/reset today - if so, start with 0 scheduled
          const todayStr = today.toISOString().split('T')[0];
          const startStr = startDate.toISOString().split('T')[0];
          const isCreatedToday = startStr === todayStr;
          
          let scheduledCount = 0;
          
          // If created today, start with 0 scheduled (fresh start)
          if (!isCreatedToday) {
            // Use a consistent array of day names
            const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

            // Normalize active_days to lowercase for comparison
            const activeDaysLower = routine.active_days.map(day => day.toLowerCase());

            // Loop from start date to today (inclusive)
            const currentDate = new Date(startDate);
            while (currentDate <= today) {
              const dayName = dayNames[currentDate.getDay()];
              if (activeDaysLower.includes(dayName.toLowerCase())) {
                scheduledCount++;
              }
              currentDate.setDate(currentDate.getDate() + 1);
            }
          }
          
          categoryStats[category].totalScheduled += scheduledCount;
        } else {
          // If no active_days specified, assume it's scheduled every day from creation to today
          const statsStartDateElse = routine.stats_start_date || routine.created_at;
          
          if (!statsStartDateElse) {
            const today = new Date();
            routine.created_at = today.toISOString();
          }
          
          const startDate = new Date(statsStartDateElse || routine.created_at);
          startDate.setHours(0, 0, 0, 0);
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          
          // Check if routine was created/reset today - if so, start with 0 scheduled
          const todayStr = today.toISOString().split('T')[0];
          const startStr = startDate.toISOString().split('T')[0];
          const isCreatedToday = startStr === todayStr;
          
          // Count days from creation to today (inclusive), but 0 if created today
          if (!isCreatedToday) {
            const daysDiff = Math.floor((today - startDate) / (1000 * 60 * 60 * 24)) + 1;
            categoryStats[category].totalScheduled += daysDiff;
          }
          
        }
      });
      

      // Process completions from activity_log
      logs?.forEach(log => {
        const routine = routines.find(r => r.id === log.reference_id);
        if (!routine) {
          return;
        }

        const category = routine.type;
        if (categoryStats[category]) {
          // Track unique completion dates (one completion per routine per day)
          const completionKey = `${routine.id}-${log.completion_date}`;
          if (log.completion_date && !categoryStats[category].completionDates.includes(completionKey)) {
            categoryStats[category].totalCompleted++;
            categoryStats[category].completionDates.push(completionKey);
            categoryStats[category].totalXP += (log.xp_earned || 0);
          }
        }
      });

      // Also process completions from routine_instances
      instances?.forEach(instance => {
        const routine = routines.find(r => r.id === instance.routine_id);
        if (!routine) return;

        const category = routine.type;
        if (categoryStats[category]) {
          // Only add if not already counted from activity_log
          const completionKey = `${routine.id}-${instance.date}`;
          if (instance.date && !categoryStats[category].completionDates.includes(completionKey)) {
            categoryStats[category].totalCompleted++;
            categoryStats[category].completionDates.push(completionKey);
          }
        }
      });
      

      // Calculate completion rates and streaks
      const rankings = Object.values(categoryStats).map(stat => {
        const completionRate = stat.totalScheduled > 0 
          ? Math.round((stat.totalCompleted / stat.totalScheduled) * 100)
          : 0;

        // Calculate current streak
        const sortedDates = [...new Set(stat.completionDates)].sort();
        let currentStreak = 0;
        let tempStreak = 0;
        let lastDate = null;

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        sortedDates.forEach(dateStr => {
          const date = new Date(dateStr);
          date.setHours(0, 0, 0, 0);

          if (!lastDate) {
            tempStreak = 1;
          } else {
            const daysDiff = Math.floor((date - lastDate) / (1000 * 60 * 60 * 24));
            if (daysDiff === 1) {
              tempStreak++;
            } else {
              tempStreak = 1;
            }
          }

          lastDate = date;
        });

        // Check if streak is current (includes today or yesterday)
        if (lastDate) {
          const daysSinceLast = Math.floor((today - lastDate) / (1000 * 60 * 60 * 24));
          if (daysSinceLast <= 1) {
            currentStreak = tempStreak;
          }
        }

        // Get category name and icon from the category ID
        const categoryName = stat.categoryId ? String(stat.categoryId).toUpperCase() : 'UNKNOWN';
        const categoryIcon = getCategoryIcon(stat.categoryId);

        return {
          categoryId: stat.categoryId,
          name: categoryName,
          icon: categoryIcon,
          completionRate,
          totalCompleted: stat.totalCompleted,
          totalScheduled: stat.totalScheduled,
          totalXP: stat.totalXP,
          currentStreak,
          color: getCategoryColor(completionRate),
        };
      });

      // Add all possible categories that aren't already in the list
      const allCategories = ['spiritual', 'mental', 'physical', 'self-improvement', 'environment', 'finances', 'relationships', 'dopamine', 'hustle'];
      const existingCategoryIds = rankings.map(r => r.categoryId);
      
      allCategories.forEach(categoryId => {
        if (!existingCategoryIds.includes(categoryId)) {
          rankings.push({
            categoryId,
            name: categoryId.toUpperCase().replace('-', ' '),
            icon: getCategoryIcon(categoryId),
            completionRate: 0,
            totalCompleted: 0,
            totalScheduled: 0,
            totalXP: 0,
            currentStreak: 0,
            color: '#666666', // Gray for unused categories
            isEmpty: true, // Flag to show different message
          });
        }
      });

      // Sort by completion rate (highest first), then by name for 0% categories
      rankings.sort((a, b) => {
        // First, separate empty categories (no routines) to the bottom
        if (a.isEmpty && !b.isEmpty) return 1;
        if (!a.isEmpty && b.isEmpty) return -1;
        
        // If both are empty, sort alphabetically
        if (a.isEmpty && b.isEmpty) {
          return a.name.localeCompare(b.name);
        }
        
        // For non-empty categories:
        // Categories with data (even 0%) come before empty categories
        // Sort by completion rate (highest first)
        if (b.completionRate !== a.completionRate) {
          return b.completionRate - a.completionRate;
        }
        
        // Finally sort alphabetically for ties
        return a.name.localeCompare(b.name);
      });

      setCategoryRankings(rankings);
    } catch (error) {
      console.error('❌ [CATEGORY RANKINGS] Error loading category rankings:', error);
    } finally {
      setLoading(false);
    }
  };

  const getCategoryColor = (rate) => {
    if (rate >= 90) return '#00ff88'; // Excellent - Green
    if (rate >= 75) return '#00d9ff'; // Good - Cyan
    if (rate >= 60) return '#ffb800'; // Okay - Yellow
    if (rate >= 40) return '#ff8800'; // Fair - Orange
    return '#ff3333'; // Needs Work - Red
  };

  const getCategoryIcon = (categoryId) => {
    const iconMap = {
      'spiritual': 'praying-hands',
      'mental': 'brain',
      'physical': 'dumbbell',
      'self-improvement': 'star',
      'environment': 'leaf',
      'finances': 'money-bill-wave',
      'relationships': 'heart',
      'dopamine': 'bolt',
      'hustle': 'running',
    };
    return iconMap[categoryId?.toLowerCase()] || 'circle';
  };

  const getRankMedal = (index) => {
    switch(index) {
      case 0: return '🥇';
      case 1: return '🥈';
      case 2: return '🥉';
      default: return `${index + 1}.`;
    }
  };

  const getPerformanceLabel = (rate) => {
    if (rate >= 90) return 'Excellent';
    if (rate >= 75) return 'Good';
    if (rate >= 60) return 'Okay';
    if (rate >= 40) return 'Fair';
    return 'Needs Work';
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={accentColor} />
        <Text style={[styles.loadingText, { color: accentColor }]}>
          Loading Category Rankings...
        </Text>
      </View>
    );
  }

  if (categoryRankings.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <FontAwesome5 name="trophy" size={48} color="#666" />
        <Text style={styles.emptyText}>
          Complete routines to see category rankings!
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity 
        style={[styles.titleRow, { borderBottomColor: 'rgba(255, 255, 255, 0.3)' }]}
        onPress={() => setIsExpanded(!isExpanded)}
        activeOpacity={0.7}
      >
        <View style={styles.titleLeft}>
          <FontAwesome5 name="trophy" size={20} color="#ffffff" style={{ marginRight: 12 }} />
          <Text style={[styles.title, { color: '#ffffff' }]}>
            CATEGORY RANKINGS
          </Text>
        </View>
        <FontAwesome5 
          name={isExpanded ? "chevron-up" : "chevron-down"} 
          size={16} 
          color="#ffffff" 
        />
      </TouchableOpacity>

      {isExpanded && (
        <>
          <Text style={styles.subtitle}>
            Routine categories ranked by completion rate
          </Text>

          <View style={styles.rankingsContainer}>
            {categoryRankings.map((category, index) => (
              <View 
                key={category.categoryId} 
                style={[
                  styles.rankingRow,
                  { borderLeftColor: category.color }
                ]}
              >
                <View style={styles.rankLeft}>
                  <View style={[styles.iconContainer, { backgroundColor: `${category.color}20` }]}>
                    <FontAwesome5 
                      name={category.icon} 
                      size={20} 
                      color={category.color} 
                    />
                  </View>
                  <View style={styles.categoryInfo}>
                    <Text style={[styles.categoryName, { color: category.color }]}>
                      {category.name}
                    </Text>
                    <View style={styles.progressBarContainer}>
                      <View 
                        style={[
                          styles.progressBar,
                          { 
                            width: `${category.completionRate}%`,
                            backgroundColor: category.color 
                          }
                        ]}
                      />
                    </View>
                  </View>
                </View>

                <View style={styles.rankRight}>
                  <Text style={[styles.completionRate, { color: category.color }]}>
                    {category.completionRate}%
                  </Text>
                  {category.isEmpty ? (
                    <Text style={[styles.emptyCategoryText, { color: category.color }]}>
                      No routines in this category
                    </Text>
                  ) : (
                    <>
                      <Text style={[styles.completionCount, { color: category.color }]}>
                        {category.totalCompleted}/{category.totalScheduled}
                      </Text>
                      <Text style={[styles.rateLabel, { color: category.color }]}>
                        {getPerformanceLabel(category.completionRate).toUpperCase()}
                      </Text>
                    </>
                  )}
                </View>
              </View>
            ))}
          </View>

          <View style={styles.legendBox}>
            <Text style={styles.legendTitle}>Performance Levels:</Text>
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#00ff88' }]} />
                <Text style={styles.legendText}>90%+ Excellent</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#00d9ff' }]} />
                <Text style={styles.legendText}>75%+ Good</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#ffb800' }]} />
                <Text style={styles.legendText}>60%+ Okay</Text>
              </View>
            </View>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // ============================================
  // STANDARDIZED CARD STYLES - Match other cards
  // ============================================
  
  container: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1.5,
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    fontFamily: 'Orbitron_400Regular',
  },
  emptyContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    marginTop: 16,
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
    fontFamily: 'Orbitron_400Regular',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  titleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    fontSize: 16,
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    textShadowColor: '#ffffff',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  subtitle: {
    fontSize: 12,
    color: '#999',
    marginBottom: 20,
    fontFamily: 'Orbitron_400Regular',
  },
  rankingsContainer: {
    marginBottom: 16,
  },
  rankingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 12,
    borderLeftWidth: 4,
  },
  rankLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryInfo: {
    flex: 1,
  },
  categoryName: {
    fontSize: 14,
    fontFamily: 'Orbitron_700Bold',
    marginBottom: 8,
  },
  completionCount: {
    fontSize: 12,
    fontFamily: 'Orbitron_400Regular',
    marginBottom: 4,
    opacity: 0.8,
  },
  completionRate: {
    fontSize: 28,
    fontFamily: 'Orbitron_700Bold',
    marginBottom: 2,
  },
  rankRight: {
    alignItems: 'flex-end',
    minWidth: 80,
  },
  progressBarContainer: {
    width: '100%',
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    borderRadius: 3,
  },
  rateLabel: {
    fontSize: 9,
    fontFamily: 'Orbitron_700Bold',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  emptyCategoryText: {
    fontSize: 10,
    fontFamily: 'Orbitron_400Regular',
    fontStyle: 'italic',
    opacity: 0.6,
    marginTop: 4,
  },
  legendBox: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
  },
  legendTitle: {
    fontSize: 11,
    color: '#999',
    fontFamily: 'Orbitron_700Bold',
    marginBottom: 8,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 6,
  },
  legendText: {
    fontSize: 10,
    color: '#ccc',
    fontFamily: 'Orbitron_400Regular',
  },
});
