/**
 * HPPerformanceStats.js
 * 
 * Shows routine completion performance based on initial HP after daily survey.
 * Displays completion rates for different HP ranges:
 * - 100 HP (Perfect)
 * - 80-99 HP (Great)
 * - 60-79 HP (Good)
 * - 40-59 HP (Fair)
 * - 0-39 HP (Low)
 */

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Dimensions, TouchableOpacity } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { supabase } from '../../Superbase/supabaseClient';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function HPPerformanceStats({ userId, currentBackground }) {
  const [loading, setLoading] = useState(true);
  const [isExpanded, setIsExpanded] = useState(true);
  const [hpStats, setHpStats] = useState({
    perfect_100: { count: 0, avgCompletion: 0, color: '#00d4ff' },
    great_80_99: { count: 0, avgCompletion: 0, color: '#00d9ff' },
    good_60_79: { count: 0, avgCompletion: 0, color: '#ffb800' },
    fair_40_59: { count: 0, avgCompletion: 0, color: '#ff8800' },
    low_0_39: { count: 0, avgCompletion: 0, color: '#ff3333' },
  });

  const accentColor = currentBackground?.accentColor || '#00d9ff';

  useEffect(() => {
    if (userId) {
      loadHPPerformanceStats();
    }
  }, [userId]);

  const loadHPPerformanceStats = async () => {
    try {
      setLoading(true);


      // Get hp_daily_stats for this user
      const { data: dailyStats, error: statsError } = await supabase
        .from('hp_daily_stats')
        .select('hp_range, completion_rate, routines_completed, routines_scheduled, date')
        .eq('user_id', userId)
        .order('date', { ascending: false });


      if (statsError) {
        console.error('❌ [HP PERFORMANCE] Error loading HP stats:', statsError);
        // If table doesn't exist yet, calculate from existing data
        await calculateHPStatsFromLogs();
        return;
      }

      if (!dailyStats || dailyStats.length === 0) {
        // No data yet, try calculating from logs
        await calculateHPStatsFromLogs();
        return;
      }

      // Group by HP range and calculate averages
      const rangeStats = {
        perfect_100: { count: 0, totalCompletion: 0, avgCompletion: 0, color: '#00d4ff' },
        great_80_99: { count: 0, totalCompletion: 0, avgCompletion: 0, color: '#00d9ff' },
        good_60_79: { count: 0, totalCompletion: 0, avgCompletion: 0, color: '#ffb800' },
        fair_40_59: { count: 0, totalCompletion: 0, avgCompletion: 0, color: '#ff8800' },
        low_0_39: { count: 0, totalCompletion: 0, avgCompletion: 0, color: '#ff3333' },
      };

      dailyStats.forEach(day => {
        const range = day.hp_range;
        const completionRate = Math.min(100, day.completion_rate || 0); // Cap at 100%
        
        
        if (rangeStats[range]) {
          rangeStats[range].count++;
          rangeStats[range].totalCompletion += completionRate;
        }
      });

      // Calculate averages
      Object.keys(rangeStats).forEach(range => {
        if (rangeStats[range].count > 0) {
          rangeStats[range].avgCompletion = 
            Math.min(100, Math.round(rangeStats[range].totalCompletion / rangeStats[range].count));
        }
      });

      setHpStats(rangeStats);
    } catch (error) {
      console.error('Error in HP Performance Stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const calculateHPStatsFromLogs = async () => {
    try {
      // Fallback: Calculate from hp_surveys and activity_log
      const { data: surveys, error: surveyError } = await supabase
        .from('hp_surveys')
        .select('date, final_hp')
        .eq('user_id', userId)
        .order('date', { ascending: false });

      if (surveyError || !surveys || surveys.length === 0) {
        setLoading(false);
        return;
      }

      // Get routine completions per day
      const { data: routines, error: routinesError } = await supabase
        .from('routines')
        .select('id, active_days')
        .eq('user_id', userId)
        .eq('is_active', true);

      if (routinesError) throw routinesError;

      const { data: logs, error: logsError } = await supabase
        .from('activity_log')
        .select('completion_date, reference_id')
        .eq('user_id', userId)
        .in('reference_id', routines.map(r => r.id));

      if (logsError) throw logsError;

      // Calculate completion rate per day
      const rangeStats = {
        perfect_100: { count: 0, totalCompletion: 0, avgCompletion: 0, color: '#00d4ff' },
        great_80_99: { count: 0, totalCompletion: 0, avgCompletion: 0, color: '#00d9ff' },
        good_60_79: { count: 0, totalCompletion: 0, avgCompletion: 0, color: '#ffb800' },
        fair_40_59: { count: 0, totalCompletion: 0, avgCompletion: 0, color: '#ff8800' },
        low_0_39: { count: 0, totalCompletion: 0, avgCompletion: 0, color: '#ff3333' },
      };

      surveys.forEach(survey => {
        const hp = survey.final_hp;
        const date = survey.date;
        
        // Determine HP range
        let range;
        if (hp === 100) range = 'perfect_100';
        else if (hp >= 80) range = 'great_80_99';
        else if (hp >= 60) range = 'good_60_79';
        else if (hp >= 40) range = 'fair_40_59';
        else range = 'low_0_39';

        // Count completions for this day
        const dayCompletions = logs.filter(log => log.completion_date === date).length;
        
        // Count scheduled routines for this day
        const dayOfWeek = new Date(date).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
        const scheduled = routines.filter(r => 
          r.active_days && r.active_days.includes(dayOfWeek)
        ).length;

        const completionRate = scheduled > 0 ? Math.min(100, (dayCompletions / scheduled) * 100) : 0;

        rangeStats[range].count++;
        rangeStats[range].totalCompletion += completionRate;
      });

      // Calculate averages
      Object.keys(rangeStats).forEach(range => {
        if (rangeStats[range].count > 0) {
          rangeStats[range].avgCompletion = 
            Math.round(rangeStats[range].totalCompletion / rangeStats[range].count);
        }
      });

      setHpStats(rangeStats);
    } catch (error) {
      console.error('Error calculating HP stats from logs:', error);
    }
  };

  const getRangeLabel = (range) => {
    switch(range) {
      case 'perfect_100': return '100 HP (Perfect)';
      case 'great_80_99': return '80-99 HP (Great)';
      case 'good_60_79': return '60-79 HP (Good)';
      case 'fair_40_59': return '40-59 HP (Fair)';
      case 'low_0_39': return '0-39 HP (Low)';
      default: return range;
    }
  };

  const getRangeEmoji = (range) => {
    switch(range) {
      case 'perfect_100': return '';
      case 'great_80_99': return '';
      case 'good_60_79': return '';
      case 'fair_40_59': return '';
      case 'low_0_39': return '';
      default: return '';
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={accentColor} />
        <Text style={[styles.loadingText, { color: accentColor }]}>
          Loading HP Stats...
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
          <FontAwesome5 name="heartbeat" size={20} color="#ffffff" style={{ marginRight: 12 }} />
          <Text style={[styles.title, { color: '#ffffff' }]}>
            STARTING HP STATS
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
            How initial HP after survey affects routine completion
          </Text>

          <View style={styles.statsContainer}>
            {Object.entries(hpStats).map(([range, stats]) => {
              const hasData = stats.count > 0;

              return (
                <View key={range} style={styles.statRow}>
                  <View style={styles.statLeft}>
                    <Text style={styles.emoji}>{getRangeEmoji(range)}</Text>
                    <View style={styles.labelContainer}>
                      <Text style={[styles.rangeLabel, { color: hasData ? stats.color : '#666' }]}>
                        {getRangeLabel(range)}
                      </Text>
                      <Text style={styles.daysCount}>
                        {hasData ? `${stats.count} day${stats.count !== 1 ? 's' : ''}` : 'No data yet'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.statRight}>
                    <View style={styles.progressBarContainer}>
                      {hasData && (
                        <View 
                          style={[
                            styles.progressBar, 
                            { 
                              width: `${stats.avgCompletion}%`,
                              backgroundColor: stats.color 
                            }
                          ]} 
                        />
                      )}
                    </View>
                    <Text style={[styles.percentage, { color: hasData ? stats.color : '#666' }]}>
                      {hasData ? `${stats.avgCompletion}%` : 'N/A'}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>

          <View style={styles.insightBox}>
            <FontAwesome5 name="lightbulb" size={16} color="#ffb800" style={{ marginRight: 8 }} />
            <Text style={styles.insightText}>
              Higher initial HP correlates with better routine completion rates
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'rgba(26, 26, 26, 0.85)',
    borderRadius: 15,
    padding: 16,
    marginBottom: 20,
    borderWidth: 2,
    borderColor: '#ffffff',
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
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
  statsContainer: {
    marginBottom: 16,
  },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingVertical: 8,
  },
  statLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  emoji: {
    fontSize: 24,
    marginRight: 12,
  },
  labelContainer: {
    flex: 1,
  },
  rangeLabel: {
    fontSize: 14,
    fontFamily: 'Orbitron_700Bold',
    marginBottom: 4,
  },
  daysCount: {
    fontSize: 11,
    color: '#666',
    fontFamily: 'Orbitron_400Regular',
  },
  statRight: {
    flexDirection: 'row',
    alignItems: 'center',
    width: 180,
  },
  progressBarContainer: {
    flex: 1,
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 4,
    overflow: 'hidden',
    marginRight: 12,
  },
  progressBar: {
    height: '100%',
    borderRadius: 4,
  },
  percentage: {
    fontSize: 16,
    fontFamily: 'Orbitron_700Bold',
    width: 50,
    textAlign: 'right',
  },
  insightBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 184, 0, 0.1)',
    borderLeftWidth: 3,
    borderLeftColor: '#ffb800',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  insightText: {
    flex: 1,
    fontSize: 12,
    color: '#ffb800',
    fontFamily: 'Orbitron_400Regular',
  },
});
