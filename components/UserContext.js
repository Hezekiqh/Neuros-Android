// contexts/UserContext.js
import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { supabase, getCurrentUserId, handleSupabaseError } from './Superbase/supabaseClient';
import { NativeModules } from 'react-native';
const { WidgetDataManager } = NativeModules;

// Import BackgroundContext to access current theme
import { useBackground } from './BackgroundContext';

// Import scheduled notification service
import scheduledNotificationService from './services/ScheduledNotificationService';

const UserContext = createContext();

// ✅ NEW LINEAR PROGRESSION SYSTEM
// Based on formula: XP_to_next(L) = A + B * (L - 1)
// D = 800 (max daily XP)
// p_start = 2.7 (average level-ups/day at level 1)
// L_max = 100 (level where pace reaches ~1 level/day)

const XP_CONFIG = {
  A: 296.30,  // Base XP requirement
  B: 5.0879,  // XP increase per level
};

/**
 * Calculate XP required to level up from current level
 * Early levels (1-4): Progressive requirements to hook users
 * - Level 1→2: 50 XP (1 routine)
 * - Level 2→3: 100 XP (2 routines)
 * - Level 3→4: 150 XP (3 routines)
 * - Level 4→5: 200 XP (4 routines)
 * Later levels (5+): 300 XP per level (6 routines)
 */
const getXPForLevel = (level) => {
  // Early level requirements for better onboarding
  const earlyLevels = {
    1: 50,   // Level 1→2: Just 1 routine! 🎯
    2: 100,  // Level 2→3: 2 routines 🚀
    3: 150,  // Level 3→4: 3 routines 💪
    4: 200,  // Level 4→5: 4 routines 🔥
  };
  
  if (earlyLevels[level]) {
    return earlyLevels[level];
  }
  
  // After level 4: 300 XP per level (6 routines = 1 level)
  return 300;
};

/**
 * Calculate total XP needed to reach a specific level
 * Accounts for early level progression (50, 100, 150) then flat 150 XP/level
 */
const getTotalXPToLevel = (targetLevel) => {
  if (targetLevel <= 1) return 0;
  
  let totalXP = 0;
  
  // Sum up XP requirements for each level
  for (let level = 1; level < targetLevel; level++) {
    totalXP += getXPForLevel(level);
  }
  
  return totalXP;
};

/**
 * Calculate level from total XP
 * Iterates through levels to find where the user currently is
 */
const getLevelFromTotalXP = (totalXP) => {
  if (totalXP <= 0) return 1;
  
  let currentLevel = 1;
  let xpAccumulated = 0;
  
  // Keep adding levels until we exceed the total XP
  while (xpAccumulated + getXPForLevel(currentLevel) <= totalXP) {
    xpAccumulated += getXPForLevel(currentLevel);
    currentLevel++;
  }
  
  return currentLevel;
};

