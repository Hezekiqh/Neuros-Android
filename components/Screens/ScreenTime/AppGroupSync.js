// components/Screens/ScreenTime/AppGroupSyncEnhanced.js
// Enhanced version that tracks app attempts and screen time

import { NativeModules, Platform } from 'react-native';

const { AppGroupSync } = NativeModules;

class AppGroupSyncEnhanced {
  
  // Track when user attempts to access blocked app
  async trackAppAttempt(appName) {
    if (Platform.OS !== 'ios' || !AppGroupSync) return;
    
    try {
      // Get current attempts for this app
      const result = await AppGroupSync.getInteger(`attempts_${appName}`);
      const currentAttempts = result.value || 0;
      
      // Increment
      await AppGroupSync.setInteger(`attempts_${appName}`, currentAttempts + 1);
      
      // Update total attempts today
      const totalResult = await AppGroupSync.getInteger('totalAttemptsToday');
      const totalAttempts = totalResult.value || 0;
      await AppGroupSync.setInteger('totalAttemptsToday', totalAttempts + 1);
      
      // Track last attempted app
      await AppGroupSync.setString('lastAttemptedApp', appName);
      await AppGroupSync.setString('lastAttemptTime', new Date().toISOString());
      
      return { 
        success: true, 
        appAttempts: currentAttempts + 1,
        totalAttempts: totalAttempts + 1 
      };
    } catch (error) {
      console.error('Error tracking app attempt:', error);
      return { success: false };
    }
  }
  
  // Get attempt statistics
  async getAttemptStats() {
    if (Platform.OS !== 'ios' || !AppGroupSync) {
      return { totalAttempts: 0, topApps: [] };
    }
    
    try {
      const totalResult = await AppGroupSync.getInteger('totalAttemptsToday');
      const totalAttempts = totalResult.value || 0;
      
      // Get attempts for common apps
      const commonApps = ['Instagram', 'TikTok', 'YouTube', 'Twitter', 'Facebook', 
                          'Snapchat', 'Reddit', 'Discord', 'Netflix', 'Games'];
      
      const appAttempts = [];
      
      for (const app of commonApps) {
        const result = await AppGroupSync.getInteger(`attempts_${app}`);
        const attempts = result.value || 0;
        if (attempts > 0) {
          appAttempts.push({ name: app, attempts });
        }
      }
      
      // Sort by attempts descending, get top 3
      const topApps = appAttempts
        .sort((a, b) => b.attempts - a.attempts)
        .slice(0, 3);
      
      return { totalAttempts, topApps };
    } catch (error) {
      console.error('Error getting attempt stats:', error);
      return { totalAttempts: 0, topApps: [] };
    }
  }
  
  // Save screen time data for specific app
  async saveScreenTime(appName, minutes) {
    if (Platform.OS !== 'ios' || !AppGroupSync) return;
    
    try {
      await AppGroupSync.setInteger(`screenTime_${appName}`, minutes);
      return { success: true };
    } catch (error) {
      console.error('Error saving screen time:', error);
      return { success: false };
    }
  }
  
  // Get screen time for top apps
  async getScreenTimeStats() {
    if (Platform.OS !== 'ios' || !AppGroupSync) {
      return { topApps: [] };
    }
    
    try {
      const commonApps = ['Instagram', 'TikTok', 'YouTube', 'Twitter', 'Facebook'];
      const screenTimes = [];
      
      for (const app of commonApps) {
        const result = await AppGroupSync.getInteger(`screenTime_${app}`);
        const minutes = result.value || 0;
        if (minutes > 0) {
          screenTimes.push({ name: app, minutes });
        }
      }
      
      // Sort by time descending, get top 3
      const topApps = screenTimes
        .sort((a, b) => b.minutes - a.minutes)
        .slice(0, 3);
      
      return { topApps };
    } catch (error) {
      console.error('Error getting screen time stats:', error);
      return { topApps: [] };
    }
  }
  
  // Reset daily stats (call at midnight)
  async resetDailyStats() {
    if (Platform.OS !== 'ios' || !AppGroupSync) return;
    
    try {
      // Archive today's data
      const totalResult = await AppGroupSync.getInteger('totalAttemptsToday');
      const totalAttempts = totalResult.value || 0;
      
      const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
      await AppGroupSync.setInteger(`attempts_${today}`, totalAttempts);
      
      // Reset counters
      await AppGroupSync.setInteger('totalAttemptsToday', 0);
      
      // Reset individual app attempts
      const commonApps = ['Instagram', 'TikTok', 'YouTube', 'Twitter', 'Facebook', 
                          'Snapchat', 'Reddit', 'Discord', 'Netflix', 'Games'];
      
      for (const app of commonApps) {
        await AppGroupSync.setInteger(`attempts_${app}`, 0);
        await AppGroupSync.setInteger(`screenTime_${app}`, 0);
      }
      
      return { success: true, archivedAttempts: totalAttempts };
    } catch (error) {
      console.error('Error resetting daily stats:', error);
      return { success: false };
    }
  }
  
  // Sync banked minutes
  async syncBankedMinutes(minutes) {
    if (Platform.OS !== 'ios' || !AppGroupSync) return;
    
    try {
      await AppGroupSync.setInteger('bankedMinutes', minutes);
    } catch (error) {
      console.error('Error syncing banked minutes:', error);
    }
  }
  
  // Sync today's stats
  async syncTodayStats(stats) {
    if (Platform.OS !== 'ios' || !AppGroupSync) return;
    
    try {
      await AppGroupSync.setInteger('minutesEarned', stats.minutesEarned || 0);
      await AppGroupSync.setInteger('minutesUsed', stats.minutesUsed || 0);
      await AppGroupSync.setInteger('actionsCompleted', stats.actionsCompleted || 0);
      await AppGroupSync.setInteger('routinesCompleted', stats.routinesCompleted || 0);
    } catch (error) {
      console.error('Error syncing stats:', error);
    }
  }
  
  // Sync session status
  async syncSessionStatus(isActive, remainingSeconds) {
    if (Platform.OS !== 'ios' || !AppGroupSync) return;
    
    try {
      await AppGroupSync.setBoolean('isSessionActive', isActive);
      await AppGroupSync.setInteger('sessionRemainingSeconds', remainingSeconds || 0);
    } catch (error) {
      console.error('Error syncing session status:', error);
    }
  }
  
  // Sync all data at once
  async syncAllData(data) {
    if (Platform.OS !== 'ios' || !AppGroupSync) return;
    
    try {
      if (data.bankedMinutes !== undefined) {
        await this.syncBankedMinutes(data.bankedMinutes);
      }
      
      if (data.todayStats) {
        await this.syncTodayStats(data.todayStats);
      }
      
      if (data.isSessionActive !== undefined) {
        await this.syncSessionStatus(
          data.isSessionActive, 
          data.sessionRemainingSeconds
        );
      }
    } catch (error) {
      console.error('Error syncing all data:', error);
    }
  }
  
  isAvailable() {
    return Platform.OS === 'ios' && !!AppGroupSync;
  }
}

export default new AppGroupSyncEnhanced();
