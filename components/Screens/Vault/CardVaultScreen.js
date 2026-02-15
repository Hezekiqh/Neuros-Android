import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions, Image, Alert } from 'react-native';
import { useBackground } from '../../BackgroundContext';
import { useCards } from '../../../CardContext';
import { useUser } from '../../UserContext';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../Superbase/supabaseClient';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function CardVaultScreen({ navigation, route }) {
  const { currentBackground } = useBackground();
  const { profile } = useUser();
  
  // Get cards from Supabase via CardContext
  const { userCards, stats, isLoading: cardsLoading, getFilteredCards } = useCards();
  
  // Get params from navigation
  const initialFilter = route?.params?.filter || 'all';
  const initialSort = route?.params?.sortBy || 'rarity';
  const equipMode = route?.params?.equipMode || false;
  const attributeId = route?.params?.attributeId;
  
  const [sortBy, setSortBy] = useState(initialSort);
  const [filterDropdownOpen, setFilterDropdownOpen] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState(initialFilter);
  const [globalRank, setGlobalRank] = useState(null);
  const [totalCardsInDB, setTotalCardsInDB] = useState(49);
  const [userUniqueCards, setUserUniqueCards] = useState(0);

  const showDropRatesHelp = () => {
    Alert.alert(
      '📊 Card Drop Rates',
      '════════════════════\n\n' +
      'FREE VERSION:\n' +
      '• Common: 60%\n' +
      '• Uncommon: 25%\n' +
      '• Rare: 10%\n' +
      '• Epic: 4%\n' +
      '• Legendary: 1%\n\n' +
      '════════════════════\n\n' +
      'PREMIUM VERSION:\n' +
      '• Common: 25%\n' +
      '• Uncommon: 20%\n' +
      '• Rare: 20%\n' +
      '• Epic: 10%\n' +
      '• Legendary: 5%\n\n' +
      '════════════════════\n\n' +
      '💎 Premium members get significantly better chances for rare, epic, and legendary cards!',
      [{ text: 'Got it!' }]
    );
  };

  const sortOptions = [
    { id: 'rarity', label: 'RARITY', icon: 'star' },
    { id: 'copies', label: 'COPIES OWNED', icon: 'copy' },
    { id: 'circulation', label: 'CIRCULATION', icon: 'globe' },
    { id: 'name', label: 'NAME (A-Z)', icon: 'text' },
  ];

  const filterOptions = [
    { id: 'all', label: 'ALL CARDS' },
    { id: 'legendary', label: 'LEGENDARY (5Ã¢Ëœâ€¦)' },
    { id: 'epic', label: 'EPIC (4Ã¢Ëœâ€¦)' },
    { id: 'rare', label: 'RARE (3Ã¢Ëœâ€¦)' },
    { id: 'uncommon', label: 'UNCOMMON (2Ã¢Ëœâ€¦)' },
    { id: 'common', label: 'COMMON (1Ã¢Ëœâ€¦)' },
  ];

  // Load global rank when profile is available
  useEffect(() => {
    const loadGlobalRank = async () => {
      if (!profile?.id) return;
      
      try {
        // First, get the top 20 leaderboard to see if user is in it
        const { data: leaderboardData, error: leaderboardError } = await supabase
          .from('profiles')
          .select('id, username, card_score')
          .order('card_score', { ascending: false })
          .limit(20);

        if (leaderboardError) throw leaderboardError;

        // Check if user is in top 20
        const userInLeaderboard = leaderboardData?.findIndex(user => user.id === profile.id);
        
        let actualUserRanking;

        if (userInLeaderboard !== -1) {
          // User is in top 20, use their position from leaderboard
          actualUserRanking = userInLeaderboard + 1;
        } else {
          // User NOT in top 20, calculate their position
          const { count: betterPlayers, error: rankError } = await supabase
            .from('profiles')
            .select('*', { count: 'exact', head: true })
            .gt('card_score', profile.card_score || 0);

          if (rankError) throw rankError;

          actualUserRanking = (betterPlayers || 0) + 1;
        }

        setGlobalRank(actualUserRanking);
      } catch (error) {
        console.error('âŒ Error loading global rank:', error);
      }
    };

    loadGlobalRank();
  }, [profile?.card_score, profile?.id]);

  // Load total cards from database and user's unique cards
  useEffect(() => {
    const loadCardStats = async () => {
      if (!profile?.id) return;
      
      try {
        // Get total number of cards in the database
        const { count: totalCards, error: countError } = await supabase
          .from('cards')
          .select('*', { count: 'exact', head: true });

        if (countError) throw countError;
        
        setTotalCardsInDB(totalCards || 0);
        
        // Get user's unique cards count
        const { count: uniqueCards, error: uniqueError } = await supabase
          .from('user_cards')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', profile.id);

        if (uniqueError) throw uniqueError;
        
        setUserUniqueCards(uniqueCards || 0);
        
      } catch (error) {
        console.error('âŒ Error loading card stats:', error);
      }
    };

    loadCardStats();
  }, [profile?.id]);

  // Use getFilteredCards from context with memoization
  const sortedCards = React.useMemo(() => {
    const result = getFilteredCards(selectedFilter, sortBy);
    if (result.length > 0) {
    }
    return result;
  }, [selectedFilter, sortBy, userCards]);

  const getRarityColor = (rarity) => {
    switch(rarity) {
      case 5: return '#FFD700'; // Gold - Legendary
      case 4: return '#9d4edd'; // Purple - Epic
      case 3: return '#4d94ff'; // Blue - Rare
      case 2: return '#00ff88'; // Green - Uncommon
      case 1: return '#999999'; // Gray - Common
      default: return '#ffffff';
    }
  };

  const handleCardSelect = async (card) => {

    if (equipMode && attributeId) {
      try {
        // Load current equipped cards
        const stored = await AsyncStorage.getItem('equippedCards');
        const equippedCards = stored ? JSON.parse(stored) : {};
        
        // Equip the card to the attribute
        equippedCards[attributeId] = {
          id: card.id,
          name: card.name,
          image_url: card.image_url,
          rarity: card.rarity
        };
        
        // Save to storage
        await AsyncStorage.setItem('equippedCards', JSON.stringify(equippedCards));
        
        
        // Navigate back
        navigation.goBack();
      } catch (error) {
        console.error('Ã¢ÂÅ’ Error equipping card:', error);
        Alert.alert('Error', 'Failed to equip card');
      }
    }
  };

  // Show loading state
  if (cardsLoading) {
    return (
      <DynamicBackgroundWrapper>
        <View style={[styles.screen, { justifyContent: 'center', alignItems: 'center' }]}>
          <Text style={[styles.title, { color: currentBackground.accentColor }]}>
            LOADING CARDS...
          </Text>
        </View>
      </DynamicBackgroundWrapper>
    );
  }

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity 
              onPress={() => navigation?.goBack()} 
              style={styles.backButton}
            >
              <Ionicons name="arrow-back" size={24} color={currentBackground.accentColor} />
            </TouchableOpacity>
            <View style={styles.headerCenter}>
            </View>
            <TouchableOpacity 
              onPress={showDropRatesHelp}
              style={styles.helpButton}
            >
              <Ionicons name="help-circle" size={24} color={currentBackground.accentColor} />
            </TouchableOpacity>
          </View>

          {/* Stats Summary */}
          <View style={styles.statsContainer}>
            <View style={[styles.statBox, { borderColor: currentBackground.accentColor + '40' }]}>
              <Ionicons name="trophy" size={20} color={currentBackground.accentColor} style={{ marginBottom: 4 }} />
              <Text style={[styles.statValue, { color: currentBackground.accentColor }]}>
                {globalRank !== null ? `#${globalRank}` : '---'}
              </Text>
              <Text style={[styles.statLabel, { color: currentBackground.accentColor + '80' }]}>
                GLOBAL{'\n'}RANK
              </Text>
            </View>
            <View style={[styles.statBox, { borderColor: currentBackground.accentColor + '40' }]}>
              <Ionicons name="albums" size={20} color={currentBackground.accentColor} style={{ marginBottom: 4 }} />
              <Text style={[styles.statValue, { color: currentBackground.accentColor }]}>
                {userUniqueCards}/{totalCardsInDB}
              </Text>
              <Text style={[styles.statLabel, { color: currentBackground.accentColor + '80' }]}>
                COLLECTION
              </Text>
            </View>
            <View style={[styles.statBox, { borderColor: currentBackground.accentColor + '40' }]}>
              <Ionicons name="checkmark-circle" size={20} color={currentBackground.accentColor} style={{ marginBottom: 4 }} />
              <Text style={[styles.statValue, { color: currentBackground.accentColor }]}>
                {totalCardsInDB > 0 ? Math.round((userUniqueCards / totalCardsInDB) * 100) : 0}%
              </Text>
              <Text style={[styles.statLabel, { color: currentBackground.accentColor + '80' }]}>
                COMPLETE
              </Text>
            </View>
          </View>

          {/* Controls */}
          <View style={styles.controls}>
            {/* Filter Dropdown */}
            <View style={styles.filterContainer}>
              <TouchableOpacity 
                style={[styles.filterButton, { borderColor: currentBackground.accentColor + '60' }]}
                onPress={() => setFilterDropdownOpen(!filterDropdownOpen)}
              >
                <Ionicons name="filter" size={16} color={currentBackground.accentColor} />
                <Text style={[styles.filterText, { color: currentBackground.accentColor }]}>
                  {filterOptions.find(f => f.id === selectedFilter)?.label}
                </Text>
                <Ionicons 
                  name={filterDropdownOpen ? "chevron-up" : "chevron-down"} 
                  size={16} 
                  color={currentBackground.accentColor} 
                />
              </TouchableOpacity>

              {filterDropdownOpen && (
                <View style={[styles.dropdown, { borderColor: currentBackground.accentColor + '60' }]}>
                  {filterOptions.map(option => (
                    <TouchableOpacity
                      key={option.id}
                      style={[
                        styles.dropdownOption,
                        selectedFilter === option.id && { backgroundColor: currentBackground.accentColor + '20' }
                      ]}
                      onPress={() => {
                        setSelectedFilter(option.id);
                        setFilterDropdownOpen(false);
                      }}
                    >
                      <Text style={[
                        styles.dropdownText,
                        { color: currentBackground.accentColor },
                        selectedFilter === option.id && { fontWeight: '700' }
                      ]}>
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            {/* Sort Buttons */}
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false}
              style={styles.sortScroll}
              contentContainerStyle={styles.sortContainer}
            >
              {sortOptions.map(option => (
                <TouchableOpacity
                  key={option.id}
                  style={[
                    styles.sortButton,
                    { 
                      backgroundColor: sortBy === option.id 
                        ? currentBackground.accentColor + '30'
                        : 'rgba(0,30,60,0.5)',
                      borderColor: sortBy === option.id 
                        ? currentBackground.accentColor
                        : currentBackground.accentColor + '40'
                    }
                  ]}
                  onPress={() => setSortBy(option.id)}
                >
                  <Ionicons 
                    name={option.icon} 
                    size={14} 
                    color={sortBy === option.id 
                      ? currentBackground.accentColor 
                      : currentBackground.accentColor + '80'
                    }
                  />
                  <Text style={[
                    styles.sortText,
                    { 
                      color: sortBy === option.id 
                        ? currentBackground.accentColor 
                        : currentBackground.accentColor + '80'
                    }
                  ]}>
                    {option.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Card Grid */}
          <View style={styles.cardGrid}>
            {sortedCards.length === 0 ? (
              <View style={styles.emptyState}>
                <MaterialCommunityIcons 
                  name="cards-outline" 
                  size={64} 
                  color={currentBackground.accentColor + '40'} 
                />
                <Text style={[styles.emptyText, { color: currentBackground.accentColor }]}>
                  No cards yet
                </Text>
                <Text style={[styles.emptySubtext, { color: currentBackground.accentColor + '80' }]}>
                  Level up to earn your first card!
                </Text>
              </View>
            ) : (
              sortedCards.map(card => (
                <TouchableOpacity
                  key={card.id}
                  style={styles.cardContainer}
                  activeOpacity={0.8}
                  onPress={() => equipMode ? handleCardSelect(card) : null}
                >
                  {/* Full Card Image - No cropping */}
                  {card.image_url ? (
                    <Image 
                      source={{ uri: card.image_url }}
                      style={styles.fullCardImage}
                      resizeMode="contain"
                    />
                  ) : (
                    <View style={styles.cardImagePlaceholder}>
                      <MaterialCommunityIcons 
                        name="cards" 
                        size={64} 
                        color={currentBackground.accentColor + '40'} 
                      />
                      <Text style={[styles.noImageText, { color: currentBackground.accentColor + '60' }]}>
                        NO IMAGE
                      </Text>
                    </View>
                  )}

                  {/* Copies Badge - Only show if more than 1 copy */}
                  {card.copies > 1 && (
                    <View style={[styles.copiesBadge, { backgroundColor: currentBackground.accentColor }]}>
                      <Text style={styles.copiesBadgeText}>Ãƒâ€”{card.copies}</Text>
                    </View>
                  )}

                  {/* Equip Mode Overlay */}
                  {equipMode && (
                    <View style={styles.equipOverlay}>
                      <View style={[styles.equipButton, { backgroundColor: currentBackground.accentColor }]}>
                        <Text style={styles.equipButtonText}>EQUIP</Text>
                      </View>
                    </View>
                  )}
                </TouchableOpacity>
              ))
            )}
          </View>
        </ScrollView>
      </View>
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  container: {
    padding: 16,
    paddingTop: 16,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    marginTop: 59,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerRight: {
    width: 40,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 1,
  },
  subtitle: {
    fontSize: 12,
    letterSpacing: 1,
    marginTop: 2,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(0,30,60,0.5)',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
  },
  statValue: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 9,
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  controls: {
    marginBottom: 16,
  },
  filterContainer: {
    marginBottom: 12,
    zIndex: 1000,
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: 'rgba(0,30,60,0.8)',
    borderRadius: 8,
    borderWidth: 2,
  },
  filterText: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
    flex: 1,
    textAlign: 'center',
  },
  dropdown: {
    position: 'absolute',
    top: 50,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,20,40,0.98)',
    borderRadius: 8,
    borderWidth: 2,
    overflow: 'hidden',
  },
  dropdownOption: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  dropdownText: {
    fontSize: 13,
    letterSpacing: 0.5,
  },
  sortScroll: {
    flexGrow: 0,
  },
  sortContainer: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 2,
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  sortText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  cardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'space-between',
  },
  emptyState: {
    width: '100%',
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
  },
  cardContainer: {
    width: '48%',
    backgroundColor: 'rgba(0,30,60,0.3)',
    borderRadius: 12,
    borderWidth: 0,
    padding: 8,
    position: 'relative',
    aspectRatio: 0.7,
  },
  fullCardImage: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  cardImagePlaceholder: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  noImageText: {
    fontSize: 12,
    marginTop: 12,
    fontWeight: '600',
  },
  copiesBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 5,
  },
  copiesBadgeText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '700',
  },
  equipOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  equipButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  equipButtonText: {
    color: '#000',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1,
  },
});