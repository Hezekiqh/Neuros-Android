import React, { useState, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, Modal, Animated, TextInput, Switch, Platform, Linking } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { useBackground, BACKGROUNDS } from '../../BackgroundContext';
import { useAudio } from '../../AudioContext';
import { fonts } from '../../../utils/fonts';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../Superbase/supabaseClient';
import { useUser } from '../../UserContext';
import notificationService from '../../services/NotificationService';
import scheduledNotificationService from '../../services/ScheduledNotificationService';
import { LEGAL_URLS } from '../../../constants/legal';
import OnboardingScreen from '../Auth/OnboardingScreen';
import * as Notifications from 'expo-notifications';
// Native IAP for in-app purchases
import { purchaseProduct, PRODUCT_IDS, restorePurchases } from '../../../utils/nativeIAP';
// BlockingStatsService for resetting app blocker timers
import BlockingStatsService from '../ScreenTime/services/BlockingStatsService';
import * as Haptics from '../../../utils/haptics';

// Using Orbitron font families to match OnboardingScreen and HeaderBlock
const FONT = {
  TITLE: fonts.orbitronBold,
  BUTTON: fonts.orbitronBold,
  REGULAR: fonts.orbitronRegular,
  BLACK: fonts.orbitronBlack,
  BOLD: fonts.orbitronBold,
};

