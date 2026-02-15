/**
 * ScreenTimeAnalyticsView.js
 * 
 * Displays screen time analytics including:
 * - Current block window timer (live)
 * - All-time totals (blocked time, unblocked time)
 * - Average block window duration
 * - Top 10 longest block windows (leaderboard)
 * - Focus % visualization (overall blocked time / total tracked time)
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Dimensions, TouchableOpacity, Animated } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { FontAwesome5 } from '@expo/vector-icons';
import { supabase } from '../../Superbase/supabaseClient';
import { fonts } from '../../../utils/fonts';
import { useScreenTime } from '../ScreenTime/ScreenTimeContext';
import * as Haptics from '../../../utils/haptics';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const FONT = {
  TITLE: fonts.orbitronBold,
  BUTTON: fonts.orbitronBold,
  REGULAR: fonts.orbitronRegular,
  BLACK: fonts.orbitronBlack,
  BOLD: fonts.orbitronBold,
};

// Helper to create color variations from neon color
const hexToRgba = (hex, alpha) => {
  if (!hex) return `rgba(0, 255, 255, ${alpha})`;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export default function ScreenTimeAnalyticsView({ userId, currentBackground, neonColor }) {
  const [isLoading, setIsLoading] = useState(true);
  const [stats, setStats] = useState({
    totalBlockedSeconds: 0,
    totalUnblockedSeconds: 0,
    avgBlockWindow: 0,
    topBlockWindows: [],
    // Past 3 days stats
    past3DaysBlockedSeconds: 0,
    past3DaysUnblockedSeconds: 0,
  });
  
  // Collapsible section states (default collapsed)
  const [topBlocksExpanded, setTopBlocksExpanded] = useState(false);
  const [allTimeTotalsExpanded, setAllTimeTotalsExpanded] = useState(false);
  const [blockWindowStatsExpanded, setBlockWindowStatsExpanded] = useState(false);
  const [focusPercentExpanded, setFocusPercentExpanded] = useState(false);

  // Pulsating animation for current timer in leaderboard
  const pulseAnim = useRef(new Animated.Value(0)).current;

  // ✅ Get current block window from context (live timer)
  const { currentBlockWindowSeconds, isBlockingActive, isSessionActive, blockingPaused } = useScreenTime();
  
  // Determine if blocking is actively counting
  const isCurrentlyBlocking = isBlockingActive && !isSessionActive && !blockingPaused;

  // Get theme from currentBackground for consistent styling
  const theme = currentBackground?.theme || {
    cardBg: 'rgba(0, 0, 0, 0.6)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    cardShadow: '#000',
    textPrimary: '#ffffff',
    textSecondary: '#888888',
  };

  // Start pulsating animation when blocking is active
  useEffect(() => {
    if (isCurrentlyBlocking) {
      const pulse = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: false,
          }),
          Animated.timing(pulseAnim, {
            toValue: 0,
            duration: 1000,
            useNativeDriver: false,
          }),
        ])
      );
      pulse.start();
      return () => pulse.stop();
    } else {
      pulseAnim.setValue(0);
    }
  }, [isCurrentlyBlocking]);

  useEffect(() => {
    if (userId) {
      loadScreenTimeStats();
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      if (userId) {
        loadScreenTimeStats();
      }
      // Collapse all sections when navigating away
      return () => {
        setTopBlocksExpanded(false);
        setAllTimeTotalsExpanded(false);
        setBlockWindowStatsExpanded(false);
        setFocusPercentExpanded(false);
      };
    }, [userId])
  );

  const loadScreenTimeStats = async () => {
    setIsLoading(true);
    console.log('📊 [ScreenTimeAnalytics] Loading stats for userId:', userId ? `${userId.substring(0, 8)}...` : 'null');
    
    try {
      // Calculate date 3 days ago for filtering
      const threeDaysAgo = new Date();
      threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
      threeDaysAgo.setHours(0, 0, 0, 0);
      const threeDaysAgoStr = threeDaysAgo.toISOString().split('T')[0];

      // Get all daily screen time records for the user
      const { data: dailyData, error: dailyError } = await supabase
        .from('daily_screen_time')
        .select('blocked_seconds, unblocked_seconds, date')
        .eq('user_id', userId);

      if (dailyError) {
        console.error('❌ [ScreenTimeAnalytics] Error fetching daily_screen_time:', dailyError);
        throw dailyError;
      }
      
      console.log('📊 [ScreenTimeAnalytics] daily_screen_time records:', dailyData?.length || 0);

      // Calculate totals from daily_screen_time
      let totalBlockedSeconds = 0;
      let totalUnblockedSeconds = 0;
      let past3DaysBlockedSeconds = 0;
      let past3DaysUnblockedSeconds = 0;

      (dailyData || []).forEach(day => {
        totalBlockedSeconds += day.blocked_seconds || 0;
        totalUnblockedSeconds += day.unblocked_seconds || 0;
        
        // Check if this day is within past 3 days
        if (day.date && day.date >= threeDaysAgoStr) {
          past3DaysBlockedSeconds += day.blocked_seconds || 0;
          past3DaysUnblockedSeconds += day.unblocked_seconds || 0;
        }
      });
      
      console.log('📊 [ScreenTimeAnalytics] Totals - Blocked:', totalBlockedSeconds, 'Unblocked:', totalUnblockedSeconds);

      // Get screen time sessions to calculate block windows
      console.log('📊 [ScreenTimeAnalytics] Fetching screen_time_sessions...');
      const { data: sessionsData, error: sessionsError } = await supabase
        .from('screen_time_sessions')
        .select('*')
        .eq('user_id', userId)
        .not('blocked_seconds_before', 'is', null)
        .gt('blocked_seconds_before', 0)
        .order('blocked_seconds_before', { ascending: false });

      if (sessionsError) {
        console.error('❌ [ScreenTimeAnalytics] Error fetching screen_time_sessions:', sessionsError);
      }
      
      console.log('📊 [ScreenTimeAnalytics] screen_time_sessions records with blocked_seconds_before > 0:', sessionsData?.length || 0);
      if (sessionsData && sessionsData.length > 0) {
        console.log('📊 [ScreenTimeAnalytics] Sample sessions:', sessionsData.slice(0, 3).map(s => ({
          id: s.id?.substring(0, 8),
          blocked_seconds_before: s.blocked_seconds_before,
          started_at: s.started_at,
          planned_duration_minutes: s.planned_duration_minutes,
        })));
      }

      let topBlockWindows = [];
      let avgBlockWindow = 0;

      if (!sessionsError && sessionsData && sessionsData.length > 0) {
        // Get top 10 longest block windows with time ranges
        topBlockWindows = sessionsData.slice(0, 10).map((session, index) => {
          const endTime = session.started_at ? new Date(session.started_at) : null;
          const startTime = endTime && session.blocked_seconds_before 
            ? new Date(endTime.getTime() - (session.blocked_seconds_before * 1000))
            : null;
          
          const formatTimeOfDay = (date) => {
            if (!date) return '';
            return date.toLocaleTimeString('en-US', { 
              hour: 'numeric', 
              minute: '2-digit',
              hour12: true 
            });
          };

          return {
            rank: index + 1,
            seconds: session.blocked_seconds_before,
            date: endTime ? endTime.toLocaleDateString() : 'N/A',
            timeRange: startTime && endTime 
              ? `${formatTimeOfDay(startTime)} - ${formatTimeOfDay(endTime)}`
              : '',
          };
        });

        // Calculate average block window
        const totalBlockWindowSeconds = sessionsData.reduce((sum, s) => sum + (s.blocked_seconds_before || 0), 0);
        avgBlockWindow = sessionsData.length > 0 
          ? Math.floor(totalBlockWindowSeconds / sessionsData.length)
          : 0;
      }

      setStats({
        totalBlockedSeconds,
        totalUnblockedSeconds,
        avgBlockWindow,
        topBlockWindows,
        past3DaysBlockedSeconds,
        past3DaysUnblockedSeconds,
      });

    } catch (error) {
      console.error('[ScreenTimeAnalytics] Error loading stats:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (totalSeconds) => {
    if (!totalSeconds || totalSeconds === 0) return '0m';
    
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    } else {
      return `${seconds}s`;
    }
  };

  const formatTimeDetailed = (totalSeconds) => {
    if (!totalSeconds || totalSeconds === 0) return '0h 0m 0s';
    
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return `${hours}h ${minutes}m ${seconds}s`;
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={neonColor} />
        <Text style={[styles.loadingText, { color: neonColor }]}>
          LOADING SCREEN TIME DATA...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Current Block Window Timer */}
      <View style={[styles.card, { borderColor: neonColor, backgroundColor: theme.cardBg }]}>
        <View style={styles.cardTitleRow}>
          <FontAwesome5 
            name={isCurrentlyBlocking ? "stopwatch" : "pause-circle"} 
            size={14} 
            color={isCurrentlyBlocking ? neonColor : theme.textSecondary} 
            style={{ marginRight: 8 }} 
          />
          <Text style={[styles.cardTitle, { color: isCurrentlyBlocking ? neonColor : theme.textSecondary }]}>
            CURRENT BLOCK WINDOW
          </Text>
        </View>

        <View style={styles.currentTimerContainer}>
          <View style={[styles.currentTimerIconContainer, { backgroundColor: hexToRgba(neonColor, isCurrentlyBlocking ? 0.15 : 0.05) }]}>
            <FontAwesome5 
              name="shield-alt" 
              size={32} 
              color={isCurrentlyBlocking ? neonColor : theme.textSecondary} 
            />
          </View>
          <View style={styles.currentTimerInfo}>
            <Text style={[styles.currentTimerLabel, { color: theme.textSecondary }]}>
              {isCurrentlyBlocking ? 'BLOCKING FOR' : 'NOT BLOCKING'}
            </Text>
            <Text style={[
              styles.currentTimerValue, 
              { color: isCurrentlyBlocking ? neonColor : theme.textSecondary }
            ]}>
              {formatTimeDetailed(currentBlockWindowSeconds)}
            </Text>
            <Text style={[styles.currentTimerDescription, { color: theme.textSecondary }]}>
              {isCurrentlyBlocking 
                ? 'Keep going! This could be your new record.' 
                : isSessionActive 
                  ? 'Paused during active session'
                  : 'Enable blocking to start a new window'}
            </Text>
          </View>
        </View>
      </View>

      {/* Top 10 Longest Block Windows - with live current timer integrated */}
      {(() => {
        // Calculate where the current timer would rank
        const currentTimerEntry = isCurrentlyBlocking ? {
          rank: 0, // Will be calculated
          seconds: currentBlockWindowSeconds,
          date: 'NOW',
          timeRange: 'LIVE',
          isCurrent: true,
        } : null;

        // Merge current timer with historical data and sort
        let mergedLeaderboard = [...stats.topBlockWindows];
        
        if (currentTimerEntry && currentBlockWindowSeconds > 0) {
          // Find where current timer would rank
          let insertIndex = mergedLeaderboard.findIndex(item => currentBlockWindowSeconds > item.seconds);
          if (insertIndex === -1) {
            insertIndex = mergedLeaderboard.length; // Add at end if smaller than all
          }
          
          // Only show if it would be in top 10
          if (insertIndex < 10) {
            mergedLeaderboard.splice(insertIndex, 0, currentTimerEntry);
            // Keep only top 10
            mergedLeaderboard = mergedLeaderboard.slice(0, 10);
          }
        }

        // Re-assign ranks
        mergedLeaderboard = mergedLeaderboard.map((item, idx) => ({
          ...item,
          rank: idx + 1,
        }));

        // Animated styles for pulsating effect
        const animatedShadowOpacity = pulseAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [0.3, 0.9],
        });
        const animatedShadowRadius = pulseAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [8, 20],
        });
        const animatedBorderWidth = pulseAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [2, 3],
        });

        return (
          <View style={[styles.card, { borderColor: neonColor, backgroundColor: theme.cardBg }]}>
            <TouchableOpacity 
              style={styles.cardTitleRow}
              onPress={() => {
                Haptics.selectionAsync();
                setTopBlocksExpanded(!topBlocksExpanded);
              }}
              activeOpacity={0.7}
            >
              <FontAwesome5 name="trophy" size={14} color={neonColor} style={{ marginRight: 8 }} />
              <Text style={[styles.cardTitle, { color: neonColor, flex: 1 }]}>
                TOP 10 LONGEST BLOCKS
              </Text>
              <FontAwesome5 
                name={topBlocksExpanded ? "chevron-up" : "chevron-down"} 
                size={14} 
                color={neonColor} 
              />
            </TouchableOpacity>

            {topBlocksExpanded && (mergedLeaderboard.length > 0 ? (
              <View style={styles.leaderboardContainer}>
                {mergedLeaderboard.map((item, index) => {
                  if (item.isCurrent) {
                    // Render pulsating current timer row
                    return (
                      <Animated.View 
                        key="current-timer"
                        style={[
                          styles.leaderboardRow,
                          styles.currentTimerRow,
                          {
                            backgroundColor: hexToRgba(neonColor, 0.15),
                            borderColor: neonColor,
                            borderWidth: animatedBorderWidth,
                            borderRadius: 12,
                            marginVertical: 4,
                            shadowColor: neonColor,
                            shadowOffset: { width: 0, height: 0 },
                            shadowOpacity: animatedShadowOpacity,
                            shadowRadius: animatedShadowRadius,
                          },
                          index === mergedLeaderboard.length - 1 && { borderBottomWidth: animatedBorderWidth }
                        ]}
                      >
                        <View style={styles.leaderboardLeft}>
                          <View style={[
                            styles.rankBadge, 
                            { 
                              backgroundColor: hexToRgba(neonColor, 0.4),
                              borderColor: neonColor,
                              borderWidth: 2,
                            }
                          ]}>
                            <Text style={[
                              styles.rankText, 
                              { color: neonColor, fontFamily: FONT.BLACK }
                            ]}>
                              {item.rank}
                            </Text>
                          </View>
                          <View style={styles.dateTimeContainer}>
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                              <FontAwesome5 name="bolt" size={10} color={neonColor} style={{ marginRight: 4 }} />
                              <Text style={[styles.dateText, { color: neonColor, fontFamily: FONT.BOLD }]}>
                                CURRENT SESSION
                              </Text>
                            </View>
                            <Text style={[styles.timeRangeText, { color: neonColor }]}>
                              {item.rank === 1 ? '🔥 NEW RECORD!' : `Beat #${item.rank - 1} to rank up!`}
                            </Text>
                          </View>
                        </View>
                        <Text style={[
                          styles.durationText, 
                          { 
                            color: neonColor, 
                            fontFamily: FONT.BLACK,
                            fontSize: 18,
                            textShadowColor: neonColor,
                            textShadowOffset: { width: 0, height: 0 },
                            textShadowRadius: 10,
                          }
                        ]}>
                          {formatTime(item.seconds)}
                        </Text>
                      </Animated.View>
                    );
                  }
                  
                  // Render normal historical row
                  return (
                    <View 
                      key={index} 
                      style={[
                        styles.leaderboardRow,
                        index === mergedLeaderboard.length - 1 && { borderBottomWidth: 0 }
                      ]}
                    >
                      <View style={styles.leaderboardLeft}>
                        <View style={[
                          styles.rankBadge, 
                          { 
                            backgroundColor: item.rank <= 3 ? hexToRgba(neonColor, 0.2) : theme.cardBg,
                            borderColor: item.rank <= 3 ? neonColor : theme.textSecondary
                          }
                        ]}>
                          <Text style={[
                            styles.rankText, 
                            { color: item.rank <= 3 ? neonColor : theme.textSecondary }
                          ]}>
                            {item.rank}
                          </Text>
                        </View>
                        <View style={styles.dateTimeContainer}>
                          <Text style={[styles.dateText, { color: theme.textPrimary }]}>{item.date}</Text>
                          {item.timeRange ? (
                            <Text style={[styles.timeRangeText, { color: theme.textSecondary }]}>{item.timeRange}</Text>
                          ) : null}
                        </View>
                      </View>
                      <Text style={[
                        styles.durationText, 
                        { color: item.rank <= 3 ? neonColor : theme.textPrimary }
                      ]}>
                        {formatTime(item.seconds)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyState}>
                <FontAwesome5 name="shield-alt" size={24} color={theme.textSecondary} />
                <Text style={[styles.emptyStateText, { color: theme.textSecondary }]}>
                  {isCurrentlyBlocking 
                    ? 'Keep blocking to set your first record!'
                    : 'No block sessions recorded yet'}
                </Text>
              </View>
            ))}
          </View>
        );
      })()}

      {/* All-Time Totals Card */}
      <View style={[styles.card, { borderColor: neonColor, backgroundColor: theme.cardBg }]}>
        <TouchableOpacity 
          style={styles.cardTitleRow}
          onPress={() => {
            Haptics.selectionAsync();
            setAllTimeTotalsExpanded(!allTimeTotalsExpanded);
          }}
          activeOpacity={0.7}
        >
          <FontAwesome5 name="clock" size={14} color={neonColor} style={{ marginRight: 8 }} />
          <Text style={[styles.cardTitle, { color: neonColor, flex: 1 }]}>
            ALL-TIME TOTALS
          </Text>
          <FontAwesome5 
            name={allTimeTotalsExpanded ? "chevron-up" : "chevron-down"} 
            size={14} 
            color={neonColor} 
          />
        </TouchableOpacity>

        {allTimeTotalsExpanded && (
          <View style={styles.totalStatsContainer}>
            <View style={styles.totalStatRow}>
              <View style={[styles.totalStatIcon, { backgroundColor: hexToRgba(neonColor, 0.15) }]}>
                <FontAwesome5 name="shield-alt" size={18} color={neonColor} />
              </View>
              <View style={styles.totalStatInfo}>
                <Text style={[styles.totalStatLabel, { color: theme.textSecondary }]}>TOTAL BLOCKED TIME</Text>
                <Text style={[styles.totalStatValue, { color: neonColor }]}>
                  {formatTimeDetailed(stats.totalBlockedSeconds)}
                </Text>
              </View>
            </View>

            <View style={[styles.totalStatRow, { borderBottomWidth: 0 }]}>
              <View style={[styles.totalStatIcon, { backgroundColor: theme.cardBg }]}>
                <FontAwesome5 name="mobile-alt" size={18} color={theme.textSecondary} />
              </View>
              <View style={styles.totalStatInfo}>
                <Text style={[styles.totalStatLabel, { color: theme.textSecondary }]}>TOTAL UNBLOCKED TIME</Text>
                <Text style={[styles.totalStatValue, { color: theme.textPrimary }]}>
                  {formatTimeDetailed(stats.totalUnblockedSeconds)}
                </Text>
              </View>
            </View>
          </View>
        )}
      </View>

      {/* Average Block Window Card */}
      <View style={[styles.card, { borderColor: neonColor, backgroundColor: theme.cardBg }]}>
        <TouchableOpacity 
          style={styles.cardTitleRow}
          onPress={() => {
            Haptics.selectionAsync();
            setBlockWindowStatsExpanded(!blockWindowStatsExpanded);
          }}
          activeOpacity={0.7}
        >
          <FontAwesome5 name="hourglass-half" size={14} color={neonColor} style={{ marginRight: 8 }} />
          <Text style={[styles.cardTitle, { color: neonColor, flex: 1 }]}>
            BLOCK WINDOW STATS
          </Text>
          <FontAwesome5 
            name={blockWindowStatsExpanded ? "chevron-up" : "chevron-down"} 
            size={14} 
            color={neonColor} 
          />
        </TouchableOpacity>

        {blockWindowStatsExpanded && (
          <View style={styles.avgBlockContainer}>
            <View style={[styles.avgBlockIconContainer, { backgroundColor: hexToRgba(neonColor, 0.15) }]}>
              <FontAwesome5 name="clock" size={28} color={neonColor} />
            </View>
            <View style={styles.avgBlockInfo}>
              <Text style={[styles.avgBlockLabel, { color: theme.textSecondary }]}>AVERAGE BLOCK WINDOW</Text>
              <Text style={[styles.avgBlockValue, { color: neonColor }]}>
                {formatTime(stats.avgBlockWindow)}
              </Text>
              <Text style={[styles.avgBlockDescription, { color: theme.textSecondary }]}>
                Your typical focus session length
              </Text>
            </View>
          </View>
        )}
      </View>

      {/* Focus Percentage Card */}
      <View style={[styles.card, { borderColor: neonColor, backgroundColor: theme.cardBg }]}>
        <TouchableOpacity 
          style={styles.cardTitleRow}
          onPress={() => {
            Haptics.selectionAsync();
            setFocusPercentExpanded(!focusPercentExpanded);
          }}
          activeOpacity={0.7}
        >
          <FontAwesome5 name="chart-pie" size={14} color={neonColor} style={{ marginRight: 8 }} />
          <Text style={[styles.cardTitle, { color: neonColor, flex: 1 }]}>
            FOCUS %
          </Text>
          <FontAwesome5 
            name={focusPercentExpanded ? "chevron-up" : "chevron-down"} 
            size={14} 
            color={neonColor} 
          />
        </TouchableOpacity>

        {/* Focus Scores */}
        {focusPercentExpanded && (
          <View style={[styles.focusScoreContainer, { borderColor: hexToRgba(neonColor, 0.3) }]}>
            {/* Overall Focus */}
            <View style={styles.focusBarSection}>
              <Text style={[styles.focusBarLabel, { color: theme.textPrimary }]}>
                OVERALL
              </Text>
              <View style={styles.focusBarRow}>
                <View style={styles.focusBarContainer}>
                  <View 
                    style={[
                      styles.focusBarFill, 
                      { 
                        width: `${Math.min(100, (stats.totalBlockedSeconds / (stats.totalBlockedSeconds + stats.totalUnblockedSeconds || 1)) * 100)}%`,
                        backgroundColor: neonColor,
                        shadowColor: neonColor,
                        shadowOffset: { width: 0, height: 0 },
                        shadowOpacity: 0.6,
                        shadowRadius: 4,
                      }
                    ]} 
                  />
                </View>
                <Text style={[styles.focusBarPercentage, { color: neonColor }]}>
                  {Math.round((stats.totalBlockedSeconds / (stats.totalBlockedSeconds + stats.totalUnblockedSeconds || 1)) * 100)}%
                </Text>
              </View>
            </View>

            {/* Past 3 Days Focus */}
            <View style={[styles.focusBarSection, { marginTop: 16 }]}>
              <Text style={[styles.focusBarLabel, { color: theme.textPrimary }]}>
                PAST 3 DAYS
              </Text>
              <View style={styles.focusBarRow}>
                <View style={styles.focusBarContainer}>
                  <View 
                    style={[
                      styles.focusBarFill, 
                      { 
                        width: `${Math.min(100, (stats.past3DaysBlockedSeconds / (stats.past3DaysBlockedSeconds + stats.past3DaysUnblockedSeconds || 1)) * 100)}%`,
                        backgroundColor: '#00ff88',
                        shadowColor: '#00ff88',
                        shadowOffset: { width: 0, height: 0 },
                        shadowOpacity: 0.6,
                        shadowRadius: 4,
                      }
                    ]} 
                  />
                </View>
                <Text style={[styles.focusBarPercentage, { color: '#00ff88' }]}>
                  {Math.round((stats.past3DaysBlockedSeconds / (stats.past3DaysBlockedSeconds + stats.past3DaysUnblockedSeconds || 1)) * 100)}%
                </Text>
              </View>
            </View>

            <Text style={[styles.focusDescription, { color: theme.textSecondary, marginTop: 12 }]}>
              Blocked time / Total tracked time
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  card: {
    backgroundColor: 'rgba(26, 26, 26, 0.85)',
    borderRadius: 15,
    padding: 16,
    marginBottom: 0,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
    paddingBottom: 8,
    gap: 8,
  },
  cardTitle: {
    fontSize: 11,
    fontFamily: FONT.BLACK,
    letterSpacing: 1.5,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 8,
  },
  statBox: {
    alignItems: 'center',
    flex: 1,
  },
  statIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  statValue: {
    fontSize: 28,
    fontFamily: FONT.BLACK,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.6)',
    letterSpacing: 1,
  },
  statDivider: {
    width: 1,
    height: '80%',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  totalStatsContainer: {
    gap: 8,
  },
  totalStatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  totalStatIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  totalStatInfo: {
    flex: 1,
  },
  totalStatLabel: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.6)',
    letterSpacing: 1,
    marginBottom: 4,
  },
  totalStatValue: {
    fontSize: 20,
    fontFamily: FONT.BOLD,
  },
  focusScoreContainer: {
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  focusScoreLabel: {
    fontSize: 12,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    marginBottom: 12,
    textAlign: 'center',
  },
  focusBarSection: {
    width: '100%',
  },
  focusBarLabel: {
    fontSize: 11,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    marginBottom: 8,
  },
  focusBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  focusBarContainer: {
    flex: 1,
    height: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 7,
    overflow: 'hidden',
  },
  focusBarFill: {
    height: '100%',
    borderRadius: 7,
  },
  focusBarPercentage: {
    fontSize: 16,
    fontFamily: FONT.BOLD,
    minWidth: 50,
    textAlign: 'right',
  },
  focusScoreValue: {
    fontSize: 16,
    fontFamily: FONT.BOLD,
    textAlign: 'center',
  },
  focusDescription: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.4)',
    textAlign: 'center',
    marginTop: 8,
  },
  avgBlockContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avgBlockIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  avgBlockInfo: {
    flex: 1,
  },
  avgBlockLabel: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.6)',
    letterSpacing: 1,
    marginBottom: 4,
  },
  avgBlockValue: {
    fontSize: 32,
    fontFamily: FONT.BLACK,
    marginBottom: 4,
  },
  avgBlockDescription: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.4)',
  },
  leaderboardContainer: {
    marginTop: 4,
  },
  leaderboardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  currentTimerRow: {
    paddingHorizontal: 12,
    borderBottomWidth: 0,
  },
  leaderboardLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rankBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    borderWidth: 1,
  },
  rankText: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
  },
  dateTimeContainer: {
    flexDirection: 'column',
  },
  dateText: {
    fontSize: 13,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.6)',
  },
  timeRangeText: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.4)',
    marginTop: 2,
  },
  durationText: {
    fontSize: 16,
    fontFamily: FONT.BOLD,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
  },
  emptyStateText: {
    fontSize: 13,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.4)',
    marginTop: 12,
    textAlign: 'center',
  },
  // Current Block Window Timer styles
  currentTimerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  currentTimerIconContainer: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  currentTimerInfo: {
    flex: 1,
  },
  currentTimerLabel: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.6)',
    letterSpacing: 1,
    marginBottom: 4,
  },
  currentTimerValue: {
    fontSize: 28,
    fontFamily: FONT.BLACK,
    marginBottom: 4,
  },
  currentTimerDescription: {
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.4)',
  },
});
