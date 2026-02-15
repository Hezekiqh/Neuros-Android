import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, Modal, FlatList, Switch, Animated, Dimensions, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useBackground } from '../../BackgroundContext';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { useScreenTime } from './ScreenTimeContext';
import { useUser } from '../../UserContext';
import { supabase } from '../../Superbase/supabaseClient';
import { Ionicons } from '@expo/vector-icons';
import { FontAwesome5 } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import CustomAlert from '../../CustomAlert';
// Native IAP for in-app purchases
import { purchaseProduct, PRODUCT_IDS, getPurchaseErrorMessage, getProductDisplayName, debugIAPStatus, initializeIAP } from '../../../utils/nativeIAP';
import BlockingStatsWidget from './BlockingStatsWidget';
import FlameUnlockModal from './FlameUnlockModal';
import * as Haptics from '../../../utils/haptics';

// ✅ Temporary Unblock Timer Component
const TempUnblockTimer = ({ endTime, durationMinutes, formatTime, accentColor }) => {
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  
  useEffect(() => {
    const calculateRemaining = () => {
      const now = Date.now();
      const end = new Date(endTime).getTime();
      const remaining = Math.max(0, Math.floor((end - now) / 1000));
      setRemainingSeconds(remaining);
    };
    
    calculateRemaining();
    const interval = setInterval(calculateRemaining, 1000);
    return () => clearInterval(interval);
  }, [endTime]);
  
  if (remainingSeconds <= 0) return null;
  
  const totalSeconds = durationMinutes * 60;
  const progressPercentage = (remainingSeconds / totalSeconds) * 100;
  
  return (
    <View style={{
      backgroundColor: '#ff9800' + '20',
      borderRadius: 12,
      padding: 16,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: '#ff9800' + '40',
    }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
        <Ionicons name="timer-outline" size={20} color="#ff9800" style={{ marginRight: 8 }} />
        <Text style={{ color: '#ff9800', fontSize: 14, fontWeight: '700' }}>
          APPS UNBLOCKED
        </Text>
      </View>
      
      <Text style={{ 
        color: '#ff9800', 
        fontSize: 32, 
        fontWeight: '900',
        fontFamily: 'Orbitron_900Black',
        textAlign: 'center',
        marginVertical: 8,
      }}>
        {formatTime(remainingSeconds)}
      </Text>
      
      <Text style={{ color: '#ff9800' + 'AA', fontSize: 11, textAlign: 'center', marginBottom: 12 }}>
        Apps will be blocked again when timer ends
      </Text>
      
      {/* Progress Bar */}
      <View style={{
        height: 6,
        backgroundColor: 'rgba(0, 0, 0, 0.3)',
        borderRadius: 3,
        overflow: 'hidden',
      }}>
        <View style={{
          height: '100%',
          backgroundColor: '#ff9800',
          width: `${progressPercentage}%`,
          borderRadius: 3,
        }} />
      </View>
    </View>
  );
};

export default function ScreenTimeScreen() {
  const navigation = useNavigation(); // Get navigation object
  const { currentBackground, theme } = useBackground();
  const { profile } = useUser();
  const {
    bankedMinutes,
    bankedCash,
    totalSpent,
    routinePunches,
    actionPunches,
    isSessionActive,
    sessionRemainingSeconds,
    todayStats,
    blockedApps,
    isBlockingActive,
    blockingPaused,
    pauseEndTime,
    showBlocker,
    currentBlockedApp,
    // ✅ SUPER SIMPLE: Just the two counters
    blockerTimerSeconds,
    unblockedSessionSeconds,
    // ✅ NEW: Database-backed blocking stats (timestamp-based, works in background!)
    todayBlockingStats: contextBlockingStats,
    // ✅ Focus time tracking
    focusTimeSeconds,
    // ✅ Current block window (this is what gets saved to leaderboard)
    currentBlockWindowSeconds,
    // ✅ Temporary unblock state
    tempUnblockEndTime,
    tempUnblockDurationMinutes,
    // ✅ Notification settings
    notificationSettings,
    updateNotificationSettings,
    formatBlockerTime,
    startSession,
    endSession,
    extendSession,
    getSessionTimeRemaining,
    selectAppsToBlock,
    toggleBlocking,
    toggleBlockingWithTimer,
    pauseBlocking,
    dismissBlocker,
    resetVicePunches,
    spendCash,
  } = useScreenTime();

  const [minutesToUnlock, setMinutesToUnlock] = useState('5');
  const [unblockContainerExpanded, setUnblockContainerExpanded] = useState(false);
  const [view, setView] = useState('main');
  const [screenTimeGoal, setScreenTimeGoal] = useState(120); // Daily goal in minutes
  const [routineCount, setRoutineCount] = useState(0);
  const [routineReward, setRoutineReward] = useState(30);
  const [actionReward, setActionReward] = useState(10);
  
  // NEW: Restructured game mode system
  // Screen Time is always active (base mode)
  // Money and Vice are optional bonus modes that can be toggled independently
  const [appBlockingEnabled, setAppBlockingEnabled] = useState(true);
  const [moneyModeEnabled, setMoneyModeEnabled] = useState(false);
  const [viceModeEnabled, setViceModeEnabled] = useState(false);
  
  // TEMPORARY: UI display mode (for old UI compatibility)
  // This tracks which mode is "displayed" in the UI, but doesn't affect reward logic
  const [gameMode, setGameMode] = useState('screentime');
  const [savedGameMode, setSavedGameMode] = useState('screentime');
  
  // Bonus Game Mode (Premium Feature) - Multi-mode selection
  const [bonusGameMode, setBonusGameMode] = useState(false); // Premium feature toggle
  const [selectedGameModes, setSelectedGameModes] = useState(['screentime']); // Array of active modes
  
  // NEW: Toggle functions for bonus modes
  const handleToggleBonusMode = async (mode) => {
    try {
      if (mode === 'money') {
        const newValue = !moneyModeEnabled;
        setMoneyModeEnabled(newValue);
        await AsyncStorage.setItem('moneyModeEnabled', newValue.toString());
      } else if (mode === 'vice') {
        const newValue = !viceModeEnabled;
        setViceModeEnabled(newValue);
        await AsyncStorage.setItem('viceModeEnabled', newValue.toString());
      }
    } catch (e) {
      console.error("❌ Failed to toggle bonus mode.", e);
      setAlertConfig({
        title: 'Error',
        message: 'Failed to toggle bonus mode. Please try again.',
        buttons: [{ text: 'OK', onPress: () => setAlertVisible(false) }]
      });
      setAlertVisible(true);
    }
  };

  const handleToggleAppBlocking = async (value) => {
    try {
      setAppBlockingEnabled(value);
      await AsyncStorage.setItem('appBlockingEnabled', value.toString());
    } catch (e) {
      console.error("❌ Failed to toggle app blocking.", e);
      setAlertConfig({
        title: 'Error',
        message: 'Failed to toggle app blocking. Please try again.',
        buttons: [{ text: 'OK', onPress: () => setAlertVisible(false) }]
      });
      setAlertVisible(true);
    }
  };

  // LEGACY: Keep handleSaveGameMode for premium bonus game mode feature
  const handleSaveGameMode = async (mode) => {
    try {
      if (bonusGameMode) {
        // Multi-mode: toggle the mode in/out of selectedGameModes
        // Screen Time is ALWAYS included (cannot be deselected)
        if (mode === 'screentime') {
          // Screen Time cannot be deselected in bonus mode
          setAlertConfig({
            title: '⏱️ Screen Time Required',
            message: 'Screen Time is always active for app blocker functionality and increased focus on routines. You can add Money or Vice modes as bonus rewards!',
            buttons: [{ text: 'Got it!', onPress: () => setAlertVisible(false) }]
          });
          setAlertVisible(true);
          return;
        }
        
        const newModes = selectedGameModes.includes(mode)
          ? selectedGameModes.filter(m => m !== mode)
          : [...selectedGameModes, mode];
        
        // Always ensure screentime is included
        const modesWithScreenTime = newModes.includes('screentime') ? newModes : ['screentime', ...newModes];
        
        setSelectedGameModes(modesWithScreenTime);
        await AsyncStorage.setItem('selectedGameModes', JSON.stringify(modesWithScreenTime));
      } else {
        // Single mode: Update UI display mode
        setGameMode(mode);
        setSavedGameMode(mode);
        
        // Also sync the bonus toggles based on selected mode
        // Turn OFF all bonus modes first
        setMoneyModeEnabled(false);
        setViceModeEnabled(false);
        await AsyncStorage.setItem('moneyModeEnabled', 'false');
        await AsyncStorage.setItem('viceModeEnabled', 'false');
        
        // Then turn ON the selected bonus mode (if not screentime)
        if (mode === 'money') {
          setMoneyModeEnabled(true);
          await AsyncStorage.setItem('moneyModeEnabled', 'true');
        } else if (mode === 'vice') {
          setViceModeEnabled(true);
          await AsyncStorage.setItem('viceModeEnabled', 'true');
        }
        // Screen time is always active, no toggle needed
        
        
        // Collapse the game mode options window when a new mode is selected
        setGameModeExpanded(false);
      }
    } catch (e) {
      console.error("❌ Failed to save game mode.", e);
      setAlertConfig({
        title: 'Error',
        message: 'Failed to save game mode. Please try again.',
        buttons: [{ text: 'OK', onPress: () => setAlertVisible(false) }]
      });
      setAlertVisible(true);
    }
  };

  const [routineMoneyValue, setRoutineMoneyValue] = useState(5); // Default $5
  const [actionMoneyValue, setActionMoneyValue] = useState(1); // Default $1
  const [amountToSpend, setAmountToSpend] = useState('');
  
  // Vice mode state - local UI settings only (punches come from context)
  const [viceName, setViceName] = useState(''); // What the vice is (e.g., "watch a movie", "play video games")
  const [routinesRequired, setRoutinesRequired] = useState(5); // Routines needed for redemption
  const [actionsRequired, setActionsRequired] = useState(10); // Actions needed for redemption
  
  // Collapsible section states - all start closed for clean appearance
  const [unlockExpanded, setUnlockExpanded] = useState(false);
  const [blockingExpanded, setBlockingExpanded] = useState(false);
  const [rulesExpanded, setRulesExpanded] = useState(false);
  const [infoExpanded, setInfoExpanded] = useState(false);
  const [gameModeExpanded, setGameModeExpanded] = useState(false);
  const [moneyEarningsExpanded, setMoneyEarningsExpanded] = useState(false); // Today's Earnings section for money mode
  const [moneyValuesExpanded, setMoneyValuesExpanded] = useState(false); // Set Your Values section for money mode
  const [showCongratsScreen, setShowCongratsScreen] = useState(false); // Congratulations screen state
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertConfig, setAlertConfig] = useState({ title: '', message: '', buttons: [] });
  
  // Flame Unlock Modal state
  const [showFlameUnlock, setShowFlameUnlock] = useState(false);
  
  // Stats for FlameUnlockModal random stat feature
  const [cardVaultRank, setCardVaultRank] = useState(null);
  const [overallRoutineConsistency, setOverallRoutineConsistency] = useState(null);
  
  // Tutorial slideshow state
  const [showTutorial, setShowTutorial] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);

  // App Block Goal - percentage goal for blocked time (daily only)
  const [blockGoalPercentage, setBlockGoalPercentage] = useState(70); // Default 70%
  const [showBlockGoalEditor, setShowBlockGoalEditor] = useState(false);

  // Notification settings state
  const [showNotificationSettings, setShowNotificationSettings] = useState(false);
  const [recordBreakerEnabled, setRecordBreakerEnabled] = useState(true);
  const [goalReachedEnabled, setGoalReachedEnabled] = useState(true);
  const [breatheRemindersEnabled, setBreatheRemindersEnabled] = useState(false);

  // Top Block Windows state
  const [topBlockWindowsExpanded, setTopBlockWindowsExpanded] = useState(false);
  const [topBlockWindows, setTopBlockWindows] = useState([]);
  const [loadingTopBlockWindows, setLoadingTopBlockWindows] = useState(false);

  // Top Block Windows All Time state
  const [topBlockWindowsAllTimeExpanded, setTopBlockWindowsAllTimeExpanded] = useState(false);
  const [topBlockWindowsAllTime, setTopBlockWindowsAllTime] = useState([]);
  const [loadingTopBlockWindowsAllTime, setLoadingTopBlockWindowsAllTime] = useState(false);
  
  // Blocking stats reset - free users get one reset only
  const [hasUsedFreeBlockingReset, setHasUsedFreeBlockingReset] = useState(false);

  // Help modal state
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [currentHelpSlide, setCurrentHelpSlide] = useState(0);

  // Animation refs for help popup
  const helpPopupOpacity = useRef(new Animated.Value(0)).current;
  const helpPopupScale = useRef(new Animated.Value(0.5)).current;
  const helpPopupY = useRef(new Animated.Value(20)).current;

  // Pulsating animation for current timer in leaderboard
  const leaderboardPulseAnim = useRef(new Animated.Value(0)).current;

  // Detect Pastel Dreams theme
  const isPastelTheme = currentBackground?.id === 'pastel';
  const isMinimalWhite = currentBackground?.id === 'minimalWhite';
  const isLightTheme = isPastelTheme || isMinimalWhite;

  // Help Modal Slides
  const helpSlides = [
    {
      icon: 'shield-checkmark',
      title: 'Screen Time Steals',
      content: 'Screen time can sneakily steal away your time without you even noticing.',
      highlight: 'Stay aware and in control!',
    },
    {
      icon: 'lock-closed',
      title: 'Always Block',
      content: 'Keep this app blocker on and complete your routines to earn access to your favorite apps.',
      highlight: 'Check your DMs or swipe on dating apps as a reward!',
    },
    {
      icon: 'stats-chart',
      title: 'Track Your Progress',
      content: 'Your App Block windows are tracked in the Stats Page.',
      highlight: 'See how much time you\'ve reclaimed!',
      showFeatures: true,
    },
    {
      icon: 'game-controller',
      title: 'It\'s a Game',
      content: 'Whether your goal is 5 minutes without checking your phone or an hour of focus...',
      highlight: 'This is a game to support whatever goals you have away from your phone.',
    },
  ];

  // Help modal handlers
  const handleHelpPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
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

  // Animation refs for floating arrow
  const arrowFloatAnim = useRef(new Animated.Value(0)).current;
  const arrowRotateAnim = useRef(new Animated.Value(0)).current;
  
  // ScrollView ref for scroll to top
  const scrollViewRef = useRef(null);

  const timeRemaining = getSessionTimeRemaining();

  // Floating arrow animation - pulsing up and down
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
  }, []);

  // Gentle rotation pulse for the arrow
  useEffect(() => {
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

  // Pulsating animation for live timer in leaderboard
  useEffect(() => {
    // Only run when blocking is active and timer is counting
    const isCurrentlyBlocking = isBlockingActive && !isSessionActive && !blockingPaused;
    if (isCurrentlyBlocking && blockerTimerSeconds > 0) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(leaderboardPulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: false,
          }),
          Animated.timing(leaderboardPulseAnim, {
            toValue: 0,
            duration: 1000,
            useNativeDriver: false,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      leaderboardPulseAnim.setValue(0);
    }
  }, [isBlockingActive, isSessionActive, blockingPaused, contextBlockingStats?.blockedSeconds > 0]);

  // ✅ SIMPLIFIED: Use only dbBlockingStats from context (timestamp-based, reliable)
  const blockingStats = useMemo(() => {
    const blockedSeconds = contextBlockingStats?.blockedSeconds || 0;
    const unblockedSeconds = contextBlockingStats?.unblockedSeconds || 0;
    const totalSeconds = contextBlockingStats?.totalSeconds || 0;
    
    // Get percentages from context (already calculated correctly)
    let blockedPercentage = contextBlockingStats?.blockedPercentage || 0;
    let unblockedPercentage = contextBlockingStats?.unblockedPercentage || 0;
    
    // ✅ FIX: If totalSeconds is 0 and blocking is active, show 100% blocked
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
  }, [contextBlockingStats, isBlockingActive]);

  // Simple alias for backwards compatibility
  const currentStats = blockingStats;
  // ✅ Use DB-backed stats directly (no fallback needed - it's the single source of truth)
  const todayBlockingStats = blockingStats;

  // Random stat for FlameUnlockModal - changes each time modal opens
  const [flameUnlockStat, setFlameUnlockStat] = useState(null);

  // Generate a random stat sentence when showing the flame unlock modal
  const generateRandomStat = () => {
    const availableStats = [];
    
    const todayBlocked = todayBlockingStats?.blockedSeconds || 0;
    const todayUnblocked = todayBlockingStats?.unblockedSeconds || 0;
    const totalSeconds = todayBlocked + todayUnblocked;
    const focusPercent = totalSeconds > 60 ? Math.round((todayBlocked / totalSeconds) * 100) : 0;
    
    // 1. "You've stayed focused for X today. Keep it up!"
    if (todayBlocked > 60) {
      availableStats.push({
        message: `You've stayed focused for ${formatBlockerTime(todayBlocked)} today. Keep it up!`
      });
    }
    
    // 2. "You've only been distracted for X today. Impressive focus!"
    if (todayUnblocked > 0 && todayUnblocked < 1800) { // Less than 30 min unblocked
      availableStats.push({
        message: `You've only been distracted for ${formatBlockerTime(todayUnblocked)} today. Impressive focus!`
      });
    }
    
    // 3. "Your current focus streak is X. Can you beat your record?"
    if (currentBlockWindowSeconds > 300) { // More than 5 min
      availableStats.push({
        message: `Your current focus streak is ${formatBlockerTime(currentBlockWindowSeconds)}. Can you beat your record?`
      });
    }
    
    // 4. "You're X% focused today. That's elite discipline!"
    if (focusPercent >= 70) {
      availableStats.push({
        message: `You're ${focusPercent}% focused today. That's elite discipline!`
      });
    }
    
    // 6. "Your best focus window today was X. You're on fire!"
    if (topBlockWindows?.length > 0 && topBlockWindows[0]?.durationSeconds > 300) {
      availableStats.push({
        message: `Your best focus window today was ${formatBlockerTime(topBlockWindows[0].durationSeconds)}. You're on fire!`
      });
    }
    
    // 7. "Your all-time best day was X of blocked time. Legend status!"
    if (topBlockWindowsAllTime?.length > 0 && topBlockWindowsAllTime[0]?.durationSeconds > 0) {
      availableStats.push({
        message: `Your all-time best day was ${formatBlockerTime(topBlockWindowsAllTime[0].durationSeconds)} of blocked time. Legend status!`
      });
    }
    
    // 8. "You're ranked #X on the Global Card Vault Leaderboard!"
    if (cardVaultRank && cardVaultRank > 0) {
      availableStats.push({
        message: `You're ranked #${cardVaultRank} on the Global Card Vault Leaderboard!`
      });
    }
    
    // 10. "You're #X globally. Complete more routines to climb higher!"
    if (cardVaultRank && cardVaultRank > 10) {
      availableStats.push({
        message: `You're #${cardVaultRank} globally. Complete more routines to climb higher!`
      });
    }
    
    // 11. "You're X% consistent with your routines. Last week you were Y%!" (placeholder for last week)
    if (overallRoutineConsistency && overallRoutineConsistency > 0) {
      availableStats.push({
        message: `You're ${overallRoutineConsistency}% consistent with your routines. Keep building that streak!`
      });
    }
    
    // 12. "Your routine consistency is X%. You're crushing it!"
    if (overallRoutineConsistency && overallRoutineConsistency >= 80) {
      availableStats.push({
        message: `Your routine consistency is ${overallRoutineConsistency}%. You're crushing it!`
      });
    }
    
    // 13. "You've completed X routines today. Unstoppable!"
    if (routinePunches >= 3) {
      availableStats.push({
        message: `You've completed ${routinePunches} routines today. Unstoppable!`
      });
    }
    
    // 14. "You've knocked out X objectives today. Every one counts!"
    if (actionPunches >= 2) {
      availableStats.push({
        message: `You've knocked out ${actionPunches} objectives today. Every one counts!`
      });
    }
    
    // 15. "You've banked X of screen time. Spend it wisely!"
    if (bankedMinutes >= 15) {
      availableStats.push({
        message: `You've banked ${bankedMinutes} minutes of screen time. Spend it wisely!`
      });
    }
    
    // 16. "You've earned X of guilt-free phone time this week!" (using banked as proxy)
    if (bankedMinutes >= 60) {
      const hours = Math.floor(bankedMinutes / 60);
      const mins = bankedMinutes % 60;
      const timeStr = hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
      availableStats.push({
        message: `You've earned ${timeStr} of guilt-free phone time. Nice work!`
      });
    }
    
    // 17. "Last time you unblocked, you stayed off for only X. Can you do better?"
    if (todayUnblocked > 0 && todayUnblocked < 600) { // Less than 10 min
      availableStats.push({
        message: `Last time you unblocked, you used only ${formatBlockerTime(todayUnblocked)}. Can you stay disciplined again?`
      });
    }

    // If no stats available, provide a default motivational message
    if (availableStats.length === 0) {
      return {
        message: "Every moment of focus builds a better you. Stay strong!"
      };
    }

    // Pick a random stat
    const randomIndex = Math.floor(Math.random() * availableStats.length);
    return availableStats[randomIndex];
  };

  const handleSelectApps = async () => {
    try {
      const result = await selectAppsToBlock();
      
      if (!result.success && !result.cancelled) {
        // Only show alert on error, not on success
        setAlertConfig({
          visible: true,
          title: 'Selection Error',
          message: result.error || 'Failed to select apps',
          icon: 'warning',
          iconColor: '#ff4444',
          buttons: [
            {
              text: 'TRY AGAIN',
              style: 'default',
              onPress: () => {
                setAlertConfig({ ...alertConfig, visible: false });
                setTimeout(handleSelectApps, 300);
              }
            },
            {
              text: 'CANCEL',
              style: 'cancel',
              onPress: () => setAlertConfig({ ...alertConfig, visible: false })
            }
          ]
        });
      }
      // Success or cancelled - no popup needed
    } catch (error) {
      console.error('App selection error:', error);
      setAlertConfig({
        visible: true,
        title: 'Error',
        message: 'Failed to open app selector. Please try again.',
        icon: 'close-circle',
        iconColor: '#ff4444',
        buttons: [
          {
            text: 'OK',
            style: 'cancel',
            onPress: () => setAlertConfig({ ...alertConfig, visible: false })
          }
        ]
      });
    }
  };

  const handleStartSession = async () => {
    const minutes = parseInt(minutesToUnlock);
    if (isNaN(minutes) || minutes <= 0) {
      Alert.alert('Invalid Input', 'Please enter a valid number of minutes');
      return;
    }

    // Enforce 5 minute minimum
    if (minutes < 5) {
      Alert.alert(
        '⏱️ 5 Minute Minimum',
        'Sessions must be at least 5 minutes to discourage pointless app checks and maximize routine progress.\n\nUse your dopamine cravings as motivation to complete more routines!'
      );
      return;
    }

    // Turn off app blocking when starting a session
    if (isBlockingActive) {
      await toggleBlocking(false);
    }

    // Directly start the session without showing win screen animation
    const result = await startSession(minutes);
    if (result.success) {
      setMinutesToUnlock('5'); // Reset to default
    } else {
      Alert.alert('Error', result.error || 'Failed to start session');
    }
  };

  const handleExtendSession = () => {
    Alert.prompt(
      'Extend Session',
      'How many minutes would you like to add?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Add',
          onPress: async (value) => {
            const minutes = parseInt(value);
            if (isNaN(minutes) || minutes <= 0) {
              Alert.alert('Invalid Input', 'Please enter a valid number');
              return;
            }

            const result = await extendSession(minutes);
            if (result.success) {
              Alert.alert('Session Extended!', `Added ${minutes} more minutes to your session.`);
            } else {
              Alert.alert('Error', result.error);
            }
          }
        }
      ],
      'plain-text',
      '5'
    );
  };

  const handleEndSession = () => {
    Alert.alert(
      'End Session?',
      'Are you sure you want to end your screen time session early?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'End Session',
          style: 'destructive',
          onPress: async () => {
            await endSession();
            setView('main');
            Alert.alert('Session Ended', 'Your screen time session has been ended.');
          }
        }
      ]
    );
  };

  // Auto-switch to active view when session starts
  useEffect(() => {
    if (isSessionActive && view === 'main') {
      setView('active');
    }
  }, [isSessionActive]);

  // Load bonus game mode settings
  useEffect(() => {
    const loadBonusSettings = async () => {
      try {
        const bonusModeEnabled = await AsyncStorage.getItem('bonusGameMode');
        const savedModes = await AsyncStorage.getItem('selectedGameModes');
        
        if (bonusModeEnabled === 'true') {
          setBonusGameMode(true);
        }
        
        if (savedModes) {
          setSelectedGameModes(JSON.parse(savedModes));
        }
      } catch (error) {
        console.error('Error loading bonus settings:', error);
      }
    };
    loadBonusSettings();
  }, []);

  // NEW: Migration logic - Convert old game mode system to new bonus toggle system
  useEffect(() => {
    const migrateToNewGameModeSystem = async () => {
      try {
        const migrationComplete = await AsyncStorage.getItem('gameModesMigrated');
        if (migrationComplete === 'true') {
          
          // Load existing settings
          const appBlocking = await AsyncStorage.getItem('appBlockingEnabled') === 'true';
          const moneyMode = await AsyncStorage.getItem('moneyModeEnabled') === 'true';
          const viceMode = await AsyncStorage.getItem('viceModeEnabled') === 'true';
          
          setAppBlockingEnabled(appBlocking);
          setMoneyModeEnabled(moneyMode);
          setViceModeEnabled(viceMode);
          
          // Always default to screentime mode for UI display
          setGameMode('screentime');
          setSavedGameMode('screentime');
          
          return;
        }

        
        // Get old game mode
        const oldGameMode = await AsyncStorage.getItem('savedGameMode') || 
                            await AsyncStorage.getItem('gameMode');
        
        
        // Set defaults - everyone gets screen time + app blocking
        await AsyncStorage.setItem('appBlockingEnabled', 'true');
        setAppBlockingEnabled(true);
        
        // Migrate old mode to bonus toggle
        if (oldGameMode === 'money') {
          await AsyncStorage.setItem('moneyModeEnabled', 'true');
          setMoneyModeEnabled(true);
          await AsyncStorage.setItem('viceModeEnabled', 'false');
          setViceModeEnabled(false);
        } else if (oldGameMode === 'vice') {
          await AsyncStorage.setItem('viceModeEnabled', 'true');
          setViceModeEnabled(true);
          await AsyncStorage.setItem('moneyModeEnabled', 'false');
          setMoneyModeEnabled(false);
        } else {
          // Was in screen time mode or no mode set - disable bonuses
          await AsyncStorage.setItem('moneyModeEnabled', 'false');
          await AsyncStorage.setItem('viceModeEnabled', 'false');
          setMoneyModeEnabled(false);
          setViceModeEnabled(false);
        }
        
        // Always default to screentime mode for UI display
        setGameMode('screentime');
        setSavedGameMode('screentime');
        
        // Clean up old keys
        await AsyncStorage.removeItem('savedGameMode');
        await AsyncStorage.removeItem('gameMode');
        
        // Mark migration complete
        await AsyncStorage.setItem('gameModesMigrated', 'true');
        
        // Migration complete - no popup needed
        
      } catch (error) {
        console.error('❌ Error during game mode migration:', error);
      }
    };

    migrateToNewGameModeSystem();
  }, []);

  // Load free blocking stats reset status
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

  // Reload saved game mode when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      // Scroll to top when screen comes into focus
      scrollViewRef.current?.scrollTo({ y: 0, animated: false });
      
      const reloadBonusModes = async () => {
        try {
          // Reload bonus mode toggles
          const moneyMode = await AsyncStorage.getItem('moneyModeEnabled') === 'true';
          const viceMode = await AsyncStorage.getItem('viceModeEnabled') === 'true';
          const appBlocking = await AsyncStorage.getItem('appBlockingEnabled') === 'true';
          
          // Load saved unblock duration (check both keys for compatibility with onboarding)
          const savedUnblockMinutes = await AsyncStorage.getItem('unblockMinutes');
          const savedRewardMinutes = await AsyncStorage.getItem('routineRewardMinutes');
          
          if (savedUnblockMinutes) {
            setMinutesToUnlock(savedUnblockMinutes);
          } else if (savedRewardMinutes) {
            // Fallback to onboarding setting if unblockMinutes not set
            setMinutesToUnlock(savedRewardMinutes);
          }
          
          setMoneyModeEnabled(moneyMode);
          setViceModeEnabled(viceMode);
          setAppBlockingEnabled(appBlocking);
          
          // Always default to screentime mode for UI display
          setGameMode('screentime');
          setSavedGameMode('screentime');
          
        } catch (error) {
          console.error('Error reloading bonus modes:', error);
        }
      };
      reloadBonusModes();
    }, [])
  );

  // Load screen time rules and calculate rewards
  useEffect(() => {
    const loadScreenTimeRules = async () => {
      try {
        // Load user's screen time goal from AsyncStorage
        const savedGoal = await AsyncStorage.getItem('screenTimeGoal');
        if (savedGoal) {
          setScreenTimeGoal(parseInt(savedGoal));
        }

        // Load block goal percentage
        const savedBlockGoal = await AsyncStorage.getItem('blockGoalPercentage');
        if (savedBlockGoal) {
          setBlockGoalPercentage(parseInt(savedBlockGoal));
        }

        // Load routine reward value
        const savedRoutineReward = await AsyncStorage.getItem('routineReward');
        if (savedRoutineReward) {
          setRoutineReward(parseInt(savedRoutineReward));
        }

        // Load action reward value
        const savedActionReward = await AsyncStorage.getItem('actionReward');
        if (savedActionReward) {
          setActionReward(parseInt(savedActionReward));
        }

        // Load money-related values
        const savedRoutineMoney = await AsyncStorage.getItem('routineMoneyValue');
        if (savedRoutineMoney) {
          setRoutineMoneyValue(parseFloat(savedRoutineMoney));
        }
        const savedActionMoney = await AsyncStorage.getItem('actionMoneyValue');
        if (savedActionMoney) {
          setActionMoneyValue(parseFloat(savedActionMoney));
        }

        // Load vice-related values
        const savedViceName = await AsyncStorage.getItem('viceName');
        if (savedViceName) {
          setViceName(savedViceName);
        }
        const savedRoutinesRequired = await AsyncStorage.getItem('routinesRequired');
        if (savedRoutinesRequired) {
          setRoutinesRequired(parseInt(savedRoutinesRequired));
        }
        const savedActionsRequired = await AsyncStorage.getItem('actionsRequired');
        if (savedActionsRequired) {
          setActionsRequired(parseInt(savedActionsRequired));
        }

        // Get current day of week
        const daysOfWeek = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
        const today = daysOfWeek[new Date().getDay()];

        // Fetch all active routines from Supabase
        const { data: routinesData, error } = await supabase
          .from('routines')
          .select('active_days')
          .eq('user_id', profile?.id)
          .eq('is_active', true)
          .neq('type', 'distraction');

        if (error) throw error;
        
        // Filter routines to only count those active today
        const routinesActiveToday = (routinesData || []).filter(routine => {
          const activeDays = routine.active_days || [];
          return activeDays.includes(today);
        });
        
        const routineCountToday = routinesActiveToday.length;
        setRoutineCount(routineCountToday);
        
      } catch (error) {
        console.error('Error loading screen time rules:', error);
      }
    };

    if (profile?.id) {
      loadScreenTimeRules();
    }
  }, [profile?.id]);

  // Load notification settings from AsyncStorage
  useEffect(() => {
    const loadNotificationSettings = async () => {
      try {
        const settings = await AsyncStorage.getItem('screentime_notification_settings');
        if (settings) {
          const parsed = JSON.parse(settings);
          setRecordBreakerEnabled(parsed.recordBreaker ?? true);
          setGoalReachedEnabled(parsed.goalReached ?? true);
          setBreatheRemindersEnabled(parsed.breatheReminders ?? false);
          
          // ✅ Sync loaded settings with context
          updateNotificationSettings({
            recordBreakerEnabled: parsed.recordBreaker ?? true,
            goalReachedEnabled: parsed.goalReached ?? true,
          });
        }
        
        // ✅ Also sync the goal percentages with context
        const savedBlockGoal = await AsyncStorage.getItem('blockGoalPercentage');
        
        updateNotificationSettings({
          blockGoalPercentage: savedBlockGoal ? parseInt(savedBlockGoal) : 70,
        });
      } catch (error) {
        console.error('[ERROR] Failed to load notification settings:', error);
      }
    };
    loadNotificationSettings();
  }, []);

  // Fetch all block windows for today (no limit)
  const fetchTopBlockWindows = async () => {
    if (!profile?.id) return;
    
    setLoadingTopBlockWindows(true);
    try {
      // Get today's date range
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date();
      todayEnd.setHours(23, 59, 59, 999);

      const { data, error } = await supabase
        .from('screen_time_sessions')
        .select('*')
        .eq('user_id', profile.id)
        .not('blocked_seconds_before', 'is', null)
        .gt('blocked_seconds_before', 0)
        .gte('started_at', todayStart.toISOString())
        .lte('started_at', todayEnd.toISOString())
        .order('blocked_seconds_before', { ascending: false });

      if (error) {
        console.error('[ERROR] Failed to fetch top block windows:', error);
        return;
      }

      // Process the data to include start/end times
      const processedWindows = (data || []).map((session, index) => {
        const endTime = session.started_at ? new Date(session.started_at) : null;
        const startTime = endTime && session.blocked_seconds_before 
          ? new Date(endTime.getTime() - (session.blocked_seconds_before * 1000))
          : null;
        
        return {
          id: session.id,
          rank: index + 1,
          durationSeconds: session.blocked_seconds_before,
          startTime,
          endTime,
        };
      });

      setTopBlockWindows(processedWindows);
    } catch (error) {
      console.error('[ERROR] Exception fetching top block windows:', error);
    } finally {
      setLoadingTopBlockWindows(false);
    }
  };

  // Fetch top 10 block DAYS all time (aggregated by day)
  const fetchTopBlockWindowsAllTime = async () => {
    if (!profile?.id) return;
    
    setLoadingTopBlockWindowsAllTime(true);
    try {
      // Fetch all sessions with blocked time
      const { data, error } = await supabase
        .from('screen_time_sessions')
        .select('*')
        .eq('user_id', profile.id)
        .not('blocked_seconds_before', 'is', null)
        .gt('blocked_seconds_before', 0)
        .order('started_at', { ascending: false });

      if (error) {
        console.error('[ERROR] Failed to fetch block sessions:', error);
        return;
      }

      // Aggregate sessions by day
      const dayTotals = {};
      (data || []).forEach(session => {
        if (!session.started_at) return;
        
        const sessionDate = new Date(session.started_at);
        // Create a date key (YYYY-MM-DD)
        const dateKey = sessionDate.toISOString().split('T')[0];
        
        if (!dayTotals[dateKey]) {
          dayTotals[dateKey] = {
            dateKey,
            date: new Date(dateKey), // Start of day
            totalBlockedSeconds: 0,
            sessionCount: 0,
          };
        }
        
        dayTotals[dateKey].totalBlockedSeconds += session.blocked_seconds_before || 0;
        dayTotals[dateKey].sessionCount += 1;
      });

      // Convert to array, sort by total blocked time, take top 10
      const topDays = Object.values(dayTotals)
        .sort((a, b) => b.totalBlockedSeconds - a.totalBlockedSeconds)
        .slice(0, 10)
        .map((day, index) => ({
          id: day.dateKey,
          rank: index + 1,
          durationSeconds: day.totalBlockedSeconds,
          date: day.date,
          sessionCount: day.sessionCount,
        }));

      setTopBlockWindowsAllTime(topDays);
    } catch (error) {
      console.error('[ERROR] Exception fetching top block days:', error);
    } finally {
      setLoadingTopBlockWindowsAllTime(false);
    }
  };

  // Reset all blocking stats (Top Ten App Blocks Today + Top Ten Block Days)
  // Free users get one reset only, Premium users get unlimited
  const handleResetBlockingStats = async () => {
    if (!profile?.id) return;
    
    const isPremium = profile?.is_premium || false;
    
    // Check if free user has already used their reset
    if (!isPremium && hasUsedFreeBlockingReset) {
      Alert.alert(
        '� Reset Limit Reached',
        'Free users can only reset blocking stats once.\n\nUpgrade to Premium for unlimited resets!',
        [
          { text: 'OK', style: 'cancel' },
        ]
      );
      return;
    }
    
    const resetMessage = isPremium 
      ? 'This will permanently delete all your Top Ten App Blocks Today and Top Ten Block Days data.\n\nThis action cannot be undone.'
      : 'This will permanently delete all your Top Ten App Blocks Today and Top Ten Block Days data.\n\n⚠️ Free users can only reset once. This action cannot be undone.';
    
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
              
              // Clear local state
              setTopBlockWindows([]);
              setTopBlockWindowsAllTime([]);
              
              // Mark free reset as used (only for non-premium users)
              if (!isPremium) {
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

  // Fetch stats for FlameUnlockModal random stat feature
  const fetchFlameUnlockStats = async () => {
    if (!profile?.id) return;
    
    try {
      // Fetch Card Vault Rank
      const { data: userProfile, error: profileError } = await supabase
        .from('profiles')
        .select('card_score, rank_position')
        .eq('id', profile.id)
        .single();
      
      if (!profileError && userProfile) {
        // If rank_position is stored, use it
        if (userProfile.rank_position) {
          setCardVaultRank(userProfile.rank_position);
        } else if (userProfile.card_score > 0) {
          // Calculate rank on the fly
          const { count } = await supabase
            .from('profiles')
            .select('*', { count: 'exact', head: true })
            .gt('card_score', userProfile.card_score || 0);
          
          setCardVaultRank((count || 0) + 1);
        }
      }
      
      // Fetch Overall Routine Consistency (7-day average)
      const { data: routineStats, error: routineError } = await supabase
        .from('routine_stats')
        .select('consistency_score_7d')
        .eq('user_id', profile.id);
      
      if (!routineError && routineStats && routineStats.length > 0) {
        const avgConsistency = routineStats.reduce((sum, r) => sum + (r.consistency_score_7d || 0), 0) / routineStats.length;
        setOverallRoutineConsistency(Math.round(avgConsistency));
      }
    } catch (error) {
      console.error('[ERROR] Exception fetching flame unlock stats:', error);
    }
  };

  // Fetch top block windows on mount and when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      fetchTopBlockWindows();
      fetchTopBlockWindowsAllTime();
      fetchFlameUnlockStats();
    }, [profile?.id])
  );

  // ✅ Refresh leaderboard when blocking state changes (e.g., user toggles off and session gets saved)
  useEffect(() => {
    // Add a delay to allow Supabase to save the block window first
    const timeoutId = setTimeout(() => {
      fetchTopBlockWindows();
      fetchTopBlockWindowsAllTime();
    }, 800); // Increased delay for reliability
    return () => clearTimeout(timeoutId);
  }, [isBlockingActive]);

  // ✅ Refresh leaderboard when currentBlockWindowSeconds resets to 0 (session was saved)
  // This handles cases where unblocking happens from other screens (like Attributes)
  const prevBlockWindowRef = useRef(currentBlockWindowSeconds);
  useEffect(() => {
    // If block window just went from >0 to 0, a session was saved - refresh leaderboard
    if (prevBlockWindowRef.current > 0 && currentBlockWindowSeconds === 0) {
      console.log('📊 [ScreenTimeScreen] Block window reset detected, refreshing leaderboard...');
      // Delay to ensure Supabase write completes
      const timeoutId = setTimeout(() => {
        fetchTopBlockWindows();
        fetchTopBlockWindowsAllTime();
      }, 1000);
      return () => clearTimeout(timeoutId);
    }
    prevBlockWindowRef.current = currentBlockWindowSeconds;
  }, [currentBlockWindowSeconds]);

  // Save notification settings
  const saveNotificationSettings = async (settings) => {
    try {
      await AsyncStorage.setItem('screentime_notification_settings', JSON.stringify(settings));
    } catch (error) {
      console.error('[ERROR] Failed to save notification settings:', error);
    }
  };

  // Toggle handlers for notifications
  const toggleRecordBreaker = (value) => {
    setRecordBreakerEnabled(value);
    saveNotificationSettings({
      recordBreaker: value,
      goalReached: goalReachedEnabled,
      breatheReminders: breatheRemindersEnabled,
    });
    // ✅ Sync with context
    updateNotificationSettings({ recordBreakerEnabled: value });
  };

  const toggleGoalReached = (value) => {
    setGoalReachedEnabled(value);
    saveNotificationSettings({
      recordBreaker: recordBreakerEnabled,
      goalReached: value,
      breatheReminders: breatheRemindersEnabled,
    });
    // ✅ Sync with context
    updateNotificationSettings({ goalReachedEnabled: value });
  };

  const toggleBreatheReminders = (value) => {
    setBreatheRemindersEnabled(value);
    saveNotificationSettings({
      recordBreaker: recordBreakerEnabled,
      goalReached: goalReachedEnabled,
      breatheReminders: value,
    });
  };

  // Save screen time rules
  const handleSaveRules = async () => {
    try {
      // Save all values to AsyncStorage
      await AsyncStorage.setItem('screenTimeGoal', screenTimeGoal.toString());
      await AsyncStorage.setItem('routineReward', routineReward.toString());
      await AsyncStorage.setItem('actionReward', actionReward.toString());
      await AsyncStorage.setItem('routineMoneyValue', routineMoneyValue.toString());
      await AsyncStorage.setItem('actionMoneyValue', actionMoneyValue.toString());
      await AsyncStorage.setItem('viceName', viceName);
      await AsyncStorage.setItem('routinesRequired', routinesRequired.toString());
      await AsyncStorage.setItem('actionsRequired', actionsRequired.toString());
      
      // Build success message based on what's active
      let alertTitle = '✅ Settings Saved';
      let messageLines = [];
      
      // Always show screen time (base mode)
      messageLines.push(`Daily goal: ${screenTimeGoal} minutes`);
      messageLines.push(`Routines: ${routineReward} min each`);
      messageLines.push(`Actions: ${actionReward} min each`);
      
      // Add money details if money mode is enabled
      if (moneyModeEnabled) {
        messageLines.push(`\n💰 Money Mode:`);
        messageLines.push(`Routine: $${routineMoneyValue.toFixed(2)}`);
        messageLines.push(`Action: $${actionMoneyValue.toFixed(2)}`);
      }
      
      // Add vice details if vice mode is enabled
      if (viceModeEnabled) {
        messageLines.push(`\n🎯 Carrot & Stick:`);
        messageLines.push(`"${viceName || 'Set your reward'}"`);
        messageLines.push(`${routinesRequired} routines, ${actionsRequired} actions to redeem`);
      }

      Alert.alert(alertTitle, messageLines.join('\n'));
    } catch (error) {
      console.error('Error saving rules:', error);
      Alert.alert('Error', 'Failed to save rules');
    }
  };

  const handleSpendMoney = async () => {
    const amount = parseFloat(amountToSpend);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Invalid Input', 'Please enter a valid amount to spend.');
      return;
    }

    if (amount > bankedCash) {
      Alert.alert(
        'Not Enough Cash',
        `You're trying to spend $${amount.toFixed(2)} but only have $${bankedCash.toFixed(2)} banked.`
      );
      return;
    }

    // Use the context function to spend cash
    const result = await spendCash(amount);
    
    if (result.success) {
      setAmountToSpend('');

      // Navigate to MoneyCashInScreen with celebration
      navigation.navigate('MoneyCashInScreen', {
        amountSpent: amount,
        remainingBalance: result.newBalance
      });
    } else {
      Alert.alert('Error', result.error || 'Failed to spend cash');
    }
  };

  // NEW: Comprehensive Reward Alert Function
  const showRewardAlert = (rewards) => {
    // Build title
    const completionType = rewards.type === 'routine' ? 'Routine' : 'Action';
    let title = `${completionType} Complete!`;
    
    // Build message - consolidated format
    let messageParts = [];
    
    // Always show screen time (base mode)
    if (rewards.screenTime > 0) {
      messageParts.push(`+${rewards.screenTime} min Screen Time`);
    }
    
    // Show money if earned
    if (rewards.money > 0) {
      messageParts.push(`+$${rewards.money.toFixed(2)} Money`);
    }
    
    // Show vice points if earned
    if (rewards.vicePoints > 0) {
      const punchText = rewards.vicePoints === 1 ? 'punch' : 'punches';
      messageParts.push(`+${rewards.vicePoints} ${punchText}`);
    }
    
    const message = messageParts.join('\n');
    
    // Determine primary color
    let primaryColor = accentColor; // Default to screen time (dynamic)
    if (rewards.money > 0 && rewards.vicePoints > 0) {
      primaryColor = '#FFD700'; // Gold for multiple bonuses
    } else if (rewards.money > 0) {
      primaryColor = '#66dd00'; // Money green
    } else if (rewards.vicePoints > 0) {
      primaryColor = '#ff8c00'; // Vice orange
    }
    
    setAlertConfig({
      title: title,
      message: message,
      buttons: [
        { 
          text: '🎯 Awesome!', 
          onPress: () => setAlertVisible(false),
          style: 'default'
        }
      ],
    });
    
    setAlertVisible(true);
  };

  const handleRedeemVice = async () => {
    if (!viceModeEnabled) return; // Only allow redeeming if vice mode is enabled
    const canRedeem = routinePunches >= routinesRequired && actionPunches >= actionsRequired;
    
    if (!canRedeem) {
      Alert.alert(
        'Not Enough Completions',
        `You need ${routinesRequired} routines (${routinePunches}/${routinesRequired}) and ${actionsRequired} actions (${actionPunches}/${actionsRequired}) to redeem.`
      );
      return;
    }

    // Reset the vice punches
    await resetVicePunches();
    
    // Navigate to the win screen
    navigation.navigate('ViceRewardWin', { viceName });
  };

  // Get accent color from dynamic background (defined early for use in TUTORIAL_SLIDES)
  const accentColor = currentBackground?.accentColor || '#00bfff';

  // Tutorial Slides Data
  const TUTORIAL_SLIDES = [
    {
      id: 1,
      title: "Welcome to Neuros",
      message: "Build focus by blocking distracting apps while you complete your daily routines and objectives. After completion, unblock your favorite apps as a reward!",
      icon: 'shield-checkmark',
      iconColor: accentColor,
    },
    {
      id: 2,
      title: 'Track Your Progress',
      message: "Review your stats and focus on reducing screentime while increasing the time between unblocks day over day. Watch your focus improve!",
      icon: 'analytics',
      iconColor: accentColor,
    },
    {
      id: 3,
      title: "Support Neuros TCG",
      message: "Support Neuros, a new self-improvement indie TCG! Subscribe to Premium for:\n\n•  3 redeals per day (Free: 1/day)\n•  3 reshuffles per day (Free: 1/day)\n•  2x XP rewards (1000/day vs 500)\n•  Premium stats\n•  Unlimited backgrounds & themes",
      icon: 'star',
      iconColor: '#FFD700',
      premiumButton: {
        monthlyPrice: '$7.99/month',
        lifetimePrice: '$24.99 Lifetime',
        badge: 'APP LAUNCH LIMITED TIME',
        onMonthlyPress: () => handlePremiumPurchase('monthly'),
        onLifetimePress: () => handlePremiumPurchase('lifetime'),
      },
    },
  ];

  // Premium purchase handler
  // � Debug IAP Status - Long press help button to see status
  const handleDebugIAP = async () => {
    console.log('🔧🔧🔧 [ScreenTime] ======== DEBUG IAP PRESSED ========');
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    
    // First ensure IAP is initialized
    console.log('🔧 [Debug] Calling initializeIAP...');
    const initResult = await initializeIAP();
    console.log('🔧 [Debug] Init result:', JSON.stringify(initResult));
    
    // Then show debug status
    console.log('🔧 [Debug] Calling debugIAPStatus...');
    const status = await debugIAPStatus();
    console.log('🔧 [Debug] Status result:', JSON.stringify(status));
  };

  // �🔥 Enhanced Purchase Flow with StoreKit Popups 🔥
  const handlePremiumPurchase = async (type) => {
    console.log('🛒🛒🛒 [ScreenTime] ======== PURCHASE BUTTON PRESSED ========');
    console.log('🛒 [ScreenTime] Type:', type);
    console.log('🛒 [ScreenTime] PRODUCT_IDS:', JSON.stringify(PRODUCT_IDS));
    
    try {
      // Native IAP functions imported at top of file ✅
      
      // Close tutorial first
      setShowTutorial(false);
      setTutorialStep(0);
      
      // 🔧 DEBUG: Ensure IAP is initialized before purchase
      console.log('🔄 [ScreenTime] Step 1: Calling initializeIAP()...');
      const initResult = await initializeIAP();
      console.log('🔄 [ScreenTime] Step 1 DONE - Init result:', JSON.stringify(initResult));
      
      if (!initResult.success && !initResult.alreadyInitialized) {
        console.log('❌ [ScreenTime] Init failed, showing error alert');
        Alert.alert(
          '⚠️ Store Not Available',
          'Unable to connect to the App Store. Please check your internet connection and try again.',
          [{ text: 'OK' }]
        );
        return;
      }
      
      // Define plan details (these are display prices, real prices come from App Store)
      const planDetails = {
        'monthly': { 
          price: 7.99, 
          priceDisplay: '$7.99/month', 
          productId: PRODUCT_IDS.MONTHLY,
          name: 'Premium Monthly',
          benefits: '• 3 Redeals & Reshuffles per day\n• 2x XP rewards\n• Premium backgrounds & themes\n• Cancel anytime'
        },
        'lifetime': { 
          price: 24.99, 
          priceDisplay: '$24.99 one-time', 
          productId: PRODUCT_IDS.LIFETIME,
          name: 'Premium Lifetime',
          benefits: '• 3 Redeals & Reshuffles per day\n• 2x XP rewards\n• Premium backgrounds & themes\n• Pay once, own forever!'
        },
      };
      
      const plan = planDetails[type];
      if (!plan) {
        console.log('❌ [ScreenTime] Invalid plan type:', type);
        return;
      }
      
      console.log('🔄 [ScreenTime] Step 2: Plan selected');
      console.log('   - name:', plan.name);
      console.log('   - productId:', plan.productId);
      console.log('   - priceDisplay:', plan.priceDisplay);
      
      // 🎯 STEP 1: Show Confirmation Popup
      Alert.alert(
        `🌟 ${plan.name}`,
        `${plan.priceDisplay}\n\n${plan.benefits}`,
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'Continue to App Store', 
            onPress: async () => {
              console.log('🛒 [ScreenTime] User tapped Continue to App Store');
              try {
                // 🎯 STEP 2: Show Processing Popup (non-blocking info)
                // Note: The actual StoreKit sheet will appear from Apple
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                
                // 🎯 STEP 3: Execute StoreKit Purchase
                console.log('🛒 [ScreenTime] Step 3: Calling purchaseProduct with:', plan.productId);
                // This opens Apple's native payment sheet
                const result = await purchaseProduct(plan.productId);
                console.log('🛒 [ScreenTime] Step 3 DONE - purchaseProduct result:', JSON.stringify(result));
                
                // 🎯 STEP 4: Handle Result
                if (result.cancelled) {
                  console.log('🛒 [ScreenTime] Purchase was cancelled by user');
                  // User cancelled - show friendly message
                  Alert.alert(
                    '🔙 Purchase Cancelled',
                    'No worries! You can upgrade anytime from the settings.',
                    [{ text: 'OK', style: 'default' }]
                  );
                  return;
                }
                
                if (!result.success) {
                  console.log('🛒 [ScreenTime] Purchase failed:', result.error || result.code);
                  // Purchase failed - show error
                  const errorMessage = getPurchaseErrorMessage(result.error || result.code);
                  if (errorMessage) {
                    Alert.alert(
                      '⚠️ Purchase Issue',
                      errorMessage,
                      [
                        { text: 'OK', style: 'cancel' },
                        { 
                          text: 'Try Again', 
                          onPress: () => handlePremiumPurchase(type) 
                        }
                      ]
                    );
                  }
                  return;
                }
                
                // 🎯 STEP 5: Purchase Successful! Update Database
                const { error: updateError } = await supabase
                  .from('profiles')
                  .update({ 
                    is_premium: true,
                    premium_plan: type,
                    premium_purchased_at: new Date().toISOString()
                  })
                  .eq('id', profile.id);
                
                if (updateError) {
                  console.log('Error updating premium status:', updateError);
                }
                
                // 🎯 STEP 6: Show Success Celebration!
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                Alert.alert(
                  '🎉 Welcome to Premium!',
                  `Thank you for upgrading to ${plan.name}!\n\n✨ Your benefits are now active:\n${plan.benefits}`,
                  [{ text: 'Awesome!', style: 'default' }]
                );
                
              } catch (error) {
                console.log('⚠️ Payment note:', error.message);
                const errorMessage = getPurchaseErrorMessage(error);
                if (errorMessage) {
                  Alert.alert(
                    '⚠️ Something Went Wrong',
                    errorMessage,
                    [{ text: 'OK', style: 'default' }]
                  );
                }
              }
            }
          },
        ]
      );
    } catch (error) {
      console.error('Error handling premium purchase:', error);
      Alert.alert(
        '⚠️ Error',
        'Unable to start purchase. Please check your connection and try again.',
        [{ text: 'OK', style: 'default' }]
      );
    }
  };

  // Tutorial navigation functions
  const handleNextTutorial = () => {
    if (tutorialStep < TUTORIAL_SLIDES.length - 1) {
      setTutorialStep(tutorialStep + 1);
    } else {
      // Last slide - close tutorial
      setShowTutorial(false);
      setTutorialStep(0);
    }
  };

  const handlePrevTutorial = () => {
    if (tutorialStep > 0) {
      setTutorialStep(tutorialStep - 1);
    }
  };

  const handleCloseTutorial = () => {
    setShowTutorial(false);
    setTutorialStep(0);
  };

  const handleOpenTutorial = () => {
    setTutorialStep(0);
    setShowTutorial(true);
  };

  // Helper function to get game mode colors
  const getGameModeColor = (mode, property) => {
    const colors = {
      screentime: {
        background: accentColor + '10',
        border: accentColor,
        text: accentColor,
      },
      money: {
        background: '#66dd00' + '10',
        border: '#66dd00',
        text: '#66dd00',
      },
      vice: {
        background: '#ff8c00' + '10',
        border: '#ff8c00',
        text: '#ff8c00',
      },
      default: {
        background: accentColor + '10',
        border: accentColor,
        text: accentColor,
      },
    };
    
    const modeColors = colors[mode] || colors.default;
    return property ? modeColors[property] : modeColors;
  };

  // Reusable Game Mode Options Section
  const renderGameModeOptions = () => {
    const isScreenTime = gameMode === 'screentime';
    const isMoney = gameMode === 'money';
    const isVice = gameMode === 'vice';

    const getButtonStyles = (mode) => {
      const isActive = gameMode === mode;
      return {
        backgroundColor: isActive ? getGameModeColor(mode, 'background') : 'transparent',
        borderColor: isActive ? getGameModeColor(mode, 'border') : '#fff' + '40',
        text: {
          color: isActive ? getGameModeColor(mode, 'text') : '#fff',
          fontWeight: isActive ? '700' : '500',
        },
      };
    };

    // Helper function to check if a mode is active
    const isActive = (mode) => {
      return bonusGameMode 
        ? selectedGameModes.includes(mode)
        : gameMode === mode;
    };


    return (
      <>
        <View style={[styles.gameModeOptionsSection, { 
          borderColor: bonusGameMode ? '#FFD700' : getGameModeColor(gameMode, 'border'), 
          borderWidth: 3, 
          padding: gameModeExpanded ? 16 : 0,
        }]}>
          
          <TouchableOpacity 
            style={[styles.sectionHeader, { padding: gameModeExpanded ? 16 : 12 }]}
            onPress={() => {
              Haptics.selectionAsync();
              setGameModeExpanded(!gameModeExpanded);
            }}
            activeOpacity={0.7}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons 
                name="game-controller" 
                size={20} 
                color={bonusGameMode ? '#FFD700' : getGameModeColor(gameMode, 'text')} 
                style={{ marginRight: 8 }} 
              />
              <Text style={{ 
                fontSize: 16,
                fontWeight: '700',
                fontFamily: 'Orbitron_700Bold',
                letterSpacing: 1.5,
                color: bonusGameMode ? '#FFD700' : getGameModeColor(gameMode, 'text'), 
                textShadowColor: bonusGameMode ? '#FFD700' : getGameModeColor(gameMode, 'text'), 
                textShadowRadius: 10, 
                textShadowOffset: { width: 0, height: 0 } 
              }}>
                {bonusGameMode ? 'BONUS GAME MODE' : 'GAME MODE OPTIONS'}
              </Text>
              {bonusGameMode && (
                <View style={styles.premiumBadge}>
                  <Text style={styles.premiumBadgeText}>PREMIUM</Text>
                </View>
              )}
            </View>
            <Ionicons 
              name={gameModeExpanded ? "chevron-up" : "chevron-down"} 
              size={20} 
              color={bonusGameMode ? '#FFD700' : getGameModeColor(gameMode, 'text')} 
            />
          </TouchableOpacity>

          {gameModeExpanded && (
            <View style={styles.sectionContent}>
              {/* Bonus Mode Toggle */}
              <View style={styles.bonusModeToggle}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bonusModeLabel}>Enable Bonus Game Mode</Text>
                  <Text style={styles.bonusModeDescription}>
                    Earn rewards for multiple game modes simultaneously
                  </Text>
                </View>
                <Switch
                  value={bonusGameMode}
                  onValueChange={async (value) => {
                    setBonusGameMode(value);
                    await AsyncStorage.setItem('bonusGameMode', value.toString());
                    if (value) {
                      // When enabling bonus mode, always include screentime by default
                      setSelectedGameModes(['screentime']);
                      await AsyncStorage.setItem('selectedGameModes', JSON.stringify(['screentime']));
                    } else {
                      // Reset to single mode
                      setSelectedGameModes([gameMode]);
                      await AsyncStorage.setItem('selectedGameModes', JSON.stringify([gameMode]));
                    }
                  }}
                  trackColor={{ false: '#444', true: '#FFD700' + '50' }}
                  thumbColor={bonusGameMode ? '#FFD700' : '#888'}
                  ios_backgroundColor="#2a2a2a"
                />
              </View>

              {bonusGameMode && (
                <>
                  <Text style={styles.multiSelectHint}>
                    💡 Tap to select/deselect multiple modes
                  </Text>
                  <View style={[styles.infoBox, { 
                    marginBottom: 12, 
                    backgroundColor: theme.cardBg || (accentColor + '20'), 
                    borderColor: theme.cardBorder || accentColor 
                  }]}>
                    <Ionicons name="information-circle" size={20} color={theme.textPrimary || accentColor} style={{ marginRight: 8 }} />
                    <Text style={[styles.infoBoxText, { color: theme.textPrimary || accentColor, flex: 1 }]}>
                      <Text style={{ fontWeight: '700' }}>Screen Time is always selected</Text> for app blocker functionality and increased focus on routines. You can add Money or Vice modes as bonus rewards!
                    </Text>
                  </View>
                </>
              )}

              {/* Screen Time Reward Option */}
              <TouchableOpacity 
                style={{ flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'center' }}
                onPress={() => handleSaveGameMode('screentime')}
                activeOpacity={bonusGameMode ? 1 : 0.7} // Disable interaction in bonus mode
              >
                <View style={{ width: 50, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 6 }}>
                  {isActive('screentime') && (
                    <Animated.View style={[
                      styles.sideArrowIndicator,
                      { 
                        backgroundColor: getGameModeColor('screentime', 'text'),
                        shadowColor: getGameModeColor('screentime', 'text'),
                        shadowOpacity: 0.8,
                        shadowOffset: { width: 0, height: 0 },
                        shadowRadius: 12,
                        transform: [
                          { translateY: arrowFloatAnim },
                          { scale: arrowRotateAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.2] }) },
                          { rotate: arrowRotateAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '5deg'] }) }
                        ],
                      }
                    ]}>
                      <FontAwesome5 name="chevron-right" size={18} color="#000" solid />
                    </Animated.View>
                  )}
                </View>
                <View style={[styles.gameModeOptionRow, { width: '85%', opacity: bonusGameMode ? 0.9 : 1 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        <Text style={[styles.gameModeOptionLabel, { color: isActive('screentime') ? accentColor : '#fff' }]}>
                          Screen Time Reward
                        </Text>
                        {bonusGameMode && (
                          <View style={{ 
                            backgroundColor: accentColor, 
                            paddingHorizontal: 6, 
                            paddingVertical: 2, 
                            borderRadius: 4, 
                            marginLeft: 8 
                          }}>
                            <Text style={{ color: '#000', fontSize: 10, fontWeight: '700', fontFamily: 'Orbitron_700Bold' }}>
                              ALWAYS ON
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={[styles.gameModeOptionDescription, { color: isActive('screentime') ? accentColor + 'CC' : '#ffffffCC' }]}>
                        Earn screen time minutes - unlock apps for focused sessions after completing tasks
                      </Text>
                    </View>
                    {(bonusGameMode || isActive('screentime')) && (
                      <Ionicons name="checkmark-circle" size={24} color={accentColor} />
                    )}
                  </View>
                </View>
              </TouchableOpacity>

              {/* Money Reward Option */}
              <TouchableOpacity 
                style={{ flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'center' }}
                onPress={() => handleSaveGameMode('money')}
                activeOpacity={0.7}
              >
                <View style={{ width: 50, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 6 }}>
                  {isActive('money') && (
                    <Animated.View style={[
                      styles.sideArrowIndicator,
                      { 
                        backgroundColor: getGameModeColor('money', 'text'),
                        shadowColor: getGameModeColor('money', 'text'),
                        shadowOpacity: 0.8,
                        shadowOffset: { width: 0, height: 0 },
                        shadowRadius: 12,
                        transform: [
                          { translateY: arrowFloatAnim },
                          { scale: arrowRotateAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.2] }) },
                          { rotate: arrowRotateAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '5deg'] }) }
                        ],
                      }
                    ]}>
                      <FontAwesome5 name="chevron-right" size={18} color="#000" solid />
                    </Animated.View>
                  )}
                </View>
                <View style={[styles.gameModeOptionRow, { borderTopWidth: 1, borderTopColor: getGameModeColor(gameMode, 'border') + '30', paddingTop: 16, marginTop: 16, width: '85%' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.gameModeOptionLabel, { color: isActive('money') ? '#66dd00' : '#fff' }]}>
                        Money Reward
                      </Text>
                      <Text style={[styles.gameModeOptionDescription, { color: isActive('money') ? '#66dd00' + 'CC' : '#ffffffCC' }]}>
                        Earn real money for your productivity - track earnings and cash out anytime
                      </Text>
                    </View>
                    {bonusGameMode && isActive('money') && (
                      <Ionicons name="checkmark-circle" size={24} color="#66dd00" />
                    )}
                  </View>
                </View>
              </TouchableOpacity>

              {/* Vice Reward Option */}
              <TouchableOpacity 
                style={{ flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'center' }}
                onPress={() => handleSaveGameMode('vice')}
                activeOpacity={0.7}
              >
                <View style={{ width: 50, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 6 }}>
                  {isActive('vice') && (
                    <Animated.View style={[
                      styles.sideArrowIndicator,
                      { 
                        backgroundColor: getGameModeColor('vice', 'text'),
                        shadowColor: getGameModeColor('vice', 'text'),
                        shadowOpacity: 0.8,
                        shadowOffset: { width: 0, height: 0 },
                        shadowRadius: 12,
                        transform: [
                          { translateY: arrowFloatAnim },
                          { scale: arrowRotateAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.2] }) },
                          { rotate: arrowRotateAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '5deg'] }) }
                        ],
                      }
                    ]}>
                      <FontAwesome5 name="chevron-right" size={18} color="#000" solid />
                    </Animated.View>
                  )}
                </View>
                <View style={[styles.gameModeOptionRow, { borderTopWidth: 1, borderTopColor: getGameModeColor(gameMode, 'border') + '30', paddingTop: 16, marginTop: 16, width: '85%' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.gameModeOptionLabel, { color: isActive('vice') ? '#ff8c00' : '#fff' }]}>
                        Carrot and Stick Mode
                      </Text>
                      <Text style={[styles.gameModeOptionDescription, { color: isActive('vice') ? '#ff8c00' + 'CC' : '#ffffffCC' }]}>
                        Set intentional goals - earn your personal rewards (ice cream, movie night, etc.)
                      </Text>
                    </View>
                    {bonusGameMode && isActive('vice') && (
                      <Ionicons name="checkmark-circle" size={24} color="#ff8c00" />
                    )}
                  </View>
                </View>
              </TouchableOpacity>

            </View>
          )}

        </View>
      </>
    );
  };

  const renderViceView = () => {
    return (
      <>
        {/* Carrot and Stick Display */}
        <View style={[styles.bankCard, { 
          borderColor: theme.cardBorder || '#ff8c00' + '40',
          backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.3)',
        }]}>
          <Text style={[styles.bankLabel, { color: theme.textSecondary || '#ff8c00' + '80' }]}>
            YOUR REWARD
          </Text>
          <View style={styles.bankValueContainer}>
            <Text style={[styles.bankValue, { color: theme.textPrimary || '#ff8c00', fontSize: 28, textAlign: 'center' }]}>
              {viceName || 'Set Your Goal & Reward'}
            </Text>
          </View>
          
          {/* Completion Dots */}
          <View style={styles.completionDotsContainer}>
            <View style={styles.dotsRow}>
              <Text style={[styles.dotsTitle, { color: theme.textSecondary || '#ff8c00' + '80' }]}>ROUTINES</Text>
              <View style={styles.dotsGrid}>
                {Array.from({ length: routinesRequired }).map((_, index) => (
                  <View 
                    key={`routine-dot-${index}`} 
                    style={[
                      styles.dot, 
                      { 
                        backgroundColor: index < routinePunches ? '#ff8c00' : '#ff8c00' + '30',
                        borderColor: '#ff8c00'
                      }
                    ]} 
                  />
                ))}
              </View>
            </View>
            {actionsRequired > 0 && (
              <View style={styles.dotsRow}>
                <Text style={[styles.dotsTitle, { color: '#ff8c00' + '80' }]}>ACTIONS</Text>
                <View style={styles.dotsGrid}>
                  {Array.from({ length: actionsRequired }).map((_, index) => (
                    <View 
                      key={`action-dot-${index}`} 
                      style={[
                        styles.dot, 
                        { 
                          backgroundColor: index < actionPunches ? '#ff8c00' : '#ff8c00' + '30',
                          borderColor: '#ff8c00'
                        }
                      ]} 
                    />
                  ))}
                </View>
              </View>
            )}
          </View>

          {/* Cash In Button - Shows when requirements are met */}
          {routinePunches >= routinesRequired && actionPunches >= actionsRequired && (
            <View style={styles.cashInContainer}>
              <View style={[styles.cashInGlow, { backgroundColor: '#ff8c00' }]} />
              <TouchableOpacity
                style={[styles.cashInButton, { 
                  backgroundColor: '#ff8c00' + '30',
                  borderColor: '#ff8c00'
                }]}
                onPress={handleRedeemVice}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                  <Ionicons name="gift" size={24} color={'#ff8c00'} />
                  <Text style={[styles.cashInButtonText, { color: '#ff8c00' }]}>
                    CASH IN REWARD
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          )}
          <View style={[styles.bankGlow, { backgroundColor: '#ff8c00' }]} />
        </View>
      </>
  );
  };

  const renderMoneyView = () => {
    // Use proper fallbacks and correct property names
    const routinesCompleted = todayStats?.routinesCompleted || 0;
    const actionsCompleted = todayStats?.actionsCompleted || 0;
    const todayEarnings = (routinesCompleted * routineMoneyValue) + (actionsCompleted * actionMoneyValue);

    return (
      <>
        {/* Banked Cash and Total Spent Side by Side */}
        <View style={{ flexDirection: 'row', gap: 12, marginBottom: 16 }}>
          {/* Banked Cash Display */}
          <View style={[styles.bankCard, { 
            borderColor: theme.cardBorder || '#66dd00',
            backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.3)',
            flex: 1 
          }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[styles.bankLabel, { color: theme.textSecondary || '#66dd00' + '80', marginRight: 0, fontSize: 10 }]}>
                BANKED CASH
              </Text>
            </View>
            <View style={styles.bankValueContainer}>
              <Text style={[styles.bankValue, { color: theme.textPrimary || '#66dd00', fontSize: 32 }]}>
                ${(bankedCash || 0).toFixed(2)}
              </Text>
            </View>
            <View style={[styles.bankGlow, { backgroundColor: theme.cardShadow || '#66dd00' }]} />
          </View>

          {/* Total Spent All Time */}
          <View style={[styles.bankCard, { 
            borderColor: theme.cardBorder || '#ff6b6b',
            backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.3)',
            flex: 1 
          }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={[styles.bankLabel, { color: theme.textSecondary || '#ff6b6b' + '80', marginRight: 0, fontSize: 10 }]}>
                TOTAL SPENT
              </Text>
            </View>
            <View style={styles.bankValueContainer}>
              <Text style={[styles.bankValue, { color: theme.textPrimary || '#ff6b6b', fontSize: 32 }]}>
                ${(totalSpent || 0).toFixed(2)}
              </Text>
            </View>
            <View style={[styles.bankGlow, { backgroundColor: theme.cardShadow || '#ff6b6b' }]} />
          </View>
        </View>

        {/* Today's Earnings */}
        <View style={[styles.collapsibleSection, { 
          borderColor: theme.cardBorder || '#66dd00' + '40',
          backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.3)',
        }]}>
          <TouchableOpacity 
            style={styles.sectionHeader}
            onPress={() => {
              Haptics.selectionAsync();
              setMoneyEarningsExpanded(!moneyEarningsExpanded);
            }}
            activeOpacity={0.7}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="trending-up-outline" size={20} color={'#66dd00'} style={{ marginRight: 8 }} />
              <Text style={[styles.sectionHeaderTitle, { color: '#66dd00' }]}>
                TODAY'S EARNINGS
              </Text>
            </View>
            <Ionicons 
              name={moneyEarningsExpanded ? "chevron-up" : "chevron-down"} 
              size={20} 
              color={'#66dd00'} 
            />
          </TouchableOpacity>
          
          {moneyEarningsExpanded && (
            <View style={styles.sectionContent}>
              {/* Routine Earnings */}
              <View style={styles.earningsItem}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Ionicons name="repeat" size={16} color={'#66dd00'} style={{ marginRight: 6 }} />
                    <Text style={[styles.completionLabel, { color: '#fff' }]}>
                      Routines ({routinesCompleted} × ${routineMoneyValue.toFixed(2)})
                    </Text>
                  </View>
                  <Text style={[styles.completionCount, { color: '#66dd00' }]}>
                    ${(routinesCompleted * routineMoneyValue).toFixed(2)}
                  </Text>
                </View>
              </View>

              {/* Action Earnings */}
              <View style={styles.earningsItem}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Ionicons name="checkmark-circle" size={16} color={'#66dd00'} style={{ marginRight: 6 }} />
                    <Text style={[styles.completionLabel, { color: '#fff' }]}>
                      Actions ({actionsCompleted} × ${actionMoneyValue.toFixed(2)})
                    </Text>
                  </View>
                  <Text style={[styles.completionCount, { color: '#66dd00' }]}>
                    ${(actionsCompleted * actionMoneyValue).toFixed(2)}
                  </Text>
                </View>
              </View>

              {/* Total Earnings */}
              <View style={[styles.earningsItem, { 
                borderTopWidth: 1, 
                borderTopColor: '#66dd00' + '20', 
                paddingTop: 12, 
                marginTop: 12 
              }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.completionLabel, { color: '#fff', fontWeight: 'bold' }]}>
                    Total Today
                  </Text>
                  <Text style={[styles.bankValue, { color: '#66dd00', fontSize: 24 }]}>
                    ${todayEarnings.toFixed(2)}
                  </Text>
                </View>
              </View>
            </View>
          )}
        </View>

        {/* Spend Money Section */}
        <View style={[styles.collapsibleSection, { 
          borderColor: theme.cardBorder || '#66dd00' + '40',
          backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.3)',
        }]}>
          <TouchableOpacity 
            style={styles.sectionHeader}
            onPress={() => {
              Haptics.selectionAsync();
              setUnlockExpanded(!unlockExpanded);
            }}
            activeOpacity={0.7}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Ionicons name="cart-outline" size={20} color={theme.textPrimary || '#66dd00'} style={{ marginRight: 8 }} />
              <Text style={[styles.sectionHeaderTitle, { color: theme.textPrimary || '#66dd00' }]}>
                SPEND MONEY
              </Text>
            </View>
            <Ionicons 
              name={unlockExpanded ? "chevron-up" : "chevron-down"} 
              size={20} 
              color={'#66dd00'} 
            />
          </TouchableOpacity>
          
          {unlockExpanded && (
            <View style={styles.sectionContent}>
              <Text style={[styles.ruleLabel, { color: '#66dd00' + '80', marginBottom: 12 }]}>
                Cash out your earnings for purchases or rewards
              </Text>
              
              {/* Quick select buttons */}
              <View style={styles.quickSelectRow}>
                {[5, 10, 20, 50].map(amount => (
                  <TouchableOpacity
                    key={amount}
                    style={[styles.quickSelectButton, { 
                      borderColor: amountToSpend === amount.toString() 
                        ? '#66dd00' 
                        : '#66dd00' + '40',
                      backgroundColor: amountToSpend === amount.toString()
                        ? '#66dd00' + '20'
                        : 'transparent'
                    }]}
                    onPress={() => setAmountToSpend(amount.toString())}
                  >
                    <Text style={[styles.quickSelectText, { color: '#66dd00' }]}>
                      ${amount}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TextInput
                style={[styles.input, { borderColor: '#66dd00', color: '#66dd00' }]}
                placeholder="Enter custom amount"
                placeholderTextColor={'#66dd00' + '40'}
                keyboardType="numeric"
                value={amountToSpend}
                onChangeText={setAmountToSpend}
              />
              <TouchableOpacity
                style={[styles.startButton, { 
                  backgroundColor: '#66dd00' + '30',
                  borderColor: '#66dd00'
                }]}
                onPress={handleSpendMoney}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="wallet-outline" size={20} color={'#66dd00'} style={{ marginRight: 8 }} />
                  <Text style={[styles.startButtonText, { color: '#66dd00' }]}>
                    CONFIRM SPENDING
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </>
  );
  };

  const renderMainView = () => {
    const color = getGameModeColor('screentime', 'text');
    const shadowColor = getGameModeColor('screentime', 'border');

    return (
      <>
        {/* App Time Stats - Two Square Boxes */}
        <View style={{ marginTop: 16, width: '100%', maxWidth: 720 }}>
          {/* Top Row */}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {/* Total App Block Time - Green (matches meter color) */}
            <View style={[styles.statBox, { 
              borderColor: theme.cardBorder || '#00ff88' + '80',
              backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.3)',
              flex: 1,
              aspectRatio: 1,
              padding: 8,
              justifyContent: 'center',
              alignItems: 'center',
            }]}>
              <Text style={[styles.bankLabel, { 
                color: '#00ff88' + 'CC', 
                fontSize: 9,
                textAlign: 'center',
              }]}>
                BLOCKED
              </Text>
              <Text style={[styles.bankValue, { 
                color: '#00ff88',
                fontSize: 16,
                textAlign: 'center',
                marginTop: 4,
              }]}>
                {formatBlockerTime(todayBlockingStats.blockedSeconds)}
              </Text>
            </View>

            {/* Today's App Unblocked Time - Red */}
            <View style={[styles.statBox, { 
              borderColor: theme.cardBorder || '#ff4444' + '80',
              backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.3)',
              flex: 1,
              aspectRatio: 1,
              padding: 8,
              justifyContent: 'center',
              alignItems: 'center',
            }]}>
              <Text style={[styles.bankLabel, { 
                color: '#ff4444' + 'CC', 
                fontSize: 9,
                textAlign: 'center',
              }]}>
                UNBLOCKED
              </Text>
              <Text style={[styles.bankValue, { 
                color: '#ff4444',
                fontSize: 16,
                textAlign: 'center',
                marginTop: 4,
              }]}>
                {formatBlockerTime(todayBlockingStats.unblockedSeconds)}
              </Text>
            </View>
          </View>
        </View>

        {/* App Blocking vs Unblocked Time Meter - Daily Goal Only */}
        <View style={{ marginTop: 16, width: '100%', maxWidth: 720 }}>
          <BlockingStatsWidget
            stats={todayBlockingStats}
            accentColor={accentColor}
            formatTime={formatBlockerTime}
            blockGoalPercentage={blockGoalPercentage}
            theme={theme}
            currentBackground={currentBackground}
          />
        </View>

        {/* App Blocking Section */}
        <View style={[styles.blockingSection, { 
          borderColor: theme.cardBorder || '#fff',
          backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.3)',
          marginTop: 16,
        }]}>
          <TouchableOpacity 
            style={styles.sectionHeader}
            onPress={() => {
              Haptics.selectionAsync();
              setBlockingExpanded(!blockingExpanded);
            }}
            activeOpacity={0.7}
          >
            <View style={styles.blockingTitleRow}>
              <Ionicons name="shield-checkmark" size={20} color={accentColor} style={{ marginRight: 8 }} />
              <Text style={[styles.sectionHeaderTitle, { color: accentColor }]}>
                APP BLOCKING
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Switch
                value={isBlockingActive}
                onValueChange={async (value) => {
                  if (value) {
                    // Turning ON blocking (default state)
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    const result = await toggleBlocking(value);
                    
                    if (result.success) {
                      // Blocking enabled - show confirmation
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      setBlockingExpanded(true);
                    } else if (result.error && result.error.includes('No apps selected')) {
                      // No apps selected yet
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                      setAlertConfig({
                        title: "Select Apps First",
                        message: "Please select which apps you want to block using the 'Select Apps' button below.",
                        buttons: [{ text: 'OK', onPress: () => setAlertVisible(false) }]
                      });
                      setAlertVisible(true);
                      setBlockingExpanded(true); // Expand to show select button
                    } else {
                      // Silently expand for any other case - Screen Time likely still works
                      setBlockingExpanded(true);
                    }
                  } else {
                    // Turning off blocking - show Flame Unlock Modal
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setFlameUnlockStat(generateRandomStat());
                    setShowFlameUnlock(true);
                  }
                }}
                trackColor={{ false: '#444', true: accentColor + '50' }}
                thumbColor={isBlockingActive ? accentColor : '#888'}
                ios_backgroundColor="#2a2a2a"
              />
              <Ionicons 
                name={blockingExpanded ? "chevron-up" : "chevron-down"} 
                size={20} 
                color={accentColor} 
              />
            </View>
          </TouchableOpacity>

          {blockingExpanded && (
            <View style={styles.sectionContent}>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
              <Ionicons 
                name={isBlockingActive ? "lock-closed" : "lock-open"} 
                size={16} 
                color={accentColor + 'AA'} 
                style={{ marginRight: 6 }} 
              />
              <Text style={[styles.blockingDescription, { color: accentColor + 'AA' }]}>
                {isBlockingActive 
                  ? 'Selected apps are blocked (default state)' 
                  : tempUnblockEndTime 
                    ? 'Apps temporarily unblocked - will re-block automatically' 
                    : 'Apps unblocked - toggle ON to resume blocking'}
              </Text>
            </View>

            {/* ✅ Temporary Unblock Timer Display */}
            {tempUnblockEndTime && !isBlockingActive && (
              <TempUnblockTimer 
                endTime={tempUnblockEndTime} 
                durationMinutes={tempUnblockDurationMinutes}
                formatTime={formatBlockerTime}
                accentColor={accentColor}
              />
            )}

            {/* Total Unblocks - Simple Inline Display */}
            <TouchableOpacity 
              style={{ 
                flexDirection: 'row', 
                alignItems: 'center', 
                justifyContent: 'space-between',
                paddingVertical: 12,
                paddingHorizontal: 14,
                backgroundColor: theme.cardBg || '#00ff88' + '10',
                borderRadius: 10,
                borderWidth: 1,
                borderColor: theme.cardBorder || '#00ff88' + '30',
              }}
              onPress={() => setShowBlockGoalEditor(!showBlockGoalEditor)}
              activeOpacity={0.7}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="flag" size={16} color={'#00ff88'} style={{ marginRight: 8 }} />
                <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>
                  Block Goal
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ 
                  color: todayBlockingStats.blockedPercentage >= blockGoalPercentage ? '#00ff88' : '#00ff88' + 'AA', 
                  fontSize: 18, 
                  fontWeight: '700',
                  fontFamily: 'Orbitron_700Bold',
                }}>
                  {blockGoalPercentage}%
                </Text>
                {todayBlockingStats.blockedPercentage >= blockGoalPercentage && (
                  <Ionicons name="checkmark-circle" size={18} color="#00ff88" style={{ marginLeft: 6 }} />
                )}
                <Ionicons 
                  name={showBlockGoalEditor ? "chevron-up" : "chevron-down"} 
                  size={16} 
                  color={'#00ff88' + '80'} 
                  style={{ marginLeft: 8 }} 
                />
              </View>
            </TouchableOpacity>

            {/* Block Goal Editor */}
            {showBlockGoalEditor && (
              <View style={{ 
                backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.4)',
                borderRadius: 10,
                padding: 14,
                marginTop: 8,
                borderWidth: 1,
                borderColor: theme.cardBorder || '#00ff88' + '30',
              }}>
                <Text style={{ color: 'rgba(255, 255, 255, 0.7)', fontSize: 11, fontWeight: '600', marginBottom: 10, letterSpacing: 0.5 }}>
                  SET YOUR DAILY BLOCK GOAL
                </Text>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  {[50, 60, 70, 80, 90].map((goal) => (
                    <TouchableOpacity
                      key={goal}
                      style={{
                        flex: 1,
                        paddingVertical: 8,
                        marginHorizontal: 2,
                        borderRadius: 6,
                        borderWidth: 1.5,
                        borderColor: blockGoalPercentage === goal ? '#00ff88' : '#333',
                        backgroundColor: blockGoalPercentage === goal ? '#00ff88' + '30' : 'transparent',
                        alignItems: 'center',
                      }}
                      onPress={async () => {
                        setBlockGoalPercentage(goal);
                        await AsyncStorage.setItem('blockGoalPercentage', goal.toString());
                        // ✅ Sync with context for notifications
                        updateNotificationSettings({ blockGoalPercentage: goal });
                      }}
                    >
                      <Text style={{ 
                        color: blockGoalPercentage === goal ? '#00ff88' : 'rgba(255, 255, 255, 0.6)',
                        fontSize: 12,
                        fontWeight: '700',
                      }}>
                        {goal}%
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Pause Status */}
            {blockingPaused && pauseEndTime && (
              <View style={[styles.pauseStatus, { 
                borderColor: theme.cardBorder || '#ff9800',
                backgroundColor: theme.cardBg || 'rgba(255, 152, 0, 0.1)',
              }]}>
                <Ionicons name="pause-circle" size={20} color={theme.textPrimary || "#ff9800"} />
                <Text style={[styles.pauseText, { color: theme.textPrimary || '#fff' }]}>
                  Paused until {new Date(pauseEndTime).toLocaleTimeString()}
                </Text>
              </View>
            )}

            {/* Select Apps Button */}
            <TouchableOpacity
              style={[styles.selectAppsButton, { 
                backgroundColor: isBlockingActive ? accentColor + '15' : '#2a2a2a',
                borderColor: isBlockingActive ? accentColor + '50' : '#444',
                opacity: isBlockingActive ? 1 : 0.5,
                marginTop: 12,
              }]}
              onPress={handleSelectApps}
              disabled={!isBlockingActive}
            >
              <Ionicons 
                name="apps-outline" 
                size={18} 
                color={isBlockingActive ? accentColor : '#555'} 
              />
              <Text style={[styles.selectAppsButtonText, { 
                color: isBlockingActive ? accentColor : '#555' 
              }]}>
                SELECT APPS
              </Text>
              <Ionicons 
                name="chevron-forward" 
                size={18} 
                color={isBlockingActive ? accentColor : '#555'} 
              />
            </TouchableOpacity>

          </View>
          )}
        </View>

        {/* Unblock Session Timer - Collapsible */}
        <TouchableOpacity 
          activeOpacity={0.8}
          onPress={() => {
            if (!isSessionActive) {
              Haptics.selectionAsync();
              setUnblockContainerExpanded(!unblockContainerExpanded);
            }
          }}
          style={{
            width: '100%',
            maxWidth: 720,
            backgroundColor: isSessionActive ? 'rgba(76, 175, 80, 0.1)' : (theme.cardBg || 'rgba(0, 0, 0, 0.3)'),
            borderRadius: 12,
            padding: 16,
            marginTop: 16,
            marginBottom: 16,
            borderWidth: 2,
            borderColor: isSessionActive ? '#4CAF50' : accentColor + '40',
          }}>
          {/* Header */}
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: isSessionActive ? '#4CAF50' + '30' : accentColor + '20',
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: 12,
            }}>
              <Ionicons 
                name={isSessionActive ? "lock-open" : "time-outline"} 
                size={20} 
                color={isSessionActive ? '#4CAF50' : accentColor} 
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ 
                color: isSessionActive ? '#4CAF50' : accentColor, 
                fontSize: 14, 
                fontWeight: '700',
                fontFamily: 'Orbitron_700Bold',
                letterSpacing: 1,
              }}>
                {isSessionActive ? 'APPS UNBLOCKED' : 'UNBLOCK TIME'}
              </Text>
              <Text style={{ color: isSessionActive ? '#4CAF50' + 'AA' : (theme.textSecondary || 'rgba(255, 255, 255, 0.4)'), fontSize: 11, marginTop: 2 }}>
                {isSessionActive ? 'Earned from completing routines' : 'Tap to set unblock duration'}
              </Text>
            </View>
            {isSessionActive ? (
              <View style={{
                backgroundColor: '#4CAF50' + '20',
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 12,
              }}>
                <Text style={{ color: '#4CAF50', fontSize: 10, fontWeight: '700' }}>
                  ACTIVE
                </Text>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ 
                  color: accentColor, 
                  fontSize: 18, 
                  fontWeight: '700',
                  fontFamily: 'Orbitron_700Bold',
                }}>
                  {minutesToUnlock}m
                </Text>
                <Ionicons 
                  name={unblockContainerExpanded ? "chevron-up" : "chevron-down"} 
                  size={20} 
                  color={accentColor} 
                />
              </View>
            )}
          </View>

          {isSessionActive && sessionRemainingSeconds > 0 ? (
            <>
              {/* Countdown Timer */}
              <View style={{
                backgroundColor: 'rgba(0, 0, 0, 0.3)',
                borderRadius: 10,
                padding: 16,
                alignItems: 'center',
                marginTop: 12,
                marginBottom: 12,
              }}>
                <Text style={{ 
                  color: '#4CAF50', 
                  fontSize: 42, 
                  fontWeight: '900',
                  fontFamily: 'Orbitron_900Black',
                  letterSpacing: 2,
                }}>
                  {formatBlockerTime(sessionRemainingSeconds)}
                </Text>
                <Text style={{ color: 'rgba(255, 255, 255, 0.4)', fontSize: 11, marginTop: 4, letterSpacing: 1 }}>
                  TIME REMAINING
                </Text>
              </View>

              {/* Progress Bar */}
              <View style={{
                height: 6,
                backgroundColor: 'rgba(0, 0, 0, 0.3)',
                borderRadius: 3,
                overflow: 'hidden',
                marginBottom: 12,
              }}>
                <View style={{
                  height: '100%',
                  backgroundColor: '#4CAF50',
                  width: `${Math.min(100, (sessionRemainingSeconds / (parseInt(minutesToUnlock) * 60 || 300)) * 100)}%`,
                  borderRadius: 3,
                }} />
              </View>

              {/* Action Buttons */}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#4CAF50' + '20',
                    paddingVertical: 12,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: '#4CAF50' + '50',
                    gap: 6,
                  }}
                  onPress={handleExtendSession}
                >
                  <Ionicons name="add-circle-outline" size={18} color="#4CAF50" />
                  <Text style={{ color: '#4CAF50', fontSize: 12, fontWeight: '700' }}>
                    EXTEND +5 MIN
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={{
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#ff4444' + '15',
                    paddingVertical: 12,
                    borderRadius: 8,
                    borderWidth: 1,
                    borderColor: '#ff4444' + '50',
                    gap: 6,
                  }}
                  onPress={handleEndSession}
                >
                  <Ionicons name="lock-closed" size={18} color="#ff4444" />
                  <Text style={{ color: '#ff4444', fontSize: 12, fontWeight: '700' }}>
                    END EARLY
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          ) : unblockContainerExpanded ? (
            <>
              {/* Expanded State - Duration Selection */}
              <View style={{
                backgroundColor: 'rgba(0, 0, 0, 0.3)',
                borderRadius: 10,
                padding: 16,
                marginTop: 12,
                marginBottom: 12,
              }}>
                {/* Duration Display */}
                <View style={{ alignItems: 'center', marginBottom: 16 }}>
                  <Text style={{ 
                    color: minutesToUnlock === '0.33' ? '#ff6b6b' : accentColor, 
                    fontSize: 42, 
                    fontWeight: '900',
                    fontFamily: 'Orbitron_900Black',
                    letterSpacing: 2,
                  }}>
                    {minutesToUnlock === '0.33' ? '0:20' : `${minutesToUnlock}:00`}
                  </Text>
                  <Text style={{ color: 'rgba(255, 255, 255, 0.4)', fontSize: 11, marginTop: 4, letterSpacing: 1 }}>
                    {minutesToUnlock === '0.33' ? '⚠️ TEST MODE' : 'UNBLOCK DURATION'}
                  </Text>
                </View>

                {/* Quick Select Buttons */}
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {/* 20 second test option */}
                  <TouchableOpacity
                    style={{
                      paddingVertical: 10,
                      paddingHorizontal: 12,
                      borderRadius: 8,
                      borderWidth: 2,
                      borderColor: minutesToUnlock === '0.33' ? '#ff6b6b' : 'rgba(255, 255, 255, 0.2)',
                      backgroundColor: minutesToUnlock === '0.33' ? '#ff6b6b30' : 'transparent',
                      alignItems: 'center',
                    }}
                    onPress={() => setMinutesToUnlock('0.33')}
                  >
                    <Text style={{ 
                      color: minutesToUnlock === '0.33' ? '#ff6b6b' : 'rgba(255, 255, 255, 0.6)',
                      fontSize: 12,
                      fontWeight: '700',
                      fontFamily: 'Orbitron_700Bold',
                    }}>
                      20s
                    </Text>
                  </TouchableOpacity>
                  {[5, 10, 15, 30].map((mins) => (
                    <TouchableOpacity
                      key={mins}
                      style={{
                        flex: 1,
                        paddingVertical: 10,
                        borderRadius: 8,
                        borderWidth: 2,
                        borderColor: minutesToUnlock === String(mins) ? accentColor : 'rgba(255, 255, 255, 0.2)',
                        backgroundColor: minutesToUnlock === String(mins) ? accentColor + '30' : 'transparent',
                        alignItems: 'center',
                      }}
                      onPress={() => setMinutesToUnlock(String(mins))}
                    >
                      <Text style={{ 
                        color: minutesToUnlock === String(mins) ? accentColor : 'rgba(255, 255, 255, 0.6)',
                        fontSize: 14,
                        fontWeight: '700',
                        fontFamily: 'Orbitron_700Bold',
                      }}>
                        {mins}m
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* Save Unblock Duration Button */}
                <TouchableOpacity
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: accentColor + '20',
                    paddingVertical: 14,
                    borderRadius: 8,
                    borderWidth: 2,
                    borderColor: accentColor,
                    gap: 8,
                    marginTop: 12,
                  }}
                  onPress={async () => {
                    try {
                      // Save to both keys to keep them in sync
                      await AsyncStorage.setItem('unblockMinutes', minutesToUnlock);
                      await AsyncStorage.setItem('routineRewardMinutes', minutesToUnlock);
                      const durationText = minutesToUnlock === '0.33' ? '20 seconds (TEST MODE)' : `${minutesToUnlock} minutes`;
                      Alert.alert(
                        '✅ Saved!',
                        `Unblock duration set to ${durationText}.\n\nWhen you complete a routine, your apps will be unblocked for this duration.`
                      );
                    } catch (e) {
                      console.error('Error saving unblock minutes:', e);
                      Alert.alert('Error', 'Failed to save unblock duration');
                    }
                  }}
                >
                  <Ionicons name="save" size={20} color={accentColor} />
                  <Text style={{ 
                    color: accentColor, 
                    fontSize: 14, 
                    fontWeight: '700',
                    fontFamily: 'Orbitron_700Bold',
                    letterSpacing: 1,
                  }}>
                    SAVE DURATION
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          ) : null}
        </TouchableOpacity>

        {/* Top Ten App Blocks Today - Collapsible Section with Live Timer */}
        {(() => {
          // Determine if currently blocking
          const isCurrentlyBlocking = isBlockingActive && !isSessionActive && !blockingPaused;
          
          // 🔍 DEBUG: Log the values for troubleshooting
          console.log('🏆 [APP_BLOCKS_TODAY] Rendering:', {
            isBlockingActive,
            isSessionActive,
            blockingPaused,
            isCurrentlyBlocking,
            currentBlockWindowSeconds,
            topBlockWindowsCount: topBlockWindows?.length || 0
          });
          
          // Create current timer entry if blocking (use currentBlockWindowSeconds, not daily total)
          const currentTimerEntry = isCurrentlyBlocking && currentBlockWindowSeconds > 0 ? {
            id: 'current-live',
            durationSeconds: currentBlockWindowSeconds,
            startTime: null,
            endTime: null,
            isCurrent: true,
          } : null;

          // Merge current timer with historical data (no limit - show all)
          let mergedLeaderboard = [...topBlockWindows];
          
          if (currentTimerEntry) {
            // Find where current timer would rank
            let insertIndex = mergedLeaderboard.findIndex(item => currentBlockWindowSeconds > item.durationSeconds);
            if (insertIndex === -1) {
              insertIndex = mergedLeaderboard.length; // Add at end if smaller than all
            }
            
            // Insert at the correct position (no limit)
            mergedLeaderboard.splice(insertIndex, 0, currentTimerEntry);
          }

          // Re-assign ranks
          mergedLeaderboard = mergedLeaderboard.map((item, idx) => ({
            ...item,
            rank: idx + 1,
          }));

          // Animated styles for pulsating border effect
          const animatedBorderOpacity = leaderboardPulseAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [0.4, 1],
          });

          const formatDuration = (seconds) => {
            const hours = Math.floor(seconds / 3600);
            const mins = Math.floor((seconds % 3600) / 60);
            const secs = seconds % 60;
            if (hours > 0) {
              return `${hours}h ${mins}m ${secs}s`;
            } else if (mins > 0) {
              return `${mins}m ${secs}s`;
            }
            return `${secs}s`;
          };

          const formatTimeOfDay = (date) => {
            if (!date) return '--:--';
            return date.toLocaleTimeString('en-US', { 
              hour: 'numeric', 
              minute: '2-digit',
              hour12: true 
            });
          };

          const getRankColor = (rank) => {
            if (rank === 1) return '#FFD700'; // Gold
            if (rank === 2) return '#C0C0C0'; // Silver
            if (rank === 3) return '#CD7F32'; // Bronze
            return accentColor;
          };

          const getRankIcon = (rank) => {
            if (rank === 1) return 'trophy';
            if (rank === 2) return 'medal';
            if (rank === 3) return 'ribbon';
            return null;
          };

          return (
            <TouchableOpacity
              style={[styles.collapsibleSection, {
                borderColor: theme.cardBorder || accentColor + '60',
                backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.4)',
              }]}
              onPress={() => {
                Haptics.selectionAsync();
                setTopBlockWindowsExpanded(!topBlockWindowsExpanded);
              }}
              activeOpacity={0.7}
            >
              <View style={styles.sectionHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Ionicons name="trophy" size={20} color={accentColor} />
                  <Text style={[styles.sectionHeaderTitle, { color: accentColor }]}>
                    APP BLOCKS TODAY
                  </Text>
                </View>
                <Ionicons 
                  name={topBlockWindowsExpanded ? "chevron-up" : "chevron-down"} 
                  size={20} 
                  color={accentColor} 
                />
              </View>

              {topBlockWindowsExpanded && (
                <View style={styles.sectionContent}>
                  {loadingTopBlockWindows ? (
                    <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                      <Text style={{ color: theme.textSecondary || 'rgba(255, 255, 255, 0.6)', fontSize: 13 }}>
                        Loading...
                      </Text>
                    </View>
                  ) : mergedLeaderboard.length === 0 ? (
                    <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                      <Ionicons name="shield-outline" size={32} color={theme.textSecondary || 'rgba(255, 255, 255, 0.4)'} />
                      <Text style={{ 
                        color: theme.textSecondary || 'rgba(255, 255, 255, 0.6)', 
                        fontSize: 13, 
                        marginTop: 10,
                        textAlign: 'center',
                      }}>
                        {isCurrentlyBlocking 
                          ? 'Keep blocking to set your first record!'
                          : 'No app block windows recorded today.\nStart blocking to see your progress!'}
                      </Text>
                    </View>
                  ) : (
                    mergedLeaderboard.map((window, index) => {
                      if (window.isCurrent) {
                        // Animated background opacity for breathing effect
                        const animatedBgOpacity = leaderboardPulseAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.08, 0.25],
                        });
                        
                        // Render pulsating current timer row
                        return (
                          <Animated.View 
                            key="current-live-timer"
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              paddingVertical: 14,
                              paddingHorizontal: 12,
                              backgroundColor: leaderboardPulseAnim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [accentColor + '12', accentColor + '35'],
                              }),
                              borderRadius: 12,
                              marginBottom: 8,
                              borderWidth: 2,
                              borderColor: accentColor,
                              transform: [{
                                scale: leaderboardPulseAnim.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [1, 1.02],
                                }),
                              }],
                            }}
                          >
                            {/* Rank Badge */}
                            <View style={{
                              width: 36,
                              height: 36,
                              borderRadius: 18,
                              backgroundColor: accentColor + '25',
                              borderWidth: 2,
                              borderColor: accentColor + '70',
                              alignItems: 'center',
                              justifyContent: 'center',
                              marginRight: 12,
                            }}>
                              {getRankIcon(window.rank) ? (
                                <Ionicons name={getRankIcon(window.rank)} size={16} color={accentColor} />
                              ) : (
                                <Text style={{ 
                                  color: accentColor, 
                                  fontSize: 14, 
                                  fontWeight: '900',
                                  fontFamily: 'Orbitron_900Black',
                                }}>
                                  {window.rank}
                                </Text>
                              )}
                            </View>

                            {/* Duration & Live indicator */}
                            <View style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Ionicons name="flash" size={14} color={accentColor} />
                                <Text style={{ 
                                  color: accentColor, 
                                  fontSize: 11, 
                                  fontWeight: '700',
                                  fontFamily: 'Orbitron_700Bold',
                                  letterSpacing: 1,
                                }}>
                                  CURRENT SESSION
                                </Text>
                              </View>
                              <Text style={{ 
                                color: accentColor, 
                                fontSize: 20, 
                                fontWeight: '900',
                                fontFamily: 'Orbitron_900Black',
                              }}>
                                {formatDuration(currentBlockWindowSeconds)}
                              </Text>
                              <Text style={{ 
                                color: accentColor + 'AA', 
                                fontSize: 10, 
                                marginTop: 2,
                                fontWeight: '600',
                              }}>
                                {window.rank === 1 ? '🔥 NEW RECORD!' : `Beat #${window.rank - 1} to rank up!`}
                              </Text>
                            </View>
                          </Animated.View>
                        );
                      }

                      // Render normal historical row
                      return (
                        <View 
                          key={window.id}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            paddingVertical: 12,
                            paddingHorizontal: 10,
                            backgroundColor: window.rank === 1 && !currentTimerEntry ? getRankColor(1) + '15' : 'transparent',
                            borderRadius: 8,
                            marginBottom: index === mergedLeaderboard.length - 1 ? 0 : 8,
                            borderWidth: window.rank <= 3 ? 1 : 0,
                            borderColor: getRankColor(window.rank) + '40',
                          }}
                        >
                          {/* Rank Badge */}
                          <View style={{
                            width: 32,
                            height: 32,
                            borderRadius: 16,
                            backgroundColor: getRankColor(window.rank) + '25',
                            borderWidth: 2,
                            borderColor: getRankColor(window.rank),
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginRight: 12,
                          }}>
                            {getRankIcon(window.rank) ? (
                              <Ionicons name={getRankIcon(window.rank)} size={14} color={getRankColor(window.rank)} />
                            ) : (
                              <Text style={{ 
                                color: getRankColor(window.rank), 
                                fontSize: 12, 
                                fontWeight: '900',
                                fontFamily: 'Orbitron_900Black',
                              }}>
                                {window.rank}
                              </Text>
                            )}
                          </View>

                          {/* Duration */}
                          <View style={{ flex: 1 }}>
                            <Text style={{ 
                              color: theme.textPrimary || '#fff', 
                              fontSize: 16, 
                              fontWeight: '700',
                              fontFamily: 'Orbitron_700Bold',
                            }}>
                              {formatDuration(window.durationSeconds)}
                            </Text>
                            <Text style={{ 
                              color: theme.textSecondary || 'rgba(255, 255, 255, 0.5)', 
                              fontSize: 11, 
                              marginTop: 2,
                            }}>
                              {formatTimeOfDay(window.startTime)} → {formatTimeOfDay(window.endTime)}
                            </Text>
                          </View>

                          {/* Shield Icon */}
                          <Ionicons name="shield-checkmark" size={18} color={getRankColor(window.rank) + '80'} />
                        </View>
                      );
                    })
                  )}
                </View>
              )}
            </TouchableOpacity>
          );
        })()}

        {/* Top Ten App Block Days All Time - Collapsible Section */}
        {(() => {
          const formatDuration = (seconds) => {
            const hours = Math.floor(seconds / 3600);
            const mins = Math.floor((seconds % 3600) / 60);
            const secs = seconds % 60;
            if (hours > 0) {
              return `${hours}h ${mins}m ${secs}s`;
            } else if (mins > 0) {
              return `${mins}m ${secs}s`;
            }
            return `${secs}s`;
          };

          const formatDate = (date) => {
            if (!date) return '--/--';
            return date.toLocaleDateString('en-US', { 
              month: 'short', 
              day: 'numeric',
              year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
            });
          };

          const formatTimeOfDay = (date) => {
            if (!date) return '--:--';
            return date.toLocaleTimeString('en-US', { 
              hour: 'numeric', 
              minute: '2-digit',
              hour12: true 
            });
          };

          const getRankColor = (rank) => {
            if (rank === 1) return '#FFD700'; // Gold
            if (rank === 2) return '#C0C0C0'; // Silver
            if (rank === 3) return '#CD7F32'; // Bronze
            return accentColor;
          };

          const getRankIcon = (rank) => {
            if (rank === 1) return 'trophy';
            if (rank === 2) return 'medal';
            if (rank === 3) return 'ribbon';
            return null;
          };

          // Get today's date string for comparison
          const today = new Date();
          const todayStr = today.toISOString().split('T')[0];
          
          // Get today's total blocked seconds from blockingStats (live value)
          const todayBlockedSeconds = blockingStats?.blockedSeconds || 0;
          
          // Check if today already exists in the historical data
          const todayExistsInHistory = topBlockWindowsAllTime.some(day => day.date === todayStr);
          
          // Create today's entry if we have blocked time and it's not already in history
          const todayEntry = todayBlockedSeconds > 0 && !todayExistsInHistory ? {
            id: 'today-live',
            date: todayStr,
            durationSeconds: todayBlockedSeconds,
            sessionCount: topBlockWindows?.length || 0, // Use today's session count
            isToday: true,
          } : null;
          
          // If today exists in history, update it with live value
          let mergedDaysList = topBlockWindowsAllTime.map(day => {
            if (day.date === todayStr) {
              return {
                ...day,
                durationSeconds: todayBlockedSeconds, // Use live value
                isToday: true,
              };
            }
            return day;
          });
          
          // Add today's entry if it doesn't exist in history
          if (todayEntry) {
            // Find where today would rank
            let insertIndex = mergedDaysList.findIndex(day => todayBlockedSeconds > day.durationSeconds);
            if (insertIndex === -1) {
              insertIndex = mergedDaysList.length; // Add at end if smaller than all
            }
            mergedDaysList.splice(insertIndex, 0, todayEntry);
          }
          
          // Re-sort by duration (descending) and re-assign ranks, limit to top 10
          mergedDaysList = mergedDaysList
            .sort((a, b) => b.durationSeconds - a.durationSeconds)
            .slice(0, 10)
            .map((day, idx) => ({
              ...day,
              rank: idx + 1,
            }));

          return (
            <TouchableOpacity
              style={[styles.collapsibleSection, {
                borderColor: theme.cardBorder || accentColor + '60',
                backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.4)',
                marginTop: 12,
              }]}
              onPress={() => {
                Haptics.selectionAsync();
                setTopBlockWindowsAllTimeExpanded(!topBlockWindowsAllTimeExpanded);
              }}
              activeOpacity={0.7}
            >
              <View style={styles.sectionHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Ionicons name="calendar" size={20} color={accentColor} />
                  <Text style={[styles.sectionHeaderTitle, { color: accentColor }]}>
                    TOP TEN APP BLOCK DAYS
                  </Text>
                </View>
                <Ionicons 
                  name={topBlockWindowsAllTimeExpanded ? "chevron-up" : "chevron-down"} 
                  size={20} 
                  color={accentColor} 
                />
              </View>

              {topBlockWindowsAllTimeExpanded && (
                <View style={styles.sectionContent}>
                  {loadingTopBlockWindowsAllTime ? (
                    <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                      <Text style={{ color: theme.textSecondary || 'rgba(255, 255, 255, 0.6)', fontSize: 13 }}>
                        Loading...
                      </Text>
                    </View>
                  ) : mergedDaysList.length === 0 ? (
                    <View style={{ alignItems: 'center', paddingVertical: 20 }}>
                      <Ionicons name="calendar-outline" size={32} color={theme.textSecondary || 'rgba(255, 255, 255, 0.4)'} />
                      <Text style={{ 
                        color: theme.textSecondary || 'rgba(255, 255, 255, 0.6)', 
                        fontSize: 13, 
                        marginTop: 10,
                        textAlign: 'center',
                      }}>
                        No app block days recorded yet.{'\n'}Start blocking to build your best days!
                      </Text>
                    </View>
                  ) : (
                    mergedDaysList.map((day, index) => {
                      // Check if this is today's live entry
                      if (day.isToday) {
                        return (
                          <Animated.View 
                            key={day.id || `today-${day.date}`}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              paddingVertical: 14,
                              paddingHorizontal: 12,
                              backgroundColor: accentColor + '20',
                              borderRadius: 10,
                              marginBottom: index === mergedDaysList.length - 1 ? 0 : 8,
                              borderWidth: 2,
                              borderColor: accentColor + '60',
                              transform: [{
                                scale: leaderboardPulseAnim.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [1, 1.01],
                                }),
                              }],
                            }}
                          >
                            {/* Rank Badge */}
                            <View style={{
                              width: 36,
                              height: 36,
                              borderRadius: 18,
                              backgroundColor: accentColor + '25',
                              borderWidth: 2,
                              borderColor: accentColor + '70',
                              alignItems: 'center',
                              justifyContent: 'center',
                              marginRight: 12,
                            }}>
                              {getRankIcon(day.rank) ? (
                                <Ionicons name={getRankIcon(day.rank)} size={16} color={accentColor} />
                              ) : (
                                <Text style={{ 
                                  color: accentColor, 
                                  fontSize: 14, 
                                  fontWeight: '900',
                                  fontFamily: 'Orbitron_900Black',
                                }}>
                                  {day.rank}
                                </Text>
                              )}
                            </View>

                            {/* Duration & Live indicator */}
                            <View style={{ flex: 1 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                <Ionicons name="flash" size={14} color={accentColor} />
                                <Text style={{ 
                                  color: accentColor, 
                                  fontSize: 11, 
                                  fontWeight: '700',
                                  fontFamily: 'Orbitron_700Bold',
                                  letterSpacing: 1,
                                }}>
                                  TODAY (LIVE)
                                </Text>
                              </View>
                              <Text style={{ 
                                color: accentColor, 
                                fontSize: 18, 
                                fontWeight: '900',
                                fontFamily: 'Orbitron_900Black',
                              }}>
                                {formatDuration(blockingStats?.blockedSeconds || 0)}
                              </Text>
                              <Text style={{ 
                                color: accentColor + 'AA', 
                                fontSize: 10, 
                                marginTop: 2,
                                fontWeight: '600',
                              }}>
                                {day.rank === 1 ? '🔥 NEW RECORD DAY!' : `Beat #${day.rank - 1} to rank up!`}
                              </Text>
                            </View>

                            {/* Pulsing Live Indicator */}
                            <Animated.View style={{
                              width: 10,
                              height: 10,
                              borderRadius: 5,
                              backgroundColor: accentColor,
                              opacity: leaderboardPulseAnim.interpolate({
                                inputRange: [0, 1],
                                outputRange: [0.4, 1],
                              }),
                            }} />
                          </Animated.View>
                        );
                      }

                      // Render normal historical day row
                      return (
                        <View 
                          key={day.id}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            paddingVertical: 12,
                            paddingHorizontal: 10,
                            backgroundColor: day.rank === 1 ? getRankColor(1) + '15' : 'transparent',
                            borderRadius: 8,
                            marginBottom: index === mergedDaysList.length - 1 ? 0 : 8,
                            borderWidth: day.rank <= 3 ? 1 : 0,
                            borderColor: getRankColor(day.rank) + '40',
                          }}
                        >
                          {/* Rank Badge */}
                          <View style={{
                            width: 32,
                            height: 32,
                            borderRadius: 16,
                            backgroundColor: getRankColor(day.rank) + '25',
                            borderWidth: 2,
                            borderColor: getRankColor(day.rank),
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginRight: 12,
                          }}>
                            {getRankIcon(day.rank) ? (
                              <Ionicons name={getRankIcon(day.rank)} size={14} color={getRankColor(day.rank)} />
                            ) : (
                              <Text style={{ 
                                color: getRankColor(day.rank), 
                                fontSize: 12, 
                                fontWeight: '900',
                                fontFamily: 'Orbitron_900Black',
                              }}>
                                {day.rank}
                              </Text>
                            )}
                          </View>

                          {/* Total Duration & Date */}
                          <View style={{ flex: 1 }}>
                            <Text style={{ 
                              color: theme.textPrimary || '#fff', 
                              fontSize: 16, 
                              fontWeight: '700',
                              fontFamily: 'Orbitron_700Bold',
                            }}>
                              {formatDuration(day.durationSeconds)}
                            </Text>
                            <Text style={{ 
                              color: theme.textSecondary || 'rgba(255, 255, 255, 0.5)', 
                              fontSize: 11, 
                              marginTop: 2,
                            }}>
                              {formatDate(day.date)} • {day.sessionCount} block session{day.sessionCount !== 1 ? 's' : ''}
                            </Text>
                          </View>

                          {/* Calendar Icon */}
                          <Ionicons name="calendar" size={18} color={getRankColor(day.rank) + '80'} />
                        </View>
                      );
                    })
                  )}
                </View>
              )}
            </TouchableOpacity>
          );
        })()}
    </>
  );
};

  const renderActiveView = () => (
    <>
      {/* Active Timer Display */}
      <View style={[styles.activeTimerCard, { 
        borderColor: theme.cardBorder || '#fff',
        backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.3)',
      }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="timer" size={18} color={theme.textSecondary || '#fff' + '80'} style={{ marginRight: 8 }} />
          <Text style={[styles.activeLabel, { color: theme.textSecondary || '#fff' + '80' }]}>
            SESSION ACTIVE
          </Text>
        </View>
        
        <View style={styles.timerDisplay}>
          <Text style={[styles.timerValue, { color: theme.textPrimary || '#fff' }]}>
            {String(timeRemaining.minutes).padStart(2, '0')}
          </Text>
          <Text style={[styles.timerColon, { color: theme.textPrimary || '#fff' }]}>:</Text>
          <Text style={[styles.timerValue, { color: theme.textPrimary || '#fff' }]}>
            {String(timeRemaining.seconds).padStart(2, '0')}
          </Text>
        </View>

        <Text style={[styles.timerSubtext, { color: '#fff' + '60' }]}>
          TIME REMAINING
        </Text>

        {/* Progress Bar */}
        <View style={[styles.progressBar, { backgroundColor: '#fff' + '20' }]}>
          <View 
            style={[styles.progressFill, { 
              backgroundColor: '#fff',
              width: `${(sessionRemainingSeconds / (parseInt(minutesToUnlock) * 60)) * 100}%`
            }]} 
          />
        </View>
      </View>

      {/* Session Controls */}
      <TouchableOpacity
        style={[styles.extendButton, { 
          backgroundColor: '#fff' + '30',
          borderColor: '#fff'
        }]}
        onPress={handleExtendSession}
      >
        <Ionicons name="add-circle-outline" size={24} color={'#fff'} />
        <Text style={[styles.extendButtonText, { color: '#fff' }]}>
          EXTEND SESSION
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.endButton, { 
          backgroundColor: 'rgba(255,80,80,0.2)',
          borderColor: '#ff5050'
        }]}
        onPress={handleEndSession}
      >
        <Ionicons name="stop-circle-outline" size={24} color="#ff5050" />
        <Text style={[styles.endButtonText, { color: '#ff5050' }]}>
          END SESSION EARLY
        </Text>
      </TouchableOpacity>

      {/* Motivational Tip */}
      <View style={[styles.tipCard, { 
        borderColor: theme.cardBorder || '#fff' + '40',
        backgroundColor: theme.cardBg || 'rgba(0, 0, 0, 0.3)',
      }]}>
        <Ionicons name="bulb" size={24} color={theme.textPrimary || '#fff'} style={{ marginRight: 12 }} />
        <Text style={[styles.tipText, { color: theme.textSecondary || '#fff' + '80' }]}>
          Complete more actions to extend your session without waiting!
        </Text>
      </View>

      {/* Today's Stats in Active View */}
      <View style={styles.compactStatsRow}>
        <View style={styles.compactStat}>
          <Text style={[styles.compactStatValue, { color: '#fff' }]}>
            {todayStats.minutesEarned}
          </Text>
          <Text style={[styles.compactStatLabel, { color: '#fff' + '60' }]}>
            Earned
          </Text>
        </View>
        <View style={styles.compactStat}>
          <Text style={[styles.compactStatValue, { color: '#fff' }]}>
            {todayStats.actionsCompleted}
          </Text>
          <Text style={[styles.compactStatLabel, { color: '#fff' + '60' }]}>
            Actions
          </Text>
        </View>
        <View style={styles.compactStat}>
          <Text style={[styles.compactStatValue, { color: '#fff' }]}>
            {todayStats.routinesCompleted}
          </Text>
          <Text style={[styles.compactStatLabel, { color: '#fff' + '60' }]}>
            Routines
          </Text>
        </View>
        <View style={styles.compactStat}>
          <Text style={[styles.compactStatValue, { color: '#fff' }]}>
            {(() => {
              const pickups = todayStats.phonePickups || 0;
              if (pickups <= 1) return '--';
              
              // Calculate time since first pickup of the day
              // Assuming first pickup was at midnight or app first opened today
              const now = Date.now();
              const firstPickupTime = todayStats.firstPickupTime || now;
              const elapsedMinutes = Math.floor((now - firstPickupTime) / (1000 * 60));
              
              // Average time between pickups
              const avgMinutes = Math.round(elapsedMinutes / (pickups - 1));
              return avgMinutes > 0 ? avgMinutes : '--';
            })()}m
          </Text>
          <Text style={[styles.compactStatLabel, { color: '#fff' + '60', fontSize: 10 }]}>
            Avg Between{'\n'}Pickups
          </Text>
        </View>
      </View>
    </>
  );

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.screen}>
        {/* Fixed Header */}
        <View style={styles.fixedHeader}>
          <View style={[styles.headerContent, { 
            borderColor: accentColor,
            shadowColor: accentColor,
            backgroundColor: theme.cardBg || 'rgba(26, 26, 26, 0.85)',
          }]}>
            <Text style={[styles.headerTitle, { 
              color: accentColor,
              textShadowColor: accentColor + '99',
            }]}>
              APP BLOCKER
            </Text>
            {/* Header Right Buttons */}
            <View style={styles.headerRightButtons}>
              {/* Help/Tutorial Button */}
              <TouchableOpacity
                onPress={handleHelpPress}
                activeOpacity={0.7}
                style={styles.headerIconButton}
              >
                <FontAwesome5 
                  name="question-circle" 
                  size={22} 
                  color={accentColor} 
                />
              </TouchableOpacity>
            </View>
          </View>
          {/* Game Mode Options - HIDDEN - Only Screen Time mode available for now */}
          {/* {!isSessionActive && renderGameModeOptions()} */}
        </View>

        {/* Scrollable Content */}
        <ScrollView 
          ref={scrollViewRef}
          contentContainerStyle={styles.container}
          showsVerticalScrollIndicator={false}
        >
          {isSessionActive 
            ? renderActiveView() 
            : gameMode === 'money' 
            ? renderMoneyView() 
            : gameMode === 'vice'
            ? renderViceView()
            : renderMainView()}
        </ScrollView>
        <CustomAlert
          visible={alertVisible}
          title={alertConfig.title}
          message={alertConfig.message}
          buttons={alertConfig.buttons}
          onClose={() => setAlertVisible(false)}
          accentColor={accentColor}
          backgroundColor={isLightTheme ? '#f5f5f5' : '#0a0a0a'}
          isLightTheme={isLightTheme}
        />
      </View>

      {/* App Blocking Modal */}
      {showBlocker && (
        <Modal
          visible={showBlocker}
          animationType="fade"
          transparent={false}
          onRequestClose={dismissBlocker}
        >
          <View style={styles.blockerContainer}>
            <View style={styles.blockerHeader}>
              <Ionicons name="lock-closed" size={80} color="#ff4444" />
            </View>

            <View style={styles.blockerContent}>
              <Text style={styles.blockerTitle}>App Blocked</Text>
              <Text style={styles.blockerSubtitle}>
                {currentBlockedApp || 'This app'} is currently blocked
              </Text>
              <Text style={styles.blockerDescription}>
                Complete actions or routines to earn rewards and unlock your apps.
              </Text>

              {/* Game Mode Selector */}
              <View style={styles.gameModeSelector}>
                <Text style={styles.gameModeLabel}>REWARD TYPE</Text>
                <View style={styles.gameModeButtons}>
                  <TouchableOpacity
                    style={[
                      styles.gameModeButton,
                      gameMode === 'screentime' && styles.gameModeButtonActive
                    ]}
                    onPress={() => handleSaveGameMode('screentime')}
                  >
                    <Ionicons 
                      name="time-outline" 
                      size={16} 
                      color={gameMode === 'screentime' ? '#fff' : '#666'} 
                      style={{ marginRight: 6 }}
                    />
                    <Text style={[
                      styles.gameModeButtonText,
                      gameMode === 'screentime' && styles.gameModeButtonTextActive
                    ]}>
                      SCREEN TIME
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.gameModeButton,
                      gameMode === 'money' && styles.gameModeButtonActive
                    ]}
                    onPress={() => handleSaveGameMode('money')}
                  >
                    <Ionicons 
                      name="cash-outline" 
                      size={16} 
                      color={gameMode === 'money' ? '#fff' : '#666'} 
                      style={{ marginRight: 6 }}
                    />
                    <Text style={[
                      styles.gameModeButtonText,
                      gameMode === 'money' && styles.gameModeButtonTextActive
                    ]}>
                      MONEY
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.bankedDisplay}>
                <Ionicons 
                  name="play-circle" 
                  size={32} 
                  color="#00ff00" 
                />
                <Text style={styles.bankedLabel}>Ready to Unlock?</Text>
                <Text style={styles.bankedValue}>
                  Start a session anytime
                </Text>
              </View>
            </View>

            <View style={styles.blockerActions}>
              <TouchableOpacity 
                style={styles.unlockButton}
                onPress={async () => {
                  const result = await startSession(30);
                  if (result.success) {
                    dismissBlocker();
                  }
                }}
              >
                <Ionicons name="unlock" size={20} color="#000" />
                <Text style={styles.unlockButtonText}>START SESSION</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.dismissButton}
                onPress={dismissBlocker}
              >
                <Text style={styles.dismissButtonText}>Go Back</Text>
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 40 }}>
              <Ionicons name="fitness" size={16} color="#666" style={{ marginRight: 6 }} />
              <Text style={[styles.blockerFooter, { marginBottom: 0 }]}>Stay focused on your goals</Text>
            </View>
          </View>
        </Modal>
      )}

      {/* App Blocker Help Modal - Slideshow */}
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
                borderColor: isPastelTheme ? '#6b3fa0' : accentColor,
                backgroundColor: theme?.cardBg || '#1a1a1a',
                shadowColor: isPastelTheme ? '#6b3fa0' : accentColor,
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
              style={[styles.helpCloseButton, { backgroundColor: isPastelTheme ? '#6b3fa0' : accentColor }]}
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
                      backgroundColor: index === currentHelpSlide ? (isPastelTheme ? '#6b3fa0' : accentColor) : (theme?.textSecondary || '#888') + '50',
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
              <View style={[styles.helpSlideIconContainer, { borderColor: isPastelTheme ? '#6b3fa0' : accentColor, backgroundColor: theme?.cardBg || '#1a1a1a' }]}>
                <Ionicons name={helpSlides[currentHelpSlide].icon} size={32} color={isPastelTheme ? '#6b3fa0' : accentColor} />
              </View>

              <View style={[styles.helpTitleBubble, { borderColor: isPastelTheme ? '#6b3fa0' : accentColor, backgroundColor: theme?.cardBg || '#1a1a1a' }]}>
                <Text style={[styles.helpSlideTitle, { color: isPastelTheme ? '#6b3fa0' : accentColor }]}>
                  {helpSlides[currentHelpSlide].title}
                </Text>
              </View>

              <View style={[styles.helpDescriptionBubble, { borderColor: (isPastelTheme ? '#6b3fa0' : accentColor) + '40', backgroundColor: theme?.cardBg || '#1a1a1a' }]}>
                <Text style={[styles.helpSlideContent, { color: theme?.textPrimary || '#ffffff' }]}>
                  {helpSlides[currentHelpSlide].content}
                  {helpSlides[currentHelpSlide].highlight && (
                    <Text style={[styles.helpHighlightedText, { 
                      color: isPastelTheme ? '#6b3fa0' : accentColor,
                    }]}>
                      {' '}{helpSlides[currentHelpSlide].highlight}
                    </Text>
                  )}
                </Text>
              </View>

              {/* Features for Track Your Progress slide */}
              {helpSlides[currentHelpSlide].showFeatures && (
                <View style={styles.helpFeaturesList}>
                  <View style={styles.helpFeatureRow}>
                    <Ionicons name="time-outline" size={14} color={isPastelTheme ? '#6b3fa0' : accentColor} style={{ width: 20 }} />
                    <Text style={[styles.helpFeatureText, { color: theme?.textPrimary || '#ffffff' }]}>Total time blocked</Text>
                  </View>
                  <View style={styles.helpFeatureRow}>
                    <Ionicons name="trending-up" size={14} color={isPastelTheme ? '#6b3fa0' : accentColor} style={{ width: 20 }} />
                    <Text style={[styles.helpFeatureText, { color: theme?.textPrimary || '#ffffff' }]}>Longest blocking streak</Text>
                  </View>
                  <View style={styles.helpFeatureRow}>
                    <Ionicons name="calendar-outline" size={14} color={isPastelTheme ? '#6b3fa0' : accentColor} style={{ width: 20 }} />
                    <Text style={[styles.helpFeatureText, { color: theme?.textPrimary || '#ffffff' }]}>Daily blocking history</Text>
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
                    borderColor: currentHelpSlide > 0 ? (isPastelTheme ? '#6b3fa0' : accentColor) : (theme?.textSecondary || '#888') + '40',
                    backgroundColor: theme?.cardBg || '#1a1a1a',
                    opacity: currentHelpSlide > 0 ? 1 : 0.3,
                  }
                ]}
                onPress={prevHelpSlide}
                disabled={currentHelpSlide === 0}
              >
                <FontAwesome5 
                  name="chevron-left" 
                  size={16} 
                  color={currentHelpSlide > 0 ? (isPastelTheme ? '#6b3fa0' : accentColor) : (theme?.textPrimary || '#fff')} 
                />
                <Text style={[
                  styles.helpSlideNavButtonText,
                  { color: currentHelpSlide > 0 ? (isPastelTheme ? '#6b3fa0' : accentColor) : (theme?.textPrimary || '#fff') }
                ]}>
                  PREV
                </Text>
              </TouchableOpacity>

              <Text style={[styles.helpSlideCounter, { color: isPastelTheme ? '#6b3fa0' : accentColor }]}>
                {currentHelpSlide + 1} / {helpSlides.length}
              </Text>

              <TouchableOpacity
                style={[
                  styles.helpSlideNavButton,
                  {
                    borderColor: currentHelpSlide < helpSlides.length - 1 ? (isPastelTheme ? '#6b3fa0' : accentColor) : (theme?.textSecondary || '#888') + '40',
                    backgroundColor: theme?.cardBg || '#1a1a1a',
                    opacity: currentHelpSlide < helpSlides.length - 1 ? 1 : 0.3,
                  }
                ]}
                onPress={nextHelpSlide}
                disabled={currentHelpSlide === helpSlides.length - 1}
              >
                <Text style={[
                  styles.helpSlideNavButtonText,
                  { color: currentHelpSlide < helpSlides.length - 1 ? (isPastelTheme ? '#6b3fa0' : accentColor) : (theme?.textPrimary || '#fff') }
                ]}>
                  NEXT
                </Text>
                <FontAwesome5 
                  name="chevron-right" 
                  size={16} 
                  color={currentHelpSlide < helpSlides.length - 1 ? (isPastelTheme ? '#6b3fa0' : accentColor) : (theme?.textPrimary || '#fff')} 
                />
              </TouchableOpacity>
            </View>
          </Animated.View>
        </TouchableOpacity>
      </Modal>

      {/* Tutorial Slideshow Modal */}
      <CustomAlert
        visible={showTutorial}
        title={TUTORIAL_SLIDES[tutorialStep]?.title || ''}
        message={TUTORIAL_SLIDES[tutorialStep]?.message || ''}
        icon={TUTORIAL_SLIDES[tutorialStep]?.icon}
        iconColor={TUTORIAL_SLIDES[tutorialStep]?.iconColor}
        details={`${tutorialStep + 1} / ${TUTORIAL_SLIDES.length}`}
        premiumButton={TUTORIAL_SLIDES[tutorialStep]?.premiumButton}
        buttons={[
          ...(tutorialStep > 0 ? [{
            text: '← Back',
            onPress: handlePrevTutorial,
          }] : []),
          {
            text: tutorialStep < TUTORIAL_SLIDES.length - 1 ? 'Next →' : 'Got it!',
            onPress: handleNextTutorial,
          },
        ]}
        onClose={handleCloseTutorial}
        accentColor={accentColor}
        backgroundColor={isLightTheme ? '#f5f5f5' : '#0a0a0a'}
        isLightTheme={isLightTheme}
      />

      {/* Flame Unlock Modal - 10 second hold to unlock */}
      <FlameUnlockModal
        visible={showFlameUnlock}
        onClose={() => setShowFlameUnlock(false)}
        onUnlock={async () => {
          setShowFlameUnlock(false);
          const unblockMinutes = parseFloat(minutesToUnlock) || 5;
          const result = await toggleBlockingWithTimer(unblockMinutes);
          if (result.success) {
            const isTestMode = minutesToUnlock === '0.33';
            const durationText = isTestMode ? '20 seconds' : `${Math.round(unblockMinutes)} minutes`;
            setAlertConfig({
              title: "Apps Temporarily Unblocked",
              message: `Your apps are unblocked for ${durationText}.\n\nThey will be automatically blocked again when the timer ends.`,
              buttons: [{ text: 'Got it!', onPress: () => setAlertVisible(false) }]
            });
            setAlertVisible(true);
          } else {
            setAlertConfig({
              title: "Error",
              message: result.error || "Failed to unblock apps",
              buttons: [{ text: 'OK', onPress: () => setAlertVisible(false) }]
            });
            setAlertVisible(true);
          }
        }}
        appName="Selected Apps"
        accentColor={accentColor}
        stat={flameUnlockStat}
        unlockDuration={10000}
        isLightTheme={isLightTheme}
        themeColors={{
          background: theme?.background,
          cardBg: theme?.cardBg,
          textPrimary: theme?.textPrimary,
          textSecondary: theme?.textSecondary,
          border: theme?.cardBorder,
        }}
      />
    </DynamicBackgroundWrapper>
  );
}

