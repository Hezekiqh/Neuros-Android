// components/Screens/ScreenTime/AppAttemptStats.js
// Component to show users their blocking stats

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useBackground } from '../../BackgroundContext';
import AppGroupSyncEnhanced from './AppGroupSyncEnhanced';

export default function AppAttemptStats() {
  const { currentBackground } = useBackground();
  const [stats, setStats] = useState({
    totalAttempts: 0,
    topApps: [],
    screenTime: []
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      const attemptStats = await AppGroupSyncEnhanced.getAttemptStats();
      const screenTimeStats = await AppGroupSyncEnhanced.getScreenTimeStats();
      
      setStats({
        totalAttempts: attemptStats.totalAttempts,
        topApps: attemptStats.topApps,
        screenTime: screenTimeStats.topApps
      });
    } catch (error) {
      console.error('Error loading stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatTime = (minutes) => {
    if (minutes < 60) {
      return `${minutes}m`;
    }
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header */}
      <View style={styles.header}>
        <Ionicons name="stats-chart" size={32} color={currentBackground.accentColor} />
        <Text style={[styles.title, { color: currentBackground.accentColor }]}>
          YOUR BLOCKING STATS
        </Text>
      </View>

      {/* Total Attempts Today */}
      <View style={[styles.card, { borderColor: currentBackground.accentColor + '40' }]}>
        <View style={styles.cardHeader}>
          <Ionicons name="lock-closed" size={24} color={currentBackground.accentColor} />
          <Text style={[styles.cardTitle, { color: currentBackground.accentColor }]}>
            BLOCKS TODAY
          </Text>
        </View>
        <Text style={[styles.bigNumber, { color: currentBackground.accentColor }]}>
          {stats.totalAttempts}
        </Text>
        <Text style={[styles.subtitle, { color: currentBackground.accentColor + '80' }]}>
          {stats.totalAttempts === 0 
            ? 'No blocked attempts yet today'
            : stats.totalAttempts === 1 
            ? 'App blocked once - stay strong!'
            : `Times you stayed focused today 💪`
          }
        </Text>
      </View>

      {/* Most Attempted Apps */}
      {stats.topApps.length > 0 && (
        <View style={[styles.card, { borderColor: currentBackground.accentColor + '40' }]}>
          <View style={styles.cardHeader}>
            <Ionicons name="apps" size={24} color={currentBackground.accentColor} />
            <Text style={[styles.cardTitle, { color: currentBackground.accentColor }]}>
              MOST ATTEMPTED
            </Text>
          </View>
          
          {stats.topApps.map((app, index) => (
            <View key={app.name} style={styles.appRow}>
              <View style={styles.appRowLeft}>
                <Text style={[styles.rank, { color: currentBackground.accentColor }]}>
                  #{index + 1}
                </Text>
                <Text style={[styles.appName, { color: currentBackground.accentColor }]}>
                  {app.name}
                </Text>
              </View>
              <View style={[styles.attemptBadge, { 
                backgroundColor: currentBackground.accentColor + '20',
                borderColor: currentBackground.accentColor
              }]}>
                <Text style={[styles.attemptCount, { color: currentBackground.accentColor }]}>
                  {app.attempts}x
                </Text>
              </View>
            </View>
          ))}

          <Text style={[styles.insight, { color: currentBackground.accentColor + '60' }]}>
            💡 These are your biggest distractions
          </Text>
        </View>
      )}

      {/* Screen Time Stats */}
      {stats.screenTime.length > 0 && (
        <View style={[styles.card, { borderColor: currentBackground.accentColor + '40' }]}>
          <View style={styles.cardHeader}>
            <Ionicons name="time" size={24} color={currentBackground.accentColor} />
            <Text style={[styles.cardTitle, { color: currentBackground.accentColor }]}>
              TOP SCREEN TIME
            </Text>
          </View>
          
          {stats.screenTime.map((app, index) => (
            <View key={app.name} style={styles.appRow}>
              <View style={styles.appRowLeft}>
                <Text style={[styles.rank, { color: currentBackground.accentColor }]}>
                  #{index + 1}
                </Text>
                <Text style={[styles.appName, { color: currentBackground.accentColor }]}>
                  {app.name}
                </Text>
              </View>
              <View style={[styles.timeBadge, { 
                backgroundColor: currentBackground.accentColor + '20',
                borderColor: currentBackground.accentColor
              }]}>
                <Text style={[styles.timeValue, { color: currentBackground.accentColor }]}>
                  {formatTime(app.minutes)}
                </Text>
              </View>
            </View>
          ))}

          <Text style={[styles.insight, { color: currentBackground.accentColor + '60' }]}>
            ⏰ Time spent when unlocked
          </Text>
        </View>
      )}

      {/* Insights */}
      <View style={[styles.insightsCard, { 
        backgroundColor: currentBackground.accentColor + '10',
        borderColor: currentBackground.accentColor + '40'
      }]}>
        <Text style={[styles.insightTitle, { color: currentBackground.accentColor }]}>
          📊 INSIGHTS
        </Text>
        
        {stats.totalAttempts === 0 ? (
          <Text style={[styles.insightText, { color: currentBackground.accentColor + '80' }]}>
            Start your day strong! Enable blocking to track your focus.
          </Text>
        ) : stats.totalAttempts < 5 ? (
          <Text style={[styles.insightText, { color: currentBackground.accentColor + '80' }]}>
            Great job! You've resisted {stats.totalAttempts} distraction{stats.totalAttempts !== 1 ? 's' : ''} today.
          </Text>
        ) : stats.totalAttempts < 15 ? (
          <Text style={[styles.insightText, { color: currentBackground.accentColor + '80' }]}>
            {stats.topApps.length > 0 && `${stats.topApps[0].name} is your main distraction. `}
            Consider longer focus blocks to reduce interruptions.
          </Text>
        ) : (
          <Text style={[styles.insightText, { color: currentBackground.accentColor + '80' }]}>
            {stats.totalAttempts} blocked attempts show strong habits forming. 
            {stats.topApps.length > 0 && ` Focus on replacing ${stats.topApps[0].name} time with productive actions.`}
          </Text>
        )}
      </View>

      {/* Refresh Button */}
      <TouchableOpacity
        style={[styles.refreshButton, { 
          backgroundColor: currentBackground.accentColor + '20',
          borderColor: currentBackground.accentColor
        }]}
        onPress={loadStats}
      >
        <Ionicons name="refresh" size={20} color={currentBackground.accentColor} />
        <Text style={[styles.refreshText, { color: currentBackground.accentColor }]}>
          REFRESH STATS
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
    paddingTop: 40,
    paddingBottom: 100,
  },
  header: {
    alignItems: 'center',
    marginBottom: 30,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    marginTop: 12,
    letterSpacing: 2,
  },
  card: {
    backgroundColor: 'rgba(0,30,60,0.4)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  bigNumber: {
    fontSize: 64,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    textAlign: 'center',
    marginVertical: 16,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  appRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  appRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    flex: 1,
  },
  rank: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    width: 40,
  },
  appName: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  attemptBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  attemptCount: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  timeBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  timeValue: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  insight: {
    fontSize: 13,
    marginTop: 12,
    fontStyle: 'italic',
  },
  insightsCard: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
  },
  insightTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    marginBottom: 12,
    letterSpacing: 1,
  },
  insightText: {
    fontSize: 15,
    lineHeight: 22,
  },
  refreshButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
  },
  refreshText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
});