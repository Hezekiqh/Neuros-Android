import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  RefreshControl,
  Dimensions,
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { useBackground } from '../../BackgroundContext';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { useCards } from '../../../CardContext';
import { supabase } from '../../Superbase/supabaseClient';
import { rankingsService } from '../../services/rankingsService';
import { fonts } from '../../../utils/fonts';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const FONT = {
  REGULAR: fonts.orbitronRegular,
  BOLD: fonts.orbitronBold,
  BLACK: fonts.orbitronBlack,
};

export default function PowerRankingsScreen({ navigation }) {
  const { currentBackground } = useBackground();
  const { userCards } = useCards();
  
  const [rankings, setRankings] = useState([]);
  const [userRanking, setUserRanking] = useState(null);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [timeUntilRefresh, setTimeUntilRefresh] = useState('');
  const [userId, setUserId] = useState(null);
  
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const accentColor = currentBackground?.accentColor || '#00eaff';

  // Get current user ID
  useEffect(() => {
    const getCurrentUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setUserId(user.id);
      }
    };
    getCurrentUser();
  }, []);

  // Countdown timer effect
  useEffect(() => {
    const updateCountdown = () => {
      const ms = rankingsService.getTimeUntilRefresh();
      setTimeUntilRefresh(rankingsService.formatCountdown(ms));
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, []);

  // Pulse animation for top 3
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.02,
          duration: 1500,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1500,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [pulseAnim]);

  // Fade in animation
  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  const loadRankings = useCallback(async () => {
    try {
      setLoading(true);
      
      const [topRankings, total] = await Promise.all([
        rankingsService.getTopRankings(50),
        rankingsService.getTotalPlayers(),
      ]);

      console.log('Rankings loaded:', topRankings?.length, 'players'); // Debug log
      setRankings(topRankings || []);
      setTotalPlayers(total);

      // Load user's ranking if we have userId
      if (userId) {
        const currentUserRanking = await rankingsService.getUserRanking(userId);
        setUserRanking(currentUserRanking);
      }
    } catch (error) {
      console.error('Error loading rankings:', error);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  // Load rankings on mount, and reload when userId changes
  useEffect(() => {
    loadRankings();
  }, [loadRankings]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadRankings();
    setRefreshing(false);
  };

  const renderRankBadge = (position) => {
    const badge = rankingsService.getRankBadge(position);
    if (!badge) {
      return (
        <View style={[styles.rankPosition, { backgroundColor: 'rgba(255,255,255,0.1)' }]}>
          <Text style={styles.rankNumber}>{position}</Text>
        </View>
      );
    }

    return (
      <View style={[styles.rankPosition, { backgroundColor: badge.color }]}>
        <FontAwesome5 name={badge.icon} size={16} color="#000" />
      </View>
    );
  };

  const renderRankChange = (current, previous) => {
    const change = rankingsService.getRankChange(current, previous);
    
    return (
      <View style={styles.rankChangeContainer}>
        <FontAwesome5 name={change.icon} size={10} color={change.color} />
        {change.change > 0 && (
          <Text style={[styles.rankChangeText, { color: change.color }]}>
            {change.change}
          </Text>
        )}
      </View>
    );
  };

  const renderRankingItem = (item, index) => {
    const isCurrentUser = userId === item.user_id;
    const isTopThree = item.rank_position <= 3;

    const ItemWrapper = isTopThree ? Animated.View : View;
    const animStyle = isTopThree ? { transform: [{ scale: pulseAnim }] } : {};

    return (
      <ItemWrapper
        key={item.user_id || index}
        style={[
          styles.rankingItem,
          {
            borderColor: isCurrentUser ? accentColor : 'rgba(255,255,255,0.1)',
            backgroundColor: isCurrentUser ? accentColor + '15' : 'rgba(0,0,0,0.6)',
          },
          animStyle,
        ]}
      >
        {/* Rank Position Badge */}
        {renderRankBadge(item.rank_position)}

        {/* User Info */}
        <View style={styles.userInfo}>
          <View style={[styles.avatarPlaceholder, { backgroundColor: accentColor + '30' }]}>
            <FontAwesome5 name="user" size={16} color={accentColor} />
          </View>
          <View style={styles.userDetails}>
            <Text 
              style={[styles.username, isCurrentUser && { color: accentColor }]} 
              numberOfLines={1}
            >
              {item.display_name || item.username || 'Anonymous'}
              {isCurrentUser && ' (You)'}
            </Text>
            <View style={styles.statsRow}>
              <View style={styles.miniStat}>
                <FontAwesome5 name="star" size={10} color="#888" />
                <Text style={styles.miniStatText}>Lvl {item.level || 1}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Power Score & Rank Change */}
        <View style={styles.powerContainer}>
          <Text style={[styles.powerValue, { color: accentColor }]}>
            {(item.card_score || 0).toLocaleString()}
          </Text>
          {renderRankChange(item.rank_position, item.previous_rank)}
        </View>
      </ItemWrapper>
    );
  };

  // Calculate user's current power from their cards
  const localPower = userCards.reduce((sum, card) => {
    return sum + (card.points || 0) * (card.copies || 1);
  }, 0);

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.screen}>
        <Animated.ScrollView
          contentContainerStyle={styles.container}
          style={{ opacity: fadeAnim }}
          refreshControl={
            <RefreshControl 
              refreshing={refreshing} 
              onRefresh={onRefresh} 
              tintColor={accentColor} 
            />
          }
        >
          {/* Header */}
          <View style={[styles.titleContainer, { 
            borderColor: accentColor, 
            shadowColor: accentColor 
          }]}>
            <TouchableOpacity 
              onPress={() => navigation.goBack()} 
              style={styles.backButton}
            >
              <FontAwesome5 name="chevron-left" size={20} color="#fff" />
            </TouchableOpacity>
            <FontAwesome5 name="trophy" size={24} color={accentColor} />
            <Text style={styles.title}>POWER RANKINGS</Text>
          </View>

          {/* Refresh Timer */}
          <View style={[styles.timerContainer, { borderColor: accentColor + '40' }]}>
            <FontAwesome5 name="sync-alt" size={14} color={accentColor} />
            <Text style={styles.timerLabel}>Rankings refresh in:</Text>
            <Text style={[styles.timerValue, { color: accentColor }]}>{timeUntilRefresh}</Text>
          </View>

          {/* Your Stats Card */}
          {userRanking && (
            <View style={[styles.yourStatsCard, { 
              borderColor: accentColor, 
              shadowColor: accentColor 
            }]}>
              <Text style={[styles.yourStatsTitle, { color: accentColor }]}>
                YOUR RANKING
              </Text>
              <View style={styles.yourStatsRow}>
                <View style={styles.yourStatItem}>
                  <Text style={styles.yourStatLabel}>RANK</Text>
                  <Text style={[styles.yourStatValue, { color: accentColor }]}>
                    #{userRanking.rank_position || '—'}
                  </Text>
                  {userRanking.previous_rank && (
                    <View style={styles.rankChangeInline}>
                      {renderRankChange(userRanking.rank_position, userRanking.previous_rank)}
                    </View>
                  )}
                </View>
                <View style={[styles.yourStatDivider, { backgroundColor: accentColor + '30' }]} />
                <View style={styles.yourStatItem}>
                  <Text style={styles.yourStatLabel}>POWER</Text>
                  <Text style={[styles.yourStatValue, { color: accentColor }]}>
                    {(userRanking.card_score || 0).toLocaleString()}
                  </Text>
                </View>
                <View style={[styles.yourStatDivider, { backgroundColor: accentColor + '30' }]} />
                <View style={styles.yourStatItem}>
                  <Text style={styles.yourStatLabel}>OF</Text>
                  <Text style={[styles.yourStatValue, { color: accentColor }]}>
                    {totalPlayers.toLocaleString()}
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* Info Banner */}
          <View style={styles.infoBanner}>
            <FontAwesome5 name="info-circle" size={14} color={accentColor} />
            <Text style={styles.infoBannerText}>
              Rankings update daily at midnight UTC. Collect cards to increase your power!
            </Text>
          </View>

          {/* Rankings List */}
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={accentColor} />
              <Text style={styles.loadingText}>Loading Rankings...</Text>
            </View>
          ) : rankings.length === 0 ? (
            <View style={styles.emptyContainer}>
              <FontAwesome5 name="chart-line" size={60} color="#ffffff40" />
              <Text style={styles.emptyText}>No rankings yet</Text>
              <Text style={styles.emptySubtext}>
                Be the first to collect cards and claim #1!
              </Text>
            </View>
          ) : (
            <View style={styles.rankingsList}>
              <Text style={styles.listHeader}>TOP 50 COLLECTORS</Text>
              {rankings.map((item, index) => renderRankingItem(item, index))}
            </View>
          )}

          {/* Bottom Spacer */}
          <View style={{ height: 40 }} />
        </Animated.ScrollView>
      </View>
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  container: {
    alignItems: 'center',
    padding: 16,
    paddingTop: 60,
    paddingBottom: 40,
  },
  titleContainer: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
    letterSpacing: 2,
    color: '#fff',
  },
  backButton: {
    position: 'absolute',
    left: 16,
    padding: 4,
  },
  timerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 16,
    gap: 8,
    borderWidth: 1,
  },
  timerLabel: {
    color: '#aaa',
    fontSize: 12,
    fontFamily: FONT.REGULAR,
  },
  timerValue: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  yourStatsCard: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 2,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 5,
  },
  yourStatsTitle: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    textAlign: 'center',
    marginBottom: 12,
  },
  yourStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  yourStatItem: {
    alignItems: 'center',
    flex: 1,
  },
  yourStatLabel: {
    fontSize: 10,
    color: '#888',
    fontFamily: FONT.REGULAR,
    marginBottom: 4,
  },
  yourStatValue: {
    fontSize: 22,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
  },
  yourStatDivider: {
    width: 1,
    height: 40,
  },
  rankChangeInline: {
    marginTop: 4,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 16,
    gap: 8,
    width: '100%',
    maxWidth: 720,
  },
  infoBannerText: {
    color: '#aaa',
    fontSize: 11,
    fontFamily: FONT.REGULAR,
    flex: 1,
  },
  loadingContainer: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    color: '#fff',
    fontSize: 14,
    fontFamily: FONT.BOLD,
  },
  emptyContainer: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    color: '#fff',
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    fontFamily: FONT.REGULAR,
    color: '#888',
    marginTop: 8,
    textAlign: 'center',
  },
  rankingsList: {
    width: '100%',
    maxWidth: 720,
  },
  listHeader: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    color: '#888',
    letterSpacing: 1,
    marginBottom: 12,
    textAlign: 'center',
  },
  rankingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  rankPosition: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rankNumber: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
  },
  userInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarPlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  userDetails: {
    flex: 1,
  },
  username: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  miniStat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  miniStatText: {
    color: '#888',
    fontSize: 11,
    fontFamily: FONT.REGULAR,
  },
  powerContainer: {
    alignItems: 'flex-end',
  },
  powerValue: {
    fontSize: 16,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
  },
  rankChangeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 2,
  },
  rankChangeText: {
    fontSize: 10,
    fontFamily: FONT.BOLD,
  },
});
