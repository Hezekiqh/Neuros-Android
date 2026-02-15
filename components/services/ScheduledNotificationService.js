// components/services/ScheduledNotificationService.js
// Centralized service for daily scheduled notifications

import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../Superbase/supabaseClient';

// Storage keys
const STORAGE_KEYS = {
  NOTIFICATION_SETTINGS: 'notification_settings',
  YESTERDAY_RANK: 'leaderboard_yesterday_rank',
  BLOCK_TIME_PR: 'block_time_personal_record',
};

// Notification identifiers (matching the 5 notification types)
const NOTIFICATION_IDS = {
  LEADERBOARD_UPDATE: 'daily_leaderboard_9am',
  THREE_DAY_CONSISTENCY: 'daily_consistency_9am',
  LATE_ROUTINE_ALERTS: 'daily_routine_reminder_6pm',
  APP_BLOCK_RECORD: 'app_block_record',
  PROMISE_OVERDUE: 'promise_overdue_reminder',
};

/**
 * ScheduledNotificationService
 * Manages 5 notification types:
 * 1. Leaderboard Update (9 AM) - "Your Card Vault Rank is X, you moved up/down Y spots since yesterday"
 * 2. 3-Day Consistency (9 AM) - "You're X% consistent... Aim for 1% more today!"
 * 3. Late Routine Alerts (6 PM) - "Your X Routine is Past Due. Better late than never!"
 * 4. App Block Record (Event-triggered) - "You beat your longest app block session! Way to go!"
 * 5. Promise Overdue (8 PM) - "Your Promise X is overdue. Don't forget your Promises!"
 */
class ScheduledNotificationService {
  constructor() {
    this.userId = null;
    this.isInitialized = false;
  }

  /**
   * Initialize the service with user ID
   */
  async initialize(userId) {
    this.userId = userId;
    this.isInitialized = true;
    
    // Load and schedule notifications based on saved settings
    const settings = await this.getSettings();
    if (settings.enabled) {
      await this.scheduleAllNotifications();
    }
    
    return { success: true };
  }

