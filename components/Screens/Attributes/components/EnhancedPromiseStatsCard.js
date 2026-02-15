/**
 * EnhancedPromiseStatsCard.js
 * 
 * Comprehensive promise/action statistics with all advanced metrics
 * Mirrors EnhancedRoutineStatsCard but focuses on actions/promises
 */

import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Dimensions, TouchableOpacity, Modal, ScrollView, LayoutAnimation, Platform, UIManager } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../../Superbase/supabaseClient';
import { fonts } from '../../../../utils/fonts';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Enable LayoutAnimation for Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// Using Orbitron font families to match OnboardingScreen
const FONT = {
  TITLE: fonts.orbitronBold,
  BUTTON: fonts.orbitronBold,
  REGULAR: fonts.orbitronRegular,
  BLACK: fonts.orbitronBlack,
  BOLD: fonts.orbitronBold,
};

export default function EnhancedPromiseStatsCard({ 
  userId, 
  currentBackground,
  showAllPromises = true,
}) {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hiddenCategories, setHiddenCategories] = useState([]);
  const [expandedCategories, setExpandedCategories] = useState([]);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const accentColor = currentBackground?.accentColor || '#00d9ff';
  
  // Extract theme from currentBackground with fallback defaults
  const theme = currentBackground?.theme || {
    cardBg: 'rgba(0, 0, 0, 0.6)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    cardShadow: '#000',
    textPrimary: '#ffffff',
    textSecondary: '#888888',
  };

  // Load hidden categories from AsyncStorage
  useEffect(() => {
    const loadHiddenCategories = async () => {
      try {
        const stored = await AsyncStorage.getItem(`hiddenPromiseCategories_${userId}`);
        if (stored) {
          setHiddenCategories(JSON.parse(stored));
        }
      } catch (error) {
        console.error('Error loading hidden categories:', error);
      }
    };
    if (userId) {
      loadHiddenCategories();
    }
  }, [userId]);

  // Save hidden categories to AsyncStorage
  const toggleCategory = async (categoryName) => {
    const newHiddenCategories = hiddenCategories.includes(categoryName)
      ? hiddenCategories.filter(c => c !== categoryName)
      : [...hiddenCategories, categoryName];
    
    setHiddenCategories(newHiddenCategories);
    try {
      await AsyncStorage.setItem(`hiddenPromiseCategories_${userId}`, JSON.stringify(newHiddenCategories));
    } catch (error) {
      console.error('Error saving hidden categories:', error);
    }
  };

  // Toggle expand/collapse for a category to show its side missions
  const toggleExpandCategory = (categoryName) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedCategories(prev => 
      prev.includes(categoryName)
        ? prev.filter(c => c !== categoryName)
        : [...prev, categoryName]
    );
  };

  // Get side missions for a specific category
  const getSideMissionsForCategory = (categoryName) => {
    if (!stats?.actionStats) return [];
    return stats.actionStats.filter(action => action.categoryName === categoryName);
  };

  useEffect(() => {
    if (userId) {
      loadEnhancedPromiseStats();
    }
  }, [userId]);

  const loadEnhancedPromiseStats = async () => {
    try {
      setLoading(true);
      
      // Get ALL actions for this user (both active and completed)
      // Include category fields for category breakdown
      const { data: actions, error: actionsError } = await supabase
        .from('actions')
        .select('id, name, created_at, deadline, location, is_active, is_completed, category_name, category_icon, category_color, activity_type_id')
        .eq('user_id', userId);
      
      if (actionsError) throw actionsError;


      // Get all activity logs for these actions (all completions)
      const actionIds = actions.map(a => a.id);
      
      const { data: logs, error: logsError } = await supabase
        .from('activity_log')
        .select('reference_id, completion_date, completed_at, metadata, activity_type, xp_earned')
        .eq('user_id', userId)
        .in('reference_id', actionIds)
        .not('reference_id', 'is', null)
        .order('completion_date', { ascending: true });
      
      if (logsError) throw logsError;


      // Calculate comprehensive stats
      const calculatedStats = calculateComprehensiveStats(actions, logs || []);
      setStats(calculatedStats);
    } catch (error) {
      console.error('Error loading enhanced promise stats:', error);
    } finally {
      setLoading(false);
    }
  };

  const calculateComprehensiveStats = (actions, logs) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    // Overall metrics
    let totalCompleted = 0;
    let totalTracked = 0;
    let onTimeCount = 0;
    let lateCount = 0;
    let incompleteCount = 0;
    
    // Per-action tracking
    const actionStats = {};
    const locationStats = {};
    
    // Initialize action stats
    actions.forEach(action => {
      actionStats[action.id] = {
        name: action.name,
        deadline: action.deadline,
        location: action.location || 'unknown',
        categoryName: action.category_name || 'Uncategorized',
        categoryIcon: action.category_icon || 'folder',
        categoryColor: action.category_color || '#4d94ff',
        completions: [],
        totalCompleted: 0,
        onTime: 0,
        late: 0,
        incomplete: 0,
      };
      totalTracked++;
    });

    // Process completions from activity_log
    logs.forEach(log => {
      const actionId = log.reference_id;
      if (!actionStats[actionId]) return;
      
      const completion = {
        date: log.completion_date,
        time: log.completed_at,
        metadata: log.metadata,
      };
      
      // Determine if on-time or late based on deadline and completion time
      let isOnTime = false;
      let isLate = false;
      
      const action = actions.find(a => a.id === actionId);
      if (action && action.deadline) {
        const deadline = new Date(action.deadline);
        const completedTime = new Date(log.completed_at || log.completion_date);
        
        if (completedTime <= deadline) {
          isOnTime = true;
          onTimeCount++;
        } else {
          isLate = true;
          lateCount++;
        }
      } else {
        // No deadline, count as on-time if completed
        isOnTime = true;
        onTimeCount++;
      }
      
      actionStats[actionId].completions.push(completion);
      actionStats[actionId].totalCompleted++;
      
      if (isOnTime) {
        actionStats[actionId].onTime++;
      } else if (isLate) {
        actionStats[actionId].late++;
      }
      
      totalCompleted++;
    });

    // Count incomplete (tracked but not completed)
    incompleteCount = totalTracked - totalCompleted;

    // Build location breakdown
    Object.values(actionStats).forEach(action => {
      const location = action.location;
      if (!locationStats[location]) {
        locationStats[location] = { count: 0, completed: 0 };
      }
      locationStats[location].count++;
      locationStats[location].completed += action.totalCompleted;
    });

    // Build category breakdown
    const categoryStats = {};
    Object.values(actionStats).forEach(action => {
      const categoryName = action.categoryName;
      if (!categoryStats[categoryName]) {
        categoryStats[categoryName] = { 
          name: categoryName,
          icon: action.categoryIcon,
          color: action.categoryColor,
          count: 0, 
          completed: 0,
          onTime: 0,
          late: 0,
          incomplete: 0,
        };
      }
      categoryStats[categoryName].count++;
      categoryStats[categoryName].completed += action.totalCompleted;
      categoryStats[categoryName].onTime += action.onTime;
      categoryStats[categoryName].late += action.late;
      // Track incomplete for this category
      if (action.totalCompleted === 0) {
        categoryStats[categoryName].incomplete++;
      }
    });

    // Format category stats
    const categoryBreakdown = Object.values(categoryStats).map(cat => ({
      name: cat.name,
      icon: cat.icon,
      color: cat.color,
      count: cat.count,
      completed: cat.completed,
      onTime: cat.onTime,
      late: cat.late,
      incomplete: cat.incomplete,
      percentage: cat.count > 0 ? Math.round((cat.completed / cat.count) * 100) : 0
    })).sort((a, b) => b.completed - a.completed);

    // Format location stats
    const locationBreakdown = Object.entries(locationStats).map(([location, stats]) => ({
      location: String(location).toUpperCase(),
      count: stats.count,
      completed: stats.completed,
      incompleteCount: stats.count - stats.completed,
      percentage: Math.round((stats.completed / (stats.count || 1)) * 100)
    })).sort((a, b) => b.completed - a.completed);

    // Calculate overall consistency score
    const consistencyScore = totalTracked > 0 
      ? Math.round((totalCompleted / totalTracked) * 100) 
      : 0;
    
    // Calculate percentages - ALL based on totalTracked so they add up to 100%
    const onTimePercentage = totalTracked > 0
      ? Math.round((onTimeCount / totalTracked) * 100)
      : 0;
    
    const latePercentage = totalTracked > 0
      ? Math.round((lateCount / totalTracked) * 100)
      : 0;
    
    const incompletePercentage = totalTracked > 0
      ? Math.round((incompleteCount / totalTracked) * 100)
      : 0;

    // Find most incomplete actions
    const sortedByIncomplete = Object.values(actionStats)
      .filter(a => a.totalCompleted === 0)
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 5);

    return {
      consistencyScore,
      totalCompleted,
      totalTracked,
      onTimeCount,
      lateCount,
      incompleteCount,
      onTimePercentage,
      latePercentage,
      incompletePercentage,
      actionStats: Object.values(actionStats),
      locationBreakdown,
      categoryBreakdown,
      mostIncomplete: sortedByIncomplete,
    };
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={accentColor} />
        <Text style={[styles.loadingText, { color: accentColor }]}>
          Analyzing your promise performance...
        </Text>
      </View>
    );
  }

  if (!stats) {
    return (
      <View style={[styles.noDataContainer, { borderColor: accentColor + '40' }]}>
        <FontAwesome5 name="chart-bar" size={48} color={accentColor + '40'} />
        <Text style={[styles.noDataText, { color: accentColor }]}>
          No promise data available
        </Text>
      </View>
    );
  }

  // Helper to get consistency badge
  const getConsistencyBadge = (score) => {
    if (score >= 90) return { icon: '', color: '#ffffff', label: 'AMAZING' };
    if (score >= 80) return { icon: '', color: '#ffffff', label: 'GREAT' };
    if (score >= 70) return { icon: '', color: '#ffffff', label: 'GOOD' };
    if (score >= 50) return { icon: '', color: '#ffffff', label: 'BUILDING' };
    return { icon: '', color: '#ffffff', label: 'GETTING STARTED' };
  };

  const badge = getConsistencyBadge(stats.consistencyScore);
  
  // Determine color based on score: green if >= 50%, red if < 50%
  const scoreColor = stats.consistencyScore >= 50 ? '#00ff88' : '#ff4757';

  return (
    <View style={styles.container}>
      {/* OVERALL COMPLETION SCORE */}
      <View style={[styles.scoreCard, { 
        borderColor: '#ffffff',
        backgroundColor: theme.cardBg,
      }]}>
        <View style={styles.scoreHeader}>
          <Text style={[styles.scoreLabel, { 
            color: theme.textPrimary,
            textShadowColor: theme.textPrimary,
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: 8,
          }]}>
            PROMISE COMPLETION
          </Text>
          <Text style={[styles.scoreBadge, { 
            color: theme.textPrimary,
            textShadowColor: theme.textPrimary,
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: 8,
          }]}>
            {badge.label}
          </Text>
        </View>
        <View style={styles.scoreContent}>
          <Text style={[styles.scoreValue, { 
            color: scoreColor,
            textShadowColor: scoreColor,
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: 15,
          }]}>
            {stats.consistencyScore}%
          </Text>
        </View>
        <View style={styles.scoreDetails}>
          <Text style={[styles.scoreDetailText, { 
            color: theme.textPrimary,
            textShadowColor: theme.textPrimary,
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: 5,
          }]}>
            {stats.totalCompleted} completed of {stats.totalTracked} objectives
          </Text>
        </View>
      </View>

      {/* ON-TIME VS LATE VS INCOMPLETE */}
      <View style={[styles.comparisonCard, { 
        borderColor: '#ffffff',
        backgroundColor: theme.cardBg,
      }]}>
        <View style={styles.comparisonHeader}>
          <FontAwesome5 name="tasks" size={12} color={theme.textPrimary} />
          <Text style={[styles.comparisonTitle, { 
            color: theme.textPrimary,
            textShadowColor: theme.textPrimary,
            textShadowOffset: { width: 0, height: 0 },
            textShadowRadius: 5,
          }]}>
            ON-TIME VS LATE VS INCOMPLETE
          </Text>
        </View>
        
        {/* Triple-section fill bar */}
        <View style={styles.tripleBarContainer}>
          <View style={styles.tripleBarWrapper}>
            {/* On-Time (green) */}
            <View 
              style={[
                styles.tripleBarSection, 
                { 
                  width: `${stats.onTimePercentage}%`,
                  backgroundColor: '#00ff88',
                  shadowColor: '#00ff88',
                  shadowOpacity: 0.8,
                  shadowRadius: 10,
                }
              ]} 
            />
            {/* Late (yellow) */}
            <View 
              style={[
                styles.tripleBarSection, 
                { 
                  width: `${stats.latePercentage}%`,
                  backgroundColor: '#ffcc00',
                  shadowColor: '#ffcc00',
                  shadowOpacity: 0.8,
                  shadowRadius: 10,
                }
              ]} 
            />
            {/* Incomplete (red) */}
            <View 
              style={[
                styles.tripleBarSection, 
                { 
                  width: `${stats.incompletePercentage}%`,
                  backgroundColor: '#ff4444',
                  shadowColor: '#ff4444',
                  shadowOpacity: 0.8,
                  shadowRadius: 10,
                }
              ]} 
            />
          </View>
        </View>
        
        {/* Labels below the bar */}
        <View style={styles.tripleBarLabels}>
          <View style={styles.tripleBarLabel}>
            <FontAwesome5 name="check-circle" size={10} color="#00ff88" />
            <Text style={[styles.barLabelTextSmall, { color: '#00ff88' }]}>On-Time</Text>
            <Text style={[styles.barPercentage, { 
              color: '#00ff88',
              textShadowColor: '#00ff88',
              textShadowOffset: { width: 0, height: 0 },
              textShadowRadius: 5,
            }]}>
              {stats.onTimeCount}
            </Text>
          </View>
          <View style={styles.tripleBarLabel}>
            <FontAwesome5 name="clock" size={10} color="#ffcc00" />
            <Text style={[styles.barLabelTextSmall, { color: '#ffcc00' }]}>Late</Text>
            <Text style={[styles.barPercentage, { 
              color: '#ffcc00',
              textShadowColor: '#ffcc00',
              textShadowOffset: { width: 0, height: 0 },
              textShadowRadius: 5,
            }]}>
              {stats.lateCount}
            </Text>
          </View>
          <View style={styles.tripleBarLabel}>
            <FontAwesome5 name="times-circle" size={10} color="#ff4444" />
            <Text style={[styles.barLabelTextSmall, { color: '#ff4444' }]}>Incomplete</Text>
            <Text style={[styles.barPercentage, { 
              color: '#ff4444',
              textShadowColor: '#ff4444',
              textShadowOffset: { width: 0, height: 0 },
              textShadowRadius: 5,
            }]}>
              {stats.incompleteCount}
            </Text>
          </View>
        </View>
      </View>

      {/* LOCATION BREAKDOWN - Compact Table Style */}
      {stats.locationBreakdown.length > 0 && (
        <View style={[styles.locationDashboard, { 
          borderColor: '#ffffff',
          backgroundColor: theme.cardBg,
        }]}>
          <View style={styles.locationDashboardHeader}>
            <FontAwesome5 name="map-marker-alt" size={12} color={theme.textPrimary} />
            <Text style={[styles.locationDashboardTitle, { color: theme.textPrimary }]}>
              BY LOCATION
            </Text>
          </View>
          
          {stats.locationBreakdown.map((location, idx) => {
            // Get icon based on location name
            const getLocationIcon = (loc) => {
              const locLower = loc.toLowerCase();
              if (locLower.includes('home')) return 'home';
              if (locLower.includes('work') || locLower.includes('office')) return 'briefcase';
              if (locLower.includes('gym') || locLower.includes('fitness')) return 'dumbbell';
              if (locLower.includes('school') || locLower.includes('class')) return 'graduation-cap';
              if (locLower.includes('outdoor') || locLower.includes('park')) return 'tree';
              if (locLower.includes('car') || locLower.includes('commute')) return 'car';
              if (locLower.includes('coffee') || locLower.includes('cafe')) return 'coffee';
              if (locLower.includes('store') || locLower.includes('shop')) return 'shopping-cart';
              if (locLower.includes('restaurant') || locLower.includes('food')) return 'utensils';
              if (locLower.includes('hospital') || locLower.includes('doctor')) return 'hospital';
              if (locLower.includes('anywhere') || locLower.includes('any')) return 'globe';
              return 'map-pin';
            };

            // Get color based on location
            const getLocationColor = (loc) => {
              const locLower = loc.toLowerCase();
              if (locLower.includes('home')) return '#4CAF50';
              if (locLower.includes('work') || locLower.includes('office')) return '#2196F3';
              if (locLower.includes('gym') || locLower.includes('fitness')) return '#FF5722';
              if (locLower.includes('school') || locLower.includes('class')) return '#9C27B0';
              if (locLower.includes('outdoor') || locLower.includes('park')) return '#8BC34A';
              if (locLower.includes('car') || locLower.includes('commute')) return '#607D8B';
              if (locLower.includes('coffee') || locLower.includes('cafe')) return '#795548';
              return accentColor;
            };

            const locationIcon = getLocationIcon(location.location);
            const locationColor = getLocationColor(location.location);
            const completionRate = location.percentage;
            const statsColor = completionRate >= 50 ? '#00ff88' : '#ff4444';
            
            return (
              <View 
                key={idx} 
                style={[styles.locationRow, { 
                  borderBottomColor: idx === stats.locationBreakdown.length - 1 ? 'transparent' : 'rgba(255,255,255,0.08)',
                }]}
              >
                {/* Left: Icon (black) + Name (white) */}
                <View style={styles.locationRowLeft}>
                  <FontAwesome5 
                    name={locationIcon} 
                    size={12} 
                    color={theme.textPrimary} 
                    style={{ width: 18 }}
                  />
                  <Text 
                    style={[styles.locationRowName, { color: theme.textPrimary }]}
                    numberOfLines={1}
                  >
                    {location.location}
                  </Text>
                </View>

                {/* Center: Progress Bar (purple) */}
                <View style={styles.locationRowProgress}>
                  <View style={styles.locationProgressBg}>
                    <View 
                      style={[styles.locationProgressFill, { 
                        width: `${completionRate}%`,
                        backgroundColor: '#9370DB',
                      }]} 
                    />
                  </View>
                </View>

                {/* Right: Stats (green/red based on %) */}
                <View style={styles.locationRowStats}>
                  <Text style={[styles.locationRowCompleted, { color: statsColor }]}>
                    {location.completed}
                  </Text>
                  <Text style={[styles.locationRowDivider, { color: theme.textSecondary }]}>/</Text>
                  <Text style={[styles.locationRowTotal, { color: theme.textSecondary }]}>
                    {location.count}
                  </Text>
                  <Text style={[styles.locationRowPercent, { color: statsColor }]}>
                    {completionRate}%
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* CATEGORY COMPLETIONS DASHBOARD - Compact Single View */}
      {stats.categoryBreakdown && stats.categoryBreakdown.length > 0 && (
        <View style={[styles.categoryDashboard, { 
          borderColor: '#ffffff',
          backgroundColor: theme.cardBg,
        }]}>
          <View style={styles.categoryDashboardHeader}>
            <View style={styles.categoryHeaderLeft}>
              <FontAwesome5 name="th-large" size={12} color={theme.textPrimary} />
              <Text style={[styles.categoryDashboardTitle, { color: theme.textPrimary }]}>
                BY CATEGORY
              </Text>
            </View>
            <TouchableOpacity 
              onPress={() => setSettingsModalVisible(true)}
              style={styles.settingsButton}
            >
              <FontAwesome5 name="cog" size={14} color={theme.textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Collapsible Category Rows */}
          {stats.categoryBreakdown
            .filter(category => !hiddenCategories.includes(category.name))
            .map((category, idx, filteredArray) => {
            const categoryColor = category.color || accentColor;
            const completionRate = category.percentage;
            const statsColor = completionRate >= 50 ? '#00ff88' : '#ff4444';
            const isExpanded = expandedCategories.includes(category.name);
            const sideMissions = getSideMissionsForCategory(category.name);
            
            return (
              <View key={idx}>
                <TouchableOpacity 
                  activeOpacity={0.7}
                  onPress={() => toggleExpandCategory(category.name)}
                  style={[styles.categoryRow, { 
                    borderBottomColor: (isExpanded || idx === filteredArray.length - 1) ? 'transparent' : 'rgba(255,255,255,0.08)',
                  }]}
                >
                  {/* Left: Chevron + Icon + Name */}
                  <View style={styles.categoryRowLeft}>
                    <FontAwesome5 
                      name={isExpanded ? 'chevron-down' : 'chevron-right'} 
                      size={10} 
                      color={theme.textSecondary} 
                      style={{ width: 14, marginRight: 4 }}
                    />
                    <FontAwesome5 
                      name={category.icon || 'folder'} 
                      size={12} 
                      color={theme.textPrimary} 
                      style={{ width: 18 }}
                    />
                    <Text 
                      style={[styles.categoryRowName, { color: theme.textPrimary }]}
                      numberOfLines={1}
                    >
                      {category.name.toUpperCase()}
                    </Text>
                  </View>

                  {/* Center: Progress Bar (purple) */}
                  <View style={styles.categoryRowProgress}>
                    <View style={styles.categoryProgressBg}>
                      <View 
                        style={[styles.categoryProgressFill, { 
                          width: `${completionRate}%`,
                          backgroundColor: '#9370DB',
                        }]} 
                      />
                    </View>
                  </View>

                  {/* Right: Stats (green/red based on %) */}
                  <View style={styles.categoryRowStats}>
                    <Text style={[styles.categoryRowCompleted, { color: statsColor }]}>
                      {category.completed}
                    </Text>
                    <Text style={[styles.categoryRowDivider, { color: theme.textSecondary }]}>/</Text>
                    <Text style={[styles.categoryRowTotal, { color: theme.textSecondary }]}>
                      {category.count}
                    </Text>
                    <Text style={[styles.categoryRowPercent, { color: statsColor }]}>
                      {completionRate}%
                    </Text>
                  </View>
                </TouchableOpacity>

                {/* Expanded Side Missions List */}
                {isExpanded && sideMissions.length > 0 && (
                  <View style={styles.sideMissionsContainer}>
                    {sideMissions.map((mission, mIdx) => {
                      const isCompleted = mission.totalCompleted > 0;
                      const missionColor = isCompleted ? '#00ff88' : '#ff4444';
                      const statusIcon = isCompleted ? 'check-circle' : 'circle';
                      
                      return (
                        <View 
                          key={mIdx} 
                          style={[styles.sideMissionRow, {
                            borderBottomColor: mIdx === sideMissions.length - 1 ? 'transparent' : 'rgba(255,255,255,0.05)',
                          }]}
                        >
                          <FontAwesome5 
                            name={statusIcon} 
                            size={10} 
                            color={missionColor} 
                            style={{ width: 16, marginRight: 8 }}
                            solid={isCompleted}
                          />
                          <Text 
                            style={[styles.sideMissionName, { color: theme.textPrimary }]}
                            numberOfLines={1}
                          >
                            {mission.name}
                          </Text>
                          <View style={styles.sideMissionStats}>
                            {mission.totalCompleted > 0 && (
                              <Text style={[styles.sideMissionCount, { color: missionColor }]}>
                                {mission.totalCompleted}x
                              </Text>
                            )}
                            <Text style={[styles.sideMissionStatus, { color: missionColor }]}>
                              {isCompleted ? 'DONE' : 'TODO'}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}

                {isExpanded && sideMissions.length === 0 && (
                  <View style={styles.sideMissionsContainer}>
                    <Text style={[styles.noMissionsText, { color: theme.textSecondary }]}>
                      No objectives in this category
                    </Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Category Filter Settings Modal */}
      <Modal
        visible={settingsModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setSettingsModalVisible(false)}
      >
        <TouchableOpacity 
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setSettingsModalVisible(false)}
        >
          <TouchableOpacity 
            activeOpacity={1} 
            onPress={(e) => e.stopPropagation()}
            style={[styles.modalContent, { backgroundColor: theme.cardBg }]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
                FILTER CATEGORIES
              </Text>
              <TouchableOpacity onPress={() => setSettingsModalVisible(false)}>
                <FontAwesome5 name="times" size={18} color={theme.textPrimary} />
              </TouchableOpacity>
            </View>
            
            <ScrollView style={styles.modalScrollView} showsVerticalScrollIndicator={false}>
              {stats.categoryBreakdown && stats.categoryBreakdown.map((category, idx) => {
                const isHidden = hiddenCategories.includes(category.name);
                return (
                  <TouchableOpacity
                    key={idx}
                    style={styles.categoryToggleRow}
                    onPress={() => toggleCategory(category.name)}
                  >
                    <View style={styles.categoryToggleLeft}>
                      <FontAwesome5 
                        name={category.icon || 'folder'} 
                        size={14} 
                        color={isHidden ? theme.textSecondary : theme.textPrimary} 
                      />
                      <Text style={[
                        styles.categoryToggleName, 
                        { 
                          color: isHidden ? theme.textSecondary : theme.textPrimary,
                          textDecorationLine: isHidden ? 'line-through' : 'none',
                        }
                      ]}>
                        {category.name.toUpperCase()}
                      </Text>
                    </View>
                    <FontAwesome5 
                      name={isHidden ? 'eye-slash' : 'eye'} 
                      size={14} 
                      color={isHidden ? '#ff4444' : '#00ff88'} 
                    />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            
            <TouchableOpacity 
              style={styles.modalCloseButton}
              onPress={() => setSettingsModalVisible(false)}
            >
              <Text style={styles.modalCloseButtonText}>DONE</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  loadingContainer: {
    padding: 40,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  noDataContainer: {
    padding: 40,
    alignItems: 'center',
    borderWidth: 2,
    borderRadius: 16,
    borderStyle: 'dashed',
    gap: 12,
  },
  noDataText: {
    fontSize: 16,
    fontFamily: FONT.BOLD,
  },
  
  // Consistency Score - Redesigned to match onboarding bubble style
  scoreCard: {
    backgroundColor: 'rgba(26, 26, 26, 0.85)',
    borderRadius: 15,
    borderWidth: 2,
    padding: 28,
    alignItems: 'center',
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
  },
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  scoreLabel: {
    fontSize: 11,
    fontFamily: FONT.BOLD,
    letterSpacing: 1.5,
  },
  scoreBadge: {
    fontSize: 12,
    fontFamily: FONT.BLACK,
    letterSpacing: 1,
  },
  scoreContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    marginBottom: 16,
  },
  scoreIcon: {
    fontSize: 56,
  },
  scoreValue: {
    fontSize: 64,
    fontFamily: FONT.BLACK,
    letterSpacing: -2,
  },
  scoreDetails: {
    marginTop: 8,
  },
  scoreDetailText: {
    fontSize: 13,
    fontFamily: FONT.REGULAR,
    textAlign: 'center',
    letterSpacing: 0.5,
  },

  // Comparison Card
  comparisonCard: {
    backgroundColor: 'rgba(26, 26, 26, 0.85)',
    borderRadius: 15,
    borderWidth: 2,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
  },
  comparisonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  comparisonTitle: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginLeft: 8,
  },
  tripleBarContainer: {
    marginBottom: 16,
  },
  tripleBarWrapper: {
    height: 24,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderRadius: 12,
    overflow: 'hidden',
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  tripleBarSection: {
    height: '100%',
    shadowOffset: { width: 0, height: 0 },
  },
  tripleBarLabels: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  tripleBarLabel: {
    alignItems: 'center',
    flex: 1,
  },
  barLabelTextSmall: {
    fontSize: 10,
    fontFamily: FONT.REGULAR,
    marginTop: 4,
    marginBottom: 4,
    letterSpacing: 0.3,
  },
  barPercentage: {
    fontSize: 13,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },

  // Location Dashboard Styles - Compact Table Style
  locationDashboard: {
    backgroundColor: 'rgba(26, 26, 26, 0.85)',
    borderRadius: 15,
    borderWidth: 2,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
  },
  locationDashboardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  locationDashboardTitle: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginLeft: 8,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingLeft: 10,
    borderBottomWidth: 1,
  },
  locationRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 100,
  },
  locationRowName: {
    fontSize: 11,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
    marginLeft: 6,
  },
  locationRowProgress: {
    flex: 1.2,
    paddingHorizontal: 10,
  },
  locationProgressBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  locationProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
  locationRowStats: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 80,
    justifyContent: 'flex-end',
  },
  locationRowCompleted: {
    fontSize: 13,
    fontFamily: FONT.BOLD,
  },
  locationRowDivider: {
    fontSize: 11,
    marginHorizontal: 2,
  },
  locationRowTotal: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
  },
  locationRowPercent: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    marginLeft: 8,
    minWidth: 36,
    textAlign: 'right',
  },

  // Category Dashboard Styles - Compact Single View
  categoryDashboard: {
    backgroundColor: 'rgba(26, 26, 26, 0.85)',
    borderRadius: 15,
    borderWidth: 2,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
  },
  categoryDashboardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  categoryHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  settingsButton: {
    padding: 6,
  },
  categoryDashboardTitle: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginLeft: 8,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingLeft: 10,
    borderBottomWidth: 1,
  },
  categoryRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 100,
  },
  categoryRowName: {
    fontSize: 11,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
    marginLeft: 6,
  },
  categoryRowProgress: {
    flex: 1.2,
    paddingHorizontal: 10,
  },
  categoryProgressBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.1)',
    overflow: 'hidden',
  },
  categoryProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
  categoryRowStats: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 80,
    justifyContent: 'flex-end',
  },
  categoryRowCompleted: {
    fontSize: 13,
    fontFamily: FONT.BOLD,
  },
  categoryRowDivider: {
    fontSize: 11,
    marginHorizontal: 2,
  },
  categoryRowTotal: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
  },
  categoryRowPercent: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    marginLeft: 8,
    minWidth: 36,
    textAlign: 'right',
  },

  // Side Missions (expanded under category)
  sideMissionsContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderLeftWidth: 2,
    borderLeftColor: 'rgba(147, 112, 219, 0.4)',
    marginLeft: 24,
    marginRight: 8,
    marginBottom: 8,
    borderRadius: 0,
    paddingLeft: 12,
    paddingVertical: 4,
  },
  sideMissionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  sideMissionName: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    letterSpacing: 0.3,
    flex: 1,
  },
  sideMissionStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sideMissionCount: {
    fontSize: 11,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.3,
  },
  sideMissionStatus: {
    fontSize: 9,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    minWidth: 32,
    textAlign: 'right',
  },
  noMissionsText: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    fontStyle: 'italic',
    paddingVertical: 8,
  },
  
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    width: SCREEN_WIDTH * 0.85,
    maxHeight: '70%',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#ffffff',
    padding: 20,
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  modalTitle: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  modalScrollView: {
    maxHeight: 300,
  },
  categoryToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  categoryToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  categoryToggleName: {
    fontSize: 13,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  modalCloseButton: {
    marginTop: 16,
    backgroundColor: '#00ff88',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  modalCloseButtonText: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    color: '#000000',
    letterSpacing: 1,
  },
});
