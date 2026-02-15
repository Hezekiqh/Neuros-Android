import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  SafeAreaView,
  ScrollView,
  Alert,
  TextInput,
  ActivityIndicator,
  Linking,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from '../../../utils/haptics';
import { fonts } from '../../../utils/fonts';
import { useScreenTime } from '../ScreenTime/ScreenTimeContext';
import { useBackground } from '../../BackgroundContext';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import * as Notifications from 'expo-notifications';
// Native IAP for in-app purchases
import { purchaseProduct, PRODUCT_IDS, restorePurchases, initializeIAP } from '../../../utils/nativeIAP';
import { supabase } from '../../Superbase/supabaseClient';
import { LEGAL_URLS } from '../../../constants/legal';

// Using Orbitron font families to match AttributesScreen
const FONT = {
  TITLE: fonts.orbitronBold,
  BUTTON: fonts.orbitronBold,
  REGULAR: fonts.orbitronRegular,
  BLACK: fonts.orbitronBlack,
  BOLD: fonts.orbitronBold,
};
const { width, height } = Dimensions.get('window');

// ⭐️ NEW ONBOARDING FLOW - 6 slides
const ONBOARDING_STEPS = [
  {
    id: 1,
    title: 'Welcome to Neuros! The Routine Focus TCG',
    icon: 'happy-outline',
    color: '#00d9ff',
  },
  {
    id: 2,
    title: 'Choose Your Background Theme',
    icon: 'color-palette-outline',
    color: '#9d4edd',
    hasBackgroundSelect: true,
  },
  {
    id: 3,
    title: "This App's Purpose",
    icon: 'bulb-outline',
    color: '#ff9500',
    hasScreenTimeStats: true,
  },
  {
    id: 4,
    title: 'Block Distracting Apps',
    icon: 'shield-checkmark-outline',
    color: '#ff6b6b',
    hasAppSelect: true,
    platformOnly: 'ios', // Only show on iOS — Android doesn't have Screen Time API
  },
  {
    id: 5,
    title: 'App Blocker Active!',
    icon: 'lock-closed-outline',
    color: '#00ff88',
    hasBlockerConfig: true,
    platformOnly: 'ios', // Only show on iOS — Android doesn't have Screen Time API
  },
  {
    id: 6,
    title: 'Support the Game',
    icon: 'diamond-outline',
    color: '#ff00ff',
    isPremiumSlide: true,
  },
];

// Slide descriptions for typewriter effect
const SLIDE_DESCRIPTIONS = [
  "Build routines, complete objectives, and collect cards while taking back control of your screen time!",
  "Pick a background that suits your style. You can change this anytime.",
  "This app isn't about reducing screen time—phones are part of the world. It's about reducing distracting app use in favor of focusing on your routines.",
  "Select the apps you want to block to reduce distractions and take back control of your time.",
  "The App Blocker is now on. Complete Routines to unblock your applications.",
  "I plan on creating a full fledged virtual and physical TCG. Buy Premium for:"
];

// Filter out platform-specific slides (e.g., iOS-only app blocking slides on Android)
const FILTERED_STEPS = ONBOARDING_STEPS.filter(
  (step) => !step.platformOnly || step.platformOnly === Platform.OS
);
const FILTERED_DESCRIPTIONS = ONBOARDING_STEPS.reduce((acc, step, index) => {
  if (!step.platformOnly || step.platformOnly === Platform.OS) {
    acc.push(SLIDE_DESCRIPTIONS[index]);
  }
  return acc;
}, []);

