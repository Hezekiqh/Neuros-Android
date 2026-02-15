/**
 * DailyRoutineCountCard.js
 * 
 * Shows how many days the user completed 1, 2, 3, 4, 5, or 6+ routines
 * (6+ tracks days with 6 or more completed routines)
 */

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { supabase } from '../../Superbase/supabaseClient';
import { fonts } from '../../../utils/fonts';

const FONT = {
  TITLE: fonts.orbitronBold,
  REGULAR: fonts.orbitronRegular,
  BOLD: fonts.orbitronBold,
};

export default function DailyRoutineCountCard({ userId, currentBackground }) {
  const [loading, setLoading] = useState(true);
  const [countsByDay, setCountsByDay] = useState({
    0: 0,
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
    '6+': 0,
  });

  const accentColor = currentBackground?.accentColor || '#00d9ff';

  useEffect(() => {
    if (userId) {
      loadDailyRoutineCounts();
    }
  }, [userId]);

  const loadDailyRoutineCounts = async () => {
    try {
      setLoading(true);

      // Get all active routines for this user
      const { data: routines, error: routinesError } = await supabase
        .from('routines')
        .select('id')
        .eq('user_id', userId)
        .eq('is_active', true)
        .neq('type', 'distraction');

      if (routinesError) throw routinesError;

      const routineIds = routines.map(r => r.id);

      // Get all completed routine instances
      const { data: instances, error: instancesError } = await supabase
        .from('routine_instances')
        .select('date, routine_id')
        .eq('user_id', userId)
        .eq('status', 'completed')
        .in('routine_id', routineIds);

      if (instancesError) throw instancesError;

      // Group by date and count routines per day
      const dateMap = {};
      instances.forEach(instance => {
        if (!dateMap[instance.date]) {
          dateMap[instance.date] = new Set();
        }
        dateMap[instance.date].add(instance.routine_id);
      });

      // Get all dates from when first routine was created until today
      const { data: firstRoutine, error: firstRoutineError } = await supabase
        .from('routines')
        .select('created_at')
        .eq('user_id', userId)
        .eq('is_active', true)
        .neq('type', 'distraction')
        .order('created_at', { ascending: true })
        .limit(1);

      if (!firstRoutineError && firstRoutine && firstRoutine.length > 0) {
        const startDate = new Date(firstRoutine[0].created_at);
        startDate.setHours(0, 0, 0, 0);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Count days with 0 routines
        const allDates = new Set();
        for (let d = new Date(startDate); d <= today; d.setDate(d.getDate() + 1)) {
          const dateStr = d.toISOString().split('T')[0];
          allDates.add(dateStr);
        }

        // Days with completions
        const daysWithCompletions = new Set(Object.keys(dateMap));
        
        // Days with 0 completions
        const daysWithZero = allDates.size - daysWithCompletions.size;

        // Count how many days had 0, 1, 2, 3, 4, 5, or 6+ routines completed
        const counts = { 0: daysWithZero, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, '6+': 0 };
        Object.values(dateMap).forEach(routineSet => {
          const count = routineSet.size;
          if (count >= 1 && count <= 5) {
            counts[count]++;
          } else if (count >= 6) {
            counts['6+']++;
          }
        });

        setCountsByDay(counts);
      } else {
        // No routines yet
        const counts = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, '6+': 0 };
        setCountsByDay(counts);
      }
    } catch (error) {
      console.error('Error loading daily routine counts:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.card, { borderColor: accentColor }]}>
        <ActivityIndicator size="large" color={accentColor} />
      </View>
    );
  }

  // Get max count for scaling bars
  const maxCount = Math.max(...Object.values(countsByDay), 1);

  return (
    <View style={[styles.card, { borderColor: accentColor, shadowColor: accentColor }]}>
      <View style={styles.titleRow}>
        <FontAwesome5 name="calendar-check" size={14} color={accentColor} style={{ marginRight: 8 }} />
        <Text style={[styles.title, { color: accentColor, textShadowColor: accentColor }]}>
          DAILY ROUTINE COMPLETION
        </Text>
      </View>

      <Text style={styles.subtitle}>
        End of Day Total Routines Completed Results
      </Text>

      <View style={styles.barsContainer}>
        {[0, 1, 2, 3, 4, 5, '6+'].map(count => {
          const days = countsByDay[count];
          const barWidth = maxCount > 0 ? (days / maxCount) * 100 : 0;
          const isZero = count === 0;
          const barColor = isZero ? '#ff4444' : accentColor;
          // Format label: show "6+" for the 6+ category, otherwise just the number
          const displayLabel = count === '6+' ? '6+' : count;

          return (
            <View key={count} style={styles.barRow}>
              <Text style={[styles.barLabel, isZero && { color: '#ff4444' }]}>{displayLabel}</Text>
              <View style={styles.barBackground}>
                <View 
                  style={[
                    styles.barFill, 
                    { 
                      width: `${barWidth}%`,
                      backgroundColor: barColor,
                    }
                  ]} 
                />
              </View>
              <Text style={[styles.barValue, { color: barColor }]}>
                {String(days).padStart(3, ' ')} {days === 1 ? 'day' : 'days'}
              </Text>
            </View>
          );
        })}
      </View>

      {Object.values(countsByDay).every(v => v === 0) && (
        <Text style={styles.emptyText}>
          Complete routines to start tracking daily progress!
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  subtitle: {
    fontSize: 12,
    color: '#999',
    fontFamily: FONT.REGULAR,
    marginBottom: 16,
  },
  barsContainer: {
    gap: 12,
  },
  barRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  barLabel: {
    fontSize: 16,
    fontFamily: FONT.BOLD,
    color: '#fff',
    width: 28,
    textAlign: 'center',
  },
  barBackground: {
    flex: 1,
    height: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 4,
    minWidth: 2,
  },
  barValue: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    width: 80,
    textAlign: 'right',
  },
  emptyText: {
    fontSize: 12,
    color: '#999',
    fontFamily: FONT.REGULAR,
    textAlign: 'center',
    marginTop: 20,
  },
});
