/**
 * LocationRankingsCard.js
 * 
 * Shows routine locations ranked by completion rate.
 * Displays visual comparison of where the user completes routines most consistently.
 */

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { supabase } from '../../Superbase/supabaseClient';

export default function LocationRankingsCard({ userId, currentBackground = {} }) {
  const [loading, setLoading] = useState(true);
  const [locationRankings, setLocationRankings] = useState([]);
  const [isExpanded, setIsExpanded] = useState(true);

  const accentColor = currentBackground?.accentColor || '#00d9ff';

  useEffect(() => {
    if (userId) {
      loadLocationRankings();
    }
  }, [userId]);

  const loadLocationRankings = async () => {
    try {
      setLoading(true);


      // Get all active routines for this user
      const { data: routines, error: routinesError } = await supabase
        .from('routines')
        .select('id, location, active_days, name, created_at, stats_start_date')
        .eq('user_id', userId)
        .eq('is_active', true)
        .neq('type', 'distraction');

      if (routinesError) throw routinesError;
      

      if (!routines || routines.length === 0) {
        setLocationRankings([]);
        setLoading(false);
        return;
      }

      const routineIds = routines.map(r => r.id);

      // Get all activity logs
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

      // Calculate stats per location
      const locationStats = {};

      routines.forEach(routine => {
        const location = routine.location || 'unknown';
        if (!locationStats[location]) {
          locationStats[location] = {
            locationId: location,
            totalScheduled: 0,
            totalCompleted: 0,
            totalXP: 0,
            routineIds: [],
            completionDates: [],
          };
        }

        locationStats[location].routineIds.push(routine.id);
        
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
          
          locationStats[location].totalScheduled += scheduledCount;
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
            locationStats[location].totalScheduled += daysDiff;
          }
          
        }
      });
      

      // Process completions from activity_log
      logs?.forEach(log => {
        const routine = routines.find(r => r.id === log.reference_id);
        if (!routine) {
          return;
        }

        const location = routine.location || 'unknown';
        if (locationStats[location]) {
          locationStats[location].totalCompleted++;
          locationStats[location].totalXP += (log.xp_earned || 0);
          if (log.completion_date && !locationStats[location].completionDates.includes(log.completion_date)) {
            locationStats[location].completionDates.push(log.completion_date);
          }
        }
      });

      // Also process completions from routine_instances
      instances?.forEach(instance => {
        const routine = routines.find(r => r.id === instance.routine_id);
        if (!routine) return;

        const location = routine.location || 'unknown';
        if (locationStats[location]) {
          // Only add if not already counted from activity_log
          const dateStr = instance.date;
          if (dateStr && !locationStats[location].completionDates.includes(dateStr)) {
            locationStats[location].totalCompleted++;
            locationStats[location].completionDates.push(dateStr);
          }
        }
      });
      

      // Calculate completion rates
      const rankings = Object.values(locationStats).map(stat => {
        const completionRate = stat.totalScheduled > 0 
          ? Math.round((stat.totalCompleted / stat.totalScheduled) * 100)
          : 0;

        const locationName = stat.locationId ? String(stat.locationId).toUpperCase() : 'UNKNOWN';
        const locationIcon = getLocationIcon(stat.locationId);

        return {
          locationId: stat.locationId,
          name: locationName,
          icon: locationIcon,
          completionRate,
          totalCompleted: stat.totalCompleted,
          totalScheduled: stat.totalScheduled,
          totalXP: stat.totalXP,
          color: getLocationColor(completionRate),
        };
      });

      // Add all possible locations that aren't already in the list
      const allLocations = ['home', 'work', 'school', 'gym', 'out', 'other'];
      const existingLocationIds = rankings.map(r => r.locationId);
      
      allLocations.forEach(locationId => {
        if (!existingLocationIds.includes(locationId)) {
          rankings.push({
            locationId,
            name: locationId.toUpperCase(),
            icon: getLocationIcon(locationId),
            completionRate: 0,
            totalCompleted: 0,
            totalScheduled: 0,
            totalXP: 0,
            color: '#666666', // Gray for unused locations
            isEmpty: true, // Flag to show different message
          });
        }
      });

      // Sort by completion rate (highest first), then by name for 0% locations
      rankings.sort((a, b) => {
        // Prioritize red (needs work) items to show at top for visibility
        const aIsRed = a.color === '#ff3333' && !a.isEmpty;
        const bIsRed = b.color === '#ff3333' && !b.isEmpty;
        
        // If one is red and needs work, prioritize it
        if (aIsRed && !bIsRed) return -1;
        if (!aIsRed && bIsRed) return 1;
        
        // Then sort by completion rate (highest first)
        if (b.completionRate !== a.completionRate) {
          return b.completionRate - a.completionRate;
        }
        
        // Finally sort alphabetically for ties
        return a.name.localeCompare(b.name);
      });

      setLocationRankings(rankings);
    } catch (error) {
      console.error('❌ [LOCATION RANKINGS] Error loading location rankings:', error);
    } finally {
      setLoading(false);
    }
  };

  const getLocationColor = (rate) => {
    if (rate >= 90) return '#00ff88'; // Excellent - Green
    if (rate >= 75) return '#00d9ff'; // Good - Cyan
    if (rate >= 60) return '#ffb800'; // Okay - Yellow
    if (rate >= 40) return '#ff8800'; // Fair - Orange
    return '#ff3333'; // Needs Work - Red
  };

  const getLocationIcon = (locationId) => {
    const iconMap = {
      'home': 'home',
      'work': 'briefcase',
      'school': 'graduation-cap',
      'gym': 'dumbbell',
      'out': 'walking',
      'other': 'map-marker-alt',
      'unknown': 'question-circle',
    };
    return iconMap[locationId?.toLowerCase()] || 'map-marker-alt';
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
          Loading Location Rankings...
        </Text>
      </View>
    );
  }

  if (locationRankings.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <FontAwesome5 name="map-marker-alt" size={48} color="#666" />
        <Text style={styles.emptyText}>
          Complete routines to see location rankings!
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
          <FontAwesome5 name="map-marker-alt" size={20} color="#ffffff" style={{ marginRight: 12 }} />
          <Text style={[styles.title, { color: '#ffffff' }]}>
            LOCATION RANKINGS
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
            Routine locations ranked by completion rate
          </Text>

          <View style={styles.rankingsContainer}>
            {locationRankings.map((location, index) => (
              <View 
                key={location.locationId} 
                style={[
                  styles.rankingRow,
                  { borderLeftColor: location.color }
                ]}
              >
                <View style={styles.rankLeft}>
                  <View style={[styles.iconContainer, { backgroundColor: `${location.color}20` }]}>
                    <FontAwesome5 
                      name={location.icon} 
                      size={20} 
                      color={location.color} 
                    />
                  </View>
                  <View style={styles.locationInfo}>
                    <Text style={[styles.locationName, { color: location.color }]}>
                      {location.name}
                    </Text>
                    <View style={styles.progressBarContainer}>
                      <View 
                        style={[
                          styles.progressBar,
                          { 
                            width: `${location.completionRate}%`,
                            backgroundColor: location.color 
                          }
                        ]}
                      />
                    </View>
                  </View>
                </View>

                <View style={styles.rankRight}>
                  <Text style={[styles.completionRate, { color: location.color }]}>
                    {location.completionRate}%
                  </Text>
                  {location.isEmpty ? (
                    <Text style={[styles.emptyLocationText, { color: location.color }]}>
                      No routines at this location
                    </Text>
                  ) : (
                    <>
                      <Text style={[styles.completionCount, { color: location.color }]}>
                        {location.totalCompleted}/{location.totalScheduled}
                      </Text>
                      <Text style={[styles.rateLabel, { color: location.color }]}>
                        {getPerformanceLabel(location.completionRate).toUpperCase()}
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
  locationInfo: {
    flex: 1,
  },
  locationName: {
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
  emptyLocationText: {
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
