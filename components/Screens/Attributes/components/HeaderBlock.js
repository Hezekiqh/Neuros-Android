// HeaderBlock.js - Pokemon-style header with XP and Screen Time bars
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, Animated, TouchableOpacity, Modal, Dimensions } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { useUser } from '../../../UserContext';
import { useBackground, useThemeFont } from '../../../BackgroundContext';
import { supabase } from '../../../Superbase/supabaseClient';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IS_TABLET = SCREEN_WIDTH >= 768;

// XP Color Options
const XP_COLORS = [
  { id: 'cyan', color: '#00eaff', name: 'CYAN' },
  { id: 'green', color: '#00ff88', name: 'GREEN' },
  { id: 'purple', color: '#a855f7', name: 'PURPLE' },
  { id: 'pink', color: '#ff69b4', name: 'PINK' },
  { id: 'orange', color: '#ff9500', name: 'ORANGE' },
  { id: 'gold', color: '#ffd700', name: 'GOLD' },
  { id: 'red', color: '#ff4444', name: 'RED' },
  { id: 'white', color: '#ffffff', name: 'WHITE' },
];

// Consistency Timeframe Options
const CONSISTENCY_OPTIONS = [
  { id: '1day', label: '1 DAY', days: 1 },
  { id: '3day', label: '3 DAY', days: 3 },
  { id: '7day', label: '7 DAY', days: 7 },
  { id: '1month', label: '1 MONTH', days: 30 },
  { id: '1year', label: '1 YEAR', days: 365 },
];


