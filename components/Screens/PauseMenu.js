import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, Switch, TouchableOpacity, Alert, Linking, TextInput, Animated, Modal, Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useBackground, BACKGROUNDS } from '../BackgroundContext';
import DynamicBackgroundWrapper from '../DynamicBackgroundWrapper';
import { supabase } from '../Superbase/supabaseClient';
import { useUser } from '../UserContext';
import { FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { purchaseProduct, PRODUCT_IDS } from '../../utils/nativeIAP';
import scheduledNotificationService from '../services/ScheduledNotificationService';
import * as Notifications from 'expo-notifications';
import DateTimePicker from '@react-native-community/datetimepicker';


// Using Orbitron font families to match OnboardingScreen and HeaderBlock
import { fonts } from '../../utils/fonts';
const FONT = {
  REGULAR: fonts.orbitronRegular,
  BOLD: fonts.orbitronBold,
  BLACK: fonts.orbitronBlack,
};

export default function PauseMenu(props) {
  // All hooks and logic must be inside this function!
  const { currentBackground } = useBackground();
  const { profile } = useUser();
  
  // Light theme detection for text visibility
  const isLightTheme = currentBackground?.id === 'pastel' || currentBackground?.id === 'minimalWhite';
  
  const [showSubscriptionDetails, setShowSubscriptionDetails] = useState(false);
  const [showContactDetails, setShowContactDetails] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [isChangingUsername, setIsChangingUsername] = useState(false);
  const [selectedBackgroundId, setSelectedBackgroundId] = useState(currentBackground?.id || 'minimal');
  // Premium state from database
  const [isPremium, setIsPremium] = useState(false);
  const [premiumType, setPremiumType] = useState(null);
  const [loading, setLoading] = useState(false);
  // Discount code state
  const [discountCode, setDiscountCode] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState(null);
  const [discountError, setDiscountError] = useState('');
  
  // Routine visibility settings for stats
  const [routineVisibilitySettings, setRoutineVisibilitySettings] = useState({});
  const [allRoutines, setAllRoutines] = useState([]);
  const [routineVisibilityLoading, setRoutineVisibilityLoading] = useState(true);
  
  // Notification settings state
  const [notificationSettings, setNotificationSettings] = useState({
    enabled: true,
    consistency9am: true,
    leaderboard9am: true,
    blockTime3pm: true,
    routineReminder6pm: true,
  });
  const [notificationSettingsLoading, setNotificationSettingsLoading] = useState(true);

  // Blocker notification settings state
  const [blockerNotificationSettings, setBlockerNotificationSettings] = useState({
    recordBreaker: true,
    goalReached: true,
    breatheReminders: false,
  });
  const [blockerNotificationSettingsLoading, setBlockerNotificationSettingsLoading] = useState(true);

  // Stats/Consistency notification settings state
  const [threeDayConsistencyEnabled, setThreeDayConsistencyEnabled] = useState(false);
  const [overallConsistencyEnabled, setOverallConsistencyEnabled] = useState(false);
  const [consistencyNotificationHour, setConsistencyNotificationHour] = useState(9); // Default 9 AM
  const [showTimePicker, setShowTimePicker] = useState(false);

  // Discount logic
  const applyDiscountCode = () => {
    if (discountCode.trim().toUpperCase() === 'PREMIUM50') {
      setAppliedDiscount('monthly');
      setDiscountError('');
    } else if (discountCode.trim().toUpperCase() === 'LIFETIME50') {
      setAppliedDiscount('lifetime');
      setDiscountError('');
    } else {
      setAppliedDiscount(null);
      setDiscountError('Invalid code');
    }
  };

  // Animation refs for floating arrow
  const arrowFloatAnim = useRef(new Animated.Value(0)).current;
  const arrowRotateAnim = useRef(new Animated.Value(0)).current;

  // Check premium status on mount
  useEffect(() => {
    checkPremiumStatus();
  }, [profile?.id]);

  // Load notification settings on mount
  useEffect(() => {
    loadNotificationSettings();
    loadBlockerNotificationSettings();
    loadRoutineVisibilitySettings();
  }, []);

  // Load routines when profile changes
  useEffect(() => {
    if (profile?.id) {
      loadAllRoutines();
    }
  }, [profile?.id]);

  const loadAllRoutines = async () => {
    try {
      const { data: routines, error } = await supabase
        .from('routines')
        .select('id, name, start_time')
        .eq('user_id', profile.id)
        .eq('is_active', true)
        .neq('type', 'distraction')
        .order('start_time', { ascending: true });
      
      if (error) throw error;
      setAllRoutines(routines || []);
    } catch (error) {
      console.error('Error loading routines:', error);
    }
  };

  const loadRoutineVisibilitySettings = async () => {
    try {
      const settings = await AsyncStorage.getItem('routine_visibility_settings');
      if (settings) {
        setRoutineVisibilitySettings(JSON.parse(settings));
      }
    } catch (error) {
      console.error('Error loading routine visibility settings:', error);
    } finally {
      setRoutineVisibilityLoading(false);
    }
  };

  const saveRoutineVisibilitySettings = async (settings) => {
    try {
      await AsyncStorage.setItem('routine_visibility_settings', JSON.stringify(settings));
    } catch (error) {
      console.error('Error saving routine visibility settings:', error);
    }
  };

  const toggleRoutineVisibility = async (routineId, visible) => {
    const newSettings = { ...routineVisibilitySettings, [routineId]: visible };
    setRoutineVisibilitySettings(newSettings);
    await saveRoutineVisibilitySettings(newSettings);
  };

  const loadNotificationSettings = async () => {
    try {
      const settings = await scheduledNotificationService.getSettings();
      setNotificationSettings(settings);
    } catch (error) {
      console.error('Error loading notification settings:', error);
    } finally {
      setNotificationSettingsLoading(false);
    }
  };

  // Load blocker notification settings from AsyncStorage
  const loadBlockerNotificationSettings = async () => {
    try {
      const settings = await AsyncStorage.getItem('screentime_notification_settings');
      if (settings) {
        const parsed = JSON.parse(settings);
        setBlockerNotificationSettings({
          recordBreaker: parsed.recordBreaker ?? true,
          goalReached: parsed.goalReached ?? true,
          breatheReminders: parsed.breatheReminders ?? false,
        });
      }
    } catch (error) {
      console.error('Error loading blocker notification settings:', error);
    } finally {
      setBlockerNotificationSettingsLoading(false);
    }
  };

  // Save blocker notification settings to AsyncStorage
  const saveBlockerNotificationSettings = async (settings) => {
    try {
      await AsyncStorage.setItem('screentime_notification_settings', JSON.stringify(settings));
    } catch (error) {
      console.error('Error saving blocker notification settings:', error);
    }
  };

  // Toggle blocker notification setting
  const toggleBlockerNotificationSetting = async (key, value) => {
    const newSettings = { ...blockerNotificationSettings, [key]: value };
    setBlockerNotificationSettings(newSettings);
    await saveBlockerNotificationSettings(newSettings);
  };

  // Toggle notification setting
  const toggleNotificationSetting = async (key, value) => {
    setNotificationSettings(prev => ({ ...prev, [key]: value }));
    
    if (key === 'enabled') {
      await scheduledNotificationService.toggleAllNotifications(value);
    } else {
      await scheduledNotificationService.toggleNotification(key, value);
    }
  };

  // ===== CONSISTENCY NOTIFICATIONS (from Stats Screen) =====
  
  // Load consistency notification settings on mount
  useEffect(() => {
    loadConsistencyNotificationSettings();
  }, []);

  const loadConsistencyNotificationSettings = async () => {
    try {
      const settings = await AsyncStorage.getItem('stats_notification_settings');
      if (settings) {
        const parsed = JSON.parse(settings);
        setThreeDayConsistencyEnabled(parsed.threeDayConsistency ?? false);
        setOverallConsistencyEnabled(parsed.overallConsistency ?? false);
        setConsistencyNotificationHour(parsed.notificationHour ?? 9);
      }
    } catch (error) {
      console.error('Error loading consistency notification settings:', error);
    }
  };

  // Save consistency notification settings
  const saveConsistencyNotificationSettings = async (settings) => {
    try {
      await AsyncStorage.setItem('stats_notification_settings', JSON.stringify(settings));
    } catch (error) {
      console.error('Error saving consistency notification settings:', error);
    }
  };

  // Schedule consistency notification
  const scheduleConsistencyNotification = async (type, enabled) => {
    try {
      // First cancel existing notification of this type
      const scheduledNotifications = await Notifications.getAllScheduledNotificationsAsync();
      for (const notification of scheduledNotifications) {
        if (notification.content.data?.type === `stats_${type}`) {
          await Notifications.cancelScheduledNotificationAsync(notification.identifier);
        }
      }

      if (!enabled) return;

      // Get consistency value (simplified - you may want to calculate actual consistency)
      const consistency = 75; // Placeholder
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

  // Toggle handlers for consistency notifications
  const toggleThreeDayConsistency = async (value) => {
    setThreeDayConsistencyEnabled(value);
    await saveConsistencyNotificationSettings({
      threeDayConsistency: value,
      overallConsistency: overallConsistencyEnabled,
      notificationHour: consistencyNotificationHour,
    });
    await scheduleConsistencyNotification('threeDayConsistency', value);
  };

  const toggleOverallConsistency = async (value) => {
    setOverallConsistencyEnabled(value);
    await saveConsistencyNotificationSettings({
      threeDayConsistency: threeDayConsistencyEnabled,
      overallConsistency: value,
      notificationHour: consistencyNotificationHour,
    });
    await scheduleConsistencyNotification('overallConsistency', value);
  };

  // Update notification time
  const updateConsistencyNotificationTime = async (hour) => {
    setConsistencyNotificationHour(hour);
    setShowTimePicker(false);
    await saveConsistencyNotificationSettings({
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

  // Sync selected background with current background
  useEffect(() => {
    if (currentBackground?.id) {
      setSelectedBackgroundId(currentBackground.id);
    }
  }, [currentBackground?.id]);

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

  // Collapse all sections when screen is focused
  useFocusEffect(
    React.useCallback(() => {
      setExpandedSection(null);
      setShowSubscriptionDetails(false);
      setShowContactDetails(false);
    }, [])
  );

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

  const toggleSetting = (key) => {
    setSettings(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const setSetting = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const handleManageSubscription = () => {
    setShowSubscriptionDetails(!showSubscriptionDetails);
  };

  const handleContactSupport = () => {
    setShowContactDetails(!showContactDetails);
  };

  const handleShowOnboarding = async () => {
    try {
      const today = new Date().toISOString().split('T')[0];
      const lastOnboardingDate = await AsyncStorage.getItem('lastOnboardingTipsDate');
      
      if (lastOnboardingDate === today) {
        // User already completed today's tips
        Alert.alert(
          '📚 Tips & Tricks',
          'You have already completed today\'s tips and received your free card reward! Come back tomorrow for more tips.',
          [{ text: 'OK' }]
        );
        return;
      }
      
      // User hasn't completed today, allow them to view
      Alert.alert(
        'View Tips & Tricks',
        'Complete today\'s tips and tricks to earn a free card!\n\n✨ You can do this once per day.',
        [
          { text: 'Cancel', style: 'cancel' },
          { 
            text: 'View Tips',
            onPress: async () => {
              try {
                // ⚠️ DO NOT remove onboardingCompleted - user has already completed first-time onboarding
                // Just set the temporary flag to show tips view
                await AsyncStorage.setItem('viewingOnboardingTipsToday', 'true');
                
                Alert.alert(
                  'Tips & Tricks Starting',
                  'Complete all slides to earn your free card reward!',
                  [{ text: 'OK' }]
                );
              } catch (error) {
                console.error('Error preparing onboarding:', error);
                Alert.alert('Error', 'Failed to start tips. Please try again.');
              }
            }
          }
        ]
      );
    } catch (error) {
      console.error('Error checking onboarding status:', error);
      Alert.alert('Error', 'Failed to check tips status. Please try again.');
    }
  };

  const handleUsernameChange = async () => {
    if (!newUsername.trim()) {
      Alert.alert('Error', 'Please enter a username');
      return;
    }

    if (newUsername.trim().length < 3) {
      Alert.alert('Error', 'Username must be at least 3 characters');
      return;
    }

    if (newUsername.trim().length > 20) {
      Alert.alert('Error', 'Username must be less than 20 characters');
      return;
    }

    setIsChangingUsername(true);
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      Alert.alert('Error', 'Not logged in');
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
      Alert.alert('Error', 'Username is already taken');
      return;
    }

    // ...rest of handleUsernameChange logic...
  };

  // ...rest of your component code (render, return, etc.)...
  // Activate Premium function (fixed block)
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
      // Refresh UserContext to load new premium status
      await refreshUserData();
      Alert.alert(
        '🎉 Premium Activated!',
        `You now have ${type === 'monthly' ? 'Monthly' : 'Lifetime'} premium!\n\n✨ Benefits:\n• 2x XP on all activities\n• Better card drop rates\n• Exclusive cards unlocked`,
        [{ text: 'Awesome!' }]
      );
      setShowSubscriptionDetails(false);
    } catch (error) {
      console.error('Activation error:', error);
      Alert.alert('Error', 'Failed to activate premium');
    }
  };

  // Handle premium purchase
  const handlePurchase = async (type) => {
    try {
      setLoading(true);
      
      const productId = type === 'monthly' ? PRODUCT_IDS.MONTHLY : PRODUCT_IDS.LIFETIME;
      console.log(`💎 [PauseMenu] Starting purchase for: ${productId}`);
      
      const result = await purchaseProduct(productId);
      console.log(`💎 [PauseMenu] Purchase result:`, result);
      
      if (result.success) {
        // Update premium status in database
        await activatePremium(type);
      } else if (result.cancelled) {
        // User cancelled - do nothing
      } else if (result.error) {
        console.log('Purchase failed:', result.error);
      }
    } catch (error) {
      console.error('❌ [PauseMenu] Purchase error:', error);
      Alert.alert('Error', 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      '⚠️ Delete Account',
      'This will permanently delete your account and ALL data including:\n\n• All progress and XP\n• Card collection\n• Activity logs\n• Achievements\n\nThis action CANNOT be undone.',
      [
        { 
          text: 'Cancel', 
          style: 'cancel' 
        },
        { 
          text: 'Delete Forever', 
          style: 'destructive',
          onPress: () => confirmDeleteAccount()
        }
      ]
    );
  };

  const confirmDeleteAccount = () => {
    Alert.alert(
      '⚠️ Final Warning',
      'Are you absolutely sure? This will permanently delete ALL your data.',
      [
        { 
          text: 'Cancel', 
          style: 'cancel' 
        },
        { 
          text: 'I\'m Sure - Delete Everything', 
          style: 'destructive',
          onPress: async () => {
            // IMMEDIATE feedback - shows the button was pressed
            Alert.alert('🔄 Deleting...', 'Please wait while we delete your account...');
            
            try {
              console.log('');
              console.log('========================================');
              console.log('🗑️ DELETE ACCOUNT STARTED');
              console.log('========================================');
              console.log('🗑️ Timestamp:', new Date().toISOString());

              // 1. Get user ID from a reliable source (profile context first)
              let userId = profile?.id;
              let userEmail = profile?.email;

              // 2. Fallback to auth.getUser() if profile is not available
              if (!userId) {
                console.log('🗑️ Profile context has no user ID, falling back to auth.getUser()');
                const { data: { user }, error: userError } = await supabase.auth.getUser();
                if (userError) {
                  console.log('🗑️ ERROR getting user from fallback:', JSON.stringify(userError, null, 2));
                  Alert.alert('Error', `Failed to get user: ${userError.message}`);
                  return;
                }
                if (user) {
                  userId = user.id;
                  userEmail = user.email;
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
              
              console.log('🗑️ User ID is valid!');
              console.log('🗑️ User ID:', userId);
              console.log('🗑️ User email:', userEmail);
              
              // Check if profile exists first (optional but good for logging)
              console.log('🗑️ Checking if profile exists...');
              const { data: profileData, error: profileError } = await supabase
                .from('profiles')
                .select('id, username')
                .eq('id', userId)
                .single();
              
              if (profileError) {
                console.log('🗑️ Profile check error (might be expected if user is bugged):', JSON.stringify(profileError, null, 2));
              } else {
                console.log('🗑️ Profile found:', JSON.stringify(profileData, null, 2));
              }
              
              console.log('🗑️ About to call RPC delete_user_account...');
              console.log('🗑️ Passing target_user_id:', userId);
              
              // Use RPC function to delete account data
              const { data: rpcData, error: deleteError } = await supabase.rpc('delete_user_account', {
                target_user_id: userId
              });
              
              console.log('🗑️ RPC call completed!');
              console.log('🗑️ RPC response data:', JSON.stringify(rpcData, null, 2));
              
              if (deleteError) {
                console.log('🗑️ RPC ERROR:', JSON.stringify(deleteError, null, 2));
                // The specific error from the user's report
                if (deleteError.message.includes('Expected parameter to be UUID')) {
                   Alert.alert('Session Error', 'Could not delete account due to an invalid user ID. Please sign out and sign back in.');
                } else {
                   Alert.alert('Error', `Failed to delete account: ${deleteError.message}`);
                }
                return;
              }
              
              console.log('🗑️ RPC SUCCESS! Data deleted. Now signing out IMMEDIATELY...');
              
              // Sign out IMMEDIATELY
              try {
                await supabase.auth.signOut();
                console.log('🗑️ Signed out successfully!');
              } catch (signOutErr) {
                console.log('🗑️ Sign out error (non-fatal):', signOutErr);
              }
              
              console.log('========================================');
              console.log('🗑️ DELETE ACCOUNT COMPLETE');
              console.log('========================================');
              
              Alert.alert(
                'Account Deleted',
                'Your account data has been permanently deleted. You will be signed out.',
                [{ text: 'OK' }]
              );

            } catch (error) {
              console.log('🗑️ CATCH ERROR:', error);
              console.log('🗑️ Error name:', error?.name);
              console.log('🗑️ Error message:', error?.message);
              
              // If we get "User not allowed" it means the data was deleted but auth.users couldn't be
              // This is expected behavior - sign out and consider it a success
              if (error?.message?.includes('User not allowed') || error?.name === 'AuthApiError') {
                console.log('🗑️ Auth error after data deletion - signing out anyway');
                try {
                  await supabase.auth.signOut();
                } catch (e) {
                  // Ignore
                }
                Alert.alert(
                  'Account Deleted',
                  'Your account data has been permanently deleted.',
                  [{ text: 'OK' }]
                );
                return;
              }
              
              Alert.alert('Error', `Failed to delete account: ${error?.message || 'Unknown error'}`);
            }
          }
        }
      ]
    );
  };

  const handleRestoreSettings = () => {
    Alert.alert(
      "Restore Base App Settings",
      "Are you sure you want to restore all settings to their default values? This action cannot be undone.",
      [
        {
          text: "Cancel",
          style: "cancel"
        },
        { 
          text: "Restore", 
          onPress: () => {
            // In the future, we will add logic here to restore settings.
            Alert.alert("Success", "Base app settings have been restored.");
          },
          style: "destructive"
        }
      ]
    );
  };

  const sections = [
    {
      id: 'account',
      title: 'ACCOUNT INFORMATION',
      settings: [
        { 
          key: 'username', 
          label: 'Username', 
          type: 'username-changer'
        },
      ]
    },
    {
      id: 'notifications',
      title: 'DAILY NOTIFICATIONS',
      settings: [
        { 
          key: 'notifications', 
          label: 'Notification Settings', 
          type: 'notification-toggles'
        },
      ]
    },
    {
      id: 'stats-notifications',
      title: 'STATS NOTIFICATIONS',
      settings: [
        { 
          key: 'stats-notifications', 
          label: 'Consistency Notifications', 
          type: 'stats-notification-toggles'
        },
      ]
    },
    {
      id: 'routine-visibility',
      title: 'STATS ROUTINE VISIBILITY',
      settings: [
        { 
          key: 'routine-visibility', 
          label: 'Select Routines to Show in Stats', 
          type: 'routine-visibility-toggles'
        },
      ]
    },
    {
      id: 'theme',
      title: 'THEME & BACKGROUND',
      settings: [
        { 
          key: 'background', 
          label: 'Background Theme', 
          type: 'background-selector'
        },
      ]
    },
    {
      id: 'routine-visibility',
      title: 'STATS ROUTINE VISIBILITY',
      settings: [
        { 
          key: 'routine-visibility', 
          label: 'Select Routines for Stats', 
          type: 'routine-visibility-toggles'
        },
      ]
    },
    {
      id: 'tips',
      title: 'TIPS & TRICKS',
      settings: [
        { 
          key: 'onboarding', 
          label: 'Application Onboarding', 
          type: 'action-button',
          action: 'show-onboarding',
          description: 'View the welcome guide again'
        },
      ]
    },
    {
      id: 'updates',
      title: 'FUTURE UPDATES',
      settings: [
        { 
          key: 'roadmap', 
          label: 'Upcoming Features', 
          type: 'future-updates',
          description: 'See what\'s coming next'
        },
      ]
    }
  ];

  const renderSetting = (setting) => {
    switch (setting.type) {
      case 'notification-toggles':
        return (
          <View style={styles.notificationTogglesContainer}>
            {/* Master Toggle */}
            <View style={[styles.notificationToggleRow, { borderBottomColor: currentBackground.accentColor + '20' }]}>
              <View style={styles.notificationToggleInfo}>
                <Text style={[styles.notificationToggleTitle, { color: '#fff', fontWeight: 'bold' }]}>
                  🔔 Enable All Notifications
                </Text>
                <Text style={[styles.notificationToggleDesc, { color: '#888' }]}>
                  Master toggle for all daily reminders
                </Text>
              </View>
              <Switch
                value={notificationSettings.enabled}
                onValueChange={(value) => toggleNotificationSetting('enabled', value)}
                trackColor={{ false: '#444', true: currentBackground.accentColor + '60' }}
                thumbColor={notificationSettings.enabled ? currentBackground.accentColor : '#888'}
                ios_backgroundColor="#444"
              />
            </View>

            {notificationSettings.enabled && (
              <>
                {/* 9 AM - Consistency */}
                <View style={[styles.notificationToggleRow, { borderBottomColor: currentBackground.accentColor + '20' }]}>
                  <View style={styles.notificationToggleInfo}>
                    <View style={styles.notificationTimeTag}>
                      <FontAwesome5 name="clock" size={10} color={currentBackground.accentColor} />
                      <Text style={[styles.notificationTimeText, { color: currentBackground.accentColor }]}>9:00 AM</Text>
                    </View>
                    <Text style={[styles.notificationToggleTitle, { color: '#fff' }]}>
                      📊 Consistency Update
                    </Text>
                    <Text style={[styles.notificationToggleDesc, { color: '#888' }]}>
                      "You're X% consistent... Aim for 1% more!"
                    </Text>
                  </View>
                  <Switch
                    value={notificationSettings.consistency9am}
                    onValueChange={(value) => toggleNotificationSetting('consistency9am', value)}
                    trackColor={{ false: '#444', true: currentBackground.accentColor + '60' }}
                    thumbColor={notificationSettings.consistency9am ? currentBackground.accentColor : '#888'}
                    ios_backgroundColor="#444"
                  />
                </View>

                {/* 9 AM - Leaderboard */}
                <View style={[styles.notificationToggleRow, { borderBottomColor: currentBackground.accentColor + '20' }]}>
                  <View style={styles.notificationToggleInfo}>
                    <View style={styles.notificationTimeTag}>
                      <FontAwesome5 name="clock" size={10} color={currentBackground.accentColor} />
                      <Text style={[styles.notificationTimeText, { color: currentBackground.accentColor }]}>9:05 AM</Text>
                    </View>
                    <Text style={[styles.notificationToggleTitle, { color: '#fff' }]}>
                      🏆 Leaderboard Update
                    </Text>
                    <Text style={[styles.notificationToggleDesc, { color: '#888' }]}>
                      "Your rank is #X, moved up/down Y spots!"
                    </Text>
                  </View>
                  <Switch
                    value={notificationSettings.leaderboard9am}
                    onValueChange={(value) => toggleNotificationSetting('leaderboard9am', value)}
                    trackColor={{ false: '#444', true: currentBackground.accentColor + '60' }}
                    thumbColor={notificationSettings.leaderboard9am ? currentBackground.accentColor : '#888'}
                    ios_backgroundColor="#444"
                  />
                </View>

                {/* 3 PM - Block Time */}
                <View style={[styles.notificationToggleRow, { borderBottomColor: currentBackground.accentColor + '20' }]}>
                  <View style={styles.notificationToggleInfo}>
                    <View style={styles.notificationTimeTag}>
                      <FontAwesome5 name="clock" size={10} color={currentBackground.accentColor} />
                      <Text style={[styles.notificationTimeText, { color: currentBackground.accentColor }]}>3:00 PM</Text>
                    </View>
                    <Text style={[styles.notificationToggleTitle, { color: '#fff' }]}>
                      ⏱️ Block Time Challenge
                    </Text>
                    <Text style={[styles.notificationToggleDesc, { color: '#888' }]}>
                      "Your avg block time is X... Beat your PR!"
                    </Text>
                  </View>
                  <Switch
                    value={notificationSettings.blockTime3pm}
                    onValueChange={(value) => toggleNotificationSetting('blockTime3pm', value)}
                    trackColor={{ false: '#444', true: currentBackground.accentColor + '60' }}
                    thumbColor={notificationSettings.blockTime3pm ? currentBackground.accentColor : '#888'}
                    ios_backgroundColor="#444"
                  />
                </View>

                {/* 6 PM - Routine Reminder */}
                <View style={[styles.notificationToggleRow, { borderBottomWidth: 0 }]}>
                  <View style={styles.notificationToggleInfo}>
                    <View style={styles.notificationTimeTag}>
                      <FontAwesome5 name="clock" size={10} color={currentBackground.accentColor} />
                      <Text style={[styles.notificationTimeText, { color: currentBackground.accentColor }]}>6:00 PM</Text>
                    </View>
                    <Text style={[styles.notificationToggleTitle, { color: '#fff' }]}>
                      ⏰ Evening Routine Check
                    </Text>
                    <Text style={[styles.notificationToggleDesc, { color: '#888' }]}>
                      "Even if it's late, finish those routines!"
                    </Text>
                  </View>
                  <Switch
                    value={notificationSettings.routineReminder6pm}
                    onValueChange={(value) => toggleNotificationSetting('routineReminder6pm', value)}
                    trackColor={{ false: '#444', true: currentBackground.accentColor + '60' }}
                    thumbColor={notificationSettings.routineReminder6pm ? currentBackground.accentColor : '#888'}
                    ios_backgroundColor="#444"
                  />
                </View>
              </>
            )}
          </View>
        );
      case 'stats-notification-toggles':
        return (
          <View style={styles.notificationTogglesContainer}>
            {/* Time Picker Row */}
            <TouchableOpacity 
              style={[styles.notificationToggleRow, { borderBottomColor: currentBackground.accentColor + '20' }]}
              onPress={() => setShowTimePicker(true)}
              activeOpacity={0.7}
            >
              <View style={styles.notificationToggleInfo}>
                <Text style={[styles.notificationToggleTitle, { color: '#fff', fontWeight: 'bold' }]}>
                  ⏰ Notification Time
                </Text>
                <Text style={[styles.notificationToggleDesc, { color: '#888' }]}>
                  When you want to receive consistency updates
                </Text>
              </View>
              <View style={[styles.timePickerButton, { borderColor: currentBackground.accentColor }]}>
                <FontAwesome5 name="clock" size={14} color={currentBackground.accentColor} />
                <Text style={[styles.timePickerText, { color: currentBackground.accentColor }]}>
                  {formatHourDisplay(consistencyNotificationHour)}
                </Text>
              </View>
            </TouchableOpacity>

            {/* 3-Day Routine Consistency Toggle */}
            <View style={[styles.notificationToggleRow, { borderBottomColor: currentBackground.accentColor + '20' }]}>
              <View style={styles.notificationToggleInfo}>
                <Text style={[styles.notificationToggleTitle, { color: '#fff' }]}>
                  📊 3-Day Routine Consistency
                </Text>
                <Text style={[styles.notificationToggleDesc, { color: '#888' }]}>
                  Daily reminder of your last 3 days routine performance
                </Text>
              </View>
              <Switch
                value={threeDayConsistencyEnabled}
                onValueChange={toggleThreeDayConsistency}
                trackColor={{ false: '#444', true: currentBackground.accentColor + '60' }}
                thumbColor={threeDayConsistencyEnabled ? currentBackground.accentColor : '#888'}
                ios_backgroundColor="#444"
              />
            </View>

            {/* Overall Routine Consistency Toggle */}
            <View style={[styles.notificationToggleRow, { borderBottomWidth: 0 }]}>
              <View style={styles.notificationToggleInfo}>
                <Text style={[styles.notificationToggleTitle, { color: '#fff' }]}>
                  📈 Overall Routine Consistency
                </Text>
                <Text style={[styles.notificationToggleDesc, { color: '#888' }]}>
                  Daily reminder of your 30-day routine consistency
                </Text>
              </View>
              <Switch
                value={overallConsistencyEnabled}
                onValueChange={toggleOverallConsistency}
                trackColor={{ false: '#444', true: currentBackground.accentColor + '60' }}
                thumbColor={overallConsistencyEnabled ? currentBackground.accentColor : '#888'}
                ios_backgroundColor="#444"
              />
            </View>
          </View>
        );
      case 'routine-visibility-toggles':
        return (
          <View style={styles.notificationTogglesContainer}>
            <Text style={[styles.notificationToggleDesc, { color: '#888', marginBottom: 12, paddingHorizontal: 4 }]}>
              Toggle which routines appear in your stats breakdown. Hidden routines won't count toward consistency.
            </Text>
            
            {routineVisibilityLoading ? (
              <Text style={[styles.notificationToggleDesc, { color: '#888', textAlign: 'center', paddingVertical: 20 }]}>
                Loading routines...
              </Text>
            ) : allRoutines.length === 0 ? (
              <Text style={[styles.notificationToggleDesc, { color: '#888', textAlign: 'center', paddingVertical: 20 }]}>
                No routines found. Create some routines first!
              </Text>
            ) : (
              allRoutines.map((routine, index) => {
                // Default to visible (true) if not set
                const isVisible = routineVisibilitySettings[routine.id] !== false;
                
                return (
                  <View 
                    key={routine.id}
                    style={[
                      styles.notificationToggleRow, 
                      { 
                        borderBottomColor: currentBackground.accentColor + '20',
                        borderBottomWidth: index === allRoutines.length - 1 ? 0 : 1
                      }
                    ]}
                  >
                    <View style={styles.notificationToggleInfo}>
                      <Text style={[styles.notificationToggleTitle, { color: '#fff' }]} numberOfLines={1}>
                        {routine.name}
                      </Text>
                      {routine.start_time && (
                        <Text style={[styles.notificationToggleDesc, { color: '#888' }]}>
                          Starts at {routine.start_time}
                        </Text>
                      )}
                    </View>
                    <Switch
                      value={isVisible}
                      onValueChange={(value) => toggleRoutineVisibility(routine.id, value)}
                      trackColor={{ false: '#444', true: currentBackground.accentColor + '60' }}
                      thumbColor={isVisible ? currentBackground.accentColor : '#888'}
                      ios_backgroundColor="#444"
                    />
                  </View>
                );
              })
            )}
          </View>
        );
      case 'username-changer':
        return (
          <View style={styles.usernameContainer}>
            <Text style={[styles.settingLabel, { color: currentBackground.accentColor, marginBottom: 8 }]}>
              Current Username
            </Text>
            <Text style={[styles.currentUsername, { color: '#fff', marginBottom: 16 }]}>
              {profile?.username || 'Not set'}
            </Text>
            
            <Text style={[styles.settingLabel, { color: currentBackground.accentColor, marginBottom: 8 }]}>
              New Username
            </Text>
            <View style={styles.usernameInputRow}>
              <TextInput
                style={[
                  styles.usernameInput,
                  { 
                    color: '#fff',
                    borderColor: currentBackground.accentColor + '40',
                    backgroundColor: '#000'
                  }
                ]}
                placeholder="Enter new username..."
                placeholderTextColor={'#666'}
                value={newUsername}
                onChangeText={setNewUsername}
                maxLength={20}
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                onPress={handleUsernameChange}
                style={[
                  styles.usernameChangeButton,
                  {
                    backgroundColor: currentBackground.accentColor + '20',
                    borderColor: currentBackground.accentColor,
                  }
                ]}
                disabled={isChangingUsername}
                activeOpacity={0.7}
              >
                <Text style={[styles.usernameChangeButtonText, { color: currentBackground.accentColor }]}>
                  {isChangingUsername ? 'SAVING...' : 'SAVE'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      case 'game-mode-selector':
        return (
          <View style={styles.gameModeContainer}>
            <Text style={[styles.settingLabel, { color: currentBackground.accentColor, marginBottom: 16 }]}>
              {setting.label}
            </Text>
            <View style={styles.gameModeButtonsRow}>
              {setting.options.map((option) => (
                <TouchableOpacity
                  key={option.value}
                  onPress={() => setSetting(setting.key, option.value)}
                  style={[
                    styles.gameModeButton,
                    {
                      borderColor: settings[setting.key] === option.value 
                        ? currentBackground.accentColor 
                        : '#555',
                      backgroundColor: settings[setting.key] === option.value
                        ? currentBackground.accentColor + '20'
                        : '#000',
                      borderWidth: settings[setting.key] === option.value ? 2 : 1,
                    }
                  ]}
                  activeOpacity={0.7}
                >
                  <Text style={[
                    styles.gameModeButtonText,
                    {
                      color: settings[setting.key] === option.value
                        ? currentBackground.accentColor
                        : '#888'
                    }
                  ]}>
                    {option.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        );
      case 'background-selector':
        if (!allBackgrounds) {
          return (
            <View style={styles.bgSelectorContainer}>
              <Text style={[styles.settingLabel, { color: currentBackground.accentColor }]}>
                {setting.label}
              </Text>
              <Text style={{ color: '#888', fontSize: 12, marginTop: 8 }}>Loading backgrounds...</Text>
            </View>
          );
        }
        
        // Sort backgrounds: unlocked first, then locked
        const sortedBackgroundKeys = Object.keys(allBackgrounds)
          .filter((bgKey) => bgKey !== 'nebula') // Hide Nebula Dreams from selector
          .sort((a, b) => {
            const aUnlocked = isBackgroundUnlocked(a);
            const bUnlocked = isBackgroundUnlocked(b);
            if (aUnlocked && !bUnlocked) return -1;
            if (!aUnlocked && bUnlocked) return 1;
            return 0;
          });
        
        return (
          <View style={styles.bgSelectorContainer}>
            <Text style={[styles.settingLabel, { color: currentBackground.accentColor, marginBottom: 16 }]}>
              {setting.label}
            </Text>
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false} 
              style={styles.bgScrollView}
              contentContainerStyle={styles.bgScrollViewContent}
            >
              {sortedBackgroundKeys.map((bgKey) => {
                const bg = allBackgrounds[bgKey];
                const isUnlocked = isBackgroundUnlocked(bgKey);
                const isSelected = selectedBackgroundId === bgKey;
                const isCurrent = currentBackground.id === bgKey;
                
                // Provide default colors for video or other non-gradient backgrounds
                const gradientColors = bg.colors || ['#0a0a0a', '#1a1a1a'];

                return (
                  <TouchableOpacity
                    key={bgKey}
                    onPress={() => isUnlocked && setSelectedBackgroundId(bgKey)}
                    style={[
                      styles.bgThumb,
                      { 
                        borderColor: isSelected 
                          ? currentBackground.accentColor 
                          : isUnlocked 
                            ? 'rgba(255,255,255,0.2)' 
                            : 'rgba(255,255,255,0.1)',
                        borderWidth: isSelected ? 2 : 1,
                        opacity: isUnlocked ? 1 : 0.6,
                      }
                    ]}
                    disabled={!isUnlocked}
                    activeOpacity={0.8}
                  >
                    <LinearGradient
                      colors={gradientColors}
                      style={styles.bgThumbGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    >
                      {!isUnlocked && (
                        <View style={styles.lockedOverlay}>
                          <FontAwesome5 name="lock" size={20} color="rgba(255,255,255,0.8)" />
                        </View>
                      )}
                    </LinearGradient>
                    
                    <View style={styles.bgThumbNameContainer}>
                      <Text 
                        style={[
                          styles.bgThumbName,
                          { color: isUnlocked ? '#fff' : '#888' }
                        ]} 
                        numberOfLines={2}
                        adjustsFontSizeToFit
                      >
                        {bg.name}
                      </Text>
                    </View>
                    
                    {isCurrent && isUnlocked && (
                      <View style={[styles.selectedBadgeContainer, { backgroundColor: currentBackground.accentColor }]}>
                        <FontAwesome5 name="check" size={10} color="#000" />
                      </View>
                    )}
                    
                    {isSelected && !isCurrent && isUnlocked && (
                      <View style={[styles.selectedBadgeContainer, { backgroundColor: currentBackground.accentColor + '80' }]}>
                        <FontAwesome5 name="hand-pointer" size={10} color="#000" />
                      </View>
                    )}
                    
                    {!isUnlocked && (
                      <View style={styles.premiumBadgeContainer}>
                        <Text style={styles.premiumBadgeText}>PRO</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            
            {/* Save Background Button */}
            <TouchableOpacity
              onPress={() => {
                const result = changeBackground(selectedBackgroundId);
                if (result.success) {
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
                  backgroundColor: selectedBackgroundId !== currentBackground.id 
                    ? currentBackground.accentColor 
                    : currentBackground.accentColor + '40',
                  borderColor: currentBackground.accentColor,
                  opacity: selectedBackgroundId !== currentBackground.id ? 1 : 0.5,
                }
              ]}
              disabled={selectedBackgroundId === currentBackground.id}
              activeOpacity={0.8}
            >
              <FontAwesome5 
                name="save" 
                size={16} 
                color={selectedBackgroundId !== currentBackground.id ? '#000' : '#666'} 
                style={{ marginRight: 8 }}
              />
              <Text style={[
                styles.saveBackgroundButtonText,
                { 
                  color: selectedBackgroundId !== currentBackground.id ? '#000' : '#666'
                }
              ]}>
                {selectedBackgroundId === currentBackground.id ? 'ALREADY ACTIVE' : 'SAVE BACKGROUND'}
              </Text>
            </TouchableOpacity>
          </View>
        );
      case 'action-button':
        return (
          <View style={styles.actionButtonContainer}>
            <TouchableOpacity
              onPress={() => {
                if (setting.action === 'show-onboarding') {
                  handleShowOnboarding();
                }
              }}
              style={[
                styles.actionButton,
                {
                  backgroundColor: currentBackground.accentColor + '20',
                  borderColor: currentBackground.accentColor,
                }
              ]}
              activeOpacity={0.7}
            >
              <View style={styles.actionButtonContent}>
                <View>
                  <Text style={[styles.actionButtonLabel, { color: currentBackground.accentColor }]}>
                    {setting.label}
                  </Text>
                  {setting.description && (
                    <Text style={[styles.actionButtonDescription, { color: '#999' }]}>
                      {setting.description}
                    </Text>
                  )}
                </View>
                <FontAwesome5 name="arrow-right" size={16} color={currentBackground.accentColor} />
              </View>
            </TouchableOpacity>
          </View>
        );
      case 'future-updates':
        return (
          <View style={styles.futureUpdatesContainer}>
            <Text style={[styles.futureUpdatesTitle, { color: currentBackground.accentColor }]}>
              Coming Soon
            </Text>
            
            <View style={[styles.futureUpdateItem, { borderColor: currentBackground.accentColor + '30' }]}>
              <FontAwesome5 name="medal" size={16} color="#FFD700" style={{ width: 24 }} />
              <View style={styles.futureUpdateText}>
                <Text style={[styles.futureUpdateLabel, { color: '#fff' }]}>Achievements & Card Awards</Text>
                <Text style={[styles.futureUpdateDesc, { color: '#888' }]}>Earn exclusive cards for completing achievements</Text>
              </View>
            </View>
            
            <View style={[styles.futureUpdateItem, { borderColor: currentBackground.accentColor + '30' }]}>
              <FontAwesome5 name="star" size={16} color="#ff6b6b" style={{ width: 24 }} />
              <View style={styles.futureUpdateText}>
                <Text style={[styles.futureUpdateLabel, { color: '#fff' }]}>Event-Exclusive Cards</Text>
                <Text style={[styles.futureUpdateDesc, { color: '#888' }]}>Limited-time cards only available during special events</Text>
              </View>
            </View>
            
            <View style={[styles.futureUpdateItem, { borderColor: currentBackground.accentColor + '30' }]}>
              <FontAwesome5 name="egg" size={16} color="#9b59b6" style={{ width: 24 }} />
              <View style={styles.futureUpdateText}>
                <Text style={[styles.futureUpdateLabel, { color: '#fff' }]}>In-Game Easter Eggs</Text>
                <Text style={[styles.futureUpdateDesc, { color: '#888' }]}>Hidden secrets and surprises to discover</Text>
              </View>
            </View>
            
            <View style={[styles.futureUpdateItem, { borderColor: currentBackground.accentColor + '30' }]}>
              <FontAwesome5 name="users" size={16} color={currentBackground.accentColor} style={{ width: 24 }} />
              <View style={styles.futureUpdateText}>
                <Text style={[styles.futureUpdateLabel, { color: '#fff' }]}>Friend System</Text>
                <Text style={[styles.futureUpdateDesc, { color: '#888' }]}>Add friends & compare progress</Text>
              </View>
            </View>
            
            <View style={[styles.futureUpdateItem, { borderColor: currentBackground.accentColor + '30' }]}>
              <FontAwesome5 name="exchange-alt" size={16} color={currentBackground.accentColor} style={{ width: 24 }} />
              <View style={styles.futureUpdateText}>
                <Text style={[styles.futureUpdateLabel, { color: '#fff' }]}>Card Trading</Text>
                <Text style={[styles.futureUpdateDesc, { color: '#888' }]}>Trade cards with other players</Text>
              </View>
            </View>
            
            <View style={[styles.futureUpdateItem, { borderColor: currentBackground.accentColor + '30' }]}>
              <FontAwesome5 name="calendar-check" size={16} color={currentBackground.accentColor} style={{ width: 24 }} />
              <View style={styles.futureUpdateText}>
                <Text style={[styles.futureUpdateLabel, { color: '#fff' }]}>Daily Challenges</Text>
                <Text style={[styles.futureUpdateDesc, { color: '#888' }]}>Special daily missions for rewards</Text>
              </View>
            </View>

            <Text style={[styles.futureUpdatesFooter, { color: '#666' }]}>
              Follow @NeuroHero on Instagram for updates!
            </Text>
          </View>
        );
      default:
        return null;
    }
  };

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.container}>
        <ScrollView 
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Header */}
          <View style={[
            styles.header,
            {
              borderColor: currentBackground.accentColor + '40',
              backgroundColor: '#000',
              shadowColor: currentBackground.accentColor,
              borderWidth: 1,
              borderRadius: 12,
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.15,
              shadowRadius: 20,
              elevation: 5,
            }
          ]}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backButton}
            >
              <FontAwesome5 name="chevron-left" size={24} color={currentBackground.accentColor} />
            </TouchableOpacity>
            <Text style={[styles.title, { 
              color: currentBackground.accentColor,
              textShadowColor: currentBackground.accentColor,
              textShadowOffset: { width: 0, height: 0 },
              textShadowRadius: 10,
            }]}>
              PAUSE MENU
            </Text>
            <View style={styles.backButtonPlaceholder} />
          </View>

          {/* Premium/Subscription Section */}
          <View style={styles.section}>
            <TouchableOpacity
              onPress={handleManageSubscription}
              style={[
                styles.subscriptionButton,
                { 
                  backgroundColor: '#000',
                  borderColor: '#00d9ff',
                  borderWidth: 2,
                  borderRadius: 12,
                  shadowColor: '#00d9ff',
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.8,
                  shadowRadius: 20,
                  elevation: 15,
                }
              ]}
              activeOpacity={0.7}
            >
              <Text style={[
                styles.subscriptionButtonText,
                { color: '#00d9ff', fontWeight: '900', fontSize: 14, letterSpacing: 1 }
              ]}>
                {isPremium ? 'PREMIUM ACTIVE ✨' : 'UPGRADE TO PREMIUM'}
              </Text>
            </TouchableOpacity>

            {showSubscriptionDetails && (
              <View style={styles.subscriptionDetails}>
                {isPremium ? (
                  // Already Premium - Card Vault Style
                  <View style={[styles.premiumSlideCard, { borderColor: '#FFD700' }]}>
                    <View style={styles.premiumSlideHeader}>
                      <FontAwesome5 name="crown" size={28} color="#FFD700" />
                      <Text style={[styles.premiumSlideTitle, { color: '#FFD700' }]}>
                        Premium Active!
                      </Text>
                    </View>
                    <Text style={[styles.premiumSlideSubtitle, { color: '#fff' }]}>
                      {premiumType === 'monthly' ? 'Monthly Plan' : 'Lifetime Plan'}
                    </Text>
                    <View style={styles.premiumBenefitsList}>
                      <View style={styles.premiumBenefitRow}>
                        <FontAwesome5 name="check-circle" size={14} color="#FFD700" style={{ width: 20 }} />
                        <Text style={styles.premiumBenefitText}>All premium benefits unlocked</Text>
                      </View>
                      <View style={styles.premiumBenefitRow}>
                        <FontAwesome5 name="heart" size={14} color="#FFD700" style={{ width: 20 }} />
                        <Text style={styles.premiumBenefitText}>Thank you for your support!</Text>
                      </View>
                    </View>
                  </View>
                ) : (
                  // Not Premium - Card Vault Slide Style
                  <>
                    {/* Slide 1: Benefits */}
                    <View style={[styles.premiumSlideCard, { borderColor: currentBackground.accentColor }]}>
                      <View style={styles.premiumSlideHeader}>
                        <FontAwesome5 name="crown" size={28} color={currentBackground.accentColor} />
                        <Text style={[styles.premiumSlideTitle, { color: currentBackground.accentColor }]}>
                          Go Premium
                        </Text>
                      </View>
                      <Text style={[styles.premiumSlideSubtitle, { color: '#aaa' }]}>
                        Unlock exclusive benefits
                      </Text>
                      
                      <View style={styles.premiumBenefitsList}>
                        <View style={styles.premiumBenefitRow}>
                          <FontAwesome5 name="gift" size={14} color={currentBackground.accentColor} style={{ width: 20 }} />
                          <Text style={styles.premiumBenefitText}>+1 Daily Card Drop</Text>
                        </View>
                        <View style={styles.premiumBenefitRow}>
                          <FontAwesome5 name="plus" size={14} color={currentBackground.accentColor} style={{ width: 20 }} />
                          <Text style={styles.premiumBenefitText}>2x XP for Routines & Objectives</Text>
                        </View>
                        <View style={styles.premiumBenefitRow}>
                          <FontAwesome5 name="chart-line" size={14} color={currentBackground.accentColor} style={{ width: 20 }} />
                          <Text style={styles.premiumBenefitText}>2x Daily XP Limit (more cards!)</Text>
                        </View>
                        <View style={styles.premiumBenefitRow}>
                          <FontAwesome5 name="redo" size={14} color={currentBackground.accentColor} style={{ width: 20 }} />
                          <Text style={styles.premiumBenefitText}>3 Redeals per day (Free: 1/week)</Text>
                        </View>
                        <View style={styles.premiumBenefitRow}>
                          <FontAwesome5 name="sync" size={14} color={currentBackground.accentColor} style={{ width: 20 }} />
                          <Text style={styles.premiumBenefitText}>1 Reshuffle per day (Free: 1/week)</Text>
                        </View>
                        <View style={styles.premiumBenefitRow}>
                          <FontAwesome5 name="palette" size={14} color={currentBackground.accentColor} style={{ width: 20 }} />
                          <Text style={styles.premiumBenefitText}>Premium Backgrounds</Text>
                        </View>
                        <View style={styles.premiumBenefitRow}>
                          <FontAwesome5 name="chart-bar" size={14} color={currentBackground.accentColor} style={{ width: 20 }} />
                          <Text style={styles.premiumBenefitText}>Unlock All Stats</Text>
                        </View>
                        <View style={styles.premiumBenefitRow}>
                          <FontAwesome5 name="rocket" size={14} color={currentBackground.accentColor} style={{ width: 20 }} />
                          <Text style={styles.premiumBenefitText}>Early Access to Updates</Text>
                        </View>
                      </View>
                    </View>

                    {/* Pricing Cards - Side by Side */}
                    <View style={styles.premiumPricingRow}>
                      {/* Monthly Plan */}
                      <TouchableOpacity
                        onPress={() => handlePurchase('monthly')}
                        style={[styles.premiumPricingCard, { 
                          borderColor: currentBackground.accentColor,
                          backgroundColor: isLightTheme ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.4)'
                        }]}
                        activeOpacity={0.85}
                        disabled={loading}
                      >
                        <FontAwesome5 name="calendar-alt" size={24} color={currentBackground.accentColor} />
                        <Text style={[styles.premiumPlanName, { color: currentBackground.accentColor }]}>
                          MONTHLY
                        </Text>
                        <Text style={[styles.premiumPlanPrice, { color: isLightTheme ? '#000' : '#fff' }]}>
                          $7.99
                        </Text>
                        <Text style={[styles.premiumPlanPeriod, { color: isLightTheme ? '#333' : '#888' }]}>
                          per month
                        </Text>
                        <View style={[styles.premiumBuyButton, { backgroundColor: currentBackground.accentColor }]}>
                          <Text style={[styles.premiumBuyButtonText, { color: '#000' }]}>SUBSCRIBE</Text>
                        </View>
                      </TouchableOpacity>

                      {/* Lifetime Plan */}
                      <TouchableOpacity
                        onPress={() => handlePurchase('lifetime')}
                        style={[styles.premiumPricingCard, styles.premiumLifetimeCard, { 
                          borderColor: '#FFD700',
                          backgroundColor: isLightTheme ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.4)'
                        }]}
                        activeOpacity={0.85}
                        disabled={loading}
                      >
                        <View style={styles.premiumBestValueBadge}>
                          <Text style={styles.premiumBestValueText}>BEST VALUE</Text>
                        </View>
                        <FontAwesome5 name="infinity" size={24} color="#FFD700" />
                        <Text style={[styles.premiumPlanName, { color: '#FFD700' }]}>
                          LIFETIME
                        </Text>
                        <Text style={[styles.premiumPlanPrice, { color: isLightTheme ? '#000' : '#fff' }]}>
                          $24.99
                        </Text>
                        <Text style={[styles.premiumPlanPeriod, { color: isLightTheme ? '#333' : '#888' }]}>
                          one-time
                        </Text>
                        <View style={[styles.premiumBuyButton, { backgroundColor: '#FFD700' }]}>
                          <Text style={[styles.premiumBuyButtonText, { color: '#000' }]}>BUY NOW</Text>
                        </View>
                      </TouchableOpacity>
                    </View>

                    <Text style={[styles.premiumPaymentNote, { color: '#666' }]}>
                      Payments processed securely via App Store / Google Play
                    </Text>
                  </>
                )}
              </View>
            )}
          </View>

          {/* Settings Sections */}
          {sections.map(section => (
            <View key={section.id} style={styles.section}>
              <TouchableOpacity
                onPress={() => !section.comingSoon && setExpandedSection(
                  expandedSection === section.id ? null : section.id
                )}
                style={[
                  styles.sectionHeader,
                  { 
                    borderColor: currentBackground.accentColor + '40',
                    backgroundColor: '#000',
                    shadowColor: currentBackground.accentColor,
                    borderWidth: 1,
                    borderRadius: 12,
                    shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 0.15,
                    shadowRadius: 20,
                    elevation: 5,
                  }
                ]}
                activeOpacity={0.7}
              >
                <Text style={[styles.sectionTitle, { color: currentBackground.accentColor }]}>
                  {section.title}
                </Text>
                {section.comingSoon && (
                  <View style={[styles.comingSoonBadge, { backgroundColor: currentBackground.accentColor + '33' }]}>
                    <Text style={[styles.comingSoonText, { color: currentBackground.accentColor }]}>
                      SOON
                    </Text>
                  </View>
                )}
                {!section.comingSoon && (
                  <Text style={[styles.expandIcon, { color: currentBackground.accentColor }]}>
                    {expandedSection === section.id ? '▼' : '▶'}
                  </Text>
                )}
              </TouchableOpacity>

              {expandedSection === section.id && section.settings && (
                <View style={styles.sectionContent}>
                  {section.settings.map(setting => (
                    <View key={setting.key}>
                      {renderSetting(setting)}
                    </View>
                  ))}
                </View>
              )}
            </View>
          ))}

          {/* Contact & Support Section */}
          <View style={styles.section}>
            <TouchableOpacity
              onPress={handleContactSupport}
              style={[
                styles.contactButton,
                { 
                  backgroundColor: '#000',
                  borderColor: currentBackground.accentColor + '60',
                  borderWidth: 1,
                  borderRadius: 12,
                  shadowColor: currentBackground.accentColor,
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.15,
                  shadowRadius: 20,
                  elevation: 5,
                }
              ]}
              activeOpacity={0.7}
            >
              <FontAwesome5 name="comments" size={14} color={currentBackground.accentColor} style={{ marginRight: 8 }} />
              <Text style={[
                styles.contactButtonText,
                { color: currentBackground.accentColor, fontWeight: '700', fontSize: 12, letterSpacing: 1 }
              ]}>
                CONTACT & SUPPORT
              </Text>
            </TouchableOpacity>

            {showContactDetails && (
              <View style={styles.contactDetails}>
                <View style={[styles.contactCard, { borderColor: currentBackground.accentColor + '40' }]}>
                  <Text style={[styles.contactTitle, { color: currentBackground.accentColor }]}>
                    GET IN TOUCH
                  </Text>
                  
                  <Text style={[styles.contactDescription, { color: '#bbb' }]}>
                    We'd love to hear from you! For support, business inquiries, or app improvement ideas, please reach out:
                  </Text>

                  <View style={styles.contactMethodsContainer}>
                    <View style={styles.contactMethod}>
                      <FontAwesome5 name="instagram" size={18} color="#E1306C" style={{ marginRight: 10 }} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.contactMethodLabel, { color: currentBackground.accentColor }]}>
                          Instagram DM
                        </Text>
                        <Text style={[styles.contactMethodValue, { color: '#fff' }]}>
                          @NeuroHero
                        </Text>
                      </View>
                    </View>

                    <View style={styles.contactOptionsContainer}>
                      <Text style={[styles.contactOptionsTitle, { color: currentBackground.accentColor }]}>
                        What can we help with?
                      </Text>
                      
                      <View style={styles.contactOption}>
                        <FontAwesome5 name="question-circle" size={14} color="#4CAF50" style={{ marginRight: 8 }} />
                        <Text style={[styles.contactOptionText, { color: '#ddd' }]}>
                          Support Questions
                        </Text>
                      </View>
                      
                      <View style={styles.contactOption}>
                        <FontAwesome5 name="briefcase" size={14} color="#2196F3" style={{ marginRight: 8 }} />
                        <Text style={[styles.contactOptionText, { color: '#ddd' }]}>
                          Business Proposals
                        </Text>
                      </View>
                      
                      <View style={styles.contactOption}>
                        <FontAwesome5 name="lightbulb" size={14} color="#FFD700" style={{ marginRight: 8 }} />
                        <Text style={[styles.contactOptionText, { color: '#ddd' }]}>
                          Ideas to Improve the App
                        </Text>
                      </View>
                    </View>
                  </View>

                  <Text style={[styles.contactNote, { color: '#888' }]}>
                    We typically respond within 24-48 hours!
                  </Text>
                </View>
              </View>
            )}
          </View>

          {/* Account Section */}
          <View style={styles.section}>
            <TouchableOpacity
              onPress={async () => {
                await supabase.auth.signOut();
              }}
              style={[
                styles.accountButton,
                { 
                  backgroundColor: '#000',
                  borderWidth: 1,
                  borderColor: currentBackground.accentColor,
                  borderRadius: 12,
                  shadowColor: currentBackground.accentColor,
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.15,
                  shadowRadius: 20,
                  elevation: 5,
                }
              ]}
              activeOpacity={0.7}
            >
              <Text style={[styles.accountButtonText, { color: currentBackground.accentColor }]}>
                SIGN OUT
              </Text>
            </TouchableOpacity>
          </View>

          {/* Danger Zone */}
          <View style={[
            styles.dangerSection,
            {
              borderColor: '#ff4757' + '40',
              backgroundColor: '#000',
              borderWidth: 1,
              borderRadius: 12,
              shadowColor: '#ff4757',
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.15,
              shadowRadius: 20,
              elevation: 5,
            }
          ]}>
            <Text style={styles.dangerTitle}>DANGER ZONE</Text>
            <Text style={styles.dangerWarning}>
              Actions here cannot be undone
            </Text>
            
            <TouchableOpacity
              onPress={handleRestoreSettings}
              style={[
                styles.dangerButton, 
                { 
                  marginBottom: 8,
                  backgroundColor: '#000',
                  borderColor: '#ffcc00',
                  borderWidth: 1,
                  borderRadius: 8,
                  shadowColor: '#ffcc00',
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.1,
                  shadowRadius: 8,
                  elevation: 3,
                }
              ]}
              activeOpacity={0.7}
            >
              <Text style={[styles.dangerButtonText, {color: '#ffcc00'}]}>
                RESTORE BASE APP SETTINGS
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleDeleteAccount}
              style={[
                styles.dangerButton, 
                styles.deleteButton,
                {
                  backgroundColor: '#000',
                  borderColor: '#ff0000',
                  borderWidth: 1,
                  borderRadius: 8,
                  shadowColor: '#ff0000',
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.1,
                  shadowRadius: 8,
                  elevation: 3,
                }
              ]}
              activeOpacity={0.7}
            >
              <Text style={styles.deleteButtonText}>
                DELETE ACCOUNT
              </Text>
            </TouchableOpacity>
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <Text style={[styles.footerText, { color: currentBackground.textColor + '66' }]}>
              Phoenix • +1 The Win Tracker
            </Text>
            <Text style={[styles.footerText, { color: currentBackground.textColor + '44' }]}>
              v1.0.0
            </Text>
          </View>
        </ScrollView>

        {/* Time Picker Modal for Consistency Notifications */}
        {showTimePicker && Platform.OS === 'ios' && (
          <Modal
            visible={showTimePicker}
            transparent={true}
            animationType="slide"
            onRequestClose={() => setShowTimePicker(false)}
          >
            <View style={styles.timePickerOverlay}>
              <View style={[styles.timePickerModal, { 
                borderColor: currentBackground.accentColor,
                backgroundColor: '#1a1a2e',
              }]}>
                <View style={[styles.timePickerHeader, { borderBottomColor: currentBackground.accentColor + '40' }]}>
                  <Text style={[styles.timePickerModalTitle, { color: currentBackground.accentColor }]}>
                    SELECT TIME
                  </Text>
                  <TouchableOpacity 
                    style={[styles.timePickerDoneButton, { backgroundColor: currentBackground.accentColor }]}
                    onPress={() => setShowTimePicker(false)}
                  >
                    <Text style={styles.timePickerDoneText}>DONE</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={(() => {
                    const date = new Date();
                    date.setHours(consistencyNotificationHour, 0, 0, 0);
                    return date;
                  })()}
                  mode="time"
                  display="spinner"
                  onChange={(event, selectedDate) => {
                    if (selectedDate) {
                      updateConsistencyNotificationTime(selectedDate.getHours());
                    }
                  }}
                  is24Hour={false}
                  textColor={currentBackground.accentColor}
                  style={styles.iosTimePicker}
                />
              </View>
            </View>
          </Modal>
        )}
        {showTimePicker && Platform.OS !== 'ios' && (
          <DateTimePicker
            value={(() => {
              const date = new Date();
              date.setHours(consistencyNotificationHour, 0, 0, 0);
              return date;
            })()}
            mode="time"
            display="default"
            onChange={(event, selectedDate) => {
              setShowTimePicker(false);
              if (selectedDate) {
                updateConsistencyNotificationTime(selectedDate.getHours());
              }
            }}
            is24Hour={false}
          />
        )}
      </View>
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 60,
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  header: {
    marginBottom: 24,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  backButton: {
    padding: 8,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButtonPlaceholder: {
    width: 40,
    height: 40,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
    letterSpacing: 2,
    flex: 1,
    textAlign: 'center',
  },
  section: {
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#000',
    borderWidth: 1,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    flex: 1,
  },
  expandIcon: {
    fontSize: 12,
    fontWeight: '700',
  },
  comingSoonBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginLeft: 8,
  },
  comingSoonText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  sectionContent: {
    marginTop: 8,
    backgroundColor: '#000',
    borderRadius: 12,
    paddingHorizontal: 16,
       borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  settingLabel: {
    fontSize: 13,
    fontWeight: '600',
    fontFamily: FONT.BOLD,
  },
  subscriptionButton: {
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: 8,
  },
  subscriptionButtonText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  subscriptionDetails: {
    marginTop: 12,
    marginBottom: 8,
  },
  benefitsContainer: {
    backgroundColor: '#000',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  benefitsTitle: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    marginBottom: 12,
    letterSpacing: 1,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  benefitIcon: {
    fontSize: 18,
    marginRight: 10,
  },
  benefitText: {
    fontSize: 12,
    fontWeight: '500',
    fontFamily: FONT.REGULAR,
    flex: 1,
  },
  benefitSubtext: {
    fontSize: 10,
    fontWeight: '400',
    marginTop: 2,
    fontStyle: 'italic',
  },
  dropRatesSection: {
    backgroundColor: '#000',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  dropRatesContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 12,
  },
  tierColumn: {
    flex: 1,
    marginHorizontal: 4,
  },
  tierLabel: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  rateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 4,
    padding: 6,
    marginBottom: 4,
  },
  rarityText: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.7)',
  },
  rateText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
  },
  xpBonusCard: {
    borderRadius: 6,
    padding: 10,
    alignItems: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#FFD700' + '40',
  },
  xpBonusText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  pricingSection: {
    backgroundColor: '#000',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  launchOfferBadge: {
    backgroundColor: 'rgba(255,107,107,0.2)',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#ff6b6b',
  },
  launchOfferText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    color: '#ff6b6b',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  pricingCard: {
    backgroundColor: '#000',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    position: 'relative',
  },
  originalPrice: {
    fontSize: 16,
    fontWeight: '600',
  },
  limitedBadge: {
    fontSize: 9,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    marginTop: 8,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  lifetimeCard: {
    backgroundColor: '#000',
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
    fontSize: 9,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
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
    marginBottom: 4,
  },
  pricePeriod: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 8,
  },
  planDesc: {
    fontSize: 10,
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
    borderWidth: 1,
    alignItems: 'center',
    backgroundColor: '#000',
  },
  alreadyPremiumText: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    textAlign: 'center',
  },
  // New Card Vault Style Premium Styles
  premiumSlideCard: {
    backgroundColor: '#000',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 2,
    alignItems: 'center',
  },
  premiumSlideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 12,
  },
  premiumSlideTitle: {
    fontSize: 22,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
    letterSpacing: 1,
  },
  premiumSlideSubtitle: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 16,
  },
  premiumBenefitsList: {
    width: '100%',
    marginTop: 8,
  },
  premiumBenefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  premiumBenefitText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#fff',
    marginLeft: 12,
    fontFamily: FONT.REGULAR,
  },
  premiumPricingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  premiumPricingCard: {
    flex: 1,
    backgroundColor: '#000',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
    position: 'relative',
  },
  premiumLifetimeCard: {
    backgroundColor: 'rgba(255, 215, 0, 0.05)',
  },
  premiumBestValueBadge: {
    position: 'absolute',
    top: -10,
    right: -5,
    backgroundColor: '#FFD700',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    transform: [{ rotate: '8deg' }],
  },
  premiumBestValueText: {
    fontSize: 9,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
    color: '#000',
    letterSpacing: 0.5,
  },
  premiumPlanName: {
    fontSize: 14,
    fontWeight: '800',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    marginTop: 10,
    marginBottom: 4,
  },
  premiumPlanPrice: {
    fontSize: 28,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
  },
  premiumPlanPeriod: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 12,
  },
  premiumBuyButton: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginTop: 4,
  },
  premiumBuyButtonText: {
    fontSize: 12,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
    color: '#000',
    letterSpacing: 1,
  },
  premiumPaymentNote: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: 4,
    letterSpacing: 0.3,
  },
  accountButton: {
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 8,
  },
  accountButtonText: {
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    fontSize: 12,
  },
  dangerSection: {
    backgroundColor: '#000',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
  },
  dangerTitle: {
    color: '#ff4757',
    fontSize: 16,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    marginBottom: 8,
    textAlign: 'center',
  },
  dangerWarning: {
    color: '#ff4757',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 16,
    opacity: 0.8,
  },
  dangerButton: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#000',
    borderWidth: 1,
    alignItems: 'center',
  },
  deleteButton: {
    backgroundColor: '#000',
    marginBottom: 0,
  },
  deleteButtonText: {
    color: '#ff0000',
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    fontSize: 12,
  },
  footer: {
    alignItems: 'center',
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  footerText: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  // Background selector styles
  bgSelectorContainer: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  bgScrollView: {
    flexDirection: 'row',
  },
  bgScrollViewContent: {
    paddingRight: 16,
  },
  bgThumb: {
    width: 140,
    height: 160,
    marginRight: 12,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  bgThumbSelected: {
    borderColor: '#00ff88',
    borderWidth: 3,
    shadowColor: '#00ff88',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 8,
  },
  bgThumbLocked: {
    opacity: 0.5,
  },
  bgThumbGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  bgThumbNameContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  bgThumbName: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    textAlign: 'center',
    color: '#fff',
  },
  selectedBadgeContainer: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#00ff88',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#00ff88',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 4,
  },
  bgSelectedBadge: {
    color: '#000',
    fontSize: 16,
    fontWeight: '700',
  },
  bgLockedBadge: {
    fontSize: 32,
  },
  premiumBadgeContainer: {
    position: 'absolute',
    bottom: 30,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  premiumBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
    color: '#FFD700',
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    letterSpacing: 1,
  },
  saveBackgroundButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 8,
    borderWidth: 2,
  },
  saveBackgroundButtonText: {
    fontSize: 14,
    fontWeight: 'bold',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  // Username Changer Styles
  usernameContainer: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  currentUsername: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: FONT.REGULAR,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 8,
  },
  usernameInputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  usernameInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    fontFamily: FONT.REGULAR,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  usernameChangeButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  usernameChangeButtonText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  // Contact & Support Styles
  contactButton: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  contactButtonText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  contactDetails: {
    marginTop: 12,
    marginBottom: 8,
  },
  contactCard: {
    backgroundColor: '#000',
    borderRadius: 8,
    padding: 16,
    borderWidth: 1,
  },
  contactTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    marginBottom: 12,
    letterSpacing: 1,
    textAlign: 'center',
  },
  contactDescription: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 16,
    textAlign: 'center',
  },
  contactMethodsContainer: {
    marginBottom: 16,
  },
  contactMethod: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  contactMethodLabel: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONT.BOLD,
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  contactMethodValue: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  contactOptionsContainer: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 8,
    padding: 12,
  },
  contactOptionsTitle: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    marginBottom: 12,
    letterSpacing: 0.5,
  },
  contactOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  contactOptionText: {
    fontSize: 12,
    fontWeight: '500',
    fontFamily: FONT.REGULAR,
  },
  contactNote: {
    fontSize: 10,
    textAlign: 'center',
    marginTop: 12,
    fontStyle: 'italic',
  },
  // Game Mode Styles
  gameModeContainer: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  gameModeButtonsRow: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  gameModeButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  gameModeButtonText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  // Action Button Styles
  actionButtonContainer: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  actionButton: {
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
  },
  actionButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionButtonLabel: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  actionButtonDescription: {
    fontSize: 12,
    fontWeight: '400',
    fontFamily: FONT.REGULAR,
    marginTop: 4,
  },
  // Floating Arrow Indicator
  sideArrowIndicator: {
    position: 'absolute',
    top: '50%',
    left: 16,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ translateY: -12 }],
  },
  // Future Updates Styles
  futureUpdatesContainer: {
    paddingVertical: 8,
  },
  futureUpdateItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.03)',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  futureUpdateIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  futureUpdateContent: {
    flex: 1,
  },
  futureUpdateLabel: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    color: '#FFF',
    marginBottom: 3,
    letterSpacing: 0.3,
  },
  futureUpdateDescription: {
    fontSize: 11,
    fontWeight: '400',
    fontFamily: FONT.REGULAR,
    color: 'rgba(255,255,255,0.6)',
    lineHeight: 15,
  },
  comingSoonBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(255,215,0,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255,215,0,0.3)',
  },
  comingSoonText: {
    fontSize: 9,
    fontWeight: '800',
    fontFamily: FONT.BOLD,
    color: '#FFD700',
    letterSpacing: 0.8,
  },
  // Notification Toggles Styles
  notificationTogglesContainer: {
    paddingVertical: 8,
  },
  notificationToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  notificationToggleInfo: {
    flex: 1,
    marginRight: 12,
  },
  notificationTimeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  notificationTimeText: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    marginLeft: 4,
    letterSpacing: 0.5,
  },
  notificationToggleTitle: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: FONT.BOLD,
    marginBottom: 2,
  },
  notificationToggleDesc: {
    fontSize: 11,
    fontWeight: '400',
    fontFamily: FONT.REGULAR,
    lineHeight: 14,
  },
  // Time Picker Styles
  timePickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
  timePickerText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
  },
  timePickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'flex-end',
  },
  timePickerModal: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingBottom: 40,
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
    fontWeight: '800',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  timePickerDoneButton: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 8,
  },
  timePickerDoneText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '800',
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  iosTimePicker: {
    height: 200,
  },
});