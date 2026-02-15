// components/Screens/ScreenTime/ScreenTimeContext.js
// UPDATED VERSION WITH NATIVE iOS BLOCKING

import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform, Alert } from 'react-native';
import { supabase, getCurrentUserId } from '../../Superbase/supabaseClient';
import NativeAppBlocker from './NativeAppBlocker';

const ScreenTimeContext = createContext();

export const ScreenTimeProvider = ({ children }) => {
  const [bankedMinutes, setBankedMinutes] = useState(0);
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [sessionStartTime, setSessionStartTime] = useState(null);
  const [sessionRemainingSeconds, setSessionRemainingSeconds] = useState(0);
  const [blockedApps, setBlockedApps] = useState(['all']);
  const [isLoading, setIsLoading] = useState(true);
  const [userId, setUserId] = useState(null);
  const [todayStats, setTodayStats] = useState({
    minutesEarned: 0,
    minutesUsed: 0,
    actionsCompleted: 0,
    routinesCompleted: 0,
    unblockCount: 0
  });
  
  // App blocking state
  const [isBlockingActive, setIsBlockingActive] = useState(false);
  const [blockingPaused, setBlockingPaused] = useState(false);
  const [pauseEndTime, setPauseEndTime] = useState(null);
  const [showBlocker, setShowBlocker] = useState(false);
  const [currentBlockedApp, setCurrentBlockedApp] = useState(null);
  const [nativeBlockingAuthorized, setNativeBlockingAuthorized] = useState(false);
  
  // Configurable settings with defaults
  const [actionRewardMinutes, setActionRewardMinutes] = useState(5);
  const [routineRewardMinutes, setRoutineRewardMinutes] = useState(15);
  const [screenTimeCap, setScreenTimeCap] = useState(180);

  useEffect(() => {
    initializeScreenTime();
    checkNativeBlockingAvailability();
  }, []);

  useEffect(() => {
    let interval;
    if (isSessionActive && sessionRemainingSeconds > 0) {
      interval = setInterval(() => {
        setSessionRemainingSeconds(prev => {
          if (prev <= 1) {
            endSession();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isSessionActive, sessionRemainingSeconds]);

  // Monitor app state for iOS blocking (fallback for non-native)
  useEffect(() => {
    if (Platform.OS !== 'ios' || !isBlockingActive) return;

    const subscription = AppState.addEventListener('change', nextAppState => {
      if (nextAppState === 'active' && !blockingPaused && !isSessionActive) {
        // Only show in-app blocker if native blocking isn't active
        if (!nativeBlockingAuthorized) {
          checkCurrentApp();
        }
      } else if (nextAppState === 'background' || nextAppState === 'inactive') {
        setShowBlocker(false);
      }
    });

    return () => subscription.remove();
  }, [isBlockingActive, blockingPaused, isSessionActive, nativeBlockingAuthorized]);

  // Check if blocking pause has expired
  useEffect(() => {
    let interval;
    if (blockingPaused && pauseEndTime) {
      interval = setInterval(() => {
        if (new Date() >= new Date(pauseEndTime)) {
          resumeBlocking();
        }
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [blockingPaused, pauseEndTime]);

  // Sync native blocking with session state
  useEffect(() => {
    if (Platform.OS === 'ios' && NativeAppBlocker.isAvailable()) {
      syncNativeBlocking();
    }
  }, [isSessionActive, isBlockingActive, blockingPaused]);

  const checkNativeBlockingAvailability = async () => {
    if (Platform.OS !== 'ios') return;
    
    if (NativeAppBlocker.isAvailable()) {
      try {
        const status = await NativeAppBlocker.checkAuthorizationStatus();
        setNativeBlockingAuthorized(status.authorized);
      } catch (error) {
        console.error('Error checking native blocking:', error);
      }
    }
  };

  const syncNativeBlocking = async () => {
    if (!NativeAppBlocker.isAvailable()) return;
    
    try {
      // Enable native blocking if:
      // - Blocking is active
      // - Not paused
      // - No active session
      const shouldBlock = isBlockingActive && !blockingPaused && !isSessionActive;
      
      if (shouldBlock && nativeBlockingAuthorized) {
        await NativeAppBlocker.blockAllApps();
      } else if (nativeBlockingAuthorized) {
        await NativeAppBlocker.unblockAllApps();
      }
    } catch (error) {
      console.error('Error syncing native blocking:', error);
    }
  };

  const initializeScreenTime = async () => {
    const id = await getCurrentUserId();
    setUserId(id);
    await loadScreenTimeData(id);
  };

  const checkCurrentApp = async () => {
    if (Platform.OS !== 'ios') return;
    
    try {
      const shouldBlock = blockedApps.includes('all') || blockedApps.length > 0;
      
      if (shouldBlock) {
        setTimeout(() => {
          if (!isSessionActive && !blockingPaused) {
            setCurrentBlockedApp(blockedApps.includes('all') ? 'All Apps' : 'Selected Apps');
            setShowBlocker(true);
          }
        }, 500);
      }
    } catch (error) {
    }
  };

  const loadScreenTimeData = async (uid) => {
    try {
      setIsLoading(true);
      
      const storedData = await AsyncStorage.getItem('screenTimeData');
      if (storedData) {
        const parsed = JSON.parse(storedData);
        setBankedMinutes(parsed.bankedMinutes || 0);
        setBlockedApps(parsed.blockedApps || ['all']);
        setTodayStats(parsed.todayStats || {
          minutesEarned: 0,
          minutesUsed: 0,
          actionsCompleted: 0,
          routinesCompleted: 0
        });
        
        setIsBlockingActive(parsed.isBlockingActive || false);
        setBlockingPaused(parsed.blockingPaused || false);
        setPauseEndTime(parsed.pauseEndTime || null);
        
        setActionRewardMinutes(parsed.actionRewardMinutes || 5);
        setRoutineRewardMinutes(parsed.routineRewardMinutes || 15);
        setScreenTimeCap(parsed.screenTimeCap || 180);
      }
    } catch (error) {
    } finally {
      setIsLoading(false);
    }
  };

  const saveScreenTimeData = async (additionalData = {}) => {
    try {
      const data = {
        bankedMinutes,
        blockedApps,
        todayStats,
        sessionActive: isSessionActive,
        sessionStartTime,
        sessionRemainingSeconds,
        isBlockingActive,
        blockingPaused,
        pauseEndTime,
        actionRewardMinutes,
        routineRewardMinutes,
        screenTimeCap,
        lastUpdated: new Date().toISOString(),
        ...additionalData
      };
      await AsyncStorage.setItem('screenTimeData', JSON.stringify(data));
    } catch (error) {
    }
  };

const awardScreenTime = async (minutes, activityName, activityType) => {
  try {
    // Get current banked time
    const { data: profile, error: fetchError } = await supabase
      .from('profiles')
      .select('banked_screen_time')
      .eq('id', userId)
      .single();
    
    if (fetchError) throw fetchError;
    
    const currentBanked = profile?.banked_screen_time || 0;
    const newTotal = currentBanked + minutes;
    
    // Update in database
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ banked_screen_time: newTotal })
      .eq('id', userId);
    
    if (updateError) throw updateError;
    
    // Update local state
    setBankedScreenTime(newTotal);
    
    // Also update AsyncStorage as backup
    await AsyncStorage.setItem('bankedScreenTime', newTotal.toString());
    
  }
};

const getBankedTime = async () => {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('banked_screen_time')
      .eq('id', userId)
      .single();
    
    if (error) throw error;
    
    return data?.banked_screen_time || 0;
  } catch (error) {
    // Fallback to AsyncStorage
    const stored = await AsyncStorage.getItem('bankedScreenTime');
    return stored ? parseInt(stored) : 0;
  }
};

  const startSession = async (minutesToUse) => {
    if (minutesToUse > bankedMinutes) {
      return { success: false, error: 'Not enough banked minutes' };
    }

    if (minutesToUse <= 0) {
      return { success: false, error: 'Must use at least 1 minute' };
    }

    const newBanked = bankedMinutes - minutesToUse;
    const seconds = minutesToUse * 60;
    
    setBankedMinutes(newBanked);
    setIsSessionActive(true);
    setSessionStartTime(new Date().toISOString());
    setSessionRemainingSeconds(seconds);

    const newStats = {
      ...todayStats,
      minutesUsed: todayStats.minutesUsed + minutesToUse,
      unblockCount: (todayStats.unblockCount || 0) + 1
    };
    setTodayStats(newStats);

    await saveScreenTimeData({
      bankedMinutes: newBanked,
      sessionActive: true,
      sessionStartTime: new Date().toISOString(),
      sessionRemainingSeconds: seconds,
      todayStats: newStats
    });

    // Disable native blocking during session
    if (NativeAppBlocker.isAvailable() && nativeBlockingAuthorized) {
      try {
        await NativeAppBlocker.unblockAllApps();
      } catch (error) {
        console.error('Error unblocking apps:', error);
      }
    }

    return { success: true, sessionEndsAt: new Date(Date.now() + seconds * 1000) };
  };

  const endSession = async () => {
    setIsSessionActive(false);
    setSessionStartTime(null);
    setSessionRemainingSeconds(0);

    await saveScreenTimeData({
      sessionActive: false,
      sessionStartTime: null,
      sessionRemainingSeconds: 0
    });

    // Re-enable native blocking after session
    if (NativeAppBlocker.isAvailable() && nativeBlockingAuthorized && isBlockingActive) {
      try {
        await NativeAppBlocker.blockAllApps();
      } catch (error) {
        console.error('Error re-blocking apps:', error);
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
    
    setBankedMinutes(newBanked);
    setSessionRemainingSeconds(newRemaining);

    const newStats = {
      ...todayStats,
      minutesUsed: todayStats.minutesUsed + additionalMinutes
    };
    setTodayStats(newStats);

    await saveScreenTimeData({
      bankedMinutes: newBanked,
      sessionRemainingSeconds: newRemaining,
      todayStats: newStats
    });

    return { success: true, newRemaining };
  };

  const updateBlockedApps = async (apps) => {
    setBlockedApps(apps);
    await saveScreenTimeData({ blockedApps: apps });
    return { success: true };
  };

  const toggleBlocking = async (enabled) => {
    // Request native authorization if enabling for the first time
    if (enabled && Platform.OS === 'ios' && NativeAppBlocker.isAvailable() && !nativeBlockingAuthorized) {
      try {
        const result = await NativeAppBlocker.requestAuthorization();
        if (result.authorized) {
          setNativeBlockingAuthorized(true);
          Alert.alert(
            'Authorization Granted',
            'Phoenix can now block apps using iOS Screen Time API. Apps will be truly blocked at the system level.'
          );
        } else {
          Alert.alert(
            'Authorization Denied',
            'Without Screen Time permission, Phoenix will show blocking reminders but cannot enforce blocks at the system level.'
          );
        }
      } catch (error) {
        Alert.alert(
          'Authorization Failed',
          'Could not get Screen Time permissions. Blocking will use fallback mode.'
        );
      }
    }
    
    setIsBlockingActive(enabled);
    await saveScreenTimeData({ isBlockingActive: enabled });
    
    // Apply native blocking immediately if authorized
    if (enabled && nativeBlockingAuthorized && !isSessionActive) {
      try {
        await NativeAppBlocker.blockAllApps();
      } catch (error) {
        console.error('Error enabling native blocking:', error);
      }
    } else if (!enabled && nativeBlockingAuthorized) {
      try {
        await NativeAppBlocker.unblockAllApps();
      } catch (error) {
        console.error('Error disabling native blocking:', error);
      }
    }
    
    return { success: true };
  };

  const pauseBlocking = async (durationMinutes = 5) => {
    const pauseUntil = new Date(Date.now() + durationMinutes * 60 * 1000).toISOString();
    setBlockingPaused(true);
    setPauseEndTime(pauseUntil);
    setShowBlocker(false);
    
    // Increment unblock count when pausing blocking
    const newStats = {
      ...todayStats,
      unblockCount: (todayStats.unblockCount || 0) + 1
    };
    setTodayStats(newStats);
    
    await saveScreenTimeData({ 
      blockingPaused: true, 
      pauseEndTime: pauseUntil,
      todayStats: newStats
    });
    
    // Temporarily disable native blocking
    if (NativeAppBlocker.isAvailable() && nativeBlockingAuthorized) {
      try {
        await NativeAppBlocker.unblockAllApps();
      } catch (error) {
        console.error('Error pausing native blocking:', error);
      }
    }
    
    return { success: true, pauseUntil };
  };

  const resumeBlocking = async () => {
    setBlockingPaused(false);
    setPauseEndTime(null);
    await saveScreenTimeData({ blockingPaused: false, pauseEndTime: null });
    
    // Re-enable native blocking if it was active
    if (NativeAppBlocker.isAvailable() && nativeBlockingAuthorized && isBlockingActive && !isSessionActive) {
      try {
        await NativeAppBlocker.blockAllApps();
      } catch (error) {
        console.error('Error resuming native blocking:', error);
      }
    }
    
    return { success: true };
  };

  const presentNativeAppPicker = async () => {
    if (!NativeAppBlocker.isAvailable()) {
      Alert.alert('Not Available', 'Native app picker is only available on iOS');
      return { success: false };
    }
    
    try {
      const result = await NativeAppBlocker.presentAppPicker();
      return { success: true, ...result };
    } catch (error) {
      Alert.alert('Error', 'Could not open app picker');
      return { success: false };
    }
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
      routinesCompleted: 0
    };
    setTodayStats(resetStats);
    await saveScreenTimeData({ todayStats: resetStats });
  };

  const value = {
    bankedMinutes,
    isSessionActive,
    sessionRemainingSeconds,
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
    nativeBlockingAuthorized,
    nativeBlockingAvailable: NativeAppBlocker.isAvailable(),
    startSession,
    endSession,
    extendSession,
    awardScreenTime,
    updateBlockedApps,
    toggleBlocking,
    pauseBlocking,
    resumeBlocking,
    shouldShowBlocker,
    dismissBlocker,
    presentNativeAppPicker,
    updateRewardSettings,
    resetDailyStats,
    getSessionTimeRemaining: () => {
      const mins = Math.floor(sessionRemainingSeconds / 60);
      const secs = sessionRemainingSeconds % 60;
      return { minutes: mins, seconds: secs };
    }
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