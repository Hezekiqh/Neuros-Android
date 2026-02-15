// components/services/NotificationService.js
// Centralized notification service for scheduling and managing all app notifications

import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Storage keys for notification IDs
const NOTIFICATION_KEYS = {
  ROUTINE_REMINDERS: 'notification_routine_reminders',
  STREAK_ALERTS: 'notification_streak_alerts',
  DAILY_CHECKIN: 'notification_daily_checkin',
  SESSION_END: 'notification_session_end',
  SCHEDULED_IDS: 'notification_scheduled_ids',
};

// ============================================
// NOTIFICATION SERVICE
// ============================================

class NotificationService {
  constructor() {
    this.isInitialized = false;
  }

  // ============================================
  // INITIALIZATION & PERMISSIONS
  // ============================================

  /**
   * Initialize the notification service and request permissions
   * Call this once when app starts
   */
  async initialize() {
    if (this.isInitialized) return { success: true };

    try {
      // Configure how notifications appear when app is in foreground
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
        }),
      });

      // Request permissions
      const permissionResult = await this.requestPermissions();
      
      if (permissionResult.granted) {
        this.isInitialized = true;
      }

      return permissionResult;
    } catch (error) {
      console.error('❌ NotificationService initialization failed:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Request notification permissions from the user
   */
  async requestPermissions() {
    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        return { granted: false, status: finalStatus };
      }

      return { granted: true, status: finalStatus };
    } catch (error) {
      console.error('Error requesting permissions:', error);
      return { granted: false, error: error.message };
    }
  }

  // ============================================
  // CORE SCHEDULING METHODS
  // ============================================

  /**
   * Schedule a notification after a delay (in seconds)
   */
  async scheduleAfterDelay(options) {
    const {
      title,
      body,
      data = {},
      seconds,
      sound = true,
      badge = null,
      categoryId = null,
    } = options;

    try {
      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data,
          sound,
          badge,
          ...(categoryId && { categoryIdentifier: categoryId }),
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger: {
          seconds,
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        },
      });

      return { success: true, notificationId };
    } catch (error) {
      console.error('Error scheduling notification:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Schedule a notification at a specific time
   */
  async scheduleAtTime(options) {
    const {
      title,
      body,
      data = {},
      date, // Date object or ISO string
      sound = true,
      badge = null,
    } = options;

    try {
      const triggerDate = typeof date === 'string' ? new Date(date) : date;
      
      // Don't schedule if the time has already passed
      if (triggerDate <= new Date()) {
        return { success: false, error: 'Time has already passed' };
      }

      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data,
          sound,
          badge,
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger: {
          date: triggerDate,
          type: Notifications.SchedulableTriggerInputTypes.DATE,
        },
      });

      return { success: true, notificationId };
    } catch (error) {
      console.error('Error scheduling notification:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Schedule a daily recurring notification
   */
  async scheduleDailyReminder(options) {
    const {
      title,
      body,
      data = {},
      hour, // 0-23
      minute = 0, // 0-59
      sound = true,
      identifier = null, // Custom ID to track this notification
    } = options;

    try {
      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data,
          sound,
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger: {
          hour,
          minute,
          repeats: true,
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
        },
      });

      // Store the ID if an identifier was provided
      if (identifier) {
        await this.storeNotificationId(identifier, notificationId);
      }

      return { success: true, notificationId };
    } catch (error) {
      console.error('Error scheduling daily notification:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Schedule a weekly recurring notification
   */
  async scheduleWeeklyReminder(options) {
    const {
      title,
      body,
      data = {},
      weekday, // 1 = Sunday, 2 = Monday, ... 7 = Saturday
      hour,
      minute = 0,
      sound = true,
      identifier = null,
    } = options;

    try {
      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data,
          sound,
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger: {
          weekday,
          hour,
          minute,
          repeats: true,
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        },
      });

      if (identifier) {
        await this.storeNotificationId(identifier, notificationId);
      }

      const days = ['', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      return { success: true, notificationId };
    } catch (error) {
      console.error('Error scheduling weekly notification:', error);
      return { success: false, error: error.message };
    }
  }

  // ============================================
  // PRE-BUILT NOTIFICATION TYPES
  // ============================================

  /**
   * 🎉 Achievement/Reward notification - fires immediately
   */
  async sendAchievementNotification(options) {
    const {
      title = '🎉 Achievement Unlocked!',
      message,
      achievementType = 'general',
    } = options;

    return this.scheduleAfterDelay({
      title,
      body: message,
      data: { type: 'achievement', achievementType },
      seconds: 1, // Immediate
    });
  }

  /**
   * ⏱️ Screen Time Session End notification
   */
  async scheduleSessionEndNotification(endTimeMs) {
    const secondsUntilEnd = Math.max(1, Math.floor((endTimeMs - Date.now()) / 1000));
    
    // Cancel any existing session notification
    await this.cancelNotificationByIdentifier('session_end');
    
    const result = await this.scheduleAfterDelay({
      title: '⏱️ Screen Time Session Ended',
      body: 'Your screen time session has ended. Time to get back to your routines!',
      data: { type: 'session_end' },
      seconds: secondsUntilEnd,
    });

    if (result.success) {
      await this.storeNotificationId('session_end', result.notificationId);
    }

    return result;
  }

  /**
   * 🔥 Streak reminder notification
   */
  async scheduleStreakReminder(options) {
    const {
      streakCount,
      hour = 20, // 8 PM default
      minute = 0,
    } = options;

    // Cancel existing streak reminder
    await this.cancelNotificationByIdentifier('streak_reminder');

    const result = await this.scheduleDailyReminder({
      title: '🔥 Don\'t Break Your Streak!',
      body: `You're on a ${streakCount}-day streak! Complete a routine to keep it going.`,
      data: { type: 'streak_reminder', streakCount },
      hour,
      minute,
      identifier: 'streak_reminder',
    });

    return result;
  }

  /**
   * ⏰ Routine reminder notification
   */
  async scheduleRoutineReminder(options) {
    const {
      routineName,
      routineId,
      hour,
      minute = 0,
      weekdays = [1, 2, 3, 4, 5, 6, 7], // All days by default
    } = options;

    const results = [];
    
    // Cancel existing reminders for this routine
    await this.cancelRoutineReminders(routineId);

    // Schedule for each weekday
    for (const weekday of weekdays) {
      const identifier = `routine_${routineId}_day_${weekday}`;
      const result = await this.scheduleWeeklyReminder({
        title: '⏰ Routine Time!',
        body: `Time for "${routineName}"`,
        data: { type: 'routine_reminder', routineId, routineName },
        weekday,
        hour,
        minute,
        identifier,
      });
      results.push({ weekday, ...result });
    }

    return { success: results.every(r => r.success), results };
  }

  /**
   * 📅 Daily check-in reminder
   */
  async scheduleDailyCheckin(options) {
    const {
      hour = 9, // 9 AM default
      minute = 0,
      customMessage = null,
    } = options;

    // Cancel existing daily checkin
    await this.cancelNotificationByIdentifier('daily_checkin');

    return this.scheduleDailyReminder({
      title: '🌅 Good Morning, Hero!',
      body: customMessage || 'Start your day strong! Your routines are waiting.',
      data: { type: 'daily_checkin' },
      hour,
      minute,
      identifier: 'daily_checkin',
    });
  }

  /**
   * 🌅 Daily 7 AM Morning Intention notification
   * Automatically scheduled - fires every day at 7 AM
   */
  async scheduleMorningIntention() {
    // Cancel existing morning intention notification
    await this.cancelNotificationByIdentifier('morning_intention');

    const result = await this.scheduleDailyReminder({
      title: '🌅 Rise & Shine, Hero!',
      body: "Let's start the day with intention!",
      data: { type: 'morning_intention' },
      hour: 7,
      minute: 0,
      identifier: 'morning_intention',
    });

    if (result.success) {
    }

    return result;
  }

  /**
   * Cancel the morning intention notification
   */
  async cancelMorningIntention() {
    await this.cancelNotificationByIdentifier('morning_intention');
    return { success: true };
  }

  /**
   * 💰 Milestone notification
   */
  async sendMilestoneNotification(options) {
    const {
      milestoneType, // 'minutes', 'money', 'routines', 'streak'
      value,
      customTitle = null,
      customMessage = null,
    } = options;

    const milestoneMessages = {
      minutes: {
        title: '⏱️ Time Milestone!',
        body: `You've banked ${value} minutes of screen time! Keep crushing it!`,
      },
      money: {
        title: '💰 Money Milestone!',
        body: `You've earned $${value.toFixed(2)}! Your productivity is paying off!`,
      },
      routines: {
        title: '🎯 Routine Master!',
        body: `You've completed ${value} routines! You're building great habits!`,
      },
      streak: {
        title: '🔥 Streak Legend!',
        body: `${value}-day streak achieved! You're unstoppable!`,
      },
    };

    const preset = milestoneMessages[milestoneType] || milestoneMessages.routines;

    return this.scheduleAfterDelay({
      title: customTitle || preset.title,
      body: customMessage || preset.body,
      data: { type: 'milestone', milestoneType, value },
      seconds: 1,
    });
  }

  /**
   * 🎯 Goal progress notification
   */
  async sendGoalProgressNotification(options) {
    const {
      goalName,
      currentProgress,
      targetProgress,
      percentage,
    } = options;

    let title, body;
    
    if (percentage >= 100) {
      title = '🎉 Goal Achieved!';
      body = `You've completed your ${goalName} goal!`;
    } else if (percentage >= 75) {
      title = '🔥 Almost There!';
      body = `You're ${percentage}% to your ${goalName} goal! Keep pushing!`;
    } else if (percentage >= 50) {
      title = '💪 Halfway Point!';
      body = `You're ${percentage}% to your ${goalName} goal!`;
    } else {
      title = '🚀 Making Progress!';
      body = `You're ${percentage}% to your ${goalName} goal. Keep going!`;
    }

    return this.scheduleAfterDelay({
      title,
      body,
      data: { type: 'goal_progress', goalName, percentage },
      seconds: 1,
    });
  }

  /**
   * 🃏 Card unlocked notification
   */
  async sendCardUnlockedNotification(options) {
    const {
      cardName,
      cardRarity = 'common',
    } = options;

    const rarityEmojis = {
      common: '🃏',
      uncommon: '✨',
      rare: '💎',
      epic: '🌟',
      legendary: '👑',
    };

    const emoji = rarityEmojis[cardRarity] || '🃏';

    return this.scheduleAfterDelay({
      title: `${emoji} New Card Unlocked!`,
      body: `You've unlocked "${cardName}"! Check your collection.`,
      data: { type: 'card_unlocked', cardName, cardRarity },
      seconds: 1,
    });
  }

  // ============================================
  // CANCELLATION METHODS
  // ============================================

  /**
   * Cancel a specific notification by ID
   */
  async cancelNotification(notificationId) {
    try {
      await Notifications.cancelScheduledNotificationAsync(notificationId);
      return { success: true };
    } catch (error) {
      console.error('Error cancelling notification:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Cancel a notification by its stored identifier
   */
  async cancelNotificationByIdentifier(identifier) {
    try {
      const notificationId = await this.getStoredNotificationId(identifier);
      if (notificationId) {
        await this.cancelNotification(notificationId);
        await this.removeStoredNotificationId(identifier);
      }
      return { success: true };
    } catch (error) {
      console.error('Error cancelling notification by identifier:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Cancel all routine reminders for a specific routine
   */
  async cancelRoutineReminders(routineId) {
    try {
      for (let weekday = 1; weekday <= 7; weekday++) {
        const identifier = `routine_${routineId}_day_${weekday}`;
        await this.cancelNotificationByIdentifier(identifier);
      }
      return { success: true };
    } catch (error) {
      console.error('Error cancelling routine reminders:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Cancel ALL scheduled notifications
   */
  async cancelAllNotifications() {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
      await AsyncStorage.removeItem(NOTIFICATION_KEYS.SCHEDULED_IDS);
      return { success: true };
    } catch (error) {
      console.error('Error cancelling all notifications:', error);
      return { success: false, error: error.message };
    }
  }

  // ============================================
  // UTILITY METHODS
  // ============================================

  /**
   * Get all currently scheduled notifications
   */
  async getScheduledNotifications() {
    try {
      const notifications = await Notifications.getAllScheduledNotificationsAsync();
      return { success: true, notifications };
    } catch (error) {
      console.error('Error getting scheduled notifications:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Store a notification ID for later reference
   */
  async storeNotificationId(identifier, notificationId) {
    try {
      const stored = await AsyncStorage.getItem(NOTIFICATION_KEYS.SCHEDULED_IDS);
      const ids = stored ? JSON.parse(stored) : {};
      ids[identifier] = notificationId;
      await AsyncStorage.setItem(NOTIFICATION_KEYS.SCHEDULED_IDS, JSON.stringify(ids));
    } catch (error) {
      console.error('Error storing notification ID:', error);
    }
  }

  /**
   * Get a stored notification ID by identifier
   */
  async getStoredNotificationId(identifier) {
    try {
      const stored = await AsyncStorage.getItem(NOTIFICATION_KEYS.SCHEDULED_IDS);
      if (!stored) return null;
      const ids = JSON.parse(stored);
      return ids[identifier] || null;
    } catch (error) {
      console.error('Error getting stored notification ID:', error);
      return null;
    }
  }

  /**
   * Remove a stored notification ID
   */
  async removeStoredNotificationId(identifier) {
    try {
      const stored = await AsyncStorage.getItem(NOTIFICATION_KEYS.SCHEDULED_IDS);
      if (!stored) return;
      const ids = JSON.parse(stored);
      delete ids[identifier];
      await AsyncStorage.setItem(NOTIFICATION_KEYS.SCHEDULED_IDS, JSON.stringify(ids));
    } catch (error) {
      console.error('Error removing stored notification ID:', error);
    }
  }

  /**
   * Send an immediate test notification
   */
  async sendTestNotification() {
    return this.scheduleAfterDelay({
      title: '🧪 Test Notification',
      body: 'If you see this, notifications are working!',
      data: { type: 'test' },
      seconds: 1,
    });
  }
}

// Export singleton instance
export const notificationService = new NotificationService();

// Export class for testing
export default NotificationService;