export const UserProvider = ({ children }) => {
  // Profile state
  const [profile, setProfile] = useState({
    id: null,
    username: 'Player',
    level: 1,
    total_xp: 0,
    current_xp: 0, // XP within current level
    is_premium: false,
    premium_type: null, // 'monthly' or 'lifetime'
    banked_screen_time: 0,
    current_hp: 100, // Current HP
    last_hp_survey_date: null, // Date of last HP survey
    last_daily_card_claim_date: null, // Date of last daily card claim
  });

  // Settings state
  const [settings, setSettings] = useState({
    currentBackground: 'default',
    dailyReminders: true,
    achievementAlerts: true,
    soundEffects: true,
    vibration: true,
  });

  // Loading states
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const isCreatingProfile = useRef(false); // Use ref for a synchronous lock

  // ✅ WIDGET DATA SHARING - Enhanced with tasks and theme
  useEffect(() => {
    const updateWidgetData = async () => {
      if (!profile || !profile.id) return;

      try {
        // 1. Get Today's Routines with their Tasks
        const today = new Date();
        const todayStr = today.toISOString().split('T')[0];
        const dayName = today.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
        
        // Fetch routines scheduled for today
        const { data: routines, error: routinesError } = await supabase
          .from('routines')
          .select('id, name, active_days')
          .eq('user_id', profile.id);

        if (routinesError) throw routinesError;

        // Filter routines for today
        const todaysRoutines = routines.filter(routine => 
          routine.active_days && routine.active_days.includes(dayName)
        );

        // Fetch routine instances for today to get completion status
        const { data: instances, error: instancesError } = await supabase
          .from('routine_instances')
          .select('routine_id, status')
          .eq('user_id', profile.id)
          .eq('date', todayStr);

        if (instancesError) throw instancesError;

        // Create a map of routine completion status
        const completionMap = {};
        instances.forEach(instance => {
          completionMap[instance.routine_id] = instance.status === 'completed';
        });

        // Fetch full routine data with tasks
        const { data: routinesWithTasks, error: routinesError2 } = await supabase
          .from('routines')
          .select('id, name, tasks')
          .eq('user_id', profile.id)
          .in('id', todaysRoutines.map(r => r.id));

        if (routinesError2) {
          console.error('Error fetching routine details:', routinesError2);
          return;
        }

        // Map routines with tasks and completion status
        const formattedRoutines = (routinesWithTasks || []).map(routine => ({
          id: routine.id,
          name: routine.name,
          is_completed: completionMap[routine.id] || false,
          tasks: (routine.tasks || []).map((task, index) => ({
            id: `${routine.id}-task-${index}`,
            description: typeof task === 'string' ? task : task.text || task.description || '',
            is_completed: false // Task completion is tracked during routine completion
          }))
        }));

        // 2. Prepare Widget Data with theme colors
        const widgetData = {
          hp: profile.current_hp || 0,
          currentXP: profile.current_xp || 0,
          maxXP: getXPForLevel(profile.level || 1),
          routines: formattedRoutines,
        };

        // 3. Share Data with Widget
        const jsonString = JSON.stringify(widgetData);
        
        if (WidgetDataManager && WidgetDataManager.updateSharedData) {
          await WidgetDataManager.updateSharedData(jsonString);
        }
        
      } catch (error) {
        console.error('❌ Error updating widget data:', error);
      }
    };

    updateWidgetData();
  }, [profile]); // Re-run whenever the profile changes


  // Derived state for HP survey check
  const needsHPSurvey = React.useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    return profile?.last_hp_survey_date !== today;
  }, [profile?.last_hp_survey_date]);

  // Initialize on mount
  useEffect(() => {
    initializeUser();
  }, []);

  const initializeUser = async () => {
    try {
      setIsLoading(true);
      
      // Check authentication
      const { data: { user } } = await supabase.auth.getUser();
      
      if (user) {
        setIsAuthenticated(true);
        await loadUserData(user.id, user.email);
      } else {
        setIsAuthenticated(false);
      }
    } catch (error) {
      console.error('Error initializing user:', error);
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  };

  // Load all user data from Supabase
  const loadUserData = async (userId, userEmail = null) => {
    try {
      // Load profile
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      // Handle missing profile - create one if it doesn't exist
      if (profileError) {
        if (profileError.code === 'PGRST116') {
          // 🚦 PREVENT RACE CONDITION with a synchronous ref lock
          if (isCreatingProfile.current) {
            return;
          }

          try {
            isCreatingProfile.current = true; // Lock
            
            // Generate a unique username to avoid conflicts
            const uniqueUsername = `Player_${Math.random().toString(36).substr(2, 6)}`;

            // Create a new profile for this user
            const { data: newProfile, error: createError } = await supabase
              .from('profiles')
              .insert([{
                id: userId,
                username: uniqueUsername, // Use unique username
                display_name: 'Player',
                level: 1,
                total_xp: 0,
                current_xp: 0,
                is_premium: false,
                current_hp: 100,
                redeals_remaining: 3,
                reshuffles_remaining: 3,
                last_redeal_reset_date: new Date().toISOString().split('T')[0],
                last_reshuffle_reset_date: new Date().toISOString().split('T')[0],
                free_initial_depleted: false,
                last_daily_card_claim_date: null, // Not claimed yet for new users
              }])
              .select()
              .single();
            
            if (createError) {
              console.error('❌ Error creating profile:', createError);
              throw createError;
            }
            
            
            // Set the newly created profile
            if (newProfile) {
              setProfile({
                id: newProfile.id,
                email: userEmail, // Include email from auth
                username: newProfile.username || 'Player',
                level: newProfile.level || 1,
                total_xp: newProfile.total_xp || 0,
                current_xp: newProfile.current_xp || 0,
                is_premium: newProfile.is_premium || false,
                premium_type: newProfile.premium_type || null,
                current_hp: newProfile.current_hp || 100,
                last_hp_survey_date: newProfile.last_hp_survey_date || null,
                last_daily_card_claim_date: newProfile.last_daily_card_claim_date || null,
                redeals_remaining: newProfile.redeals_remaining ?? 3,
                reshuffles_remaining: newProfile.reshuffles_remaining ?? 3,
                last_redeal_reset_date: newProfile.last_redeal_reset_date || new Date().toISOString().split('T')[0],
                last_reshuffle_reset_date: newProfile.last_reshuffle_reset_date || new Date().toISOString().split('T')[0],
                free_initial_depleted: newProfile.free_initial_depleted || false,
              });
            }
          } finally {
            isCreatingProfile.current = false; // Unlock in all cases
          }
        } else {
          throw profileError;
        }
      } else if (profileData) {
        // Check and reset redeals/reshuffles based on premium status
        const today = new Date().toISOString().split('T')[0];
        const isPremium = profileData.is_premium || false;
        
        let redealsRemaining = profileData.redeals_remaining ?? 3;
        let reshufflesRemaining = profileData.reshuffles_remaining ?? 3;
        let lastRedealReset = profileData.last_redeal_reset_date;
        let lastReshuffleReset = profileData.last_reshuffle_reset_date;
        let freeInitialDepleted = profileData.free_initial_depleted || false;
        
        // Calculate current week for free user weekly reset
        const now = new Date();
        const startOfYear = new Date(now.getFullYear(), 0, 1);
        const days = Math.floor((now - startOfYear) / (24 * 60 * 60 * 1000));
        const currentWeek = `${now.getFullYear()}-W${Math.ceil((days + startOfYear.getDay() + 1) / 7)}`;
        
        let needsUpdate = false;
        const updateData = {};
        
        if (isPremium) {
          // Premium users: Reset to 3 daily
          if (lastRedealReset !== today) {
            redealsRemaining = 3;
            lastRedealReset = today;
            updateData.redeals_remaining = 3;
            updateData.last_redeal_reset_date = today;
            needsUpdate = true;
          }
          if (lastReshuffleReset !== today) {
            reshufflesRemaining = 3;
            lastReshuffleReset = today;
            updateData.reshuffles_remaining = 3;
            updateData.last_reshuffle_reset_date = today;
            needsUpdate = true;
          }
        } else {
          // Free users: 1 redeal and 1 reshuffle per day (after initial 3 depleted)
          if (freeInitialDepleted) {
            // Check for daily reset
            if (lastRedealReset !== today) {
              redealsRemaining = 1;
              lastRedealReset = today;
              updateData.redeals_remaining = 1;
              updateData.last_redeal_reset_date = today;
              needsUpdate = true;
            }
            if (lastReshuffleReset !== today) {
              reshufflesRemaining = 1;
              lastReshuffleReset = today;
              updateData.reshuffles_remaining = 1;
              updateData.last_reshuffle_reset_date = today;
              needsUpdate = true;
            }
          }
          // If not depleted yet, keep current counts (initial 3)
        }
        
        if (needsUpdate) {
          await supabase
            .from('profiles')
            .update(updateData)
            .eq('id', profileData.id);
        }
        
        setProfile({
          id: profileData.id,
          email: userEmail, // Include email from auth
          username: profileData.username || profileData.display_name || 'Player',
          level: profileData.level || 1,
          total_xp: profileData.total_xp || 0,
          current_xp: profileData.current_xp || 0,
          is_premium: isPremium,
          premium_type: profileData.premium_type || null,
          current_hp: profileData.current_hp || 100,
          last_hp_survey_date: profileData.last_hp_survey_date || null,
          last_daily_card_claim_date: profileData.last_daily_card_claim_date || null,
          redeals_remaining: redealsRemaining,
          reshuffles_remaining: reshufflesRemaining,
          last_redeal_reset_date: lastRedealReset,
          last_reshuffle_reset_date: lastReshuffleReset,
          free_initial_depleted: freeInitialDepleted,
        });
        
        // 💎 Auto-sync premium status from Native IAP after profile loads
        // This catches cases where purchase happened but database wasn't updated
        setTimeout(async () => {
          try {
            const { checkPremiumStatus } = require('../utils/nativeIAP');
            const iapStatus = await checkPremiumStatus();
            if (iapStatus.success && iapStatus.isPremium && !profileData.is_premium) {
              console.log('🔄 [PREMIUM] Auto-syncing: IAP shows premium but database does not');
              const premiumType = iapStatus.isLifetime ? 'lifetime' : 'monthly';
              // Update local state immediately
              setProfile(prev => ({
                ...prev,
                is_premium: true,
                premium_type: premiumType,
              }));
              // Update database
              await supabase
                .from('profiles')
                .update({
                  is_premium: true,
                  premium_type: premiumType,
                  premium_activated_at: new Date().toISOString(),
                  updated_at: new Date().toISOString()
                })
                .eq('id', profileData.id);
              console.log('✅ [PREMIUM] Auto-sync complete');
            }
          } catch (err) {
            console.log('⚠️ [PREMIUM] Auto-sync skipped:', err.message);
          }
        }, 2000); // Delay to ensure IAP is initialized
      }

      // Load settings (if user_settings table exists)
      const { data: settingsData, error: settingsError } = await supabase
        .from('user_settings')
        .select('*')
        .eq('user_id', userId)
        .single();

      if (settingsError && settingsError.code !== 'PGRST116') {
      }

      if (settingsData) {
        setSettings({
          currentBackground: settingsData.current_background || 'default',
          dailyReminders: settingsData.daily_reminders !== false,
          achievementAlerts: settingsData.achievement_alerts !== false,
          soundEffects: settingsData.sound_effects !== false,
          vibration: settingsData.vibration !== false,
          profileVisibility: settingsData.profile_visibility || 'friends',
        });
      }

      // ✅ Initialize scheduled notifications for this user
      await scheduledNotificationService.initialize(userId);
      console.log('✅ [UserContext] Scheduled notifications initialized');

    } catch (error) {
      console.error('❌ Error loading user data:', error);
    } finally {
      isCreatingProfile.current = false; // Unlock in all cases
    }
  };

  // ✅ UPDATED: Update user XP and level with LINEAR PROGRESSION + PREMIUM 2X MULTIPLIER
  const updateXP = async (xpToAdd) => {
    try {
      // 💎 Apply premium multiplier
      const premiumMultiplier = profile.is_premium ? 2 : 1;
      const adjustedXP = xpToAdd * premiumMultiplier;
      
      const currentLevel = profile.level || 1;
      const currentXP = profile.current_xp || 0;
      const newCurrentXP = currentXP + adjustedXP;
      
      // Calculate XP needed for current level using NEW LINEAR formula
      const xpNeeded = getXPForLevel(currentLevel);
      
      let leveledUp = false;
      let finalLevel = currentLevel;
      let finalCurrentXP = newCurrentXP;
      let newTotalXP = (profile.total_xp || 0) + adjustedXP;

      // Check for level up (can level up multiple times if enough XP)
      while (finalCurrentXP >= getXPForLevel(finalLevel)) {
        const levelXP = getXPForLevel(finalLevel);
        finalCurrentXP -= levelXP;
        finalLevel += 1;
        leveledUp = true;
      }

      const updatedProfile = {
        ...profile,
        total_xp: newTotalXP,
        level: finalLevel,
        current_xp: finalCurrentXP,
      };

      setProfile(updatedProfile);

      // Save to Supabase if authenticated
      if (isAuthenticated) {
        const userId = await getCurrentUserId();
        const { error } = await supabase
          .from('profiles')
          .update({
            total_xp: newTotalXP,
            level: finalLevel,
            current_xp: finalCurrentXP,
            updated_at: new Date().toISOString()
          })
          .eq('id', userId);

        if (error) {
          console.error('❌ Error saving XP to Supabase:', error);
        }
      }

      return { 
        success: true, 
        leveledUp, 
        newLevel: finalLevel,
        newXP: finalCurrentXP,
        premiumBonus: profile.is_premium ? adjustedXP - xpToAdd : 0
      };
    } catch (error) {
      console.error('❌ Error updating XP:', error);
      return { 
        success: false, 
        error,
        leveledUp: false,
        newLevel: profile.level,
        newXP: profile.current_xp
      };
    }
  };

  // Update settings
  const updateSettings = async (newSettings) => {
    try {
      const updatedSettings = { ...settings, ...newSettings };
      setSettings(updatedSettings);

      // Save to Supabase if authenticated
      if (isAuthenticated) {
        const userId = await getCurrentUserId();
        
        const { error } = await supabase
          .from('user_settings')
          .upsert({
            user_id: userId,
            current_background: updatedSettings.currentBackground,
            daily_reminders: updatedSettings.dailyReminders,
            achievement_alerts: updatedSettings.achievementAlerts,
            sound_effects: updatedSettings.soundEffects,
            vibration: updatedSettings.vibration,
            profile_visibility: updatedSettings.profileVisibility,
            updated_at: new Date().toISOString()
          }, {
            onConflict: 'user_id'
          });

        if (error) {
          console.error('Error saving settings:', error);
        }
      }

      return { success: true };
    } catch (error) {
      console.error('Error updating settings:', error);
      return { success: false, error };
    }
  };

  // Check if HP survey is needed (hasn't been taken today)
  const updateHP = async (hp, surveyAnswers) => {
    try {
      const today = new Date().toISOString().split('T')[0];
      
      const updatedProfile = {
        ...profile,
        current_hp: Math.max(0, Math.min(100, hp)), // Clamp between 0-100
        last_hp_survey_date: today,
      };
      
      setProfile(updatedProfile);

      // Save to Supabase if authenticated
      if (isAuthenticated) {
        const userId = await getCurrentUserId();
        const { error } = await supabase
          .from('profiles')
          .update({
            current_hp: updatedProfile.current_hp,
            last_hp_survey_date: today,
            updated_at: new Date().toISOString()
          })
          .eq('id', userId);

        if (error) {
          console.error('❌ Error saving HP to Supabase:', error);
          return { success: false, error };
        }

        // NEW: Track HP daily stats for performance analytics
        try {
          const { trackHPSurveyCompletion } = require('../utils/hpStatsUtils');
          await trackHPSurveyCompletion(userId, updatedProfile.current_hp, today);
        } catch (statsError) {
          console.error('⚠️ Error tracking HP daily stats (non-critical):', statsError);
          // Don't fail the whole operation if stats tracking fails
        }

        // NEW: Save survey answers to hp_surveys table for HP Effects analytics
        if (surveyAnswers && Object.keys(surveyAnswers).length > 0) {
          try {
            
            const surveyData = {
              user_id: userId,
              date: today,
              final_hp: updatedProfile.current_hp,
              // Map survey question IDs to database column names
              sleep_goal_met: surveyAnswers.sleep !== undefined ? surveyAnswers.sleep : null,
              healthy_food: surveyAnswers.food !== undefined ? surveyAnswers.food : null,
              no_substances: surveyAnswers.substances !== undefined ? surveyAnswers.substances : null,
              exercised: surveyAnswers.exercise !== undefined ? surveyAnswers.exercise : null,
              screentime_goal_met: surveyAnswers.screentime !== undefined ? surveyAnswers.screentime : null,
              no_guilty_pleasure: surveyAnswers.guilty_pleasure !== undefined ? surveyAnswers.guilty_pleasure : null,
              meditating: surveyAnswers.meditation !== undefined ? surveyAnswers.meditation : null,
              completed_routines: surveyAnswers.completed_routines !== undefined ? surveyAnswers.completed_routines : null,
              created_at: new Date().toISOString(),
            };


            const { data: insertedData, error: surveyError } = await supabase
              .from('hp_surveys')
              .upsert(surveyData, {
                onConflict: 'user_id,date',
                ignoreDuplicates: false,
              })
              .select();

            if (surveyError) {
              console.error('❌ [HP SURVEY] Error saving survey answers:', surveyError);
              console.error('❌ [HP SURVEY] Error details:', JSON.stringify(surveyError, null, 2));
            } else {
            }
          } catch (surveyError) {
            console.error('⚠️ [HP SURVEY] Exception saving survey answers:', surveyError);
            console.error('⚠️ [HP SURVEY] Exception details:', surveyError.message, surveyError.stack);
          }
        } else {
        }
      }

      return { success: true, hp: updatedProfile.current_hp };
    } catch (error) {
      console.error('❌ Error updating HP:', error);
      return { success: false, error };
    }
  };

  // Refresh HP from database (ensures penalties are reflected)
  const refreshHP = async () => {
    try {
      if (isAuthenticated && profile?.id) {
        const { data: profileData, error } = await supabase
          .from('profiles')
          .select('current_hp, last_hp_survey_date')
          .eq('id', profile.id)
          .single();

        if (error) {
          console.error('❌ Error refreshing HP:', error);
          return { success: false, error };
        }

        if (profileData) {
          setProfile(prevProfile => ({ ...prevProfile, ...profileData }));
          if (profileData.current_hp !== null && profileData.current_hp !== undefined) {
          }
        }
      }
    } catch (error) {
      console.error('Error refreshing HP:', error);
      return { success: false, error };
    }
  };

  // Use a redeal (decrements redeals_remaining)
  const useRedeal = async () => {
    try {
      if (!profile?.id) {
        console.log('🎴 [useRedeal] No user profile');
        return { success: false, error: 'No user profile' };
      }

      const currentRedeals = profile.redeals_remaining ?? 0;
      console.log(`🎴 [useRedeal] Current redeals: ${currentRedeals}`);
      
      if (currentRedeals <= 0) {
        console.log('🎴 [useRedeal] No redeals remaining');
        return { success: false, error: 'No redeals remaining' };
      }

      const newRedealCount = currentRedeals - 1;
      const isPremium = profile.is_premium || false;

      // Check if free user has now depleted their initial 3
      let freeInitialDepleted = profile.free_initial_depleted || false;
      if (!isPremium && newRedealCount === 0 && (profile.reshuffles_remaining ?? 0) === 0) {
        freeInitialDepleted = true;
      }

      // Update local state immediately
      setProfile(prevProfile => ({
        ...prevProfile,
        redeals_remaining: newRedealCount,
        free_initial_depleted: freeInitialDepleted,
      }));

      // Save to database
      if (isAuthenticated) {
        console.log(`🎴 [useRedeal] Saving to database: ${newRedealCount} redeals`);
        const updateData = {
          redeals_remaining: newRedealCount,
          updated_at: new Date().toISOString()
        };
        if (freeInitialDepleted) {
          updateData.free_initial_depleted = true;
        }
        
        const { error } = await supabase
          .from('profiles')
          .update(updateData)
          .eq('id', profile.id);

        if (error) {
          console.error('❌ [useRedeal] Error updating redeals in database:', error);
          // Revert local state on error
          setProfile(prevProfile => ({
            ...prevProfile,
            redeals_remaining: currentRedeals,
            free_initial_depleted: profile.free_initial_depleted,
          }));
          return { success: false, error };
        }
        console.log(`✅ [useRedeal] Database updated successfully. Remaining: ${newRedealCount}`);
      }

      return { success: true, remaining: newRedealCount };
    } catch (error) {
      console.error('❌ [useRedeal] Error:', error);
      return { success: false, error };
    }
  };

  // Use a reshuffle (decrements reshuffles_remaining)
  const useReshuffle = async () => {
    try {
      if (!profile?.id) {
        console.log('🔀 [useReshuffle] No user profile');
        return { success: false, error: 'No user profile' };
      }

      const currentReshuffles = profile.reshuffles_remaining ?? 0;
      console.log(`🔀 [useReshuffle] Current reshuffles: ${currentReshuffles}`);
      
      if (currentReshuffles <= 0) {
        console.log('🔀 [useReshuffle] No reshuffles remaining');
        return { success: false, error: 'No reshuffles remaining' };
      }

      const newReshuffleCount = currentReshuffles - 1;
      const isPremium = profile.is_premium || false;

      // Check if free user has now depleted their initial 3
      let freeInitialDepleted = profile.free_initial_depleted || false;
      if (!isPremium && newReshuffleCount === 0 && (profile.redeals_remaining ?? 0) === 0) {
        freeInitialDepleted = true;
      }

      // Update local state immediately
      setProfile(prevProfile => ({
        ...prevProfile,
        reshuffles_remaining: newReshuffleCount,
        free_initial_depleted: freeInitialDepleted,
      }));

      // Save to database
      if (isAuthenticated) {
        console.log(`🔀 [useReshuffle] Saving to database: ${newReshuffleCount} reshuffles`);
        const updateData = {
          reshuffles_remaining: newReshuffleCount,
          updated_at: new Date().toISOString()
        };
        if (freeInitialDepleted) {
          updateData.free_initial_depleted = true;
        }
        
        const { error } = await supabase
          .from('profiles')
          .update(updateData)
          .eq('id', profile.id);

        if (error) {
          console.error('❌ [useReshuffle] Error updating reshuffles in database:', error);
          // Revert local state on error
          setProfile(prevProfile => ({
            ...prevProfile,
            reshuffles_remaining: currentReshuffles,
            free_initial_depleted: profile.free_initial_depleted,
          }));
          return { success: false, error };
        }
        console.log(`✅ [useReshuffle] Database updated successfully. Remaining: ${newReshuffleCount}`);
      }

      return { success: true, remaining: newReshuffleCount };
    } catch (error) {
      console.error('❌ [useReshuffle] Error:', error);
      return { success: false, error };
    }
  };

  // Claim daily card - stores in Supabase to prevent app reinstall abuse
  const claimDailyCard = async () => {
    try {
      if (!profile?.id) {
        console.error('❌ No profile to claim daily card');
        return { success: false, error: 'No user profile' };
      }

      const today = new Date().toISOString().split('T')[0];

      // Update Supabase
      const { error } = await supabase
        .from('profiles')
        .update({ last_daily_card_claim_date: today })
        .eq('id', profile.id);

      if (error) {
        console.error('❌ Error claiming daily card:', error);
        return { success: false, error };
      }

      // Update local state
      setProfile(prev => ({
        ...prev,
        last_daily_card_claim_date: today,
      }));

      console.log('✅ Daily card claimed for:', today);
      return { success: true };
    } catch (error) {
      console.error('❌ Error claiming daily card:', error);
      return { success: false, error };
    }
  };

  // Check if daily card has been claimed today
  const hasDailyCardBeenClaimed = () => {
    const today = new Date().toISOString().split('T')[0];
    return profile?.last_daily_card_claim_date === today;
  };

  // Legacy alias for backwards compatibility
  const useReroll = useRedeal;

  // Recalculate level based on current XP (fixes stuck XP issues)
  const recalculateLevel = async () => {
    try {
      if (!profile?.id) {
        console.error('❌ No profile to recalculate');
        return { success: false, error: 'No user profile' };
      }

      const currentLevel = profile.level || 1;
      const currentXP = profile.current_xp || 0;
      
      
      let leveledUp = false;
      let finalLevel = currentLevel;
      let finalCurrentXP = currentXP;

      // Check if user should level up based on current XP
      while (finalCurrentXP >= getXPForLevel(finalLevel)) {
        const levelXP = getXPForLevel(finalLevel);
        finalCurrentXP -= levelXP;
        finalLevel += 1;
        leveledUp = true;
      }

      if (leveledUp) {
        const updatedProfile = {
          ...profile,
          level: finalLevel,
          current_xp: finalCurrentXP,
        };

        setProfile(updatedProfile);

        // Save to Supabase if authenticated
        if (isAuthenticated) {
          const { error } = await supabase
            .from('profiles')
            .update({
              level: finalLevel,
              current_xp: finalCurrentXP,
              updated_at: new Date().toISOString()
            })
            .eq('id', profile.id);

          if (error) {
            console.error('❌ Error saving recalculated level:', error);
            return { success: false, error };
          }
        }

        return { 
          success: true, 
          leveledUp: true,
          oldLevel: currentLevel,
          newLevel: finalLevel,
          newXP: finalCurrentXP
        };
      } else {
        return { success: true, leveledUp: false };
      }
    } catch (error) {
      console.error('❌ Error recalculating level:', error);
      return { success: false, error };
    }
  };

  // 💎 UPDATE PREMIUM STATUS
  const updatePremiumStatus = async (isPremium, premiumType = null) => {
    try {
      if (!profile?.id) {
        console.error('❌ No profile to update premium status');
        return { success: false, error: 'No user profile' };
      }

      console.log(`💎 [PREMIUM] Updating status: isPremium=${isPremium}, type=${premiumType}`);

      const updatedProfile = {
        ...profile,
        is_premium: isPremium,
        premium_type: premiumType,
        premium_activated_at: isPremium ? new Date().toISOString() : null,
      };

      setProfile(updatedProfile);

      // Save to Supabase
      if (isAuthenticated) {
        const { error } = await supabase
          .from('profiles')
          .update({
            is_premium: isPremium,
            premium_type: premiumType,
            premium_activated_at: isPremium ? new Date().toISOString() : null,
            updated_at: new Date().toISOString()
          })
          .eq('id', profile.id);

        if (error) {
          console.error('❌ Error saving premium status:', error);
          return { success: false, error };
        }
      }

      console.log(`✅ [PREMIUM] Status updated successfully`);
      return { success: true, isPremium, premiumType };
    } catch (error) {
      console.error('❌ Error updating premium status:', error);
      return { success: false, error };
    }
  };

  // 💎 SYNC PREMIUM STATUS FROM NATIVE IAP
  // Call this to check App Store purchases and update database if there's a mismatch
  const syncPremiumFromNativeIAP = async () => {
    try {
      console.log('🔄 [PREMIUM] Syncing premium status from Native IAP...');
      
      // Import dynamically to avoid circular dependency
      const { checkPremiumStatus } = require('../utils/nativeIAP');
      
      const result = await checkPremiumStatus();
      console.log('📦 [PREMIUM] Native IAP status:', result);
      
      if (result.success && result.isPremium) {
        // User has premium in App Store but maybe not in database
        if (!profile?.is_premium) {
          console.log('⚠️ [PREMIUM] Mismatch detected! App Store=true, Database=false. Updating...');
          const premiumType = result.isLifetime ? 'lifetime' : 'monthly';
          await updatePremiumStatus(true, premiumType);
          return { success: true, synced: true, isPremium: true };
        } else {
          console.log('✅ [PREMIUM] Already synced, both App Store and Database show premium');
          return { success: true, synced: false, isPremium: true };
        }
      } else if (result.success && !result.isPremium && profile?.is_premium) {
        // User lost premium (subscription expired)
        console.log('⚠️ [PREMIUM] Subscription expired. Updating database...');
        await updatePremiumStatus(false, null);
        return { success: true, synced: true, isPremium: false };
      }
      
      return { success: true, synced: false, isPremium: profile?.is_premium || false };
    } catch (error) {
      console.log('⚠️ [PREMIUM] Error syncing from Native IAP:', error.message);
      return { success: false, error: error.message };
    }
  };

  const value = {
    // State
    profile,
    settings,
    isLoading,
    isAuthenticated,
    needsHPSurvey, // Expose the derived state

    // Methods
    updateXP,
    updateHP,
    refreshHP,
    useReroll, // Legacy alias
    useRedeal, // New name for redeal
    useReshuffle, // New reshuffle function
    claimDailyCard, // Daily card claim (Supabase)
    hasDailyCardBeenClaimed, // Check if daily card claimed today
    recalculateLevel,
    updatePremiumStatus, // 💎 Premium management
    syncPremiumFromNativeIAP, // 💎 Sync premium from Native IAP
    updateSettings,
    refreshUserData: initializeUser,
    
    // Export helper functions
    getXPForLevel,
    getTotalXPToLevel,
    getLevelFromTotalXP,
  };

  return (
    <UserContext.Provider value={value}>
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
};