export default function CommunityHub({ navigation }) {
  const bgContext = useBackground();
  
  // Safety guard: ensure currentBackground and theme are always defined
  const currentBackground = bgContext?.currentBackground || {
    id: 'minimal',
    accentColor: '#00d9ff',
    textColor: '#ffffff',
  };
  
  const theme = bgContext?.theme || {
    cardBg: 'rgba(26, 26, 26, 0.85)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    textPrimary: '#ffffff',
  };
  
  const { 
    changeBackground, 
    isBackgroundUnlocked,
    allBackgrounds 
  } = bgContext || {};
  
  const { isMuted, toggleMute } = useAudio();
  const { profile, refreshUserData, updatePremiumStatus } = useUser();
  const [showFriendsModal, setShowFriendsModal] = useState(false);
  const [showPremiumDetails, setShowPremiumDetails] = useState(false);
  const [showAccountDetails, setShowAccountDetails] = useState(false);
  const [showThemeDetails, setShowThemeDetails] = useState(false);
  const [showCreatorMessage, setShowCreatorMessage] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [lastTapTime, setLastTapTime] = useState(0);
  const [lastTapIndex, setLastTapIndex] = useState(null);
  const [isPremium, setIsPremium] = useState(false);
  const [premiumType, setPremiumType] = useState(null);
  const [loading, setLoading] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [updatingUsername, setUpdatingUsername] = useState(false);
  const [selectedBackgroundId, setSelectedBackgroundId] = useState(currentBackground?.id || 'minimal');
  const [previewBackgroundId, setPreviewBackgroundId] = useState(null); // NEW: Track preview background
  const [savedBackgroundId, setSavedBackgroundId] = useState(currentBackground?.id || 'minimal'); // NEW: Track actual saved background
  const [showNotificationSettings, setShowNotificationSettings] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showThemePremiumPopup, setShowThemePremiumPopup] = useState(false);
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  
  // Notification center states - new notification options
  const [leaderboardUpdateEnabled, setLeaderboardUpdateEnabled] = useState(true);
  const [threeDayConsistencyEnabled, setThreeDayConsistencyEnabled] = useState(true);
  const [lateRoutineAlertsEnabled, setLateRoutineAlertsEnabled] = useState(true);
  const [appBlockRecordEnabled, setAppBlockRecordEnabled] = useState(true);
  const [promiseOverdueEnabled, setPromiseOverdueEnabled] = useState(true);
  
  // Notification time states (store as Date objects for picker, save as hour/minute)
  const [leaderboardTime, setLeaderboardTime] = useState(new Date(2000, 0, 1, 9, 0)); // 9:00 AM default
  const [consistencyTime, setConsistencyTime] = useState(new Date(2000, 0, 1, 9, 0)); // 9:00 AM default
  const [lateRoutineTime, setLateRoutineTime] = useState(new Date(2000, 0, 1, 18, 0)); // 6:00 PM default
  const [promiseTime, setPromiseTime] = useState(new Date(2000, 0, 1, 20, 0)); // 8:00 PM default
  
  // Time picker modal states
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [activeTimePicker, setActiveTimePicker] = useState(null); // 'leaderboard', 'consistency', 'lateRoutine', 'promise'
  
  // Account management states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  
  // Reset options states
  const [showResetOptions, setShowResetOptions] = useState(false);
  const [hasUsedFreeBlockingReset, setHasUsedFreeBlockingReset] = useState(false);
  const [hasUsedFreeRoutineReset, setHasUsedFreeRoutineReset] = useState(false);
  const [hasUsedFreePromiseReset, setHasUsedFreePromiseReset] = useState(false);

  // Free tier themes - only these are available without premium
  const FREE_THEMES = ['pastel', 'minimal', 'minimalWhite', 'spacetime'];

  const arrowFloatAnim = useRef(new Animated.Value(0)).current;
  const arrowRotateAnim = useRef(new Animated.Value(0)).current;
  const scrollViewRef = useRef(null);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(arrowFloatAnim, {
          toValue: -10,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(arrowFloatAnim, {
          toValue: 0,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    ).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(arrowRotateAnim, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: true,
        }),
        Animated.timing(arrowRotateAnim, {
          toValue: 0,
          duration: 1500,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  // Scroll to top when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    }, [])
  );

  // Check premium status on mount
  useEffect(() => {
    checkPremiumStatus();
  }, [profile?.id]);

  // Load notification settings on mount and initialize service
  useEffect(() => {
    const loadNotificationSettings = async () => {
      try {
        const notificationSettings = await AsyncStorage.getItem('notification_settings');
        if (notificationSettings) {
          const parsed = JSON.parse(notificationSettings);
          setLeaderboardUpdateEnabled(parsed.leaderboardUpdate ?? true);
          setThreeDayConsistencyEnabled(parsed.threeDayConsistency ?? true);
          setLateRoutineAlertsEnabled(parsed.lateRoutineAlerts ?? true);
          setAppBlockRecordEnabled(parsed.appBlockRecord ?? true);
          setPromiseOverdueEnabled(parsed.promiseOverdue ?? true);
          
          // Load notification times (stored as {hour, minute})
          if (parsed.leaderboardTime) {
            setLeaderboardTime(new Date(2000, 0, 1, parsed.leaderboardTime.hour, parsed.leaderboardTime.minute));
          }
          if (parsed.consistencyTime) {
            setConsistencyTime(new Date(2000, 0, 1, parsed.consistencyTime.hour, parsed.consistencyTime.minute));
          }
          if (parsed.lateRoutineTime) {
            setLateRoutineTime(new Date(2000, 0, 1, parsed.lateRoutineTime.hour, parsed.lateRoutineTime.minute));
          }
          if (parsed.promiseTime) {
            setPromiseTime(new Date(2000, 0, 1, parsed.promiseTime.hour, parsed.promiseTime.minute));
          }
        }
        
        // Initialize the scheduled notification service with user ID
        if (profile?.id) {
          await scheduledNotificationService.initialize(profile.id);
        }
      } catch (error) {
        console.error('Error loading notification settings:', error);
      }
    };
    loadNotificationSettings();
  }, [profile?.id]);

  // Load free blocking reset status
  useEffect(() => {
    const loadFreeBlockingResetStatus = async () => {
      try {
        const usedReset = await AsyncStorage.getItem('blocking_stats_free_reset_used');
        setHasUsedFreeBlockingReset(usedReset === 'true');
      } catch (error) {
        console.error('Error loading free blocking reset status:', error);
      }
    };
    loadFreeBlockingResetStatus();
  }, []);

  // Load free routine reset status
  useEffect(() => {
    const loadFreeRoutineResetStatus = async () => {
      try {
        const usedReset = await AsyncStorage.getItem('routine_stats_free_reset_used');
        setHasUsedFreeRoutineReset(usedReset === 'true');
      } catch (error) {
        console.error('Error loading free routine reset status:', error);
      }
    };
    loadFreeRoutineResetStatus();
  }, []);

  // Load free promise reset status
  useEffect(() => {
    const loadFreePromiseResetStatus = async () => {
      try {
        const usedReset = await AsyncStorage.getItem('promise_stats_free_reset_used');
        setHasUsedFreePromiseReset(usedReset === 'true');
      } catch (error) {
        console.error('Error loading free promise reset status:', error);
      }
    };
    loadFreePromiseResetStatus();
  }, []);

  // Sync selected background with current background
  useEffect(() => {
    if (currentBackground?.id) {
      setSelectedBackgroundId(currentBackground.id);
      setSavedBackgroundId(currentBackground.id);
    }
  }, [currentBackground?.id]);

  // NEW: Restore saved background when closing theme details
  useEffect(() => {
    if (!showThemeDetails && previewBackgroundId) {
      // User closed theme selector, restore to saved background
      changeBackground(savedBackgroundId);
      setPreviewBackgroundId(null);
    }
  }, [showThemeDetails]);

  const checkPremiumStatus = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('profiles')
        .select('is_premium, premium_type')
        .eq('id', user.id)
        .single();

      if (error) throw error;
      
      setIsPremium(data?.is_premium || false);
      setPremiumType(data?.premium_type || null);
    } catch (error) {
      console.error('Error checking premium status:', error);
    }
  };

  const menuItems = [
    {
      title: 'Change Theme',
      icon: 'palette',
      action: 'theme',
      description: 'Customize your background.',
    },
    {
      title: 'Account Information',
      icon: 'user-cog',
      action: 'account',
      description: 'View and update your account details.',
    },
    {
      title: 'Notifications',
      icon: 'bell',
      action: 'notifications',
      description: 'Manage all your notification preferences.',
    },
    {
      title: 'View Onboarding',
      icon: 'graduation-cap',
      action: 'onboarding',
      description: 'Review the app tutorial and tips.',
    },
    {
      title: 'Reset Options',
      icon: 'redo-alt',
      action: 'reset',
      description: 'Reset app blocker counters and stats.',
    },
    {
      title: 'Unlock Premium',
      icon: 'gem',
      action: 'premium',
      description: 'Exclusive themes & features.',
      isPremium: true,
    },
    {
      title: 'Sign Out',
      icon: 'sign-out-alt',
      action: 'signout',
      description: 'Log out of your account.',
    },
    {
      title: 'Delete Account',
      icon: 'trash-alt',
      action: 'delete',
      description: 'Permanently remove your account.',
      isDanger: true,
    },
  ];

  const accentColor = currentBackground?.accentColor || '#00fff7';
  
  // Detect special themes for styling
  const isPastelTheme = currentBackground?.id === 'pastel';
  const isMinimalWhite = currentBackground?.id === 'minimalWhite';
  const isLightTheme = isPastelTheme || isMinimalWhite;
  
  // Get text color from theme (for light themes like Minimal White)
  const textColor = theme.textPrimary || '#fff';
  const secondaryTextColor = theme.textSecondary || '#888';
  
  // Header background adapts to theme
  const headerBgColor = isPastelTheme 
    ? 'rgba(224, 191, 255, 0.95)' // Lavender/purple for pastel theme (matches cardBg)
    : isMinimalWhite
      ? 'rgba(255, 255, 255, 0.95)' // White for minimal white theme
      : 'rgba(26, 26, 26, 0.85)'; // Dark for other themes

  const handlePremium = () => {
    Haptics.selectionAsync();
    setShowPremiumDetails(!showPremiumDetails);
  };

  const handleAccount = () => {
    Haptics.selectionAsync();
    setShowAccountDetails(!showAccountDetails);
    setNewUsername(profile?.username || '');
  };

  const handleTheme = () => {
    Haptics.selectionAsync();
    setShowThemeDetails(!showThemeDetails);
  };

  const handleCreatorMessage = () => {
    Haptics.selectionAsync();
    setShowCreatorMessage(!showCreatorMessage);
  };

  const handleNotifications = () => {
    Haptics.selectionAsync();
    setShowNotificationSettings(!showNotificationSettings);
  };

  const handleOnboarding = () => {
    setShowOnboarding(true);
  };

  const handleResetOptions = () => {
    setShowResetOptions(!showResetOptions);
  };

  // Reset app blocker timers (Blocked Time and Unblocked Time for today)
  const handleResetBlockerTimers = async () => {
    if (!profile?.id) return;
    
    Alert.alert(
      '🔄 Reset App Blocker Timers',
      'This will reset your Blocked Time and Unblocked Time counters to zero for today.\n\nThis won\'t affect your historical stats or Top Ten data.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            try {
              // Use BlockingStatsService to reset timers properly
              // This ensures both the database AND the in-memory state are updated
              const result = await BlockingStatsService.resetTimersToZero();
              
              if (!result.success) {
                console.error('[ERROR] Failed to reset blocker timers:', result.error);
                Alert.alert('Error', 'Failed to reset timers. Please try again.');
                return;
              }
              
              console.log('✅ [RESET] App blocker timers reset successfully');
              Alert.alert('Success', 'Your Blocked Time and Unblocked Time counters have been reset to zero.');
            } catch (error) {
              console.error('[ERROR] Exception resetting blocker timers:', error);
              Alert.alert('Error', 'Something went wrong. Please try again.');
            }
          }
        }
      ]
    );
  };

  // Reset all blocking stats (App Blocks Today + Top Block Days)
  const handleResetBlockingStats = async () => {
    if (!profile?.id) return;
    
    const userIsPremium = profile?.is_premium || isPremium || false;
    
    // Check if free user has already used their reset
    if (!userIsPremium && hasUsedFreeBlockingReset) {
      Alert.alert(
        '🚫 Reset Limit Reached',
        'Free users can only reset blocking stats once.\n\nUpgrade to Premium for unlimited resets!',
        [
          { text: 'OK', style: 'cancel' },
        ]
      );
      return;
    }
    
    const resetMessage = userIsPremium 
      ? 'This will permanently delete all your App Blocks Today and Top Block Days data.\n\nThis action cannot be undone.'
      : 'This will permanently delete all your App Blocks Today and Top Block Days data.\n\n⚠️ Free users can only reset once. This action cannot be undone.';
    
    Alert.alert(
      '🔄 Reset Blocking Stats',
      resetMessage,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            try {
              // Delete all sessions with blocked_seconds_before for this user
              const { error } = await supabase
                .from('screen_time_sessions')
                .delete()
                .eq('user_id', profile.id)
                .not('blocked_seconds_before', 'is', null)
                .gt('blocked_seconds_before', 0);
              
              if (error) {
                console.error('[ERROR] Failed to reset blocking stats:', error);
                Alert.alert('Error', 'Failed to reset stats. Please try again.');
                return;
              }
              
              // Mark free reset as used (only for non-premium users)
              if (!userIsPremium) {
                try {
                  await AsyncStorage.setItem('blocking_stats_free_reset_used', 'true');
                  setHasUsedFreeBlockingReset(true);
                  console.log('✅ [RESET] Free blocking reset marked as used');
                } catch (e) {
                  console.warn('⚠️ [RESET] Could not save free reset status:', e);
                }
              }
              
              console.log('✅ [RESET] Blocking stats reset successfully');
              Alert.alert('Success', 'Your blocking stats have been reset.');
            } catch (error) {
              console.error('[ERROR] Exception resetting blocking stats:', error);
              Alert.alert('Error', 'Something went wrong. Please try again.');
            }
          }
        }
      ]
    );
  };

  // Reset all routines completely
  const handleResetAllRoutines = async () => {
    if (!profile?.id) return;
    
    const userIsPremium = profile?.is_premium || isPremium || false;
    
    // Check if free user has already used their reset
    if (!userIsPremium && hasUsedFreeRoutineReset) {
      Alert.alert(
        '� Reset Limit Reached',
        'Free users can only reset routines once.\n\nUpgrade to Premium for unlimited resets!',
        [
          { text: 'OK', style: 'cancel' },
        ]
      );
      return;
    }
    
    const resetMessage = userIsPremium 
      ? 'This will permanently delete ALL your routines, their completion history, and stats.\n\nThis action cannot be undone.'
      : 'This will permanently delete ALL your routines, their completion history, and stats.\n\n⚠️ Free users can only reset once. This action cannot be undone!';
    
    Alert.alert(
      '🔄 Reset Routines',
      resetMessage,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            try {
              // 1. Delete all routine_instances for this user
              const { error: instancesError } = await supabase
                .from('routine_instances')
                .delete()
                .eq('user_id', profile.id);
              
              if (instancesError) {
                console.error('[ERROR] Failed to delete routine instances:', instancesError);
              }
              
              // 2. Delete all routine_stats for this user
              const { error: statsError } = await supabase
                .from('routine_stats')
                .delete()
                .eq('user_id', profile.id);
              
              if (statsError) {
                console.error('[ERROR] Failed to delete routine stats:', statsError);
              }
              
              // 3. Delete all routine_timer_results for this user
              const { error: timerError } = await supabase
                .from('routine_timer_results')
                .delete()
                .eq('user_id', profile.id);
              
              if (timerError) {
                console.error('[ERROR] Failed to delete routine timer results:', timerError);
              }
              
              // 4. Delete all routines for this user (permanent delete, not soft delete)
              const { error: routinesError } = await supabase
                .from('routines')
                .delete()
                .eq('user_id', profile.id);
              
              if (routinesError) {
                console.error('[ERROR] Failed to delete routines:', routinesError);
                Alert.alert('Error', 'Failed to delete routines. Please try again.');
                return;
              }
              
              // 5. Clear local routine completion indices
              try {
                await AsyncStorage.removeItem('routine_completion_indices');
              } catch (e) {
                console.warn('Could not clear local routine indices:', e);
              }
              
              // Mark free reset as used (only for non-premium users)
              if (!userIsPremium) {
                try {
                  await AsyncStorage.setItem('routine_stats_free_reset_used', 'true');
                  setHasUsedFreeRoutineReset(true);
                  console.log('✅ [RESET] Free routine reset marked as used');
                } catch (e) {
                  console.warn('⚠️ [RESET] Could not save free reset status:', e);
                }
              }
              
              console.log('✅ [RESET] All routines reset successfully');
              Alert.alert('Success', 'All your routines have been reset.');
            } catch (error) {
              console.error('[ERROR] Exception resetting routines:', error);
              Alert.alert('Error', 'Something went wrong. Please try again.');
            }
          }
        }
      ]
    );
  };

  // Reset all promises completely
  const handleResetAllPromises = async () => {
    if (!profile?.id) return;
    
    const userIsPremium = profile?.is_premium || isPremium || false;
    
    // Check if free user has already used their reset
    if (!userIsPremium && hasUsedFreePromiseReset) {
      Alert.alert(
        '🚫 Reset Limit Reached',
        'Free users can only reset objectives once.\n\nUpgrade to Premium for unlimited resets!',
        [
          { text: 'OK', style: 'cancel' },
        ]
      );
      return;
    }
    
    const resetMessage = userIsPremium 
      ? 'This will permanently delete ALL your objectives and their completion history.\n\nThis action cannot be undone.'
      : 'This will permanently delete ALL your objectives and their completion history.\n\n⚠️ Free users can only reset once. This action cannot be undone!';
    
    Alert.alert(
      '🔄 Reset Objectives',
      resetMessage,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            try {
              // Delete all actions (promises) for this user
              // Note: The table is called 'actions' in the database
              const { error: actionsError } = await supabase
                .from('actions')
                .delete()
                .eq('user_id', profile.id);
              
              if (actionsError) {
                console.error('[ERROR] Failed to delete actions:', actionsError);
                Alert.alert('Error', 'Failed to delete objectives. Please try again.');
                return;
              }
              
              // Mark free reset as used (only for non-premium users)
              if (!userIsPremium) {
                try {
                  await AsyncStorage.setItem('promise_stats_free_reset_used', 'true');
                  setHasUsedFreePromiseReset(true);
                  console.log('✅ [RESET] Free promise reset marked as used');
                } catch (e) {
                  console.warn('⚠️ [RESET] Could not save free reset status:', e);
                }
              }
              
              console.log('✅ [RESET] All promises reset successfully');
              Alert.alert('Success', 'All your objectives have been reset.');
            } catch (error) {
              console.error('[ERROR] Exception resetting promises:', error);
              Alert.alert('Error', 'Something went wrong. Please try again.');
            }
          }
        }
      ]
    );
  };

  // Save all notification settings and reschedule notifications
  const saveNotificationSettings = async (settings) => {
    try {
      await AsyncStorage.setItem('notification_settings', JSON.stringify(settings));
      // Reschedule notifications based on new settings
      await scheduledNotificationService.scheduleAllNotifications();
    } catch (error) {
      console.error('Error saving notification settings:', error);
    }
  };

  // Helper to get full settings object with times
  const getFullSettings = (overrides = {}) => ({
    leaderboardUpdate: leaderboardUpdateEnabled,
    threeDayConsistency: threeDayConsistencyEnabled,
    lateRoutineAlerts: lateRoutineAlertsEnabled,
    appBlockRecord: appBlockRecordEnabled,
    promiseOverdue: promiseOverdueEnabled,
    leaderboardTime: { hour: leaderboardTime.getHours(), minute: leaderboardTime.getMinutes() },
    consistencyTime: { hour: consistencyTime.getHours(), minute: consistencyTime.getMinutes() },
    lateRoutineTime: { hour: lateRoutineTime.getHours(), minute: lateRoutineTime.getMinutes() },
    promiseTime: { hour: promiseTime.getHours(), minute: promiseTime.getMinutes() },
    ...overrides,
  });

  // Toggle handlers for notification options
  const toggleLeaderboardUpdate = async (value) => {
    setLeaderboardUpdateEnabled(value);
    await saveNotificationSettings(getFullSettings({ leaderboardUpdate: value }));
  };

  const toggleThreeDayConsistency = async (value) => {
    setThreeDayConsistencyEnabled(value);
    await saveNotificationSettings(getFullSettings({ threeDayConsistency: value }));
  };

  const toggleLateRoutineAlerts = async (value) => {
    setLateRoutineAlertsEnabled(value);
    await saveNotificationSettings(getFullSettings({ lateRoutineAlerts: value }));
  };

  const toggleAppBlockRecord = async (value) => {
    setAppBlockRecordEnabled(value);
    await saveNotificationSettings(getFullSettings({ appBlockRecord: value }));
  };

  const togglePromiseOverdue = async (value) => {
    setPromiseOverdueEnabled(value);
    await saveNotificationSettings(getFullSettings({ promiseOverdue: value }));
  };

  // Format time for display
  const formatTime = (date) => {
    const hours = date.getHours();
    const minutes = date.getMinutes();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    const displayMinutes = minutes.toString().padStart(2, '0');
    return `${displayHours}:${displayMinutes} ${ampm}`;
  };

  // Handle time picker change
  const handleTimeChange = async (event, selectedTime) => {
    if (Platform.OS === 'android') {
      setShowTimePicker(false);
    }
    
    if (selectedTime && event.type !== 'dismissed') {
      const newTime = selectedTime;
      
      switch (activeTimePicker) {
        case 'leaderboard':
          setLeaderboardTime(newTime);
          await saveNotificationSettings(getFullSettings({
            leaderboardTime: { hour: newTime.getHours(), minute: newTime.getMinutes() }
          }));
          break;
        case 'consistency':
          setConsistencyTime(newTime);
          await saveNotificationSettings(getFullSettings({
            consistencyTime: { hour: newTime.getHours(), minute: newTime.getMinutes() }
          }));
          break;
        case 'lateRoutine':
          setLateRoutineTime(newTime);
          await saveNotificationSettings(getFullSettings({
            lateRoutineTime: { hour: newTime.getHours(), minute: newTime.getMinutes() }
          }));
          break;
        case 'promise':
          setPromiseTime(newTime);
          await saveNotificationSettings(getFullSettings({
            promiseTime: { hour: newTime.getHours(), minute: newTime.getMinutes() }
          }));
          break;
      }
    }
  };

  // Open time picker for a specific notification type
  const openTimePicker = (type) => {
    setActiveTimePicker(type);
    setShowTimePicker(true);
  };

  // Get current time value for the active picker
  const getActiveTimeValue = () => {
    switch (activeTimePicker) {
      case 'leaderboard': return leaderboardTime;
      case 'consistency': return consistencyTime;
      case 'lateRoutine': return lateRoutineTime;
      case 'promise': return promiseTime;
      default: return new Date();
    }
  };

  const handleUpdateUsername = async () => {
    if (!newUsername || newUsername.trim() === '') {
      Alert.alert('Error', 'Please enter a username');
      return;
    }

    if (newUsername.trim() === profile?.username) {
      Alert.alert('Info', 'This is already your current username');
      return;
    }

    try {
      setUpdatingUsername(true);
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        Alert.alert('Error', 'Please log in to update username');
        return;
      }

      // Check if username is already taken
      const { data: existingUser, error: checkError } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', newUsername.trim())
        .neq('id', user.id)
        .single();

      if (existingUser) {
        Alert.alert('Error', 'This username is already taken');
        setUpdatingUsername(false);
        return;
      }

      // Update username
      const { error } = await supabase
        .from('profiles')
        .update({ username: newUsername.trim() })
        .eq('id', user.id);

      if (error) throw error;

      await refreshUserData();
      
      Alert.alert(
        '✅ Success!',
        'Your username has been updated',
        [{ text: 'OK' }]
      );
      
      setShowAccountDetails(false);
    } catch (error) {
      console.error('Username update error:', error);
      Alert.alert('Error', 'Failed to update username. Please try again.');
    } finally {
      setUpdatingUsername(false);
    }
  };

  // Handle password change
  const handleChangePassword = async () => {
    if (!newPassword || newPassword.trim() === '') {
      Alert.alert('Error', 'Please enter a new password');
      return;
    }

    if (newPassword.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters');
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    try {
      setUpdatingPassword(true);
      
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) throw error;

      Alert.alert(
        '✅ Password Updated!',
        'Your password has been changed successfully.',
        [{ text: 'OK' }]
      );
      
      // Clear the form
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordSection(false);
    } catch (error) {
      console.error('Password update error:', error);
      Alert.alert('Error', error.message || 'Failed to update password. Please try again.');
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handlePurchase = (type) => {
    if (loading) return;
    
    const planName = type === 'monthly' ? 'Monthly ($7.99/mo)' : 'Lifetime ($24.99)';
    
    Alert.alert(
      `🌟 Confirm ${type === 'monthly' ? 'Subscription' : 'Purchase'}`,
      `You selected ${planName}.\n\nYou'll be taken to the App Store to complete your purchase.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue to App Store',
          onPress: async () => {
            try {
              const { data: { user } } = await supabase.auth.getUser();
              
              if (!user) {
                Alert.alert('Error', 'Please log in to purchase premium');
                return;
              }

              setLoading(true);
              setPurchaseLoading(true);

              // Process the purchase via Native IAP
              const productId = type === 'monthly' ? PRODUCT_IDS.MONTHLY : PRODUCT_IDS.LIFETIME;
              console.log(`💎 [CommunityHub] Starting purchase for: ${productId}`);
              
              const result = await purchaseProduct(productId);
              console.log(`💎 [CommunityHub] Purchase result:`, result);
              
              if (result.success) {
                // ✅ CRITICAL: Update premium status in database
                console.log('💎 [CommunityHub] Purchase successful, updating database...');
                await updatePremiumStatus(true, type);
                
                setIsPremium(true);
                setPremiumType(type);
                
                Alert.alert(
                  '🎉 Premium Activated!',
                  `You now have ${type === 'monthly' ? 'Monthly' : 'Lifetime'} premium!\n\n✨ Benefits:\n• 2x XP on all activities\n• Better card drop rates\n• Exclusive cards unlocked`,
                  [{ text: 'Awesome!', onPress: () => setShowPremiumDetails(false) }]
                );
                
                await refreshUserData();
              } else if (result.cancelled) {
                // User cancelled - do nothing
                console.log('ℹ️ [CommunityHub] User cancelled purchase');
              }
            } catch (error) {
              console.log('⚠️ [CommunityHub] Purchase note:', error.message);
            } finally {
              setLoading(false);
              setPurchaseLoading(false);
            }
          },
        },
      ]
    );
  };

  const activatePremium = async (type) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { error } = await supabase
        .from('profiles')
        .update({ 
          is_premium: true,
          premium_type: type,
          premium_activated_at: new Date().toISOString()
        })
        .eq('id', user.id);

      if (error) throw error;

      setIsPremium(true);
      setPremiumType(type);
      
      await refreshUserData();
      
      Alert.alert(
        '🎉 Premium Activated!',
        `You now have ${type === 'monthly' ? 'Monthly' : 'Lifetime'} premium!\n\n✨ Benefits:\n• 2x XP on all activities\n• Better card drop rates\n• Exclusive cards unlocked`,
        [{ text: 'Awesome!' }]
      );
      
      setShowPremiumDetails(false);
    } catch (error) {
      console.error('Activation error:', error);
      Alert.alert('Error', 'Failed to activate premium');
    }
  };

  // Restore purchases from App Store
  const handleRestorePurchases = async () => {
    if (loading) return;
    
    setLoading(true);
    setPurchaseLoading(true);
    try {
      console.log('🔄 [CommunityHub] Restoring purchases...');
      const result = await restorePurchases();
      
      if (result.success && result.isPremium) {
        // Update premium status in database
        await updatePremiumStatus(true, result.premiumType || 'lifetime');
        
        setIsPremium(true);
        setPremiumType(result.premiumType || 'lifetime');
        
        Alert.alert(
          '🎉 Purchases Restored!',
          'Your premium access has been restored.',
          [{ text: 'Awesome!', onPress: () => setShowPremiumDetails(false) }]
        );
        
        await refreshUserData();
      } else {
        Alert.alert(
          'No Purchases Found',
          'No previous purchases were found for this account.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.error('🚨 [CommunityHub] Restore error:', error);
      Alert.alert(
        'Error',
        'Unable to restore purchases. Please try again.',
        [{ text: 'OK' }]
      );
    } finally {
      setLoading(false);
      setPurchaseLoading(false);
    }
  };

  const handleSignOut = async () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        {
          text: 'Cancel',
          style: 'cancel'
        },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            try {
              await supabase.auth.signOut();
              // Navigation will be handled by auth state change
            } catch (error) {
              console.error('Error signing out:', error);
              Alert.alert('Error', 'Failed to sign out. Please try again.');
            }
          }
        }
      ]
    );
  };

  const handleDeleteAccount = async () => {
    Alert.alert(
      '⚠️ Delete Account',
      'This will permanently delete your account and all associated data. This action cannot be undone.\n\nAre you absolutely sure?',
      [
        {
          text: 'Cancel',
          style: 'cancel'
        },
        {
          text: 'Delete Forever',
          style: 'destructive',
          onPress: async () => {
            try {
              // 1. Get user ID from a reliable source (profile context first)
              let userId = profile?.id;

              // 2. Fallback to auth.getUser() if profile is not available
              if (!userId) {
                console.log('🗑️ Profile context has no user ID, falling back to auth.getUser()');
                const { data: { user } } = await supabase.auth.getUser();
                if (user) {
                  userId = user.id;
                }
              }

              // 3. Validate the user ID
              const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
              if (!userId || !uuidRegex.test(userId)) {
                console.log('🗑️ ERROR: Invalid or missing User ID for deletion.', `ID: ${userId}`);
                Alert.alert(
                  'Session Error',
                  'Your user ID is invalid. This can happen due to a session issue. Please sign out and sign back in to fix it.',
                  [{ text: 'OK' }]
                );
                return;
              }

              console.log(`Attempting to delete account for user ID: ${userId}`);

              // Call the RPC function to delete the user's data
              const { error: deleteError } = await supabase.rpc('delete_user_account', {
                target_user_id: userId,
              });

              if (deleteError) {
                console.error('Error deleting account data:', deleteError);
                // The specific error from the user's report
                if (deleteError.message.includes('Expected parameter to be UUID')) {
                   Alert.alert('Session Error', 'Could not delete account due to an invalid user ID. Please sign out and sign back in.');
                } else {
                   Alert.alert('Error', `Failed to delete account: ${deleteError.message}`);
                }
                return;
              }

              // If data deletion is successful, sign the user out
              await supabase.auth.signOut();
              
              Alert.alert(
                'Account Deleted',
                'Your account has been permanently deleted. You have been signed out.',
                [{ text: 'OK' }]
              );

            } catch (error) {
              console.error('An unexpected error occurred during account deletion:', error);
              Alert.alert('Error', 'An unexpected error occurred. Please try again.');
            }
          }
        }
      ]
    );
  };

  const handleMenuItemPress = (item, index) => {
    // Single tap: select and immediately enter
    setSelectedIndex(index);
    
    // Handle special actions
    if (item.action) {
      switch (item.action) {
        case 'creator-message':
          handleCreatorMessage();
          break;
        case 'premium':
          handlePremium();
          break;
        case 'account':
          handleAccount();
          break;
        case 'theme':
          handleTheme();
          break;
        case 'notifications':
          handleNotifications();
          break;
        case 'onboarding':
          handleOnboarding();
          break;
        case 'reset':
          handleResetOptions();
          break;
        case 'signout':
          handleSignOut();
          break;
        case 'delete':
          handleDeleteAccount();
          break;
        default:
          console.warn('Unknown action:', item.action);
      }
      return;
    }

    if (item.isComingSoon) {
      setShowFriendsModal(true);
    } else if (item.screen) {
      navigation.navigate(item.screen);
    }
  };

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.screen}>
        {/* Fixed Header */}
        <View style={styles.fixedHeader}>
          <View style={[styles.headerContent, { 
            borderColor: isLightTheme ? (theme.cardBorder || accentColor + '40') : accentColor,
            backgroundColor: theme.cardBg || headerBgColor,
          }]}>
            <TouchableOpacity 
              style={styles.backButton}
              onPress={() => {
                Haptics.selectionAsync();
                navigation.goBack();
              }}
            >
              <FontAwesome5 name="chevron-left" size={18} color={textColor} />
            </TouchableOpacity>
            <Text style={[styles.headerTitle, { 
              color: textColor,
            }]}>
              SETTINGS
            </Text>
          </View>
        </View>

        {/* Scrollable Content */}
        <ScrollView 
          ref={scrollViewRef}
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
        >
          {/* Video Game Style Menu */}
          <View style={styles.menuContainer}>
          {menuItems.map((item, index) => {
            const isSelected = selectedIndex === index;
            return (
              <React.Fragment key={index}>
                <View style={{ marginBottom: 8, width: '100%' }}>
                  <TouchableOpacity
                    style={[
                      styles.menuItem,
                      isSelected && styles.menuItemSelected,
                      {
                        borderLeftColor: isSelected ? accentColor : 'transparent',
                        backgroundColor: isSelected ? (theme.cardBg || accentColor + '15') : 'transparent',
                        borderColor: isSelected ? (theme.cardBorder || accentColor + '40') : 'transparent',
                        borderWidth: isSelected ? 2 : 0,
                        borderLeftWidth: isSelected ? 4 : 0,
                      },
                    ]}
                    onPress={() => handleMenuItemPress(item, index)}
                    activeOpacity={0.7}
                  >
                    {/* Menu Item Content */}
                    <View style={styles.menuItemContent}>
                      <View style={styles.menuItemLeft}>
                        <View style={[styles.iconBox, { 
                          borderColor: isSelected ? (theme.cardBorder || accentColor) : textColor + '40',
                          backgroundColor: isSelected ? (theme.cardBg || accentColor + '20') : (isLightTheme ? 'rgba(0, 0, 0, 0.1)' : 'rgba(0, 0, 0, 0.4)'),
                        }]}> 
                          <FontAwesome5 
                            name={item.icon} 
                            size={20} 
                            color={
                              item.isDanger
                                ? (isSelected ? '#ff5050' : '#ff8080') // Red for danger actions
                                : item.isPremium 
                                ? '#00d9ff' // Blue for Premium diamond
                                : item.title === 'Card Vault'
                                  ? '#ffd700' // Gold for Card Vault crown
                                  : (isSelected ? accentColor : textColor)
                            } 
                          />
                        </View>
                        <View style={styles.textContainer}>
                          <Text style={[
                            styles.menuItemText, 
                            { 
                              color: item.isDanger 
                                ? (isSelected ? '#ff5050' : '#ff8080')
                                : (isSelected ? accentColor : textColor),
                            }
                          ]}>
                            {item.title.toUpperCase()}
                          </Text>
                          <Text style={[
                            styles.menuItemDescription, 
                            { color: item.isDanger
                                ? (isSelected ? '#ff5050' + 'AA' : '#ff8080' + '80')
                                : (isSelected ? accentColor + 'AA' : secondaryTextColor)
                            }
                          ]}>
                            {item.description}
                          </Text>
                        </View>
                      </View>

                      {/* Chevron Arrow Indicator */}
                      <View style={styles.chevronIndicator}>
                        <FontAwesome5 
                          name="chevron-down" 
                          size={16} 
                          color={isSelected ? accentColor : textColor + '40'}
                          style={{ opacity: isSelected ? 1 : 0.3 }}
                        />
                      </View>
                    </View>

                    {/* Pixel Border Effect */}
                    {isSelected && (
                      <View style={[styles.pixelBorder, { borderColor: accentColor }]} />
                    )}
                  </TouchableOpacity>
                </View>

                {/* Premium Details Dropdown - Show after Premium item */}
                {item.action === 'premium' && showPremiumDetails && (
                  <View style={[styles.premiumDetailsContainer, { borderColor: accentColor + '40' }]}>
                    {isPremium ? (
                      <View style={[styles.alreadyPremiumCard, { borderColor: '#FFD700' }]}>
                        <Text style={[styles.alreadyPremiumText, { color: '#FFD700' }]}>
                          🎉 You have {premiumType === 'monthly' ? 'Monthly' : 'Lifetime'} Premium!
                        </Text>
                      </View>
                    ) : (
                      <>
                        {/* Early Adopter Badge */}
                        <View style={styles.earlyAdopterBadge}>
                          <Text style={styles.earlyAdopterText}>🚀 EARLY ADOPTER DISCOUNT - Prices will increase!</Text>
                        </View>
                        
                        {/* Card Vault Style Benefits Card */}
                        <View style={[styles.premiumSlideCard, { borderColor: accentColor, backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.4)' }]}>
                          <View style={styles.premiumSlideHeader}>
                            <FontAwesome5 name="crown" size={20} color="#FFD700" />
                            <Text style={[styles.premiumSlideTitle, { color: accentColor }]}>
                              PREMIUM BENEFITS
                            </Text>
                          </View>
                          
                          <View style={styles.premiumBenefitsList}>
                            <View style={styles.premiumBenefitRow}>
                              <FontAwesome5 name="infinity" size={14} color={accentColor} />
                              <Text style={[styles.premiumBenefitText, isLightTheme && { color: '#000' }]}>Unlimited Objectives and Routines</Text>
                            </View>
                            <View style={styles.premiumBenefitRow}>
                              <FontAwesome5 name="bolt" size={14} color={accentColor} />
                              <Text style={[styles.premiumBenefitText, isLightTheme && { color: '#000' }]}>Double XP per Routine and Objective</Text>
                            </View>
                            <View style={styles.premiumBenefitRow}>
                              <FontAwesome5 name="redo" size={14} color={accentColor} />
                              <Text style={[styles.premiumBenefitText, isLightTheme && { color: '#000' }]}>3 Daily Redeals & 1 Daily Reshuffle</Text>
                            </View>
                            <View style={styles.premiumBenefitRow}>
                              <FontAwesome5 name="unlock" size={14} color={accentColor} />
                              <Text style={[styles.premiumBenefitText, isLightTheme && { color: '#000' }]}>Unlock Premium Backgrounds, Cards, and Stats</Text>
                            </View>
                            <View style={styles.premiumBenefitRow}>
                              <FontAwesome5 name="rocket" size={14} color={accentColor} />
                              <Text style={[styles.premiumBenefitText, isLightTheme && { color: '#000' }]}>Early Access to New Features</Text>
                            </View>
                          </View>
                        </View>

                        {/* Side-by-Side Pricing Cards */}
                        <View style={styles.premiumPricingRow}>
                          {/* Monthly Plan */}
                          <TouchableOpacity
                            onPress={() => handlePurchase('monthly')}
                            style={[styles.premiumPricingCard, { borderColor: accentColor, backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.4)' }]}
                            activeOpacity={0.8}
                            disabled={loading}
                          >
                            <Text style={[styles.premiumPlanName, { color: isLightTheme ? '#000' : '#fff' }]}>MONTHLY</Text>
                            <Text style={[styles.premiumPlanPrice, { color: isLightTheme ? '#000' : '#fff' }]}>$7.99</Text>
                            <Text style={[styles.premiumPlanPeriod, { color: isLightTheme ? '#333' : '#aaa' }]}>per month</Text>
                            <View style={[styles.premiumBuyButton, { backgroundColor: accentColor }]}>
                              <Text style={[styles.premiumBuyButtonText, { color: isLightTheme ? '#fff' : '#000' }]}>SUBSCRIBE</Text>
                            </View>
                          </TouchableOpacity>

                          {/* Lifetime Plan */}
                          <TouchableOpacity
                            onPress={() => handlePurchase('lifetime')}
                            style={[styles.premiumPricingCard, styles.premiumLifetimeCard, { borderColor: '#FFD700', backgroundColor: isLightTheme ? 'rgba(255,215,0,0.15)' : 'rgba(255,215,0,0.1)' }]}
                            activeOpacity={0.8}
                            disabled={loading}
                          >
                            <View style={styles.premiumBestValueBadge}>
                              <Text style={styles.premiumBestValueText}>BEST VALUE</Text>
                            </View>
                            <Text style={[styles.premiumPlanName, { color: '#FFD700' }]}>LIFETIME</Text>
                            <Text style={[styles.premiumPlanPrice, { color: '#FFD700' }]}>$24.99</Text>
                            <Text style={[styles.premiumPlanPeriod, { color: isLightTheme ? '#333' : '#aaa' }]}>one-time</Text>
                            <View style={[styles.premiumBuyButton, { backgroundColor: '#FFD700' }]}>
                              <Text style={[styles.premiumBuyButtonText, { color: '#000' }]}>BUY NOW</Text>
                            </View>
                          </TouchableOpacity>
                        </View>

                        {/* Restore Purchases Button */}
                        <TouchableOpacity
                          onPress={handleRestorePurchases}
                          style={{
                            alignItems: 'center',
                            paddingVertical: 12,
                            marginTop: 8,
                          }}
                          activeOpacity={0.7}
                          disabled={loading}
                        >
                          <Text style={{ 
                            color: isLightTheme ? '#333' : 'rgba(255, 255, 255, 0.6)', 
                            fontSize: 13, 
                            textDecorationLine: 'underline' 
                          }}>
                            {loading ? 'Restoring...' : 'Restore Purchases'}
                          </Text>
                        </TouchableOpacity>

                        {/* Legal Links - Privacy Policy, Terms, and EULA */}
                        <View style={styles.legalLinksContainer}>
                          <TouchableOpacity
                            onPress={() => Linking.openURL(LEGAL_URLS.PRIVACY_POLICY)}
                            activeOpacity={0.7}
                          >
                            <Text style={[styles.legalLinkText, isLightTheme && { color: '#333' }]}>Privacy Policy</Text>
                          </TouchableOpacity>
                          <Text style={[styles.legalLinkDivider, isLightTheme && { color: '#666' }]}>•</Text>
                          <TouchableOpacity
                            onPress={() => Linking.openURL(LEGAL_URLS.TERMS_OF_USE)}
                            activeOpacity={0.7}
                          >
                            <Text style={[styles.legalLinkText, isLightTheme && { color: '#333' }]}>Terms of Use</Text>
                          </TouchableOpacity>
                          <Text style={[styles.legalLinkDivider, isLightTheme && { color: '#666' }]}>•</Text>
                          <TouchableOpacity
                            onPress={() => Linking.openURL(LEGAL_URLS.EULA)}
                            activeOpacity={0.7}
                          >
                            <Text style={[styles.legalLinkText, isLightTheme && { color: '#333' }]}>EULA</Text>
                          </TouchableOpacity>
                        </View>
                      </>
                    )}
                  </View>
                )}

                {/* Account Details Dropdown - Show after Account item */}
                {item.action === 'account' && showAccountDetails && (
                  <View style={[styles.premiumDetailsContainer, { borderColor: accentColor + '40' }]}>
                    <View style={styles.accountInfoContainer}>
                      <Text style={[styles.benefitsTitle, { color: accentColor }]}>
                        ACCOUNT INFORMATION
                      </Text>
                      
                      {/* Current Username */}
                      <View style={styles.accountInfoRow}>
                        <Text style={[styles.accountInfoLabel, isLightTheme && { color: '#333' }]}>Current Username:</Text>
                        <Text style={[styles.accountInfoValue, { color: accentColor }]}>
                          {profile?.username || 'Not set'}
                        </Text>
                      </View>

                      {/* Email */}
                      <View style={styles.accountInfoRow}>
                        <Text style={[styles.accountInfoLabel, isLightTheme && { color: '#333' }]}>Email:</Text>
                        <Text style={[styles.accountInfoValue, { color: isLightTheme ? '#000' : '#fff' }]}>
                          {profile?.email || 'Not available'}
                        </Text>
                      </View>

                      {/* Update Username Section */}
                      <View style={styles.updateUsernameSection}>
                        <Text style={[styles.sectionTitle, { color: accentColor }]}>
                          UPDATE USERNAME
                        </Text>
                        
                        <TextInput
                          style={[styles.usernameInput, { borderColor: accentColor + '40', color: isLightTheme ? '#000' : '#fff', backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.4)' }]}
                          placeholder="Enter new username"
                          placeholderTextColor={isLightTheme ? '#666' : '#888'}
                          value={newUsername}
                          onChangeText={setNewUsername}
                          autoCapitalize="none"
                          autoCorrect={false}
                          maxLength={14}
                        />

                        <TouchableOpacity
                          onPress={handleUpdateUsername}
                          style={[
                            styles.updateButton,
                            { 
                              borderColor: accentColor,
                              backgroundColor: updatingUsername ? '#444' : accentColor + '20'
                            }
                          ]}
                          activeOpacity={0.8}
                          disabled={updatingUsername}
                        >
                          <Text style={[styles.updateButtonText, { color: accentColor }]}>
                            {updatingUsername ? 'UPDATING...' : 'UPDATE USERNAME'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      {/* Divider */}
                      <View style={{ height: 1, backgroundColor: accentColor + '20', marginVertical: 16 }} />

                      {/* Change Password Section */}
                      <TouchableOpacity
                        onPress={() => setShowPasswordSection(!showPasswordSection)}
                        style={[styles.accountActionButton, { borderColor: accentColor + '40', backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.3)' }]}
                        activeOpacity={0.8}
                      >
                        <FontAwesome5 name="lock" size={16} color={accentColor} style={{ width: 24 }} />
                        <Text style={[styles.accountActionText, { color: isLightTheme ? '#000' : '#fff' }]}>Change Password</Text>
                        <FontAwesome5 
                          name={showPasswordSection ? 'chevron-up' : 'chevron-down'} 
                          size={12} 
                          color={accentColor} 
                        />
                      </TouchableOpacity>

                      {showPasswordSection && (
                        <View style={styles.updateUsernameSection}>
                          <TextInput
                            style={[styles.usernameInput, { borderColor: accentColor + '40', color: isLightTheme ? '#000' : '#fff', backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.4)' }]}
                            placeholder="New password"
                            placeholderTextColor={isLightTheme ? '#666' : '#888'}
                            value={newPassword}
                            onChangeText={setNewPassword}
                            secureTextEntry
                            autoCapitalize="none"
                            autoCorrect={false}
                          />
                          
                          <TextInput
                            style={[styles.usernameInput, { borderColor: accentColor + '40', color: isLightTheme ? '#000' : '#fff', backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.4)', marginTop: 8 }]}
                            placeholder="Confirm new password"
                            placeholderTextColor={isLightTheme ? '#666' : '#888'}
                            value={confirmPassword}
                            onChangeText={setConfirmPassword}
                            secureTextEntry
                            autoCapitalize="none"
                            autoCorrect={false}
                          />

                          <TouchableOpacity
                            onPress={handleChangePassword}
                            style={[
                              styles.updateButton,
                              { 
                                borderColor: accentColor,
                                backgroundColor: updatingPassword ? '#444' : accentColor + '20',
                                marginTop: 12
                              }
                            ]}
                            activeOpacity={0.8}
                            disabled={updatingPassword}
                          >
                            <Text style={[styles.updateButtonText, { color: accentColor }]}>
                              {updatingPassword ? 'UPDATING...' : 'UPDATE PASSWORD'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      )}

                      {/* Account Status */}
                      <View style={{ marginTop: 16, padding: 12, backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)', borderRadius: 8 }}>
                        <Text style={{ color: isLightTheme ? '#333' : '#888', fontSize: 11, fontFamily: fonts.orbitronRegular, marginBottom: 8 }}>
                          ACCOUNT STATUS
                        </Text>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                          <Text style={{ color: isLightTheme ? '#333' : '#aaa', fontSize: 12 }}>Member Since:</Text>
                          <Text style={{ color: isLightTheme ? '#000' : '#fff', fontSize: 12 }}>
                            {profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : 'N/A'}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                          <Text style={{ color: isLightTheme ? '#333' : '#aaa', fontSize: 12 }}>Premium Status:</Text>
                          <Text style={{ color: profile?.is_premium ? '#00ff88' : (isLightTheme ? '#666' : '#888'), fontSize: 12 }}>
                            {profile?.is_premium ? `${profile?.premium_type || 'Active'}`.toUpperCase() : 'FREE'}
                          </Text>
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <Text style={{ color: isLightTheme ? '#333' : '#aaa', fontSize: 12 }}>Level:</Text>
                          <Text style={{ color: accentColor, fontSize: 12 }}>{profile?.level || 1}</Text>
                        </View>
                      </View>
                    </View>
                  </View>
                )}

                {/* Notifications Center Dropdown - Show after Notifications item */}
                {item.action === 'notifications' && showNotificationSettings && (
                  <View style={[styles.premiumDetailsContainer, { borderColor: accentColor + '40' }]}>
                    <View style={{ padding: 16 }}>
                      <Text style={[styles.benefitsTitle, { color: accentColor, marginBottom: 16 }]}>
                        NOTIFICATION CENTER
                      </Text>
                      
                      {/* Leaderboard Update */}
                      <View style={styles.notificationToggleRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                          <View style={[styles.notificationIconBox, { backgroundColor: '#FFD70020', borderColor: '#FFD700' }]}>
                            <FontAwesome5 name="trophy" size={16} color="#FFD700" />
                          </View>
                          <View style={styles.notificationToggleInfo}>
                            <Text style={[styles.notificationToggleTitle, isLightTheme && { color: '#000' }]}>Leaderboard Update</Text>
                            <Text style={[styles.notificationToggleDesc, isLightTheme && { color: '#333' }]}>Daily ranking on the Global Card Vault</Text>
                          </View>
                        </View>
                        <Switch
                          value={leaderboardUpdateEnabled}
                          onValueChange={toggleLeaderboardUpdate}
                          trackColor={{ false: '#3e3e3e', true: accentColor + '60' }}
                          thumbColor={leaderboardUpdateEnabled ? accentColor : '#f4f3f4'}
                          ios_backgroundColor="#3e3e3e"
                        />
                      </View>
                      {/* Leaderboard Time Picker */}
                      {leaderboardUpdateEnabled && (
                        <TouchableOpacity 
                          style={styles.timePickerRow}
                          onPress={() => openTimePicker('leaderboard')}
                        >
                          <FontAwesome5 name="clock" size={12} color={isLightTheme ? '#666' : '#888'} />
                          <Text style={[styles.timePickerLabel, isLightTheme && { color: '#333' }]}>Notify at:</Text>
                          <View style={[styles.timePickerButton, { borderColor: accentColor }]}>
                            <Text style={[styles.timePickerText, { color: accentColor }]}>{formatTime(leaderboardTime)}</Text>
                          </View>
                        </TouchableOpacity>
                      )}

                      {/* 3-Day Consistency */}
                      <View style={styles.notificationToggleRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                          <View style={[styles.notificationIconBox, { backgroundColor: '#3498DB20', borderColor: '#3498DB' }]}>
                            <FontAwesome5 name="calendar-check" size={16} color="#3498DB" />
                          </View>
                          <View style={styles.notificationToggleInfo}>
                            <Text style={[styles.notificationToggleTitle, isLightTheme && { color: '#000' }]}>3-Day Consistency</Text>
                            <Text style={[styles.notificationToggleDesc, isLightTheme && { color: '#333' }]}>Aim for 1% higher each day</Text>
                          </View>
                        </View>
                        <Switch
                          value={threeDayConsistencyEnabled}
                          onValueChange={toggleThreeDayConsistency}
                          trackColor={{ false: '#3e3e3e', true: accentColor + '60' }}
                          thumbColor={threeDayConsistencyEnabled ? accentColor : '#f4f3f4'}
                          ios_backgroundColor="#3e3e3e"
                        />
                      </View>
                      {/* Consistency Time Picker */}
                      {threeDayConsistencyEnabled && (
                        <TouchableOpacity 
                          style={styles.timePickerRow}
                          onPress={() => openTimePicker('consistency')}
                        >
                          <FontAwesome5 name="clock" size={12} color={isLightTheme ? '#666' : '#888'} />
                          <Text style={[styles.timePickerLabel, isLightTheme && { color: '#333' }]}>Notify at:</Text>
                          <View style={[styles.timePickerButton, { borderColor: accentColor }]}>
                            <Text style={[styles.timePickerText, { color: accentColor }]}>{formatTime(consistencyTime)}</Text>
                          </View>
                        </TouchableOpacity>
                      )}

                      {/* Late Routine Alerts */}
                      <View style={styles.notificationToggleRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                          <View style={[styles.notificationIconBox, { backgroundColor: '#FF4F0020', borderColor: '#FF4F00' }]}>
                            <FontAwesome5 name="clock" size={16} color="#FF4F00" />
                          </View>
                          <View style={styles.notificationToggleInfo}>
                            <Text style={[styles.notificationToggleTitle, isLightTheme && { color: '#000' }]}>Late Routine Alerts</Text>
                            <Text style={[styles.notificationToggleDesc, isLightTheme && { color: '#333' }]}>Reminder when a routine is past due</Text>
                          </View>
                        </View>
                        <Switch
                          value={lateRoutineAlertsEnabled}
                          onValueChange={toggleLateRoutineAlerts}
                          trackColor={{ false: '#3e3e3e', true: accentColor + '60' }}
                          thumbColor={lateRoutineAlertsEnabled ? accentColor : '#f4f3f4'}
                          ios_backgroundColor="#3e3e3e"
                        />
                      </View>
                      {/* Late Routine Time Picker */}
                      {lateRoutineAlertsEnabled && (
                        <TouchableOpacity 
                          style={styles.timePickerRow}
                          onPress={() => openTimePicker('lateRoutine')}
                        >
                          <FontAwesome5 name="clock" size={12} color={isLightTheme ? '#666' : '#888'} />
                          <Text style={[styles.timePickerLabel, isLightTheme && { color: '#333' }]}>Notify at:</Text>
                          <View style={[styles.timePickerButton, { borderColor: accentColor }]}>
                            <Text style={[styles.timePickerText, { color: accentColor }]}>{formatTime(lateRoutineTime)}</Text>
                          </View>
                        </TouchableOpacity>
                      )}

                      {/* App Block Record */}
                      <View style={styles.notificationToggleRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                          <View style={[styles.notificationIconBox, { backgroundColor: '#27AE6020', borderColor: '#27AE60' }]}>
                            <FontAwesome5 name="shield-alt" size={16} color="#27AE60" />
                          </View>
                          <View style={styles.notificationToggleInfo}>
                            <Text style={[styles.notificationToggleTitle, isLightTheme && { color: '#000' }]}>App Block Record</Text>
                            <Text style={[styles.notificationToggleDesc, isLightTheme && { color: '#333' }]}>Celebrate beating your longest block!</Text>
                          </View>
                        </View>
                        <Switch
                          value={appBlockRecordEnabled}
                          onValueChange={toggleAppBlockRecord}
                          trackColor={{ false: '#3e3e3e', true: accentColor + '60' }}
                          thumbColor={appBlockRecordEnabled ? accentColor : '#f4f3f4'}
                          ios_backgroundColor="#3e3e3e"
                        />
                      </View>
                      {/* App Block Record - No time picker (triggered on event) */}
                      {appBlockRecordEnabled && (
                        <View style={[styles.timePickerRow, { opacity: 0.6 }]}>
                          <FontAwesome5 name="bolt" size={12} color={isLightTheme ? '#666' : '#888'} />
                          <Text style={[styles.timePickerLabel, isLightTheme && { color: '#333' }]}>Triggered when you beat your PR</Text>
                        </View>
                      )}

                      {/* Objective Overdue */}
                      <View style={[styles.notificationToggleRow, { borderBottomWidth: 0 }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                          <View style={[styles.notificationIconBox, { backgroundColor: '#9B59B620', borderColor: '#9B59B6' }]}>
                            <FontAwesome5 name="hand-holding-heart" size={16} color="#9B59B6" />
                          </View>
                          <View style={styles.notificationToggleInfo}>
                            <Text style={[styles.notificationToggleTitle, isLightTheme && { color: '#000' }]}>Objective Overdue</Text>
                            <Text style={[styles.notificationToggleDesc, isLightTheme && { color: '#333' }]}>Don't forget your objectives!</Text>
                          </View>
                        </View>
                        <Switch
                          value={promiseOverdueEnabled}
                          onValueChange={togglePromiseOverdue}
                          trackColor={{ false: '#3e3e3e', true: accentColor + '60' }}
                          thumbColor={promiseOverdueEnabled ? accentColor : '#f4f3f4'}
                          ios_backgroundColor="#3e3e3e"
                        />
                      </View>
                      {/* Promise Time Picker */}
                      {promiseOverdueEnabled && (
                        <TouchableOpacity 
                          style={styles.timePickerRow}
                          onPress={() => openTimePicker('promise')}
                        >
                          <FontAwesome5 name="clock" size={12} color={isLightTheme ? '#666' : '#888'} />
                          <Text style={[styles.timePickerLabel, isLightTheme && { color: '#333' }]}>Notify at:</Text>
                          <View style={[styles.timePickerButton, { borderColor: accentColor }]}>
                            <Text style={[styles.timePickerText, { color: accentColor }]}>{formatTime(promiseTime)}</Text>
                          </View>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                )}

                {/* Reset Options Dropdown - Show after Reset Options item */}
                {item.action === 'reset' && showResetOptions && (
                  <View style={[styles.premiumDetailsContainer, { borderColor: '#ff6b6b' + '40' }]}>
                    <View style={{ padding: 16 }}>
                      <Text style={[styles.benefitsTitle, { color: '#ff6b6b', marginBottom: 16 }]}>
                        RESET OPTIONS
                      </Text>

                      {/* Reset App Blocker Timers Button */}
                      <TouchableOpacity
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)',
                          padding: 16,
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: '#ff6b6b' + '40',
                          marginBottom: 12,
                        }}
                        onPress={handleResetBlockerTimers}
                        activeOpacity={0.7}
                      >
                        <View style={[styles.notificationIconBox, { backgroundColor: '#ff6b6b20', borderColor: '#ff6b6b' }]}>
                          <FontAwesome5 name="stopwatch" size={16} color="#ff6b6b" />
                        </View>
                        <View style={{ flex: 1, marginLeft: 12 }}>
                          <Text style={[styles.notificationToggleTitle, { color: '#ff6b6b' }]}>Reset App Blocker Timers</Text>
                          <Text style={[styles.notificationToggleDesc, isLightTheme && { color: '#333' }]}>
                            Reset Blocked Time and Unblocked Time to zero
                          </Text>
                        </View>
                        <FontAwesome5 name="chevron-right" size={14} color="#ff6b6b" />
                      </TouchableOpacity>

                      {/* Reset Blocking Stats Button */}
                      {(() => {
                        const userIsPremium = profile?.is_premium || isPremium;
                        const canReset = userIsPremium || !hasUsedFreeBlockingReset;
                        
                        return (
                          <TouchableOpacity
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)',
                              padding: 16,
                              borderRadius: 10,
                              borderWidth: 1,
                              borderColor: canReset ? '#ff4444' + '40' : '#666666' + '40',
                              marginBottom: 12,
                              opacity: canReset ? 1 : 0.6,
                            }}
                            onPress={handleResetBlockingStats}
                            activeOpacity={0.7}
                            disabled={!canReset}
                          >
                            <View style={[styles.notificationIconBox, { backgroundColor: canReset ? '#ff444420' : '#66666620', borderColor: canReset ? '#ff4444' : '#666666' }]}>
                              <FontAwesome5 name="chart-bar" size={16} color={canReset ? '#ff4444' : '#666666'} />
                            </View>
                            <View style={{ flex: 1, marginLeft: 12 }}>
                              <Text style={[styles.notificationToggleTitle, { color: canReset ? '#ff4444' : '#666666' }]}>
                                {canReset ? 'Reset Blocking Stats' : 'Reset Used (Premium)'}
                              </Text>
                              <Text style={[styles.notificationToggleDesc, isLightTheme && { color: '#333' }]}>
                                {canReset 
                                  ? 'Clear Top Ten App Blocks and Block Days data'
                                  : 'Free users can only reset once. Upgrade for unlimited.'
                                }
                              </Text>
                            </View>
                            <FontAwesome5 name="chevron-right" size={14} color={canReset ? '#ff4444' : '#666666'} />
                          </TouchableOpacity>
                        );
                      })()}

                      {/* Reset Routines Button */}
                      {(() => {
                        const userIsPremium = profile?.is_premium || isPremium || false;
                        const canReset = userIsPremium || !hasUsedFreeRoutineReset;
                        
                        return (
                          <TouchableOpacity
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)',
                              padding: 16,
                              borderRadius: 10,
                              borderWidth: 1,
                              borderColor: canReset ? '#ff4444' + '40' : '#666666' + '40',
                              opacity: canReset ? 1 : 0.6,
                            }}
                            onPress={handleResetAllRoutines}
                            activeOpacity={0.7}
                            disabled={!canReset}
                          >
                            <View style={[styles.notificationIconBox, { backgroundColor: canReset ? '#ff444420' : '#66666620', borderColor: canReset ? '#ff4444' : '#666666' }]}>
                              <FontAwesome5 name="calendar-times" size={16} color={canReset ? '#ff4444' : '#666666'} />
                            </View>
                            <View style={{ flex: 1, marginLeft: 12 }}>
                              <Text style={[styles.notificationToggleTitle, { color: canReset ? '#ff4444' : '#666666' }]}>
                                {canReset ? 'Reset Routines' : 'Reset Used (Premium)'}
                              </Text>
                              <Text style={[styles.notificationToggleDesc, isLightTheme && { color: '#333' }]}>
                                {canReset 
                                  ? 'Reset all routines, completion history, and stats'
                                  : 'Free users can only reset once. Upgrade for unlimited.'
                                }
                              </Text>
                            </View>
                            <FontAwesome5 name="chevron-right" size={14} color={canReset ? '#ff4444' : '#666666'} />
                          </TouchableOpacity>
                        );
                      })()}

                      {/* Reset Objectives Button */}
                      {(() => {
                        const userIsPremium = profile?.is_premium || isPremium || false;
                        const canReset = userIsPremium || !hasUsedFreePromiseReset;
                        
                        return (
                          <TouchableOpacity
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)',
                              padding: 16,
                              borderRadius: 10,
                              borderWidth: 1,
                              borderColor: canReset ? '#ff4444' + '40' : '#666666' + '40',
                              opacity: canReset ? 1 : 0.6,
                              marginTop: 10,
                            }}
                            onPress={handleResetAllPromises}
                            activeOpacity={0.7}
                            disabled={!canReset}
                          >
                            <View style={[styles.notificationIconBox, { backgroundColor: canReset ? '#ff444420' : '#66666620', borderColor: canReset ? '#ff4444' : '#666666' }]}>
                              <FontAwesome5 name="handshake" size={16} color={canReset ? '#ff4444' : '#666666'} />
                            </View>
                            <View style={{ flex: 1, marginLeft: 12 }}>
                              <Text style={[styles.notificationToggleTitle, { color: canReset ? '#ff4444' : '#666666' }]}>
                                {canReset ? 'Reset Objectives' : 'Reset Used (Premium)'}
                              </Text>
                              <Text style={[styles.notificationToggleDesc, isLightTheme && { color: '#333' }]}>
                                {canReset 
                                  ? 'Delete all objectives and their completion history'
                                  : 'Free users can only reset once. Upgrade for unlimited.'
                                }
                              </Text>
                            </View>
                            <FontAwesome5 name="chevron-right" size={14} color={canReset ? '#ff4444' : '#666666'} />
                          </TouchableOpacity>
                        );
                      })()}

                      {/* Warning Info */}
                      <View style={{ marginTop: 16, padding: 12, backgroundColor: '#ff6b6b10', borderRadius: 8, borderWidth: 1, borderColor: '#ff6b6b20' }}>
                        <Text style={{ color: '#ff6b6b', fontSize: 11, fontFamily: fonts.orbitronRegular, textAlign: 'center', marginBottom: 4 }}>
                          ⚠️ WARNING
                        </Text>
                        <Text style={{ color: isLightTheme ? '#333' : '#aaa', fontSize: 10, textAlign: 'center', lineHeight: 14 }}>
                          These actions cannot be undone. Your data will be permanently deleted.
                        </Text>
                      </View>
                    </View>
                  </View>
                )}

                {/* Theme Details Dropdown - Show after Theme item */}
                {item.action === 'theme' && showThemeDetails && (
                  <View style={[styles.premiumDetailsContainer, { borderColor: accentColor + '40' }]}>
                    <View style={[styles.themeContainer, isLightTheme && { backgroundColor: 'rgba(0,0,0,0.05)' }]}>
                      <Text style={[styles.benefitsTitle, { color: accentColor, marginBottom: 16 }]}>
                        SELECT BACKGROUND
                      </Text>
                      
                      {!allBackgrounds ? (
                        <Text style={{ color: isLightTheme ? '#333' : '#888', fontSize: 12, textAlign: 'center', marginVertical: 20 }}>
                          Loading backgrounds...
                        </Text>
                      ) : (
                        <>
                          {/* Preview Indicator */}
                          {previewBackgroundId && previewBackgroundId !== savedBackgroundId && (
                            <View style={{
                              backgroundColor: accentColor + '20',
                              borderRadius: 8,
                              padding: 10,
                              marginBottom: 12,
                              borderWidth: 1,
                              borderColor: accentColor + '40',
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}>
                              <FontAwesome5 name="eye" size={14} color={accentColor} style={{ marginRight: 8 }} />
                              <Text style={{ color: accentColor, fontSize: 12, fontWeight: '600' }}>
                                Previewing: {allBackgrounds[previewBackgroundId]?.name}
                              </Text>
                            </View>
                          )}
                          
                          <View style={{ overflow: 'hidden' }}>
                            <ScrollView 
                              horizontal 
                              showsHorizontalScrollIndicator={false} 
                              style={styles.bgScrollView}
                              contentContainerStyle={styles.bgScrollViewContent}
                            >
                              {Object.keys(allBackgrounds)
                                .sort((a, b) => {
                                  // Sort free themes first, premium themes last
                                  const aIsFree = FREE_THEMES.includes(a);
                                  const bIsFree = FREE_THEMES.includes(b);
                                  if (aIsFree && !bIsFree) return -1;
                                  if (!aIsFree && bIsFree) return 1;
                                  return 0;
                                })
                                .map((bgKey) => {
                              const bg = allBackgrounds[bgKey];
                              const isUnlocked = isBackgroundUnlocked(bgKey);
                              const isSelected = selectedBackgroundId === bgKey;
                              const isSaved = savedBackgroundId === bgKey; // Check if this is the saved background
                              
                              // Check if theme is free or requires premium
                              const isFreeTheme = FREE_THEMES.includes(bgKey);
                              const isThemeLocked = !isPremium && !isFreeTheme;
                              
                              // Provide default colors for video or other non-gradient backgrounds
                              const gradientColors = bg.colors || ['#0a0a0a', '#1a1a1a'];

                              return (
                                <View key={bgKey} style={{ position: 'relative' }}>
                                  <TouchableOpacity
                                    onPress={() => {
                                      if (isThemeLocked) {
                                        // Show premium popup for locked themes
                                        setShowThemePremiumPopup(true);
                                      } else if (isUnlocked) {
                                        setSelectedBackgroundId(bgKey);
                                        setPreviewBackgroundId(bgKey);
                                        // Immediately preview the background
                                        changeBackground(bgKey);
                                      }
                                    }}
                                    style={[
                                      styles.bgThumb,
                                      isSelected && styles.bgThumbSelected,
                                      (isThemeLocked || !isUnlocked) && styles.bgThumbLocked
                                    ]}
                                    activeOpacity={0.8}
                                  >
                                    <LinearGradient
                                      colors={gradientColors}
                                      style={[styles.bgThumbGradient, isThemeLocked && { opacity: 0.5 }]}
                                      start={{ x: 0, y: 0 }}
                                      end={{ x: 1, y: 1 }}
                                    >
                                      {(isThemeLocked || !isUnlocked) && (
                                        <View style={styles.lockedOverlay}>
                                          <FontAwesome5 name="lock" size={16} color="#FFD700" />
                                          {isThemeLocked && (
                                            <Text style={{ color: '#FFD700', fontSize: 8, fontFamily: FONT.BOLD, marginTop: 2 }}>PREMIUM</Text>
                                          )}
                                        </View>
                                      )}
                                    </LinearGradient>
                                    
                                    <View style={styles.bgThumbNameContainer}>
                                      <Text 
                                        style={[styles.bgThumbName, isThemeLocked && { opacity: 0.5 }]} 
                                        numberOfLines={2}
                                        adjustsFontSizeToFit
                                      >
                                        {bg.name}
                                      </Text>
                                    </View>
                                    
                                    {isSaved && !isThemeLocked && (
                                      <View style={styles.selectedBadgeContainer}>
                                        <Text style={styles.bgSelectedBadge}>✓</Text>
                                      </View>
                                    )}
                                    
                                    {isSelected && !isSaved && !isThemeLocked && (
                                      <View style={[styles.selectedBadgeContainer, { backgroundColor: accentColor }]}>
                                        <FontAwesome5 name="eye" size={16} color="#000" />
                                      </View>
                                    )}
                                  </TouchableOpacity>
                                </View>
                              );
                            })}
                          </ScrollView>
                          </View>
                          
                          {/* Save Background Button */}
                          <TouchableOpacity
                            onPress={() => {
                              const result = changeBackground(selectedBackgroundId);
                              if (result.success) {
                                setSavedBackgroundId(selectedBackgroundId);
                                setPreviewBackgroundId(null);
                                Alert.alert(
                                  '✓ Background Saved',
                                  `${allBackgrounds[selectedBackgroundId].name} is now active!`,
                                  [{ text: 'OK' }]
                                );
                              } else {
                                Alert.alert('Error', result.message || 'Could not change background');
                              }
                            }}
                            style={[
                              styles.saveBackgroundButton,
                              {
                                backgroundColor: selectedBackgroundId !== savedBackgroundId 
                                  ? accentColor 
                                  : accentColor + '40',
                                borderColor: accentColor,
                                opacity: selectedBackgroundId !== savedBackgroundId ? 1 : 0.5,
                              }
                            ]}
                            disabled={selectedBackgroundId === savedBackgroundId}
                            activeOpacity={0.8}
                          >
                            <FontAwesome5 
                              name="save" 
                              size={16} 
                              color={selectedBackgroundId !== savedBackgroundId ? '#000' : '#666'} 
                              style={{ marginRight: 8 }}
                            />
                            <Text style={[
                              styles.saveBackgroundButtonText,
                              { 
                                color: selectedBackgroundId !== savedBackgroundId ? '#000' : '#666'
                              }
                            ]}>
                              {selectedBackgroundId === savedBackgroundId ? 'ALREADY ACTIVE' : 'SAVE BACKGROUND'}
                            </Text>
                          </TouchableOpacity>
                        </>
                      )}
                    </View>
                  </View>
                )}
              </React.Fragment>
            );
          })}
          </View>

          {/* Social Media Follow Container */}
          <View style={[styles.socialFollowContainer, { borderColor: accentColor + '40' }]}>
            <Text style={styles.socialFollowText}>
              Follow us on Social Media (NeurosTCG)
            </Text>
          </View>

          {/* Hidden Easter Egg - Message from Creator */}
          <TouchableOpacity 
            onPress={handleCreatorMessage}
            style={styles.easterEggTrigger}
            activeOpacity={0.6}
          >
            <Text style={styles.easterEggText}>v1.0.0</Text>
          </TouchableOpacity>

          {/* Creator Message Easter Egg Dropdown */}
          {showCreatorMessage && (
            <View style={[styles.creatorEasterEggContainer, { borderColor: accentColor + '40' }]}>
              <View style={styles.creatorMessageContainer}>
                <View style={styles.creatorMessageHeader}>
                  <FontAwesome5 name="heart" size={20} color="#ff6b6b" />
                  <Text style={[styles.creatorMessageTitle, { color: accentColor }]}>
                    MESSAGE FROM THE CREATOR
                  </Text>
                </View>
                
                <Text style={styles.creatorMessageText}>
                  Hey there! Thank you so much for downloading Neuros. This app started as a personal project to help me build better habits and stay focused, and I'm thrilled to share it with you.
                </Text>
                
                <Text style={styles.creatorMessageText}>
                  Every feature was built with intention - from the card collection system to the routines tracker. I believe that small, consistent actions lead to big transformations.
                </Text>
                
                <Text style={styles.creatorMessageText}>
                  If you enjoy the app, please consider leaving a review or sharing it with friends. Your support means everything and helps me continue improving Neuros.
                </Text>
                
                <View style={styles.creatorSignature}>
                  <Text style={[styles.creatorSignatureText, { color: accentColor }]}>
                    - Hezekiah, Creator of Neuros
                  </Text>
                </View>
                
                <View style={styles.creatorSocialRow}>
                  <FontAwesome5 name="instagram" size={16} color={accentColor} />
                  <Text style={[styles.creatorSocialText, { color: accentColor }]}>
                    @NeuroHero
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* Bottom Info Bar */}
          <View style={[styles.infoBar, { borderTopColor: accentColor + '40', display: 'none' }]}>
            <Text style={[styles.infoText, { color: '#888' }]}>
              <Text style={{ color: accentColor }}>ESC</Text> Resume Game  •  
              <Text style={{ color: accentColor }}> ↑↓</Text> Navigate  •  
              <Text style={{ color: accentColor }}> ENTER</Text> Select
            </Text>
          </View>
        </ScrollView>
      </View>

      {/* Onboarding Tutorial Modal */}
      <Modal
        visible={showOnboarding}
        transparent={false}
        animationType="slide"
        onRequestClose={() => setShowOnboarding(false)}
      >
        <OnboardingScreen 
          onClose={() => setShowOnboarding(false)}
        />
      </Modal>

      {/* Friends Coming Soon Modal */}
      <Modal
        visible={showFriendsModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowFriendsModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { borderColor: accentColor }]}>
            <View style={styles.modalHeader}>
              <FontAwesome5 name="user-friends" size={32} color={accentColor} />
              <Text style={[styles.modalTitle, { color: accentColor }]}>COMING SOON</Text>
            </View>

            <View style={styles.featuresList}>
              <View style={styles.featureItem}>
                <FontAwesome5 name="user-plus" size={18} color={accentColor} style={styles.featureIcon} />
                <Text style={[styles.featureText, { color: '#fff' }]}>Adding Friends</Text>
              </View>

              <View style={styles.featureItem}>
                <FontAwesome5 name="exchange-alt" size={18} color={accentColor} style={styles.featureIcon} />
                <Text style={[styles.featureText, { color: '#fff' }]}>Trading Cards</Text>
              </View>

              <View style={styles.featureItem}>
                <FontAwesome5 name="comments" size={18} color={accentColor} style={styles.featureIcon} />
                <Text style={[styles.featureText, { color: '#fff' }]}>Community Chat</Text>
              </View>
            </View>

            <Text style={[styles.comingSoonText, { color: '#888' }]}>
              These features are being developed and will be available soon!
            </Text>

            <TouchableOpacity
              style={[styles.closeButton, { backgroundColor: accentColor + '20', borderColor: accentColor }]}
              onPress={() => setShowFriendsModal(false)}
            >
              <Text style={[styles.closeButtonText, { color: accentColor }]}>CLOSE</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Premium Theme Popup */}
      <Modal
        visible={showThemePremiumPopup}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowThemePremiumPopup(false)}
      >
        <View style={styles.themePremiumOverlay}>
          <View style={[styles.themePremiumContainer, { borderColor: accentColor }]}>
            {/* Close button */}
            <TouchableOpacity
              style={styles.themePremiumCloseButton}
              onPress={() => setShowThemePremiumPopup(false)}
            >
              <FontAwesome5 name="times" size={20} color="#fff" />
            </TouchableOpacity>
            
            {/* Header */}
            <View style={styles.themePremiumHeader}>
              <FontAwesome5 name="palette" size={32} color={accentColor} />
              <Text style={[styles.themePremiumTitle, { color: accentColor }]}>
                Premium Themes
              </Text>
            </View>
            
            <Text style={styles.themePremiumSubtitle}>
              Unlock all themes and customize your experience!
            </Text>
            
            {/* Free vs Premium comparison */}
            <View style={styles.themePremiumComparison}>
              <View style={styles.themePremiumComparisonColumn}>
                <Text style={styles.themePremiumComparisonHeader}>FREE</Text>
                <Text style={styles.themePremiumComparisonItem}>✓ Pastel Dream</Text>
                <Text style={styles.themePremiumComparisonItem}>✓ Minimal Dark</Text>
                <Text style={styles.themePremiumComparisonItem}>✓ Minimal White</Text>
                <Text style={styles.themePremiumComparisonItem}>✓ Spacetime</Text>
              </View>
              <View style={[styles.themePremiumComparisonColumn, { borderLeftWidth: 1, borderLeftColor: '#333' }]}>
                <Text style={[styles.themePremiumComparisonHeader, { color: '#FFD700' }]}>PREMIUM</Text>
                <Text style={styles.themePremiumComparisonItem}>✓ All Free Themes</Text>
                <Text style={[styles.themePremiumComparisonItem, { color: '#FFD700' }]}>★ Pixel Dreams</Text>
                <Text style={[styles.themePremiumComparisonItem, { color: '#FFD700' }]}>★ Deep Space</Text>
                <Text style={[styles.themePremiumComparisonItem, { color: '#FFD700' }]}>★ Nebula Dreams</Text>
              </View>
            </View>
            
            {/* Pricing buttons */}
            <View style={styles.themePremiumPricingRow}>
              {/* Monthly Plan */}
              <TouchableOpacity
                onPress={() => {
                  Alert.alert(
                    '🌟 Confirm Subscription',
                    'Monthly Premium — $7.99/mo\n\nYou\'ll be taken to the App Store to complete your purchase.',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Continue to App Store',
                        onPress: async () => {
                          try {
                            setPurchaseLoading(true);
                            console.log('💎 [CommunityHub Theme] Starting monthly purchase...');
                            const result = await purchaseProduct(PRODUCT_IDS.MONTHLY);
                            console.log('💎 [CommunityHub Theme] Monthly result:', JSON.stringify(result));
                            if (result.success) {
                              console.log('💎 [CommunityHub Theme] Monthly purchase successful, updating database...');
                              await updatePremiumStatus(true, 'monthly');
                              setShowThemePremiumPopup(false);
                              setIsPremium(true);
                              Alert.alert('🎉 Premium Activated!', 'You now have access to all premium themes!');
                            } else if (result.cancelled) {
                              console.log('ℹ️ [CommunityHub Theme] User cancelled monthly purchase');
                            }
                          } catch (error) {
                            console.error('Purchase error:', error);
                          } finally {
                            setPurchaseLoading(false);
                          }
                        },
                      },
                    ]
                  );
                }}
                style={[styles.themePremiumPricingCard, { borderColor: accentColor, backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)' }]}
                activeOpacity={0.85}
                disabled={purchaseLoading}
              >
                <FontAwesome5 name="calendar-alt" size={18} color={isLightTheme ? '#333' : accentColor} />
                <Text style={[styles.themePremiumPlanName, { color: isLightTheme ? '#333' : accentColor }]}>MONTHLY</Text>
                <Text style={[styles.themePremiumPlanPrice, { color: isLightTheme ? '#000' : '#fff' }]}>$7.99</Text>
                <Text style={[styles.themePremiumPlanPeriod, { color: isLightTheme ? '#555' : '#888' }]}>per month</Text>
                <View style={[styles.themePremiumBuyButton, { backgroundColor: isLightTheme ? '#333' : accentColor }]}>
                  <Text style={[styles.themePremiumBuyButtonText, { color: '#fff' }]}>
                    {purchaseLoading ? '...' : 'SUBSCRIBE'}
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Lifetime Plan */}
              <TouchableOpacity
                onPress={() => {
                  Alert.alert(
                    '🌟 Confirm Purchase',
                    'Lifetime Premium — $24.99 one-time\n\nYou\'ll be taken to the App Store to complete your purchase.',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Continue to App Store',
                        onPress: async () => {
                          try {
                            setPurchaseLoading(true);
                            console.log('💎 [CommunityHub Theme] Starting lifetime purchase...');
                            const result = await purchaseProduct(PRODUCT_IDS.LIFETIME);
                            console.log('💎 [CommunityHub Theme] Lifetime result:', JSON.stringify(result));
                            if (result.success) {
                              console.log('💎 [CommunityHub Theme] Lifetime purchase successful, updating database...');
                              await updatePremiumStatus(true, 'lifetime');
                              setShowThemePremiumPopup(false);
                              setIsPremium(true);
                              Alert.alert('🎉 Premium Activated!', 'You now have lifetime access to all premium themes!');
                            } else if (result.cancelled) {
                              console.log('ℹ️ [CommunityHub Theme] User cancelled lifetime purchase');
                            }
                          } catch (error) {
                            console.error('Purchase error:', error);
                          } finally {
                            setPurchaseLoading(false);
                          }
                        },
                      },
                    ]
                  );
                }}
                style={[styles.themePremiumPricingCard, styles.themePremiumLifetimeCard, { borderColor: '#FFD700', backgroundColor: isLightTheme ? 'rgba(255,215,0,0.15)' : 'rgba(255,215,0,0.1)' }]}
                activeOpacity={0.85}
                disabled={purchaseLoading}
              >
                <View style={styles.themePremiumBestValueBadge}>
                  <Text style={styles.themePremiumBestValueText}>BEST VALUE</Text>
                </View>
                <FontAwesome5 name="infinity" size={18} color="#FFD700" />
                <Text style={[styles.themePremiumPlanName, { color: '#FFD700' }]}>LIFETIME</Text>
                <Text style={[styles.themePremiumPlanPrice, { color: '#FFD700' }]}>$24.99</Text>
                <Text style={[styles.themePremiumPlanPeriod, { color: isLightTheme ? '#555' : '#888' }]}>one-time</Text>
                <View style={[styles.themePremiumBuyButton, { backgroundColor: '#FFD700' }]}>
                  <Text style={[styles.themePremiumBuyButtonText, { color: '#000' }]}>
                    {purchaseLoading ? '...' : 'BUY NOW'}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
            
            <Text style={styles.themePremiumPaymentNote}>
              Payments processed securely via App Store / Google Play
            </Text>

            {/* Restore Purchases Button */}
            <TouchableOpacity
              onPress={handleRestorePurchases}
              style={{
                alignItems: 'center',
                paddingVertical: 12,
                marginTop: 8,
              }}
              activeOpacity={0.7}
              disabled={loading}
            >
              <Text style={{ 
                color: 'rgba(255, 255, 255, 0.6)', 
                fontSize: 13, 
                textDecorationLine: 'underline' 
              }}>
                {loading ? 'Restoring...' : 'Restore Purchases'}
              </Text>
            </TouchableOpacity>

            {/* Legal Links - Privacy Policy, Terms, and EULA */}
            <View style={styles.legalLinksContainer}>
              <TouchableOpacity
                onPress={() => Linking.openURL(LEGAL_URLS.PRIVACY_POLICY)}
                activeOpacity={0.7}
              >
                <Text style={styles.legalLinkText}>Privacy Policy</Text>
              </TouchableOpacity>
              <Text style={styles.legalLinkDivider}>•</Text>
              <TouchableOpacity
                onPress={() => Linking.openURL(LEGAL_URLS.TERMS_OF_USE)}
                activeOpacity={0.7}
              >
                <Text style={styles.legalLinkText}>Terms of Use</Text>
              </TouchableOpacity>
              <Text style={styles.legalLinkDivider}>•</Text>
              <TouchableOpacity
                onPress={() => Linking.openURL(LEGAL_URLS.EULA)}
                activeOpacity={0.7}
              >
                <Text style={styles.legalLinkText}>EULA</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Time Picker Modal */}
      {showTimePicker && Platform.OS === 'ios' && (
        <Modal
          visible={showTimePicker}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowTimePicker(false)}
        >
          <View style={styles.timePickerOverlay}>
            <View style={[styles.timePickerModal, { 
              backgroundColor: theme.cardBg || 'rgba(26, 26, 26, 0.98)',
              borderColor: accentColor,
            }]}>
              <View style={[styles.timePickerHeader, { borderBottomColor: accentColor + '40' }]}>
                <Text style={[styles.timePickerModalTitle, { color: accentColor }]}>
                  SELECT TIME
                </Text>
                <TouchableOpacity
                  style={[styles.timePickerDoneButton, { backgroundColor: accentColor }]}
                  onPress={() => setShowTimePicker(false)}
                >
                  <Text style={styles.timePickerDoneText}>DONE</Text>
                </TouchableOpacity>
              </View>
              <DateTimePicker
                value={getActiveTimeValue()}
                mode="time"
                display="spinner"
                onChange={handleTimeChange}
                textColor={isLightTheme ? '#000' : '#fff'}
                style={styles.iosTimePicker}
              />
            </View>
          </View>
        </Modal>
      )}

      {/* Android Time Picker */}
      {showTimePicker && Platform.OS === 'android' && (
        <DateTimePicker
          value={getActiveTimeValue()}
          mode="time"
          display="default"
          onChange={handleTimeChange}
        />
      )}
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.15)', // Much lighter overlay to show dynamic backgrounds better
    zIndex: 0,
  },
  screen: {
    flex: 1,
  },
  fixedHeader: {
    paddingTop: 75,
    paddingHorizontal: 20,
    paddingBottom: 10,
    zIndex: 10,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 12,
    backgroundColor: 'rgba(26, 26, 26, 0.85)',
  },
  backButton: {
    marginRight: 12,
    padding: 4,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  container: {
    flexGrow: 1,
    alignItems: 'center',
    padding: 20,
    paddingTop: 20,
    paddingBottom: 60,
    // No backgroundColor to allow dynamic background to show
  },
  titleContainer: {
    alignItems: 'center',
    marginBottom: 24,
    position: 'relative',
    width: '100%',
    maxWidth: 720,
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  scanlines: {
    position: 'absolute',
    top: 0,
    left: -50,
    right: -50,
    height: 60,
    opacity: 0,
    backgroundImage: 'repeating-linear-gradient(0deg, transparent, transparent 2px, #fff 2px, #fff 4px)',
    display: 'none',
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
    letterSpacing: 2,
    textAlign: 'center',
    marginTop: 10,
  },
  titleUnderline: {
    width: 1,
    height: 40,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 10,
    display: 'none',
  },
  menuContainer: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderLeftWidth: 4,
    position: 'relative',
    minHeight: 64,
    borderRadius: 8,
    width: '100%',
    backgroundColor: 'rgba(0, 0, 0, 0.3)', // Lighter background for menu items
  },
  menuItemSelected: {
    borderLeftWidth: 4,
  },
  selectionIndicator: {
    position: 'absolute',
    left: -20,
    top: '50%',
    marginTop: -12,
    zIndex: 10,
  },
  selectorArrow: {
    fontSize: 28,
    fontWeight: '900',
  },
  menuItemContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  menuItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.4)', // Lighter icon box background
  },
  textContainer: {
    flex: 1,
    minWidth: 0,
  },
  menuItemText: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 2,
    marginBottom: 2,
  },
  menuItemDescription: {
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.5,
  },
  chevronIndicator: {
    marginLeft: 16,
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pixelBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 1,
    borderRadius: 4,
    pointerEvents: 'none',
  },
  infoBar: {
    width: '100%',
    maxWidth: 600,
    paddingTop: 20,
    borderTopWidth: 1,
  },
  infoText: {
    fontSize: 11,
    fontFamily: 'Orbitron_700Bold',
    textAlign: 'center',
    letterSpacing: 1,
    lineHeight: 18,
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: 'rgba(0, 0, 0, 0.7)', // Semi-transparent for glass effect
    borderRadius: 16,
    padding: 24,
    borderWidth: 2,
    maxWidth: 350,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 2,
    marginTop: 12,
    textAlign: 'center',
  },
  featuresList: {
    marginBottom: 24,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    paddingVertical: 8,
  },
  featureIcon: {
    marginRight: 12,
  },
  featureText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  comingSoonText: {
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 18,
  },
  closeButton: {
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  closeButtonText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  // Premium Details Styles
  premiumDetailsContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
    marginBottom: 16,
    borderWidth: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  benefitsContainer: {
    backgroundColor: 'rgba(0,50,100,0.3)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  benefitsTitle: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    marginBottom: 12,
    textAlign: 'center',
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  benefitIcon: {
    fontSize: 18,
    marginRight: 12,
    marginTop: 2,
  },
  benefitText: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 2,
   },
  benefitSubtext: {
    fontSize: 11,
    fontWeight: '400',
  },
  pricingSection: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 8,
    padding: 12,
  },
  launchOfferBadge: {
    backgroundColor: 'rgba(255,107,107,0.2)',
    borderRadius: 8,
    padding: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,107,107,0.4)',
  },
  launchOfferText: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    color: '#ff6b6b',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  pricingCard: {
    backgroundColor: 'rgba(0,100,200,0.1)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
    borderWidth: 2,
    position: 'relative',
    alignItems: 'center',
  },
  lifetimeCard: {
    backgroundColor: 'rgba(255,215,0,0.05)',
  },
  bestValueBadge: {
    position: 'absolute',
    top: -6,
    right: 8,
    backgroundColor: '#FFD700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  bestValueText: {
    fontSize: 8,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    color: '#000',
    letterSpacing: 0.5,
  },
  planName: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    marginBottom: 4,
  },
  price: {
    fontSize: 24,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
  },
  originalPrice: {
    fontSize: 16,
    fontWeight: '500',
  },
  pricePeriod: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 8,
  },
  planDesc: {
    fontSize: 10,
    marginBottom: 4,
  },
  limitedBadge: {
    fontSize: 9,
    fontWeight: '600',
    fontStyle: 'italic',
  },
  paymentNote: {
    fontSize: 9,
    textAlign: 'center',
    marginTop: 8,
    letterSpacing: 0.3,
  },
  alreadyPremiumCard: {
    borderRadius: 8,
    padding: 16,
    marginBottom: 8,
    borderWidth: 2,
    alignItems: 'center',
    backgroundColor: 'rgba(255,215,0,0.1)',
  },
  alreadyPremiumText: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    textAlign: 'center',
  },
  // Account Information Styles
  accountInfoContainer: {
    backgroundColor: 'rgba(0,50,100,0.3)',
    borderRadius: 8,
    padding: 16,
  },
  accountInfoRow: {
    marginBottom: 12,
  },
  accountInfoLabel: {
    fontSize: 11,
    color: '#888',
    marginBottom: 4,
    fontWeight: '600',
  },
  accountInfoValue: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
  },
  updateUsernameSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    marginBottom: 12,
  },
  usernameInput: {
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 8,
    borderWidth: 1,
    padding: 12,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 12,
  },
  updateButton: {
    borderRadius: 8,
    padding: 12,
    borderWidth: 2,
    alignItems: 'center',
  },
  updateButtonText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  // Account Action Button Styles
  accountActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 8,
    borderWidth: 1,
  },
  accountActionText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 12,
  },
  // Notification Settings Styles
  notificationToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  notificationIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    marginRight: 12,
  },
  notificationToggleInfo: {
    flex: 1,
    marginRight: 16,
  },
  notificationToggleTitle: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: FONT.BOLD,
    marginBottom: 4,
    color: '#fff',
  },
  notificationToggleDesc: {
    fontSize: 11,
    color: '#888',
    lineHeight: 16,
  },
  // Time Picker Styles
  timePickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 52, // Indent under the icon
    marginBottom: 8,
    gap: 8,
  },
  timePickerLabel: {
    fontSize: 12,
    color: '#888',
    marginRight: 8,
  },
  timePickerButton: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  timePickerText: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: FONT.BOLD,
  },
  timePickerOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  timePickerModal: {
    width: '85%',
    maxWidth: 350,
    borderRadius: 16,
    borderWidth: 2,
    overflow: 'hidden',
  },
  timePickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
  },
  timePickerModalTitle: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  timePickerDoneButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  timePickerDoneText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
  },
  iosTimePicker: {
    height: 200,
    width: '100%',
  },
  // Easter Egg Trigger Styles
  easterEggTrigger: {
    alignSelf: 'center',
    paddingVertical: 20,
    paddingHorizontal: 30,
    marginTop: 20,
    marginBottom: 10,
  },
  easterEggText: {
    color: 'rgba(255,255,255,0.15)',
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    letterSpacing: 0.5,
  },
  creatorEasterEggContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 20,
    marginBottom: 20,
    borderWidth: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  // Creator Message Styles
  creatorMessageContainer: {
    backgroundColor: 'rgba(0,50,100,0.3)',
    borderRadius: 8,
    padding: 16,
  },
  creatorMessageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    gap: 10,
  },
  creatorMessageTitle: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  creatorMessageText: {
    color: '#ccc',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 12,
    fontFamily: FONT.REGULAR,
  },
  creatorSignature: {
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    alignItems: 'flex-end',
  },
  creatorSignatureText: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: FONT.BOLD,
    fontStyle: 'italic',
  },
  creatorSocialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    gap: 8,
    paddingVertical: 10,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 8,
  },
  creatorSocialText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
  },
  // Theme Selector Styles
  themeContainer: {
    backgroundColor: 'rgba(0,50,100,0.3)',
    borderRadius: 8,
    padding: 16,
  },
  bgScrollView: {
    marginBottom: 16,
  },
  bgScrollViewContent: {
    paddingHorizontal: 4,
    paddingVertical: 8,
  },
  bgThumb: {
    width: 100,
    height: 140,
    borderRadius: 12,
    overflow: 'hidden',
    marginHorizontal: 6,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  bgThumbSelected: {
    borderColor: '#fff',
    borderWidth: 3,
  },
  bgThumbLocked: {
    opacity: 0.5,
  },
  bgThumbGradient: {
       flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lockedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  bgLockedBadge: {
    fontSize: 32,
  },
  bgThumbNameContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.85)',
    padding: 8,
    paddingVertical: 6,
  },
  bgThumbName: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 12,
  },
  selectedBadgeContainer: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: '#00ff00',
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bgSelectedBadge: {
    color: '#000',
    fontSize: 16,
    fontWeight: '900',
  },
  saveBackgroundButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 8,
    borderWidth: 2,
    marginTop: 8,
  },
  saveBackgroundButtonText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  // Early Adopter Badge
  earlyAdopterBadge: {
    backgroundColor: '#FFD700',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 16,
    marginBottom: 12,
    alignSelf: 'center',
  },
  earlyAdopterText: {
    color: '#000',
    fontSize: 11,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  // Card Vault Style Premium Styles
  premiumSlideCard: {
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 12,
    borderWidth: 2,
    padding: 16,
    marginBottom: 12,
  },
  premiumSlideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    gap: 10,
  },
  premiumSlideTitle: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  premiumBenefitsList: {
    gap: 12,
  },
  premiumBenefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  premiumBenefitText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: FONT.REGULAR,
  },
  premiumPricingRow: {
    flexDirection: 'row',
    gap: 10,
  },
  premiumPricingCard: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 12,
    borderWidth: 2,
    padding: 12,
    alignItems: 'center',
  },
  premiumLifetimeCard: {
    backgroundColor: 'rgba(255,215,0,0.1)',
  },
  premiumBestValueBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
    backgroundColor: '#FFD700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  premiumBestValueText: {
    fontSize: 8,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    color: '#000',
    letterSpacing: 0.5,
  },
  premiumPlanName: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    marginBottom: 4,
  },
  premiumPlanPrice: {
    fontSize: 24,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
  },
  premiumPlanPeriod: {
    color: '#888',
    fontSize: 10,
    marginBottom: 10,
  },
  premiumBuyButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 6,
  },
  premiumBuyButtonText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  // Theme Premium Popup Styles - Matching CardSelectionModal transparent style
  themePremiumOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  themePremiumContainer: {
    backgroundColor: '#0a0a0a',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    borderWidth: 2,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 20,
    elevation: 30,
  },
  themePremiumCloseButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  themePremiumHeader: {
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 8,
  },
  themePremiumTitle: {
    fontSize: 22,
    fontFamily: FONT.BOLD,
    marginTop: 12,
    textAlign: 'center',
    letterSpacing: 1,
  },
  themePremiumSubtitle: {
    color: '#aaa',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
  },
  themePremiumComparison: {
    flexDirection: 'row',
    marginBottom: 20,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
  },
  themePremiumComparisonColumn: {
    flex: 1,
    paddingHorizontal: 8,
  },
  themePremiumComparisonHeader: {
    color: '#fff',
    fontSize: 12,
    fontFamily: FONT.BOLD,
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 1,
  },
  themePremiumComparisonItem: {
    color: '#aaa',
    fontSize: 11,
    marginBottom: 4,
    textAlign: 'center',
  },
  themePremiumPricingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  themePremiumPricingCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    borderWidth: 2,
  },
  themePremiumLifetimeCard: {
    position: 'relative',
  },
  themePremiumBestValueBadge: {
    position: 'absolute',
    top: -10,
    backgroundColor: '#FFD700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  themePremiumBestValueText: {
    color: '#000',
    fontSize: 8,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  themePremiumPlanName: {
    fontSize: 11,
    fontFamily: FONT.BOLD,
    marginTop: 6,
    letterSpacing: 0.5,
  },
  themePremiumPlanPrice: {
    color: '#fff',
    fontSize: 18,
    fontFamily: FONT.BOLD,
    marginTop: 2,
  },
  themePremiumPlanPeriod: {
    color: '#888',
    fontSize: 9,
    marginTop: 2,
  },
  themePremiumBuyButton: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    width: '100%',
    alignItems: 'center',
  },
  themePremiumBuyButtonText: {
    color: '#000',
    fontSize: 10,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  themePremiumPaymentNote: {
    color: '#666',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 4,
  },
  legalLinksContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  legalLinkText: {
    color: '#888',
    fontSize: 11,
    textDecorationLine: 'underline',
  },
  legalLinkDivider: {
    color: '#555',
    fontSize: 11,
    marginHorizontal: 10,
  },
  socialFollowContainer: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 12,
    padding: 16,
    marginTop: 20,
    borderWidth: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    alignItems: 'center',
  },
  socialFollowText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
});