export default function HeaderBlock({
  level,
  currentXp,
  maxXp,
  xpBarAnim,
  bankedMinutes,
  screenTimeCap,
  screenTimeBarAnim,
  cardVaultRank,
  loginStreak,
  currentBackground,
  xpGainTrigger,
  completedRoutines,
  totalRoutines,
  onToggleHeaderCalendar,
  showHeaderAndCalendar,
}) {
  const { profile } = useUser();
  const { theme } = useBackground();
  const [showGainPopup, setShowGainPopup] = useState(false);
  const [gainData, setGainData] = useState({ xp: 0, screentime: 0 });
  const [showStats, setShowStats] = useState(false); // Collapsible quick stats
  
  // Settings modal state
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [selectedXPColor, setSelectedXPColor] = useState('cyan');
  const [consistencyTimeframe, setConsistencyTimeframe] = useState('3day');
  
  // Load saved settings on mount
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const savedXPColor = await AsyncStorage.getItem('headerXPColor');
        const savedTimeframe = await AsyncStorage.getItem('headerConsistencyTimeframe');
        if (savedXPColor) setSelectedXPColor(savedXPColor);
        if (savedTimeframe) setConsistencyTimeframe(savedTimeframe);
      } catch (error) {
        console.error('Error loading header settings:', error);
      }
    };
    loadSettings();
  }, []);
  
  // Save XP color setting
  const handleSelectXPColor = async (colorId) => {
    setSelectedXPColor(colorId);
    try {
      await AsyncStorage.setItem('headerXPColor', colorId);
    } catch (error) {
      console.error('Error saving XP color:', error);
    }
  };
  
  // Save consistency timeframe setting
  const handleSelectTimeframe = async (timeframeId) => {
    setConsistencyTimeframe(timeframeId);
    try {
      await AsyncStorage.setItem('headerConsistencyTimeframe', timeframeId);
    } catch (error) {
      console.error('Error saving timeframe:', error);
    }
  };
  
  // Get current timeframe days
  const currentTimeframeDays = CONSISTENCY_OPTIONS.find(o => o.id === consistencyTimeframe)?.days || 3;
  const currentTimeframeLabel = CONSISTENCY_OPTIONS.find(o => o.id === consistencyTimeframe)?.label || '3 DAY';
  
  // Get current XP color
  const currentXPColorObj = XP_COLORS.find(c => c.id === selectedXPColor) || XP_COLORS[0];
  const customXPBarColor = currentXPColorObj.color;
  
  // 3-Day consistency stats (today + prior 2 days)
  const [threeDayStats, setThreeDayStats] = useState({ totalCompleted: 0, totalScheduled: 0 });
  const consistencyPercent = threeDayStats.totalScheduled > 0 
    ? Math.round((threeDayStats.totalCompleted / threeDayStats.totalScheduled) * 100) 
    : 0;
  const consistencyBarAnim = useRef(new Animated.Value(0)).current; // Animated Consistency bar
  
  // Fetch consistency stats based on selected timeframe
  useEffect(() => {
    const fetchConsistencyStats = async () => {
      if (!profile?.id) return;
      
      try {
        // Get today and X days ago based on timeframe
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        const daysAgo = new Date(today);
        daysAgo.setDate(today.getDate() - (currentTimeframeDays - 1)); // Today + (days-1) prior = total days
        daysAgo.setHours(0, 0, 0, 0);
        
        const startDateStr = daysAgo.toISOString().split('T')[0];
        const endDateStr = today.toISOString().split('T')[0];

        // Get all active routines for this user
        const { data: routines, error: routinesError } = await supabase
          .from('routines')
          .select('id, active_days, created_at')
          .eq('user_id', profile.id)
          .eq('is_active', true);

        if (routinesError) throw routinesError;

        if (!routines || routines.length === 0) {
          setThreeDayStats({ totalCompleted: 0, totalScheduled: 0 });
          return;
        }

        const routineIds = routines.map(r => r.id);

        // Get completed instances for the 3-day window
        const { data: completedInstances, error: instancesError } = await supabase
          .from('routine_instances')
          .select('routine_id, date')
          .eq('user_id', profile.id)
          .eq('status', 'completed')
          .in('routine_id', routineIds)
          .gte('date', startDateStr)
          .lte('date', endDateStr);

        if (instancesError) throw instancesError;

        // Count unique completions (one per routine per day)
        const uniqueCompletions = new Set();
        (completedInstances || []).forEach(inst => {
          uniqueCompletions.add(`${inst.routine_id}-${inst.date}`);
        });
        const totalCompleted = uniqueCompletions.size;

        // Calculate total scheduled days for the timeframe window
        let totalScheduled = 0;
        routines.forEach(routine => {
          const createdDate = new Date(routine.created_at);
          createdDate.setHours(0, 0, 0, 0);
          
          const activeDays = routine.active_days || ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
          
          // Count scheduled days from X days ago (or routine creation, whichever is later) to today
          const startDate = createdDate > daysAgo ? createdDate : daysAgo;
          const currentDate = new Date(startDate);
          
          while (currentDate <= today) {
            const dayName = currentDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
            if (activeDays.includes(dayName)) {
              totalScheduled++;
            }
            currentDate.setDate(currentDate.getDate() + 1);
          }
        });

        setThreeDayStats({ totalCompleted, totalScheduled });
      } catch (error) {
        console.error('Error fetching consistency stats:', error);
      }
    };

    fetchConsistencyStats();
  }, [profile?.id, completedRoutines, currentTimeframeDays]); // Re-fetch when timeframe changes
  
  // 🔥 Consistency bar color based on all-time completion rate
  // Green if >=80%, cyan if >=50%, orange if >=25%, red if <25%
  const consistencyColor = consistencyPercent >= 80
    ? '#00ff88' // Bright green if >=80% complete
    : consistencyPercent >= 50
    ? '#00d9ff' // Light blue neon if >=50%
    : consistencyPercent >= 25
    ? '#ffa500' // Orange if >=25%
    : '#ff3333'; // Red if <25%
  
  // Animation values for popup
  const popupOpacity = useRef(new Animated.Value(0)).current;
  const popupScale = useRef(new Animated.Value(0.5)).current;
  const popupY = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    if (xpGainTrigger && (xpGainTrigger.xpGained > 0 || xpGainTrigger.screentimeGained > 0)) {
      setGainData({
        xp: xpGainTrigger.xpGained,
        screentime: xpGainTrigger.screentimeGained,
      });
      setShowGainPopup(true);

      // Reset animation values
      popupOpacity.setValue(0);
      popupScale.setValue(0.5);
      popupY.setValue(20);

      // Animate popup in, hold, then out
      Animated.sequence([
        // Pop in
        Animated.parallel([
          Animated.spring(popupScale, {
            toValue: 1,
            tension: 100,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.timing(popupOpacity, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }),
          Animated.timing(popupY, {
            toValue: 0,
            duration: 300,
            useNativeDriver: true,
          }),
        ]),
        // Hold
        Animated.delay(2000),
        // Fade out
        Animated.parallel([
          Animated.timing(popupOpacity, {
            toValue: 0,
            duration: 400,
            useNativeDriver: true,
          }),
          Animated.timing(popupY, {
            toValue: -20,
            duration: 400,
            useNativeDriver: true,
          }),
        ]),
      ]).start(() => {
        setShowGainPopup(false);
      });
    }
  }, [xpGainTrigger]);

  // Animate Consistency bar when consistencyPercent changes
  useEffect(() => {
    Animated.spring(consistencyBarAnim, {
      toValue: consistencyPercent,
      tension: 40,
      friction: 8,
      useNativeDriver: false,
    }).start();
  }, [consistencyPercent]);

  // 🎨 Dynamic XP bar color - use custom color, or black for pastel theme
  const isPastelTheme = currentBackground?.id === 'pastel';
  const xpBarColor = isPastelTheme ? '#000000' : customXPBarColor;
  const xpBarHighlightColor = isPastelTheme ? '#333333' : customXPBarColor + 'aa';

  return (
    <View style={[styles.pokemonHeaderBlock, { 
      borderColor: currentBackground?.accentColor || '#00fff7',
      backgroundColor: theme.headerBg,
      shadowColor: currentBackground?.accentColor || '#00fff7',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.5,
      shadowRadius: 15,
      elevation: 5,
    }]}> 
      {/* Name and Level Row */}
      <View style={styles.pokemonTopRow}>
        <Text style={[styles.pokemonName, { 
          color: theme.headerTextColor,
          fontWeight: '900',
          letterSpacing: 2,
        }]}> 
          @{profile?.username ? profile.username.toUpperCase() : 'PLAYER'}
        </Text>
        <View style={styles.rightContainer}>
          {/* 🔥 Login Streak Indicator */}
          {loginStreak > 0 && (
            <View style={styles.streakBlock}>
              <FontAwesome5 name="fire" size={14} color="#ff6b35" solid />
              <Text style={[styles.streakValue, { 
                color: '#ff6b35',
              }]}>{loginStreak}</Text>
            </View>
          )}
          
          <View style={styles.levelBlock}>
            <Text style={[styles.levelText, { color: currentBackground?.accentColor || '#00fff7' }]}>LV</Text>
            <Text style={[styles.levelText, { 
              color: currentBackground?.accentColor || '#00fff7',
            }]}>{level}</Text>
          </View>
          
          {/* Hide Header/Calendar Button */}
          {onToggleHeaderCalendar && (
            <TouchableOpacity
              onPress={onToggleHeaderCalendar}
              style={styles.hideButtonContainer}
              activeOpacity={0.7}
            >
              <FontAwesome5 
                name="eye-slash" 
                size={18} 
                color={currentBackground?.accentColor || '#00d9ff'}
                solid
              />
            </TouchableOpacity>
          )}
        </View>
      </View>
      
      {/* Stacked Progress Bars - Consistency and XP - Tap to open settings */}
      <TouchableOpacity 
        style={[styles.pokemonXPContainer, { marginTop: 2 }]}
        onPress={() => setShowSettingsModal(true)}
        activeOpacity={0.8}
      >
        {/* Consistency Bar - Top */}
        <View style={styles.stackedBarContainer}>
          <Text style={[styles.hpLabel, { 
            color: '#00ff88',
            textShadowColor: '#00ff88' + '99',
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: 8,
            fontWeight: '700',
            marginBottom: 2,
          }]}> 
            {currentTimeframeLabel} CONSISTENCY
          </Text>
          <View style={[styles.pokemonXPBarBg, {
            borderColor: 'transparent',
            shadowColor: '#00ff88',
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.2,
            shadowRadius: 10,
          }]}> 
            <View style={[styles.pokemonXPBarInner, styles.tallerBar, { backgroundColor: '#ff3333' }]}>
              <Animated.View
                style={[
                  styles.pokemonXPBarFill,
                  {
                    width: consistencyBarAnim.interpolate({
                      inputRange: [0, 100],
                      outputRange: ['0%', '100%'],
                    }),
                    backgroundColor: '#00ff88',
                    shadowColor: '#00ff88',
                    shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 0.8,
                    shadowRadius: 15,
                  },
                ]}
              >
                <View style={[styles.pokemonXPBarHighlight, { backgroundColor: '#00ff88' + '55' }]} />
              </Animated.View>
              {/* Values inside the bar */}
              <View style={styles.barValuesOverlay}>
                <Text style={[styles.barValueText, { 
                  color: '#00ff88',
                  textShadowColor: '#000',
                }]}> 
                  {consistencyPercent}%
                </Text>
                <Text style={[styles.barValueText, { 
                  color: '#ff3333',
                  textShadowColor: '#000',
                }]}> 
                  {100 - consistencyPercent}%
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* XP Bar - Bottom */}
        <View style={styles.stackedBarContainer}>
          <Text style={[styles.hpLabel, { 
            color: xpBarColor,
            textShadowColor: xpBarHighlightColor + '99',
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: 8,
            fontWeight: '700',
            marginBottom: 2,
          }]}> 
            EXP
          </Text>
          <View style={[styles.pokemonXPBarBg, {
            borderColor: xpBarColor,
            shadowColor: xpBarColor,
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.2,
            shadowRadius: 10,
          }]}> 
            <View style={[styles.pokemonXPBarInner, styles.tallerBar]}>
              <Animated.View
                style={[
                  styles.pokemonXPBarFill,
                  {
                    width: xpBarAnim.interpolate({
                      inputRange: [0, 100],
                      outputRange: ['0%', '100%'],
                    }),
                    backgroundColor: xpBarColor,
                    shadowColor: xpBarColor,
                    shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 0.8,
                    shadowRadius: 15,
                  },
                ]}
              >
                <View style={[styles.pokemonXPBarHighlight, { backgroundColor: xpBarHighlightColor + '55' }]} />
              </Animated.View>
              {/* Values inside the bar */}
              <View style={styles.barValuesOverlay}>
                <Text style={[styles.barValueText, { 
                  color: '#fff',
                  textShadowColor: '#000',
                }]}> 
                  {Math.max(0, currentXp)}/{maxXp}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </TouchableOpacity>

      {/* XP Gain Popup Overlay */}
      {showGainPopup && (
        <Animated.View
          style={[
            styles.gainPopup,
            {
              opacity: popupOpacity,
              transform: [
                { scale: popupScale },
                { translateY: popupY },
              ],
              backgroundColor: '#000',
              borderColor: currentBackground?.accentColor || '#00fff7',
            },
          ]}
        >
          {gainData.xp > 0 && (
            <View style={styles.gainRow}>
              <FontAwesome5 name="plus" size={20} color="#ffffff" solid />
              <Text style={styles.gainText}>
                +{gainData.xp} XP
              </Text>
            </View>
          )}
          {gainData.screentime > 0 && (
            <View style={[styles.gainRow, { marginTop: gainData.xp > 0 ? 8 : 0 }]}>
              <FontAwesome5 name="clock" size={18} color={currentBackground?.accentColor || '#00d9ff'} />
              <Text style={[styles.gainText, { color: currentBackground?.accentColor || '#00d9ff' }]}>
                +{gainData.screentime}m
              </Text>
            </View>
          )}
        </Animated.View>
      )}

      {/* Header Settings Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showSettingsModal}
        onRequestClose={() => setShowSettingsModal(false)}
      >
        <TouchableOpacity 
          style={styles.modalBackdrop} 
          activeOpacity={1} 
          onPress={() => setShowSettingsModal(false)}
        >
          <View style={[styles.settingsModal, { borderColor: currentBackground?.accentColor + '60' }]} onStartShouldSetResponder={() => true}>
            {/* Title Bar */}
            <View style={[styles.settingsTitleBar, { borderBottomColor: currentBackground?.accentColor + '60' }]}>
              <Text style={[styles.settingsTitleText, { color: currentBackground?.accentColor }]}>
                ▸ HEADER SETTINGS ◂
              </Text>
            </View>

            {/* XP Color Section */}
            <View style={styles.settingsSection}>
              <Text style={styles.settingsSectionTitle}>XP BAR COLOR</Text>
              <View style={styles.colorGrid}>
                {XP_COLORS.map((colorOption) => (
                  <TouchableOpacity
                    key={colorOption.id}
                    style={[
                      styles.colorOption,
                      { 
                        backgroundColor: colorOption.color + '20',
                        borderColor: selectedXPColor === colorOption.id ? colorOption.color : 'rgba(255,255,255,0.2)',
                        borderWidth: selectedXPColor === colorOption.id ? 2 : 1,
                      },
                    ]}
                    onPress={() => handleSelectXPColor(colorOption.id)}
                  >
                    <View style={[styles.colorSwatch, { backgroundColor: colorOption.color }]} />
                    <Text style={[styles.colorLabel, { color: colorOption.color }]}>{colorOption.name}</Text>
                    {selectedXPColor === colorOption.id && (
                      <FontAwesome5 name="check" size={10} color={colorOption.color} style={{ marginLeft: 4 }} />
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Consistency Timeframe Section */}
            <View style={styles.settingsSection}>
              <Text style={styles.settingsSectionTitle}>CONSISTENCY METER</Text>
              <View style={styles.timeframeList}>
                {CONSISTENCY_OPTIONS.map((option) => (
                  <TouchableOpacity
                    key={option.id}
                    style={[
                      styles.timeframeOption,
                      { 
                        backgroundColor: consistencyTimeframe === option.id ? '#00ff88' + '15' : 'transparent',
                        borderColor: consistencyTimeframe === option.id ? '#00ff88' : 'rgba(255,255,255,0.2)',
                      },
                    ]}
                    onPress={() => handleSelectTimeframe(option.id)}
                  >
                    <Text style={[styles.selectArrow, { color: consistencyTimeframe === option.id ? '#00ff88' : 'rgba(255,255,255,0.3)' }]}>▶</Text>
                    <Text style={[styles.timeframeLabel, { color: consistencyTimeframe === option.id ? '#00ff88' : 'rgba(255,255,255,0.7)' }]}>
                      {option.label}
                    </Text>
                    {consistencyTimeframe === option.id && (
                      <FontAwesome5 name="check" size={12} color="#00ff88" style={{ marginLeft: 'auto' }} />
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Bottom hint */}
            <View style={styles.settingsBottomBar}>
              <Text style={styles.settingsHintText}>TAP OUTSIDE TO CLOSE</Text>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  streakBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: 'rgba(255, 107, 53, 0.15)',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 53, 0.4)',
  },
  streakValue: {
    fontSize: 14,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 0.4,
  },
  levelBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  levelText: {
    fontSize: 16,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 0.4,
  },
  statBlock: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0,
  },
  statLabel: {
    fontSize: 8,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    opacity: 0.9,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 0.4,
  },
  hideButtonContainer: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  pokemonHeaderBlock: {
    width: '100%',
    marginBottom: 8,
    padding: 8,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 5,
  },
  pokemonTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 0,
  },
  pokemonName: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    opacity: 1,
    textTransform: 'uppercase',
  },
  pokemonLevel: {
    fontSize: 12,
    fontWeight: '600',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  pokemonXPContainer: {
    marginTop: 2,
    gap: 2,
  },
  stackedBarContainer: {
    width: '100%',
  },
  barLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  hpLabel: {
    fontSize: 9,
    fontWeight: '600',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  pokemonXPBarBg: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 10,
    padding: 1.5,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  pokemonXPBarInner: {
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    borderRadius: 8,
    height: 6, // Skinnier bar
    overflow: 'hidden',
  },
  tallerBar: {
    height: 15, // Taller bar to fit text inside
    position: 'relative',
  },
  barValuesOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  barValueText: {
    fontSize: 9,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 0.4,
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  pokemonXPBarFill: {
    height: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 8,
    position: 'relative',
  },
  pokemonXPBarHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4, // Skinnier highlight
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  pokemonXPText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  quickStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    gap: 12,
  },
  quickStatItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  quickStatLabel: {
    fontSize: 8,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  quickStatValue: {
    fontSize: 13,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 0.3,
  },
  quickStatDivider: {
    width: 1,
    height: 35,
  },
  gainPopup: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    transform: [{ translateX: -75 }, { translateY: -40 }],
    width: 150,
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 10,
    zIndex: 1000,
  },
  gainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  gainText: {
    fontSize: 22,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#ffffff',
    letterSpacing: 1,
    textShadowColor: 'rgba(255, 255, 255, 0.8)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  // Settings Modal Styles
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.92)',
  },
  settingsModal: {
    width: IS_TABLET ? 480 : 320,
    backgroundColor: '#050508',
    borderRadius: 4,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
    overflow: 'hidden',
  },
  settingsTitleBar: {
    paddingVertical: IS_TABLET ? 12 : 10,
    paddingHorizontal: IS_TABLET ? 16 : 14,
    borderBottomWidth: 2,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  settingsTitleText: {
    fontSize: IS_TABLET ? 14 : 12,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 2,
    textAlign: 'center',
  },
  settingsSection: {
    paddingVertical: IS_TABLET ? 14 : 12,
    paddingHorizontal: IS_TABLET ? 16 : 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  settingsSectionTitle: {
    fontSize: IS_TABLET ? 11 : 10,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.5,
    color: 'rgba(255,255,255,0.5)',
    marginBottom: IS_TABLET ? 12 : 10,
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: IS_TABLET ? 10 : 8,
  },
  colorOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: IS_TABLET ? 8 : 6,
    paddingHorizontal: IS_TABLET ? 12 : 10,
    borderRadius: 4,
    borderWidth: 1,
    gap: IS_TABLET ? 8 : 6,
  },
  colorSwatch: {
    width: IS_TABLET ? 16 : 14,
    height: IS_TABLET ? 16 : 14,
    borderRadius: IS_TABLET ? 8 : 7,
  },
  colorLabel: {
    fontSize: IS_TABLET ? 10 : 9,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  timeframeList: {
    gap: IS_TABLET ? 6 : 4,
  },
  timeframeOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: IS_TABLET ? 12 : 10,
    paddingHorizontal: IS_TABLET ? 14 : 12,
    borderRadius: 4,
    borderWidth: 1,
  },
  selectArrow: {
    fontSize: IS_TABLET ? 12 : 10,
    marginRight: IS_TABLET ? 10 : 8,
    fontFamily: 'Orbitron_700Bold',
  },
  timeframeLabel: {
    fontSize: IS_TABLET ? 13 : 11,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  settingsBottomBar: {
    paddingVertical: IS_TABLET ? 8 : 6,
    paddingHorizontal: IS_TABLET ? 12 : 10,
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  settingsHintText: {
    fontSize: IS_TABLET ? 8 : 7,
    fontWeight: '600',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.3)',
  },
});