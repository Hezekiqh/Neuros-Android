// RoutineStatsModal.js
// Displays comprehensive routine statistics including streaks, step times, completion times, and consistency

import React, { useState, useEffect } from 'react';
import { 
  Modal, 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  ScrollView,
  ActivityIndicator,
  Dimensions 
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { supabase } from '../../Superbase/supabaseClient';

// iPad responsive constants
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IS_TABLET = SCREEN_WIDTH >= 768;

export default function RoutineStatsModal({
  visible,
  routine,
  userId,
  currentBackground,
  onClose,
}) {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);

  const accentColor = currentBackground?.accentColor || '#00d9ff';

  useEffect(() => {
    if (visible && routine && userId) {
      loadRoutineStats();
    }
  }, [visible, routine, userId]);

  const loadRoutineStats = async () => {
    try {
      setLoading(true);

      // Fetch routine details with streak
      const { data: routineData, error: routineError } = await supabase
        .from('routines')
        .select('routine_streak, edit_count, created_at, stats_start_date, active_days')
        .eq('id', routine.id)
        .single();

      if (routineError) throw routineError;

      // Fetch all completed instances for this routine
      const { data: instances, error: instancesError } = await supabase
        .from('routine_instances')
        .select('id, date, status, completed_at, late')
        .eq('user_id', userId)
        .eq('routine_id', routine.id)
        .order('date', { ascending: false });

      if (instancesError) throw instancesError;

      // Fetch timer results for step timing data
      const { data: timerResults, error: timerError } = await supabase
        .from('routine_timer_results')
        .select('total_elapsed_seconds, step_times, was_completed, session_date')
        .eq('user_id', userId)
        .eq('routine_id', routine.id)
        .eq('was_completed', true)
        .order('session_date', { ascending: false });

      // Calculate stats
      const completedInstances = (instances || []).filter(i => i.status === 'completed');
      const totalInstances = instances || [];
      
      // Calculate scheduled days since creation (use stats_start_date if available)
      const statsStartDate = routineData?.stats_start_date || routineData?.created_at || routine.created_at;
      const createdDate = new Date(statsStartDate);
      createdDate.setHours(0, 0, 0, 0);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const activeDays = routineData?.active_days || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
      
      // Check if routine was created/reset today - if so, start with 0 scheduled
      const todayStr = today.toISOString().split('T')[0];
      const createdStr = createdDate.toISOString().split('T')[0];
      const isCreatedToday = createdStr === todayStr;
      
      let scheduledDays = 0;
      
      // If created today, start with 0 scheduled (fresh start after reset)
      if (!isCreatedToday) {
        const tempDate = new Date(createdDate);
        tempDate.setHours(0, 0, 0, 0);
        while (tempDate <= today) {
          const dayName = tempDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
          if (activeDays.includes(dayName)) {
            scheduledDays++;
          }
          tempDate.setDate(tempDate.getDate() + 1);
        }
      }

      // Calculate consistency (completions / scheduled)
      const consistencyPercent = scheduledDays > 0 
        ? Math.round((completedInstances.length / scheduledDays) * 100) 
        : 0;

      // Calculate average completion time from timer results
      let avgCompletionSeconds = 0;
      let fastestCompletion = null;
      let slowestCompletion = null;
      
      if (timerResults && timerResults.length > 0) {
        const completionTimes = timerResults.map(t => t.total_elapsed_seconds).filter(t => t > 0);
        if (completionTimes.length > 0) {
          avgCompletionSeconds = Math.round(completionTimes.reduce((a, b) => a + b, 0) / completionTimes.length);
          fastestCompletion = Math.min(...completionTimes);
          slowestCompletion = Math.max(...completionTimes);
        }
      }

      // Calculate average step times
      const stepTimesMap = {};
      const stepCounts = {};
      
      if (timerResults && timerResults.length > 0) {
        timerResults.forEach(result => {
          if (result.step_times && Array.isArray(result.step_times)) {
            result.step_times.forEach(step => {
              const stepName = step.step_name || `Step ${step.step_index + 1}`;
              if (!stepTimesMap[stepName]) {
                stepTimesMap[stepName] = 0;
                stepCounts[stepName] = 0;
              }
              stepTimesMap[stepName] += step.elapsed_seconds || 0;
              stepCounts[stepName]++;
            });
          }
        });
      }

      // Convert to averages
      const avgStepTimes = Object.keys(stepTimesMap).map(stepName => ({
        name: stepName,
        avgSeconds: Math.round(stepTimesMap[stepName] / stepCounts[stepName]),
        count: stepCounts[stepName],
      }));

      // Calculate streak info
      const currentStreak = routineData?.routine_streak || 0;
      
      // Calculate best streak by analyzing completion dates
      let bestStreak = currentStreak;
      let tempStreak = 0;
      const sortedDates = completedInstances.map(i => i.date).sort();
      
      for (let i = 0; i < sortedDates.length; i++) {
        if (i === 0) {
          tempStreak = 1;
        } else {
          const prevDate = new Date(sortedDates[i - 1]);
          const currDate = new Date(sortedDates[i]);
          const diffDays = Math.floor((currDate - prevDate) / (1000 * 60 * 60 * 24));
          
          if (diffDays === 1) {
            tempStreak++;
          } else {
            tempStreak = 1;
          }
        }
        bestStreak = Math.max(bestStreak, tempStreak);
      }

      // Calculate late completions (completed but marked as late)
      const lateCompletions = completedInstances.filter(i => i.late === true);
      const lateCount = lateCompletions.length;
      
      // Calculate missed instances (status is 'missed' or 'skipped')
      const missedInstances = (instances || []).filter(i => i.status === 'missed' || i.status === 'skipped');
      const missedCount = missedInstances.length;

      setStats({
        currentStreak: Math.floor(currentStreak),
        bestStreak,
        totalCompletions: completedInstances.length,
        scheduledDays,
        consistencyPercent,
        avgCompletionSeconds,
        fastestCompletion,
        slowestCompletion,
        avgStepTimes,
        timedSessions: timerResults?.length || 0,
        lateCount,
        missedCount,
      });

    } catch (error) {
      console.error('Error loading routine stats:', error);
      setStats(null);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (seconds) => {
    if (!seconds || seconds <= 0) return '--:--';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (mins >= 60) {
      const hrs = Math.floor(mins / 60);
      const remainMins = mins % 60;
      return `${hrs}h ${remainMins}m`;
    }
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getStreakIcon = (streak) => {
    if (streak >= 30) return '🔥🔥🔥';
    if (streak >= 7) return '🔥🔥';
    if (streak >= 1) return '🔥';
    return '❄️';
  };

  const getStreakColor = (streak) => {
    if (streak >= 30) return '#ff4500';
    if (streak >= 7) return '#ff6b35';
    if (streak >= 1) return '#ffa500';
    return '#888';
  };

  const getConsistencyColor = (percent) => {
    if (percent >= 80) return '#00ff88';
    if (percent >= 50) return '#00d9ff';
    if (percent >= 25) return '#ffa500';
    return '#ff4444';
  };

  if (!routine) return null;

  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <TouchableOpacity 
        style={styles.backdrop} 
        activeOpacity={1} 
        onPress={onClose}
      >
        <View style={styles.modalContainer}>
          {/* Title Bar */}
          <View style={[styles.titleBar, { borderBottomColor: accentColor + '60' }]}>
            <Text style={[styles.titleLabel, { color: accentColor }]}>
              ▸ ROUTINE STATS ◂
            </Text>
          </View>
          
          {/* Routine Name Bar */}
          <View style={styles.routineNameBar}>
            <Text style={[styles.routineName, { color: 'rgba(255,255,255,0.7)' }]} numberOfLines={1}>
              {routine.name}
            </Text>
          </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={accentColor} />
              <Text style={styles.loadingText}>Loading stats...</Text>
            </View>
          ) : stats ? (
            <ScrollView 
              style={styles.scrollView}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
            >
              {/* ===== STREAK SECTION ===== */}
              <View style={[styles.section, { borderColor: getStreakColor(stats.currentStreak) + '40' }]}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { color: getStreakColor(stats.currentStreak) }]}>
                    COMPLETION STREAK
                  </Text>
                </View>
                
                <View style={styles.streakRow}>
                  <View style={styles.streakItem}>
                    <Text style={[styles.streakValue, { color: getStreakColor(stats.currentStreak) }]}>
                      {stats.currentStreak}
                    </Text>
                    <Text style={styles.streakLabel}>Current</Text>
                  </View>
                  
                  <View style={styles.streakDivider} />
                  
                  <View style={styles.streakItem}>
                    <Text style={[styles.streakValue, { color: '#ffd700' }]}>
                      {stats.bestStreak}
                    </Text>
                    <Text style={styles.streakLabel}>Best</Text>
                  </View>
                </View>
                
                <Text style={styles.streakHint}>
                  Consecutive days completed
                </Text>
              </View>

              {/* ===== CONSISTENCY SECTION ===== */}
              <View style={[styles.section, { borderColor: getConsistencyColor(stats.consistencyPercent) + '40' }]}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { color: getConsistencyColor(stats.consistencyPercent) }]}>
                    CONSISTENCY
                  </Text>
                </View>
                
                <View style={styles.consistencyContainer}>
                  <Text style={[styles.consistencyPercent, { color: getConsistencyColor(stats.consistencyPercent) }]}>
                    {stats.consistencyPercent}%
                  </Text>
                  
                  {/* Progress Bar */}
                  <View style={styles.progressBarContainer}>
                    <View 
                      style={[
                        styles.progressBarFill, 
                        { 
                          width: `${Math.min(stats.consistencyPercent, 100)}%`,
                          backgroundColor: getConsistencyColor(stats.consistencyPercent),
                        }
                      ]} 
                    />
                  </View>
                  
                  <Text style={styles.consistencyDetail}>
                    {stats.totalCompletions} / {stats.scheduledDays} scheduled days
                  </Text>
                </View>
              </View>

              {/* ===== AVERAGE COMPLETION TIME ===== */}
              <View style={[styles.section, { borderColor: accentColor + '40' }]}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { color: accentColor }]}>
                    COMPLETION TIME
                  </Text>
                </View>
                
                {stats.timedSessions > 0 ? (
                  <>
                    <View style={styles.timeRow}>
                      <View style={styles.timeItem}>
                        <Text style={[styles.timeValue, { color: accentColor }]}>
                          {formatTime(stats.avgCompletionSeconds)}
                        </Text>
                        <Text style={styles.timeLabel}>Average</Text>
                      </View>
                      
                      <View style={styles.timeItem}>
                        <Text style={[styles.timeValue, { color: '#00ff88' }]}>
                          {formatTime(stats.fastestCompletion)}
                        </Text>
                        <Text style={styles.timeLabel}>Fastest</Text>
                      </View>
                      
                      <View style={styles.timeItem}>
                        <Text style={[styles.timeValue, { color: '#ff6b35' }]}>
                          {formatTime(stats.slowestCompletion)}
                        </Text>
                        <Text style={styles.timeLabel}>Slowest</Text>
                      </View>
                    </View>
                    
                    <Text style={styles.timeHint}>
                      Based on {stats.timedSessions} timed session{stats.timedSessions !== 1 ? 's' : ''}
                    </Text>
                  </>
                ) : (
                  <Text style={styles.noDataText}>
                    No timed sessions yet. Use Focus Mode to track timing!
                  </Text>
                )}
              </View>

              {/* ===== AVERAGE STEP TIMES ===== */}
              <View style={[styles.section, { borderColor: '#8b4aed40' }]}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { color: '#8b4aed' }]}>
                    AVERAGE STEP TIMES
                  </Text>
                </View>
                
                {stats.avgStepTimes && stats.avgStepTimes.length > 0 ? (
                  <View style={styles.stepTimesContainer}>
                    {stats.avgStepTimes.map((step, index) => (
                      <View key={index} style={styles.stepTimeRow}>
                        <View style={styles.stepInfo}>
                          <Text style={styles.stepNumber}>{index + 1}</Text>
                          <Text style={styles.stepName} numberOfLines={1}>
                            {step.name}
                          </Text>
                        </View>
                        <View style={styles.stepTimeContainer}>
                          <Text style={styles.stepTimeLabel}>AVG</Text>
                          <Text style={styles.stepTime}>
                            {formatTime(step.avgSeconds)}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={styles.noDataText}>
                    No step timing data yet. Complete routine in Focus Mode to track step times!
                  </Text>
                )}
              </View>

              {/* ===== LATE & MISSED SECTION ===== */}
              <View style={[styles.section, { borderColor: '#ffa50040' }]}>
                <View style={styles.sectionHeader}>
                  <Text style={[styles.sectionTitle, { color: '#ffa500' }]}>
                    LATE & MISSED
                  </Text>
                </View>
                
                <View style={styles.streakRow}>
                  <View style={styles.streakItem}>
                    <Text style={[styles.streakValue, { color: '#ffa500' }]}>
                      {stats.lateCount || 0}
                    </Text>
                    <Text style={styles.streakLabel}>Late</Text>
                  </View>
                  
                  <View style={styles.streakDivider} />
                  
                  <View style={styles.streakItem}>
                    <Text style={[styles.streakValue, { color: '#ff4444' }]}>
                      {stats.missedCount || 0}
                    </Text>
                    <Text style={styles.streakLabel}>Missed</Text>
                  </View>
                </View>
                
                <Text style={styles.streakHint}>
                  Late = completed after scheduled time • Missed = not completed
                </Text>
              </View>
              
              {/* Bottom padding for scroll */}
              <View style={{ height: 20 }} />
            </ScrollView>
          ) : (
            <View style={styles.noStatsContainer}>
              <Text style={styles.noStatsText}>
                No stats available yet
              </Text>
              <Text style={styles.noStatsHint}>
                Complete this routine to start tracking stats
              </Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.92)',
  },
  modalContainer: {
    width: IS_TABLET ? 560 : 340,
    maxHeight: '85%',
    backgroundColor: '#050508',
    borderRadius: 4,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
    overflow: 'hidden',
  },
  titleBar: {
    paddingVertical: IS_TABLET ? 12 : 10,
    paddingHorizontal: IS_TABLET ? 16 : 14,
    borderBottomWidth: 2,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  titleLabel: {
    fontSize: IS_TABLET ? 14 : 12,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 2,
    textAlign: 'center',
  },
  routineNameBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: IS_TABLET ? 10 : 8,
    paddingHorizontal: IS_TABLET ? 14 : 12,
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  routineName: {
    fontSize: IS_TABLET ? 12 : 11,
    fontWeight: '600',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
    flex: 1,
    textAlign: 'center',
  },
  loadingContainer: {
    padding: IS_TABLET ? 50 : 40,
    alignItems: 'center',
  },
  loadingText: {
    color: 'rgba(255,255,255,0.5)',
    marginTop: 10,
    fontSize: IS_TABLET ? 12 : 10,
    fontFamily: 'Orbitron_400Regular',
  },
  scrollView: {
    maxHeight: '100%',
  },
  scrollContent: {
    padding: IS_TABLET ? 14 : 10,
  },
  section: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 4,
    borderWidth: 1,
    padding: IS_TABLET ? 14 : 12,
    marginBottom: IS_TABLET ? 10 : 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 10 : 8,
    marginBottom: IS_TABLET ? 12 : 10,
  },
  sectionIcon: {
    fontSize: IS_TABLET ? 18 : 16,
  },
  sectionTitle: {
    fontSize: IS_TABLET ? 12 : 10,
    fontWeight: '700',
    letterSpacing: 1,
    fontFamily: 'Orbitron_700Bold',
    flex: 1,
  },
  
  // Streak styles
  streakRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: IS_TABLET ? 35 : 25,
  },
  streakItem: {
    alignItems: 'center',
  },
  streakValue: {
    fontSize: IS_TABLET ? 32 : 28,
    fontWeight: '800',
    fontFamily: 'Orbitron_800Bold',
  },
  streakLabel: {
    fontSize: IS_TABLET ? 10 : 9,
    color: 'rgba(255,255,255,0.5)',
    fontFamily: 'Orbitron_400Regular',
    marginTop: 2,
    letterSpacing: 1,
  },
  streakDivider: {
    width: 1,
    height: IS_TABLET ? 40 : 35,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  streakHint: {
    fontSize: IS_TABLET ? 9 : 8,
    color: 'rgba(255,255,255,0.35)',
    textAlign: 'center',
    marginTop: IS_TABLET ? 10 : 8,
    fontFamily: 'Orbitron_400Regular',
    letterSpacing: 0.5,
  },
  
  // Consistency styles
  consistencyContainer: {
    alignItems: 'center',
  },
  consistencyPercent: {
    fontSize: IS_TABLET ? 36 : 32,
    fontWeight: '800',
    fontFamily: 'Orbitron_800Bold',
  },
  progressBarContainer: {
    width: '100%',
    height: IS_TABLET ? 8 : 6,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 3,
    marginTop: IS_TABLET ? 10 : 8,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  consistencyDetail: {
    fontSize: IS_TABLET ? 10 : 9,
    color: 'rgba(255,255,255,0.5)',
    marginTop: IS_TABLET ? 8 : 6,
    fontFamily: 'Orbitron_400Regular',
    letterSpacing: 0.5,
  },
  
  // Time styles
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  timeItem: {
    alignItems: 'center',
    flex: 1,
  },
  timeValue: {
    fontSize: IS_TABLET ? 16 : 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  timeLabel: {
    fontSize: IS_TABLET ? 9 : 8,
    color: 'rgba(255,255,255,0.5)',
    fontFamily: 'Orbitron_400Regular',
    marginTop: 2,
    letterSpacing: 0.5,
  },
  timeHint: {
    fontSize: IS_TABLET ? 9 : 8,
    color: 'rgba(255,255,255,0.35)',
    textAlign: 'center',
    marginTop: IS_TABLET ? 10 : 8,
    fontFamily: 'Orbitron_400Regular',
    letterSpacing: 0.5,
  },
  
  // Step times styles
  stepTimesContainer: {
    gap: IS_TABLET ? 8 : 6,
  },
  stepTimeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingVertical: IS_TABLET ? 10 : 8,
    paddingHorizontal: IS_TABLET ? 12 : 10,
  },
  stepInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: IS_TABLET ? 10 : 8,
  },
  stepNumber: {
    width: IS_TABLET ? 22 : 20,
    height: IS_TABLET ? 22 : 20,
    borderRadius: IS_TABLET ? 11 : 10,
    backgroundColor: '#8b4aed20',
    color: '#8b4aed',
    fontSize: IS_TABLET ? 10 : 9,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: IS_TABLET ? 22 : 20,
    fontFamily: 'Orbitron_700Bold',
  },
  stepName: {
    fontSize: IS_TABLET ? 11 : 10,
    color: 'rgba(255,255,255,0.7)',
    flex: 1,
    fontFamily: 'Orbitron_400Regular',
  },
  stepTimeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: IS_TABLET ? 6 : 4,
  },
  stepTimeLabel: {
    fontSize: IS_TABLET ? 8 : 7,
    color: 'rgba(139,74,237,0.6)',
    fontWeight: '600',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  stepTime: {
    fontSize: IS_TABLET ? 12 : 11,
    color: '#8b4aed',
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  
  // No data styles
  noDataText: {
    fontSize: IS_TABLET ? 11 : 10,
    color: 'rgba(255,255,255,0.35)',
    textAlign: 'center',
    fontStyle: 'italic',
    fontFamily: 'Orbitron_400Regular',
  },
  noStatsContainer: {
    padding: IS_TABLET ? 50 : 40,
    alignItems: 'center',
  },
  noStatsText: {
    fontSize: IS_TABLET ? 14 : 12,
    color: 'rgba(255,255,255,0.5)',
    marginTop: IS_TABLET ? 16 : 12,
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  noStatsHint: {
    fontSize: IS_TABLET ? 10 : 9,
    color: 'rgba(255,255,255,0.35)',
    marginTop: IS_TABLET ? 8 : 6,
    textAlign: 'center',
    fontFamily: 'Orbitron_400Regular',
  },
});
