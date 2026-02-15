import 'react-native-gesture-handler';
console.log('📦 App.js starting to load...');
import React, { useEffect, useState, useRef } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { View, ActivityIndicator, Text, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FontAwesome5 } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import * as Haptics from './utils/haptics';
import { loadFonts } from './utils/fonts';

import { BackgroundProvider, useBackground } from './components/BackgroundContext';
import { AudioProvider } from './components/AudioContext';
import { ScreenTimeProvider } from './components/Screens/ScreenTime/ScreenTimeContext';
import { UserProvider } from './components/UserContext';
import { CardProvider } from './CardContext';
import { FocusModeProvider } from './components/FocusModeContext';

import AttributesScreen from './components/Screens/Attributes/AttributesScreen';
import ScreenTimeScreen from './components/Screens/ScreenTime/ScreenTimeScreen';
import CommunityScreen from './components/Screens/Community/CommunityScreen';
import CommunityHub from './components/Screens/Community/CommunityHub';
import CardVaultScreen from './components/Screens/Community/CardVault';
import PowerRankingsScreen from './components/Screens/Community/PowerRankings';
import BackgroundSelector from './components/Screens/Community/BackgroundSelector';
import StatsScreen from './components/Screens/Stats/StatsScreen';
import LeaderboardScreen from './components/Screens/Stats/LeaderboardScreen';
import PauseMenu from './components/Screens/PauseMenu';
import WelcomeScreen from './components/Screens/Auth/WelcomeScreen';
import LoginScreen from './components/Screens/Auth/LoginScreen';
import SignUpScreen from './components/Screens/Auth/SignUpScreen';
import OnboardingScreen from './components/Screens/Auth/OnboardingScreen';
import RoutineRunnerScreen from './components/Screens/Attributes/RoutineRunnerScreen';
import ViceRewardWinScreen from './screens/ViceRewardWinScreen'; // Import the new screen
import ScreenTimeWinScreen from './screens/ScreenTimeWinScreen'; // Import the screentime win screen
import MoneyCashInScreen from './screens/MoneyCashInScreen'; // Import the money cash in screen
import PaywallScreen from './components/Premium/PaywallScreen'; // Import the paywall screen
// FIX: Using the corrected file path based on your final file location
// Note: This assumes you have already renamed the folder to 'supabase' or fixed the two-dot path '../../Superbase/supabaseClient.js'
import { supabase, getCardImageUrl } from './components/Superbase/supabaseClient'; 
import AsyncStorage from '@react-native-async-storage/async-storage';
import { notificationService } from './components/services/NotificationService';
// Native IAP for in-app purchases
import { initializeIAP } from './utils/nativeIAP';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// NOTE: Removed automatic notification permission request on app start
// Notifications are OFF by default to avoid overwhelming new users
// Permissions will be requested when user manually enables notifications in settings

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

// ========== STARTER ROUTINES FOR NEW USERS ==========
const createStarterRoutines = async (userId) => {
  try {
    // Check if user already has routines (prevent duplicates)
    const { data: existingRoutines, error: checkError } = await supabase
      .from('routines')
      .select('id')
      .eq('user_id', userId)
      .limit(1);
    
    if (checkError) {
      console.error('Error checking existing routines:', checkError);
      return;
    }
    
    // If user already has routines, don't create starters
    if (existingRoutines && existingRoutines.length > 0) {
      console.log('User already has routines, skipping starter creation');
      return;
    }
    
    // Morning Energizer Routine
    const morningRoutine = {
      user_id: userId,
      type: 'morning',
      name: 'Morning Energizer',
      location: 'home',
      tasks: [
        { text: 'Make your bed', duration: 2 },
        { text: 'Drink a glass of water', duration: 1 },
        { text: 'Stretch for 5 minutes', duration: 5 },
        { text: 'Review your goals for the day', duration: 3 },
      ],
      start_time: '07:00',
      end_time: '07:30',
      active_days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
      duration: 15,
      xp_reward: 100,
      screen_time_reward: 15,
      is_active: true,
      has_time_window: true,
      window_start_time: '06:00',
      window_end_time: '10:00',
      is_repeatable: false,
      is_pinned: true,
    };
    
    // Night Wind Down Routine
    const nightRoutine = {
      user_id: userId,
      type: 'evening',
      name: 'Night Wind Down',
      location: 'home',
      tasks: [
        { text: 'Put away phone 30 mins before bed', duration: 1 },
        { text: 'Brush teeth & skincare', duration: 5 },
        { text: 'Write 3 things you\'re grateful for', duration: 3 },
        { text: 'Read for 10 minutes', duration: 10 },
        { text: 'Deep breathing (5 breaths)', duration: 2 },
      ],
      start_time: '21:00',
      end_time: '22:00',
      active_days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
      duration: 25,
      xp_reward: 100,
      screen_time_reward: 15,
      is_active: true,
      has_time_window: true,
      window_start_time: '20:00',
      window_end_time: '23:30',
      is_repeatable: false,
      is_pinned: true,
    };
    
    // Insert both routines
    const { error: insertError } = await supabase
      .from('routines')
      .insert([morningRoutine, nightRoutine]);
    
    if (insertError) {
      console.error('Error creating starter routines:', insertError);
    } else {
      console.log('✅ Created starter routines for new user');
    }
  } catch (error) {
    console.error('Error in createStarterRoutines:', error);
  }
};

