/**
 * LeaderboardScreen.js
 * 
 * Full-screen leaderboard for the Card Vault
 * Displays the global ranking of all players based on card collection scores
 */

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions, ActivityIndicator, FlatList, Modal, Image, ScrollView, Animated, Switch, Alert, RefreshControl } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useBackground } from '../../BackgroundContext';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { supabase } from '../../Superbase/supabaseClient';
import { useUser } from '../../UserContext';
import { useCards } from '../../../CardContext';
import * as Haptics from '../../../utils/haptics';
console.log('📦 LeaderboardScreen.js importing theme...');
import { theme } from '../../theme';
console.log('📦 LeaderboardScreen.js theme imported:', theme);

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export default function LeaderboardScreen() {
  const navigation = useNavigation();
  const { currentBackground } = useBackground();
  const { profile } = useUser();
  const { userCards } = useCards();
  const userId = profile?.id;

  // Get theme from currentBackground for consistent styling
  const theme = currentBackground?.theme || {
    cardBg: 'rgba(0, 0, 0, 0.6)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    cardShadow: '#000',
    textPrimary: '#ffffff',
    textSecondary: '#888888',
  };
  const accentColor = currentBackground?.accentColor || '#00d9ff';

  // Create a Set of current user's card IDs for quick lookup
  const currentUserCardIds = useMemo(() => {
    return new Set((userCards || []).map(card => card.id));
  }, [userCards]);

  const [leaderboard, setLeaderboard] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false); // 🆕 Pull-to-refresh state
  const [userRanking, setUserRanking] = useState(0);
  const [userPreviousRank, setUserPreviousRank] = useState(null);
  const [totalPlayers, setTotalPlayers] = useState(0);
  const [previousTotalPlayers, setPreviousTotalPlayers] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMoreLeaderboard, setHasMoreLeaderboard] = useState(true);
  
  // Friend Card Vault Modal State
  const [showFriendVault, setShowFriendVault] = useState(false);
  const [selectedFriend, setSelectedFriend] = useState(null);
  const [friendCards, setFriendCards] = useState([]);
  const [loadingFriendCards, setLoadingFriendCards] = useState(false);
  const [selectedCard, setSelectedCard] = useState(null);
  const [showCardDetail, setShowCardDetail] = useState(false);
  
  // Mini Vault State (inline 5x5 grid)
  const [expandedUserId, setExpandedUserId] = useState(null);
  const [miniVaultCards, setMiniVaultCards] = useState([]);
  const [loadingMiniVault, setLoadingMiniVault] = useState(false);
  
  // Help Modal State
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [currentSlide, setCurrentSlide] = useState(0);

  // Animation refs for help popup
  const popupOpacity = useRef(new Animated.Value(0)).current;
  const popupScale = useRef(new Animated.Value(0.5)).current;
  const popupY = useRef(new Animated.Value(20)).current;

  // ✅ Pulsating animation for current user's row
  const userPulseAnim = useRef(new Animated.Value(0)).current;

  // ✅ FlatList ref for auto-scrolling to user position
  const flatListRef = useRef(null);

  // Detect Pastel Dreams theme
  const isPastelTheme = currentBackground?.id === 'pastel';
  // Detect Minimal White theme (for light background handling)
  const isMinimalWhite = currentBackground?.id === 'minimalWhite';
  // Helper for light themes (white backgrounds where dark text is needed)
  const isLightTheme = isPastelTheme || isMinimalWhite;

  // Help Modal Slides
  const helpSlides = [
    {
      icon: 'globe',
      title: 'Global Card Vault Ranking',
      content: 'The Leaderboard is a Global Card Vault Ranking where users compete based on their card collections.',
      highlight: 'Rise up the ranks!',
    },
    {
      icon: 'snowflake',
      title: 'Frozen Period (11 PM - 8 AM EST)',
      content: 'After 11 PM EST, the leaderboard freezes until 8 AM the next morning. Positions stay locked overnight.',
      highlight: 'Rest up for tomorrow\'s competition!',
    },
    {
      icon: 'clock',
      title: 'Baseline at 8 AM EST',
      content: 'At 8 AM EST (end of freeze), your position becomes the baseline for the day.',
      highlight: 'Arrows show change from your 8 AM position!',
    },
    {
      icon: 'sync-alt',
      title: 'Live Updates (8 AM - 11 PM EST)',
      content: 'During active hours, rankings update hourly. Your arrows show movement compared to your 8 AM baseline.',
      highlight: 'Climb the ranks throughout the day!',
    },
    {
      icon: 'level-up-alt',
      title: 'Level Up & Collect',
      content: 'As users complete more routines and objectives, they level up and collect cards.',
      highlight: 'The more stars, the rarer the card!',
      showRarityLegend: true,
    },
    {
      icon: 'trophy',
      title: 'Card Vault Bonuses',
      content: 'Earn bonus points for:',
      showBonuses: true,
    },
    {
      icon: 'heart',
      title: 'Collect Your Way',
      content: 'The point is: collect how you would like and rise up the ranks!',
      highlight: 'Every collection style is valid.',
    },
  ];

  // Help modal handlers
  const handleHelpPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShowHelpModal(true);
    setCurrentSlide(0);
    popupOpacity.setValue(0);
    popupScale.setValue(0.5);
    popupY.setValue(20);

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
    ]).start();
  };

  const closeHelpModal = () => {
    Animated.parallel([
      Animated.timing(popupOpacity, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(popupY, {
        toValue: -20,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(popupScale, {
        toValue: 0.9,
        duration: 300,
        useNativeDriver: true,
      })
    ]).start(() => {
      setShowHelpModal(false);
      setCurrentSlide(0);
    });
  };

  const nextSlide = () => {
    if (currentSlide < helpSlides.length - 1) {
      setCurrentSlide(currentSlide + 1);
    }
  };

  const prevSlide = () => {
    if (currentSlide > 0) {
      setCurrentSlide(currentSlide - 1);
    }
  };

  useEffect(() => {
    if (userId) {
      loadLeaderboardData();
    }
  }, [userId]);

  // ✅ Pulsating animation for current user's leaderboard row
  useEffect(() => {
    const pulseAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(userPulseAnim, {
          toValue: 1,
          duration: 1200,
          useNativeDriver: false,
        }),
        Animated.timing(userPulseAnim, {
          toValue: 0,
          duration: 1200,
          useNativeDriver: false,
        }),
      ])
    );
    pulseAnimation.start();
    return () => pulseAnimation.stop();
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (userId) {
        loadLeaderboardData();
      }
    }, [userId])
  );

  const loadLeaderboardData = async () => {
    setIsLoading(true);
    
    try {
      // Get total player count
      const { count: totalCount, error: countError } = await supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true });

      if (countError) throw countError;
      setTotalPlayers(totalCount || 0);
      
      // Load previous total players from AsyncStorage
      const storedPrevTotal = await AsyncStorage.getItem('previousTotalPlayers');
      if (storedPrevTotal) {
        setPreviousTotalPlayers(parseInt(storedPrevTotal, 10));
      }

      // Load ALL players for the leaderboard (no limit)
      // Include baseline_rank and baseline_captured_at for arrow calculations (6 AM daily snapshot)
      let { data: leaderboardData, error: scoreError } = await supabase
        .from('profiles')
        .select('id, username, card_score, rank_position, previous_rank, baseline_rank, baseline_captured_at, level')
        .order('card_score', { ascending: false });
      
      if (scoreError) throw scoreError;
      
      // Check if baseline needs to be refreshed (captured today)
      // We check if ANY user has a baseline from today - if not, trigger a refresh
      const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format
      const hasCurrentBaseline = (leaderboardData || []).some(
        user => user.baseline_captured_at === today
      );
      
      if (!hasCurrentBaseline && leaderboardData && leaderboardData.length > 0) {
        console.log('📊 Baseline is stale, refreshing...');
        try {
          // Call the RPC to capture daily baseline
          const { error: rpcError } = await supabase.rpc('rpc_capture_daily_baseline');
          if (rpcError) {
            console.warn('⚠️ Failed to refresh baseline:', rpcError);
          } else {
            console.log('✅ Baseline refreshed successfully');
            // Re-fetch the data with updated baselines
            const { data: refreshedData } = await supabase
              .from('profiles')
              .select('id, username, card_score, rank_position, previous_rank, baseline_rank, baseline_captured_at, level')
              .order('card_score', { ascending: false });
            if (refreshedData) {
              leaderboardData = refreshedData;
            }
          }
        } catch (rpcErr) {
          console.warn('⚠️ RPC call failed:', rpcErr);
        }
      }

      // Fetch all user cards with power values for tie-breaking
      const userIds = (leaderboardData || []).map(user => user.id);
      
      // Batch fetch cards in chunks to avoid query limits
      let allUserCards = [];
      const chunkSize = 100;
      for (let i = 0; i < userIds.length; i += chunkSize) {
        const chunkIds = userIds.slice(i, i + chunkSize);
        const { data: chunkCards } = await supabase
          .from('user_cards')
          .select(`
            user_id,
            card_id,
            copies,
            cards (
              id,
              rarity,
              base_value,
              pixel_art_url
            )
          `)
          .in('user_id', chunkIds);
        if (chunkCards) {
          allUserCards = [...allUserCards, ...chunkCards];
        }
      }

      // Calculate total power for each user and group preview cards
      const userCardPreviews = {};
      const userTotalPower = {};
      
      if (allUserCards) {
        userIds.forEach(uid => {
          const userCards = allUserCards
            .filter(uc => uc.user_id === uid && uc.cards)
            .map(uc => ({
              id: uc.card_id,
              rarity: uc.cards?.rarity || 1,
              image_url: uc.cards?.pixel_art_url,
              power: uc.cards?.base_value || 0,
              copies: uc.copies || 1
            }));
          
          // Calculate total power (sum of all card values * copies)
          userTotalPower[uid] = userCards.reduce((sum, card) => sum + (card.power * card.copies), 0);
          
          // Get top 3 rarest for preview
          userCardPreviews[uid] = userCards
            .sort((a, b) => (b.rarity || 0) - (a.rarity || 0))
            .slice(0, 3);
        });
      }

      // Sort by card_score desc, then by total power desc for tie-breaking
      const sortedLeaderboard = (leaderboardData || []).sort((a, b) => {
        const scoreDiff = (b.card_score || 0) - (a.card_score || 0);
        if (scoreDiff !== 0) return scoreDiff;
        // Tie-breaker: higher total power ranks higher
        return (userTotalPower[b.id] || 0) - (userTotalPower[a.id] || 0);
      });

      // Find user's position in the sorted list
      const userPositionInFullList = sortedLeaderboard.findIndex(user => user.id === userId);

      // Get today's date for baseline validation
      const todayStr = new Date().toISOString().split('T')[0];

      // Assign sequential ranks to ALL players (no slicing)
      // Use baseline_rank (6 AM snapshot) for arrow calculations
      // Only use baseline_rank if it was captured today - otherwise no arrow
      const formattedLeaderboard = sortedLeaderboard.map((user, idx) => {
        // Only use baseline_rank if it's from today
        const hasValidBaseline = user.baseline_captured_at === todayStr && user.baseline_rank != null;
        
        return {
          userId: user.id,
          username: user.username || 'Anonymous',
          level: user.level || 1,
          cardScore: user.card_score || 0,
          totalPower: userTotalPower[user.id] || 0,
          rank: idx + 1, // Current sequential rank
          baselineRank: hasValidBaseline ? user.baseline_rank : null, // Only use if from today
          previousRank: hasValidBaseline ? user.baseline_rank : null, // Only show arrow if baseline is from today
          hasValidBaseline: hasValidBaseline, // Flag to indicate if arrow should be shown
          isCurrentUser: user.id === userId,
          previewCards: userCardPreviews[user.id] || []
        };
      });

      setLeaderboard(formattedLeaderboard);
      setHasMoreLeaderboard(false); // No more to load - we have everyone

      // User's ranking is their position in the sorted list
      let actualUserRanking = userPositionInFullList !== -1 ? userPositionInFullList + 1 : totalCount;
      // Use baseline_rank for user's arrow (6 AM snapshot comparison) - only if from today
      const userProfile = userPositionInFullList !== -1 ? sortedLeaderboard[userPositionInFullList] : null;
      const userHasValidBaseline = userProfile?.baseline_captured_at === todayStr && userProfile?.baseline_rank != null;
      let actualUserBaselineRank = userHasValidBaseline ? userProfile.baseline_rank : null;

      setUserRanking(actualUserRanking);
      setUserPreviousRank(actualUserBaselineRank);

      // Auto-scroll to user's position after a short delay
      if (userPositionInFullList !== -1) {
        setTimeout(() => {
          flatListRef.current?.scrollToIndex({
            index: userPositionInFullList,
            animated: true,
            viewPosition: 0.5, // Center the user's row on screen
          });
        }, 500);
      }
      
    } catch (error) {
      console.error('❌ Error loading leaderboard:', error);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false); // 🆕 End pull-to-refresh
    }
  };

  // 🆕 Pull-to-refresh handler
  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await loadLeaderboardData();
  }, [userId]);

  // No longer needed - we load all players at once
  const loadMoreLeaderboard = async () => {
    // All players are loaded initially, nothing more to load
    return;
  };

  // Load friend's card collection
  const loadFriendCards = async (friendUserId, friendUsername) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLoadingFriendCards(true);
    setSelectedFriend({ id: friendUserId, username: friendUsername });
    setShowFriendVault(true);
    
    try {
      // Get user's cards from user_cards table
      const { data: userCardsData, error: cardsError } = await supabase
        .from('user_cards')
        .select(`
          id,
          card_id,
          copies,
          cards (
            id,
            card_name,
            rarity,
            base_value,
            pixel_art_url
          )
        `)
        .eq('user_id', friendUserId);

      if (cardsError) throw cardsError;

      // Format cards data
      const formattedCards = (userCardsData || []).map(uc => ({
        id: uc.card_id,
        name: uc.cards?.card_name || 'Unknown Card',
        rarity: uc.cards?.rarity || 1,
        points: uc.cards?.base_value || 0,
        image_url: uc.cards?.pixel_art_url,
        copies: uc.copies || 1
      })).sort((a, b) => (b.rarity || 0) - (a.rarity || 0)); // Sort by rarity

      setFriendCards(formattedCards);
      
    } catch (error) {
      console.error('❌ Error loading friend cards:', error);
      setFriendCards([]);
    } finally {
      setLoadingFriendCards(false);
    }
  };

  const closeFriendVault = () => {
    setShowFriendVault(false);
    setSelectedFriend(null);
    setFriendCards([]);
  };

  // Load mini vault cards (for inline 5x5 display - swipable)
  const toggleMiniVault = async (userId, username) => {
    // If already expanded, close it
    if (expandedUserId === userId) {
      setExpandedUserId(null);
      setMiniVaultCards([]);
      return;
    }
    
    setExpandedUserId(userId);
    setLoadingMiniVault(true);
    setMiniVaultCards([]);
    
    try {
      const { data: userCardsData, error: cardsError } = await supabase
        .from('user_cards')
        .select(`
          id,
          card_id,
          copies,
          cards (
            id,
            card_name,
            rarity,
            base_value,
            pixel_art_url
          )
        `)
        .eq('user_id', userId);
        // Removed limit - fetch all cards for swipable view

      if (cardsError) throw cardsError;

      const formattedCards = (userCardsData || []).map(uc => ({
        id: uc.card_id,
        name: uc.cards?.card_name || 'Unknown Card',
        rarity: uc.cards?.rarity || 1,
        points: uc.cards?.base_value || 0,
        image_url: uc.cards?.pixel_art_url,
        copies: uc.copies || 1
      })).sort((a, b) => (b.rarity || 0) - (a.rarity || 0));

      setMiniVaultCards(formattedCards);
      
    } catch (error) {
      console.error('❌ Error loading mini vault cards:', error);
      setMiniVaultCards([]);
    } finally {
      setLoadingMiniVault(false);
    }
  };

  const getRarityColor = (rarity) => {
    if (typeof rarity === 'number') {
      const numericColors = {
        5: '#FFD700', // Gold - Legendary
        4: '#9d4edd', // Purple - Epic
        3: '#4d94ff', // Blue - Rare
        2: '#00ff88', // Green - Uncommon
        1: '#999999'  // Gray - Common
      };
      return numericColors[rarity] || '#808080';
    }
    const colors = {
      common: '#808080',
      uncommon: '#00ff00', 
      rare: '#0080ff',
      epic: '#9d4edd',
      legendary: '#ff8c00',
      mythic: '#ff0080'
    };
    return colors[rarity?.toLowerCase ? rarity.toLowerCase() : 'common'] || '#808080';
  };

  const getRarityName = (rarity) => {
    if (typeof rarity === 'number') {
      const names = { 5: 'LEGENDARY', 4: 'EPIC', 3: 'RARE', 2: 'UNCOMMON', 1: 'COMMON' };
      return names[rarity] || 'COMMON';
    }
    return String(rarity || 'common').toUpperCase();
  };

  const handleCardPress = (card) => {
    setSelectedCard(card);
    setShowCardDetail(true);
  };

  // Get rank change indicator
  // Only show arrows when there's a valid baseline from today
  // previousRank will be null if baseline is missing or stale
  const getRankChange = (currentRank, previousRank, hasValidBaseline = true) => {
    // If no valid baseline exists, show a dash (no movement data)
    if (!hasValidBaseline || previousRank == null) {
      return { icon: 'minus', color: '#888888', change: 0, noBaseline: true };
    }
    
    // Same position = no change
    if (previousRank === currentRank) {
      return { icon: 'minus', color: '#888888', change: 0 };
    }
    
    if (currentRank < previousRank) {
      // Lower rank number = higher position = improved
      return { icon: 'arrow-up', color: '#00ff88', change: previousRank - currentRank };
    }
    
    // Higher rank number = lower position = dropped
    return { icon: 'arrow-down', color: '#ff4444', change: currentRank - previousRank };
  };

  // Get rank badge color based on position - using app theme colors
  const getRankBadgeColor = (rank) => {
    if (rank === 1) return '#FFD700'; // Gold for #1
    if (rank === 2) return '#C0C0C0'; // Silver for #2
    if (rank === 3) return '#CD7F32'; // Bronze for #3
    if (rank >= 4 && rank <= 10) return '#00d9ff'; // Cyan for top 10
    return accentColor; // Theme accent for 11+
  };

  // Get rank badge text color (contrast with background)
  const getRankTextColor = (rank) => {
    return theme.textPrimary; // Use theme-appropriate text color
  };

  // Get rank icon for top 3
  const getRankIcon = (rank) => {
    if (rank === 1) return 'crown'; // Gold crown
    if (rank === 2) return 'medal'; // Silver medal
    if (rank === 3) return 'award'; // Bronze award
    return null; // No icon for ranks 4+
  };

  const renderLeaderboardItem = ({ item }) => {
    const rankChange = getRankChange(item.rank, item.previousRank, item.hasValidBaseline);
    const isExpanded = expandedUserId === item.userId;
    const rankIcon = getRankIcon(item.rank);
    const rankBadgeColor = getRankBadgeColor(item.rank);
    
    // Calculate mini card size for 5x5 grid
    const miniCardSize = (SCREEN_WIDTH - 80) / 5; // 5 cards per row with padding
    const cardsPerPage = 25; // 5x5 grid per page
    const totalPages = Math.ceil(miniVaultCards.length / cardsPerPage);
    
    // Split cards into pages of 25
    const cardPages = [];
    for (let i = 0; i < miniVaultCards.length; i += cardsPerPage) {
      cardPages.push(miniVaultCards.slice(i, i + cardsPerPage));
    }
    
    // Get container background color based on rank - dark backgrounds with glow
    const getContainerColor = () => {
      // Use consistent dark background for all ranks (app theme style)
      return theme?.cardBg || 'rgba(26, 26, 26, 0.9)';
    };

    const getContainerBorderColor = () => {
      if (item.rank === 1) return '#FFD700'; // Gold
      if (item.rank === 2) return '#C0C0C0'; // Silver
      if (item.rank === 3) return '#CD7F32'; // Bronze
      if (item.rank >= 4 && item.rank <= 10) return '#00d9ff'; // Cyan for top 10
      return theme?.cardBorder || 'rgba(255, 255, 255, 0.2)'; // Theme border for 11+
    };

    // Text color for contrast - use theme-appropriate colors
    const getContainerTextColor = () => {
      return theme.textPrimary;
    };

    // For current user, wrap in Animated.View with pulsating border effect
    const CardWrapper = item.isCurrentUser ? Animated.View : View;
    const wrapperStyle = item.isCurrentUser ? {
      overflow: 'hidden',
      borderRadius: 12,
      borderBottomLeftRadius: isExpanded ? 0 : 12,
      borderBottomRightRadius: isExpanded ? 0 : 12,
      borderWidth: 3,
      borderColor: userPulseAnim.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [accentColor, accentColor + '60', accentColor],
      }),
      shadowColor: accentColor,
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: userPulseAnim.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [0.5, 1, 0.5],
      }),
      shadowRadius: userPulseAnim.interpolate({
        inputRange: [0, 0.5, 1],
        outputRange: [8, 16, 8],
      }),
      elevation: 8,
      marginBottom: isExpanded ? 0 : 10,
    } : {};
    
    return (
      <CardWrapper style={wrapperStyle}>
        <TouchableOpacity 
          style={[ 
            styles.leaderboardCard, 
            item.isCurrentUser ? {
              // Current user - border is on wrapper
              backgroundColor: 'rgba(0, 0, 0, 0.4)',
              borderWidth: 0,
              borderRadius: 0,
              marginBottom: 0,
            } : { 
              borderColor: getContainerBorderColor(),
              borderWidth: 2,
              backgroundColor: getContainerColor(),
              shadowColor: getContainerBorderColor(),
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.5,
              shadowRadius: 8,
              elevation: 4,
              borderBottomLeftRadius: isExpanded ? 0 : 12,
              borderBottomRightRadius: isExpanded ? 0 : 12,
              marginBottom: isExpanded ? 0 : 10,
            }
          ]}
          onPress={() => toggleMiniVault(item.userId, item.username)}
          activeOpacity={0.7}
        >
          <View style={styles.rankingLeft}>
            <View style={[ 
              styles.rankingBadge,
              { 
                backgroundColor: 'rgba(0,0,0,0.5)',
                borderColor: rankBadgeColor,
                borderWidth: 2,
                justifyContent: 'center',
                alignItems: 'center',
              }
            ]}>
              {rankIcon ? (
                <FontAwesome5 name={rankIcon} size={16} color={rankBadgeColor} />
              ) : (
                <Text style={[styles.rankingBadgeText, { color: theme.textPrimary }]}>
                  {item.rank}
                </Text>
              )}
            </View>
            <View style={styles.rankingInfo}>
              <Text style={[ 
                styles.rankingUsername, 
                { color: getContainerTextColor() }
              ]}>
                {item.username.toUpperCase()}
              </Text>
              <Text style={[styles.rankingLevel, { color: theme.textSecondary }]}>
                LVL {item.level}
              </Text>
            </View>
            {/* Preview Cards - Fully Visible */}
            {item.previewCards && item.previewCards.length > 0 && (
              <View style={styles.previewCardsRow}>
                {item.previewCards.map((card, idx) => (
                  <View
                    key={`preview-${item.userId}-${idx}`}
                    style={[
                      styles.previewCard,
                      {
                        shadowColor: getRarityColor(card.rarity),
                        shadowOffset: { width: 0, height: 0 },
                        shadowOpacity: 0.8,
                        shadowRadius: 3,
                      }
                    ]}
                  >
                    {card.image_url ? (
                      <Image 
                        source={{ uri: card.image_url }} 
                        style={styles.previewCardImage}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={[styles.previewCardImage, styles.previewCardPlaceholder]}>
                        <FontAwesome5 name="image" size={8} color="#555" />
                      </View>
                    )}
                    <View style={[styles.previewCardRarityBar, { backgroundColor: getRarityColor(card.rarity) }]} />
                  </View>
                ))}
              </View>
            )}
          </View>
          <View style={styles.rankingRight}>
            <Text style={[ 
              styles.rankingStat,
              { color: getContainerTextColor() }
            ]}>
              {item.cardScore.toLocaleString()}
            </Text>
            {/* Rank Change Indicator - Orbitron Style */}
            <View style={[
              styles.rankChangeContainer,
              { 
                backgroundColor: rankChange.change > 0 
                  ? (rankChange.icon === 'arrow-up' ? 'rgba(0, 255, 136, 0.15)' : 'rgba(255, 68, 68, 0.15)')
                  : 'transparent',
                borderWidth: rankChange.change > 0 ? 1 : 0,
                borderColor: rankChange.change > 0 
                  ? (rankChange.icon === 'arrow-up' ? 'rgba(0, 255, 136, 0.4)' : 'rgba(255, 68, 68, 0.4)')
                  : 'transparent',
              }
            ]}>
              <FontAwesome5 
                name={rankChange.icon} 
                size={rankChange.change > 0 ? 11 : 10} 
                color={rankChange.color} 
                solid
              />
              {rankChange.change > 0 && (
                <Text style={[styles.rankChangeText, { color: rankChange.color }]}>
                  {rankChange.change}
                </Text>
              )}
            </View>
          </View>
        </TouchableOpacity>
        
        {/* Mini Vault - Swipable 5x5 Grid Pages */}
        {isExpanded && (
          <View style={[
            styles.miniVaultContainer,
            {
              borderColor: item.isCurrentUser 
                ? accentColor
                : getContainerBorderColor(),
              borderTopWidth: 0,
              backgroundColor: theme.cardBg,
            }
          ]}>
            {loadingMiniVault ? (
              <View style={styles.miniVaultLoading}>
                <ActivityIndicator size="small" color={accentColor} />
                <Text style={[styles.miniVaultLoadingText, { color: accentColor }]}>
                  Opening vault...
                </Text>
              </View>
            ) : miniVaultCards.length === 0 ? (
              <View style={styles.miniVaultEmpty}>
                <FontAwesome5 name="box-open" size={24} color={theme.textSecondary} />
                <Text style={[styles.miniVaultEmptyText, { color: theme.textSecondary }]}>No cards collected</Text>
              </View>
            ) : (
              <>
                {/* Vault Header */}
                <View style={styles.miniVaultHeader}>
                  <FontAwesome5 name="layer-group" size={12} color={accentColor} />
                  <Text style={[styles.miniVaultTitle, { color: accentColor }]}>
                    CARD VAULT ({miniVaultCards.length})
                  </Text>
                  {totalPages > 1 && (
                    <Text style={[styles.swipeHint, { color: theme.textSecondary }]}>
                      ← SWIPE →
                    </Text>
                  )}
                </View>
                
                {/* Swipable Card Pages */}
                <ScrollView
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  style={styles.miniVaultScrollView}
                  contentContainerStyle={styles.miniVaultScrollContent}
                >
                  {cardPages.map((pageCards, pageIndex) => (
                    <View key={`page-${pageIndex}`} style={[styles.miniVaultPage, { width: SCREEN_WIDTH - 48 }]}>
                      <View style={styles.miniVaultGrid}>
                        {pageCards.map((card, index) => {
                          // Check if current user owns this card
                          const userOwnsCard = currentUserCardIds.has(card.id);
                          
                          return (
                          <TouchableOpacity
                            key={`${card.id}-${pageIndex}-${index}`}
                            style={[
                              styles.miniCard,
                              {
                                width: miniCardSize,
                                height: miniCardSize * 1.4,
                                shadowColor: userOwnsCard ? getRarityColor(card.rarity) : '#333',
                                shadowOffset: { width: 0, height: 0 },
                                shadowOpacity: userOwnsCard ? 0.7 : 0.3,
                                shadowRadius: userOwnsCard ? 4 : 2,
                                opacity: userOwnsCard ? 1 : 0.5,
                              }
                            ]}
                            onPress={() => handleCardPress(card)}
                            activeOpacity={0.8}
                          >
                            {card.image_url ? (
                              <Image 
                                source={{ uri: card.image_url }} 
                                style={[
                                  styles.miniCardImage,
                                  !userOwnsCard && { opacity: 0.4 }
                                ]}
                                resizeMode="cover"
                              />
                            ) : (
                              <View style={[styles.miniCardImage, styles.miniCardPlaceholder]}>
                                <FontAwesome5 name="image" size={12} color="#555" />
                              </View>
                            )}
                            {/* Lock overlay for cards user doesn't own */}
                            {!userOwnsCard && (
                              <View style={styles.lockedOverlay}>
                                <FontAwesome5 name="lock" size={12} color="#fff" />
                              </View>
                            )}
                            {card.copies > 1 && userOwnsCard && (
                              <View style={[styles.miniCopiesBadge, { backgroundColor: getRarityColor(card.rarity) }]}>
                                <Text style={styles.miniCopiesText}>×{card.copies}</Text>
                              </View>
                            )}
                            <View style={[styles.miniRarityBar, { backgroundColor: userOwnsCard ? getRarityColor(card.rarity) : '#444' }]} />
                          </TouchableOpacity>
                          );
                        })}
                      </View>
                      {/* Page Indicator */}
                      {totalPages > 1 && (
                        <Text style={[styles.pageIndicator, { color: accentColor }]}>
                          {pageIndex + 1} / {totalPages}
                        </Text>
                      )}
                    </View>
                  ))}
                </ScrollView>
              </>
            )}
          </View>
        )}
      </CardWrapper>
    );
  };

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.screen}>
        {/* Fixed Header - Matching App Blocker Style */}
        <View style={styles.fixedHeader}>
          <View style={[styles.headerContent, { 
            borderColor: accentColor, 
            shadowColor: accentColor,
            backgroundColor: theme.cardBg,
          }]}>
            <Text style={[styles.headerTitle, { 
              color: accentColor,
              textShadowColor: accentColor + '99',
            }]}>
              LEADERBOARD
            </Text>
            {/* Header Buttons */}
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
                  color={accentColor} 
                />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Content */}
        <View style={styles.content}>
          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={accentColor} />
              <Text style={[styles.loadingText, { color: accentColor }]}>
                LOADING LEADERBOARD...
              </Text>
            </View>
          ) : (
            <>
              {/* User's Personal Ranking */}
              <View style={[styles.userRankCard, { 
                borderColor: accentColor,
                backgroundColor: theme.cardBg,
              }]}> 
                <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <View style={styles.userRankInfo}> 
                    <Text style={[styles.userRankLabel, { color: theme.textSecondary }]}> 
                      YOUR RANKING
                    </Text>
                    <View style={styles.userRankRow}>
                      <Text style={[styles.userRankNumber, { color: theme.textPrimary }]}> 
                        #{userRanking}
                      </Text>
                      {userPreviousRank && userPreviousRank !== userRanking && (
                        <View style={[
                          styles.userRankChange,
                          {
                            backgroundColor: userRanking < userPreviousRank 
                              ? 'rgba(0, 255, 136, 0.15)' 
                              : 'rgba(255, 68, 68, 0.15)',
                            borderWidth: 1,
                            borderColor: userRanking < userPreviousRank 
                              ? 'rgba(0, 255, 136, 0.4)' 
                              : 'rgba(255, 68, 68, 0.4)',
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: 4,
                          }
                        ]}>
                          <FontAwesome5 
                            name={userRanking < userPreviousRank ? 'arrow-up' : 'arrow-down'} 
                            size={14} 
                            color={userRanking < userPreviousRank ? '#00ff88' : '#ff4444'} 
                            solid
                          />
                          <Text style={{ 
                            color: userRanking < userPreviousRank ? '#00ff88' : '#ff4444',
                            fontSize: 14,
                            fontFamily: 'Orbitron_900Black',
                            fontWeight: '900',
                            marginLeft: 4,
                            letterSpacing: 0.5,
                          }}>
                            {Math.abs(userRanking - userPreviousRank)}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                  
                  {/* Yesterday's Ranking */}
                  <View style={styles.userRankInfo}> 
                    <Text style={[styles.userRankLabel, { color: theme.textSecondary }]}> 
                      YESTERDAY
                    </Text>
                    <View style={styles.userRankRow}>
                      <Text style={[styles.userRankNumber, { color: theme.textPrimary }]}> 
                        {userPreviousRank ? `#${userPreviousRank}` : '--'}
                      </Text>
                      {userPreviousRank && userPreviousRank !== userRanking && (
                        <FontAwesome5 
                          name={userRanking < userPreviousRank ? 'arrow-up' : 'arrow-down'} 
                          size={16} 
                          color={userRanking < userPreviousRank ? '#00ff88' : '#ff4444'} 
                          solid
                          style={{ marginLeft: 6 }}
                        />
                      )}
                    </View>
                  </View>
                  
                  <View style={styles.userRankInfo}> 
                    <Text style={[styles.userRankLabel, { color: theme.textSecondary }]}> 
                      TOTAL PLAYERS
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={[styles.userRankNumber, { color: theme.textPrimary }]}> 
                        {totalPlayers}
                      </Text>
                      {previousTotalPlayers !== null && totalPlayers > previousTotalPlayers && (
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 8 }}>
                          <FontAwesome5 name="arrow-up" size={12} color="#00ff88" />
                          <Text style={{
                            color: '#00ff88',
                            fontSize: 12,
                            fontWeight: '700',
                            marginLeft: 2,
                          }}>
                            +{totalPlayers - previousTotalPlayers}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>
              </View>

              {/* Leaderboard List */}
              {leaderboard.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                    No collectors yet. Start collecting cards!
                  </Text>
                </View>
              ) : (
                <FlatList
                  ref={flatListRef}
                  data={leaderboard}
                  keyExtractor={(item) => item.userId}
                  renderItem={renderLeaderboardItem}
                  initialNumToRender={30}
                  maxToRenderPerBatch={50}
                  windowSize={21}
                  refreshControl={
                    <RefreshControl
                      refreshing={isRefreshing}
                      onRefresh={handleRefresh}
                      tintColor={accentColor}
                      colors={[accentColor]} // Android
                      title="Pull to refresh"
                      titleColor={theme.textSecondary}
                    />
                  }
                  getItemLayout={(data, index) => ({
                    length: 80, // Approximate height of each item
                    offset: 80 * index,
                    index,
                  })}
                  onScrollToIndexFailed={(info) => {
                    // Fallback: scroll to approximate position
                    setTimeout(() => {
                      flatListRef.current?.scrollToOffset({
                        offset: info.index * 80,
                        animated: true,
                      });
                    }, 100);
                  }}
                  ListFooterComponent={() => {
                    if (leaderboard.length > 0) {
                      return (
                        <View style={styles.endOfListContainer}>
                          <Text style={[styles.endOfListText, { color: theme.textSecondary }]}>
                            End of leaderboard
                          </Text>
                        </View>
                      );
                    }
                    return null;
                  }}
                  contentContainerStyle={styles.flatListContent}
                  showsVerticalScrollIndicator={true}
                />
              )}
            </>
          )}
        </View>

        {/* Friend Card Vault Modal */}
        <Modal
          visible={showFriendVault}
          animationType="slide"
          transparent={true}
          onRequestClose={closeFriendVault}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContainer, { 
              borderColor: accentColor,
              backgroundColor: theme.cardBg,
            }]}>
              {/* Modal Header */}
              <View style={[styles.modalHeader, { borderBottomColor: accentColor + '40' }]}>
                <View style={styles.modalHeaderContent}>
                  <FontAwesome5 name="layer-group" size={20} color={accentColor} />
                  <Text style={[styles.modalTitle, { color: accentColor }]}>
                    {selectedFriend?.username?.toUpperCase()}'S VAULT
                  </Text>
                </View>
                <TouchableOpacity onPress={closeFriendVault} style={styles.closeButton}>
                  <FontAwesome5 name="times" size={20} color={theme.textPrimary} />
                </TouchableOpacity>
              </View>

              {/* Card Stats */}
              <View style={[styles.cardStatsContainer, { borderColor: accentColor + '40' }]}>
                <View style={styles.cardStatItem}>
                  <Text style={[styles.cardStatValue, { color: accentColor }]}>
                    {friendCards.length}
                  </Text>
                  <Text style={[styles.cardStatLabel, { color: theme.textSecondary }]}>CARDS</Text>
                </View>
                <View style={[styles.cardStatDivider, { backgroundColor: accentColor + '40' }]} />
                <View style={styles.cardStatItem}>
                  <Text style={[styles.cardStatValue, { color: accentColor }]}>
                    {friendCards.reduce((sum, card) => sum + (card.points || 0) * (card.copies || 1), 0).toLocaleString()}
                  </Text>
                  <Text style={[styles.cardStatLabel, { color: theme.textSecondary }]}>TOTAL POINTS</Text>
                </View>
              </View>

              {/* Cards Grid */}
              {loadingFriendCards ? (
                <View style={styles.modalLoadingContainer}>
                  <ActivityIndicator size="large" color={accentColor} />
                  <Text style={[styles.modalLoadingText, { color: accentColor }]}>
                    Loading collection...
                  </Text>
                </View>
              ) : friendCards.length === 0 ? (
                <View style={styles.modalEmptyContainer}>
                  <FontAwesome5 name="box-open" size={50} color={theme.textSecondary} />
                  <Text style={[styles.modalEmptyText, { color: theme.textSecondary }]}>No cards collected yet</Text>
                </View>
              ) : (
                <ScrollView 
                  style={styles.modalCardsScroll}
                  contentContainerStyle={styles.modalCardsGrid}
                  showsVerticalScrollIndicator={false}
                >
                  {friendCards.map((card, index) => (
                    <TouchableOpacity
                      key={`${card.id}-${index}`}
                      style={[
                        styles.modalCardContainer,
                        {
                          shadowColor: getRarityColor(card.rarity),
                          shadowOffset: { width: 0, height: 0 },
                          shadowOpacity: 0.8,
                          shadowRadius: 10,
                        }
                      ]}
                      onPress={() => handleCardPress(card)}
                      activeOpacity={0.8}
                    >
                      {card.image_url ? (
                        <Image 
                          source={{ uri: card.image_url }} 
                          style={styles.modalCardImage}
                          resizeMode="cover"
                        />
                      ) : (
                        <View style={[styles.modalCardImage, styles.modalCardPlaceholder]}>
                          <FontAwesome5 name="image" size={24} color="#555" />
                        </View>
                      )}
                      {card.copies > 1 && (
                        <View style={[styles.modalCopiesBadge, { backgroundColor: getRarityColor(card.rarity) }]}>
                          <Text style={styles.modalCopiesText}>×{card.copies}</Text>
                        </View>
                      )}
                      <View style={[styles.modalRarityIndicator, { backgroundColor: getRarityColor(card.rarity) }]} />
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>

        {/* Card Detail Modal */}
        <Modal
          visible={showCardDetail}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowCardDetail(false)}
        >
          <TouchableOpacity 
            style={styles.cardDetailOverlay}
            activeOpacity={1}
            onPress={() => setShowCardDetail(false)}
          >
            <View style={styles.cardDetailContainer}>
              {selectedCard && (
                <>
                  <Image
                    source={{ uri: selectedCard.image_url }}
                    style={styles.cardDetailImage}
                    resizeMode="contain"
                  />
                  <View style={[styles.cardDetailInfo, { borderColor: getRarityColor(selectedCard.rarity) }]}>
                    <Text style={[styles.cardDetailName, { color: getRarityColor(selectedCard.rarity) }]}>
                      {selectedCard.name}
                    </Text>
                    <View style={styles.cardDetailStats}>
                      <View style={styles.cardDetailStatItem}>
                        <FontAwesome5 name="gem" size={14} color={getRarityColor(selectedCard.rarity)} />
                        <Text style={[styles.cardDetailStatText, { color: getRarityColor(selectedCard.rarity) }]}>
                          {getRarityName(selectedCard.rarity)}
                        </Text>
                      </View>
                      <View style={styles.cardDetailStatItem}>
                        <FontAwesome5 name="bolt" size={14} color="#FFD700" />
                        <Text style={[styles.cardDetailStatText, { color: '#FFD700' }]}>
                          {selectedCard.points} PWR
                        </Text>
                      </View>
                      {selectedCard.copies > 1 && (
                        <View style={styles.cardDetailStatItem}>
                          <FontAwesome5 name="clone" size={14} color="#00ff88" />
                          <Text style={[styles.cardDetailStatText, { color: '#00ff88' }]}>
                            ×{selectedCard.copies}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                </>
              )}
            </View>
          </TouchableOpacity>
        </Modal>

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
                  borderColor: isPastelTheme ? '#6b3fa0' : accentColor,
                  backgroundColor: theme.cardBg,
                  shadowColor: isPastelTheme ? '#6b3fa0' : accentColor,
                  opacity: popupOpacity,
                  transform: [
                    { scale: popupScale },
                    { translateY: popupY },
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
              <View style={styles.slideProgressContainer}>
                {helpSlides.map((_, index) => (
                  <View
                    key={index}
                    style={[
                      styles.slideProgressDot,
                      {
                        backgroundColor: index === currentSlide ? (isPastelTheme ? '#6b3fa0' : accentColor) : theme.textSecondary + '50',
                        width: index === currentSlide ? 24 : 8,
                      }
                    ]}
                  />
                ))}
              </View>

              {/* Slide Content */}
              <ScrollView 
                style={styles.slideScrollContainer}
                contentContainerStyle={styles.slideContainer}
                showsVerticalScrollIndicator={false}
              >
                <View style={[styles.slideIconContainer, { borderColor: isPastelTheme ? '#6b3fa0' : accentColor, backgroundColor: theme.cardBg }]}>
                  <FontAwesome5 name={helpSlides[currentSlide].icon} size={32} color={isPastelTheme ? '#6b3fa0' : accentColor} />
                </View>

                <View style={[styles.titleBubble, { borderColor: isPastelTheme ? '#6b3fa0' : accentColor, backgroundColor: theme.cardBg }]}>
                  <Text style={[styles.slideTitle, { color: isPastelTheme ? '#6b3fa0' : accentColor }]}>
                    {helpSlides[currentSlide].title}
                  </Text>
                </View>

                <View style={[styles.descriptionBubble, { borderColor: (isPastelTheme ? '#6b3fa0' : accentColor) + '40', backgroundColor: theme.cardBg }]}>
                  <Text style={[styles.slideContent, { color: theme.textPrimary }]}>
                    {helpSlides[currentSlide].content}
                    {helpSlides[currentSlide].highlight && (
                      <Text style={[styles.highlightedText, { 
                        color: isPastelTheme ? '#6b3fa0' : accentColor,
                      }]}>
                        {' '}{helpSlides[currentSlide].highlight}
                      </Text>
                    )}
                  </Text>
                </View>

                {/* Rarity Legend for Level Up slide */}
                {helpSlides[currentSlide].showRarityLegend && (
                  <View style={styles.rarityLegend}>
                    <View style={styles.rarityLegendRow}>
                      <View style={[styles.rarityColorBox, { backgroundColor: '#999999', shadowColor: '#999999' }]} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>1★ Common</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <View style={[styles.rarityColorBox, { backgroundColor: '#00ff88', shadowColor: '#00ff88' }]} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>2★ Uncommon</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <View style={[styles.rarityColorBox, { backgroundColor: '#4d94ff', shadowColor: '#4d94ff' }]} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>3★ Rare</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <View style={[styles.rarityColorBox, { backgroundColor: '#9d4edd', shadowColor: '#9d4edd' }]} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>4★ Epic</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <View style={[styles.rarityColorBox, { backgroundColor: '#FFD700', shadowColor: '#FFD700' }]} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>5★ Legendary</Text>
                    </View>
                  </View>
                )}

                {/* Bonuses for Card Vault Bonuses slide */}
                {helpSlides[currentSlide].showBonuses && (
                  <View style={styles.rarityLegend}>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="layer-group" size={14} color={isPastelTheme ? '#6b3fa0' : accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>Collecting sets</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="star" size={14} color={isPastelTheme ? '#6b3fa0' : accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>Top star card hunter (most 3★ or 4★)</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="clone" size={14} color={isPastelTheme ? '#6b3fa0' : accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>3+ copies of the same card</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="plus-circle" size={14} color={isPastelTheme ? '#6b3fa0' : accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>And more coming!</Text>
                    </View>
                  </View>
                )}
              </ScrollView>

              {/* Navigation Buttons */}
              <View style={styles.slideNavigation}>
                <TouchableOpacity
                  style={[
                    styles.slideNavButton,
                    {
                      borderColor: currentSlide > 0 ? (isPastelTheme ? '#6b3fa0' : accentColor) : theme.textSecondary + '40',
                      backgroundColor: theme.cardBg,
                      opacity: currentSlide > 0 ? 1 : 0.3,
                    }
                  ]}
                  onPress={prevSlide}
                  disabled={currentSlide === 0}
                >
                  <FontAwesome5 
                    name="chevron-left" 
                    size={16} 
                    color={currentSlide > 0 ? (isPastelTheme ? '#6b3fa0' : accentColor) : theme.textPrimary} 
                  />
                  <Text style={[
                    styles.slideNavButtonText,
                    { color: currentSlide > 0 ? (isPastelTheme ? '#6b3fa0' : accentColor) : theme.textPrimary }
                  ]}>
                    PREV
                  </Text>
                </TouchableOpacity>

                <Text style={[styles.slideCounter, { color: isPastelTheme ? '#6b3fa0' : accentColor }]}>
                  {currentSlide + 1} / {helpSlides.length}
                </Text>

                <TouchableOpacity
                  style={[
                    styles.slideNavButton,
                    {
                      borderColor: currentSlide < helpSlides.length - 1 ? (isPastelTheme ? '#6b3fa0' : accentColor) : theme.textSecondary + '40',
                      backgroundColor: theme.cardBg,
                      opacity: currentSlide < helpSlides.length - 1 ? 1 : 0.3,
                    }
                  ]}
                  onPress={nextSlide}
                  disabled={currentSlide === helpSlides.length - 1}
                >
                  <Text style={[
                    styles.slideNavButtonText,
                    { color: currentSlide < helpSlides.length - 1 ? (isPastelTheme ? '#6b3fa0' : accentColor) : theme.textPrimary }
                  ]}>
                    NEXT
                  </Text>
                  <FontAwesome5 
                    name="chevron-right" 
                    size={16} 
                    color={currentSlide < helpSlides.length - 1 ? (isPastelTheme ? '#6b3fa0' : accentColor) : theme.textPrimary} 
                  />
                </TouchableOpacity>
              </View>
            </Animated.View>
          </TouchableOpacity>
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
    paddingHorizontal: 20,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 12,
    backgroundColor: 'rgba(26, 26, 26, 0.85)',
    gap: 12,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  headerRightButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
    gap: 12,
  },
  headerIconButton: {
    padding: 4,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: theme.fontSizes.medium,
    fontFamily: theme.fonts.body,
    letterSpacing: 1,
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
    alignSelf: 'center',
  },
  timerLabel: {
    color: '#aaa',
    fontSize: 12,
  },
  timerValue: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 1,
  },
  instantRefreshButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  userRankCard: {
    marginBottom: 16,
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  userRankInfo: {
    alignItems: 'center',
  },
  userRankLabel: {
    fontSize: theme.fontSizes.small,
    fontFamily: theme.fonts.body,
    marginBottom: 4,
  },
  userRankNumber: {
    fontSize: 28,
    fontFamily: theme.fonts.heading,
  },
  userRankRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  userRankChange: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    gap: 4,
  },
  flatListContent: {
    paddingBottom: 100,
  },
  leaderboardCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderRadius: 10,
  },
  rankingLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  rankingBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  rankingBadgeText: {
    fontSize: 14,
    fontFamily: theme.fonts.heading,
    color: theme.colors.text,
  },
  rankingInfo: {
    flex: 1,
    marginRight: 8,
  },
  rankingUsername: {
    fontSize: 12,
    fontFamily: theme.fonts.heading,
    letterSpacing: 0.5,
  },
  rankingLevel: {
    fontSize: 10,
    fontFamily: theme.fonts.body,
    letterSpacing: 0.3,
    marginTop: 2,
  },
  previewCardsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  previewCard: {
    width: 28,
    height: 40,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: '#1a1a2e',
  },
  previewCardImage: {
    width: '100%',
    height: '100%',
  },
  previewCardPlaceholder: {
    backgroundColor: '#1a1a2e',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewCardRarityBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 2,
  },
  tapToViewText: {
    fontSize: 9,
    color: 'rgba(255,255,255,0.5)',
    marginLeft: 3,
  },
  tapToViewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  rankingRight: {
    alignItems: 'flex-end',
    marginLeft: 8,
  },
  rankingStat: {
    fontSize: 14,
    fontFamily: theme.fonts.heading,
  },
  rankChangeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    marginTop: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    minWidth: 36,
  },
  rankChangeText: {
    fontSize: 11,
    fontFamily: 'Orbitron_900Black',
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  loadingMoreContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  loadingMoreText: {
    marginLeft: 8,
    fontSize: theme.fontSizes.small,
    fontFamily: theme.fonts.body,
  },
  endOfListContainer: {
    padding: 16,
    alignItems: 'center',
  },
  endOfListText: {
    fontSize: theme.fontSizes.small,
    fontFamily: theme.fonts.body,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    fontSize: theme.fontSizes.medium,
    fontFamily: theme.fonts.body,
    textAlign: 'center',
  },
  // Friend Card Vault Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContainer: {
    width: SCREEN_WIDTH - 32,
    maxHeight: SCREEN_HEIGHT * 0.8,
    backgroundColor: '#0a0a0a',
    borderRadius: 16,
    borderWidth: 2,
    overflow: 'hidden',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
  },
  modalHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: theme.fonts.heading,
    letterSpacing: 1,
  },
  closeButton: {
    padding: 8,
  },
  cardStatsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 12,
    marginHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  cardStatItem: {
    alignItems: 'center',
    flex: 1,
  },
  cardStatValue: {
    fontSize: 22,
    fontFamily: theme.fonts.heading,
    fontWeight: '700',
  },
  cardStatLabel: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.6)',
    marginTop: 2,
    letterSpacing: 1,
  },
  cardStatDivider: {
    width: 1,
    height: 30,
  },
  modalLoadingContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalLoadingText: {
    marginTop: 12,
    fontSize: 14,
    fontFamily: theme.fonts.body,
  },
  modalEmptyContainer: {
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalEmptyText: {
    marginTop: 12,
    fontSize: 14,
    color: '#666',
    fontFamily: theme.fonts.body,
  },
  modalCardsScroll: {
    flex: 1,
  },
  modalCardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingBottom: 20,
    justifyContent: 'flex-start',
  },
  modalCardContainer: {
    width: (SCREEN_WIDTH - 80) / 3,
    aspectRatio: 0.7,
    marginHorizontal: 4,
    marginBottom: 10,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  modalCardImage: {
    width: '100%',
    height: '100%',
  },
  modalCardPlaceholder: {
    backgroundColor: '#1a1a2e',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCopiesBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  modalCopiesText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  modalRarityIndicator: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
  },
  // Card Detail Modal Styles
  cardDetailOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardDetailContainer: {
    alignItems: 'center',
    padding: 20,
  },
  cardDetailImage: {
    width: SCREEN_WIDTH * 0.75,
    height: SCREEN_WIDTH * 1.05,
    borderRadius: 12,
  },
  cardDetailInfo: {
    marginTop: 16,
    padding: 16,
    backgroundColor: 'rgba(0,0,0,0.8)',
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    minWidth: 200,
  },
  cardDetailName: {
    fontSize: 18,
    fontFamily: theme.fonts.heading,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 12,
  },
  cardDetailStats: {
    flexDirection: 'row',
    gap: 20,
  },
  cardDetailStatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardDetailStatText: {
    fontSize: 12,
    fontFamily: theme.fonts.body,
    fontWeight: '600',
  },
  // Mini Vault Styles (5x5 Grid)
  miniVaultContainer: {
    borderWidth: 2,
    borderTopWidth: 0,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  miniVaultLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 10,
  },
  miniVaultLoadingText: {
    fontSize: 12,
    fontWeight: '600',
  },
  miniVaultEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 8,
  },
  miniVaultEmptyText: {
    fontSize: 12,
    color: '#666',
  },
  miniVaultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 10,
  },
  miniVaultTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  swipeHint: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.4)',
    fontWeight: '600',
    marginLeft: 8,
  },
  miniVaultScrollView: {
    flexGrow: 0,
  },
  miniVaultScrollContent: {
    alignItems: 'flex-start',
  },
  miniVaultPage: {
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  miniVaultGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 4,
  },
  pageIndicator: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 10,
    letterSpacing: 1,
  },
  miniCard: {
    borderRadius: 4,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#1a1a2e',
  },
  miniCardImage: {
    width: '100%',
    height: '100%',
  },
  miniCardPlaceholder: {
    backgroundColor: '#1a1a2e',
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniCopiesBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    paddingHorizontal: 3,
    paddingVertical: 1,
    borderRadius: 6,
  },
  miniCopiesText: {
    color: '#fff',
    fontSize: 7,
    fontWeight: '700',
  },
  miniRarityBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 2,
  },
  lockedOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 4,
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
  slideProgressContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  slideProgressDot: {
    height: 8,
    borderRadius: 4,
  },
  slideScrollContainer: {
    flexGrow: 1,
    marginBottom: 15,
  },
  slideContainer: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  slideIconContainer: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 3,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  titleBubble: {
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
  descriptionBubble: {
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
  slideTitle: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  slideContent: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  highlightedText: {
    fontWeight: '600',
  },
  slideNavigation: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  slideNavButton: {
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
  slideNavButtonText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  slideCounter: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 1,
  },
  rarityLegend: {
    marginTop: 8,
    gap: 5,
    width: '100%',
    paddingHorizontal: 10,
  },
  rarityLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  rarityColorBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 6,
  },
  rarityLegendText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
});
