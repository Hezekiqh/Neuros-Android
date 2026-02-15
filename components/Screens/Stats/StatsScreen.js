/**
 * StatsScreen.js
 * 
 * Tracks user statistics across main areas:
 * 1. Routine Stats - Track routine performance, streaks, and completion patterns
 * 2. Promise Stats - See what you focus on most outside of routines (Promise Priorities)
 * 3. ScreenTime Stats - App blocking game stats and screen time analytics
 * 
 * Note: Routines and Actions are grouped together by their activity_type/category
 * We track WHERE (location) and WHEN (time) activities are completed,
 * not the specific routine names themselves.
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions, ActivityIndicator, FlatList, Switch, Modal, Animated, Platform, Linking, Alert } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { FontAwesome5 } from '@expo/vector-icons';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as Notifications from 'expo-notifications';
import { useBackground } from '../../BackgroundContext';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { supabase } from '../../Superbase/supabaseClient';
import { useUser } from '../../UserContext';
import { purchaseProduct, PRODUCT_IDS, restorePurchases } from '../../../utils/nativeIAP';
import { LEGAL_URLS } from '../../../constants/legal';
import * as Haptics from '../../../utils/haptics';
// DISABLED: Routine feature temporarily disabled for simulator testing
import RoutineAnalyticsView from './RoutineAnalyticsView';
import PromiseAnalyticsView from './PromiseAnalyticsView';
import ScreenTimeAnalyticsView from './ScreenTimeAnalyticsView';
import ScheduledNotificationsSettings from '../Settings/ScheduledNotificationsSettings';
console.log('📦 StatsScreen.js importing theme...');
import { theme } from '../../theme';
console.log('📦 StatsScreen.js theme imported:', theme);
import { fonts } from '../../../utils/fonts';

// Using Orbitron font families to match OnboardingScreen
const FONT = {
  TITLE: fonts.orbitronBold,
  BUTTON: fonts.orbitronBold,
  REGULAR: fonts.orbitronRegular,
  BLACK: fonts.orbitronBlack,
  BOLD: fonts.orbitronBold,
};

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export default function StatsScreen() {
  const navigation = useNavigation();
  const { currentBackground } = useBackground();
  const { profile, updatePremiumStatus } = useUser();
  const userId = profile?.id;

  // Get theme from currentBackground for consistent styling
  const theme = currentBackground?.theme || {
    cardBg: 'rgba(0, 0, 0, 0.6)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    cardShadow: '#000',
    textPrimary: '#ffffff',
    textSecondary: '#888888',
  };

  // Neon styling (use accent if available else fallback)
  const neonColor = currentBackground?.accentColor || '#39FF14';

  const [selectedStat, setSelectedStat] = useState('routines');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  
  const [globalStats, setGlobalStats] = useState({
    ranking: 0,
    totalPlayers: 0,
    leaderboard: []
  });

  const [stats, setStats] = useState({
    categoryBreakdown: [],
    locationBreakdown: [],
    timePatterns: {},
    streaks: {
      current: 0,
      longest: 0,
      categoryStreaks: []
    },
    productivity: {
      mostProductiveDay: '',
      mostProductiveTime: '',
      averageCompletionsPerDay: 0,
      totalCompletions: 0
    }
  });

  const [promiseStats, setPromiseStats] = useState({
    onTimeCount: 0,
    lateCount: 0,
    incompleteCount: 0,
    totalPromises: 0
  });

  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMoreLeaderboard, setHasMoreLeaderboard] = useState(true);

  // Notification settings state
  const [showNotificationSettings, setShowNotificationSettings] = useState(false);
  const [threeDayConsistencyEnabled, setThreeDayConsistencyEnabled] = useState(false);
  const [overallConsistencyEnabled, setOverallConsistencyEnabled] = useState(false);
  const [consistencyNotificationHour, setConsistencyNotificationHour] = useState(9); // Default 9 AM
  const [showTimePicker, setShowTimePicker] = useState(false);
  
  // Premium state
  const isPremium = profile?.is_premium || false;
  const [showPremiumPopup, setShowPremiumPopup] = useState(false);
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  
  // Free tier themes: pastel, minimal, minimalWhite, spacetime
  const FREE_STATS = ['routines']; // Only routines are free
  const PREMIUM_STATS = ['missions', 'screentime']; // Promise and ScreenTime require premium
  
  // Help Modal State
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [currentHelpSlide, setCurrentHelpSlide] = useState(0);

  // Animation refs for help popup
  const helpPopupOpacity = useRef(new Animated.Value(0)).current;
  const helpPopupScale = useRef(new Animated.Value(0.5)).current;
  const helpPopupY = useRef(new Animated.Value(20)).current;

  // Detect Pastel Dreams theme
  const isPastelTheme = currentBackground?.id === 'pastel';
  // Detect light themes for text visibility
  const isLightTheme = currentBackground?.id === 'pastel' || currentBackground?.id === 'minimalWhite';

  // Help Modal Slides - One for each stats view
  const helpSlides = [
    {
      icon: 'chart-line',
      title: 'Stats Overview',
      content: 'Track your progress across three key areas: Routines, Objectives, and Screen Time.',
      highlight: 'Data-driven self-improvement!',
    },
    {
      icon: 'redo-alt',
      title: 'Routine Stats',
      content: 'See your routine completion rates, streaks, and patterns.',
      highlight: 'Build consistency with daily habits!',
      showRoutineFeatures: true,
    },
    {
      icon: 'tasks',
      title: 'Objective Stats',
      content: 'Track what you focus on most outside of routines.',
      highlight: 'Discover your objective priorities!',
      showPromiseFeatures: true,
    },
    {
      icon: 'mobile-alt',
      title: 'Screen Time Stats',
      content: 'Monitor your app blocking game performance.',
      highlight: 'Reclaim your time from distractions!',
      showScreenTimeFeatures: true,
    },
  ];

  // Help modal handlers
  const handleHelpPress = () => {
    Haptics.selectionAsync();
    setShowHelpModal(true);
    setCurrentHelpSlide(0);
    helpPopupOpacity.setValue(0);
    helpPopupScale.setValue(0.5);
    helpPopupY.setValue(20);

    Animated.parallel([
      Animated.spring(helpPopupScale, {
        toValue: 1,
        tension: 100,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.timing(helpPopupOpacity, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(helpPopupY, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const closeHelpModal = () => {
    Animated.parallel([
      Animated.timing(helpPopupOpacity, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(helpPopupY, {
        toValue: -20,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(helpPopupScale, {
        toValue: 0.9,
        duration: 300,
        useNativeDriver: true,
      })
    ]).start(() => {
      setShowHelpModal(false);
      setCurrentHelpSlide(0);
    });
  };

  const nextHelpSlide = () => {
    if (currentHelpSlide < helpSlides.length - 1) {
      setCurrentHelpSlide(currentHelpSlide + 1);
    }
  };

  const prevHelpSlide = () => {
    if (currentHelpSlide > 0) {
      setCurrentHelpSlide(currentHelpSlide - 1);
    }
  };

  const statOptions = [
    { id: 'routines', label: 'ROUTINE STATS', icon: 'redo-alt', requiresPremium: false },
    { id: 'missions', label: 'OBJECTIVE STATS', icon: 'tasks', requiresPremium: true },
    { id: 'screentime', label: 'SCREENTIME STATS', icon: 'mobile-alt', requiresPremium: true },
  ];

  // Handle stat selection with premium check
  const handleStatSelect = (option) => {
    Haptics.selectionAsync();
    if (option.requiresPremium && !isPremium) {
      setShowPremiumPopup(true);
      setDropdownOpen(false);
    } else {
      setSelectedStat(option.id);
      setDropdownOpen(false);
    }
  };

  // Handle premium purchase
  const handlePremiumPurchase = (plan) => {
    const planName = plan === 'monthly' ? 'Monthly ($7.99/mo)' : 'Lifetime ($24.99)';
    
    Alert.alert(
      `🌟 Confirm ${plan === 'monthly' ? 'Subscription' : 'Purchase'}`,
      `You selected ${planName}.\n\nYou'll be taken to the App Store to complete your purchase.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue to App Store',
          onPress: async () => {
            try {
              setPurchaseLoading(true);
              
              const productId = plan === 'monthly' 
                ? PRODUCT_IDS.MONTHLY 
                : PRODUCT_IDS.LIFETIME;
              
              console.log('💎 [StatsScreen] Starting purchase for:', productId);
              const result = await purchaseProduct(productId);
              console.log('💎 [StatsScreen] Purchase result:', JSON.stringify(result));
              
              if (result.success) {
                // ✅ CRITICAL: Update premium status in database
                console.log('💎 [StatsScreen] Purchase successful, updating database...');
                await updatePremiumStatus(true, plan);
                setShowPremiumPopup(false);
                Alert.alert('🎉 Premium Activated!', 'You now have access to all premium features!');
              } else if (result.cancelled) {
                console.log('ℹ️ [StatsScreen] User cancelled purchase');
              }
            } catch (error) {
              console.log('⚠️ Purchase note:', error.message);
            } finally {
              setPurchaseLoading(false);
            }
          },
        },
      ]
    );
  };

  // Handle restore purchases
  const handleRestorePurchases = async () => {
    try {
      setPurchaseLoading(true);
      const result = await restorePurchases();
      
      if (result.success && result.isPremium) {
        // ✅ CRITICAL: Update premium status in database after restore
        console.log('💎 [StatsScreen] Restore successful, updating database...');
        const premiumType = result.hasLifetime ? 'lifetime' : 'monthly';
        await updatePremiumStatus(true, premiumType);
        setShowPremiumPopup(false);
        Alert.alert('Purchases Restored!', 'Your premium subscription has been restored.');
      } else {
        Alert.alert('No Purchases Found', 'We couldn\'t find any previous purchases to restore.');
      }
    } catch (error) {
      console.error('Restore error:', error);
      Alert.alert('Restore Failed', 'Unable to restore purchases. Please try again later.');
    } finally {
      setPurchaseLoading(false);
    }
  };

  useEffect(() => {
    if (userId) {
      loadAllStats();
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      if (userId) {
        loadAllStats();
      }
      
      // Cleanup function - collapse all windows when navigating away
      return () => {
        setShowNotificationSettings(false);
        setShowTimePicker(false);
        setDropdownOpen(false);
        setShowHelpModal(false);
      };
    }, [userId])
  );

  // Load notification settings from AsyncStorage
  useEffect(() => {
    const loadNotificationSettings = async () => {
      try {
        const settings = await AsyncStorage.getItem('stats_notification_settings');
        if (settings) {
          const parsed = JSON.parse(settings);
          setThreeDayConsistencyEnabled(parsed.threeDayConsistency ?? false);
          setOverallConsistencyEnabled(parsed.overallConsistency ?? false);
          setConsistencyNotificationHour(parsed.notificationHour ?? 9);
        }
      } catch (error) {
        console.error('[ERROR] Failed to load notification settings:', error);
      }
    };
    loadNotificationSettings();
  }, []);

  // Save notification settings
  const saveNotificationSettings = async (settings) => {
    try {
      await AsyncStorage.setItem('stats_notification_settings', JSON.stringify(settings));
    } catch (error) {
      console.error('[ERROR] Failed to save notification settings:', error);
    }
  };

  // Calculate user consistency from activity logs
  const calculateConsistency = async (days) => {
    try {
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
      
      // Get activity logs for the period
      const { data: logs, error } = await supabase
        .from('activity_log')
        .select('completion_date')
        .eq('user_id', userId)
        .gte('completion_date', startDate.toISOString().split('T')[0])
        .lte('completion_date', endDate.toISOString().split('T')[0]);

      if (error) throw error;

      // Count unique active days
      const activeDays = new Set(logs?.map(l => l.completion_date).filter(Boolean)).size;
      const consistency = Math.round((activeDays / days) * 100);
      
      return Math.min(consistency, 100);
    } catch (error) {
      console.error('[ERROR] Failed to calculate consistency:', error);
      return 0;
    }
  };

  // Schedule consistency notification
  const scheduleConsistencyNotification = async (type, enabled) => {
    try {
      // Cancel existing notifications of this type first
      await cancelConsistencyNotification(type);

      if (!enabled) return;

      const consistency = await calculateConsistency(type === 'threeDayConsistency' ? 3 : 30);
      const username = profile?.username || 'Player';
      const encouragement = consistency >= 50 ? 'Keep it up! 🔥' : 'Do your best today! 💪';
      const consistencyLabel = type === 'threeDayConsistency' ? '3-day routine' : 'overall routine';

      await Notifications.scheduleNotificationAsync({
        content: {
          title: '📊 Your Consistency Update',
          body: `Hi ${username}! Your ${consistencyLabel} consistency is ${consistency}%. ${encouragement}`,
          sound: true,
          data: { type: `stats_${type}` },
        },
        trigger: {
          hour: consistencyNotificationHour,
          minute: 0,
          repeats: true,
        },
      });

      console.log(`✅ ${type} notification scheduled for ${consistencyNotificationHour}:00`);
    } catch (error) {
      console.error(`❌ Error scheduling ${type} notification:`, error);
    }
  };

  // Cancel consistency notification
  const cancelConsistencyNotification = async (type) => {
    try {
      const scheduledNotifications = await Notifications.getAllScheduledNotificationsAsync();
      for (const notification of scheduledNotifications) {
        if (notification.content.data?.type === `stats_${type}`) {
          await Notifications.cancelScheduledNotificationAsync(notification.identifier);
        }
      }
    } catch (error) {
      console.error(`❌ Error cancelling ${type} notification:`, error);
    }
  };

  // Toggle handlers for notifications
  const toggleThreeDayConsistency = async (value) => {
    setThreeDayConsistencyEnabled(value);
    await saveNotificationSettings({
      threeDayConsistency: value,
      overallConsistency: overallConsistencyEnabled,
      notificationHour: consistencyNotificationHour,
    });
    await scheduleConsistencyNotification('threeDayConsistency', value);
  };

  const toggleOverallConsistency = async (value) => {
    setOverallConsistencyEnabled(value);
    await saveNotificationSettings({
      threeDayConsistency: threeDayConsistencyEnabled,
      overallConsistency: value,
      notificationHour: consistencyNotificationHour,
    });
    await scheduleConsistencyNotification('overallConsistency', value);
  };

  // Update notification time
  const updateNotificationTime = async (hour) => {
    setConsistencyNotificationHour(hour);
    setShowTimePicker(false);
    await saveNotificationSettings({
      threeDayConsistency: threeDayConsistencyEnabled,
      overallConsistency: overallConsistencyEnabled,
      notificationHour: hour,
    });
    // Reschedule notifications with new time
    if (threeDayConsistencyEnabled) {
      await scheduleConsistencyNotification('threeDayConsistency', true);
    }
    if (overallConsistencyEnabled) {
      await scheduleConsistencyNotification('overallConsistency', true);
    }
  };

  // Format hour for display
  const formatHourDisplay = (hour) => {
    const period = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
    return `${displayHour}:00 ${period}`;
  };

  const loadAllStats = async () => {
    setIsLoading(true);
    
    try {
      await Promise.all([
        loadGlobalStats(),
        loadStats(),
        loadStreaks()
      ]);
    } catch (error) {
      console.error('[ERROR] Error loading stats:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadGlobalStats = async () => {
    try {
      
      // Get total player count
      const { count: totalPlayers, error: countError } = await supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true });

      if (countError) throw countError;

      // Load initial leaderboard (top 20)
      const { data: leaderboardData, error: scoreError } = await supabase
        .from('profiles')
        .select('id, username, card_score')
        .order('card_score', { ascending: false })
        .limit(20);

      if (scoreError) throw scoreError;

      const leaderboard = (leaderboardData || []).map((user, idx) => ({
        userId: user.id,
        username: user.username || 'Anonymous',
        cardScore: user.card_score || 0,
        rank: idx + 1,
        isCurrentUser: user.id === userId
      }));

      // Find user's actual ranking from the leaderboard
      const userInLeaderboard = leaderboard.find(user => user.isCurrentUser);
      let actualUserRanking;

      if (userInLeaderboard) {
        // User is in top 20, use their actual position from leaderboard
        actualUserRanking = userInLeaderboard.rank;
      } else {
        // User is not in top 20, need to calculate their position
        const { data: userData, error: userError } = await supabase
          .from('profiles')
          .select('card_score')
          .eq('id', userId)
          .single();

        if (userError) throw userError;

        const { count: betterPlayers, error: rankError } = await supabase
          .from('profiles')
          .select('*', { count: 'exact', head: true })
          .gt('card_score', userData?.card_score || 0);

        if (rankError) throw rankError;

        actualUserRanking = (betterPlayers || 0) + 1;
      }

      setGlobalStats({
        ranking: actualUserRanking,
        totalPlayers: totalPlayers || 0,
        leaderboard
      });

      setHasMoreLeaderboard(leaderboard.length >= 20);
      
    } catch (error) {
      console.error('[ERROR] Error loading global stats:', error);
    }
  };

  const loadStats = async () => {
    try {
      
      // Get all activity logs for the user (both actions and routines)
      const { data: logs, error: logsError } = await supabase
        .from('activity_log')
        .select('*')
        .eq('user_id', userId)
        .order('completed_at', { ascending: false });

      if (logsError) throw logsError;
      
      
      // Get all completed routine instances to verify persistence
      const { data: completedInstances, error: instancesError } = await supabase
        .from('routine_instances')
        .select('routine_id, date, completed_at, status')
        .eq('user_id', userId)
        .eq('status', 'completed')
        .order('completed_at', { ascending: false });
        
      if (!instancesError && completedInstances) {
        const recentCompletions = completedInstances.slice(0, 5);
      }

      // Get completed routines to extract their categories and locations
      const { data: routines, error: routinesError } = await supabase
        .from('routines')
        .select('id, type, location')
        .eq('user_id', userId);

      if (routinesError) throw routinesError;

      // Get user attributes (categories) for names and colors
      const { data: userAttributes, error: attributesError } = await supabase
        .from('user_attributes')
        .select('*')
        .eq('user_id', userId);

      if (attributesError) throw attributesError;

      // Create a map of routine IDs to their types and locations
      const routineMap = {};
      (routines || []).forEach(routine => {
        routineMap[routine.id] = {
          type: routine.type,
          location: routine.location
        };
      });

      // Process category breakdown
      const categoryStats = {};
      const locationStats = {};
      const hourlyStats = {};
      const dayOfWeekStats = {};

      (logs || []).forEach(log => {
        // Determine the category - either from activity_type_id for actions, 
        // or from routine type if it's a routine completion
        let categoryId = log.activity_type_id;
        let location = log.location || 'unknown';
        
        // If this is a routine completion (has routine_type_id or reference_id matches a routine)
        if (log.routine_type_id) {
          categoryId = log.routine_type_id;
        } else if (log.reference_id && routineMap[log.reference_id]) {
          categoryId = routineMap[log.reference_id].type;
          location = routineMap[log.reference_id].location || location;
        }

        // Category breakdown
        if (categoryId) {
          if (!categoryStats[categoryId]) {
            categoryStats[categoryId] = { count: 0, xp: 0 };
          }
          categoryStats[categoryId].count++;
          categoryStats[categoryId].xp += log.xp_earned || 0;
        }

        // Location breakdown
        if (!locationStats[location]) {
          locationStats[location] = { count: 0, xp: 0 };
        }
        locationStats[location].count++;
        locationStats[location].xp += log.xp_earned || 0;

        // Time patterns
        if (log.completed_at) {
          const date = new Date(log.completed_at);
          const hour = date.getHours();
          const dayOfWeek = date.toLocaleDateString('en-US', { weekday: 'long' });

          if (!hourlyStats[hour]) hourlyStats[hour] = 0;
          hourlyStats[hour]++;

          if (!dayOfWeekStats[dayOfWeek]) dayOfWeekStats[dayOfWeek] = 0;
          dayOfWeekStats[dayOfWeek]++;
        }
      });

      // Format category breakdown (robust ID/name handling)
      const categoryBreakdown = Object.entries(categoryStats).map(([id, stats]) => {
        const attribute = userAttributes?.find(
          attr => attr?.id === id || String(attr?.id) === String(id) || attr?.name?.toLowerCase() === String(id).toLowerCase()
        );
        return {
          id,
          name: attribute?.name ? String(attribute.name).toUpperCase() : String(id).toUpperCase(),
          color: attribute?.color || '#4d94ff', // Use attribute color or default to light blue
          count: stats.count,
          xp: stats.xp,
          percentage: Math.round((stats.count / (logs?.length || 1)) * 100)
        };
      }).sort((a, b) => b.count - a.count);

      // Format location breakdown
      const locationBreakdown = Object.entries(locationStats).map(([location, stats]) => ({
        location: String(location).toUpperCase(),
        count: stats.count,
        xp: stats.xp,
        percentage: Math.round((stats.count / (logs?.length || 1)) * 100)
      })).sort((a, b) => b.count - a.count);

      // Find most productive patterns
      const mostProductiveHour = Object.entries(hourlyStats).reduce((max, [hour, count]) => 
        count > (max.count || 0) ? { hour: parseInt(hour), count } : max, {});

      const mostProductiveDay = Object.entries(dayOfWeekStats).reduce((max, [day, count]) => 
        count > (max.count || 0) ? { day, count } : max, {});

      // Calculate averages
  const dateKeys = (logs || []).map(l => l.completion_date).filter(Boolean);
  const daysActive = new Set(dateKeys).size || 1;
      const averageCompletionsPerDay = Math.round((logs?.length || 0) / daysActive * 10) / 10;

      setStats(prev => ({
        ...prev,
        categoryBreakdown,
        locationBreakdown,
        timePatterns: {
          hourly: hourlyStats,
          weekday: dayOfWeekStats
        },
        productivity: {
          mostProductiveDay: mostProductiveDay.day || 'N/A',
          mostProductiveTime: formatHour(mostProductiveHour.hour || 0),
          averageCompletionsPerDay,
          totalCompletions: logs?.length || 0
        }
      }));

    } catch (error) {
      console.error('[ERROR] Error loading stats:', error);
    }
  };

  const loadStreaks = async () => {
    try {
      
      // Get all activity logs sorted by date
      const { data: logs, error } = await supabase
        .from('activity_log')
        .select('*')
        .eq('user_id', userId)
        .order('completion_date', { ascending: true });

      if (error) throw error;

      // Get routines to map their categories
      const { data: routines, error: routinesError } = await supabase
        .from('routines')
        .select('id, type')
        .eq('user_id', userId);

      if (routinesError) throw routinesError;

      // Get user attributes (categories) for names and colors
      const { data: userAttributes, error: attributesError } = await supabase
        .from('user_attributes')
        .select('*')
        .eq('user_id', userId);

      if (attributesError) throw attributesError;

      const routineMap = {};
      (routines || []).forEach(routine => {
        routineMap[routine.id] = routine.type;
      });

      // Calculate overall streak
      const allDates = [...new Set(logs?.map(l => l.completion_date))].sort();
      let currentStreak = 0;
      let longestStreak = 0;
      let tempStreak = 0;
      let lastDate = null;
      const today = new Date().toISOString().split('T')[0];

      allDates.forEach(dateStr => {
        if (!dateStr) return;
        
        if (lastDate) {
          const current = new Date(dateStr);
          const previous = new Date(lastDate);
          const dayDiff = Math.floor((current - previous) / (1000 * 60 * 60 * 24));
          
          if (dayDiff === 1) {
            tempStreak++;
          } else if (dayDiff > 1) {
            longestStreak = Math.max(longestStreak, tempStreak);
            tempStreak = 1;
          }
        } else {
          tempStreak = 1;
        }
        
        lastDate = dateStr;
      });

      // Check if streak is current
      if (lastDate === today) {
        currentStreak = tempStreak;
      }
      longestStreak = Math.max(longestStreak, tempStreak);

      // Calculate category-specific streaks
      const categoryStreaks = {};
      const logsByCategory = {};

      logs?.forEach(log => {
        if (!log.completion_date) return;
        
        // Determine category - from activity_type_id or routine type
        let categoryId = log.activity_type_id;
        
        if (log.routine_type_id) {
          categoryId = log.routine_type_id;
        } else if (log.reference_id && routineMap[log.reference_id]) {
          categoryId = routineMap[log.reference_id];
        }
        
        if (!categoryId) return;
        
        if (!logsByCategory[categoryId]) {
          logsByCategory[categoryId] = [];
        }
        logsByCategory[categoryId].push(log.completion_date);
      });

      Object.entries(logsByCategory).forEach(([categoryId, dates]) => {
        const uniqueDates = [...new Set(dates)].sort();
        let catCurrentStreak = 0;
        let catLongestStreak = 0;
        let catTempStreak = 0;
        let catLastDate = null;

        uniqueDates.forEach(dateStr => {
          if (catLastDate) {
            const current = new Date(dateStr);
            const previous = new Date(catLastDate);
            const dayDiff = Math.floor((current - previous) / (1000 * 60 * 60 * 24));
            
            if (dayDiff === 1) {
              catTempStreak++;
            } else {
              catLongestStreak = Math.max(catLongestStreak, catTempStreak);
              catTempStreak = 1;
            }
          } else {
            catTempStreak = 1;
          }
          
          catLastDate = dateStr;
        });

        if (catLastDate === today) {
          catCurrentStreak = catTempStreak;
        }
        catLongestStreak = Math.max(catLongestStreak, catTempStreak);

        const attribute = userAttributes?.find(
          attr => attr?.id === categoryId || String(attr?.id) === String(categoryId) || attr?.name?.toLowerCase() === String(categoryId).toLowerCase()
        );
        categoryStreaks[categoryId] = {
          name: attribute?.name ? String(attribute.name).toUpperCase() : String(categoryId).toUpperCase(),
          color: attribute?.color || '#4d94ff',
          current: catCurrentStreak,
          longest: catLongestStreak
        };
      });

      setStats(prev => ({
        ...prev,
        streaks: {
          current: currentStreak,
          longest: longestStreak,
          categoryStreaks: Object.values(categoryStreaks).sort((a, b) => b.current - a.current)
        }
      }));

    } catch (error) {
      console.error('[ERROR] Error loading streaks:', error);
    }
  };

  const loadMoreLeaderboard = async () => {
    if (loadingMore || !hasMoreLeaderboard) return;

    try {
      setLoadingMore(true);
      const currentLength = globalStats.leaderboard.length;

      const { data: moreUsers, error } = await supabase
        .from('profiles')
        .select('id, username, card_score')
        .order('card_score', { ascending: false })
        .range(currentLength, currentLength + 19);

      if (error) throw error;

      if (!moreUsers || moreUsers.length === 0) {
        setHasMoreLeaderboard(false);
        return;
      }

      const newUsers = moreUsers.map((user, idx) => ({
        userId: user.id,
        username: user.username || 'Anonymous',
        cardScore: user.card_score || 0,
        rank: currentLength + idx + 1,
        isCurrentUser: user.id === userId
      }));

      setGlobalStats(prev => ({
        ...prev,
        leaderboard: [...prev.leaderboard, ...newUsers]
      }));

      setHasMoreLeaderboard(moreUsers.length >= 20);

    } catch (error) {
      console.error('[ERROR] Error loading more leaderboard:', error);
    } finally {
      setLoadingMore(false);
    }
  };

  

  const formatHour = (hour) => {
    if (hour === 0) return '12 AM';
    if (hour === 12) return '12 PM';
    return hour > 12 ? `${hour - 12} PM` : `${hour} AM`;
  };

  const renderStatContent = () => {
    if (isLoading) {
      return (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={neonColor} />
          <Text style={[styles.loadingText, { color: currentBackground?.accentColor || '#39FF14' }]}>
            LOADING STATS...
          </Text>
        </View>
      );
    }

    switch(selectedStat) {
  case 'routines':
        return (
          <ScrollView style={styles.statsContainer}>

            {/* Consolidated Analytics View with Filters */}
            <RoutineAnalyticsView
              userId={userId}
              currentBackground={currentBackground}
              neonColor={neonColor}
            />
          </ScrollView>
        );

  case 'missions':
        return (
          <ScrollView style={styles.statsContainer}>
            {/* Consolidated Analytics View with Filters */}
            <PromiseAnalyticsView
              userId={userId}
              currentBackground={currentBackground}
              neonColor={neonColor}
            />
          </ScrollView>
        );

  case 'screentime':
        return (
          <ScrollView style={styles.statsContainer}>
            <ScreenTimeAnalyticsView
              userId={userId}
              currentBackground={currentBackground}
              neonColor={neonColor}
            />
          </ScrollView>
        );

      default:
        return null;
    }
  };

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.screen}>
        {/* Fixed Header - Matching App Blocker Style */}
        <View style={styles.fixedHeader}>
          <View style={[styles.headerContent, { 
            borderColor: neonColor, 
            shadowColor: neonColor,
            backgroundColor: theme.cardBg,
          }]}>
            <Text style={[styles.headerTitle, { color: neonColor }]}>
              YOUR STATS
            </Text>
            {/* Header Right Buttons */}
            <View style={styles.headerRightButtons}>
              {/* Help Button */}
              <TouchableOpacity
                style={styles.headerIconButton}
                onPress={handleHelpPress}
                activeOpacity={0.7}
              >
                <FontAwesome5 
                  name="question-circle" 
                  size={22} 
                  color={neonColor} 
                />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Header with Dropdown */}
        <View style={styles.header}>
          {/* Custom Dropdown */}
          <TouchableOpacity 
            style={[styles.dropdown, { 
              borderColor: neonColor,
              backgroundColor: theme.cardBg,
            }]}
            onPress={() => {
              Haptics.selectionAsync();
              setDropdownOpen(!dropdownOpen);
            }}
            activeOpacity={0.8}
          >
            <View style={styles.dropdownContent}>
              <FontAwesome5 
                name={statOptions.find(opt => opt.id === selectedStat)?.icon} 
                size={16} 
                color={neonColor} 
                style={{ marginRight: 10 }}
              />
              <Text style={[styles.dropdownText, { color: neonColor }]}>
                {statOptions.find(opt => opt.id === selectedStat)?.label}
              </Text>
            </View>
            <FontAwesome5 
              name={dropdownOpen ? 'chevron-up' : 'chevron-down'} 
              size={14} 
              color={neonColor} 
            />
          </TouchableOpacity>
          
          {dropdownOpen && (
            <View style={[styles.dropdownMenu, { 
              borderColor: neonColor,
              backgroundColor: theme.cardBg,
            }]}>
              {statOptions.map((option) => {
                const isLocked = option.requiresPremium && !isPremium;
                return (
                <TouchableOpacity
                  key={option.id}
                  style={[
                    styles.dropdownOption,
                    selectedStat === option.id && { backgroundColor: neonColor + '20' },
                    isLocked && { opacity: 0.5 }
                  ]}
                  onPress={() => handleStatSelect(option)}
                >
                  <View style={styles.dropdownOptionContent}>
                    <FontAwesome5 
                      name={option.icon} 
                      size={16} 
                      color={isLocked ? '#888' : neonColor} 
                      style={{ marginRight: 10 }}
                    />
                    <Text style={[
                      styles.dropdownOptionText,
                      { color: isLocked ? '#888' : neonColor },
                      selectedStat === option.id && { fontWeight: '700' }
                    ]}>
                      {option.label}
                    </Text>
                    {isLocked && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 'auto' }}>
                        <FontAwesome5 name="lock" size={12} color="#FFD700" style={{ marginRight: 4 }} />
                        <Text style={{ color: '#FFD700', fontSize: 10, fontWeight: '700' }}>PREMIUM</Text>
                      </View>
                    )}
                  </View>
                </TouchableOpacity>
              )})}
            </View>
          )}
        </View>

        {/* Stat Content */}
        <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
          {renderStatContent()}
        </ScrollView>

        {/* Help Modal - Slideshow */}
        <Modal
          visible={showHelpModal}
          transparent={true}
          animationType="none"
          onRequestClose={closeHelpModal}
        >
          <TouchableOpacity 
            style={styles.helpOverlay}
            activeOpacity={1}
            onPress={closeHelpModal}
          >
            <Animated.View 
              style={[
                styles.helpPopup, 
                {
                  borderColor: isPastelTheme ? '#6b3fa0' : neonColor,
                  backgroundColor: theme.cardBg,
                  shadowColor: isPastelTheme ? '#6b3fa0' : neonColor,
                  opacity: helpPopupOpacity,
                  transform: [
                    { scale: helpPopupScale },
                    { translateY: helpPopupY },
                  ],
                }
              ]}
              onStartShouldSetResponder={() => true}
            >
              {/* Close Button */}
              <TouchableOpacity 
                style={[styles.helpCloseButton, { backgroundColor: isPastelTheme ? '#6b3fa0' : neonColor }]}
                onPress={closeHelpModal}
              >
                <FontAwesome5 name="times" size={16} color="#ffffff" />
              </TouchableOpacity>

              {/* Slide Progress Indicator */}
              <View style={styles.helpSlideProgressContainer}>
                {helpSlides.map((_, index) => (
                  <View
                    key={index}
                    style={[
                      styles.helpSlideProgressDot,
                      {
                        backgroundColor: index === currentHelpSlide ? (isPastelTheme ? '#6b3fa0' : neonColor) : theme.textSecondary + '50',
                        width: index === currentHelpSlide ? 24 : 8,
                      }
                    ]}
                  />
                ))}
              </View>

              {/* Slide Content */}
              <ScrollView 
                style={styles.helpSlideScrollContainer}
                contentContainerStyle={styles.helpSlideContainer}
                showsVerticalScrollIndicator={false}
              >
                <View style={[styles.helpSlideIconContainer, { borderColor: isPastelTheme ? '#6b3fa0' : neonColor, backgroundColor: theme.cardBg }]}>
                  <FontAwesome5 name={helpSlides[currentHelpSlide].icon} size={32} color={isPastelTheme ? '#6b3fa0' : neonColor} />
                </View>

                <View style={[styles.helpTitleBubble, { borderColor: isPastelTheme ? '#6b3fa0' : neonColor, backgroundColor: theme.cardBg }]}>
                  <Text style={[styles.helpSlideTitle, { color: isPastelTheme ? '#6b3fa0' : neonColor }]}>
                    {helpSlides[currentHelpSlide].title}
                  </Text>
                </View>

                <View style={[styles.helpDescriptionBubble, { borderColor: (isPastelTheme ? '#6b3fa0' : neonColor) + '40', backgroundColor: theme.cardBg }]}>
                  <Text style={[styles.helpSlideContent, { color: theme.textPrimary }]}>
                    {helpSlides[currentHelpSlide].content}
                    {helpSlides[currentHelpSlide].highlight && (
                      <Text style={[styles.helpHighlightedText, { 
                        color: isPastelTheme ? '#6b3fa0' : neonColor,
                      }]}>
                        {' '}{helpSlides[currentHelpSlide].highlight}
                      </Text>
                    )}
                  </Text>
                </View>

                {/* Routine Features */}
                {helpSlides[currentHelpSlide].showRoutineFeatures && (
                  <View style={styles.helpFeaturesList}>
                    <View style={styles.helpFeatureRow}>
                      <FontAwesome5 name="fire" size={14} color={isPastelTheme ? '#6b3fa0' : neonColor} style={{ width: 20 }} />
                      <Text style={[styles.helpFeatureText, { color: theme.textPrimary }]}>Current & longest streaks</Text>
                    </View>
                    <View style={styles.helpFeatureRow}>
                      <FontAwesome5 name="check-circle" size={14} color={isPastelTheme ? '#6b3fa0' : neonColor} style={{ width: 20 }} />
                      <Text style={[styles.helpFeatureText, { color: theme.textPrimary }]}>Completion rates</Text>
                    </View>
                    <View style={styles.helpFeatureRow}>
                      <FontAwesome5 name="clock" size={14} color={isPastelTheme ? '#6b3fa0' : neonColor} style={{ width: 20 }} />
                      <Text style={[styles.helpFeatureText, { color: theme.textPrimary }]}>When you're most productive</Text>
                    </View>
                    <View style={styles.helpFeatureRow}>
                      <FontAwesome5 name="map-marker-alt" size={14} color={isPastelTheme ? '#6b3fa0' : neonColor} style={{ width: 20 }} />
                      <Text style={[styles.helpFeatureText, { color: theme.textPrimary }]}>Where you complete routines</Text>
                    </View>
                  </View>
                )}

                {/* Promise Features */}
                {helpSlides[currentHelpSlide].showPromiseFeatures && (
                  <View style={styles.helpFeaturesList}>
                    <View style={styles.helpFeatureRow}>
                      <FontAwesome5 name="chart-pie" size={14} color={isPastelTheme ? '#6b3fa0' : neonColor} style={{ width: 20 }} />
                      <Text style={[styles.helpFeatureText, { color: theme.textPrimary }]}>Promise priority breakdown</Text>
                    </View>
                    <View style={styles.helpFeatureRow}>
                      <FontAwesome5 name="percentage" size={14} color={isPastelTheme ? '#6b3fa0' : neonColor} style={{ width: 20 }} />
                      <Text style={[styles.helpFeatureText, { color: theme.textPrimary }]}>Commitment rate tracking</Text>
                    </View>
                    <View style={styles.helpFeatureRow}>
                      <FontAwesome5 name="tags" size={14} color={isPastelTheme ? '#6b3fa0' : neonColor} style={{ width: 20 }} />
                      <Text style={[styles.helpFeatureText, { color: theme.textPrimary }]}>Category insights</Text>
                    </View>
                  </View>
                )}

                {/* ScreenTime Features */}
                {helpSlides[currentHelpSlide].showScreenTimeFeatures && (
                  <View style={styles.helpFeaturesList}>
                    <View style={styles.helpFeatureRow}>
                      <FontAwesome5 name="hourglass-half" size={14} color={isPastelTheme ? '#6b3fa0' : neonColor} style={{ width: 20 }} />
                      <Text style={[styles.helpFeatureText, { color: theme.textPrimary }]}>Total time blocked</Text>
                    </View>
                    <View style={styles.helpFeatureRow}>
                      <FontAwesome5 name="trophy" size={14} color={isPastelTheme ? '#6b3fa0' : neonColor} style={{ width: 20 }} />
                      <Text style={[styles.helpFeatureText, { color: theme.textPrimary }]}>Longest blocking streak</Text>
                    </View>
                    <View style={styles.helpFeatureRow}>
                      <FontAwesome5 name="calendar-alt" size={14} color={isPastelTheme ? '#6b3fa0' : neonColor} style={{ width: 20 }} />
                      <Text style={[styles.helpFeatureText, { color: theme.textPrimary }]}>Daily blocking history</Text>
                    </View>
                    <View style={styles.helpFeatureRow}>
                      <FontAwesome5 name="shield-alt" size={14} color={isPastelTheme ? '#6b3fa0' : neonColor} style={{ width: 20 }} />
                      <Text style={[styles.helpFeatureText, { color: theme.textPrimary }]}>App blocker game stats</Text>
                    </View>
                  </View>
                )}
              </ScrollView>

              {/* Navigation Buttons */}
              <View style={styles.helpSlideNavigation}>
                <TouchableOpacity
                  style={[
                    styles.helpSlideNavButton,
                    {
                      borderColor: currentHelpSlide > 0 ? (isPastelTheme ? '#6b3fa0' : neonColor) : theme.textSecondary + '40',
                      backgroundColor: theme.cardBg,
                      opacity: currentHelpSlide > 0 ? 1 : 0.3,
                    }
                  ]}
                  onPress={prevHelpSlide}
                  disabled={currentHelpSlide === 0}
                >
                  <FontAwesome5 
                    name="chevron-left" 
                    size={16} 
                    color={currentHelpSlide > 0 ? (isPastelTheme ? '#6b3fa0' : neonColor) : theme.textPrimary} 
                  />
                  <Text style={[
                    styles.helpSlideNavButtonText,
                    { color: currentHelpSlide > 0 ? (isPastelTheme ? '#6b3fa0' : neonColor) : theme.textPrimary }
                  ]}>
                    PREV
                  </Text>
                </TouchableOpacity>

                <Text style={[styles.helpSlideCounter, { color: isPastelTheme ? '#6b3fa0' : neonColor }]}>
                  {currentHelpSlide + 1} / {helpSlides.length}
                </Text>

                <TouchableOpacity
                  style={[
                    styles.helpSlideNavButton,
                    {
                      borderColor: currentHelpSlide < helpSlides.length - 1 ? (isPastelTheme ? '#6b3fa0' : neonColor) : theme.textSecondary + '40',
                      backgroundColor: theme.cardBg,
                      opacity: currentHelpSlide < helpSlides.length - 1 ? 1 : 0.3,
                    }
                  ]}
                  onPress={nextHelpSlide}
                  disabled={currentHelpSlide === helpSlides.length - 1}
                >
                  <Text style={[
                    styles.helpSlideNavButtonText,
                    { color: currentHelpSlide < helpSlides.length - 1 ? (isPastelTheme ? '#6b3fa0' : neonColor) : theme.textPrimary }
                  ]}>
                    NEXT
                  </Text>
                  <FontAwesome5 
                    name="chevron-right" 
                    size={16} 
                    color={currentHelpSlide < helpSlides.length - 1 ? (isPastelTheme ? '#6b3fa0' : neonColor) : theme.textPrimary} 
                  />
                </TouchableOpacity>
              </View>
            </Animated.View>
          </TouchableOpacity>
        </Modal>

        {/* Premium Upsell Popup */}
        <Modal
          visible={showPremiumPopup}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowPremiumPopup(false)}
        >
          <View style={styles.premiumPopupOverlay}>
            <View style={[styles.premiumPopupContainer, { borderColor: neonColor }]}>
              {/* Close button */}
              <TouchableOpacity
                style={styles.premiumCloseButton}
                onPress={() => setShowPremiumPopup(false)}
              >
                <FontAwesome5 name="times" size={20} color="#fff" />
              </TouchableOpacity>
              
              {/* Header */}
              <View style={styles.premiumPopupHeader}>
                <FontAwesome5 name="crown" size={32} color={neonColor} />
                <Text style={[styles.premiumPopupTitle, { color: neonColor }]}>
                  Premium Stats
                </Text>
              </View>
              
              {/* Early Adopter Badge */}
              <View style={styles.earlyAdopterBadge}>
                <Text style={styles.earlyAdopterText}>🚀 EARLY ADOPTER DISCOUNT - Prices will increase!</Text>
              </View>
              
              <Text style={styles.premiumPopupSubtitle}>
                Unlock Promise Stats and ScreenTime Stats with Premium!
              </Text>
              
              {/* Benefits list */}
              <View style={styles.premiumBenefitsList}>
                <View style={styles.premiumBenefitRow}>
                  <FontAwesome5 name="tasks" size={14} color={neonColor} style={{ width: 20 }} />
                  <Text style={styles.premiumBenefitText}>Full Promise Analytics</Text>
                </View>
                <View style={styles.premiumBenefitRow}>
                  <FontAwesome5 name="mobile-alt" size={14} color={neonColor} style={{ width: 20 }} />
                  <Text style={styles.premiumBenefitText}>Complete ScreenTime Stats</Text>
                </View>
                <View style={styles.premiumBenefitRow}>
                  <FontAwesome5 name="palette" size={14} color={neonColor} style={{ width: 20 }} />
                  <Text style={styles.premiumBenefitText}>All Premium Themes</Text>
                </View>
                <View style={styles.premiumBenefitRow}>
                  <FontAwesome5 name="star" size={14} color={neonColor} style={{ width: 20 }} />
                  <Text style={styles.premiumBenefitText}>Better Card Drop Rates</Text>
                </View>
                <View style={styles.premiumBenefitRow}>
                  <FontAwesome5 name="bolt" size={14} color={neonColor} style={{ width: 20 }} />
                  <Text style={styles.premiumBenefitText}>2x XP for All Activities</Text>
                </View>
              </View>
              
              {/* Pricing buttons */}
              <View style={styles.premiumPricingRow}>
                {/* Monthly Plan */}
                <TouchableOpacity
                  onPress={() => handlePremiumPurchase('monthly')}
                  style={[styles.premiumPricingCard, { 
                    borderColor: neonColor,
                    backgroundColor: isLightTheme ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.4)'
                  }]}
                  activeOpacity={0.85}
                  disabled={purchaseLoading}
                >
                  <FontAwesome5 name="calendar-alt" size={18} color={neonColor} />
                  <Text style={[styles.premiumPlanName, { color: neonColor }]}>MONTHLY</Text>
                  <Text style={[styles.premiumPlanPrice, { color: isLightTheme ? '#000' : '#fff' }]}>$7.99</Text>
                  <Text style={[styles.premiumPlanPeriod, { color: isLightTheme ? '#333' : '#888' }]}>per month</Text>
                  <View style={[styles.premiumBuyButton, { backgroundColor: neonColor }]}>
                    <Text style={styles.premiumBuyButtonText}>
                      {purchaseLoading ? '...' : 'SUBSCRIBE'}
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* Lifetime Plan */}
                <TouchableOpacity
                  onPress={() => handlePremiumPurchase('lifetime')}
                  style={[styles.premiumPricingCard, styles.premiumLifetimeCard, { 
                    borderColor: '#FFD700',
                    backgroundColor: isLightTheme ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.4)'
                  }]}
                  activeOpacity={0.85}
                  disabled={purchaseLoading}
                >
                  <View style={styles.premiumBestValueBadge}>
                    <Text style={styles.premiumBestValueText}>BEST VALUE</Text>
                  </View>
                  <FontAwesome5 name="infinity" size={18} color="#FFD700" />
                  <Text style={[styles.premiumPlanName, { color: '#FFD700' }]}>LIFETIME</Text>
                  <Text style={[styles.premiumPlanPrice, { color: isLightTheme ? '#000' : '#fff' }]}>$24.99</Text>
                  <Text style={[styles.premiumPlanPeriod, { color: isLightTheme ? '#333' : '#888' }]}>one-time</Text>
                  <View style={[styles.premiumBuyButton, { backgroundColor: '#FFD700' }]}>
                    <Text style={[styles.premiumBuyButtonText, { color: '#000' }]}>
                      {purchaseLoading ? '...' : 'BUY NOW'}
                    </Text>
                  </View>
                </TouchableOpacity>
              </View>
              
              <Text style={styles.premiumPaymentNote}>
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
                disabled={purchaseLoading}
              >
                <Text style={{ 
                  color: 'rgba(255, 255, 255, 0.6)', 
                  fontSize: 13, 
                  textDecorationLine: 'underline' 
                }}>
                  {purchaseLoading ? 'Restoring...' : 'Restore Purchases'}
                </Text>
              </TouchableOpacity>

              {/* Legal Links */}
              <View style={styles.legalLinksContainer}>
                <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.PRIVACY_POLICY)}>
                  <Text style={[styles.legalLink, { color: neonColor }]}>Privacy Policy</Text>
                </TouchableOpacity>
                <Text style={styles.legalSeparator}>|</Text>
                <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.TERMS_OF_USE)}>
                  <Text style={[styles.legalLink, { color: neonColor }]}>Terms of Use</Text>
                </TouchableOpacity>
                <Text style={styles.legalSeparator}>|</Text>
                <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.EULA)}>
                  <Text style={[styles.legalLink, { color: neonColor }]}>EULA</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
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
  headerTitle: {
    fontSize: 24,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  header: {
    padding: 16,
    paddingTop: 16,
    alignItems: 'center',
    zIndex: 1000,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 16,
  },
  backButton: {
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(51, 51, 51, 0.5)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#555',
  },
  backButtonPlaceholder: {
    width: 40,
  },
  dropdown: {
    width: SCREEN_WIDTH - 32,
    maxWidth: 400,
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    backgroundColor: '#000',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  dropdownContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dropdownText: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    color: '#ffffff',
  },
  dropdownMenu: {
    position: 'absolute',
    top: 70,
    width: SCREEN_WIDTH - 32,
    maxWidth: 400,
    backgroundColor: '#000',
    borderRadius: 12,
    borderWidth: 2,
    overflow: 'hidden',
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  dropdownOption: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  dropdownOptionContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dropdownOptionText: {
    fontSize: 13,
    fontFamily: FONT.REGULAR,
    letterSpacing: 0.5,
    color: 'rgba(255, 255, 255, 0.9)',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 40,
  },
  fullStatContainer: {
    flex: 1,
    minHeight: SCREEN_HEIGHT * 0.7,
  },
  statTitle: {
    fontSize: 24,
    fontFamily: FONT.BLACK,
    marginBottom: 24,
    textAlign: 'center',
    letterSpacing: 2,
    color: '#ffffff',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    color: '#ffffff',
  },
  userRankCard: {
    marginBottom: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  userRankInfo: {
    alignItems: 'center',
  },
  userRankLabel: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    marginBottom: 4,
    color: 'rgba(255, 255, 255, 0.7)',
    lineHeight: 14,
  },
  userRankNumber: {
    fontSize: 24,
    fontFamily: FONT.BLACK,
    color: '#ffffff',
    lineHeight: 28,
  },
  flatListContent: {
    paddingBottom: 80,
  },
  leaderboardCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    minHeight: 72, // Fixed height for consistency
  },
  rankingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rankingBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  rankingBadgeText: {
    fontSize: 20,
    fontFamily: FONT.BOLD,
    color: '#ffffff',
  },
  rankingUsername: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
    color: '#ffffff',
  },
  rankingRight: {},
  rankingStat: {
    fontSize: 18,
    fontFamily: FONT.BOLD,
    color: '#ffffff',
  },
  loadingMoreContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  loadingMoreText: {
    marginLeft: 8,
    fontSize: 12,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  endOfListContainer: {
    padding: 16,
    alignItems: 'center',
  },
  endOfListText: {
    fontSize: 12,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.5)',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: FONT.REGULAR,
    textAlign: 'center',
    color: 'rgba(255, 255, 255, 0.7)',
  },
  statsContainer: {
    paddingHorizontal: 8,
  },
  insightCard: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  insightCardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    paddingBottom: 8,
    minHeight: 24,
  },
  insightCardTitle: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    color: '#ffffff',
    lineHeight: 16,
  },
  streaksContainer: {
    paddingHorizontal: 8,
  },
  streakMainCard: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  streakMainTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    minHeight: 24,
  },
  streakMainTitle: {
    fontSize: 14,
    fontFamily: FONT.BLACK,
    letterSpacing: 1.5,
    color: '#ffffff',
    lineHeight: 18,
  },
  streakMainStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  streakStatBox: {
    alignItems: 'center',
    position: 'relative',
    width: 120,
  },
  streakBigNumber: {
    fontSize: 48,
    fontFamily: FONT.BLACK,
  },
  streakStatLabel: {
    fontSize: 11,
    fontFamily: FONT.BOLD,
    marginTop: 4,
    letterSpacing: 1,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  streakDivider: {
    width: 1,
    height: '80%',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  streakFireEmoji: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
  streakTrophyEmoji: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
  categoryStreakItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderLeftWidth: 4,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  categoryStreakLeft: {
    flex: 1,
  },
  categoryStreakName: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  categoryStreakRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryStreakStat: {
    alignItems: 'center',
    minWidth: 40,
  },
  categoryStreakNumber: {
    fontSize: 18,
    fontFamily: FONT.BOLD,
  },
  categoryStreakLabel: {
    fontSize: 10,
    fontFamily: FONT.REGULAR,
    textTransform: 'uppercase',
    color: 'rgba(255, 255, 255, 0.6)',
  },
  categoryStreakDivider: {
    fontSize: 16,
    fontFamily: FONT.REGULAR,
    marginHorizontal: 8,
    color: 'rgba(255, 255, 255, 0.3)',
  },
  statSummary: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  comparisonCard: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    marginTop: 12,
  },
  comparisonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    minHeight: 24,
  },
  comparisonTitle: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginLeft: 8,
    lineHeight: 16,
  },
  tripleBarContainer: {
    height: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 8,
    overflow: 'hidden',
    flexDirection: 'row',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  tripleBarSection: {
    height: '100%',
  },
  statsBreakdown: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  statBreakdownItem: {
    alignItems: 'center',
    flex: 1,
  },
  statBreakdownDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginBottom: 6,
  },
  statBreakdownLabel: {
    fontSize: 10,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.7)',
    marginBottom: 4,
    letterSpacing: 0.3,
  },
  statBreakdownValue: {
    fontSize: 13,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  // Notification styles
  headerRightButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
    gap: 12,
  },
  headerIconButton: {
    padding: 4,
  },
  notificationContainer: {
    marginHorizontal: 20,
    marginBottom: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
  },
  notificationContainerTitle: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
    textAlign: 'center',
    marginBottom: 16,
  },
  notificationToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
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
  },
  notificationToggleDesc: {
    fontSize: 11,
    color: '#888',
    lineHeight: 16,
  },
  // Help Modal Slideshow Styles
  helpOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  helpPopup: {
    width: '90%',
    maxWidth: 400,
    maxHeight: '80%',
    padding: 18,
    borderRadius: 20,
    borderWidth: 2,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  helpCloseButton: {
    position: 'absolute',
    top: -18,
    right: -10,
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#000',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  helpSlideProgressContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  helpSlideProgressDot: {
    height: 8,
    borderRadius: 4,
  },
  helpSlideScrollContainer: {
    flexGrow: 1,
    marginBottom: 15,
  },
  helpSlideContainer: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  helpSlideIconContainer: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 3,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  helpTitleBubble: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 15,
    marginBottom: 10,
    borderWidth: 2,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 10,
  },
  helpDescriptionBubble: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 15,
    borderWidth: 2,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 10,
    maxWidth: 340,
  },
  helpSlideTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  helpSlideContent: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  helpHighlightedText: {
    fontWeight: '600',
  },
  helpSlideNavigation: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  helpSlideNavButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 2,
    gap: 6,
    minWidth: 80,
    justifyContent: 'center',
  },
  helpSlideNavButtonText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  helpSlideCounter: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 1,
  },
  helpFeaturesList: {
    marginTop: 8,
    gap: 5,
    width: '100%',
    paddingHorizontal: 10,
  },
  helpFeatureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  helpFeatureText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  // Time Picker Styles
  timePickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    marginBottom: 8,
  },
  timePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
  timePickerText: {
    fontSize: 13,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  timePickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'flex-end',
  },
  timePickerModal: {
    width: '100%',
    padding: 16,
    paddingBottom: 40,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 2,
    borderBottomWidth: 0,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  timePickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    paddingBottom: 12,
    marginBottom: 8,
  },
  timePickerModalTitle: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
  },
  timePickerDoneButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  timePickerDoneText: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    color: '#000',
    letterSpacing: 1,
  },
  iosTimePicker: {
    height: 200,
    width: '100%',
  },
  // Premium Popup Styles - Matching CardSelectionModal transparent style
  premiumPopupOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  premiumPopupContainer: {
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
  premiumCloseButton: {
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
  premiumPopupHeader: {
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 8,
  },
  premiumPopupTitle: {
    fontSize: 22,
    fontFamily: FONT.BOLD,
    marginTop: 12,
    textAlign: 'center',
    letterSpacing: 1,
  },
  earlyAdopterBadge: {
    backgroundColor: '#FFD700',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 16,
    marginVertical: 12,
    alignSelf: 'center',
  },
  earlyAdopterText: {
    color: '#000',
    fontSize: 11,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  premiumPopupSubtitle: {
    color: '#aaa',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
  },
  premiumBenefitsList: {
    marginBottom: 20,
  },
  premiumBenefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    paddingLeft: 8,
  },
  premiumBenefitText: {
    color: '#fff',
    fontSize: 14,
    marginLeft: 12,
  },
  premiumPricingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  premiumPricingCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
  },
  premiumLifetimeCard: {
    position: 'relative',
  },
  premiumBestValueBadge: {
    position: 'absolute',
    top: -10,
    backgroundColor: '#FFD700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  premiumBestValueText: {
    color: '#000',
    fontSize: 9,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  premiumPlanName: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    marginTop: 8,
    letterSpacing: 1,
  },
  premiumPlanPrice: {
    color: '#fff',
    fontSize: 22,
    fontFamily: FONT.BOLD,
    marginTop: 4,
  },
  premiumPlanPeriod: {
    color: '#888',
    fontSize: 11,
    marginTop: 2,
  },
  premiumBuyButton: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
  },
  premiumBuyButtonText: {
    color: '#000',
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  premiumPaymentNote: {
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
    flexWrap: 'wrap',
  },
  legalLink: {
    fontSize: 11,
    textDecorationLine: 'underline',
  },
  legalSeparator: {
    color: '#666',
    fontSize: 11,
    marginHorizontal: 8,
  },
});