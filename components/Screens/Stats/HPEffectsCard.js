/**
 * HPEffectsCard.js
 * 
 * Shows how HP Check survey answers affect routine completion rates.
 * Correlates daily habits (exercise, sleep, meditation, etc.) with productivity.
 * 
 * Example: "Exercise: YES" → 85% completion vs "Exercise: NO" → 45% completion
 */

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { supabase } from '../../Superbase/supabaseClient';

export default function HPEffectsCard({ userId, currentBackground }) {
  const [loading, setLoading] = useState(true);
  const [effectsData, setEffectsData] = useState([]);
  const [isExpanded, setIsExpanded] = useState(true);

  const accentColor = currentBackground?.accentColor || '#00d9ff';

  useEffect(() => {
    if (userId) {
      loadHPEffects();
    }
  }, [userId]);

  const loadHPEffects = async () => {
    try {
      setLoading(true);


      // Get all HP surveys with their answers
      const { data: hpSurveys, error: hpError } = await supabase
        .from('hp_surveys')
        .select('date, final_hp, exercised, sleep_goal_met, meditating, no_substances, healthy_food, screentime_goal_met, no_guilty_pleasure, completed_routines')
        .eq('user_id', userId)
        .order('date', { ascending: false });

      if (hpError) {
        console.error('❌ [HP EFFECTS] Error fetching HP surveys:', hpError);
        throw hpError;
      }


      if (!hpSurveys || hpSurveys.length === 0) {
        setEffectsData([]);
        setLoading(false);
        return;
      }

      // Get all active routines to count scheduled routines per day
      const { data: routines, error: routinesError } = await supabase
        .from('routines')
        .select('id, active_days')
        .eq('user_id', userId)
        .eq('is_active', true)
        .neq('type', 'distraction');

      if (routinesError) throw routinesError;

      // Get all routine completions
      const { data: instances, error: instancesError } = await supabase
        .from('routine_instances')
        .select('date, routine_id, status')
        .eq('user_id', userId)
        .eq('status', 'completed');

      if (instancesError) throw instancesError;


      // Build stats for each survey question
      // Track daily completion rates for each answer
      const surveyStats = {
        exercised: { yes: { dailyRates: [] }, no: { dailyRates: [] } },
        sleep_goal_met: { yes: { dailyRates: [] }, no: { dailyRates: [] } },
        meditating: { yes: { dailyRates: [] }, no: { dailyRates: [] } },
        no_substances: { yes: { dailyRates: [] }, no: { dailyRates: [] } },
        healthy_food: { yes: { dailyRates: [] }, no: { dailyRates: [] } },
        screentime_goal_met: { yes: { dailyRates: [] }, no: { dailyRates: [] } },
        no_guilty_pleasure: { yes: { dailyRates: [] }, no: { dailyRates: [] } },
        completed_routines: { yes: { dailyRates: [] }, no: { dailyRates: [] } },
      };

      hpSurveys.forEach(survey => {
        const surveyDate = survey.date;
        const dateObj = new Date(surveyDate + 'T00:00:00');
        const dayOfWeek = dateObj.getDay(); // 0 = Sunday, 6 = Saturday
        const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const dayName = dayNames[dayOfWeek];
        
        
        // Count completions on this date
        const dayCompletions = (instances || []).filter(inst => inst.date === surveyDate).length;
        
        
        // Count how many routines were scheduled on this day
        const scheduledRoutines = (routines || []).filter(routine => {
          const activeDays = routine.active_days || [];
          // Normalize active_days to lowercase for comparison
          const activeDaysLower = activeDays.map(day => day.toLowerCase());
          const isScheduled = activeDaysLower.includes(dayName);
          return isScheduled;
        }).length;
        

        // Calculate completion rate for this specific day
        const dayCompletionRate = scheduledRoutines > 0 
          ? (dayCompletions / scheduledRoutines) * 100
          : 0;

          exercised: survey.exercised,
          sleep_goal_met: survey.sleep_goal_met,
          meditating: survey.meditating,
          no_substances: survey.no_substances,
          healthy_food: survey.healthy_food,
          screentime_goal_met: survey.screentime_goal_met,
          no_guilty_pleasure: survey.no_guilty_pleasure,
          completed_routines: survey.completed_routines,
        });

        // Track exercise
        if (survey.exercised !== null && survey.exercised !== undefined) {
          const key = survey.exercised ? 'yes' : 'no';
          surveyStats.exercised[key].dailyRates.push(dayCompletionRate);
        }

        // Track sleep goal
        if (survey.sleep_goal_met !== null && survey.sleep_goal_met !== undefined) {
          const key = survey.sleep_goal_met ? 'yes' : 'no';
          surveyStats.sleep_goal_met[key].dailyRates.push(dayCompletionRate);
        }

        // Track meditation
        if (survey.meditating !== null && survey.meditating !== undefined) {
          const key = survey.meditating ? 'yes' : 'no';
          surveyStats.meditating[key].dailyRates.push(dayCompletionRate);
        }

        // Track substances
        if (survey.no_substances !== null && survey.no_substances !== undefined) {
          const key = survey.no_substances ? 'yes' : 'no';
          surveyStats.no_substances[key].dailyRates.push(dayCompletionRate);
        }

        // Track healthy food
        if (survey.healthy_food !== null && survey.healthy_food !== undefined) {
          const key = survey.healthy_food ? 'yes' : 'no';
          surveyStats.healthy_food[key].dailyRates.push(dayCompletionRate);
        }

        // Track screentime goal
        if (survey.screentime_goal_met !== null && survey.screentime_goal_met !== undefined) {
          const key = survey.screentime_goal_met ? 'yes' : 'no';
          surveyStats.screentime_goal_met[key].dailyRates.push(dayCompletionRate);
        }

        // Track guilty pleasure
        if (survey.no_guilty_pleasure !== null && survey.no_guilty_pleasure !== undefined) {
          const key = survey.no_guilty_pleasure ? 'yes' : 'no';
          surveyStats.no_guilty_pleasure[key].dailyRates.push(dayCompletionRate);
        }

        // Track routine completions
        if (survey.completed_routines !== null && survey.completed_routines !== undefined) {
          const key = survey.completed_routines ? 'yes' : 'no';
          surveyStats.completed_routines[key].dailyRates.push(dayCompletionRate);
        }
      });


      // Format data for display
      const formattedEffects = [];

      const questions = [
        { key: 'exercised', label: 'EXERCISE', icon: 'running' },
        { key: 'sleep_goal_met', label: 'SLEEP GOAL MET', icon: 'bed' },
        { key: 'meditating', label: 'MEDITATION', icon: 'spa' },
        { key: 'no_substances', label: 'NO SUBSTANCES', icon: 'ban' },
        { key: 'healthy_food', label: 'HEALTHY FOOD', icon: 'apple-alt' },
        { key: 'screentime_goal_met', label: 'SCREENTIME GOAL MET', icon: 'mobile-alt' },
        { key: 'no_guilty_pleasure', label: 'NO GUILTY PLEASURE', icon: 'cookie-bite' },
        { key: 'completed_routines', label: 'ROUTINES COMPLETE', icon: 'tasks' },
      ];

      questions.forEach(question => {
        const stats = surveyStats[question.key];
        
        const questionData = {
          question: question.label,
          icon: question.icon,
          answers: [],
        };

        // Add YES data (or N/A if no data)
        if (stats.yes.dailyRates.length > 0) {
          // Calculate average completion rate across all YES days
          const avgCompletionRate = stats.yes.dailyRates.reduce((sum, rate) => sum + rate, 0) / stats.yes.dailyRates.length;
          const completionRate = Math.round(avgCompletionRate);

          questionData.answers.push({
            answer: 'YES',
            completionRate: Math.min(completionRate, 100),
            totalDays: stats.yes.dailyRates.length,
            color: completionRate >= 50 ? '#00ff88' : '#ff3333',
            hasData: true,
          });
        } else {
          // No data available for YES
          questionData.answers.push({
            answer: 'YES',
            completionRate: 0,
            totalDays: 0,
            color: '#666666',
            hasData: false,
          });
        }

        // Add NO data (or N/A if no data)
        if (stats.no.dailyRates.length > 0) {
          // Calculate average completion rate across all NO days
          const avgCompletionRate = stats.no.dailyRates.reduce((sum, rate) => sum + rate, 0) / stats.no.dailyRates.length;
          const completionRate = Math.round(avgCompletionRate);

          questionData.answers.push({
            answer: 'NO',
            completionRate: Math.min(completionRate, 100),
            totalDays: stats.no.dailyRates.length,
            color: completionRate >= 50 ? '#00ff88' : '#ff3333',
            hasData: true,
          });
        } else {
          // No data available for NO
          questionData.answers.push({
            answer: 'NO',
            completionRate: 0,
            totalDays: 0,
            color: '#666666',
            hasData: false,
          });
        }

        // Sort by completion rate (highest first)
        questionData.answers.sort((a, b) => b.completionRate - a.completionRate);

        formattedEffects.push(questionData);
      });


      setEffectsData(formattedEffects);
    } catch (error) {
      console.error('❌ [HP EFFECTS] Error loading HP effects:', error);
    } finally {
      setLoading(false);
    }
  };

  const getEffectColor = (rate) => {
    if (rate >= 80) return '#00ff88'; // High productivity - Green
    if (rate >= 60) return '#00d9ff'; // Good productivity - Cyan
    if (rate >= 40) return '#ffb800'; // Medium productivity - Yellow
    if (rate >= 20) return '#ff8800'; // Low productivity - Orange
    return '#ff3333'; // Very low productivity - Red
  };

  const getPerformanceLabel = (rate) => {
    if (rate >= 80) return 'High Impact';
    if (rate >= 60) return 'Good';
    if (rate >= 40) return 'Moderate';
    if (rate >= 20) return 'Low';
    return 'Negative';
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={accentColor} />
        <Text style={[styles.loadingText, { color: accentColor }]}>
          Analyzing HP Effects...
        </Text>
      </View>
    );
  }

  if (effectsData.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <FontAwesome5 name="chart-line" size={48} color="#666" />
        <Text style={styles.emptyText}>
          Complete HP Checks over multiple days to see how your habits affect productivity!
        </Text>
        <Text style={[styles.emptyText, { marginTop: 8, fontSize: 12 }]}>
          Track at least a few days to build meaningful insights.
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
          <FontAwesome5 name="chart-line" size={18} color="#ffffff" style={{ marginRight: 10 }} />
          <Text style={[styles.title, { color: '#ffffff' }]}>
            HP EFFECTS ON ROUTINE COMPLETION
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
            How your daily habits affect routine completion
          </Text>

          <View style={styles.effectsContainer}>
            {effectsData.map((effect, qIndex) => (
              <View key={qIndex} style={styles.questionSection}>
                <View style={styles.questionHeader}>
                  <FontAwesome5 
                    name={effect.icon} 
                    size={18} 
                    color={accentColor} 
                  />
                  <Text style={[styles.questionText, { color: accentColor }]}>
                    {effect.question}
                  </Text>
                </View>

                {effect.answers.map((answerData, aIndex) => (
                  <View 
                    key={aIndex} 
                    style={[
                      styles.answerRow,
                      { borderLeftColor: answerData.color }
                    ]}
                  >
                    <View style={styles.answerLeft}>
                      <View style={[styles.answerDot, { backgroundColor: answerData.color }]} />
                      <View style={styles.answerInfo}>
                        <Text style={[styles.answerName, { color: answerData.color }]}>
                          {answerData.answer}
                        </Text>
                        <View style={styles.progressBarContainer}>
                          <View 
                            style={[
                              styles.progressBar,
                              { 
                                width: `${answerData.completionRate}%`,
                                backgroundColor: answerData.color 
                              }
                            ]}
                          />
                        </View>
                        <Text style={styles.statsText}>
                          {answerData.hasData 
                            ? `${answerData.totalDays} days tracked`
                            : 'N/A - No data yet'
                          }
                        </Text>
                      </View>
                    </View>

                    <View style={styles.answerRight}>
                      <Text style={[styles.rateText, { color: answerData.color }]}>
                        {answerData.hasData ? `${answerData.completionRate}%` : 'N/A'}
                      </Text>
                      {answerData.hasData && (
                        <Text style={[styles.impactLabel, { color: answerData.color }]}>
                          {getPerformanceLabel(answerData.completionRate).toUpperCase()}
                        </Text>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            ))}
          </View>

          <View style={styles.legendBox}>
            <FontAwesome5 name="lightbulb" size={16} color="#ffb800" style={{ marginRight: 8 }} />
            <Text style={styles.legendText}>
              Compare YES vs NO to see which habits boost your productivity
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
    fontSize: 13,
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.3,
    textShadowColor: '#ffffff',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
    flexShrink: 1,
  },
  subtitle: {
    fontSize: 12,
    color: '#999',
    marginBottom: 20,
    fontFamily: 'Orbitron_400Regular',
  },
  effectsContainer: {
    marginBottom: 16,
  },
  questionSection: {
    marginBottom: 24,
  },
  questionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 10,
  },
  questionText: {
    fontSize: 13,
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  answerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 8,
    borderLeftWidth: 3,
  },
  answerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  answerDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  answerInfo: {
    flex: 1,
  },
  answerName: {
    fontSize: 12,
    fontFamily: 'Orbitron_700Bold',
    marginBottom: 6,
  },
  progressBarContainer: {
    width: '100%',
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 4,
  },
  progressBar: {
    height: '100%',
    borderRadius: 2,
  },
  statsText: {
    fontSize: 9,
    color: '#888',
    fontFamily: 'Orbitron_400Regular',
  },
  answerRight: {
    alignItems: 'flex-end',
    minWidth: 70,
  },
  rateText: {
    fontSize: 20,
    fontFamily: 'Orbitron_700Bold',
    marginBottom: 2,
  },
  impactLabel: {
    fontSize: 8,
    fontFamily: 'Orbitron_700Bold',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  legendBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 184, 0, 0.1)',
    borderLeftWidth: 3,
    borderLeftColor: '#ffb800',
    padding: 12,
    borderRadius: 8,
    marginTop: 8,
  },
  legendText: {
    flex: 1,
    fontSize: 12,
    color: '#ffb800',
    fontFamily: 'Orbitron_400Regular',
  },
});