  /**
   * Get current notification settings
   */
  async getSettings() {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATION_SETTINGS);
      if (stored) {
        return JSON.parse(stored);
      }
      // Default settings - all enabled (matching CommunityHub.js keys)
      return {
        leaderboardUpdate: true,
        threeDayConsistency: true,
        lateRoutineAlerts: true,
        appBlockRecord: true,
        promiseOverdue: true,
      };
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error loading settings:', error);
      return { leaderboardUpdate: true, threeDayConsistency: true, lateRoutineAlerts: true, appBlockRecord: true, promiseOverdue: true };
    }
  }

  /**
   * Save notification settings
   */
  async saveSettings(settings) {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.NOTIFICATION_SETTINGS, JSON.stringify(settings));
      return { success: true };
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error saving settings:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Toggle all notifications on/off
   */
  async toggleAllNotifications(enabled) {
    const settings = await this.getSettings();
    settings.leaderboardUpdate = enabled;
    settings.threeDayConsistency = enabled;
    settings.lateRoutineAlerts = enabled;
    settings.appBlockRecord = enabled;
    settings.promiseOverdue = enabled;
    await this.saveSettings(settings);
    
    if (enabled) {
      await this.scheduleAllNotifications();
    } else {
      await this.cancelAllNotifications();
    }
    
    return { success: true };
  }

  /**
   * Toggle individual notification type
   */
  async toggleNotification(type, enabled) {
    const settings = await this.getSettings();
    settings[type] = enabled;
    await this.saveSettings(settings);
    
    // Reschedule to apply changes
    await this.scheduleAllNotifications();
    
    return { success: true };
  }

  /**
   * Cancel all scheduled notifications
   */
  async cancelAllNotifications() {
    try {
      const scheduledNotifications = await Notifications.getAllScheduledNotificationsAsync();
      const ourIds = Object.values(NOTIFICATION_IDS);
      
      for (const notification of scheduledNotifications) {
        if (ourIds.includes(notification.content.data?.notificationId)) {
          await Notifications.cancelScheduledNotificationAsync(notification.identifier);
        }
      }
      
      console.log('✅ [ScheduledNotifications] All notifications cancelled');
      return { success: true };
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error cancelling notifications:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Cancel a specific notification by type
   */
  async cancelNotification(notificationId) {
    try {
      const scheduledNotifications = await Notifications.getAllScheduledNotificationsAsync();
      
      for (const notification of scheduledNotifications) {
        if (notification.content.data?.notificationId === notificationId) {
          await Notifications.cancelScheduledNotificationAsync(notification.identifier);
        }
      }
      
      return { success: true };
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error cancelling notification:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Schedule all enabled notifications
   */
  async scheduleAllNotifications() {
    if (!this.userId) {
      console.log('⏭️ [ScheduledNotifications] No user ID, skipping scheduling');
      return { success: false, error: 'No user ID' };
    }
    
    try {
      // Cancel existing first
      await this.cancelAllNotifications();
      
      const settings = await this.getSettings();
      
      // Schedule each enabled notification
      if (settings.leaderboardUpdate) {
        await this.scheduleLeaderboardNotification();
      }
      if (settings.threeDayConsistency) {
        await this.scheduleConsistencyNotification();
      }
      if (settings.lateRoutineAlerts) {
        await this.scheduleLateRoutineNotification();
      }
      if (settings.promiseOverdue) {
        await this.schedulePromiseOverdueNotification();
      }
      // Note: appBlockRecord is event-triggered, not scheduled daily
      
      console.log('✅ [ScheduledNotifications] All notifications scheduled');
      return { success: true };
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error scheduling notifications:', error);
      return { success: false, error: error.message };
    }
  }

  // ============================================
  // 9 AM - 3-DAY CONSISTENCY NOTIFICATION
  // ============================================
  
  /**
   * Calculate 3-day consistency percentage
   */
  async calculateThreeDayConsistency() {
    if (!this.userId) return 0;
    
    try {
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 3);
      
      // Get activity logs for the period
      const { data: logs, error } = await supabase
        .from('activity_log')
        .select('completion_date')
        .eq('user_id', this.userId)
        .gte('completion_date', startDate.toISOString().split('T')[0])
        .lte('completion_date', endDate.toISOString().split('T')[0]);

      if (error) throw error;

      // Count unique active days
      const activeDays = new Set(logs?.map(l => l.completion_date).filter(Boolean)).size;
      const consistency = Math.round((activeDays / 3) * 100);
      
      return Math.min(consistency, 100);
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error calculating consistency:', error);
      return 0;
    }
  }

  /**
   * Schedule 9 AM 3-Day Consistency notification
   * "Your 3 Day Consistency is X%. Let's aim for 1% higher today!"
   */
  async scheduleConsistencyNotification() {
    try {
      const consistency = await this.calculateThreeDayConsistency();
      const targetConsistency = Math.min(consistency + 1, 100);
      
      let emoji = '📊';
      let encouragement = `Let's aim for ${targetConsistency}% today!`;
      
      if (consistency >= 90) {
        emoji = '🔥';
        encouragement = "You're on fire! Keep the streak alive!";
      } else if (consistency >= 70) {
        emoji = '💪';
        encouragement = `Push for ${targetConsistency}% today!`;
      } else if (consistency >= 50) {
        emoji = '📈';
        encouragement = `Let's aim for ${targetConsistency}% today! You got this!`;
      } else {
        emoji = '🌟';
        encouragement = "Today is a fresh start! Let's build that consistency!";
      }

      await Notifications.scheduleNotificationAsync({
        content: {
          title: `${emoji} 3-Day Consistency`,
          body: `Your 3-Day Consistency is ${consistency}%. ${encouragement}`,
          sound: true,
          data: { 
            notificationId: NOTIFICATION_IDS.THREE_DAY_CONSISTENCY,
            type: 'consistency_update',
          },
        },
        trigger: {
          hour: 9,
          minute: 0,
          repeats: true,
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
        },
      });

      console.log('✅ [ScheduledNotifications] 9 AM Consistency notification scheduled');
      return { success: true };
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error scheduling consistency notification:', error);
      return { success: false, error: error.message };
    }
  }

  // ============================================
  // 9 AM - LEADERBOARD NOTIFICATION
  // ============================================

  /**
   * Get user's current leaderboard rank
   */
  async getCurrentRank() {
    if (!this.userId) return null;
    
    try {
      // Get all users ordered by total_cards descending
      const { data: profiles, error } = await supabase
        .from('profiles')
        .select('id, total_cards')
        .order('total_cards', { ascending: false });

      if (error) throw error;

      const rank = profiles.findIndex(p => p.id === this.userId) + 1;
      return rank > 0 ? rank : null;
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error getting rank:', error);
      return null;
    }
  }

  /**
   * Get yesterday's rank from storage
   */
  async getYesterdayRank() {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEYS.YESTERDAY_RANK);
      if (stored) {
        const data = JSON.parse(stored);
        // Check if it's from yesterday
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = yesterday.toDateString();
        
        if (data.date === yesterdayStr) {
          return data.rank;
        }
      }
      return null;
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error getting yesterday rank:', error);
      return null;
    }
  }

  /**
   * Save today's rank for tomorrow's comparison
   */
  async saveTodayRank(rank) {
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.YESTERDAY_RANK, JSON.stringify({
        rank,
        date: new Date().toDateString(),
      }));
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error saving today rank:', error);
    }
  }

  /**
   * Schedule 9 AM leaderboard notification
   * "You are ranked X on the Global Card Vault Leaderboard. Yesterday you were ranked Y."
   */
  async scheduleLeaderboardNotification() {
    try {
      const currentRank = await this.getCurrentRank();
      const yesterdayRank = await this.getYesterdayRank();
      
      // Save current rank for tomorrow
      if (currentRank) {
        await this.saveTodayRank(currentRank);
      }
      
      let body = '';
      let emoji = '🏆';
      
      if (!currentRank) {
        body = "Check your Card Vault ranking! Collect more cards to climb the leaderboard!";
      } else if (!yesterdayRank) {
        body = `You are ranked #${currentRank} on the Global Card Vault Leaderboard! Keep collecting!`;
      } else {
        const movement = yesterdayRank - currentRank;
        
        if (movement > 0) {
          emoji = '🚀';
          body = `You are ranked #${currentRank} on the Global Card Vault Leaderboard. Yesterday you were #${yesterdayRank}. You moved UP ${movement}! 🎉`;
        } else if (movement < 0) {
          emoji = '📉';
          body = `You are ranked #${currentRank} on the Global Card Vault Leaderboard. Yesterday you were #${yesterdayRank}. Time to collect more cards!`;
        } else {
          emoji = '🎯';
          body = `You are ranked #${currentRank} on the Global Card Vault Leaderboard. Holding steady!`;
        }
      }

      await Notifications.scheduleNotificationAsync({
        content: {
          title: `${emoji} Leaderboard Update`,
          body,
          sound: true,
          data: { 
            notificationId: NOTIFICATION_IDS.LEADERBOARD_UPDATE,
            type: 'leaderboard_update',
          },
        },
        trigger: {
          hour: 9,
          minute: 5, // 9:05 AM to stagger from consistency notification
          repeats: true,
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
        },
      });

      console.log('✅ [ScheduledNotifications] 9 AM Leaderboard notification scheduled');
      return { success: true };
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error scheduling leaderboard notification:', error);
      return { success: false, error: error.message };
    }
  }

  // ============================================
  // 6 PM - LATE ROUTINE ALERTS
  // ============================================

  /**
   * Get list of incomplete routines for today with names
   */
  async getIncompleteRoutines() {
    if (!this.userId) return [];
    
    try {
      const today = new Date().toISOString().split('T')[0];
      
      // Get user's active routines
      const { data: routines, error: routinesError } = await supabase
        .from('routines')
        .select('id, name')
        .eq('user_id', this.userId)
        .eq('active', true);

      if (routinesError) throw routinesError;

      if (!routines || routines.length === 0) return [];

      // Get completed routines for today
      const { data: completed, error: completedError } = await supabase
        .from('routine_instances')
        .select('routine_id')
        .eq('user_id', this.userId)
        .eq('date', today)
        .eq('status', 'completed');

      if (completedError) throw completedError;

      const completedIds = new Set(completed?.map(c => c.routine_id) || []);
      const incompleteRoutines = routines.filter(r => !completedIds.has(r.id));

      return incompleteRoutines;
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error getting incomplete routines:', error);
      return [];
    }
  }

  /**
   * Schedule 6 PM Late Routine Alert
   * "Your X Routine is Past Due. Better late than never!"
   */
  async scheduleLateRoutineNotification() {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '⏰ Late Routine Alert',
          body: "You have routines that are past due. Better late than never! 💪",
          sound: true,
          data: { 
            notificationId: NOTIFICATION_IDS.LATE_ROUTINE_ALERTS,
            type: 'late_routine_alert',
          },
        },
        trigger: {
          hour: 18, // 6 PM
          minute: 0,
          repeats: true,
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
        },
      });

      console.log('✅ [ScheduledNotifications] 6 PM Late Routine notification scheduled');
      return { success: true };
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error scheduling late routine notification:', error);
      return { success: false, error: error.message };
    }
  }

  // ============================================
  // 8 PM - PROMISE OVERDUE REMINDER
  // ============================================

  /**
   * Get list of overdue promises
   */
  async getOverduePromises() {
    if (!this.userId) return [];
    
    try {
      const today = new Date().toISOString().split('T')[0];
      
      // Get user's active promises that are overdue
      const { data: promises, error } = await supabase
        .from('promises')
        .select('id, name, due_date')
        .eq('user_id', this.userId)
        .eq('status', 'active')
        .lt('due_date', today);

      if (error) throw error;

      return promises || [];
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error getting overdue promises:', error);
      return [];
    }
  }

  /**
   * Schedule 8 PM Objective Overdue notification
   * "Your Objective X is overdue. Don't Forget your Objectives!"
   */
  async schedulePromiseOverdueNotification() {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '💜 Objective Reminder',
          body: "Don't forget your objectives! Check for any that need attention.",
          sound: true,
          data: { 
            notificationId: NOTIFICATION_IDS.PROMISE_OVERDUE,
            type: 'promise_overdue',
          },
        },
        trigger: {
          hour: 20, // 8 PM
          minute: 0,
          repeats: true,
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
        },
      });

      console.log('✅ [ScheduledNotifications] 8 PM Promise Overdue notification scheduled');
      return { success: true };
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error scheduling promise overdue notification:', error);
      return { success: false, error: error.message };
    }
  }

  // ============================================
  // APP BLOCK RECORD - EVENT-TRIGGERED
  // ============================================

  /**
   * Trigger App Block Record notification immediately
   * Called when user beats their longest app block session
   * "You beat your longest app block session! Way to go!"
   */
  async triggerAppBlockRecordNotification(newRecordMinutes) {
    try {
      const settings = await this.getSettings();
      if (!settings.appBlockRecord) {
        console.log('⏭️ [ScheduledNotifications] App Block Record notifications disabled');
        return { success: false, reason: 'disabled' };
      }

      const timeStr = newRecordMinutes >= 60 
        ? `${Math.floor(newRecordMinutes / 60)}h ${newRecordMinutes % 60}m`
        : `${newRecordMinutes} minutes`;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: '🏆 New Personal Record!',
          body: `You beat your longest app block session! ${timeStr} of pure focus! Way to go! 🎉`,
          sound: true,
          data: { 
            notificationId: NOTIFICATION_IDS.APP_BLOCK_RECORD,
            type: 'app_block_record',
            recordMinutes: newRecordMinutes,
          },
        },
        trigger: null, // Immediate notification
      });

      console.log('✅ [ScheduledNotifications] App Block Record notification sent');
      return { success: true };
    } catch (error) {
      console.error('❌ [ScheduledNotifications] Error sending app block record notification:', error);
      return { success: false, error: error.message };
    }
  }

  // ============================================
  // DYNAMIC NOTIFICATION UPDATES
  // ============================================

  /**
   * Update notifications with fresh data
   * Call this periodically to keep notification content current
   */
  async refreshNotificationContent() {
    // Re-schedule all to update their content
    await this.scheduleAllNotifications();
  }
}

// Export singleton instance
const scheduledNotificationService = new ScheduledNotificationService();
export default scheduledNotificationService;

// Export notification IDs for external use
export { NOTIFICATION_IDS, STORAGE_KEYS };
