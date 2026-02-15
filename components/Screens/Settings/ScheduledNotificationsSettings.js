// components/Screens/Settings/ScheduledNotificationsSettings.js
// Reusable component for managing scheduled daily notifications

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Switch,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import scheduledNotificationService from '../../services/ScheduledNotificationService';

/**
 * ScheduledNotificationsSettings
 * UI component for toggling the 4 daily scheduled notifications:
 * - 9 AM Consistency Update
 * - 9 AM Leaderboard Update  
 * - 3 PM Block Time Challenge
 * - 6 PM Routine Reminder
 */
export default function ScheduledNotificationsSettings({ 
  theme = { 
    textPrimary: '#fff', 
    textSecondary: '#888', 
    cardBg: '#1a1a2e' 
  },
  neonColor = '#00fff7',
}) {
  const [settings, setSettings] = useState({
    enabled: true,
    consistency9am: true,
    leaderboard9am: true,
    blockTime3pm: true,
    routineReminder6pm: true,
  });
  const [isLoading, setIsLoading] = useState(true);

  // Load settings on mount
  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const loadedSettings = await scheduledNotificationService.getSettings();
      setSettings(loadedSettings);
    } catch (error) {
      console.error('Error loading notification settings:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Toggle master switch
  const toggleAllNotifications = async (value) => {
    setSettings(prev => ({ ...prev, enabled: value }));
    await scheduledNotificationService.toggleAllNotifications(value);
  };

  // Toggle individual notifications
  const toggleNotification = async (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }));
    await scheduledNotificationService.toggleNotification(key, value);
  };

  if (isLoading) {
    return null;
  }

  return (
    <View style={[styles.container, { 
      borderColor: neonColor + '40',
      backgroundColor: theme.cardBg,
    }]}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <FontAwesome5 name="bell" size={18} color={neonColor} style={styles.headerIcon} />
          <Text style={[styles.title, { color: neonColor }]}>
            DAILY NOTIFICATIONS
          </Text>
        </View>
        <Switch
          value={settings.enabled}
          onValueChange={toggleAllNotifications}
          trackColor={{ false: '#444', true: neonColor + '60' }}
          thumbColor={settings.enabled ? neonColor : '#888'}
          ios_backgroundColor="#444"
        />
      </View>

      {settings.enabled && (
        <>
          {/* 9 AM - Consistency Update */}
          <View style={styles.toggleRow}>
            <View style={styles.toggleInfo}>
              <View style={styles.timeTag}>
                <FontAwesome5 name="clock" size={10} color={neonColor} />
                <Text style={[styles.timeText, { color: neonColor }]}>9:00 AM</Text>
              </View>
              <Text style={[styles.toggleTitle, { color: theme.textPrimary }]}>
                📊 Consistency Update
              </Text>
              <Text style={[styles.toggleDesc, { color: theme.textSecondary }]}>
                "You're X% consistent... Aim for 1% more today!"
              </Text>
            </View>
            <Switch
              value={settings.consistency9am}
              onValueChange={(value) => toggleNotification('consistency9am', value)}
              trackColor={{ false: '#444', true: neonColor + '60' }}
              thumbColor={settings.consistency9am ? neonColor : '#888'}
              ios_backgroundColor="#444"
            />
          </View>

          {/* 9 AM - Leaderboard Update */}
          <View style={styles.toggleRow}>
            <View style={styles.toggleInfo}>
              <View style={styles.timeTag}>
                <FontAwesome5 name="clock" size={10} color={neonColor} />
                <Text style={[styles.timeText, { color: neonColor }]}>9:05 AM</Text>
              </View>
              <Text style={[styles.toggleTitle, { color: theme.textPrimary }]}>
                🏆 Leaderboard Update
              </Text>
              <Text style={[styles.toggleDesc, { color: theme.textSecondary }]}>
                "Your Card Vault Rank is #X, moved up/down Y spots!"
              </Text>
            </View>
            <Switch
              value={settings.leaderboard9am}
              onValueChange={(value) => toggleNotification('leaderboard9am', value)}
              trackColor={{ false: '#444', true: neonColor + '60' }}
              thumbColor={settings.leaderboard9am ? neonColor : '#888'}
              ios_backgroundColor="#444"
            />
          </View>

          {/* 3 PM - Block Time Challenge */}
          <View style={styles.toggleRow}>
            <View style={styles.toggleInfo}>
              <View style={styles.timeTag}>
                <FontAwesome5 name="clock" size={10} color={neonColor} />
                <Text style={[styles.timeText, { color: neonColor }]}>3:00 PM</Text>
              </View>
              <Text style={[styles.toggleTitle, { color: theme.textPrimary }]}>
                ⏱️ Block Time Challenge
              </Text>
              <Text style={[styles.toggleDesc, { color: theme.textSecondary }]}>
                "Your avg block time is X... Let's beat your PR!"
              </Text>
            </View>
            <Switch
              value={settings.blockTime3pm}
              onValueChange={(value) => toggleNotification('blockTime3pm', value)}
              trackColor={{ false: '#444', true: neonColor + '60' }}
              thumbColor={settings.blockTime3pm ? neonColor : '#888'}
              ios_backgroundColor="#444"
            />
          </View>

          {/* 6 PM - Routine Reminder */}
          <View style={[styles.toggleRow, { borderBottomWidth: 0 }]}>
            <View style={styles.toggleInfo}>
              <View style={styles.timeTag}>
                <FontAwesome5 name="clock" size={10} color={neonColor} />
                <Text style={[styles.timeText, { color: neonColor }]}>6:00 PM</Text>
              </View>
              <Text style={[styles.toggleTitle, { color: theme.textPrimary }]}>
                ⏰ Evening Routine Check
              </Text>
              <Text style={[styles.toggleDesc, { color: theme.textSecondary }]}>
                "Even if it's late, finish those routines!"
              </Text>
            </View>
            <Switch
              value={settings.routineReminder6pm}
              onValueChange={(value) => toggleNotification('routineReminder6pm', value)}
              trackColor={{ false: '#444', true: neonColor + '60' }}
              thumbColor={settings.routineReminder6pm ? neonColor : '#888'}
              ios_backgroundColor="#444"
            />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 16,
    marginVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIcon: {
    marginRight: 10,
  },
  title: {
    fontSize: 14,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  toggleInfo: {
    flex: 1,
    marginRight: 12,
  },
  timeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  timeText: {
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 4,
    letterSpacing: 0.5,
  },
  toggleTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  toggleDesc: {
    fontSize: 12,
    lineHeight: 16,
  },
});
