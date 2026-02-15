// components/Screens/ScreenTime/ScreenTimeContext.js
import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform, Alert, Linking } from 'react-native';
import { supabase, getCurrentUserId } from '../../Superbase/supabaseClient';
import NativeAppBlocker from './NativeAppBlocker';
import * as Notifications from 'expo-notifications';
import BlockingStatsService from './services/BlockingStatsService';
import { 
  syncDailyScreenTime, 
  startScreenTimeSession, 
  endScreenTimeSession,
  logBlockerActivity,
  getTodayStatsFromSupabase,
  syncBlockerCounters,
  getBlockerCounters,
  logBlockerCounterEvent,
  incrementSessionCount,
  saveDailyBlockingStatsToSupabase,
  saveBlockWindowOnToggleOff
} from './screenTimeSupabaseHelper';

const ScreenTimeContext = createContext();

export const ScreenTimeProvider = ({ children }) => {
  // Move notification handler setup inside the provider
  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  }, []);

  const [bankedMinutes, setBankedMinutes] = useState(0);
  const [bankedCash, setBankedCash] = useState(0);
  const [totalSpent, setTotalSpent] = useState(0); // NEW: Track total spent all time
  const [routinePunches, setRoutinePunches] = useState(0);
  const [actionPunches, setActionPunches] = useState(0);
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [sessionStartTime, setSessionStartTime] = useState(null);
  const [sessionEndTime, setSessionEndTime] = useState(null); // NEW: Absolute end time for background support
  const [sessionRemainingSeconds, setSessionRemainingSeconds] = useState(0);
  const [blockedApps, setBlockedApps] = useState(['all']);
  const [isLoading, setIsLoading] = useState(true);
  const [userId, setUserId] = useState(null);
  const [todayStats, setTodayStats] = useState({
    minutesEarned: 0,
    minutesUsed: 0,
    actionsCompleted: 0,
    routinesCompleted: 0,
    phonePickups: 0,
    lastPickupTime: null,
    firstPickupTime: null,
    unblockCount: 0, // Ensure unblockCount is part of the initial state
    lastResetDate: null, // Track when stats were last reset
  });
  
  // App blocking state
  const [isBlockingActive, setIsBlockingActive] = useState(true); // Default to blocking apps
  const [blockingPaused, setBlockingPaused] = useState(false);
  const [pauseEndTime, setPauseEndTime] = useState(null);
  const [showBlocker, setShowBlocker] = useState(false);
  const [currentBlockedApp, setCurrentBlockedApp] = useState(null);
  
  // ✅ Temporary unblock state (when user toggles off blocker)
  const [tempUnblockEndTime, setTempUnblockEndTime] = useState(null);
  const [tempUnblockDurationMinutes, setTempUnblockDurationMinutes] = useState(5); // Default 5 minutes
  const tempUnblockNotificationId = useRef(null);
  const tempUnblockEndTimeRef = useRef(null); // ✅ Ref for background access
  
  // Keep ref in sync with state
  useEffect(() => {
    tempUnblockEndTimeRef.current = tempUnblockEndTime;
  }, [tempUnblockEndTime]);
  
  // ✅ REMOVED: Old counter logic (blockerTimerSeconds, unblockedSessionSeconds)
  // Now using ONLY BlockingStatsService for blocked/unblocked time tracking
  // This eliminates the scrambling issues from competing counter systems
  
  // ✅ NEW: Track total focus time (time spent in routine runner today)
  const [focusTimeSeconds, setFocusTimeSeconds] = useState(0);
  
  // ✅ Track the CURRENT block window duration (resets when user unblocks)
  // This is for the "Top 10 Longest Blocks" feature only
  const [currentBlockWindowSeconds, setCurrentBlockWindowSeconds] = useState(0);
  
  // ✅ Refs to track current values (prevents stale closure issues)
  const focusTimeRef = useRef(0);
  const currentBlockWindowRef = useRef(0);
  
  // Keep refs in sync with state values (REMOVED blocker counter refs)
  
  useEffect(() => {
    focusTimeRef.current = focusTimeSeconds;
  }, [focusTimeSeconds]);
  
  useEffect(() => {
    currentBlockWindowRef.current = currentBlockWindowSeconds;
  }, [currentBlockWindowSeconds]);
  
  // Supabase session tracking
  const [currentSupabaseSessionId, setCurrentSupabaseSessionId] = useState(null);
  const lastSyncTimeRef = useRef(0); // Track last sync to avoid too frequent syncs
  const isRestoringTimersRef = useRef(false); // ✅ NEW: Prevent timer restart during restoration
  
  // Configurable settings with defaults
  const [actionRewardMinutes, setActionRewardMinutes] = useState(5);
  const [routineRewardMinutes, setRoutineRewardMinutes] = useState(15);
  const [screenTimeCap, setScreenTimeCap] = useState(180); // Default 180 minutes (3 hours)
  
  // App state ref for background handling
  const appState = useRef(AppState.currentState);
  const sessionNotificationId = useRef(null);

  // ✅ Notification tracking refs (prevent duplicate notifications)
  const dailyRecordNotifiedRef = useRef(false); // Tracks if we've notified about beating the record today
  const blockGoalNotifiedRef = useRef(false); // Tracks if we've sent goal notification today
  const dailyRecordSecondsRef = useRef(0); // Best block window for today (loaded from Supabase)

  // ✅ Notification settings (can be overridden by user preferences)
  // DEFAULT: All notifications OFF to avoid overwhelming new users
  const [notificationSettings, setNotificationSettings] = useState({
    recordBreakerEnabled: false,
    goalReachedEnabled: false,
    blockGoalPercentage: 70, // Default 70% - user goal for blocked time
  });

  // ✅ NEW: Database-backed blocking stats (timestamp-based, works in background)
  const [dbBlockingStats, setDbBlockingStats] = useState({
    blockedSeconds: 0,
    unblockedSeconds: 0,
    totalSeconds: 0,
    blockedPercentage: 0,
    unblockedPercentage: 0,
    isBlocking: false,
  });

  // NOTE: Removed automatic notification permission request on mount
  // Notifications are OFF by default to avoid overwhelming new users
  // Permissions will be requested when user manually enables notifications

  useEffect(() => {
    initializeScreenTime();
  }, []);

  // ✅ Subscribe to BlockingStatsService updates
  useEffect(() => {
    const unsubscribe = BlockingStatsService.subscribe((stats) => {
      setDbBlockingStats(stats);
    });
    return unsubscribe;
  }, []);

  // ✅ Refresh DB blocking stats every second for live display
  useEffect(() => {
    if (!userId) {
      console.log('⏳ [ScreenTimeContext] Waiting for userId before starting stats interval...');
      return;
    }
    
    console.log('🔄 [ScreenTimeContext] Starting 1s stats refresh interval for userId:', userId);
    
    // Log initial stats
    const initialStats = BlockingStatsService.getCurrentStats();
    console.log('📊 [ScreenTimeContext] Initial stats:', {
      blockedSeconds: initialStats.blockedSeconds,
      unblockedSeconds: initialStats.unblockedSeconds,
      isBlocking: initialStats.isBlocking,
    });
    
    const interval = setInterval(() => {
      const stats = BlockingStatsService.getCurrentStats();
      setDbBlockingStats(stats);
    }, 1000);
    
    return () => clearInterval(interval);
  }, [userId]);

  // ✅ Sync BlockingStatsService when app comes to foreground
  useEffect(() => {
    const subscription = AppState.addEventListener('change', async (nextAppState) => {
      if (nextAppState === 'active' && userId) {
        console.log('[ScreenTimeContext] App became active, syncing BlockingStatsService...');
        // ✅ Pass local blocking state to reconcile if needed
        await BlockingStatsService.syncOnAppOpen(isBlockingActive);
        const stats = BlockingStatsService.getCurrentStats();
        setDbBlockingStats(stats);
      }
    });

    return () => subscription?.remove();
  }, [userId, isBlockingActive]);

  // ✅ REMOVED: Periodic counter sync - now using BlockingStatsService only
  // The old counter sync was causing scrambling issues
  
  // ✅ iOS WIDGET SYNC: Share data with home screen widget
  useEffect(() => {
    const syncWidgetData = async () => {
      if (Platform.OS !== 'ios') return;
      
      try {
        // Dynamic import to avoid issues on Android
        const SharedGroupPreferences = require('react-native-shared-group-preferences').default;
        const appGroup = 'group.com.neuros.app';
        
        // Use dbBlockingStats from BlockingStatsService instead of old counters
        await SharedGroupPreferences.setItem(
          'blockerTimerSeconds',
          String(dbBlockingStats.blockedSeconds || 0),
          appGroup
        );
        
        await SharedGroupPreferences.setItem(
          'unblockedSessionSeconds',
          String(dbBlockingStats.unblockedSeconds || 0),
          appGroup
        );
        
      } catch (error) {
        // Silently fail if package not installed or on simulator
      }
    };
    
    syncWidgetData();
  }, [dbBlockingStats.blockedSeconds, dbBlockingStats.unblockedSeconds]);

  // BACKGROUND SESSION HANDLING: Monitor app state changes
  // Use refs for state values to avoid stale closure issues
  const isBlockingActiveRef = useRef(isBlockingActive);
  const isSessionActiveRef = useRef(isSessionActive);
  const blockingPausedRef = useRef(blockingPaused);
  
  // Keep refs in sync with state
  useEffect(() => {
    isBlockingActiveRef.current = isBlockingActive;
  }, [isBlockingActive]);
  
  useEffect(() => {
    isSessionActiveRef.current = isSessionActive;
  }, [isSessionActive]);
  
  useEffect(() => {
    blockingPausedRef.current = blockingPaused;
  }, [blockingPaused]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    
    return () => {
      subscription.remove();
    };
  }, []); // Empty dependency - handleAppStateChange uses refs

  // Handle app state changes for background session timing
  const handleAppStateChange = async (nextAppState) => {
    const prevState = appState.current;
    
    // Update the ref immediately to prevent duplicate handling
    appState.current = nextAppState;
    
    // When app leaves active state (going to background OR inactive/home screen)
    // ALWAYS update the timestamp to capture the latest state
    if (prevState === 'active' && (nextAppState === 'background' || nextAppState === 'inactive')) {
      const backgroundTimestamp = Date.now();
      const currentBlockWindow = currentBlockWindowRef.current;
      const stateSnapshot = {
        timestamp: backgroundTimestamp,
        isBlockingActive: isBlockingActiveRef.current,
        isSessionActive: isSessionActiveRef.current,
        blockingPaused: blockingPausedRef.current,
        currentBlockWindowSeconds: currentBlockWindow, // ✅ Save block window for background
        tempUnblockEndTime: tempUnblockEndTimeRef.current, // ✅ Save temp unblock end time for background
        // NOTE: blockerTimerSeconds/unblockedSessionSeconds removed - using BlockingStatsService
      };
      await AsyncStorage.setItem('backgroundTimestamp', JSON.stringify(stateSnapshot));
      
      // ✅ CRITICAL FIX: Save significant block windows to Supabase when going to background
      // This ensures the Top Ten list persists even if the app is killed
      const wasBlocking = isBlockingActiveRef.current && !blockingPausedRef.current && !isSessionActiveRef.current;
      if (wasBlocking && currentBlockWindow >= 60 && userId) {
        // Save to Supabase with a flag indicating it's a background save (might be resumed)
        console.log(`📊 [BACKGROUND] Saving block window (${currentBlockWindow}s) to Supabase as backup...`);
        try {
          // Store the pending block window - will be finalized on app kill or merged on resume
          await AsyncStorage.setItem('pendingBlockWindow', JSON.stringify({
            userId,
            blockedSeconds: currentBlockWindow,
            savedAt: backgroundTimestamp,
            wasActive: true,
          }));
        } catch (e) {
          console.error('❌ [BACKGROUND] Failed to save pending block window:', e);
        }
      }
    }
    
    // When app returns to active from background OR inactive
    if (nextAppState === 'active' && (prevState === 'background' || prevState === 'inactive')) {
      // Set flag to prevent timer useEffects from resetting during restoration
      isRestoringTimersRef.current = true;
      
      // ✅ CRITICAL: Check if temp unblock timer expired while app was in background
      // This ensures the blocker toggle turns ON even when the app was off screen
      const tempUnblockEnd = tempUnblockEndTimeRef.current;
      if (tempUnblockEnd) {
        const now = Date.now();
        const endTime = new Date(tempUnblockEnd).getTime();
        
        if (now >= endTime) {
          console.log('🔒 [handleAppStateChange] Temp unblock expired while app was in background, re-enabling blocker...');
          // Temp unblock expired - re-enable blocking
          setTempUnblockEndTime(null);
          tempUnblockEndTimeRef.current = null;
          setIsBlockingActive(true);
          isBlockingActiveRef.current = true;
          
          // Force block apps immediately
          if (Platform.OS === 'ios') {
            try {
              const blockResult = await NativeAppBlocker.forceBlockAndNotify(
                '⏰ Unblock Time Ended',
                'Your apps are now blocked again. Time to get back to being productive!'
              );
              console.log(`✅ [handleAppStateChange] Apps force blocked after temp unblock expiry:`, blockResult);
            } catch (blockError) {
              console.log('⚠️ [handleAppStateChange] forceBlockAndNotify failed, trying fallback:', blockError.message);
              try {
                await NativeAppBlocker.forceBlockApps(3);
              } catch (e) {
                await NativeAppBlocker.blockSelectedApps();
              }
            }
          }
          
          // Save state immediately
          await saveScreenTimeData({
            isBlockingActive: true,
            tempUnblockEndTime: null,
          });
        }
      }
      
      // Recalculate counter times based on time spent away
      await recalculateCountersFromBackground();
      
      // App came to foreground - track phone pickup
      await trackPhonePickup();
      
      // App came to foreground - recalculate session time
      await recalculateSessionTime();
      
      // ✅ FALLBACK: Re-verify and force block apps when app comes to foreground
      // This ensures blocking is maintained even if something went wrong in background
      if (Platform.OS === 'ios' && isBlockingActiveRef.current && !isSessionActiveRef.current && !blockingPausedRef.current) {
        console.log('🔒 [handleAppStateChange] App came to foreground with blocking enabled, verifying block status...');
        try {
          const status = await NativeAppBlocker.verifyBlockingStatus();
          if (!status.isBlocking && status.hasSelectedApps) {
            console.warn('⚠️ [handleAppStateChange] Apps not blocked when returning to foreground, force re-blocking...');
            const blockResult = await NativeAppBlocker.forceBlockApps(3);
            if (blockResult.success) {
              console.log(`✅ [handleAppStateChange] Apps re-blocked successfully in ${blockResult.attempts} attempt(s)`);
            } else {
              console.error('❌ [handleAppStateChange] Failed to re-block apps');
            }
          } else {
            console.log('✅ [handleAppStateChange] Blocking status verified, apps are blocked');
          }
        } catch (error) {
          console.error('❌ [handleAppStateChange] Error verifying/re-blocking apps:', error);
          // Try regular blocking as final fallback
          try {
            await NativeAppBlocker.blockSelectedApps();
          } catch (e) {
            console.error('❌ [handleAppStateChange] Final fallback block also failed:', e);
          }
        }
      }
      
      // Clear flag after restoration is complete
      isRestoringTimersRef.current = false;
    }
  };

  // Recalculate blocked/unblocked counters after returning from background
  const recalculateCountersFromBackground = async () => {
    try {
      const backgroundData = await AsyncStorage.getItem('backgroundTimestamp');
      if (!backgroundData) {
        return;
      }
      
      const parsed = JSON.parse(backgroundData);
      const { 
        timestamp, 
        isBlockingActive: wasBlocking, 
        isSessionActive: wasSession, 
        blockingPaused: wasPaused,
        currentBlockWindowSeconds: savedBlockWindowSeconds, // ✅ Restore block window
      } = parsed;
      
      const now = Date.now();
      const secondsInBackground = Math.floor((now - timestamp) / 1000);
      
      // ✅ SIMPLIFIED: Only track currentBlockWindowSeconds for Top 10 list
      // BlockingStatsService handles all blocked/unblocked time tracking via timestamps
      const baseBlockWindowSeconds = savedBlockWindowSeconds !== undefined ? savedBlockWindowSeconds : (currentBlockWindowRef.current || 0);
      
      // Determine what should have been counting while in background
      // Apps are blocked when: blocking is active AND NOT paused AND NOT in session
      const wasBlocked = wasBlocking && !wasPaused && !wasSession;
      
      if (wasBlocked && secondsInBackground > 0) {
        // Add background time to current block window (for Top 10 list)
        const newBlockWindowValue = baseBlockWindowSeconds + secondsInBackground;
        currentBlockWindowRef.current = newBlockWindowValue;
        setCurrentBlockWindowSeconds(newBlockWindowValue);
      } else {
        // Restore the saved value
        currentBlockWindowRef.current = baseBlockWindowSeconds;
        setCurrentBlockWindowSeconds(baseBlockWindowSeconds);
      }
      
      // Save the updated values
      await saveScreenTimeData({ 
        currentBlockWindowSeconds: currentBlockWindowRef.current,
      });
      
      // Clear the background timestamp
      await AsyncStorage.removeItem('backgroundTimestamp');
      
      // ✅ Clear pending block window since we've merged the background time
      await AsyncStorage.removeItem('pendingBlockWindow');
      
    } catch (error) {
      console.error('[COUNTERS] Error recalculating counters from background:', error);
    }
  };

  // Recalculate session time based on stored end time (works after app was closed)
  const recalculateSessionTime = async () => {
    try {
      const storedData = await AsyncStorage.getItem('screenTimeData');
      if (!storedData) return;
      
      const parsed = JSON.parse(storedData);
      
      // Check if there was an active session
      if (parsed.sessionActive && parsed.sessionEndTime) {
        const endTime = new Date(parsed.sessionEndTime);
        const now = new Date();
        const remainingMs = endTime.getTime() - now.getTime();
        const remainingSeconds = Math.floor(remainingMs / 1000);
        
        
        if (remainingSeconds <= 0) {
          // Session has expired while app was closed
          await endSessionFromBackground();
        } else {
          // Session still active - update remaining time
          setSessionRemainingSeconds(remainingSeconds);
          setIsSessionActive(true);
          setSessionStartTime(parsed.sessionStartTime);
          setSessionEndTime(parsed.sessionEndTime);
        }
      }
    } catch (error) {
      console.error('[SESSION] Error recalculating session time:', error);
    }
  };

  // End session that expired while app was in background
  const endSessionFromBackground = async () => {
    
    setIsSessionActive(false);
    setSessionStartTime(null);
    setSessionEndTime(null);
    setSessionRemainingSeconds(0);
    
    // Simple: just clear session state, don't touch blockerTimerSeconds
    await saveScreenTimeData({
      sessionActive: false,
      sessionStartTime: null,
      sessionEndTime: null,
      sessionRemainingSeconds: 0,
    });
    
    // ✅ ENHANCED: Force block apps AND send notification when session ends from background
    if (isBlockingActive && Platform.OS === 'ios') {
      console.log('🔒 [endSessionFromBackground] Force re-blocking apps after background session end...');
      try {
        // Use forceBlockAndNotify to immediately block and notify user
        // NOTE: Only sends ONE notification (via native code) to avoid spam
        const blockResult = await NativeAppBlocker.forceBlockAndNotify(
          "⏰ Time's Up!",
          "Your screen time session ended while you were away. Apps are now blocked!"
        );
        console.log(`✅ [endSessionFromBackground] Apps force blocked with notification:`, blockResult);
        
        // NOTE: Removed duplicate Expo notification - forceBlockAndNotify already sends one
        
      } catch (error) {
        console.error('❌ [endSessionFromBackground] Force block failed, trying fallback:', error);
        try {
          await NativeAppBlocker.blockSelectedApps();
          
          // Only send notification here since forceBlockAndNotify failed
          await Notifications.scheduleNotificationAsync({
            content: {
              title: "⏰ Session Ended",
              body: "Your screen time expired. Apps are now blocked.",
              sound: true,
            },
            trigger: null,
          });
        } catch (fallbackError) {
          console.error('❌ [endSessionFromBackground] All blocking attempts failed:', fallbackError);
        }
      }
    }
    
    // Cancel any pending notification
    if (sessionNotificationId.current) {
      await Notifications.cancelScheduledNotificationAsync(sessionNotificationId.current);
      sessionNotificationId.current = null;
    }
    
  };

  // Schedule notification for when session ends
  const scheduleSessionEndNotification = async (endTimeMs) => {
    try {
      // Cancel any existing notification
      if (sessionNotificationId.current) {
        await Notifications.cancelScheduledNotificationAsync(sessionNotificationId.current);
      }
      
      const secondsUntilEnd = Math.max(1, Math.floor((endTimeMs - Date.now()) / 1000));
      
      const notificationId = await Notifications.scheduleNotificationAsync({
        content: {
          title: '⏱️ Screen Time Session Ended',
          body: 'Your screen time session has ended. Time to get back to your routines!',
          sound: true,
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger: {
          seconds: secondsUntilEnd,
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        },
      });
      
      sessionNotificationId.current = notificationId;
      
      return notificationId;
    } catch (error) {
      console.error('Error scheduling session end notification:', error);
      return null;
    }
  };

  // Cancel session end notification
  const cancelSessionEndNotification = async () => {
    try {
      if (sessionNotificationId.current) {
        await Notifications.cancelScheduledNotificationAsync(sessionNotificationId.current);
        sessionNotificationId.current = null;
      }
    } catch (error) {
      console.error('Error cancelling notification:', error);
    }
  };

  // Schedule notification for when temporary unblock ends (auto re-block)
  // NOTE: Disabled - handleAutoReblock already sends a native notification via forceBlockAndNotify
  // Having both causes duplicate notifications
  const scheduleReblockNotification = async (endTimeMs, durationMinutes) => {
    // Just cancel any existing notification, don't schedule a new one
    // The native forceBlockAndNotify in handleAutoReblock will send the notification
    try {
      if (tempUnblockNotificationId.current) {
        await Notifications.cancelScheduledNotificationAsync(tempUnblockNotificationId.current);
        tempUnblockNotificationId.current = null;
      }
      return null;
    } catch (error) {
      console.error('Error cancelling re-block notification:', error);
      return null;
    }
  };

  // Cancel re-block notification
  const cancelReblockNotification = async () => {
    try {
      if (tempUnblockNotificationId.current) {
        await Notifications.cancelScheduledNotificationAsync(tempUnblockNotificationId.current);
        tempUnblockNotificationId.current = null;
      }
    } catch (error) {
      console.error('Error cancelling re-block notification:', error);
    }
  };

  // ✅ NEW: Send immediate notification for achievements
  const sendImmediateNotification = async (title, body, data = {}) => {
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          sound: true,
          priority: Notifications.AndroidNotificationPriority.HIGH,
          data,
        },
        trigger: null, // null = immediate
      });
    } catch (error) {
      console.error('Error sending immediate notification:', error);
    }
  };

  // ✅ NEW DAILY RECORD notification (fires ONCE when record is first beaten)
  const sendNewDailyRecordNotification = async (newRecordSeconds) => {
    if (!notificationSettings.recordBreakerEnabled) return;
    
    // Only notify ONCE when we first beat the record, not continuously
    // dailyRecordNotifiedRef tracks if we've already notified for beating the record today
    if (dailyRecordNotifiedRef.current) return;
    
    const minutes = Math.floor(newRecordSeconds / 60);
    const seconds = newRecordSeconds % 60;
    const timeStr = minutes > 0 
      ? `${minutes}m ${seconds}s` 
      : `${seconds}s`;
    
    await sendImmediateNotification(
      '🏆 NEW DAILY RECORD!',
      `You just set a new personal best: ${timeStr} of focused blocking! You're now #1 on today's leaderboard!`,
      { type: 'daily_record', seconds: newRecordSeconds }
    );
    
    // Mark as notified - won't fire again until tomorrow
    dailyRecordNotifiedRef.current = true;
  };

  // ✅ BLOCK GOAL REACHED notification  
  const sendBlockGoalReachedNotification = async (currentPercentage) => {
    if (!notificationSettings.goalReachedEnabled) return;
    if (blockGoalNotifiedRef.current) return; // Already notified today
    
    await sendImmediateNotification(
      '🎯 APP BLOCK GOAL REACHED!',
      `Amazing! You've reached ${Math.round(currentPercentage)}% blocked time today. Keep pushing for a new record!`,
      { type: 'goal_reached', percentage: currentPercentage }
    );
    
    blockGoalNotifiedRef.current = true;
  };

  // ✅ Update notification settings from external source (e.g., ScreenTimeScreen)
  const updateNotificationSettings = (newSettings) => {
    setNotificationSettings(prev => ({ ...prev, ...newSettings }));
  };

  // ✅ Load daily record from Supabase for comparison
  const loadDailyRecordFromSupabase = async () => {
    if (!userId) return;
    
    try {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      
      const { data, error } = await supabase
        .from('screen_time_sessions')
        .select('blocked_seconds_before')
        .eq('user_id', userId)
        .not('blocked_seconds_before', 'is', null)
        .gt('blocked_seconds_before', 0)
        .gte('started_at', todayStart.toISOString())
        .order('blocked_seconds_before', { ascending: false })
        .limit(1);
      
      if (!error && data && data.length > 0) {
        dailyRecordSecondsRef.current = data[0].blocked_seconds_before;
        // If there's already a record today, mark as notified (don't re-notify)
        dailyRecordNotifiedRef.current = true;
        console.log(`📊 [Notifications] Loaded daily record: ${data[0].blocked_seconds_before}s (already notified)`);
      } else {
        dailyRecordSecondsRef.current = 0;
        dailyRecordNotifiedRef.current = false; // No record yet, can notify when beaten
      }
    } catch (error) {
      console.error('Error loading daily record:', error);
    }
  };

  // ✅ Reset notification flags at midnight
  // ✅ Reset notification flags at midnight
  const resetDailyNotificationFlags = () => {
    dailyRecordNotifiedRef.current = false; // Allow new record notification for new day
    dailyRecordSecondsRef.current = 0;
    blockGoalNotifiedRef.current = false;
  };

  // ✅ Track the last known date to detect midnight transitions
  const lastKnownDateRef = useRef(new Date().toDateString());

  // ✅ AUTO-BLOCK AT MIDNIGHT: Check for day changes while app is running
  useEffect(() => {
    if (!userId) return;

    const checkForMidnight = async () => {
      const currentDate = new Date().toDateString();
      
      if (currentDate !== lastKnownDateRef.current) {
        const previousDate = lastKnownDateRef.current;
        console.log('🌙 [Midnight Detection] Day changed from', previousDate, 'to', currentDate);
        
        // ✅ SAVE DAILY HISTORY before transitioning to new day
        // Get yesterday's date in YYYY-MM-DD format
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
        
        console.log('📊 [Midnight Detection] Saving daily history for', yesterdayStr);
        await BlockingStatsService.saveDailyHistory(yesterdayStr);
        
        lastKnownDateRef.current = currentDate;
        
        // ✅ AUTO-BLOCK: Enable blocking for the new day
        console.log('🔒 [Midnight Detection] Auto-enabling blocking for new day...');
        setIsBlockingActive(true);
        
        // Handle midnight transition (creates new day record with inherited blocking state)
        await BlockingStatsService.handleMidnightTransition(yesterdayStr);
        await BlockingStatsService.startBlocking();
        
        // Force block apps on iOS
        if (Platform.OS === 'ios') {
          try {
            const blockResult = await NativeAppBlocker.forceBlockApps(3);
            console.log(`🔒 [Midnight Detection] Force block result:`, blockResult.success ? 'success' : 'failed');
          } catch (blockError) {
            console.log('⚠️ [Midnight Detection] Force block error:', blockError.message);
          }
        }
        
        // Clear any temp unblock state
        if (tempUnblockEndTime) {
          setTempUnblockEndTime(null);
          await cancelReblockNotification();
        }
        
        // Save state
        await saveScreenTimeData({
          isBlockingActive: true,
          tempUnblockEndTime: null,
        });
      }
    };

    // Check immediately
    checkForMidnight();
    
    // Check every minute for midnight
    const midnightInterval = setInterval(checkForMidnight, 60000);
    
    return () => clearInterval(midnightInterval);
  }, [userId, tempUnblockEndTime]);

  // ✅ PERIODIC SYNC: Save current timers to Supabase every 5 minutes
  useEffect(() => {
    if (!userId) return;

    const syncTimers = async () => {
      console.log('🔄 [Periodic Sync] Syncing timers to Supabase...');
      await BlockingStatsService.syncCurrentTimersToSupabase();
    };

    // Sync every 5 minutes (300000ms)
    const syncInterval = setInterval(syncTimers, 300000);

    return () => clearInterval(syncInterval);
  }, [userId]);

  // ✅ AUTO RE-BLOCK: Check if temporary unblock has expired
  useEffect(() => {
    if (!tempUnblockEndTime) return;
    
    const checkUnblockExpiry = () => {
      const now = Date.now();
      const endTime = new Date(tempUnblockEndTime).getTime();
      
      if (now >= endTime) {
        // Unblock window expired - re-enable blocking
        handleAutoReblock();
      }
    };
    
    // Check immediately
    checkUnblockExpiry();
    
    // Also check every second
    const interval = setInterval(checkUnblockExpiry, 1000);
    
    return () => clearInterval(interval);
  }, [tempUnblockEndTime]);

  // Handle automatic re-blocking when temp unblock expires
  const handleAutoReblock = async () => {
    try {
      console.log('🔒 [handleAutoReblock] Auto re-blocking apps, ending unblock session...');
      
      // ✅ End the Supabase session if one exists
      if (currentSupabaseSessionId && userId) {
        // Calculate actual session duration based on tempUnblockDurationMinutes
        const actualDurationSeconds = tempUnblockDurationMinutes * 60;
        console.log(`📊 [handleAutoReblock] Ending session ${currentSupabaseSessionId.substring(0, 8)}... (duration: ${actualDurationSeconds}s)`);
        
        const endResult = await endScreenTimeSession(currentSupabaseSessionId, false, actualDurationSeconds);
        console.log('📊 [handleAutoReblock] End session result:', endResult);
        setCurrentSupabaseSessionId(null);
      }
      
      // Clear temp unblock state
      setTempUnblockEndTime(null);
      await cancelReblockNotification();
      
      // Re-enable blocking
      setIsBlockingActive(true);
      
      // ✅ NEW: Update BlockingStatsService (timestamp-based tracking)
      await BlockingStatsService.startBlocking();
      
      // ✅ ENHANCED: Force block apps WITH NOTIFICATION to alert user
      if (Platform.OS === 'ios') {
        console.log('🔒 [handleAutoReblock] Force blocking apps with notification...');
        try {
          // Use forceBlockAndNotify to send a native notification
          const blockResult = await NativeAppBlocker.forceBlockAndNotify(
            '⏰ Unblock Time Ended',
            'Your apps are now blocked again. Close this app and get back to being productive!'
          );
          console.log(`✅ [handleAutoReblock] Apps force blocked with notification:`, blockResult);
          
          // NOTE: Removed scheduleAggressiveReminders() to avoid notification spam
          
        } catch (blockError) {
          console.log('⚠️ [handleAutoReblock] forceBlockAndNotify failed, trying forceBlockApps:', blockError.message);
          // Fallback to force block without notification
          try {
            const blockResult = await NativeAppBlocker.forceBlockApps(3);
            if (blockResult.success) {
              console.log(`✅ [handleAutoReblock] Apps force blocked in ${blockResult.attempts} attempt(s)`);
            } else {
              await NativeAppBlocker.blockSelectedApps();
            }
          } catch (fallbackError) {
            console.log('⚠️ [handleAutoReblock] forceBlockApps failed, trying regular block:', fallbackError.message);
            try {
              await NativeAppBlocker.blockSelectedApps();
            } catch (finalError) {
              console.log('⚠️ [handleAutoReblock] All blocking attempts failed:', finalError.message);
            }
          }
        }
      }
      
      // Save state
      await saveScreenTimeData({
        isBlockingActive: true,
        tempUnblockEndTime: null,
        currentSupabaseSessionId: null,
      });
      
    } catch (error) {
      console.error('❌ Error auto re-blocking apps:', error);
      // Even if there's an error, still try to set blocking state
      setIsBlockingActive(true);
      try {
        await NativeAppBlocker.blockSelectedApps();
      } catch (e) {
        console.error('❌ Final fallback block also failed:', e);
      }
    }
  };

  // NOTE: scheduleAggressiveReminders was removed to avoid notification spam
  // Only one notification is sent via forceBlockAndNotify when apps are re-blocked

  // ✅ SIMPLIFIED BLOCKER TIMER: Only track currentBlockWindowSeconds (for Top 10 list)
  // All blocked/unblocked time is now tracked by BlockingStatsService via timestamps
  useEffect(() => {
    console.log('🕐 [BLOCK_WINDOW_TIMER] Effect triggered with:', {
      isLoading,
      isBlockingActive,
      isSessionActive,
      blockingPaused,
      currentBlockWindowSeconds: currentBlockWindowRef.current
    });
    
    if (isLoading) {
      console.log('🕐 [BLOCK_WINDOW_TIMER] Still loading, skipping timer setup');
      return;
    }
    
    let interval;
    
    // Only count current block window when blocking is active
    if (isBlockingActive && !isSessionActive && !blockingPaused) {
      console.log('🕐 [BLOCK_WINDOW_TIMER] ✅ Conditions met! Starting 1-second interval timer');
      interval = setInterval(async () => {
        // Skip if we're restoring timers from background
        if (isRestoringTimersRef.current) {
          console.log('🕐 [BLOCK_WINDOW_TIMER] Timer SKIPPED - restoring from background');
          return;
        }
        
        // ✅ Only increment the current block window counter (for Top 10 list)
        currentBlockWindowRef.current += 1;
        const newWindowValue = currentBlockWindowRef.current;
        setCurrentBlockWindowSeconds(newWindowValue);
        
        // 🔍 DEBUG: Log every 5 seconds
        if (newWindowValue % 5 === 0) {
          console.log('🕐 [CONTEXT] currentBlockWindowSeconds updated:', newWindowValue);
        }
        
        // ✅ CHECK FOR NEW DAILY RECORD (every 10 seconds to avoid spam)
        if (newWindowValue % 10 === 0 && newWindowValue > dailyRecordSecondsRef.current) {
          dailyRecordSecondsRef.current = newWindowValue;
          sendNewDailyRecordNotification(newWindowValue);
        }
        
        // ✅ CHECK FOR BLOCK GOAL REACHED (every 30 seconds) - uses dbBlockingStats
        if (newWindowValue % 30 === 0) {
          const totalDaySeconds = dbBlockingStats.totalSeconds || 0;
          const blockedSeconds = dbBlockingStats.blockedSeconds || 0;
          if (totalDaySeconds > 0) {
            const blockedPercentage = (blockedSeconds / totalDaySeconds) * 100;
            if (blockedPercentage >= notificationSettings.blockGoalPercentage && !blockGoalNotifiedRef.current) {
              sendBlockGoalReachedNotification(blockedPercentage);
            }
          }
        }
        
        // Save currentBlockWindowSeconds to AsyncStorage
        try {
          const existingData = await AsyncStorage.getItem('screenTimeData');
          const parsed = existingData ? JSON.parse(existingData) : {};
          parsed.currentBlockWindowSeconds = newWindowValue;
          parsed.lastUpdated = new Date().toISOString();
          await AsyncStorage.setItem('screenTimeData', JSON.stringify(parsed));
        } catch (error) {
          console.error('[TIMER] Error saving block window:', error);
        }
      }, 1000);
    } else {
      console.log('🕐 [BLOCK_WINDOW_TIMER] ❌ Timer NOT STARTED - conditions not met:', { 
        isBlockingActive, 
        isSessionActive, 
        blockingPaused, 
        isLoading,
        reason: !isBlockingActive ? 'blocking not active' : 
                isSessionActive ? 'in unblock session' : 
                blockingPaused ? 'blocking paused' : 'unknown'
      });
    }
    
    return () => {
      if (interval) {
        console.log('🕐 [BLOCK_WINDOW_TIMER] Cleaning up interval');
        clearInterval(interval);
      }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBlockingActive, isSessionActive, blockingPaused, isLoading]);
  // NOTE: Removed dbBlockingStats from deps - it was causing timer to restart constantly
  // We access dbBlockingStats inside the interval but don't need to restart on its changes

  useEffect(() => {
    let interval;
    if (isSessionActive && sessionRemainingSeconds > 0) {
      interval = setInterval(() => {
        setSessionRemainingSeconds(prev => {
          if (prev <= 1) {
            // Session time expired - end session (which will re-block apps)
            endSession();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isSessionActive, sessionRemainingSeconds]);

  // ✅ REMOVED: UNBLOCKED TIMER useEffect
  // All unblocked time is now tracked by BlockingStatsService via timestamps
  // This eliminates the scrambling counter issues

  // Save todayStats to storage periodically (every 5 seconds to avoid performance issues)
  useEffect(() => {
    // ✅ CRITICAL FIX: Don't start save interval until loading completes
    if (isLoading) return;
    
    const saveInterval = setInterval(() => {
      // Always save todayStats (not just when unblockedSeconds > 0)
      // This ensures unblock counts and other stats persist
      saveScreenTimeData({ todayStats });
    }, 5000); // Save every 5 seconds instead of every second
    
    return () => clearInterval(saveInterval);
  }, [todayStats, isLoading]);

  // ✅ FALLBACK: Periodic blocking verification (every 10 seconds)
  // Ensures apps stay blocked when they should be
  useEffect(() => {
    if (Platform.OS !== 'ios' || isLoading) return;
    
    const verifyBlockingInterval = setInterval(async () => {
      // Skip if blocking shouldn't be active
      if (!isBlockingActive || blockingPaused || isSessionActive) return;
      
      try {
        // Verify that apps are actually blocked
        const status = await NativeAppBlocker.verifyBlockingStatus();
        
        if (!status.isBlocking && status.hasSelectedApps) {
          // Apps should be blocked but aren't - force re-block
          console.warn('⚠️ [FALLBACK] Apps not blocked when they should be, force re-blocking...');
          const blockResult = await NativeAppBlocker.forceBlockApps(2);
          if (blockResult.success) {
            console.log('✅ [FALLBACK] Apps re-blocked successfully');
          } else {
            console.error('❌ [FALLBACK] Failed to re-block apps');
          }
        }
      } catch (error) {
        console.error('❌ [FALLBACK] Error verifying blocking status:', error);
      }
    }, 10000); // Check every 10 seconds
    
    return () => clearInterval(verifyBlockingInterval);
  }, [isBlockingActive, blockingPaused, isSessionActive, isLoading]);

  // Monitor app state for iOS blocking
  // CUSTOM BLOCKER MODE: Disabled automatic blocker popup
  // The blocker should only show via the demo button or manual triggers
  // This prevents the blocker from showing when using the NeuroHero app itself
  /*
  useEffect(() => {
    if (Platform.OS !== 'ios') return;

    const subscription = AppState.addEventListener('change', nextAppState => {
      if (nextAppState === 'active' && isBlockingActive && !blockingPaused && !isSessionActive) {
        checkCurrentApp();
      } else if (nextAppState === 'background' || nextAppState === 'inactive') {
        setShowBlocker(false);
      }
    });

    return () => subscription.remove();
  }, [isBlockingActive, blockingPaused, isSessionActive]);
  */

  // Check if blocking pause has expired
  useEffect(() => {
    let interval;
    if (blockingPaused && pauseEndTime) {
      interval = setInterval(() => {
        if (new Date() >= new Date(pauseEndTime)) {
          setBlockingPaused(false);
          setPauseEndTime(null);
          saveScreenTimeData({ blockingPaused: false, pauseEndTime: null });
        }
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [blockingPaused, pauseEndTime]);

  const initializeScreenTime = async () => {
    const id = await getCurrentUserId();
    setUserId(id);
    await loadScreenTimeData(id);
    
    // ✅ Initialize BlockingStatsService for timestamp-based tracking
    if (id) {
      console.log('🚀 [initializeScreenTime] Initializing BlockingStatsService for user:', id);
      
      // Get local blocking state BEFORE initializing service
      const storedData = await AsyncStorage.getItem('screenTimeData');
      const parsed = storedData ? JSON.parse(storedData) : {};
      const localBlockingActive = parsed.isBlockingActive !== false; // default true
      
      console.log('📋 [initializeScreenTime] Local blocking state:', localBlockingActive);
      
      await BlockingStatsService.init(id);
      // ✅ Pass local state to sync - service will reconcile if needed
      await BlockingStatsService.syncOnAppOpen(localBlockingActive);
      
      // Update local state with DB stats
      let stats = BlockingStatsService.getCurrentStats();
      
      console.log('📊 [initializeScreenTime] Stats after init:', {
        blockedSeconds: stats.blockedSeconds,
        unblockedSeconds: stats.unblockedSeconds,
        isBlocking: stats.isBlocking,
        totalSeconds: stats.totalSeconds,
      });
      
      // ✅ SIMPLIFIED: The service now handles state reconciliation automatically
      // If there's still a mismatch (edge case), force start blocking
      if (localBlockingActive && !stats.isBlocking) {
        console.log('🎯 [initializeScreenTime] Local says blocking active but service disagrees - forcing start...');
        await BlockingStatsService.startBlocking();
        stats = BlockingStatsService.getCurrentStats();
      }
      
      setDbBlockingStats(stats);
    } else {
      console.warn('⚠️ [initializeScreenTime] No user ID - cannot initialize BlockingStatsService');
    }
    
    // ✅ Load daily record for notifications after user ID is set
    if (id) {
      await loadDailyRecordFromSupabase();
    }
  };

  const checkCurrentApp = async () => {
    if (Platform.OS !== 'ios') return;
    
    try {
      // Simple approach: Check if blocking is active
      // In production, use iOS Screen Time API for actual app detection
      const shouldBlock = blockedApps.includes('all') || blockedApps.length > 0;
      
      if (shouldBlock) {
        // Show blocker after short delay to allow app switching
        setTimeout(async () => {
          if (!isSessionActive && !blockingPaused) {
            setCurrentBlockedApp(blockedApps.includes('all') ? 'All Apps' : 'Selected Apps');
            setShowBlocker(true);
            
            // Log blocker activity to Supabase
            if (userId) {
              await logBlockerActivity(userId, blockedApps.includes('all') ? 'All Apps' : 'Selected Apps', false, null);
              
              // Update blocker shown count in stats
              const newStats = {
                ...todayStats,
                blockerShownCount: (todayStats.blockerShownCount || 0) + 1
              };
              setTodayStats(newStats);
              
              // ✅ FIX: Immediately save to ensure persistence
              await saveScreenTimeData({ todayStats: newStats }, true);
            }
          }
        }, 500);
      }
    } catch (error) {
      console.error('Error checking current app:', error);
    }
  };

  const loadScreenTimeData = async (uid) => {
    try {
      setIsLoading(true);

      // ✅ CRITICAL FIX: Check for pending block window that was saved before app was killed
      // This ensures Top Ten list persists even if app was force-quit during blocking
      if (uid) {
        try {
          const pendingBlockWindowData = await AsyncStorage.getItem('pendingBlockWindow');
          if (pendingBlockWindowData) {
            const pending = JSON.parse(pendingBlockWindowData);
            
            // Check if this pending window is from today and has valid data
            const savedDate = new Date(pending.savedAt);
            const today = new Date();
            const isSameDay = savedDate.toDateString() === today.toDateString();
            
            if (isSameDay && pending.blockedSeconds >= 60 && pending.userId === uid) {
              // Calculate additional time that passed while app was killed
              const timePassedMs = Date.now() - pending.savedAt;
              const timePassedSeconds = Math.floor(timePassedMs / 1000);
              
              // If app was killed while blocking was active, add the background time
              const totalBlockedSeconds = pending.wasActive 
                ? pending.blockedSeconds + timePassedSeconds 
                : pending.blockedSeconds;
              
              console.log(`📊 [LOAD] Found pending block window: ${pending.blockedSeconds}s + ${timePassedSeconds}s background = ${totalBlockedSeconds}s`);
              
              // Save the block window to Supabase for Top Ten persistence
              const saveResult = await saveBlockWindowOnToggleOff(uid, totalBlockedSeconds);
              if (saveResult.success && !saveResult.skipped) {
                console.log(`✅ [LOAD] Recovered block window saved to Supabase: ${totalBlockedSeconds}s`);
              }
            }
            
            // Clear the pending block window regardless of outcome
            await AsyncStorage.removeItem('pendingBlockWindow');
          }
        } catch (pendingError) {
          console.error('❌ [LOAD] Error processing pending block window:', pendingError);
          // Clear it to prevent repeated errors
          await AsyncStorage.removeItem('pendingBlockWindow');
        }
      }

      const storedData = await AsyncStorage.getItem('screenTimeData');
      
      // ✅ SIMPLIFIED: If no local data, just initialize fresh
      // BlockingStatsService handles all blocked/unblocked time from timestamps
      if (!storedData && uid) {
        console.log('📊 [LOAD] No local data found, initializing fresh (BlockingStatsService handles time tracking)...');
        
        // Set today's date so we don't accidentally reset
        const todayDateString = new Date().toDateString();
        const initialStats = {
          minutesEarned: 0,
          minutesUsed: 0,
          actionsCompleted: 0,
          routinesCompleted: 0,
          phonePickups: 0,
          lastPickupTime: null,
          firstPickupTime: null,
          unblockCount: 0,
          sessionsCompleted: 0,
          blockerShownCount: 0,
          lastResetDate: todayDateString,
        };
        setTodayStats(initialStats);
        
        // Save initial data to AsyncStorage
        await AsyncStorage.setItem('screenTimeData', JSON.stringify({
          currentBlockWindowSeconds: 0,
          todayStats: initialStats,
          isBlockingActive: true, // ✅ Default state is blocking active
          lastUpdated: new Date().toISOString(),
        }));
        
        console.log('✅ [LOAD] Fresh initialization complete');
        setIsLoading(false);
        return;
      }
      
      if (storedData) {
        const parsed = JSON.parse(storedData);
        
        // Load all saved state
        setBankedMinutes(parsed.bankedMinutes || 0);
        setBankedCash(parsed.bankedCash || 0);
        setTotalSpent(parsed.totalSpent || 0);
        setRoutinePunches(parsed.routinePunches || 0);
        setActionPunches(parsed.actionPunches || 0);
        setBlockedApps(parsed.blockedApps || ['all']);
        // ✅ Default to true - apps should be blocked unless explicitly set to false
        setIsBlockingActive(parsed.isBlockingActive !== false);
        setBlockingPaused(parsed.blockingPaused || false);
        setPauseEndTime(parsed.pauseEndTime || null);
        setActionRewardMinutes(parsed.actionRewardMinutes || 5);
        setRoutineRewardMinutes(parsed.routineRewardMinutes || 15);
        setScreenTimeCap(parsed.screenTimeCap || 180);
        
        // ✅ Check if we need to reset daily stats (new day)
        const loadedTodayStats = parsed.todayStats || {};
        const lastResetDate = loadedTodayStats.lastResetDate;
        const todayDateString = new Date().toDateString();
        
        // Only reset if we have a lastResetDate AND it's different from today
        // If no lastResetDate, this is first load - don't reset, just set the date
        const isNewDay = lastResetDate && lastResetDate !== todayDateString;
        
        if (isNewDay) {
          // It's a new day - reset daily stats AND blocker counters
          
          // 📊 SAVE YESTERDAY'S TOTALS TO SUPABASE BEFORE RESETTING
          const yesterdayBlockedSeconds = parsed.blockerTimerSeconds || 0;
          // ✅ SIMPLIFIED: BlockingStatsService handles daily reset via timestamps
          // No need to save yesterday's data here - it's already in blocking_sessions table
          
          const freshDailyStats = {
            minutesEarned: 0,
            minutesUsed: 0,
            actionsCompleted: 0,
            routinesCompleted: 0,
            phonePickups: 0,
            lastPickupTime: null,
            firstPickupTime: null,
            unblockCount: 0,
            sessionsCompleted: 0,
            blockerShownCount: 0,
            lastResetDate: todayDateString,
          };
          setTodayStats(freshDailyStats);
          
          // ✅ Reset block window counter for new day (for Top 10 list)
          setCurrentBlockWindowSeconds(0);
          currentBlockWindowRef.current = 0;
          // ✅ Reset focus time for new day
          setFocusTimeSeconds(0);
          focusTimeRef.current = 0;
          await AsyncStorage.setItem('focusTimeSeconds', '0');
          await AsyncStorage.setItem('focusTimeLastResetDate', todayDateString);
          
          // ✅ Reset notification flags for new day
          resetDailyNotificationFlags();
          resetDailyNotificationFlags();
          
          // ✅ IMPORTANT: Keep blocking ACTIVE at midnight - default state is apps blocked
          // User can temporarily unblock if they want, but blocking is the default
          setIsBlockingActive(true);
          
          // ✅ AUTO-BLOCK AT MIDNIGHT: Start BlockingStatsService tracking for the new day
          console.log('🔒 [Midnight Reset] Auto-enabling blocking for new day...');
          await BlockingStatsService.startBlocking();
          
          // ✅ Also force block apps on iOS
          if (Platform.OS === 'ios') {
            try {
              const blockResult = await NativeAppBlocker.forceBlockApps(3);
              console.log(`🔒 [Midnight Reset] Force block result:`, blockResult.success ? 'success' : 'failed');
            } catch (blockError) {
              console.log('⚠️ [Midnight Reset] Force block error:', blockError.message);
            }
          }
          
          // Save immediately so it persists
          await AsyncStorage.setItem('screenTimeData', JSON.stringify({
            ...parsed,
            todayStats: freshDailyStats,
            currentBlockWindowSeconds: 0, // ✅ Reset for new day
            isBlockingActive: true, // ✅ Default state is blocking active
          }));
        } else {
          // Same day (or first load) - keep existing stats and counters
          
          // If no lastResetDate, set it to today
          if (!lastResetDate) {
            loadedTodayStats.lastResetDate = todayDateString;
          }
          
          setTodayStats(loadedTodayStats);
          
          // ✅ Restore only the block window counter (for Top 10 list)
          // BlockingStatsService handles blocked/unblocked time via timestamps
          const loadedBlockWindow = parsed.currentBlockWindowSeconds || 0;
          setCurrentBlockWindowSeconds(loadedBlockWindow);
          currentBlockWindowRef.current = loadedBlockWindow;
        }
        
        // ✅ Restore temporary unblock state if it exists
        if (parsed.tempUnblockEndTime) {
          const endTime = new Date(parsed.tempUnblockEndTime).getTime();
          const now = Date.now();
          
          if (now >= endTime) {
            // Unblock has expired - re-enable blocking with force block
            console.log('🔒 [loadScreenTimeData] Temp unblock expired while app was closed, force re-blocking...');
            setIsBlockingActive(true);
            setTempUnblockEndTime(null);
            // Will be saved when saveScreenTimeData runs
            if (Platform.OS === 'ios') {
              try {
                const blockResult = await NativeAppBlocker.forceBlockApps(3);
                if (blockResult.success) {
                  console.log(`✅ [loadScreenTimeData] Apps force blocked successfully in ${blockResult.attempts} attempt(s)`);
                } else {
                  console.error('⚠️ [loadScreenTimeData] Force block returned failure, trying regular block...');
                  await NativeAppBlocker.blockSelectedApps();
                }
              } catch (e) {
                console.error('❌ [loadScreenTimeData] Force block failed, trying regular block:', e);
                try {
                  await NativeAppBlocker.blockSelectedApps();
                } catch (fallbackError) {
                  console.error('❌ [loadScreenTimeData] All blocking attempts failed:', fallbackError);
                }
              }
            }
          } else {
            // Unblock still active
            setTempUnblockEndTime(parsed.tempUnblockEndTime);
            setTempUnblockDurationMinutes(parsed.tempUnblockDurationMinutes || 5);
            // Re-schedule the notification
            await scheduleReblockNotification(endTime, parsed.tempUnblockDurationMinutes || 5);
          }
        }
        
        // Restore active session if there was one
        await recalculateSessionTime();
        
        // ✅ AUTO-BLOCK ON LOAD: If blocking should be active (and no temp unblock), apply block immediately
        // This ensures apps are blocked on app launch (default state is blocking)
        const shouldBlock = (parsed.isBlockingActive !== false) && !parsed.tempUnblockEndTime && !parsed.blockingPaused;
        if (shouldBlock && Platform.OS === 'ios') {
          console.log('🔒 [LOAD] Auto-applying block on app launch (default state is blocking)...');
          try {
            const blockResult = await NativeAppBlocker.forceBlockApps(3);
            if (blockResult.success) {
              console.log(`✅ [LOAD] Apps blocked on launch in ${blockResult.attempts} attempt(s)`);
            } else if (blockResult.error?.includes('No apps selected')) {
              console.log('ℹ️ [LOAD] No apps selected yet, skipping auto-block');
            } else {
              console.warn('⚠️ [LOAD] Force block returned failure, apps may not be blocked');
            }
          } catch (e) {
            console.error('❌ [LOAD] Auto-block failed:', e);
            // Don't throw - app should still load
          }
        }
      }
    } catch (error) {
      console.error('Error loading screentime data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveScreenTimeData = async (additionalData = {}, forceSync = false) => {
    // ✅ CRITICAL FIX: Don't save during loading - prevents overwriting loaded values with defaults
    if (isLoading) {
      console.log('[SAVE] Skipping save during loading to prevent data loss');
      return;
    }
    
    try {
      // ✅ SIMPLIFIED: Only use currentBlockWindowSeconds
      // BlockingStatsService handles blocked/unblocked time via timestamps
      const currentBlockWindowSeconds = currentBlockWindowRef.current;
      
      const data = {
        bankedMinutes,
        bankedCash,
        totalSpent,
        routinePunches,
        actionPunches,
        blockedApps,
        todayStats,
        sessionActive: isSessionActive,
        sessionStartTime,
        sessionEndTime,
        sessionRemainingSeconds,
        isBlockingActive,
        blockingPaused,
        pauseEndTime,
        // ✅ SIMPLIFIED: Only save block window (for Top 10 list)
        currentBlockWindowSeconds: currentBlockWindowSeconds,
        // ✅ Temporary unblock state
        tempUnblockEndTime,
        tempUnblockDurationMinutes,
        actionRewardMinutes,
        routineRewardMinutes,
        screenTimeCap,
        currentSupabaseSessionId,
        lastUpdated: new Date().toISOString(),
        ...additionalData
      };
      
      await AsyncStorage.setItem('screenTimeData', JSON.stringify(data));
      
      // Sync to Supabase periodically
      const now = Date.now();
      if (userId && (forceSync || now - lastSyncTimeRef.current > 20000)) {
        lastSyncTimeRef.current = now;
        await syncToSupabase();
      }
    } catch (error) {
      console.error('Error saving screentime data:', error);
    }
  };

  // ✅ SIMPLIFIED Supabase sync - just sync the two counter values
  const syncToSupabase = async () => {
    // ✅ CRITICAL FIX: Don't sync during loading - prevents syncing default/zero values
    if (!userId || isLoading) {
      console.log('[SYNC] Skipping sync - userId:', !!userId, 'isLoading:', isLoading);
      return;
    }
    
    try {
      // ✅ SIMPLIFIED: BlockingStatsService handles all time tracking
      // We only sync non-counter data here
      const savedData = await AsyncStorage.getItem('screenTimeData');
      const savedDataParsed = savedData ? JSON.parse(savedData) : {};
      
      const savedStats = savedDataParsed.todayStats || todayStats;
      const savedIsBlockingActive = savedDataParsed.isBlockingActive !== undefined ? savedDataParsed.isBlockingActive : isBlockingActive;
      const savedIsSessionActive = savedDataParsed.sessionActive !== undefined ? savedDataParsed.sessionActive : isSessionActive;
      
      // ✅ Get time from BlockingStatsService (the source of truth)
      const dbStats = BlockingStatsService.getCurrentStats();
      
      // Sync using the database-backed stats
      await syncDailyScreenTime(userId, {
        blockedSeconds: dbStats.blockedSeconds || 0,
        unblockedSeconds: dbStats.unblockedSeconds || 0,
        sessionsStarted: savedIsSessionActive ? 1 : 0,
        sessionsCompleted: 0,
        unblockCount: savedStats?.unblockCount || 0,
        blockerShownCount: savedStats?.blockerShownCount || 0,
      }, true);
      
      await syncBlockerCounters(userId, {
        blockTimeSeconds: dbStats.blockedSeconds || 0,
        unblockTimeSeconds: dbStats.unblockedSeconds || 0,
        isBlockingActive: savedIsBlockingActive,
        isSessionActive: savedIsSessionActive,
        currentSessionDurationSeconds: 0,
        longestBlockStreakSeconds: dbStats.blockedSeconds || 0,
      });
    } catch (error) {
      console.error('Error syncing to Supabase:', error);
    }
  };

  // Track phone pickup (when app comes to foreground)
  const trackPhonePickup = async () => {
    try {
      const currentTime = Date.now();
      const pickupCount = (todayStats.phonePickups || 0) + 1;
      const firstPickup = todayStats.firstPickupTime || currentTime;
      
      const newStats = {
        ...todayStats,
        phonePickups: pickupCount,
        lastPickupTime: currentTime,
        firstPickupTime: firstPickup // Track when first pickup of the day happened
      };
      
      setTodayStats(newStats);
      await saveScreenTimeData({ todayStats: newStats });
      
      // Calculate average if we have more than 1 pickup
      if (pickupCount > 1) {
        const elapsedMinutes = Math.floor((currentTime - firstPickup) / (1000 * 60));
        const avgMinutes = Math.round(elapsedMinutes / (pickupCount - 1));
      } else {
      }
    } catch (error) {
      console.error('Error tracking phone pickup:', error);
    }
  };

  // Helper function to format time
  const formatTime = (totalSeconds) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    
    if (hours > 0) {
      return `${hours}h ${minutes}m ${seconds}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    } else {
      return `${seconds}s`;
    }
  };

  // Format blocker timer for display (wrapper for export)
  const formatBlockerTime = (totalSeconds) => {
    return formatTime(totalSeconds);
  };

  // ============================================
  // 🛡️ BULLETPROOF: CENTRALIZED UNBLOCK FUNCTION
  // ============================================
  // This function MUST be called whenever blocking is turned off for ANY reason.
  // It ensures the block window is ALWAYS saved to Supabase for Top Ten tracking.
  // ============================================
  const saveBlockWindowAndUnblock = async (reason = 'manual') => {
    console.log(`🛡️ [saveBlockWindowAndUnblock] === BULLETPROOF UNBLOCK START (reason: ${reason}) ===`);
    
    // Get current block window seconds from ref (most up-to-date value)
    const blockWindowToSave = currentBlockWindowRef.current;
    
    console.log(`🛡️ [saveBlockWindowAndUnblock] State snapshot:`, {
      userId: userId ? `${userId.substring(0, 8)}...` : 'null',
      blockWindowToSave,
      isBlockingActive,
      reason,
    });
    
    // ✅ CRITICAL: Clear any pending block window since we're doing an explicit save
    // This prevents double-saving if app was backgrounded before unblocking
    try {
      await AsyncStorage.removeItem('pendingBlockWindow');
    } catch (e) {
      // Ignore errors clearing pending window
    }
    
    // STEP 1: Save block window to Supabase (ALWAYS, if there's time to save)
    if (userId && blockWindowToSave > 0) {
      console.log(`🛡️ [saveBlockWindowAndUnblock] SAVING ${blockWindowToSave}s to Supabase...`);
      try {
        const saveResult = await saveBlockWindowOnToggleOff(userId, blockWindowToSave);
        if (saveResult.success) {
          console.log(`✅ [saveBlockWindowAndUnblock] Block window SAVED: ${blockWindowToSave}s (session: ${saveResult.sessionId?.substring(0, 8)}...)`);
        } else {
          console.error(`❌ [saveBlockWindowAndUnblock] FAILED to save block window:`, saveResult.error);
        }
      } catch (saveError) {
        console.error(`❌ [saveBlockWindowAndUnblock] EXCEPTION saving block window:`, saveError);
      }
    } else {
      console.log(`⚠️ [saveBlockWindowAndUnblock] Skipping save - userId: ${!!userId}, blockWindow: ${blockWindowToSave}s`);
    }
    
    // STEP 2: Reset block window counter (it will start fresh on next block)
    console.log(`🛡️ [saveBlockWindowAndUnblock] Resetting currentBlockWindowSeconds from ${currentBlockWindowRef.current} to 0`);
    setCurrentBlockWindowSeconds(0);
    currentBlockWindowRef.current = 0;
    
    // STEP 3: Unblock apps via native module
    if (Platform.OS === 'ios') {
      try {
        await NativeAppBlocker.unblockAllApps();
        console.log(`✅ [saveBlockWindowAndUnblock] Native apps unblocked`);
      } catch (unblockError) {
        console.error(`❌ [saveBlockWindowAndUnblock] Native unblock error:`, unblockError);
      }
    }
    
    // STEP 4: Update state
    setIsBlockingActive(false);
    
    // STEP 5: Tell BlockingStatsService that blocking stopped
    await BlockingStatsService.stopBlocking();
    
    // STEP 6: Save to AsyncStorage
    await saveScreenTimeData({ 
      isBlockingActive: false,
      currentBlockWindowSeconds: 0,
    });
    
    console.log(`🛡️ [saveBlockWindowAndUnblock] === BULLETPROOF UNBLOCK COMPLETE ===`);
    return { success: true, savedBlockWindow: blockWindowToSave };
  };

  // 🆕 Award screen time and prompt user to unblock if blocking is active
  // Updated: Now accepts xpEarned to show in the congratulations popup
  // Updated: Now accepts onUnblockSuccess callback for navigation after unblock
  const awardScreenTimeWithUnblockPrompt = async (minutes, source, sourceType = 'action', xpEarned = 0, onUnblockSuccess = null) => {
    console.log('🔓 [awardScreenTimeWithUnblockPrompt] Called with:', {
      minutes,
      source,
      sourceType,
      xpEarned,
      hasOnUnblockSuccess: !!onUnblockSuccess
    });
    
    // First award the screen time
    const result = await awardScreenTime(minutes, source, sourceType, null, { autoUnblock: false });
    
    console.log('🔓 [awardScreenTimeWithUnblockPrompt] awardScreenTime result:', {
      success: result.success,
      minutesAwarded: result.minutesAwarded,
      rewards: result.rewards
    });
    
    if (!result.success) {
      console.log('🔓 [awardScreenTimeWithUnblockPrompt] awardScreenTime failed, returning early');
      return result;
    }
    
    // If blocking is active, show alert asking user if they want to unblock
    console.log('🔓 [awardScreenTimeWithUnblockPrompt] Checking blocking state:', {
      isBlockingActive,
      platform: Platform.OS
    });
    
    if (isBlockingActive && Platform.OS === 'ios') {
      console.log('🔓 [awardScreenTimeWithUnblockPrompt] Blocking is active, will show unblock prompt');
      
      // Get the user's configured unblock time setting (or use the minutes awarded as fallback)
      let unblockMinutes = result.minutesAwarded || minutes;
      try {
        const storedMinutes = await AsyncStorage.getItem('unblockMinutes');
        if (storedMinutes) {
          unblockMinutes = parseInt(storedMinutes) || unblockMinutes;
        }
      } catch (e) {
        console.log('Could not load unblock minutes setting, using awarded minutes');
      }
      
      console.log('🔓 [awardScreenTimeWithUnblockPrompt] Showing Alert with unblockMinutes:', unblockMinutes);
      
      return new Promise((resolve) => {
        // Build XP message - show 0 if max reached
        const xpMessage = xpEarned > 0 
          ? `+${xpEarned} XP Earned!` 
          : '0 XP Earned!';
        
        Alert.alert(
          'Congratulations!',
          `${xpMessage}\n\nWould you like to unblock your apps for ${unblockMinutes} minutes?`,
          [
            {
              text: 'Keep Blocked',
              style: 'cancel',
              onPress: () => {
                resolve({ ...result, unblocked: false, userChoice: 'keep_blocked' });
              }
            },
            {
              text: '🔓 Unblock Now',
              style: 'default',
              onPress: async () => {
                try {
                  console.log('🔓 [awardScreenTimeWithUnblockPrompt] User chose to unblock...');
                  // ✅ FIX: Use toggleBlockingWithTimer instead of directly unblocking
                  // This ensures:
                  // 1. The current block session is saved to Supabase (for Top Ten leaderboard)
                  // 2. An auto-reblock timer is set up
                  // 3. The unblock is properly logged
                  const unblockResult = await toggleBlockingWithTimer(unblockMinutes);
                  
                  if (unblockResult.success) {
                    console.log('✅ [awardScreenTimeWithUnblockPrompt] Apps unblocked successfully with timer');
                    
                    // 🆕 Call the success callback (e.g., navigate to ScreenTime screen)
                    if (onUnblockSuccess) {
                      onUnblockSuccess();
                    }
                    
                    // Show success alert after navigation
                    Alert.alert(
                      'Apps Unblocked', 
                      `Your apps are now unblocked for ${unblockMinutes} minutes.\n\nThey will be automatically blocked again when the timer ends.`
                    );
                    resolve({ ...result, unblocked: true, userChoice: 'unblocked', unblockResult });
                  } else {
                    console.error('❌ [awardScreenTimeWithUnblockPrompt] toggleBlockingWithTimer failed:', unblockResult.error);
                    Alert.alert('Error', 'Failed to unblock apps. Please try again from the App Blocker screen.');
                    resolve({ ...result, unblocked: false, userChoice: 'error', error: unblockResult.error });
                  }
                } catch (error) {
                  console.error('❌ [awardScreenTimeWithUnblockPrompt] Failed to unblock:', error);
                  Alert.alert('Error', 'Failed to unblock apps. Please try again from the App Blocker screen.');
                  resolve({ ...result, unblocked: false, userChoice: 'error', error: error.message });
                }
              }
            }
          ],
          { cancelable: false }
        );
      });
    }
    
    // Blocking not active, just return the result
    console.log('🔓 [awardScreenTimeWithUnblockPrompt] Blocking not active or not iOS, skipping unblock prompt');
    return { ...result, unblocked: false, userChoice: 'blocking_not_active' };
  };

  const awardScreenTime = async (minutes, source, sourceType = 'action', rewardMode = null, options = {}) => {
    // NEW: Multi-mode reward system
    // This function now handles awarding ALL active rewards simultaneously
    // options.autoUnblock: if true and blocking is active, will automatically unblock apps
    // options.showAlert: if true, will show an alert about the reward (default true for routines)
    
    const { autoUnblock = false, showAlert = sourceType === 'routine' } = options;
    
    // Check which modes are active
    const moneyModeEnabled = await AsyncStorage.getItem('moneyModeEnabled') === 'true';
    const viceModeEnabled = await AsyncStorage.getItem('viceModeEnabled') === 'true';
    
    // Load reward values
    const routineReward = parseInt(await AsyncStorage.getItem('routineReward') || '15');
    const actionReward = parseInt(await AsyncStorage.getItem('actionReward') || '10');
    const routineMoneyValue = parseFloat(await AsyncStorage.getItem('routineMoneyValue') || '5');
    const actionMoneyValue = parseFloat(await AsyncStorage.getItem('actionMoneyValue') || '1');
    
    // Track all rewards being awarded
    let rewards = {
      screenTime: 0,
      money: 0,
      vicePoints: 0,
      type: sourceType
    };
    
    // ALWAYS award screen time (base mode)
    const minutesToAward = sourceType === 'routine' ? routineReward : actionReward;
    let newBanked = bankedMinutes + minutesToAward;
    setBankedMinutes(newBanked);
    rewards.screenTime = minutesToAward;
    
    
    // Award money if Money Mode is enabled
    if (moneyModeEnabled) {
      const moneyToAward = sourceType === 'routine' ? routineMoneyValue : actionMoneyValue;
      const newBankedCash = bankedCash + moneyToAward;
      setBankedCash(newBankedCash);
      rewards.money = moneyToAward;
    }
    
    // Award vice punch if Vice Mode is enabled
    if (viceModeEnabled) {
      if (sourceType === 'routine') {
        const newRoutinePunches = routinePunches + 1;
        setRoutinePunches(newRoutinePunches);
        await AsyncStorage.setItem('routinePunches', newRoutinePunches.toString());
        rewards.vicePoints = 1;
      } else if (sourceType === 'action') {
        const newActionPunches = actionPunches + 1;
        setActionPunches(newActionPunches);
        await AsyncStorage.setItem('actionPunches', newActionPunches.toString());
        rewards.vicePoints = 1;
      }
    }
    
    // Update stats
    const newStats = {
      ...todayStats,
      minutesEarned: todayStats.minutesEarned + minutesToAward,
      actionsCompleted: sourceType === 'action' ? todayStats.actionsCompleted + 1 : todayStats.actionsCompleted,
      routinesCompleted: sourceType === 'routine' ? todayStats.routinesCompleted + 1 : todayStats.routinesCompleted
    };
    setTodayStats(newStats);

    await saveScreenTimeData({
      bankedMinutes: newBanked,
      bankedCash: moneyModeEnabled ? bankedCash + rewards.money : bankedCash,
      routinePunches: viceModeEnabled && sourceType === 'routine' ? routinePunches + 1 : routinePunches,
      actionPunches: viceModeEnabled && sourceType === 'action' ? actionPunches + 1 : actionPunches,
      todayStats: newStats
    });

    // 🆕 Auto-unblock feature: If blocking is active and autoUnblock is requested,
    // unblock the apps and optionally start a timed session
    // 🛡️ BULLETPROOF: Use centralized unblock function to ensure session is saved
    let unblocked = false;
    if (autoUnblock && isBlockingActive && Platform.OS === 'ios') {
      try {
        console.log('🔓 [awardScreenTime] Auto-unblocking apps after reward (using bulletproof unblock)...');
        const unblockResult = await saveBlockWindowAndUnblock('auto_unblock_reward');
        unblocked = unblockResult.success;
        console.log('✅ [awardScreenTime] Bulletproof unblock complete:', unblockResult);
      } catch (error) {
        console.error('❌ [awardScreenTime] Failed to auto-unblock:', error);
      }
    }

    return { 
      success: true, 
      rewards: rewards,
      newBanked,
      minutesAwarded: minutesToAward,
      unblocked, // 🆕 Indicates if apps were automatically unblocked
      isBlockingActive, // Current blocking state before potential unblock
    };
  };

  // LEGACY: Keep old gameMode-based logic for backward compatibility if needed
  const awardScreenTimeLegacy = async (minutes, source, sourceType = 'action', rewardMode = null) => {
    const gameMode = await AsyncStorage.getItem('gameMode') || 'screentime';

    if (gameMode === 'vice') {
      // Vice mode: Add punches
      if (sourceType === 'routine') {
        const newRoutinePunches = routinePunches + 1;
        setRoutinePunches(newRoutinePunches);
        await AsyncStorage.setItem('routinePunches', newRoutinePunches.toString());
      } else if (sourceType === 'action') {
        const newActionPunches = actionPunches + 1;
        setActionPunches(newActionPunches);
        await AsyncStorage.setItem('actionPunches', newActionPunches.toString());
      }

      const newStats = {
        ...todayStats,
        actionsCompleted: sourceType === 'action' ? todayStats.actionsCompleted + 1 : todayStats.actionsCompleted,
        routinesCompleted: sourceType === 'routine' ? todayStats.routinesCompleted + 1 : todayStats.routinesCompleted
      };
      setTodayStats(newStats);

      await saveScreenTimeData({
        routinePunches: sourceType === 'routine' ? routinePunches + 1 : routinePunches,
        actionPunches: sourceType === 'action' ? actionPunches + 1 : actionPunches,
        todayStats: newStats
      });

      return {
        success: true,
        punchesAdded: 1,
        punchType: sourceType
      };

    } else if (gameMode === 'money') {
      const routineMoneyValue = parseFloat(await AsyncStorage.getItem('routineMoneyValue')) || 5;
      const actionMoneyValue = parseFloat(await AsyncStorage.getItem('actionMoneyValue')) || 1;
      const amountToAward = sourceType === 'routine' ? routineMoneyValue : actionMoneyValue;
      
      const newBankedCash = bankedCash + amountToAward;
      setBankedCash(newBankedCash);

      const newStats = {
        ...todayStats,
        actionsCompleted: sourceType === 'action' ? todayStats.actionsCompleted + 1 : todayStats.actionsCompleted,
        routinesCompleted: sourceType === 'routine' ? todayStats.routinesCompleted + 1 : todayStats.routinesCompleted
      };
      setTodayStats(newStats);

      await saveScreenTimeData({
        bankedCash: newBankedCash,
        todayStats: newStats
      });

      return {
        success: true,
        newBanked: newBankedCash,
        amountAwarded: amountToAward
      };

    } else { // 'screentime' mode
      // Load current reward settings from AsyncStorage
      let minutesToAward = minutes;
      
      if (minutesToAward === undefined || minutesToAward === null) {
        try {
          // Load saved reward values
          const savedRoutineReward = await AsyncStorage.getItem('routineReward');
          const savedActionReward = await AsyncStorage.getItem('actionReward');
          
          if (sourceType === 'routine') {
            minutesToAward = savedRoutineReward ? parseInt(savedRoutineReward) : routineRewardMinutes;
          } else if (sourceType === 'action') {
            minutesToAward = savedActionReward ? parseInt(savedActionReward) : actionRewardMinutes;
          } else {
            // Fallback to old defaults
            minutesToAward = sourceType === 'routine' ? routineRewardMinutes : actionRewardMinutes;
          }
        } catch (error) {
          console.error('Error loading reward settings:', error);
          // Fallback to old defaults
          minutesToAward = sourceType === 'routine' ? routineRewardMinutes : actionRewardMinutes;
        }
      }


      // Calculate new banked amount and enforce cap
      let newBanked = bankedMinutes + minutesToAward;
      let actualMinutesAwarded = minutesToAward;
      let cappedOut = false;

      /*
      // 🛑 CAP LOGIC TEMPORARILY DISABLED 🛑
      // This section caps the banked time. It is disabled to confirm the cap is
      // the source of the 0 minute issue.
      if (newBanked > screenTimeCap) {
        cappedOut = true;
        actualMinutesAwarded = Math.max(0, screenTimeCap - bankedMinutes);
        newBanked = screenTimeCap;
      }
      // ------------------------------------
      */

      setBankedMinutes(newBanked);

      const newStats = {
        ...todayStats,
        minutesEarned: todayStats.minutesEarned + actualMinutesAwarded,
        actionsCompleted: sourceType === 'action' ? todayStats.actionsCompleted + 1 : todayStats.actionsCompleted,
        routinesCompleted: sourceType === 'routine' ? todayStats.routinesCompleted + 1 : todayStats.routinesCompleted
      };
      setTodayStats(newStats);

      await saveScreenTimeData({
        bankedMinutes: newBanked,
        todayStats: newStats
      });

      return { 
        success: true, 
        newBanked, 
        minutesAwarded: actualMinutesAwarded, 
        cappedOut,
        cap: screenTimeCap
      };
    }
  };

  const startSession = async (minutesToUse) => {
    if (minutesToUse > bankedMinutes) {
      return { success: false, error: 'Not enough banked minutes' };
    }

    if (minutesToUse <= 0) {
      return { success: false, error: 'Must use at least 1 minute' };
    }

    // ✅ FIX: Use currentBlockWindowSeconds (this block window) instead of blockerTimerSeconds (daily total)
    // This ensures we capture only the duration of THIS block window, not the entire day's blocked time
    const totalBlockedBeforeSession = currentBlockWindowSeconds;

    const newBanked = bankedMinutes - minutesToUse;
    const seconds = minutesToUse * 60;
    const startTime = new Date().toISOString();
    const endTimeMs = Date.now() + seconds * 1000;
    const endTime = new Date(endTimeMs).toISOString();
    
    setBankedMinutes(newBanked);
    setIsSessionActive(true);
    setSessionStartTime(startTime);
    setSessionEndTime(endTime);
    setSessionRemainingSeconds(seconds);

    const newStats = {
      ...todayStats,
      minutesUsed: todayStats.minutesUsed + minutesToUse,
      unblockCount: (todayStats.unblockCount || 0) + 1
    };
    setTodayStats(newStats);
    await saveScreenTimeData({ todayStats: newStats });

    // Enable blocking if it's not already enabled
    let blockingEnabled = isBlockingActive;
    if (!isBlockingActive) {
      setIsBlockingActive(true);
      blockingEnabled = true;
    }
    
    // ✅ Reset currentBlockWindowSeconds - new block window will start after session ends
    console.log(`📊 [startSession] Resetting currentBlockWindowSeconds (was ${currentBlockWindowSeconds})`);
    setCurrentBlockWindowSeconds(0);
    currentBlockWindowRef.current = 0;

    // Create session in Supabase
    let supabaseSessionId = null;
    console.log('🔍 [startSession] About to create Supabase session:', {
      userId: userId ? `${userId.substring(0, 8)}...` : 'null',
      minutesToUse,
      totalBlockedBeforeSession, // ✅ This is the block window duration, not daily total
      currentBlockWindowSeconds,
      blockerTimerSeconds, // Daily total (for reference)
    });
    
    if (userId) {
      const sessionResult = await startScreenTimeSession(
        userId, 
        minutesToUse, 
        totalBlockedBeforeSession
      );
      console.log('📊 [startSession] Supabase session result:', sessionResult);
      if (sessionResult.success) {
        supabaseSessionId = sessionResult.sessionId;
        setCurrentSupabaseSessionId(supabaseSessionId);
      } else {
        console.error('❌ [startSession] Failed to create Supabase session:', sessionResult.error);
      }
    } else {
      console.warn('⚠️ [startSession] No userId available, skipping Supabase session creation');
    }

    // Save state - counters continue (not reset), but reset currentBlockWindowSeconds
    await saveScreenTimeData({
      bankedMinutes: newBanked,
      sessionActive: true,
      sessionStartTime: startTime,
      sessionEndTime: endTime,
      sessionRemainingSeconds: seconds,
      isBlockingActive: blockingEnabled,
      currentSupabaseSessionId: supabaseSessionId,
      currentBlockWindowSeconds: 0, // ✅ Reset for next block window
      todayStats: newStats
    }, true);

    // Schedule notification for when session ends
    await scheduleSessionEndNotification(endTimeMs);

    // UNBLOCK apps when session starts (if blocking is enabled)
    if (blockingEnabled && Platform.OS === 'ios') {
      try {
        await NativeAppBlocker.unblockAllApps();
        
        // 🆕 Start DeviceActivity monitoring for "kick out" behavior
        // This monitors app usage and triggers shields when time expires
        // even if user is INSIDE a blocked app (like Opal does)
        const warningMinutes = Math.min(5, minutesToUse * 0.1); // Warn 5 min or 10% before end
        console.log(`📱 [startSession] Starting DeviceActivity monitoring for ${minutesToUse} minutes`);
        try {
          await NativeAppBlocker.startActivityMonitoring(minutesToUse, warningMinutes);
          console.log(`✅ [startSession] DeviceActivity monitoring active - will trigger shields at ${minutesToUse}min`);
        } catch (monitorError) {
          console.warn('⚠️ [startSession] DeviceActivity monitoring failed (non-critical):', monitorError.message);
          // Don't fail the session if monitoring doesn't work
        }
      } catch (error) {
        console.error('Error unblocking apps for session:', error);
      }
    }

    return { success: true, sessionEndsAt: new Date(endTimeMs), blockingEnabled };
  };

  const endSession = async (endedEarly = false) => {
    // Calculate actual session duration
    const actualDurationSeconds = sessionStartTime 
      ? Math.floor((Date.now() - new Date(sessionStartTime).getTime()) / 1000)
      : 0;
    
    // End Supabase session if exists
    if (currentSupabaseSessionId && userId) {
      await endScreenTimeSession(currentSupabaseSessionId, endedEarly, actualDurationSeconds);
      setCurrentSupabaseSessionId(null);
    }
    
    setIsSessionActive(false);
    setSessionStartTime(null);
    setSessionEndTime(null); // Clear the end time
    setSessionRemainingSeconds(0);
    
    // Cancel scheduled notification since session is ending early or naturally
    await cancelSessionEndNotification();
    
    // ✅ Simple: blocker timer continues counting, no reset needed
    // The useEffect will automatically keep incrementing if blocking is active

    // Update session completed count
    const newStats = {
      ...todayStats,
      sessionsCompleted: (todayStats.sessionsCompleted || 0) + 1
    };
    setTodayStats(newStats);

    // ✅ FIX: Don't reset blockerTimerSeconds - it should continue from where it was
    await saveScreenTimeData({
      sessionActive: false,
      sessionStartTime: null,
      sessionEndTime: null, // Clear end time in storage
      sessionRemainingSeconds: 0,
      // ✅ REMOVED: blockerTimerSeconds: 0 - this was resetting the counter!
      todayStats: newStats
    });

    // ✅ ENHANCED: Force block apps AND send notification when session ends
    if (isBlockingActive && Platform.OS === 'ios') {
      console.log('🔒 [endSession] Force re-blocking apps after session end...');
      
      // 🆕 Stop DeviceActivity monitoring since session is ending
      try {
        await NativeAppBlocker.stopActivityMonitoring();
        console.log('🛑 [endSession] DeviceActivity monitoring stopped');
      } catch (stopError) {
        console.warn('⚠️ [endSession] Failed to stop monitoring (non-critical):', stopError.message);
      }
      
      try {
        // Use forceBlockAndNotify to immediately block and notify user
        // NOTE: Only sends ONE notification (via native code) to avoid spam
        const blockResult = await NativeAppBlocker.forceBlockAndNotify(
          "⏰ Time's Up!",
          "Your screen time is over. Time to move on to your next routine!"
        );
        console.log(`✅ [endSession] Apps force blocked with notification:`, blockResult);
        
        // NOTE: Removed duplicate Expo notification - forceBlockAndNotify already sends one
        
      } catch (error) {
        console.error('❌ [endSession] Force block failed, trying fallback:', error);
        try {
          // Fallback to regular blocking
          await NativeAppBlocker.blockSelectedApps();
          
          // Only send notification here since forceBlockAndNotify failed
          await Notifications.scheduleNotificationAsync({
            content: {
              title: "⏰ Time's Up!",
              body: "Your screen time session has ended. Apps are now blocked.",
              sound: true,
            },
            trigger: null,
          });
        } catch (fallbackError) {
          console.error('❌ [endSession] All blocking attempts failed:', fallbackError);
        }
      }
    }

    return { success: true };
  };

  const extendSession = async (additionalMinutes) => {
    if (additionalMinutes > bankedMinutes) {
      return { success: false, error: 'Not enough banked minutes' };
    }

    if (!isSessionActive) {
      return { success: false, error: 'No active session' };
    }

    const newBanked = bankedMinutes - additionalMinutes;
    const additionalSeconds = additionalMinutes * 60;
    const newRemaining = sessionRemainingSeconds + additionalSeconds;
    
    // Calculate new end time
    const newEndTimeMs = Date.now() + newRemaining * 1000;
    const newEndTime = new Date(newEndTimeMs).toISOString();
    
    setBankedMinutes(newBanked);
    setSessionRemainingSeconds(newRemaining);
    setSessionEndTime(newEndTime); // Update end time

    const newStats = {
      ...todayStats,
      minutesUsed: todayStats.minutesUsed + additionalMinutes
    };
    setTodayStats(newStats);

    await saveScreenTimeData({
      bankedMinutes: newBanked,
      sessionRemainingSeconds: newRemaining,
      sessionEndTime: newEndTime, // Save new end time
      todayStats: newStats
    });

    // Reschedule notification for new end time
    await scheduleSessionEndNotification(newEndTimeMs);
    

    return { success: true, newRemaining };
  };

  const toggleBlocking = async (enabled) => {
    // Request iOS Screen Time permissions if enabling
    if (enabled && Platform.OS === 'ios') {
      try {
        
        // Request Screen Time authorization (may return false even when working)
        const authResult = await NativeAppBlocker.requestAuthorization();
        
        // ✅ FIXED: Proceed with blocking regardless of authResult.authorized
        // The authorization check is unreliable - Screen Time often works even when it returns false
        console.log('🔒 [toggleBlocking] Authorization result:', authResult.authorized, '- proceeding anyway');
        
        // ✅ End any active unblock session (user is manually re-enabling blocking)
        if (currentSupabaseSessionId && userId) {
          const actualDurationSeconds = tempUnblockEndTime 
            ? Math.floor((Date.now() - (new Date(tempUnblockEndTime).getTime() - (tempUnblockDurationMinutes * 60 * 1000))) / 1000)
            : 0;
          console.log(`📊 [toggleBlocking ON] Ending unblock session early ${currentSupabaseSessionId.substring(0, 8)}... (duration: ${actualDurationSeconds}s)`);
          
          const endResult = await endScreenTimeSession(currentSupabaseSessionId, true, actualDurationSeconds);
          console.log('📊 [toggleBlocking ON] End session result:', endResult);
          setCurrentSupabaseSessionId(null);
        }
        
        // Clear temp unblock state if active
        if (tempUnblockEndTime) {
          setTempUnblockEndTime(null);
          await cancelReblockNotification();
        }
        
        // Enable blocking state
        setIsBlockingActive(true);
        
        // ✅ NEW: Update BlockingStatsService (timestamp-based tracking)
        await BlockingStatsService.startBlocking();
        
        // ✅ RESET: Start a fresh block window when toggling ON
        console.log(`📊 [toggleBlocking ON] Resetting currentBlockWindowSeconds to 0 (was ${currentBlockWindowSeconds})`);
        setCurrentBlockWindowSeconds(0);
        currentBlockWindowRef.current = 0;
        
        await saveScreenTimeData({ 
          isBlockingActive: true,
          blockerTimerSeconds: dbBlockingStats.blockedSeconds || 0, // Preserve daily total
          currentBlockWindowSeconds: 0, // ✅ Reset block window for fresh start
          currentSupabaseSessionId: null,
          tempUnblockEndTime: null,
        });
        
        // ✅ ENHANCED: Force block apps with retries when toggling on (if no session is active)
        if (!isSessionActive) {
          console.log('🔒 [toggleBlocking ON] Force blocking apps with retries...');
          try {
            const blockResult = await NativeAppBlocker.forceBlockApps(3);
            if (blockResult.success) {
              console.log(`✅ [toggleBlocking ON] Apps force blocked successfully in ${blockResult.attempts} attempt(s)`);
            } else {
              console.log('⚠️ [toggleBlocking ON] Force block returned failure, trying regular block...');
              await NativeAppBlocker.blockSelectedApps();
            }
          } catch (blockError) {
            console.log('⚠️ [toggleBlocking ON] Force block failed, trying regular block:', blockError);
            try {
              await NativeAppBlocker.blockSelectedApps();
            } catch (fallbackError) {
              console.log('⚠️ [toggleBlocking ON] Regular block also failed:', fallbackError);
            }
            // Continue anyway - blocking state is enabled
          }
        } else {
          console.log('ℹ️ [toggleBlocking ON] Session active, skipping immediate block');
        }
        
        return { success: true, authorized: true };
      } catch (error) {
        console.log('⚠️ [toggleBlocking] Error during toggle, but may still work:', error.message);
        
        // Check if error is due to module not being installed
        const isModuleMissing = error.message && error.message.includes('Native module not installed');
        
        if (isModuleMissing) {
          setIsBlockingActive(false);
          return { 
            success: false, 
            error: 'Setup Required',
            message: 'The Screen Time native module needs to be added to Xcode.',
            needsSetup: true,
            authorized: false 
          };
        }
        
        // For other errors, assume it might still work and set state
        setIsBlockingActive(true);
        return { success: true, authorized: true };
      }
    } else if (!enabled && Platform.OS === 'ios') {
      // 🛡️ BULLETPROOF: Disable blocking - use centralized unblock to ensure session is saved
      try {
        console.log('🛡️ [toggleBlocking OFF] Using bulletproof unblock...');
        
        // ✅ End the current Supabase session if one exists (user is ending unblock early)
        if (currentSupabaseSessionId && userId) {
          const actualDurationSeconds = tempUnblockEndTime 
            ? Math.floor((Date.now() - (new Date(tempUnblockEndTime).getTime() - (tempUnblockDurationMinutes * 60 * 1000))) / 1000)
            : 0;
          console.log(`📊 [toggleBlocking OFF] Ending session early ${currentSupabaseSessionId.substring(0, 8)}... (duration: ${actualDurationSeconds}s)`);
          
          const endResult = await endScreenTimeSession(currentSupabaseSessionId, true, actualDurationSeconds);
          console.log('📊 [toggleBlocking OFF] End session result:', endResult);
          setCurrentSupabaseSessionId(null);
        }
        
        // Clear temp unblock state if active
        if (tempUnblockEndTime) {
          setTempUnblockEndTime(null);
          await cancelReblockNotification();
        }
        
        // ✅ Increment unblock count and save to AsyncStorage
        const newStats = {
          ...todayStats,
          unblockCount: (todayStats.unblockCount || 0) + 1
        };
        setTodayStats(newStats);
        await saveScreenTimeData({ todayStats: newStats });
        
        // 🛡️ BULLETPROOF: Save block window and unblock
        // NOTE: saveBlockWindowAndUnblock already calls BlockingStatsService.stopBlocking()
        const unblockResult = await saveBlockWindowAndUnblock('toggle_off');
        console.log('🛡️ [toggleBlocking OFF] Bulletproof unblock result:', unblockResult);
        
        // Save additional state
        await saveScreenTimeData({ 
          currentSupabaseSessionId: null,
          tempUnblockEndTime: null,
        });
        
        return { success: true, savedBlockWindow: unblockResult.savedBlockWindow };
      } catch (error) {
        console.error('❌ Error disabling blocking:', error);
        // Still disable the toggle even if unblock fails
        setIsBlockingActive(false);
        await saveScreenTimeData({ 
          isBlockingActive: false
        });
        return { success: true, warning: 'Disabled but may have had save error' };
      }
    } else {
      // Non-iOS or other cases
      setIsBlockingActive(enabled);
      await saveScreenTimeData({ isBlockingActive: enabled });
      return { success: true };
    }
  };

  // ✅ NEW: Toggle blocking off with timed auto re-block
  const toggleBlockingWithTimer = async (unblockMinutes = 5) => {
    if (Platform.OS !== 'ios') {
      return { success: false, error: 'Only available on iOS' };
    }
    
    try {
      // ✅ FIX: Use currentBlockWindowSeconds (this block window) instead of blockerTimerSeconds (daily total)
      // This ensures we capture only the duration of THIS block window, not the entire day's blocked time
      const blockedSecondsBeforeUnblock = currentBlockWindowSeconds;
      
      console.log('🔍 [toggleBlockingWithTimer] Current state:', {
        userId: userId ? `${userId.substring(0, 8)}...` : 'null',
        currentBlockWindowSeconds, // ✅ This is what we save to Supabase
        blockerTimerSeconds: dbBlockingStats.blockedSeconds || 0, // Daily total (for reference)
        isBlockingActive,
        unblockMinutes,
      });
      
      // ✅ Create a new unblock session in Supabase to track this unblock period
      // The blocked_seconds_before represents how long they were blocked in THIS block window
      let supabaseSessionId = null;
      if (userId) {
        console.log(`📊 [toggleBlockingWithTimer] Creating unblock session record in Supabase with block window: ${blockedSecondsBeforeUnblock}s`);
        const sessionResult = await startScreenTimeSession(
          userId, 
          unblockMinutes, 
          blockedSecondsBeforeUnblock
        );
        console.log('📊 [toggleBlockingWithTimer] Session creation result:', sessionResult);
        
        if (sessionResult.success) {
          supabaseSessionId = sessionResult.sessionId;
          setCurrentSupabaseSessionId(supabaseSessionId);
        } else {
          console.error('❌ [toggleBlockingWithTimer] Failed to create session:', sessionResult.error);
        }
      } else {
        console.warn('⚠️ [toggleBlockingWithTimer] No userId available, skipping session creation');
      }
      
      // ✅ DO NOT reset blockerTimerSeconds - it should accumulate for the entire day
      // But DO reset currentBlockWindowSeconds - it will start fresh when blocking resumes
      console.log(`📊 [toggleBlockingWithTimer] Keeping blockerTimerSeconds at ${dbBlockingStats.blockedSeconds || 0} (daily total)`);
      console.log(`📊 [toggleBlockingWithTimer] Resetting currentBlockWindowSeconds (was ${currentBlockWindowSeconds})`);
      setCurrentBlockWindowSeconds(0);
      currentBlockWindowRef.current = 0;
      
      // ✅ Increment unblock count and save to AsyncStorage
      const newStats = {
        ...todayStats,
        unblockCount: (todayStats.unblockCount || 0) + 1
      };
      setTodayStats(newStats);
      await saveScreenTimeData({ todayStats: newStats });
      
      // Unblock all apps
      await NativeAppBlocker.unblockAllApps();
      
      // Calculate end time
      const endTimeMs = Date.now() + (unblockMinutes * 60 * 1000);
      const endTime = new Date(endTimeMs).toISOString();
      
      // Set state
      setIsBlockingActive(false);
      setTempUnblockEndTime(endTime);
      setTempUnblockDurationMinutes(unblockMinutes);
      
      // ✅ NEW: Update BlockingStatsService (timestamp-based tracking)
      await BlockingStatsService.stopBlocking();
      
      // Schedule notification for when unblock ends
      await scheduleReblockNotification(endTimeMs, unblockMinutes);
      
      // Save state - reset currentBlockWindowSeconds for next block window
      await saveScreenTimeData({ 
        isBlockingActive: false,
        tempUnblockEndTime: endTime,
        tempUnblockDurationMinutes: unblockMinutes,
        blockerTimerSeconds: dbBlockingStats.blockedSeconds || 0, // Preserve daily total
        currentBlockWindowSeconds: 0, // ✅ Reset for next block window
        currentSupabaseSessionId: supabaseSessionId,
      });
      
      return { 
        success: true, 
        unblockMinutes,
        endTime,
        endTimeMs,
        sessionId: supabaseSessionId,
      };
    } catch (error) {
      console.error('❌ Error disabling blocking with timer:', error);
      return { success: false, error: error.message };
    }
  };

  const updateBlockedApps = async (appCount) => {
    // Store the count of selected apps
    // The actual tokens are stored in native code
    const apps = Array(appCount).fill('selected');
    setBlockedApps(apps);
    await saveScreenTimeData({ blockedApps: apps });
    
    
    // Block apps immediately if blocking is enabled and no session is active
    if (isBlockingActive && Platform.OS === 'ios' && !isSessionActive) {
      try {
        await NativeAppBlocker.blockSelectedApps();
        
        // ✅ FIX: Start BlockingStatsService tracking when apps are first blocked
        // This ensures new users who select apps during onboarding get their meter tracking started
        console.log('🎯 [updateBlockedApps] Starting BlockingStatsService tracking for new user...');
        await BlockingStatsService.startBlocking();
        const stats = BlockingStatsService.getCurrentStats();
        setDbBlockingStats(stats);
        console.log('✅ [updateBlockedApps] BlockingStatsService started, stats:', stats);
      } catch (error) {
        console.error('⚠️ Error blocking apps:', error);
      }
    } else if (isSessionActive) {
    } else if (!isBlockingActive) {
    }
    
    return { success: true };
  };

  const selectAppsToBlock = async () => {
    if (Platform.OS !== 'ios') {
      return { success: false, error: 'Only available on iOS' };
    }
    
    try {
      // ✅ CRITICAL: Must request authorization BEFORE showing app picker
      // The FamilyActivityPicker will be empty if not authorized
      console.log('🔐 [selectAppsToBlock] Checking authorization before showing picker...');
      
      // First check current authorization status
      try {
        const statusResult = await NativeAppBlocker.checkAuthorizationStatus();
        console.log('🔐 [selectAppsToBlock] Current auth status:', statusResult);
        
        // Handle both string and object responses
        const currentStatus = statusResult?.status || statusResult;
        
        if (currentStatus === 'denied') {
          // User previously denied - they need to enable in Settings
          Alert.alert(
            'Screen Time Permission Required',
            'You previously denied Screen Time access. Please go to Settings > Screen Time > App & Website Activity to enable it, then try again.',
            [
              { text: 'Cancel', style: 'cancel' },
              { 
                text: 'Open Settings', 
                onPress: () => Linking.openSettings()
              }
            ]
          );
          return { 
            success: false, 
            error: 'Screen Time permission denied. Please enable in Settings.' 
          };
        }
        
        // If not approved, request authorization
        const isAuthorized = currentStatus === 'approved' || currentStatus === 'authorized' || currentStatus?.status === 'authorized';
        if (!isAuthorized) {
          console.log('🔐 [selectAppsToBlock] Requesting authorization...');
          const authResult = await NativeAppBlocker.requestAuthorization();
          console.log('🔐 [selectAppsToBlock] Authorization result:', authResult);
          
          const authSuccess = authResult.authorized || authResult.success || authResult.status === 'authorized';
          if (!authSuccess) {
            Alert.alert(
              'Screen Time Permission Required',
              'Screen Time permission is required to select apps to block. Please grant permission when prompted.',
              [{ text: 'OK' }]
            );
            return { 
              success: false, 
              error: 'Screen Time permission is required to select apps.' 
            };
          }
        }
      } catch (authError) {
        console.error('⚠️ [selectAppsToBlock] Authorization error:', authError);
        // Continue anyway - might already be authorized
      }
      
      // Check if presentAppPicker is available
      if (typeof NativeAppBlocker.presentAppPicker !== 'function') {
        console.error('⚠️ presentAppPicker method not implemented in native module');
        return { 
          success: false, 
          error: 'App picker not yet implemented. Please add the FamilyActivityPicker to your Swift code.' 
        };
      }
      
      // Present the native app picker (uses AppSelectionModule)
      console.log('📱 [selectAppsToBlock] Presenting app picker...');
      const result = await NativeAppBlocker.presentAppPicker();
      console.log('📱 [selectAppsToBlock] Picker result:', result);
      
      if (result.success && !result.cancelled) {
        // Update blocked apps with the count (Swift returns selectedCount)
        const appCount = result.selectedCount || result.count || 0;
        await updateBlockedApps(appCount);
        
        
        return { 
          success: true, 
          count: appCount,
          categories: result.hasCategories ? 1 : 0  // Simplified for now
        };
      } else if (result.cancelled) {
        return { success: false, cancelled: true };
      }
      
      return result;
    } catch (error) {
      console.error('❌ Error selecting apps:', error);
      return { success: false, error: error.message };
    }
  };

  const pauseBlocking = async (durationMinutes = 5) => {
    const pauseUntil = new Date(Date.now() + durationMinutes * 60 * 1000).toISOString();
    setBlockingPaused(true);
    setPauseEndTime(pauseUntil);
    setShowBlocker(false);
    await saveScreenTimeData({ blockingPaused: true, pauseEndTime: pauseUntil });
    return { success: true, pauseUntil };
  };

  const resumeBlocking = async () => {
    setBlockingPaused(false);
    setPauseEndTime(null);
    await saveScreenTimeData({ blockingPaused: false, pauseEndTime: null });
    return { success: true };
  };

  const shouldShowBlocker = () => {
    if (!isBlockingActive) return false;
    if (blockingPaused) return false;
    if (isSessionActive) return false;
    return true;
  };

  const dismissBlocker = () => {
    setShowBlocker(false);
    setCurrentBlockedApp(null);
  };

  const updateRewardSettings = async (settings) => {
    const updates = {};
    
    if (settings.actionRewardMinutes !== undefined) {
      setActionRewardMinutes(settings.actionRewardMinutes);
      updates.actionRewardMinutes = settings.actionRewardMinutes;
    }
    
    if (settings.routineRewardMinutes !== undefined) {
      setRoutineRewardMinutes(settings.routineRewardMinutes);
      updates.routineRewardMinutes = settings.routineRewardMinutes;
    }
    
    if (settings.screenTimeCap !== undefined) {
      setScreenTimeCap(settings.screenTimeCap);
      updates.screenTimeCap = settings.screenTimeCap;
      
      // If new cap is lower than current banked minutes, cap the banked minutes
      if (bankedMinutes > settings.screenTimeCap) {
        setBankedMinutes(settings.screenTimeCap);
        updates.bankedMinutes = settings.screenTimeCap;
      }
    }
    
    await saveScreenTimeData(updates);
    return { success: true };
  };

  const resetDailyStats = async () => {
    const resetStats = {
      minutesEarned: 0,
      minutesUsed: 0,
      actionsCompleted: 0,
      routinesCompleted: 0,
      phonePickups: 0,
      lastPickupTime: null,
      firstPickupTime: null,
      unblockCount: 0,
      sessionsCompleted: 0,
      blockerShownCount: 0,
      lastResetDate: new Date().toDateString(),
    };
    setTodayStats(resetStats);
    await saveScreenTimeData({ todayStats: resetStats });
    
    // Also reset focus time
    setFocusTimeSeconds(0);
    focusTimeRef.current = 0;
    await AsyncStorage.setItem('focusTimeSeconds', '0');
    await AsyncStorage.setItem('focusTimeLastResetDate', new Date().toDateString());
  };

  const resetVicePunches = async () => {
    setRoutinePunches(0);
    setActionPunches(0);
    await saveScreenTimeData({ routinePunches: 0, actionPunches: 0 });
    return { success: true };
  };

  const spendCash = async (amount) => {
    if (amount > bankedCash) {
      return { success: false, error: 'Not enough cash' };
    }
    const newBankedCash = bankedCash - amount;
    const newTotalSpent = totalSpent + amount;
    setBankedCash(newBankedCash);
    setTotalSpent(newTotalSpent);
    await saveScreenTimeData({ 
      bankedCash: newBankedCash,
      totalSpent: newTotalSpent 
    });
    return { success: true, newBalance: newBankedCash };
  };

  const value = {
    bankedMinutes,
    bankedCash,
    totalSpent,
    routinePunches,
    actionPunches,
    isSessionActive,
    sessionRemainingSeconds,
    sessionEndTime,
    blockedApps,
    todayStats,
    isLoading,
    actionRewardMinutes,
    routineRewardMinutes,
    screenTimeCap,
    isBlockingActive,
    blockingPaused,
    pauseEndTime,
    showBlocker,
    currentBlockedApp,
    // ✅ SIMPLIFIED: Old counter variables now sourced from dbBlockingStats
    // These are kept for backwards compatibility with UI components
    blockerTimerSeconds: dbBlockingStats.blockedSeconds || 0,
    unblockedSessionSeconds: dbBlockingStats.unblockedSeconds || 0,
    // ✅ Database-backed blocking stats (timestamp-based, works in background!)
    dbBlockingStats,
    // ✅ Helper to get today's accurate blocking stats (uses DB - the single source of truth)
    todayBlockingStats: (() => {
      const blockedSeconds = dbBlockingStats.blockedSeconds || 0;
      const unblockedSeconds = dbBlockingStats.unblockedSeconds || 0;
      const totalSeconds = dbBlockingStats.totalSeconds || 0;
      
      // ✅ FIX: If totalSeconds is 0 and blocking is active, show 100% blocked
      let blockedPercentage = dbBlockingStats.blockedPercentage || 0;
      let unblockedPercentage = dbBlockingStats.unblockedPercentage || 0;
      
      if (totalSeconds === 0 && isBlockingActive) {
        blockedPercentage = 100;
        unblockedPercentage = 0;
      }
      
      return {
        blockedSeconds,
        unblockedSeconds,
        totalSeconds,
        blockedPercentage,
        unblockedPercentage,
      };
    })(),
    // ✅ Focus time tracking (aggregated from routine_timer_results in Supabase)
    focusTimeSeconds,
    focusTimeSeconds,
    // ✅ Current block window (for Top 10 Longest Blocks tracking)
    currentBlockWindowSeconds,
    // ✅ Temporary unblock state
    tempUnblockEndTime,
    tempUnblockDurationMinutes,
    // ✅ Notification settings and functions
    notificationSettings,
    updateNotificationSettings,
    formatBlockerTime,
    startSession,
    endSession,
    extendSession,
    awardScreenTime,
    awardScreenTimeWithUnblockPrompt, // 🆕 Award and prompt to unblock
    updateBlockedApps,
    selectAppsToBlock,
    toggleBlocking,
    toggleBlockingWithTimer,
    pauseBlocking,
    resumeBlocking,
    shouldShowBlocker,
    dismissBlocker,
    updateRewardSettings,
    resetDailyStats,
    resetVicePunches,
    spendCash,
    getSessionTimeRemaining: () => {
      const mins = Math.floor(sessionRemainingSeconds / 60);
      const secs = sessionRemainingSeconds % 60;
      return { minutes: mins, seconds: secs };
    },
    // ✅ NEW: Get historical blocking stats for charts/analysis
    getBlockingHistory: async (days = 30) => {
      return await BlockingStatsService.getHistoricalStats(days);
    },
    // ✅ NEW: Force sync current timers to Supabase
    syncBlockingTimers: async () => {
      return await BlockingStatsService.syncCurrentTimersToSupabase();
    },
  };

  return (
    <ScreenTimeContext.Provider value={value}>
      {children}
    </ScreenTimeContext.Provider>
  );
};

export const useScreenTime = () => {
  const context = useContext(ScreenTimeContext);
  if (!context) {
    throw new Error('useScreenTime must be used within a ScreenTimeProvider');
  }
  return context;
};