// ========== STARTER PROMISES FOR NEW USERS ==========
const createStarterPromises = async (userId) => {
  try {
    // Check if user already has promises (prevent duplicates)
    const { data: existingActions, error: checkError } = await supabase
      .from('actions')
      .select('id')
      .eq('user_id', userId)
      .eq('is_active', true)
      .limit(1);
    
    if (checkError) {
      console.error('Error checking existing promises:', checkError);
      return;
    }
    
    // If user already has promises, don't create starters
    if (existingActions && existingActions.length > 0) {
      console.log('User already has promises, skipping starter creation');
      return;
    }
    
    // Set deadline for 7 days from now
    const sevenDaysFromNow = new Date();
    sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);
    
    // Promise 1: Subscribe to Premium (fun one)
    const premiumPromise = {
      user_id: userId,
      name: 'Subscribe to Premium... or delete me 😄',
      location: 'home',
      priority: 1, // Low priority (it's a joke!)
      deadline: sevenDaysFromNow.toISOString(),
      attribute_id: null,
      category_name: 'HUSTLE',
      category_icon: 'rocket',
      category_color: '#ff6b6b',
      is_active: true,
    };
    
    // Promise 2: Review the guides
    const reviewGuidesPromise = {
      user_id: userId,
      name: 'Review the guides on top of each screen (?)',
      location: 'home',
      priority: 2, // Medium priority
      deadline: null, // No deadline - do it whenever
      attribute_id: null,
      category_name: 'LEARNING',
      category_icon: 'book',
      category_color: '#00d9ff',
      is_active: true,
    };
    
    // Insert both promises
    const { error: insertError } = await supabase
      .from('actions')
      .insert([premiumPromise, reviewGuidesPromise]);
    
    if (insertError) {
      console.error('Error creating starter promises:', insertError);
    } else {
      console.log('✅ Created starter promises for new user');
    }
  } catch (error) {
    console.error('Error in createStarterPromises:', error);
  }
};

// Community Stack Navigator - keeps tab bar visible
function CommunityStackNavigator() {
  return (
    <Stack.Navigator 
      screenOptions={{ 
        headerShown: false,
        cardStyle: { backgroundColor: 'transparent' },
        cardStyleInterpolator: ({ current }) => ({
          cardStyle: {
            opacity: current.progress,
          },
        }),
        presentation: 'transparentModal',
      }}
    >
      <Stack.Screen name="CardVaultMain" component={CardVaultScreen} />
      <Stack.Screen name="CommunityHub" component={CommunityHub} />
      <Stack.Screen name="PowerRankings" component={PowerRankingsScreen} />
    </Stack.Navigator>
  );
}

// ========== DIAGNOSTIC TEST FOR CARD IMAGES (Kept for your debugging) ==========
const testCardImages = async () => {
  const problemCards = [
    {
      name: 'Jo',
      url: 'https://lefashqemgxgnksrrcuv.supabase.co/storage/v1/object/public/card-images-prod/jo.PNG'
    },
    {
      name: 'Green Eyes Yellow Salamander',
      url: 'https://lefashqemgxgnksrrcuv.supabase.co/storage/v1/object/public/card-images-prod/green_eyes_yellow_salamander.PNG'
    },
    {
      name: 'The Fable of Flux',
      url: 'https://lefashqemgxgnksrrcuv.supabase.co/storage/v1/object/public/card-images-prod/the_fable_of_flux.PNG'
    }
  ];
  
  for (const card of problemCards) {
    
    try {
      await Image.prefetch(card.url);
    } catch (error) {
    }
  }
  
  for (const card of problemCards) {
    const transformed = getCardImageUrl(card.url);
    
    if (transformed !== card.url) {
      try {
        await Image.prefetch(transformed);
      } catch (error) {
      }
    }
  }
  
  // Test 3: Try with cache bypass
  const noCacheUrl = card.url + '?cache=' + Date.now();
  try {
    await Image.prefetch(noCacheUrl);
  } catch (error) {
  }
  
  // Test 4: Check a working card for comparison
  const workingCard = allCards.find(c => c.id === 1);
  if (workingCard) {
    try {
      await Image.prefetch(workingCard.url);
    } catch (error) {
    }
  }
  
  // Test 5: Check what the database returns
  const { data: dbCards, error: dbError } = await supabase.from('cards').select('*');
  if (dbError) {
  } else {
    dbCards?.forEach(card => {
    });
  }
  
};
// ========== END DIAGNOSTIC TEST ==========