// iPad responsive sizing
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IS_TABLET = SCREEN_WIDTH >= 768;
const CONTENT_MAX_WIDTH = IS_TABLET ? 700 : 720;
const HORIZONTAL_PADDING = IS_TABLET ? 32 : 20;

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    // backgroundColor removed to allow DynamicBackgroundWrapper to show through
  },
  fixedHeader: {
    paddingTop: 75,
    paddingHorizontal: HORIZONTAL_PADDING,
    paddingBottom: 10,
    zIndex: 10,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: IS_TABLET ? 16 : 12,
    paddingHorizontal: IS_TABLET ? 24 : 20,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: IS_TABLET ? 16 : 12,
    backgroundColor: 'rgba(26, 26, 26, 0.85)',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    width: '100%',
  },
  headerTitle: {
    fontSize: IS_TABLET ? 28 : 24,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  headerRightButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
    gap: IS_TABLET ? 16 : 12,
  },
  headerIconButton: {
    padding: IS_TABLET ? 6 : 4,
  },
  container: {
    padding: HORIZONTAL_PADDING,
    alignItems: 'center',
    paddingBottom: 120,
    paddingTop: 20,
    // backgroundColor removed to allow DynamicBackgroundWrapper to show through
  },
  title: {
    fontSize: IS_TABLET ? 32 : 28,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    textAlign: 'center',
    marginBottom: IS_TABLET ? 28 : 24,
    marginTop: 10,
    textTransform: 'uppercase',
    letterSpacing: 3,
    color: '#fff',
  },
  
  // Bank Card
  bankCard: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: IS_TABLET ? 16 : 12,
    padding: IS_TABLET ? 28 : 24,
    borderWidth: 1,
    borderColor: '#fff' + '40',
    alignItems: 'center',
    marginBottom: IS_TABLET ? 24 : 20,
  },
  bankLabel: {
    fontSize: IS_TABLET ? 14 : 12,
       fontWeight: '700',
    letterSpacing: 2,
    marginBottom: IS_TABLET ? 24 : 20,
    // Removed marginRight as icon is removed
  },
  bankValueContainer: {
    alignItems: 'center',
    marginBottom: IS_TABLET ? 16 : 12,
    paddingVertical: IS_TABLET ? 12 : 10,
  },
  bankValue: {
    fontSize: IS_TABLET ? 64 : 56,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#fff',
  },
  bankUnit: {
    fontSize: IS_TABLET ? 18 : 16,
    fontWeight: '700',
    letterSpacing: 3,
    color: '#fff',
    opacity: 0.7,
  },
   bankGlow: {
    width: IS_TABLET ? 140 : 120,
    height: IS_TABLET ? 5 : 4,
    borderRadius: 2,
    opacity: 0.7,
    marginTop: IS_TABLET ? 10 : 8,
    backgroundColor: '#fff',
  },

  // Collapsible Section Styles
  collapsibleSection: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: IS_TABLET ? 16 : 12,
    borderWidth: 2,
    borderColor: '#fff' + '80',
    marginBottom: 16,
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: IS_TABLET ? 20 : 16,
  },
  sectionHeaderTitle: {
    fontSize: IS_TABLET ? 16 : 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    color: '#fff',
  },
  sectionContent: {
    padding: IS_TABLET ? 20 : 16,
    paddingTop: 0,
  },
  
  // Unlock Section
  unlockSection: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    marginBottom: IS_TABLET ? 24 : 20,
  },
  sectionTitle: {
    fontSize: IS_TABLET ? 16 : 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    marginBottom: IS_TABLET ? 16 : 12,
    letterSpacing: 1,
  },
  unlockLabel: {
    fontSize: IS_TABLET ? 14 : 12,
    fontWeight: '600',
    marginBottom: IS_TABLET ? 10 : 8,
  },
  input: {
    width: '100%',
    backgroundColor: 'rgba(0,20,40,0.8)',
    padding: 16,
    borderRadius: 8,
    borderWidth: 2,
    fontSize: 24,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    textAlign: 'center',
    marginBottom: 12,
  },
  quickSelectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 8,
  },
  quickSelectButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
  },
  quickSelectText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  startButton: {
    width: '100%',
    padding: 16,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    backgroundColor: '#fff' + '30',
    borderColor: '#fff',
  },
  startButtonText: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    color: '#fff',
  },

  // Stats Grid
  statsGrid: {
    width: '100%',
    maxWidth: 720,
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(0,30,60,0.5)',
    borderRadius: 12,
    padding: 24,
    borderWidth: 1,
    borderColor: '#fff' + '40',
    alignItems: 'center',
    justifyContent: 'center',
    aspectRatio: 1 / 1,
    minHeight: 160,
  },
  statValue: {
    fontSize: 32,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    marginBottom: 4,
    color: '#fff',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#fff',
    opacity: 0.7,
  },

  // Info Card
  infoCard: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 12,
    padding: 16,
    borderWidth: 2,
    borderColor: '#fff' + '80',
    marginTop: 12,
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 12,
    letterSpacing: 1,
    color: '#fff',
  },
  infoText: {
    fontSize: 13,
    lineHeight: 20,
    color: '#fff',
  },

  // Active Session
  activeTimerCard: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 12,
    padding: 24,
    borderWidth: 1,
    borderColor: '#fff' + '40',
    alignItems: 'center',
    marginBottom: 24,
  },
  activeLabel: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 24,
    color: '#fff',
  },
  timerDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  timerValue: {
    fontSize: 72,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#fff',
    textShadowColor: '#fff',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 16,
  },
  timerColon: {
    fontSize: 72,
    fontWeight: '900',
    marginHorizontal: 8,
    color: '#fff',
  },
  timerSubtext: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 20,
    color: '#fff',
  },
  progressBar: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: '#222',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: '#fff',
  },

  // Session Controls
  extendButton: {
    width: '100%',
    maxWidth: 720,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 8,
    borderWidth: 2,
    marginBottom: 12,
    gap: 8,
    backgroundColor: '#fff' + '30',
    borderColor: '#fff',
  },
  extendButtonText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    color: '#fff',
  },
  endButton: {
    width: '100%',
    maxWidth: 720,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 8,
    borderWidth: 2,
    marginBottom: 24,
    gap: 8,
    backgroundColor: 'rgba(255,80,80,0.2)',
    borderColor: '#ff5050',
  },
  endButtonText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    color: '#ff5050',
  },

  // Tip Card
  tipCard: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#fff' + '40',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  tipIcon: {
    fontSize: 24,
    color: '#fff',
  },
  tipText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: '#fff',
  },

  // Compact Stats
  compactStatsRow: {
    width: '100%',
    maxWidth: 720,
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#fff' + '40',
  },
  compactStat: {
    alignItems: 'center',
  },
  compactStatValue: {
    fontSize: 24,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#fff',
  },
  compactStatLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: '#fff',
    opacity: 0.7,
  },

  // Manage Apps Button (Removed from the code block, but styles kept for reference if needed elsewhere)
  manageAppsButton: {
    width: '100%',
    maxWidth: 720,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
    borderRadius: 8,
    borderWidth: 2,
    marginTop: 12,
    gap: 8,
  },
  manageAppsText: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },

  // Modal Styles - Opal-inspired full screen
  modalScreen: {
    flex: 1,
    paddingTop: 60,
  },
  modalHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 20,
    position: 'relative',
  },
  closeButton: {
    position: 'absolute',
    left: 20,
    top: 0,
    zIndex: 10,
    padding: 8,
  },
  modalScreenTitle: {
    fontSize: 20,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    textAlign: 'center',
    flex: 1,
    letterSpacing: 1,
    color: '#fff',
  },
  modalScrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  modalDescription: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 30,
    textAlign: 'center',
    color: '#fff',
  },
  appsSection: {
    marginBottom: 30,
  },
  appsSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  appsSectionIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(0,30,60,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appsSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    flex: 1,
    color: '#fff',
  },
  appsCount: {
    fontSize: 13,
    fontWeight: '600',
    color: '#fff',
  },
  appsContainer: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  appRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  appRowIcon: {
    fontSize: 24,
    color: '#fff',
  },
  appRowName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#fff',
  },
  selectedIndicator: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonLarge: {
    width: '100%',
    padding: 18,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    marginBottom: 16,
  },
  saveButtonLargeText: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  deleteButton: {
    width: '100%',
    padding: 18,
    alignItems: 'center',
  },
  deleteButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ff5050',
  },

  // App Blocking Section Styles
  blockingSection: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 0,
    borderWidth: 1,
    borderColor: '#fff',
  },
  blockingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  blockingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  blockingSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    color: '#fff',
  },
  blockingDescription: {
    fontSize: 13,
    lineHeight: 18,
    color: '#fff',
  },
  pauseStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 152, 0, 0.1)',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    borderWidth: 1,
  },
  pauseText: {
    fontSize: 14,
    color: '#ff9800',
    fontWeight: '500',
  },
  selectAppsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
  },
  selectAppsButtonText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
    color: '#fff',
  },

  // Customize Rules Section
  customizeSection: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 2,
    borderColor: '#fff' + '80',
  },
  customizeTitle: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    color: '#fff',
  },
  ruleItem: {
    marginBottom: 16,
  },
  ruleLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    letterSpacing: 0.5,
    color: '#fff',
  },
  goalInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  goalInput: {
    flex: 1,
    backgroundColor: '#000',
    padding: 12,
    borderRadius: 8,
    borderWidth: 2,
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    textAlign: 'center',
    color: '#fff',
    borderColor: '#fff2',
  },
  goalUnit: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  rewardsBreakdown: {
    backgroundColor: '#111',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#fff' + '1',
  },
  breakdownTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 12,
    color: '#fff',
  },
  infoRow: {
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  infoRowText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  rewardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  rewardType: {
    fontSize: 13,
    fontWeight: '600',
    color: '#fff',
  },
  rewardValue: {
    fontSize: 16,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#fff',
    textShadowColor: '#fff',
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 0 },
  },
  saveRulesButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
    borderRadius: 8,
    borderWidth: 2,
  },
  saveRulesText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
    color: '#fff',
  },

  // Blocker Modal Styles
  blockerContainer: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'space-between',
    padding: 20,
  },
  blockerHeader: {
    alignItems: 'center',
  marginTop: 60,
  backgroundColor: '#000',
  },

  blockerContent: {
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  blockerTitle: {
    fontSize: 32,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#fff',
    textShadowColor: '#fff',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
    marginBottom: 10,
  },
  blockerSubtitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 20,
    textAlign: 'center',
    textShadowColor: '#fff',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 4,
  },
  blockerDescription: {
    fontSize: 14,
    color: '#fff',
    textAlign: 'center',
    marginBottom: 30,
    opacity: 0.7,
  },
  bankedDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    padding: 15,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fff',
    gap: 10,
  },
  bankedLabel: {
    fontSize: 14,
    color: '#fff',
    fontWeight: '700',
  },
  bankedValue: {
    fontSize: 20,
    color: '#fff',
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    textShadowColor: '#fff',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 4,
  },
  blockerActions: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 20,
  },
  unlockButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    padding: 18,
    borderRadius: 12,
    backgroundColor: '#fff',
    marginBottom: 15,
    gap: 8,
  },
  unlockButtonText: {
    fontSize: 16,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#000',
  },
  emergencyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    padding: 15,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: '#ff4444',
    marginBottom: 10,
    gap: 8,
  },
  emergencyButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ff4444',
  },
  // Game Mode Selector Styles
  gameModeSelector: {
    width: '100%',
    backgroundColor: '#000',
    borderRadius: 12,
    padding: 16,
    marginVertical: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  gameModeLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 12,
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  gameModeButtons: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  gameModeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#444',
    backgroundColor: '#000',
  },
  gameModeButtonActive: {
    borderColor: '#00bfff',
    backgroundColor: 'rgba(0, 191, 255, 0.1)',
  },
  gameModeButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#666',
    letterSpacing: 0.5,
  },
  gameModeButtonTextActive: {
    color: '#00bfff',
    fontSize: 13,
    fontWeight: '900',
  },

  // Game Mode Options Section Styles
  gameModeOptionsSection: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    borderWidth: 2,
    borderColor: '#fff' + '80',
  },
  gameModeOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gameModeOptionLabel: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    color: '#fff',
    marginBottom: 4,
  },
  gameModeOptionDescription: {
    fontSize: 12,
    fontWeight: '500',
    color: '#fff' + '60',
  },
  // Game Mode Info Section Styles
  gameModeInfoSection: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 2,
  },
  infoSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.5,
  },
  // Premium Bonus Mode Styles
  premiumBadge: {
    backgroundColor: '#FFD700',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginLeft: 8,
  },
  premiumBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#000',
    letterSpacing: 0.5,
  },
  bonusModeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#1a1a1a',
    padding: 16,
    borderRadius: 10,
    marginBottom: 16,
    borderWidth: 2,
    borderColor: '#FFD700' + '30',
  },
  bonusModeLabel: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    color: '#FFD700',
    marginBottom: 4,
  },
  bonusModeDescription: {
    fontSize: 11,
    fontWeight: '500',
    color: '#FFD700' + '80',
    lineHeight: 16,
  },
  multiSelectHint: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFD700',
    textAlign: 'center',
    marginBottom: 16,
    fontStyle: 'italic',
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    borderWidth: 2,
    marginBottom: 16,
  },
  infoBoxText: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
  },
  neonGlow: {
    position: 'absolute',
    top: -8,
    left: 0,
    right: 0,
    height: 3,
    borderRadius: 2,
    opacity: 0.8,
  },
  // Vice Mode Styles
  viceNameText: {
    fontSize: 24,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    textAlign: 'center',
    textShadowColor: '#ff69b4',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  viceNameInput: {
    width: '100%',
    backgroundColor: '#000',
    padding: 12,
    borderRadius: 8,
    borderWidth: 2,
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  completionItem: {
    marginBottom: 24,
  },
  completionLabel: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  completionCount: {
    fontSize: 18,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
  },
  completionProgressBar: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 12,
  },
  completionProgressFill: {
    height: '100%',
    borderRadius: 4,
  },
  completionDotsContainer: {
    flexDirection: 'column',
    gap: 12,
    justifyContent: 'center',
    width: '100%',
    paddingHorizontal: 10,
    marginTop: 20,
  },
  dotsRow: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 12,
    width: '100%',
  },
  dotsTitle: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    color: '#ff69b4' + '80',
    letterSpacing: 1,
  },
  dots: {
    flexDirection: 'row',
    gap: 6,
    flex: 1,
    justifyContent: 'flex-start',
  },
  dotsGrid: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    width: '100%',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
  },
  completionDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  // Cash In Reward Styles
  cashInContainer: {
    marginTop: 16,
    position: 'relative',
    alignItems: 'center',
  },
  cashInGlow: {
    position: 'absolute',
    top: -12,
    left: '50%',
    marginLeft: -60,
    width: 120,
    height: 120,
    borderRadius: 60,
    opacity: 0.3,
    blur: 40,
  },
  cashInButton: {
    width: '100%',
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ff69b4' + '30',
    borderColor: '#ff69b4',
  },
  cashInButtonText: {
    fontSize: 16,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 1.5,
    color: '#ff69b4',
    textShadowColor: '#ff69b4',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  // Congratulations Screen Styles (PS2-inspired)
  congratsOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
  },
  congratsBackground: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#000',
    overflow: 'hidden',
  },
  ps2WaveTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 200,
    backgroundColor: 'transparent',
    borderBottomWidth: 3,
    borderBottomColor: '#4169E1',
    opacity: 0.3,
    transform: [{ skewY: '-2deg' }],
  },
  ps2WaveBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 200,
    backgroundColor: 'transparent',
    borderTopWidth: 3,
    borderTopColor: '#4169E1',
    opacity: 0.3,
    transform: [{ skewY: '2deg' }],
  },
  congratsContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
    zIndex: 10,
  },
  congratsStar: {
    marginBottom: 30,
    textShadowColor: '#FFD700',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
  },
  congratsTitle: {
    fontSize: 36,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#FFD700',
    marginBottom: 20,
    textAlign: 'center',
    letterSpacing: 3,
    textShadowColor: '#FFD700',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 15,
  },
  congratsMessage: {
    fontSize: 18,
    fontWeight: '600',
    color: '#E0E0E0',
    marginBottom: 12,
    textAlign: 'center',
    lineHeight: 26,
    paddingHorizontal: 20,
  },
  congratsSubMessage: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    color: '#ff69b4',
    marginBottom: 30,
    textAlign: 'center',
    textShadowColor: '#ff69b4',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  congratsDivider: {
    width: 150,
    height: 2,
    backgroundColor: '#4169E1',
    marginVertical: 20,
    opacity: 0.5,
  },
  congratsFooter: {
    fontSize: 14,
    fontWeight: '500',
    color: '#999',
    textAlign: 'center',
    marginBottom: 40,
    lineHeight: 20,
  },
  earningsItem: {
    marginBottom: 16,
  },
  saveGameModeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 2,
    marginTop: 8,
    marginBottom: 8,
    gap: 8,
  },
  saveGameModeButtonText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  infoCard: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: '#000',
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
    marginBottom: 20,
    borderWidth: 1.5,
  },
  infoCardTitle: {
    fontSize: 13,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.2,
  },
  infoCardText: {
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 18,
    letterSpacing: 0.3,
  },
  
  // Sleek Money Customization Card
  moneyCustomizeCard: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#66dd00' + '40',
  },
  moneyCustomizeTitle: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.5,
    color: '#66dd00',
  },
  moneyInputRow: {
    flexDirection: 'row',
    marginBottom: 16,
    gap: 12,
  },
  moneyInputLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: '#fff' + '80',
  },
  sleekyInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0a0a0a',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#66dd00' + '30',
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  currencySymbol: {
    fontSize: 16,
    fontWeight: '700',
    color: '#66dd00' + '60',
    marginRight: 4,
  },
  sleekyInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    color: '#66dd00',
    padding: 0,
  },
  earningsPreview: {
    backgroundColor: '#66dd00' + '05',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#66dd00' + '20',
  },
  previewLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff' + '60',
  },
  previewValue: {
    fontSize: 16,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#66dd00',
  },
  sleekySaveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1.5,
    backgroundColor: '#66dd00' + '15',
    borderColor: '#66dd00',
  },
  sleekySaveButtonText: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    color: '#66dd00',
  },
  // New styles for banked screen time display
  bankContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  bankedTimeLabel: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 2,
    textTransform: 'uppercase',
    opacity: 0.7,
    marginBottom: 4,
  },
  bankedTimeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 8,
  },
  bankedTime: {
    fontSize: 48,
    fontWeight: '900',
    fontFamily: 'Orbitron_700Black',
    lineHeight: 50,
  },
  bankedTimeSub: {
    fontSize: 20,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    paddingBottom: 5,
  },
  // Floating arrow indicator styles
  sideArrowIndicator: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    borderWidth: 2,
    borderColor: '#000',
  },
  
  // Percentage Meter Styles
  percentageMeterContainer: {
    marginTop: 20,
    marginHorizontal: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  percentageMeterLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  meterLabel: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  meterLabelDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  meterLabelText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#ffffff',
    letterSpacing: 0.5,
  },
  meterLabelValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ffffff',
    fontFamily: 'Orbitron_700Bold',
  },
  percentageMeterBar: {
    height: 12,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  meterSegment: {
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  // Notification styles
  notificationBellButton: {
    position: 'absolute',
    right: 16,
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
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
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
});

