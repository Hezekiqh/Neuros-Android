import React, { useState, useEffect, useMemo } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Image,
  Modal,
  Dimensions,
  ActivityIndicator,
  TextInput 
} from 'react-native';
import { useBackground } from '../../BackgroundContext';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { useCards } from '../../../CardContext';
import { FontAwesome5 } from '@expo/vector-icons';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export default function CommunityScreen({ navigation }) {
  const { currentBackground, theme: bgTheme } = useBackground();
  
  // Get theme with fallback
  const theme = bgTheme || {
    cardBg: 'rgba(0, 0, 0, 0.6)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    textPrimary: '#ffffff',
    textSecondary: '#888888',
  };
  
  // Detect light themes (Pastel Dreams and Minimal White)
  const isPastelTheme = currentBackground?.id === 'pastel';
  const isMinimalWhite = currentBackground?.id === 'minimalWhite';
  const isLightTheme = isPastelTheme || isMinimalWhite;
  
  // Get accent color
  const accentColor = currentBackground?.accentColor || '#00d9ff';
  
  const { userCards, loadUserCards } = useCards();
  const [loading, setLoading] = useState(true);
  const [selectedCard, setSelectedCard] = useState(null);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('rarity'); // name, rarity, duplicates, power
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    loadCards();
  }, []);

  const loadCards = async () => {
    try {
      setLoading(true);
      await loadUserCards();
    } catch (error) {
      console.error('Error loading cards:', error);
    } finally {
      setLoading(false);
    }
  };

  const getRarityColor = (rarity) => {
    // Handle numeric rarity (1-5) from database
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
    
    // Fallback for text-based rarity (backward compatibility)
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

  const getRarityValue = (rarity) => {
    // If rarity is already a number, return it directly
    if (typeof rarity === 'number') {
      return rarity;
    }
    
    // Fallback for text-based rarities
    const values = {
      common: 1,
      uncommon: 2,
      rare: 3,
      epic: 4,
      legendary: 5,
      mythic: 6
    };
    return values[rarity?.toLowerCase ? rarity.toLowerCase() : 'common'] || 0;
  };

  const getRarityGlow = (rarity) => {
    const color = getRarityColor(rarity);
    return {
      shadowColor: color,
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.8,
      shadowRadius: 15,
      elevation: 10
    };
  };

  const handleCardPress = (card) => {
    setSelectedCard(card);
    setShowFullscreen(true);
  };

  // Filter and sort cards with useMemo for optimization
  const filteredCards = useMemo(() => {
    
    let filtered = [...userCards];
    
    // Search filter
    if (searchQuery) {
      filtered = filtered.filter(item => {
        return item.name?.toLowerCase().includes(searchQuery.toLowerCase());
      });
    }
    
    // Sorting
    filtered.sort((a, b) => {
      switch(sortBy) {
        case 'name':
          return (a.name || '').localeCompare(b.name || '');
        case 'rarity':
          // Both cards already have numeric rarity directly
          return (b.rarity || 0) - (a.rarity || 0); // Descending (highest first)
        case 'duplicates':
          return (b.copies || 1) - (a.copies || 1);
        case 'power':
          // Both cards already have points directly
          const powerA = a.points || 0;
          const powerB = b.points || 0;
          return powerB - powerA; // Descending (highest first)
        default:
          return 0;
      }
    });
    
    return filtered;
  }, [userCards, searchQuery, sortBy]);

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.screen}>
        {/* Back Button */}
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => navigation.goBack()}
        >
          <FontAwesome5 name="arrow-left" size={20} color={'#fff'} />
        </TouchableOpacity>

        <ScrollView contentContainerStyle={styles.container}>
          <Text style={styles.title}>
            CARD VAULT
          </Text>
          {/* REMOVED: Subtitle displaying X OF Y CARDS */}

          {/* Card Vault Stats - Simple Display (Only Collection and Complete remain) */}
          <View style={[styles.vaultStatsContainer, { borderColor: '#fff' + '20' }]}>
            
            {/* COLLECTION Stat Item */}
            <View style={styles.statItem}>
              <View style={styles.statIconContainer}>
                <FontAwesome5 name="layer-group" size={14} color={'#fff'} />
              </View>
              <View style={styles.statDetails}>
                <Text style={[styles.statItemLabel, { color: '#fff' + '60' }]}>
                  COLLECTION
                </Text>
                <Text style={styles.statItemValue}>
                  {userCards.length}/49
                </Text>
              </View>
            </View>

            <View style={[styles.statDivider, { backgroundColor: '#fff' + '20' }]} />

            {/* COMPLETE Percentage Stat Item */}
            <View style={styles.statItem}>
              <View style={styles.statIconContainer}>
                <FontAwesome5 name="percentage" size={14} color={'#fff'} />
              </View>
              <View style={styles.statDetails}>
                <Text style={[styles.statItemLabel, { color: '#fff' + '60' }]}>
                  COMPLETE
                </Text>
                <Text style={styles.statItemValue}>
                  {Math.round((userCards.length / 49) * 100)}%
                </Text>
              </View>
            </View>
          </View>

          {/* Search Bar */}
          <View style={[styles.searchContainer, { borderColor: '#fff' + '40' }]}>
            <FontAwesome5 name="search" size={16} color={'#fff' + '60'} />
            <TextInput
              style={[styles.searchInput, { color: '#fff' }]}
              placeholder="Search cards..."
              placeholderTextColor={'#fff' + '40'}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <FontAwesome5 name="times" size={16} color={'#fff' + '60'} />
              </TouchableOpacity>
            )}
          </View>

          {/* Sort Toggle Button */}
          <TouchableOpacity 
            style={[styles.filterButton, { borderColor: accentColor + '40', backgroundColor: theme.cardBg }]}
            onPress={() => setShowFilters(!showFilters)}
          >
            <FontAwesome5 name="sort" size={14} color={theme.textPrimary} />
            <Text style={[styles.filterButtonText, { color: '#FFFFFF' }]}>
              SORT BY: {sortBy.toUpperCase()}
            </Text>
            <FontAwesome5 
              name={showFilters ? "chevron-up" : "chevron-down"} 
              size={14} 
              color={'#FFFFFF'} 
            />
          </TouchableOpacity>

          {/* Sort Options */}
          {showFilters && (
            <View style={[styles.filtersContainer, { borderColor: '#fff' + '20' }]}>
              <View style={styles.sortRow}>
                {[
                  { id: 'rarity', label: 'RARITY', icon: 'gem' },
                  { id: 'name', label: 'NAME', icon: 'sort-alpha-down' },
                  { id: 'duplicates', label: 'COPIES', icon: 'clone' },
                  { id: 'power', label: 'POWER', icon: 'bolt' }
                ].map(sort => (
                  <TouchableOpacity
                    key={sort.id}
                    style={[
                      styles.sortButton,
                      {
                        backgroundColor: sortBy === sort.id ? '#fff' + '20' : 'rgba(0,0,0,0.3)',
                        borderColor: sortBy === sort.id ? '#fff' : '#fff' + '40'
                      }
                    ]}
                    onPress={() => setSortBy(sort.id)}
                  >
                    <FontAwesome5 
                      name={sort.icon} 
                      size={12} 
                      color={sortBy === sort.id ? '#fff' : '#fff' + '60'} 
                    />
                    <Text style={[
                      styles.sortButtonText,
                      { color: sortBy === sort.id ? '#fff' : '#fff' + '60' }
                    ]}>
                      {sort.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={'#fff'} />
              <Text style={[styles.loadingText, { color: '#fff' }]}>
                Loading Collection...
              </Text>
            </View>
          ) : filteredCards.length === 0 ? (
            <View style={styles.emptyContainer}>
              {userCards.length === 0 ? (
                <>
                  <FontAwesome5 name="box-open" size={60} color={'#fff' + '40'} />
                  <Text style={[styles.emptyText, { color: '#fff' }]}>
                    No cards yet!
                  </Text>
                  <Text style={[styles.emptySubtext, { color: '#fff' + '60' }]}>
                    Level up to earn card packs
                  </Text>
                </>
              ) : (
                <>
                  <FontAwesome5 name="search" size={60} color={'#fff' + '40'} />
                  <Text style={[styles.emptyText, { color: '#fff' }]}>
                    No cards found
                  </Text>
                  <Text style={[styles.emptySubtext, { color: '#fff' + '60' }]}>
                    Try adjusting your filters or search
                  </Text>
                </>
              )}
            </View>
          ) : (
            <View style={styles.cardsGrid}>
              {filteredCards.map((card, index) => {
                if (!card) return null;
                
                return (
                  <TouchableOpacity
                    key={`${card.id}-${index}`}
                    style={[
                      styles.cardContainer,
                      getRarityGlow(card.rarity)
                    ]}
                    onPress={() => handleCardPress(card)}
                    activeOpacity={0.8}
                  >
                    {card.image_url ? (
                      <Image 
                        source={{ uri: card.image_url }} 
                        style={styles.cardImage}
                        resizeMode="cover"
                        defaultSource={{ uri: 'https://via.placeholder.com/150x210/1a1a2e/16213e?text=NO+IMAGE' }}
                      />
                    ) : (
                      <View style={[styles.cardImage, { backgroundColor: '#1a1a2e', justifyContent: 'center', alignItems: 'center' }]}>
                        <FontAwesome5 name="image" size={30} color="#666" />
                      </View>
                    )}
                    {card.copies > 1 && (
                      <View style={[styles.copiesContainer, { backgroundColor: getRarityColor(card.rarity) }]}>
                        <Text style={styles.copiesText}>×{card.copies}</Text>
                      </View>
                    )}
                    <View style={[styles.rarityIndicator, { backgroundColor: getRarityColor(card.rarity) }]} />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </ScrollView>

        {/* Fullscreen Card Modal */}
        <Modal
          visible={showFullscreen}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setShowFullscreen(false)}
        >
          <TouchableOpacity 
            style={styles.fullscreenOverlay} 
            activeOpacity={1}
            onPress={() => setShowFullscreen(false)}
          >
            <View style={styles.fullscreenContainer}>
              {selectedCard && (
                <>
                  <Image
                    source={{ uri: selectedCard.image_url }}
                    style={styles.fullscreenImage}
                    resizeMode="contain"
                    defaultSource={{ uri: 'https://via.placeholder.com/400x560/1a1a2e/16213e?text=NO+IMAGE' }}
                  />
                  {!selectedCard.image_url && (
                    <View style={[styles.fullscreenImage, { backgroundColor: '#1a1a2e', justifyContent: 'center', alignItems: 'center' }]}>
                      <FontAwesome5 name="image" size={60} color="#666" />
                      <Text style={{ color: '#666', marginTop: 10 }}>No Image Available</Text>
                    </View>
                  )}
                  <View style={[styles.fullscreenInfo, { backgroundColor: 'rgba(0,0,0,0.8)' }]}>
                    <Text style={[styles.fullscreenName, { color: getRarityColor(selectedCard.rarity) }]}>
                      {selectedCard.name}
                    </Text>
                    {selectedCard.rarity && (
                      <Text style={[styles.fullscreenRarity, { color: getRarityColor(selectedCard.rarity) }]}>
                        {typeof selectedCard.rarity === 'number' 
                          ? `${selectedCard.rarity}★ ${['', 'COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'][selectedCard.rarity] || ''}`
                          : selectedCard.rarity.toUpperCase()
                        }
                      </Text>
                    )}
                    {selectedCard.points && (
                      <Text style={styles.fullscreenPower}>
                        Power: {selectedCard.points}
                      </Text>
                    )}
                    {selectedCard.description && (
                      <Text style={styles.fullscreenDescription}>
                        {selectedCard.description}
                      </Text>
                    )}
                  </View>
                  <TouchableOpacity 
                    style={styles.closeButton}
                    onPress={() => setShowFullscreen(false)}
                  >
                    <FontAwesome5 name="times" size={24} color="#fff" />
                  </TouchableOpacity>
                </>
              )}
            </View>
          </TouchableOpacity>
        </Modal>
      </View>
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  screen: { 
    flex: 1,
    backgroundColor: '#000',
  },
  container: { 
    alignItems: 'center', 
    padding: 16,
    paddingTop: 60,
    paddingBottom: 40
  },
  backButton: {
    position: 'absolute',
    top: 60,
    left: 16,
    zIndex: 10,
    padding: 10,
  },
  title: { 
    fontSize: 28, 
    fontWeight: '700',
    marginBottom: 4,
    marginTop: 8,
    letterSpacing: 1,
    color: '#fff',
    textShadowColor: '#fff',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  subtitle: { 
    marginBottom: 16,
    letterSpacing: 1,
    fontSize: 12,
    fontWeight: '600'
  },
  vaultStatsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#111',
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginBottom: 16,
    width: '100%',
    maxWidth: 720,
    borderColor: '#fff',
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    justifyContent: 'center',
  },
  statIconContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statDetails: {
    alignItems: 'flex-start',
  },
  statItemLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  statItemValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#fff',
    textShadowColor: '#fff',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  statDivider: {
    width: 1,
    height: 35,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 12,
    width: '100%',
    maxWidth: 720,
    gap: 10,
    borderColor: '#fff',
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500'
  },
  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111',
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 8,
    borderColor: '#fff',
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
  },
  filterButtonText: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
    flex: 1
  },
  filtersContainer: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
    width: '100%',
    maxWidth: 720
  },
  filterLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 8
  },
  filterRow: {
    flexDirection: 'row',
    marginBottom: 8
  },
  rarityChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    marginRight: 8
  },
  rarityChipText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5
  },
  sortRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    gap: 6,
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  sortButtonText: {
    fontSize: 11,
    fontWeight: '600'
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60
  },
  loadingText: {
    marginTop: 16,
    fontSize: 14,
    fontWeight: '600'
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '700',
    marginTop: 16,
    textShadowColor: '#fff',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  emptySubtext: {
    fontSize: 14,
    marginTop: 8
  },
  cardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 16,
    width: '100%',
    maxWidth: 720
  },
  cardContainer: {
    width: 150,
    height: 210,
    borderRadius: 12,
    overflow: 'visible',
    backgroundColor: '#000',
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  cardImage: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  copiesContainer: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    minWidth: 28,
    alignItems: 'center'
  },
  copiesText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14
  },
  rarityIndicator: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
  },
  fullscreenOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 8,
    textShadowColor: 'currentColor',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  fullscreenRarity: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 2,
    marginBottom: 4,
    textShadowColor: 'currentColor',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  fullscreenPower: {
    fontSize: 14,
    color: '#ffd700',
    fontWeight: '600',
    marginBottom: 8,
    textShadowColor: '#ffd700',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  fullscreenDescription: {
    fontSize: 14,
    color: '#fff',
    textAlign: 'center',
    lineHeight: 20
  },
  closeButton: {
    position: 'absolute',
    top: -10, // Adjust position
    right: -10, // Adjust position
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center'
  }
});