export default function OnboardingScreen({ navigation, route, onClose }) {
  const [currentStep, setCurrentStep] = useState(0); 
  const step = FILTERED_STEPS[currentStep]; 
  const isLastStep = currentStep === FILTERED_STEPS.length - 1;
  const isPremiumSlide = step?.isPremiumSlide || false;
  const [typedTitle, setTypedTitle] = useState('');
  const [typedDescription, setTypedDescription] = useState('');
  const [isTypingComplete, setIsTypingComplete] = useState(false);
  
  // New state for interactive elements
  const [selectedBackgroundId, setSelectedBackgroundId] = useState(null);
  const [isDarkTheme, setIsDarkTheme] = useState(true);
  const [goalText, setGoalText] = useState('');
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [appsSelected, setAppsSelected] = useState(false);
  const [selectedRewardTime, setSelectedRewardTime] = useState(15); // Default 15 min
  const [isPurchasing, setIsPurchasing] = useState(false); // Loading state for purchases
  
  // Reward time options (minutes)
  const rewardTimeOptions = [5, 15, 30, 60];
  
  // Background options for onboarding (free backgrounds only)
  const ONBOARDING_BACKGROUNDS = [
    { id: 'minimal', name: 'Minimal Dark', colors: ['#0a0a0a', '#1a1a1a'], accentColor: '#ffffff' },
    { id: 'minimalWhite', name: 'Minimal White', colors: ['#ffffff', '#f5f5f5'], accentColor: '#000000' },
    { id: 'spacetime', name: 'Spacetime', colors: ['#000033', '#001a4d'], accentColor: '#00d9ff' },
    { id: 'pastel', name: 'Pastel Dream', colors: ['#fff5f7', '#f0e5ff'], accentColor: '#ff69b4' },
    { id: 'space', name: 'Deep Space', colors: ['#0d0221', '#0f0e17'], accentColor: '#9d4edd' },
    { id: 'pixel', name: 'Pixel Dreams', colors: ['#000000', '#000000'], accentColor: '#ffffff' },
  ];
  
  // Get Background context for theme switching
  let changeBackground = null;
  let currentBackgroundId = null;
  try {
    const backgroundContext = useBackground();
    changeBackground = backgroundContext?.changeBackground;
    currentBackgroundId = backgroundContext?.currentBackground?.id;
  } catch (error) {
    console.log('Background context not available in onboarding');
  }
  
  // Use selected background if user picked one, otherwise use current background from context
  const activeBackgroundId = selectedBackgroundId || currentBackgroundId;
  
  // Detect if current theme is light (pastel or minimal white)
  const isLightTheme = activeBackgroundId === 'pastel' || activeBackgroundId === 'minimalWhite';
  
  // Get ScreenTime context for app selection, reward settings, and blocking toggle
  let selectAppsToBlock = null;
  let updateRewardSettings = null;
  let toggleBlocking = null;
  try {
    const screenTimeContext = useScreenTime();
    selectAppsToBlock = screenTimeContext?.selectAppsToBlock;
    updateRewardSettings = screenTimeContext?.updateRewardSettings;
    toggleBlocking = screenTimeContext?.toggleBlocking;
  } catch (error) {
    console.log('ScreenTime context not available in onboarding');
  }
  
  // Handle background selection
  const handleBackgroundSelect = async (backgroundId) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedBackgroundId(backgroundId);
    
    if (changeBackground) {
      changeBackground(backgroundId);
    }
    
    // Save background preference
    await AsyncStorage.setItem('selectedBackground', backgroundId);
  };

  // Get username from route params or use default
  const username = route?.params?.username || 'Hero';
  
  // Set title and description immediately (no typewriter effect)
  useEffect(() => {
    const titleText = step.title || '';
    const descText = FILTERED_DESCRIPTIONS[currentStep] || '';
    
    setTypedTitle(titleText);
    setTypedDescription(descText);
    setIsTypingComplete(true);
  }, [currentStep, step.title]);

  // Check if next button should be disabled (only on app selection slide)
  const isNextDisabled = step?.hasAppSelect && !appsSelected;
  
  // Save reward config settings to both AsyncStorage and ScreenTime context
  const saveRewardConfig = async () => {
    try {
      // Save to AsyncStorage for persistence
      await AsyncStorage.setItem('routineRewardMinutes', selectedRewardTime.toString());
      // Also save as unblockMinutes so ScreenTimeScreen can read it
      await AsyncStorage.setItem('unblockMinutes', selectedRewardTime.toString());
      
      // Also update the ScreenTime context so it takes effect immediately
      if (updateRewardSettings) {
        await updateRewardSettings({ routineRewardMinutes: selectedRewardTime });
        console.log('✅ Saved reward config to ScreenTime:', selectedRewardTime, 'min reward');
      } else {
        console.log('✅ Saved reward config to AsyncStorage:', selectedRewardTime, 'min reward');
      }
    } catch (error) {
      console.error('Error saving reward config:', error);
    }
  };

  const handleNext = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    // Block progress on app selection slide if apps not selected
    if (step?.hasAppSelect && !appsSelected) {
      Alert.alert('Select Apps', 'Please select at least one app to block before continuing.');
      return;
    }
    
    // Save reward config when leaving blocker config slide
    if (step?.hasBlockerConfig) {
      await saveRewardConfig();
    }
    
    if (isLastStep) {
      // On the last slide, trigger card selection
      handleSkip(true); 
    } else {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };
  
  // Handle app selection
  const handleSelectApps = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (selectAppsToBlock) {
      try {
        const result = await selectAppsToBlock();
        console.log('📱 App selection result:', result);
        if (result?.success && !result?.cancelled) {
          setAppsSelected(true);
          // Silently mark as selected - no popup needed
          
          // ✅ AUTO-ENABLE BLOCKING: Turn on app blocker after user selects apps
          if (toggleBlocking) {
            console.log('🔒 [Onboarding] Auto-enabling app blocking after app selection...');
            const blockResult = await toggleBlocking(true);
            if (blockResult?.success) {
              console.log('✅ [Onboarding] App blocker enabled and timer started!');
            } else {
              console.log('⚠️ [Onboarding] Failed to enable blocking:', blockResult?.error);
            }
          }
        } else if (result?.cancelled) {
          // User cancelled - don't show error, just let them try again
          console.log('User cancelled app selection');
        }
      } catch (error) {
        console.error('Error selecting apps:', error);
        Alert.alert('Error', 'Could not open app selector. You can do this later in the App Blocker tab.');
      }
    } else {
      Alert.alert('Set Up Later', 'You can select apps to block in the App Blocker tab after onboarding.');
    }
  };
  
  // Handle notification permission request
  const handleNotificationRequest = async () => {
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status === 'granted') {
        setNotificationsEnabled(true);
        Alert.alert('Notifications Enabled!', "We'll send you helpful reminders and progress updates.");
      } else {
        Alert.alert('No Problem', 'You can enable notifications later in your device settings.');
      }
    } catch (error) {
      console.error('Error requesting notifications:', error);
    }
  };
  
  // Save goal to AsyncStorage
  const handleSaveGoal = async () => {
    if (goalText.trim()) {
      await AsyncStorage.setItem('userMotivationGoal', goalText.trim());
      Alert.alert('Goal Saved!', "We'll remind you of this to keep you motivated.");
    }
  };

  // Schedule a daily notification with the user's "why" as motivation
  const schedulePersonalizedNotification = async () => {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      if (status !== 'granted') {
        const { status: newStatus } = await Notifications.requestPermissionsAsync();
        if (newStatus !== 'granted') return;
      }
      
      const whyReason = await AsyncStorage.getItem('userWhyReduceScreentime');
      const notificationBody = whyReason || "You have goals to achieve. Stay focused today!";
      
      // Cancel any existing daily-why notifications
      await Notifications.cancelScheduledNotificationAsync('daily-why').catch(() => {});
      
      // Schedule a daily notification at 9 AM
      await Notifications.scheduleNotificationAsync({
        identifier: 'daily-why',
        content: {
          title: "Remember Your Why 💭",
          body: notificationBody,
          sound: true,
        },
        trigger: {
          hour: 9,
          minute: 0,
          repeats: true,
        },
      });
      
      console.log('✅ Scheduled daily motivation notification');
    } catch (error) {
      console.error('Error scheduling notification:', error);
    }
  };

  const handleSkip = async (shouldShowCardSelection = false) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    try {
      // Check if this is from the tips & tricks daily view
      const isViewingTipsToday = await AsyncStorage.getItem('viewingOnboardingTipsToday');
      
      const storagePromises = [];
      
      if (isViewingTipsToday === 'true') {
        // User completed the daily tips - reward them with a free card and set daily limit
        const today = new Date().toISOString().split('T')[0];
        
        // Mark today as the day they completed tips
        storagePromises.push(AsyncStorage.setItem('lastOnboardingTipsDate', today));
        
        // Show card selection (free card reward)
        storagePromises.push(AsyncStorage.setItem('shouldShowFirstCard', 'true'));
        
        // Clear the temporary flag
        storagePromises.push(AsyncStorage.removeItem('viewingOnboardingTipsToday'));
        
      } else {
        // Regular onboarding completion - just mark it done, NO card selection
        storagePromises.push(AsyncStorage.setItem('onboardingCompleted', 'true'));
        storagePromises.push(AsyncStorage.setItem('hasSeenOnboarding', 'true'));
        
        // Schedule personalized daily notification
        await schedulePersonalizedNotification();
      }
      
      await Promise.all(storagePromises);
      
      // Verify the flags were saved
      const [completed, hasSeenOnboarding, firstCard, lastTipsDate] = await Promise.all([
        AsyncStorage.getItem('onboardingCompleted'),
        AsyncStorage.getItem('hasSeenOnboarding'),
        AsyncStorage.getItem('shouldShowFirstCard'),
        AsyncStorage.getItem('lastOnboardingTipsDate')
      ]);
      
    } catch (error) {
      console.error('❌ Error saving onboarding status:', error);
    }
    
    // Call the onClose callback from props if it exists (passed from App.js)
    // Never pass true for card selection from regular onboarding
    if (onClose) {
      onClose(false);
    } else if (navigation) {
      navigation.replace('Main');
    }
  };
  
  const handlePremiumPress = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (isPurchasing) return;
    
    // 🎯 Show confirmation popup BEFORE triggering StoreKit
    Alert.alert(
      '🌟 Premium Lifetime',
      '$24.99 one-time payment\n\n• 3 Redeals & Reshuffles per day\n• 2x XP rewards\n• Premium backgrounds & themes\n• Pay once, own forever!',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue to App Store',
          onPress: async () => {
            setIsPurchasing(true);
            try {
              // Ensure IAP is initialized before purchase
              console.log('🛒 [Onboarding] Initializing IAP for lifetime purchase...');
              await initializeIAP();
              
              // Purchase lifetime premium via Native IAP (triggers Apple StoreKit sheet)
              console.log('🛒 [Onboarding] Requesting lifetime purchase...');
              const result = await purchaseProduct(PRODUCT_IDS.LIFETIME);
              console.log('🛒 [Onboarding] Lifetime purchase result:', JSON.stringify(result));
              
              if (result.success && result.isPremium) {
                // Save premium status locally
                await AsyncStorage.setItem('isPremium', 'true');
                await AsyncStorage.setItem('premiumType', 'lifetime');
                
                // Update Supabase database
                try {
                  const { data: { user } } = await supabase.auth.getUser();
                  if (user) {
                    await supabase.from('profiles').update({
                      is_premium: true,
                      premium_type: 'lifetime',
                      premium_activated_at: new Date().toISOString(),
                    }).eq('id', user.id);
                    console.log('✅ [Onboarding] Supabase premium status updated');
                  }
                } catch (dbError) {
                  console.log('⚠️ [Onboarding] DB update error:', dbError.message);
                }
                
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                Alert.alert(
                  '🎉 Premium Activated!',
                  'Thank you for supporting Neuros with a lifetime subscription!',
                  [{ 
                    text: 'Continue',
                    onPress: () => {
                      handleSkip();
                    }
                  }]
                );
              } else if (result.cancelled) {
                console.log('User cancelled purchase');
              } else if (result.alreadyOwned) {
                Alert.alert(
                  'Already Purchased',
                  'You already own this product. Use "Restore Purchases" to reactivate.',
                  [{ text: 'OK' }]
                );
              } else if (!result.success) {
                Alert.alert(
                  '⚠️ Purchase Issue',
                  result.error || 'Something went wrong. Please try again.',
                  [{ text: 'OK' }]
                );
              }
            } catch (error) {
              console.log('Purchase note:', error.message);
              Alert.alert('⚠️ Error', 'Unable to complete purchase. Please try again.');
            } finally {
              setIsPurchasing(false);
            }
          }
        }
      ]
    );
  };

  const handleMonthlyPress = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (isPurchasing) return;
    
    // 🎯 Show confirmation popup BEFORE triggering StoreKit
    Alert.alert(
      '🌟 Premium Monthly',
      '$7.99/month\n\n• 3 Redeals & Reshuffles per day\n• 2x XP rewards\n• Premium backgrounds & themes\n• Cancel anytime',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue to App Store',
          onPress: async () => {
            setIsPurchasing(true);
            try {
              // Ensure IAP is initialized before purchase
              console.log('🛒 [Onboarding] Initializing IAP for monthly purchase...');
              await initializeIAP();
              
              // Purchase monthly premium via Native IAP (triggers Apple StoreKit sheet)
              console.log('🛒 [Onboarding] Requesting monthly purchase...');
              const result = await purchaseProduct(PRODUCT_IDS.MONTHLY);
              console.log('🛒 [Onboarding] Monthly purchase result:', JSON.stringify(result));
              
              if (result.success && result.isPremium) {
                // Save premium status locally
                await AsyncStorage.setItem('isPremium', 'true');
                await AsyncStorage.setItem('premiumType', 'monthly');
                
                // Update Supabase database
                try {
                  const { data: { user } } = await supabase.auth.getUser();
                  if (user) {
                    await supabase.from('profiles').update({
                      is_premium: true,
                      premium_type: 'monthly',
                      premium_activated_at: new Date().toISOString(),
                    }).eq('id', user.id);
                    console.log('✅ [Onboarding] Supabase premium status updated');
                  }
                } catch (dbError) {
                  console.log('⚠️ [Onboarding] DB update error:', dbError.message);
                }
                
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                Alert.alert(
                  '🎉 Premium Activated!',
                  'Thank you for supporting Neuros with a monthly subscription!',
                  [{ 
                    text: 'Continue',
                    onPress: () => {
                      handleSkip();
                    }
                  }]
                );
              } else if (result.cancelled) {
                console.log('User cancelled purchase');
              } else if (result.alreadyOwned) {
                Alert.alert(
                  'Already Purchased',
                  'You already own this product. Use "Restore Purchases" to reactivate.',
                  [{ text: 'OK' }]
                );
              } else if (!result.success) {
                Alert.alert(
                  '⚠️ Purchase Issue',
                  result.error || 'Something went wrong. Please try again.',
                  [{ text: 'OK' }]
                );
              }
            } catch (error) {
              console.log('Purchase note:', error.message);
              Alert.alert('⚠️ Error', 'Unable to complete purchase. Please try again.');
            } finally {
              setIsPurchasing(false);
            }
          }
        }
      ]
    );
  };

  const handleRestorePurchases = async () => {
    if (isPurchasing) return;
    
    setIsPurchasing(true);
    try {
      // Ensure IAP is initialized
      await initializeIAP();
      
      const result = await restorePurchases();
      
      if (result.success && result.isPremium) {
        const premiumType = result.hasLifetime ? 'lifetime' : 'monthly';
        await AsyncStorage.setItem('isPremium', 'true');
        await AsyncStorage.setItem('premiumType', premiumType);
        
        // Update Supabase database
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (user) {
            await supabase.from('profiles').update({
              is_premium: true,
              premium_type: premiumType,
              premium_activated_at: new Date().toISOString(),
            }).eq('id', user.id);
          }
        } catch (dbError) {
          console.log('⚠️ [Onboarding] Restore DB update error:', dbError.message);
        }
        
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert(
          '🎉 Purchases Restored!',
          'Your premium access has been restored.',
          [{ 
            text: 'Continue',
            onPress: () => {
              handleSkip();
            }
          }]
        );
      } else {
        Alert.alert(
          'No Purchases Found',
          'No previous purchases were found for this account.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.error('Restore error:', error);
      Alert.alert(
        'Error',
        'Unable to restore purchases. Please try again.',
        [{ text: 'OK' }]
      );
    } finally {
      setIsPurchasing(false);
    }
  };

  const handlePassForNow = () => {
    handleSkip();
  };

  // Use DynamicBackgroundWrapper for dynamic background based on gender selection
  return (
    <DynamicBackgroundWrapper style={styles.backgroundWrapper}> 
      <SafeAreaView style={styles.safeArea}>
        {/* Header with Back button only (Skip button removed) */}
        <View style={styles.header}>
          {/* Back Button - only show if not first step */}
          {currentStep > 0 && (
            <TouchableOpacity onPress={handleBack} style={styles.headerBackButton}>
              <Ionicons 
                name="arrow-back" 
                size={24} 
                color="#ffffff"
              />
            </TouchableOpacity>
          )}
          
          <View style={{ flex: 1 }} />
        </View>

        {/* Main Content */}
        <ScrollView
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
        >
          {/* Icons removed - clean minimal design */}

          {/* Title Bubble */}
          <View style={[
            styles.titleBubble,
            isPremiumSlide && styles.premiumTitleBubble
          ]}>
            <Text style={[
                styles.title,
                isPremiumSlide && styles.premiumTitle
            ]}>
              {typedTitle}
            </Text>
          </View>

          {/* Description Bubble */}
          <View style={styles.descriptionBubble}>
            {step.id === 1 ? (
              // Slide 1 - Welcome to Neuros
              <View>
                <Text style={styles.description}>
                  Build <Text style={{color: '#00ff88'}}>routines</Text>, complete <Text style={styles.responseHighlightedText}>objectives</Text>, and collect <Text style={{color: '#00d9ff'}}>cards</Text> while taking back control of your screen time!
                </Text>
              </View>
            ) : step.id === 2 ? (
              // Slide 2 - Background Theme Selection
              <View>
                <Text style={styles.description}>
                  {typedDescription}
                </Text>
                
                {/* Background Selection Grid */}
                <View style={styles.backgroundGrid}>
                  {ONBOARDING_BACKGROUNDS.map((bg) => (
                    <TouchableOpacity 
                      key={bg.id}
                      style={[
                        styles.backgroundOption,
                        selectedBackgroundId === bg.id && [styles.backgroundOptionSelected, { borderColor: bg.accentColor }]
                      ]}
                      onPress={() => handleBackgroundSelect(bg.id)}
                    >
                      <View style={[
                        styles.backgroundPreview,
                        { 
                          backgroundColor: bg.colors[0],
                          borderColor: selectedBackgroundId === bg.id ? bg.accentColor : 'transparent',
                          borderWidth: selectedBackgroundId === bg.id ? 2 : 0,
                        }
                      ]}>
                        <View style={[styles.backgroundPreviewInner, { backgroundColor: bg.colors[1] }]} />
                      </View>
                      <Text style={[
                        styles.backgroundName,
                        selectedBackgroundId === bg.id && { color: bg.accentColor }
                      ]}>{bg.name}</Text>
                      {selectedBackgroundId === bg.id && (
                        <Ionicons name="checkmark-circle" size={16} color={bg.accentColor} style={{ marginTop: 4 }} />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
                
                {/* Theme info text */}
                {selectedBackgroundId && (
                  <Text style={styles.themeInfoText}>
                    {ONBOARDING_BACKGROUNDS.find(bg => bg.id === selectedBackgroundId)?.name} selected!
                  </Text>
                )}
              </View>
            ) : step.id === 3 ? (
              // Slide 3 - This App's Purpose
              <View>
                <Text style={styles.description}>
                  This app isn't about reducing screen time—phones are part of the world. It's about reducing <Text style={styles.responseHighlightedText}>distracting app use</Text> in favor of focusing on your <Text style={styles.highlightedText}>routines</Text>.
                </Text>
              </View>
            ) : step.id === 4 ? (
              // Slide 4 - Block Distracting Apps with App Selection
              <View>
                <Text style={styles.description}>
                  Select the apps you want to block to reduce <Text style={styles.responseHighlightedText}>distractions</Text> and take back <Text style={styles.yellowHighlightedText}>control</Text> of your time.
                </Text>
                
                {/* App Selection Button */}
                <TouchableOpacity 
                  style={[styles.actionButtonCompact, appsSelected && styles.actionButtonDone]}
                  onPress={handleSelectApps}
                >
                  <Ionicons name={appsSelected ? "checkmark-circle" : "apps"} size={20} color="#fff" />
                  <Text style={styles.actionButtonTextCompact}>
                    {appsSelected ? 'Apps Selected!' : 'Select Apps to Block'}
                  </Text>
                </TouchableOpacity>
                
                {/* Warning text if no apps selected */}
                {!appsSelected && (
                  <Text style={styles.warningText}>
                    You must select apps to continue
                  </Text>
                )}
              </View>
            ) : step.id === 5 ? (
              // Slide 5 - App Blocker Active
              <View>
                <Text style={styles.description}>
                  The <Text style={styles.responseHighlightedText}>App Blocker</Text> is now on. Complete <Text style={styles.highlightedText}>Routines</Text> to unblock your applications.
                </Text>
              </View>
            ) : step.id === 6 ? (
              // Slide 6 - Premium
              <View>
                {/* Early Adopter Badge */}
                <View style={styles.earlyAdopterBadge}>
                  <Text style={styles.earlyAdopterText}>🚀 EARLY ADOPTER DISCOUNT - Prices will increase!</Text>
                </View>
                <Text style={styles.premiumOffersList}>
                  ▸  Unlimited Objectives and Routines{'\n'}
                  ▸  Double XP per Routine and Objective{'\n'}
                  ▸  3 Daily Redeals & 1 Daily Reshuffle{'\n'}
                  ▸  Unlock Premium Backgrounds, Cards, and Stats{'\n'}
                  ▸  Early Access to New Features
                </Text>
              </View>
            ) : (
              // Fallback
              <Text style={styles.description}>
                {step.description || 'Continue to get started!'}
              </Text>
            )}
          </View>

          {/* Premium Purchase Button - Only show on premium slide after typing */}
          {isPremiumSlide && isTypingComplete && (
            <View style={styles.premiumButtonContainer}>
              {isPurchasing ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="large" color="#ffffff" />
                  <Text style={styles.loadingText}>Processing...</Text>
                </View>
              ) : (
                <>
                  <View style={styles.premiumButtonsRow}>
                    {/* Monthly Option */}
                    <TouchableOpacity
                      onPress={handleMonthlyPress}
                      style={[
                        styles.premiumButtonSmall,
                        activeBackgroundId === 'pastel' && styles.premiumButtonPastel,
                        activeBackgroundId === 'minimalWhite' && styles.premiumButtonWhite
                      ]}
                      activeOpacity={0.8}
                    >
                      <View style={styles.premiumButtonContentSmall}>
                        <Ionicons 
                          name="calendar-outline" 
                          size={24} 
                          color={isLightTheme ? '#000000' : '#ffffff'} 
                        />
                        <Text style={[
                          styles.currentPriceSmall,
                          activeBackgroundId === 'pastel' && styles.currentPricePastel,
                          activeBackgroundId === 'minimalWhite' && styles.currentPriceWhite
                        ]}>$7.99</Text>
                        <Text style={[
                          styles.premiumLabelSmall,
                          activeBackgroundId === 'pastel' && styles.premiumLabelPastel,
                          activeBackgroundId === 'minimalWhite' && styles.premiumLabelWhite
                        ]}>PER MONTH</Text>
                      </View>
                    </TouchableOpacity>

                    {/* Lifetime Option */}
                    <TouchableOpacity
                      onPress={handlePremiumPress}
                      style={[
                        styles.premiumButtonSmall,
                        styles.premiumButtonHighlighted,
                        activeBackgroundId === 'pastel' && styles.premiumButtonPastel,
                        activeBackgroundId === 'minimalWhite' && styles.premiumButtonWhite
                      ]}
                      activeOpacity={0.8}
                    >
                      <View style={styles.bestValueBadge}>
                        <Text style={styles.bestValueText}>BEST VALUE</Text>
                      </View>
                      <View style={styles.premiumButtonContentSmall}>
                        <Ionicons 
                          name="diamond-outline" 
                          size={24} 
                          color={isLightTheme ? '#000000' : '#ffffff'} 
                        />
                        <Text style={[
                          styles.currentPriceSmall,
                          activeBackgroundId === 'pastel' && styles.currentPricePastel,
                          activeBackgroundId === 'minimalWhite' && styles.currentPriceWhite
                        ]}>$24.99</Text>
                        <Text style={[
                          styles.premiumLabelSmall,
                          activeBackgroundId === 'pastel' && styles.premiumLabelPastel,
                          activeBackgroundId === 'minimalWhite' && styles.premiumLabelWhite
                        ]}>LIFETIME</Text>
                      </View>
                    </TouchableOpacity>
                  </View>
                  
                  <TouchableOpacity onPress={handleRestorePurchases} activeOpacity={0.7}>
                    <Text style={[
                      styles.restoreText,
                      isLightTheme && { color: 'rgba(0, 0, 0, 0.6)' }
                    ]}>Restore Purchases</Text>
                  </TouchableOpacity>

                  {/* Legal Links - Required by App Store */}
                  <View style={styles.legalLinksContainer}>
                    <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.PRIVACY_POLICY)}>
                      <Text style={[
                        styles.legalLink,
                        isLightTheme && { color: 'rgba(0, 0, 0, 0.6)' }
                      ]}>Privacy Policy</Text>
                    </TouchableOpacity>
                    <Text style={[
                      styles.legalSeparator,
                      isLightTheme && { color: 'rgba(0, 0, 0, 0.4)' }
                    ]}>|</Text>
                    <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.TERMS_OF_USE)}>
                      <Text style={[
                        styles.legalLink,
                        isLightTheme && { color: 'rgba(0, 0, 0, 0.6)' }
                      ]}>Terms of Use</Text>
                    </TouchableOpacity>
                    <Text style={[
                      styles.legalSeparator,
                      isLightTheme && { color: 'rgba(0, 0, 0, 0.4)' }
                    ]}>|</Text>
                    <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.EULA)}>
                      <Text style={[
                        styles.legalLink,
                        isLightTheme && { color: 'rgba(0, 0, 0, 0.6)' }
                      ]}>EULA</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>
          )}

          {/* Progress Dots - Hide on last step, only show after typing */}
          {!isLastStep && isTypingComplete && (
            <View style={styles.dotsContainer}>
              {FILTERED_STEPS.map((_, index) => (
                <View
                  key={index}
                  style={[
                    styles.dot,
                    {
                      backgroundColor: index === currentStep ? '#ffffff' : '#ffffff40',
                      width: index === currentStep ? 32 : 8,
                    },
                    index === currentStep && styles.activeDot,
                  ]}
                />
              ))}
            </View>
          )}

          {/* Get Started Button - Show in place of dots on last step after typing */}
          {isLastStep && isTypingComplete && (
            <View style={styles.getStartedContainer}>
              <TouchableOpacity
                onPress={handleNext}
                style={styles.getStartedButtonCentered}
              >
                <View style={styles.getStartedContent}>
                  <FontAwesome5
                    name="brain"
                    size={24}
                    color="#ff69b4"
                    style={styles.iconNeonGlow}
                  />
                  <Text style={styles.getStartedText}>
                    Get Started
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>

        {/* Navigation Buttons - Only show after typing complete */}
        {isTypingComplete && (
          <View style={styles.navigationContainer}>
            {/* Back Button - only show if not first step */}
            {currentStep > 0 && !isLastStep && (
              <TouchableOpacity
                onPress={handleBack}
                style={[styles.navButton, styles.backButton]}
              >
                <Ionicons 
                  name="arrow-back" 
                  size={24} 
                  color="#ffffff"
                  style={styles.iconNeonGlow}
                />
              </TouchableOpacity>
            )}

            {/* Next Button - only show if not last step */}
            {!isLastStep && (
              <TouchableOpacity
                onPress={handleNext}
                style={[
                  styles.navButton,
                  styles.nextButton,
                  { flex: currentStep === 0 ? 1 : 0.85 }, 
                  isNextDisabled && styles.nextButtonDisabled
                ]}
                disabled={isNextDisabled}
              >
                <LinearGradient
                  colors={isNextDisabled ? ['#666666', '#444444'] : ['#ffffff', '#e0e0e0']} 
                  style={styles.nextGradient}
                >
                  <Text style={[styles.nextText, isNextDisabled && styles.nextTextDisabled]}>Next</Text>
                  <Ionicons
                    name="arrow-forward"
                    size={24}
                    color={isNextDisabled ? '#999999' : '#000000'} 
                  />
                </LinearGradient>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Step Counter */}
        <View style={styles.stepCounter}>
          <Text style={styles.stepCounterText}>
            {currentStep + 1} / {FILTERED_STEPS.length}
          </Text>
        </View>
      </SafeAreaView>
    </DynamicBackgroundWrapper>
  );
}

// STYLES 
const styles = StyleSheet.create({
  backgroundWrapper: { // Added style for the new View wrapper
    flex: 1,
    backgroundColor: '#000', // Match the modal overlay
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  headerBackButton: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#333',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#555',
  },
  skipButton: {
    paddingVertical: 12,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  skipText: {
    color: '#ffffff',
    fontSize: 15,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  contentContainer: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  iconContainer: {
    marginBottom: 30,
  },
  iconCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(0, 0, 0, 0.5)', 
    borderWidth: 2,
    borderColor: '#ffffff40', 
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconNeonGlow: {
    // Neon glow removed for cleaner look
  },
  neonGlowEffect: {
    // Neon glow removed for cleaner look
  },
  titleBubble: {
    backgroundColor: 'rgba(0, 0, 0, 0.85)', // Match description bubble background
    paddingHorizontal: 24,
    paddingVertical: 18,
    borderRadius: 15,
    marginBottom: 24,
    borderWidth: 2, 
    borderColor: 'rgba(255, 255, 255, 0.25)', // Match description bubble border
  },
  premiumTitleBubble: {
    borderColor: 'rgba(255, 255, 255, 0.25)', // Match description bubble border
    backgroundColor: 'rgba(0, 0, 0, 0.85)', // Match description bubble background
  },
  title: {
    fontSize: 24,
    fontFamily: FONT.TITLE,
    textAlign: 'center',
    color: '#ffffff', // White text
    letterSpacing: 1,
  },
  cursor: {
    opacity: 0.8,
    color: '#ffffff',
  },
  premiumTitle: {
    color: '#ffffff', // White text
  },
  descriptionBubble: {
    backgroundColor: 'rgba(0, 0, 0, 0.85)', // Darker bg for better contrast
    paddingHorizontal: 24,
    paddingVertical: 28,
    borderRadius: 16,
    maxWidth: 380,
    borderWidth: 2, 
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  description: {
    fontSize: 18,
    fontFamily: FONT.BOLD,
    color: '#ffffff',
    textAlign: 'center',
    lineHeight: 28,
    letterSpacing: 0.3,
  },
  premiumOffersList: {
    fontSize: 13,
    fontFamily: FONT.REGULAR,
    color: '#ffffff',
    textAlign: 'left',
    lineHeight: 20,
    letterSpacing: 0.2,
    marginTop: 10,
  },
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
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  premiumOffersTitle: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    color: '#ffffff',
  },
  highlightedText: {
    color: '#00d9ff', // Light neon blue
    fontFamily: FONT.BOLD,
  },
  yellowHighlightedText: {
    color: '#FFD700', // Neon yellow/gold
    fontFamily: FONT.BOLD,
  },
  // Habit Loop color-coded terms
  cueHighlightedText: {
    color: '#00d9ff', // Light neon blue for "cue"
    fontFamily: FONT.BOLD,
  },
  cravingHighlightedText: {
    color: '#00ff88', // Light neon green for "craving"
    fontFamily: FONT.BOLD,
  },
  responseHighlightedText: {
    color: '#ff3366', // Neon red for "response"
    fontFamily: FONT.BOLD,
  },
  rewardHighlightedText: {
    color: '#FFD700', // Neon yellow for "reward"
    fontFamily: FONT.BOLD,
  },
  pinkHighlightedText: {
    color: '#ff69b4', // Pink for "girl"
    fontFamily: FONT.BOLD,
  },
  dotsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 40,
    gap: 8,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  activeDot: {
    // No shadow effects
  },
  getStartedContainer: {
    marginTop: 20,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  getStartedButtonCentered: {
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 15,
    elevation: 12,
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 32,
    width: '100%',
    maxWidth: 400,
  },
  getStartedContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  disclaimerText: {
    marginTop: 12,
    fontSize: 9,
    color: 'rgba(255, 255, 255, 0.5)',
    textAlign: 'center',
    fontFamily: 'Orbitron-Regular',
    lineHeight: 12,
    paddingHorizontal: 10,
  },
  navigationContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingBottom: 30,
    gap: 12,
  },
  navButton: {
    height: 56,
    borderRadius: 12,
    overflow: 'hidden',
  },
  backButton: {
    width: 56,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  passButton: {
    width: '100%',
    height: 56, 
    borderRadius: 12, // Match other buttons
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  passButtonText: {
    color: '#ffffff',
    fontSize: 16, 
    fontFamily: FONT.BUTTON,
    letterSpacing: 1,
  },
  nextButton: {
    // Flex is dynamic based on if it's the last step
  },
  getStartedButton: {
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 15,
    elevation: 12,
  },
  nextGradient: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nextText: {
    color: '#000000', 
    fontSize: 18,
    fontFamily: FONT.BUTTON,
  },
  nextTextDisabled: {
    color: '#999999',
  },
  nextButtonDisabled: {
    opacity: 0.5,
  },
  warningText: {
    color: '#ff6b6b',
    fontSize: 14,
    fontFamily: FONT.BOLD,
    textAlign: 'center',
    marginTop: 16,
  },
  getStartedText: {
    color: '#ffffff',
    fontSize: 18,
    fontFamily: FONT.BUTTON,
  },
  finalPremiumNavButton: {
    borderWidth: 2, 
    borderColor: '#FFD700', 
    shadowColor: '#FFD700', 
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 15,
    elevation: 15,
  },
  stepCounter: {
    alignItems: 'center',
    paddingBottom: 10,
  },
  stepCounterText: {
    color: '#ffffff80',
    fontSize: 14,
    fontFamily: FONT.BOLD,
  },
  // Premium Button Styles
  premiumButtonContainer: {
    paddingHorizontal: 20,
    marginTop: 24,
    marginBottom: 10,
    alignItems: 'center',
    width: '100%',
  },
  premiumButton: {
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 12,
    elevation: 10,
    width: '100%',
    maxWidth: 400,
    padding: 20,
  },
  premiumButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  priceSection: {
    flex: 1,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 6,
  },
  originalPrice: {
    fontSize: 18,
    fontFamily: FONT.BOLD,
    color: 'rgba(255, 255, 255, 0.4)',
    textDecorationLine: 'line-through',
  },
  currentPrice: {
    fontSize: 32,
    fontFamily: FONT.BLACK,
    color: '#ffffff',
  },
  premiumLabel: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    color: 'rgba(255, 255, 255, 0.7)',
    letterSpacing: 2,
  },
  premiumSubtext: {
    fontSize: 13,
    fontFamily: FONT.BOLD,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 12,
    textAlign: 'center',
  },
  // Side-by-side premium buttons
  premiumButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    width: '100%',
    maxWidth: 400,
  },
  premiumButtonSmall: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
    padding: 16,
    position: 'relative',
  },
  premiumButtonHighlighted: {
    borderColor: 'rgba(255, 255, 255, 0.6)',
    shadowOpacity: 0.6,
    shadowRadius: 12,
  },
  premiumButtonContentSmall: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  currentPriceSmall: {
    fontSize: 24,
    fontFamily: FONT.BLACK,
    color: '#ffffff',
  },
  premiumLabelSmall: {
    fontSize: 10,
    fontFamily: FONT.BOLD,
    color: 'rgba(255, 255, 255, 0.7)',
    letterSpacing: 1,
  },
  bestValueBadge: {
    position: 'absolute',
    top: -10,
    right: -5,
    backgroundColor: '#00ff88',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    zIndex: 1,
  },
  bestValueText: {
    fontSize: 8,
    fontFamily: FONT.BLACK,
    color: '#000000',
    letterSpacing: 0.5,
  },
  // Pastel Dream theme overrides for premium button
  premiumButtonPastel: {
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderColor: '#000000',
    shadowColor: '#000000',
  },
  originalPricePastel: {
    color: 'rgba(0, 0, 0, 0.4)',
  },
  currentPricePastel: {
    color: '#000000',
  },
  premiumLabelPastel: {
    color: '#000000',
  },
  premiumSubtextPastel: {
    color: 'rgba(0, 0, 0, 0.6)',
  },
  // Minimal White theme overrides for premium button
  premiumButtonWhite: {
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    borderColor: '#333333',
    shadowColor: '#000000',
  },
  currentPriceWhite: {
    color: '#000000',
  },
  premiumLabelWhite: {
    color: 'rgba(0, 0, 0, 0.7)',
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
  },
  loadingText: {
    color: '#ffffff',
    fontSize: 14,
    fontFamily: FONT.REGULAR,
    marginTop: 10,
  },
  restoreText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
    fontFamily: FONT.REGULAR,
    textAlign: 'center',
    marginTop: 12,
    textDecorationLine: 'underline',
  },
  legalLinksContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
  },
  legalLink: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    textDecorationLine: 'underline',
  },
  legalSeparator: {
    color: 'rgba(255, 255, 255, 0.4)',
    fontSize: 11,
    marginHorizontal: 10,
  },
  // New Interactive Element Styles
  genderContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    marginTop: 24,
    marginBottom: 16,
  },
  genderButton: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    width: 100,
  },
  genderButtonSelected: {
    borderColor: 'rgba(255, 255, 255, 0.6)',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 5,
  },
  genderButtonSelectedBoy: {
    borderColor: '#00d9ff',
    backgroundColor: 'rgba(0, 217, 255, 0.15)',
    shadowColor: '#00d9ff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 12,
    elevation: 8,
  },
  genderButtonSelectedGirl: {
    borderColor: '#ff69b4',
    backgroundColor: 'rgba(255, 105, 180, 0.15)',
    shadowColor: '#ff69b4',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 12,
    elevation: 8,
  },
  genderText: {
    color: '#999',
    fontSize: 16,
    fontFamily: FONT.BOLD,
    marginTop: 8,
  },
  genderTextSelected: {
    color: '#ffffff',
  },
  genderTextSelectedBoy: {
    color: '#00d9ff',
  },
  genderTextSelectedGirl: {
    color: '#ff69b4',
  },
  themeLabel: {
    color: '#00d9ff',
    fontSize: 12,
    fontFamily: FONT.BOLD,
    marginTop: 6,
  },
  themeLabelGirl: {
    color: '#ff69b4',
    fontSize: 12,
    fontFamily: FONT.BOLD,
    marginTop: 6,
  },
  themeInfoText: {
    color: '#ffffff',
    fontSize: 15,
    fontFamily: FONT.BOLD,
    textAlign: 'center',
    marginTop: 12,
  },
  // Background Selection Grid Styles
  backgroundGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 20,
    marginBottom: 12,
    paddingHorizontal: 16,
  },
  backgroundOption: {
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    width: 100,
    height: 110,
  },
  backgroundOptionSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 10,
    elevation: 6,
  },
  backgroundPreview: {
    width: 48,
    height: 48,
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 8,
  },
  backgroundPreviewInner: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '50%',
    opacity: 0.8,
  },
  backgroundName: {
    color: '#999',
    fontSize: 10,
    fontFamily: FONT.BOLD,
    textAlign: 'center',
    lineHeight: 12,
  },
  themeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
    padding: 12,
  },
  themeToggleText: {
    color: '#ffffff',
    fontSize: 16,
    fontFamily: FONT.BOLD,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    borderRadius: 12,
    paddingVertical: 18,
    paddingHorizontal: 28,
    marginTop: 24,
  },
  actionButtonDone: {
    borderColor: '#00ff88',
    backgroundColor: 'rgba(0, 255, 136, 0.15)',
  },
  actionButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.3,
  },
  goalInput: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 12,
    padding: 18,
    marginTop: 24,
    color: '#ffffff',
    fontSize: 17,
    fontFamily: FONT.BOLD,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  saveGoalButton: {
    alignSelf: 'center',
    marginTop: 16,
    paddingVertical: 14,
    paddingHorizontal: 28,
    backgroundColor: 'rgba(0, 255, 136, 0.2)',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#00ff88',
  },
  saveGoalText: {
    color: '#00ff88',
    fontSize: 16,
    fontFamily: FONT.BOLD,
  },
  subDescription: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 15,
    fontFamily: FONT.BOLD,
    textAlign: 'center',
    marginTop: 20,
    fontStyle: 'italic',
  },
  skipActionText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 16,
    fontFamily: FONT.BOLD,
    textAlign: 'center',
    marginTop: 20,
    textDecorationLine: 'underline',
  },
  // Screen Time Stats Styles
  statsContainer: {
    marginTop: 16,
    marginBottom: 8,
    width: '100%',
  },
  statItem: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  statItemCompact: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    flexDirection: 'row',
    alignItems: 'center',
  },
  statIcon: {
    marginRight: 12,
  },
  statTextContainer: {
    flex: 1,
  },
  statEmoji: {
    fontSize: 24,
    marginBottom: 6,
  },
  statTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontFamily: FONT.BOLD,
    marginBottom: 6,
    letterSpacing: 0.3,
  },
  statTitleCompact: {
    color: '#ffffff',
    fontSize: 15,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.2,
  },
  statApps: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.2,
  },
  statAppsCompact: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
    fontFamily: FONT.BOLD,
    marginTop: 2,
  },
  descriptionCompact: {
    fontSize: 16,
    fontFamily: FONT.BOLD,
    color: '#ffffff',
    textAlign: 'center',
    lineHeight: 24,
    letterSpacing: 0.2,
  },
  actionButtonCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 20,
    marginTop: 16,
  },
  actionButtonTextCompact: {
    color: '#ffffff',
    fontSize: 16,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.2,
  },
  // Screen Time Stats Styles (Slide 2)
  screenTimeStatsContainer: {
    marginTop: 20,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 16,
    padding: 16,
  },
  screenTimeStatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  screenTimeStatText: {
    color: '#fff',
    fontSize: 15,
    fontFamily: FONT.REGULAR,
    flex: 1,
  },
  // Reward Config Styles (Slide 4)
  rewardConfigContainer: {
    marginTop: 20,
    paddingHorizontal: 10,
  },
  rewardConfigLabel: {
    color: '#fff',
    fontSize: 15,
    fontFamily: FONT.BOLD,
    textAlign: 'center',
    marginBottom: 12,
  },
  rewardTimeContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  rewardTimeBubble: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    minWidth: 70,
    alignItems: 'center',
  },
  rewardTimeBubbleSelected: {
    borderColor: '#00ff88',
    backgroundColor: 'rgba(0, 255, 136, 0.2)',
    shadowColor: '#00ff88',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 6,
  },
  rewardTimeBubbleText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 14,
    fontFamily: FONT.BOLD,
  },
  rewardTimeBubbleTextSelected: {
    color: '#00ff88',
  },
});