function TabNavigator() {
  let currentBackground;
  let theme;
  try {
    const bgContext = useBackground();
    currentBackground = bgContext?.currentBackground || {};
    theme = bgContext?.theme || {};
  } catch (error) {
    console.warn('⚠️ BackgroundContext not available in TabNavigator:', error);
    currentBackground = { accentColor: '#00d9ff' };
    theme = {};
  }
  
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: ({ focused, color, size }) => {
          // Use theme colors for icons: tabActiveColor when focused, tabInactiveColor when not
          const iconColor = focused 
            ? (theme.tabActiveColor || currentBackground?.accentColor || '#00d9ff')
            : (theme.tabInactiveColor || ((currentBackground?.accentColor || '#00d9ff') + '80'));
          
          // Use FontAwesome5 redo-alt icon for Attributes tab (matches stats screen)
          if (route.name === 'Attributes') {
            return (
              <View style={{ alignItems: 'center', justifyContent: 'center', opacity: focused ? 1 : 0.6 }}>
                <FontAwesome5
                  name="redo-alt"
                  size={focused ? 26 : 22}
                  color={iconColor}
                />
              </View>
            );
          }
          
          // Use chart-bar icon for Stats tab
          if (route.name === 'Stats') {
            return (
              <View style={{ alignItems: 'center', justifyContent: 'center', opacity: focused ? 1 : 0.6 }}>
                <FontAwesome5
                  name="chart-bar"
                  size={focused ? 26 : 22}
                  color={iconColor}
                />
              </View>
            );
          }
          
          // Use trophy icon for Leaderboard tab
          if (route.name === 'Leaderboard') {
            return (
              <View style={{ alignItems: 'center', justifyContent: 'center', opacity: focused ? 1 : 0.6 }}>
                <FontAwesome5
                  name="trophy"
                  size={focused ? 26 : 22}
                  color={iconColor}
                />
              </View>
            );
          }
          
          // Use cards icon for Community/Card Vault tab
          if (route.name === 'Community') {
            return (
              <View style={{ alignItems: 'center', justifyContent: 'center', opacity: focused ? 1 : 0.6 }}>
                <Ionicons
                  name="albums"
                  size={focused ? 28 : 24}
                  color={iconColor}
                />
              </View>
            );
          }
          
          // Use shield icon for ScreenTime tab
          if (route.name === 'ScreenTime') {
            return (
              <View style={{ alignItems: 'center', justifyContent: 'center', opacity: focused ? 1 : 0.6 }}>
                <Ionicons
                  name="shield-checkmark"
                  size={focused ? 28 : 24}
                  color={iconColor}
                />
              </View>
            );
          }
          
          // Default fallback (shouldn't be reached)
          return (
            <View style={{ alignItems: 'center', justifyContent: 'center', opacity: focused ? 1 : 0.6 }}>
              <Ionicons name="home" size={focused ? 28 : 24} color={iconColor} />
            </View>
          );
        },
        tabBarActiveTintColor: theme.tabActiveColor || '#fff',
        tabBarInactiveTintColor: theme.tabInactiveColor || '#888',
        tabBarStyle: {
          backgroundColor: theme.tabBarBg || '#000', // Use theme tab bar background
          borderTopColor: theme.tabActiveColor || (currentBackground?.accentColor || '#00fff7'), // Use theme active color for border
          borderTopWidth: 1,
          height: 83, // Increased to match Instagram's tab bar height
          paddingBottom: 20, // More bottom padding for better spacing
          paddingTop: 10,
        },
        tabBarItemStyle: {
          flex: 1,
          minWidth: 60,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 8,
        },
        tabBarShowLabel: false,
      })}
    >
      {/* Tab order: Routines (Attributes) → App Blocker (ScreenTime) → Leaderboard → Stats → Card Vault (Community) */}
      <Tab.Screen 
        name="Attributes" 
        component={AttributesScreen}
        listeners={{
          tabPress: () => {
            console.log('🔔 TAB PRESS: Attributes - triggering haptic');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          },
        }}
      /> 
      <Tab.Screen 
        name="ScreenTime" 
        component={ScreenTimeScreen}
        listeners={{
          tabPress: () => {
            console.log('🔔 TAB PRESS: ScreenTime - triggering haptic');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          },
        }}
      />
      <Tab.Screen 
        name="Leaderboard" 
        component={LeaderboardScreen}
        listeners={{
          tabPress: () => {
            console.log('🔔 TAB PRESS: Leaderboard - triggering haptic');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          },
        }}
      />
      <Tab.Screen 
        name="Stats" 
        component={StatsScreen}
        listeners={{
          tabPress: () => {
            console.log('🔔 TAB PRESS: Stats - triggering haptic');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          },
        }}
      />
      <Tab.Screen 
        name="Community" 
        component={CommunityStackNavigator}
        listeners={{
          tabPress: () => {
            console.log('🔔 TAB PRESS: Community - triggering haptic');
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          },
        }}
      />
    </Tab.Navigator>
  );
}

function RootNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Main" component={TabNavigator} options={{ headerShown: false }} />
      <Stack.Screen name="BackgroundSelector" component={BackgroundSelector} options={{ headerShown: false }} />
      <Stack.Screen name="Stats" component={StatsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Leaderboard" component={LeaderboardScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Settings" component={PauseMenu} options={{ headerShown: false }} />
      <Stack.Screen 
        name="RoutineRunner" 
        component={RoutineRunnerScreen}
        options={{ gestureEnabled: false, headerShown: false }}
      />
      <Stack.Screen name="ViceRewardWin" component={ViceRewardWinScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ScreenTimeWinScreen" component={ScreenTimeWinScreen} options={{ headerShown: false }} />
      <Stack.Screen name="MoneyCashInScreen" component={MoneyCashInScreen} options={{ headerShown: false }} />
      <Stack.Screen 
        name="Paywall" 
        component={PaywallScreen} 
        options={{ headerShown: false, presentation: 'modal' }} 
      />
    </Stack.Navigator>
  );
}

function AuthNavigator() {
  
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Welcome" component={WelcomeScreen} />
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="SignUp" component={SignUpScreen} />
    </Stack.Navigator>
  );
}

function MainNavigator() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [onboardingCompleted, setOnboardingCompleted] = useState(false);
  const [checkingOnboarding, setCheckingOnboarding] = useState(false);
  const [onboardingStatusKnown, setOnboardingStatusKnown] = useState(false); // New state
  const [username, setUsername] = useState('Hero');
  const [shouldShowFirstCard, setShouldShowFirstCard] = useState(false);
  const iapInitializedRef = useRef(false);

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setSession(session);
      setLoading(false);
      
      // Fetch username if session exists
      if (session) {
        fetchUsername(session.user.id);
        // Initialize Native IAP once (use ref to prevent multiple calls)
        if (!iapInitializedRef.current) {
          iapInitializedRef.current = true;
          await initializeIAP();
        }
      }
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
      
      // Fetch username when session changes
      if (session) {
        fetchUsername(session.user.id);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Fetch username from profile
  async function fetchUsername(userId) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('display_name, username')
        .eq('id', userId)
        .single();
      
      if (data) {
        setUsername(data.display_name || data.username || 'Hero');
      }
    } catch (error) {
      console.error('Error fetching username:', error);
    }
  }

  // ⭐ Check onboarding status when session changes
  useEffect(() => {
    async function checkOnboardingStatus() {
      if (session) {
        setCheckingOnboarding(true);
        setOnboardingStatusKnown(false); // Reset on session change
        try {
          // Check if user is viewing tips today (temporary state)
          const viewingTipsToday = await AsyncStorage.getItem('viewingOnboardingTipsToday');
          
          if (viewingTipsToday === 'true') {
            // User clicked "View Tips & Tricks" - show onboarding temporarily
            setOnboardingCompleted(false);
          } else {
            // First check local storage
            const completed = await AsyncStorage.getItem('onboardingCompleted');
            
            if (completed === 'true') {
              // Already completed locally
              setOnboardingCompleted(true);
            } else {
              // Check if this is an existing user by checking their profile data
              // Existing users who log in should skip onboarding
              const { data: profile, error } = await supabase
                .from('profiles')
                .select('created_at, hp, xp')
                .eq('id', session.user.id)
                .single();
              
              if (profile && !error) {
                // Check if user has any activity (XP > 0 or HP modified from default)
                // or if their account is older than 5 minutes (not a fresh signup)
                const accountAge = new Date() - new Date(profile.created_at);
                const isExistingUser = profile.xp > 0 || profile.hp !== 100 || accountAge > 5 * 60 * 1000;
                
                if (isExistingUser) {
                  // Existing user logging in - skip onboarding
                  console.log('✅ Existing user detected, skipping onboarding');
                  await AsyncStorage.setItem('onboardingCompleted', 'true');
                  setOnboardingCompleted(true);
                } else {
                  // New user - show onboarding
                  console.log('📋 New user detected, showing onboarding');
                  setOnboardingCompleted(false);
                }
              } else {
                // No profile found - new user, show onboarding
                setOnboardingCompleted(false);
              }
            }
          }
        } catch (error) {
          console.error('Error checking onboarding status:', error);
          setOnboardingCompleted(false);
        } finally {
          setCheckingOnboarding(false);
          setOnboardingStatusKnown(true); // Mark onboarding check as complete
        }
      } else {
        // No session means user logged out, reset onboarding check
        setOnboardingCompleted(false);
        setCheckingOnboarding(false);
        setOnboardingStatusKnown(true); // Also known if no session
      }
    }
    
    checkOnboardingStatus();
  }, [session]);


  if (loading || checkingOnboarding || !onboardingStatusKnown) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a192f' }}>
        <ActivityIndicator size="large" color="#00d9ff" />
        <Text style={{ color: '#00d9ff', marginTop: 10 }}>Loading Kairos...</Text>
      </View>
    );
  }

  return (
    <NavigationContainer>
      {session ? (
        // User is authenticated
        onboardingCompleted ? (
          // ✅ Onboarding done - show main app
          // NOTE: ScreenTimeProvider is already at root level in App(), don't duplicate here
          <>
            <UserProvider>
              <CardProvider>
                <RootNavigator />
              </CardProvider>
            </UserProvider>
          </>
        ) : (
          // 📋 Onboarding not done - show onboarding first
          <>
            <Stack.Navigator screenOptions={{ headerShown: false }}>
              <Stack.Screen name="Onboarding">
                {(props) => (
                  <OnboardingScreen
                    {...props}
                    onClose={async (shouldShowCardSelection) => {
                      const wasViewingTips = await AsyncStorage.getItem('viewingOnboardingTipsToday');
                      
                      if (wasViewingTips !== 'true') {
                        // First-time onboarding - set the completion flag
                        await AsyncStorage.setItem('onboardingCompleted', 'true');
                        
                        // Create starter promises for new users (routines removed - users create their own)
                        try {
                          const { data: { user } } = await supabase.auth.getUser();
                          if (user) {
                            // Starter routines removed - new users start with empty routine list
                            await createStarterPromises(user.id);
                          }
                        } catch (error) {
                          console.error('Error creating starter content:', error);
                        }
                      } else {
                        // Viewing tips temporarily - clear the flag
                        await AsyncStorage.removeItem('viewingOnboardingTipsToday');
                      }
                      
                      setOnboardingCompleted(true);
                      setOnboardingStatusKnown(true);
                      
                      // Set flag to show card selection on first app load
                      if (shouldShowCardSelection) {
                        await AsyncStorage.setItem('shouldShowFirstCard', 'true');
                      }
                    }}
                  />
                )}
              </Stack.Screen>
            </Stack.Navigator>
          </>
        )
      ) : (
        // 🔐 Not authenticated - show auth screens
        <AuthNavigator />
      )}
    </NavigationContainer>
  );
}

export default function App() {
  const [fontsLoaded, setFontsLoaded] = useState(false);

  useEffect(() => {
    async function loadAppFonts() {
      try {
        await loadFonts();
        setFontsLoaded(true);
      } catch (error) {
        console.error('Font error:', error);
        setFontsLoaded(true);
      }
    }
    loadAppFonts();
  }, []);

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a192f' }}>
        <ActivityIndicator size="large" color="#00d9ff" />
        <Text style={{ color: '#00d9ff', marginTop: 10 }}>Loading Fonts...</Text>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <BackgroundProvider>
        <AudioProvider>
          <UserProvider>
            <CardProvider>
              <ScreenTimeProvider>
                <FocusModeProvider>
                  <MainNavigator />
                </FocusModeProvider>
              </ScreenTimeProvider>
            </CardProvider>
          </UserProvider>
        </AudioProvider>
      </BackgroundProvider>
    </SafeAreaProvider>
  );
}