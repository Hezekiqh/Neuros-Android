import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  TextInput,
  Animated,
  FlatList,
} from 'react-native';
import { useBackground } from '../../BackgroundContext';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { useCards } from '../../../CardContext';
import { useUser } from '../../UserContext';
import { FontAwesome5 } from '@expo/vector-icons';
import { fonts } from '../../../utils/fonts';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Carousel constants
const CAROUSEL_CARD_WIDTH = SCREEN_WIDTH * 0.38;
const CAROUSEL_CARD_HEIGHT = CAROUSEL_CARD_WIDTH * 1.4;
const CAROUSEL_SPACING = 10;
const CAROUSEL_SNAP_INTERVAL = CAROUSEL_CARD_WIDTH + CAROUSEL_SPACING;
const CAROUSEL_SIDE_PADDING = (SCREEN_WIDTH - CAROUSEL_CARD_WIDTH) / 2;

// Using Orbitron font families to match AttributesScreen
const FONT = {
  REGULAR: fonts.orbitronRegular,
  BOLD: fonts.orbitronBold,
  BLACK: fonts.orbitronBlack,
};

export default function CardVaultScreen({ navigation }) {
  const { currentBackground } = useBackground();
  const { userCards, loadUserCards, allCards, loadAllCards } = useCards();
  const { profile } = useUser();
  const userId = profile?.id;
  
  const [loading, setLoading] = useState(true);
  const [selectedCard, setSelectedCard] = useState(null);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('rarity'); // name, rarity, duplicates, power
  const [showFilters, setShowFilters] = useState(false);
  const [showInfoPopup, setShowInfoPopup] = useState(false);
  const [viewFilter, setViewFilter] = useState('owned'); // 'owned', 'unowned', 'all'
  const [currentSlide, setCurrentSlide] = useState(0);
  const [displayMode, setDisplayMode] = useState('carousel'); // 'grid' or 'carousel'

  const popupOpacity = useRef(new Animated.Value(0)).current;
  const popupScale = useRef(new Animated.Value(0.5)).current;
  const popupY = useRef(new Animated.Value(20)).current;
  const slideAnimation = useRef(new Animated.Value(0)).current;
  const carouselScrollX = useRef(new Animated.Value(0)).current;

  // Get theme from currentBackground for consistent styling
  const theme = currentBackground?.theme || {
    cardBg: 'rgba(0, 0, 0, 0.6)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    cardShadow: '#000',
    textPrimary: '#ffffff',
    textSecondary: '#888888',
  };

  // Detect Pastel Dreams theme for special styling
  const isPastelTheme = currentBackground?.id === 'pastel';
  // Detect Minimal White theme
  const isMinimalWhite = currentBackground?.id === 'minimalWhite';
  // Helper for light themes
  const isLightTheme = isPastelTheme || isMinimalWhite;

  useEffect(() => {
    if (userId) {
      loadCards();
    }
  }, [userId]);

  const loadCards = async () => {
    if (!userId) return;
    
    try {
      setLoading(true);
      await Promise.all([
        loadUserCards(userId),
        loadAllCards()
      ]);
    } catch (error) {
      console.error('Error loading cards:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleInfoPress = () => {
    setShowInfoPopup(true);
    setCurrentSlide(0);
    popupOpacity.setValue(0);
    popupScale.setValue(0.5);
    popupY.setValue(20);
    slideAnimation.setValue(0);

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

  const closeInfoPopup = () => {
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
      setShowInfoPopup(false);
      setCurrentSlide(0);
    });
  };

  const slides = [
    {
      icon: 'layer-group',
      title: 'Collection',
      content: 'Your personal library of discovered cards.',
      highlight: 'Search, sort, and view card details.',
    },
    {
      icon: 'gem',
      title: 'Rarity',
      content: 'Cards range from Common to Legendary.',
      highlight: 'Higher rarity = more powerful and harder to find.',
      showRarityLegend: true,
    },
    {
      icon: 'bolt',
      title: 'Power',
      content: 'Indicates card strength.',
      highlight: 'Key factor in future challenges and events.',
    },
    {
      icon: 'crown',
      title: 'Collect Faster with Premium',
      content: 'Unlock exclusive benefits:',
      showPremiumBenefits: true,
    },
    {
      icon: 'exchange-alt',
      title: 'Card Vault Score Bonus',
      content: 'Earn bonus points for:',
      showScoreBonuses: true,
    },
    {
      icon: 'info-circle',
      title: 'Disclaimer',
      content: 'Characters and creatures are original designs, not affiliated with any media or brand.',
    },
  ];

  const nextSlide = () => {
    if (currentSlide < slides.length - 1) {
      slideAnimation.setValue(0);
      Animated.timing(slideAnimation, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
      setCurrentSlide(currentSlide + 1);
    }
  };

  const prevSlide = () => {
    if (currentSlide > 0) {
      slideAnimation.setValue(0);
      Animated.timing(slideAnimation, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
      setCurrentSlide(currentSlide - 1);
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
    
    let filtered;
    
    // View filter: owned, unowned, or all
    if (viewFilter === 'unowned') {
      const ownedCardIds = new Set(userCards.map(card => card.id));
      filtered = (allCards || [])
        .filter(card => !ownedCardIds.has(card.id))
        .map(card => ({
          ...card,
          copies: 0, // Mark as unowned
          isUnowned: true
        }));
    } else if (viewFilter === 'all') {
      const ownedCardIds = new Set(userCards.map(card => card.id));
      const ownedCards = [...userCards];
      const unownedCards = (allCards || [])
        .filter(card => !ownedCardIds.has(card.id))
        .map(card => ({
          ...card,
          copies: 0,
          isUnowned: true
        }));
      filtered = [...ownedCards, ...unownedCards];
    } else {
      filtered = [...userCards];
    }
    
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
  }, [userCards, allCards, searchQuery, sortBy, viewFilter]);

  const accentColor = currentBackground?.accentColor || '#00eaff';

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.screen}>
        {/* Fixed Header - matching other screens */}
        <View style={styles.fixedHeader}>
          <View style={[styles.headerContent, { 
            borderColor: accentColor,
            backgroundColor: theme.cardBg,
          }]}>
            <Text style={[styles.headerTitle, { 
              color: accentColor,
            }]}>
              CARD VAULT
            </Text>
            <View style={styles.headerIconsContainer}>
              <TouchableOpacity onPress={handleInfoPress} style={styles.headerIcon}>
                <FontAwesome5 name="question-circle" size={22} color={accentColor} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.container}>
          {/* REMOVED: Subtitle displaying X OF Y CARDS */}

          {/* Card Vault Stats - Simple Display (Only Collection and Complete remain) */}
          <View style={[styles.vaultStatsContainer, { 
            borderColor: accentColor,
            backgroundColor: theme.cardBg,
            shadowColor: accentColor,
          }]}>
            
            {/* COLLECTION Stat Item */}
            <View style={styles.statItem}>
              <View style={styles.statIconContainer}>
                <FontAwesome5 name="layer-group" size={14} color={theme.textPrimary} />
              </View>
              <View style={styles.statDetails}>
                <Text style={[styles.statItemLabel, { color: theme.textSecondary }]}>
                  COLLECTION
                </Text>
                <Text style={[styles.statItemValue, { color: theme.textPrimary }]}>
                  {userCards.length}/50
                </Text>
              </View>
            </View>

            <View style={[styles.statDivider, { backgroundColor: theme.textSecondary + '40' }]} />

            {/* COMPLETE Percentage Stat Item */}
            <View style={styles.statItem}>
              <View style={styles.statIconContainer}>
                <FontAwesome5 name="percentage" size={14} color={theme.textPrimary} />
              </View>
              <View style={styles.statDetails}>
                <Text style={[styles.statItemLabel, { color: theme.textSecondary }]}>
                  COMPLETE
                </Text>
                <Text style={[styles.statItemValue, { color: theme.textPrimary }]}>
                  {Math.round((userCards.length / 50) * 100)}%
                </Text>
              </View>
            </View>
          </View>

          {/* Search Bar */}
          <View style={[styles.searchContainer, { 
            borderColor: accentColor,
            backgroundColor: theme.cardBg,
            shadowColor: accentColor,
          }]}>
            <FontAwesome5 name="search" size={16} color={theme.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: theme.textPrimary }]}
              placeholder="Search cards..."
              placeholderTextColor={theme.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <FontAwesome5 name="times" size={16} color={theme.textSecondary} />
              </TouchableOpacity>
            )}
          </View>

          {/* Sort & Filter Toggle Button + Display Mode Toggle */}
          <View style={styles.toggleButtonsRow}>
            <TouchableOpacity 
              style={[styles.filterButton, { 
                borderColor: accentColor,
                backgroundColor: theme.cardBg,
                shadowColor: accentColor,
              }]}
              onPress={() => setShowFilters(!showFilters)}
            >
              <FontAwesome5 name="sort" size={14} color={theme.textPrimary} />
              <Text style={[styles.filterButtonText, { color: theme.textPrimary }]}>
                {viewFilter.toUpperCase()} · {sortBy.toUpperCase()}
              </Text>
              <FontAwesome5 
                name={showFilters ? "chevron-up" : "chevron-down"} 
                size={14} 
                color={theme.textPrimary} 
              />
            </TouchableOpacity>

            {/* Display Mode Toggle */}
            <View style={[styles.displayModeToggle, { 
              borderColor: accentColor,
              backgroundColor: theme.cardBg,
              shadowColor: accentColor,
            }]}>
              <TouchableOpacity
                style={[
                  styles.displayModeButton,
                  displayMode === 'grid' && { backgroundColor: accentColor + '30' },
                ]}
                onPress={() => setDisplayMode('grid')}
              >
                <FontAwesome5 
                  name="th" 
                  size={14} 
                  color={displayMode === 'grid' ? accentColor : theme.textSecondary} 
                />
              </TouchableOpacity>
              <View style={[styles.displayModeDivider, { backgroundColor: theme.textSecondary + '40' }]} />
              <TouchableOpacity
                style={[
                  styles.displayModeButton,
                  displayMode === 'carousel' && { backgroundColor: accentColor + '30' },
                ]}
                onPress={() => setDisplayMode('carousel')}
              >
                <FontAwesome5 
                  name="images" 
                  size={14} 
                  color={displayMode === 'carousel' ? accentColor : theme.textSecondary} 
                />
              </TouchableOpacity>
            </View>
          </View>

          {showFilters && (
            <View style={[styles.filtersContainer, { 
              borderColor: theme.cardBorder,
              backgroundColor: theme.cardBg,
            }]}>
              {/* View Filter: Owned / Unowned / All */}
              <Text style={[styles.filterLabel, { color: theme.textSecondary }]}>VIEW</Text>
              <View style={[styles.sortRow, { marginBottom: 12 }]}>
                {[
                  { id: 'owned', label: 'OWNED', icon: 'eye' },
                  { id: 'unowned', label: 'UNOWNED', icon: 'eye-slash' },
                  { id: 'all', label: 'ALL', icon: 'layer-group' },
                ].map(filter => (
                  <TouchableOpacity
                    key={filter.id}
                    style={[
                      styles.sortButton,
                      {
                        backgroundColor: viewFilter === filter.id ? accentColor + '30' : theme.cardBg,
                        borderColor: viewFilter === filter.id ? accentColor : theme.textSecondary
                      }
                    ]}
                    onPress={() => setViewFilter(filter.id)}
                  >
                    <FontAwesome5 
                      name={filter.icon} 
                      size={12} 
                      color={viewFilter === filter.id ? accentColor : theme.textPrimary} 
                    />
                    <Text style={[
                      styles.sortButtonText,
                      { color: viewFilter === filter.id ? accentColor : theme.textPrimary }
                    ]}>
                      {filter.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Sort Options */}
              <Text style={[styles.filterLabel, { color: theme.textSecondary }]}>SORT BY</Text>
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
                        backgroundColor: sortBy === sort.id ? accentColor + '30' : theme.cardBg,
                        borderColor: sortBy === sort.id ? accentColor : theme.textSecondary
                      }
                    ]}
                    onPress={() => setSortBy(sort.id)}
                  >
                    <FontAwesome5 
                      name={sort.icon} 
                      size={12} 
                      color={sortBy === sort.id ? accentColor : theme.textPrimary} 
                    />
                    <Text style={[
                      styles.sortButtonText,
                      { color: sortBy === sort.id ? accentColor : theme.textPrimary }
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
              <ActivityIndicator size="large" color={theme.textPrimary} />
              <Text style={[styles.loadingText, { color: theme.textPrimary }]}>
                Loading Collection...
              </Text>
            </View>
          ) : filteredCards.length === 0 ? (
            <View style={styles.emptyContainer}>
              {viewFilter === 'unowned' ? (
                <>
                  <FontAwesome5 name="star" size={60} color={theme.textSecondary} />
                  <Text style={[styles.emptyText, { color: theme.textPrimary }]}>
                    Collection Complete!
                  </Text>
                  <Text style={[styles.emptySubtext, { color: theme.textSecondary }]}>
                    You've collected all available cards
                  </Text>
                </>
              ) : userCards.length === 0 ? (
                <>
                  <FontAwesome5 name="box-open" size={60} color={theme.textSecondary} />
                  <Text style={[styles.emptyText, { color: theme.textPrimary }]}>
                    No cards yet!
                  </Text>
                  <Text style={[styles.emptySubtext, { color: theme.textSecondary }]}>
                    Level up to earn card packs
                  </Text>
                </>
              ) : (
                <>
                  <FontAwesome5 name="search" size={60} color={theme.textSecondary} />
                  <Text style={[styles.emptyText, { color: theme.textPrimary }]}>
                    No cards found
                  </Text>
                  <Text style={[styles.emptySubtext, { color: theme.textSecondary }]}>
                    Try adjusting your filters or search
                  </Text>
                </>
              )}
            </View>
          ) : (
            <>
              {displayMode === 'carousel' ? (
                /* ============================================ */
                /* CAROUSEL VIEW - 3D Cover Flow                */
                /* ============================================ */
                <View style={styles.carouselContainer}>
                  <Animated.FlatList
                    data={filteredCards}
                    keyExtractor={(item, index) => `carousel-${item.id}-${index}`}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    snapToInterval={CAROUSEL_SNAP_INTERVAL}
                    decelerationRate="fast"
                    contentContainerStyle={{
                      paddingHorizontal: CAROUSEL_SIDE_PADDING,
                    }}
                    onScroll={Animated.event(
                      [{ nativeEvent: { contentOffset: { x: carouselScrollX } } }],
                      { useNativeDriver: true }
                    )}
                    scrollEventThrottle={16}
                    renderItem={({ item: card, index }) => {
                      if (!card) return null;

                      const inputRange = [
                        (index - 1) * CAROUSEL_SNAP_INTERVAL,
                        index * CAROUSEL_SNAP_INTERVAL,
                        (index + 1) * CAROUSEL_SNAP_INTERVAL,
                      ];

                      const scale = carouselScrollX.interpolate({
                        inputRange,
                        outputRange: [0.75, 1, 0.75],
                        extrapolate: 'clamp',
                      });

                      const opacity = carouselScrollX.interpolate({
                        inputRange,
                        outputRange: [0.5, 1, 0.5],
                        extrapolate: 'clamp',
                      });

                      const rotateY = carouselScrollX.interpolate({
                        inputRange,
                        outputRange: ['18deg', '0deg', '-18deg'],
                        extrapolate: 'clamp',
                      });

                      const translateY = carouselScrollX.interpolate({
                        inputRange,
                        outputRange: [25, 0, 25],
                        extrapolate: 'clamp',
                      });

                      const rarityColor = getRarityColor(card.rarity);
                      const rarityValue = typeof card.rarity === 'number' ? card.rarity : getRarityValue(card.rarity);
                      const rarityLabel = ['', 'COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'][rarityValue] || '';

                      return (
                        <Animated.View
                          style={{
                            width: CAROUSEL_CARD_WIDTH,
                            height: CAROUSEL_CARD_HEIGHT + 50,
                            marginHorizontal: CAROUSEL_SPACING / 2,
                            alignItems: 'center',
                            transform: [
                              { perspective: 1000 },
                              { scale },
                              { rotateY },
                              { translateY },
                            ],
                            opacity: card.isUnowned 
                              ? opacity.interpolate({ inputRange: [0, 1], outputRange: [0, 0.6] })
                              : opacity,
                          }}
                        >
                          <TouchableOpacity
                            style={[
                              styles.carouselCard,
                              {
                                width: CAROUSEL_CARD_WIDTH,
                                height: CAROUSEL_CARD_HEIGHT,
                                borderColor: card.isUnowned ? '#444' : rarityColor + '80',
                                shadowColor: card.isUnowned ? '#444' : rarityColor,
                                shadowOpacity: card.isUnowned ? 0.2 : 0.8,
                                shadowRadius: card.isUnowned ? 4 : 20,
                              },
                            ]}
                            onPress={() => handleCardPress(card)}
                            activeOpacity={0.9}
                          >
                            {/* Card Image */}
                            {card.image_url ? (
                              <Image
                                source={{ uri: card.image_url }}
                                style={[
                                  styles.carouselCardImage,
                                  card.isUnowned && { opacity: 0.35 },
                                ]}
                                resizeMode="cover"
                              />
                            ) : (
                              <View style={[styles.carouselCardImage, styles.cardPlaceholder]}>
                                <FontAwesome5 name="image" size={28} color="#555" />
                              </View>
                            )}

                            {/* Locked Overlay */}
                            {card.isUnowned && (
                              <View style={styles.carouselLockedOverlay}>
                                <FontAwesome5 name="lock" size={20} color="rgba(255,255,255,0.8)" />
                              </View>
                            )}

                            {/* Rarity Glow Bar at Bottom */}
                            <View style={[styles.carouselRarityBar, { backgroundColor: rarityColor }]} />

                            {/* Copies Badge */}
                            {card.copies > 1 && (
                              <View style={[styles.carouselCopiesBadge, { backgroundColor: rarityColor }]}>
                                <Text style={styles.carouselCopiesText}>×{card.copies}</Text>
                              </View>
                            )}
                          </TouchableOpacity>

                          {/* Card Info Below */}
                          <View style={styles.carouselCardInfoBelow}>
                            <Text
                              style={[styles.carouselCardName, { color: theme.textPrimary }]}
                              numberOfLines={1}
                            >
                              {card.name}
                            </Text>
                            <View style={styles.carouselCardMeta}>
                              <Text style={[styles.carouselCardRarity, { color: rarityColor }]}>
                                {'★'.repeat(rarityValue)} {rarityLabel}
                              </Text>
                              {card.points > 0 && (
                                <View style={styles.carouselPowerRow}>
                                  <FontAwesome5 name="bolt" size={10} color="#ffd700" />
                                  <Text style={styles.carouselPowerText}>{card.points}</Text>
                                </View>
                              )}
                            </View>
                          </View>
                        </Animated.View>
                      );
                    }}
                  />

                  {/* Card Counter */}
                  <Text style={[styles.carouselCounter, { color: theme.textSecondary }]}>
                    {filteredCards.length} {filteredCards.length === 1 ? 'CARD' : 'CARDS'}
                  </Text>
                </View>
              ) : (
                /* ============================================ */
                /* GRID VIEW - 5x5 Paged Grid (existing)       */
                /* ============================================ */
                <>
              {/* 5x5 Grid with Horizontal Paging */}
              {(() => {
                const cardsPerPage = 25; // 5x5 grid
                const totalPages = Math.ceil(filteredCards.length / cardsPerPage);
                const cardPages = [];
                for (let i = 0; i < filteredCards.length; i += cardsPerPage) {
                  cardPages.push(filteredCards.slice(i, i + cardsPerPage));
                }
                // Full width calculation: screen width - minimal padding, divided by 5 cards with small gaps
                const gap = 4;
                const horizontalPadding = 8; // 4px on each side
                const miniCardSize = (SCREEN_WIDTH - horizontalPadding - (gap * 4)) / 5; // 5 cards with 4 gaps
                
                return (
                  <>
                    {totalPages > 1 && (
                      <View style={styles.swipeHintContainer}>
                        <Text style={[styles.swipeHintText, { color: accentColor }]}>
                          ← SWIPE TO VIEW MORE →
                        </Text>
                      </View>
                    )}
                    <ScrollView
                      horizontal
                      pagingEnabled
                      showsHorizontalScrollIndicator={false}
                      style={styles.cardsScrollView}
                      contentContainerStyle={styles.cardsScrollContent}
                    >
                      {cardPages.map((pageCards, pageIndex) => (
                        <View key={`page-${pageIndex}`} style={[styles.cardsPage, { width: SCREEN_WIDTH }]}>
                          <View style={[styles.cardsGrid, { gap: gap }]}>
                            {pageCards.map((card, index) => {
                              if (!card) return null;
                              
                              return (
                                <TouchableOpacity
                                  key={`${card.id}-${pageIndex}-${index}`}
                                  style={[
                                    styles.cardContainer,
                                    {
                                      width: miniCardSize,
                                      height: miniCardSize * 1.4,
                                    },
                                    card.isUnowned ? styles.unownedCard : {
                                      shadowColor: getRarityColor(card.rarity),
                                      shadowOffset: { width: 0, height: 0 },
                                      shadowOpacity: 0.8,
                                      shadowRadius: 6,
                                    }
                                  ]}
                                  onPress={() => handleCardPress(card)}
                                  activeOpacity={0.8}
                                >
                                  {card.image_url ? (
                                    <Image 
                                      source={{ uri: card.image_url }} 
                                      style={[
                                        styles.cardImage,
                                        card.isUnowned && styles.unownedCardImage
                                      ]}
                                      resizeMode="cover"
                                    />
                                  ) : (
                                    <View style={[styles.cardImage, styles.cardPlaceholder]}>
                                      <FontAwesome5 name="image" size={16} color="#555" />
                                    </View>
                                  )}
                                  {card.isUnowned && (
                                    <View style={styles.lockedOverlay}>
                                      <FontAwesome5 name="lock" size={14} color="#fff" />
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
                );
              })()}
                </>
              )}
            </>
          )}
        </ScrollView>

        {/* Floating Settings Button - Bottom Right */}
        <TouchableOpacity
          style={[styles.settingsFab, {
            backgroundColor: accentColor,
            shadowColor: accentColor,
            borderColor: theme.cardBorder || 'rgba(255,255,255,0.15)',
          }]}
          onPress={() => navigation.navigate('CommunityHub')}
          activeOpacity={0.85}
        >
          <FontAwesome5 name="cog" size={22} color={isLightTheme ? '#fff' : '#000'} />
        </TouchableOpacity>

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
                    <Text style={[styles.fullscreenName, { 
                      color: getRarityColor(selectedCard.rarity),
                      textShadowColor: getRarityColor(selectedCard.rarity),
                    }]}>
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

        {/* Info Popup Modal */}
        <Modal
          visible={showInfoPopup}
          transparent={true}
          animationType="none"
          onRequestClose={closeInfoPopup}
        >
          <TouchableOpacity 
            style={styles.infoOverlay}
            activeOpacity={1}
            onPress={closeInfoPopup}
          >
            <Animated.View 
              style={[
                styles.infoPopup, 
                {
                  borderColor: accentColor,
                  backgroundColor: theme.cardBg,
                  shadowColor: accentColor,
                  opacity: popupOpacity,
                  transform: [
                    { scale: popupScale },
                    { translateY: popupY },
                  ],
                }
              ]}
              // To prevent taps inside from closing the modal
              onStartShouldSetResponder={() => true}
            >
              <TouchableOpacity 
                style={[styles.popupCloseButton, { backgroundColor: isPastelTheme ? '#6b3fa0' : accentColor }]}
                onPress={closeInfoPopup}
              >
                <FontAwesome5 name="times" size={16} color="#ffffff" />
              </TouchableOpacity>

              {/* Slide Progress Indicator */}
              <View style={styles.slideProgressContainer}>
                {slides.map((_, index) => (
                  <View
                    key={index}
                    style={[
                      styles.slideProgressDot,
                      {
                        backgroundColor: index === currentSlide ? accentColor : theme.textSecondary + '50',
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
                <View style={[styles.slideIconContainer, { borderColor: accentColor, backgroundColor: theme.cardBg }]}>
                  <FontAwesome5 name={slides[currentSlide].icon} size={32} color={accentColor} />
                </View>

                <View style={[styles.titleBubble, { borderColor: accentColor, backgroundColor: theme.cardBg }]}>
                  <Text style={[styles.slideTitle, { color: accentColor }]}>
                    {slides[currentSlide].title}
                  </Text>
                </View>

                <View style={[styles.descriptionBubble, { borderColor: accentColor + '40', backgroundColor: theme.cardBg }]}>
                  <Text style={[styles.slideContent, { color: theme.textPrimary }]}>
                    {slides[currentSlide].content}
                    {slides[currentSlide].highlight && (
                      <Text style={[styles.highlightedText, { 
                        color: accentColor,
                        textShadowColor: accentColor,
                      }]}>
                        {' '}{slides[currentSlide].highlight}
                      </Text>
                    )}
                    {slides[currentSlide].content2 && (
                      <>
                        {' '}{slides[currentSlide].content2}
                        <Text style={[styles.highlightedText, { 
                          color: accentColor,
                          textShadowColor: accentColor,
                        }]}>
                          {' '}{slides[currentSlide].highlight2}
                        </Text>
                      </>
                    )}
                  </Text>
                </View>

                {/* Rarity Legend for Rarity slide */}
                {slides[currentSlide].showRarityLegend && (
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

                {/* Premium Benefits for Premium slide */}
                {slides[currentSlide].showPremiumBenefits && (
                  <View style={styles.rarityLegend}>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="infinity" size={14} color={accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>Unlimited Routines & Objectives</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="bolt" size={14} color={accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>Double XP per Routine and Objective</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="redo" size={14} color={accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>3 Daily Redeals & 1 Daily Reshuffle</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="gem" size={14} color={accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>Unlock Premium Backgrounds, Cards, and Stats</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="rocket" size={14} color={accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>Early Access to New Features</Text>
                    </View>
                  </View>
                )}

                {/* Score Bonuses for Card Vault Score Bonus slide */}
                {slides[currentSlide].showScoreBonuses && (
                  <View style={styles.rarityLegend}>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="clone" size={14} color={accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>Most copies of one card</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="star" size={14} color={accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>Most 1★-5★ cards</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="th" size={14} color={accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>Most diverse collection</Text>
                    </View>
                    <View style={styles.rarityLegendRow}>
                      <FontAwesome5 name="plus-circle" size={14} color={accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: theme.textPrimary }]}>And more!</Text>
                    </View>
                    <View style={[styles.rarityLegendRow, { marginTop: 8 }]}>
                      <FontAwesome5 name="lightbulb" size={14} color={accentColor} style={{ width: 20 }} />
                      <Text style={[styles.rarityLegendText, { color: accentColor }]}>No need to hunt 5★ exclusively!</Text>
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
                      borderColor: currentSlide > 0 ? accentColor : theme.textSecondary + '40',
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
                    color={currentSlide > 0 ? accentColor : theme.textPrimary} 
                  />
                  <Text style={[
                    styles.slideNavButtonText,
                    { color: currentSlide > 0 ? accentColor : theme.textPrimary }
                  ]}>
                    PREV
                  </Text>
                </TouchableOpacity>

                <Text style={[styles.slideCounter, { color: accentColor }]}> 
                  {currentSlide + 1} / {slides.length}
                </Text>

                <TouchableOpacity
                  style={[
                    styles.slideNavButton,
                    {
                      borderColor: currentSlide < slides.length - 1 ? accentColor : theme.textSecondary + '40',
                      backgroundColor: theme.cardBg,
                      opacity: currentSlide < slides.length - 1 ? 1 : 0.3,
                    }
                  ]}
                  onPress={nextSlide}
                  disabled={currentSlide === slides.length - 1}
                >
                  <Text style={[
                    styles.slideNavButtonText,
                    { color: currentSlide < slides.length - 1 ? accentColor : theme.textPrimary }
                  ]}>
                    NEXT
                  </Text>
                  <FontAwesome5 
                    name="chevron-right" 
                    size={16} 
                    color={currentSlide < slides.length - 1 ? accentColor : theme.textPrimary} 
                  />
                </TouchableOpacity>
              </View>

              {/* Premium Upgrade Button - Only show on Premium slide */}
              {slides[currentSlide].showPremiumBenefits && (
                <TouchableOpacity
                  style={{
                    marginTop: 18,
                    alignSelf: 'center',
                    backgroundColor: accentColor,
                    borderRadius: 12,
                    paddingVertical: 12,
                    paddingHorizontal: 32,
                    shadowColor: accentColor,
                    shadowOpacity: 0.3,
                    shadowRadius: 10,
                    elevation: 5,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                  }}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('PauseMenu')}
                >
                  <FontAwesome5 name="star" size={18} color="#000" style={{ marginRight: 8 }} />
                  <Text style={{
                    color: '#000',
                    fontWeight: '900',
                    fontSize: 16,
                    letterSpacing: 1.2,
                    textTransform: 'uppercase',
                    fontFamily: FONT.BOLD,
                  }}>
                    UPGRADE TO PREMIUM
                  </Text>
                </TouchableOpacity>
              )}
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
  settingsFab: {
    position: 'absolute',
    right: 20,
    bottom: 26,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 10,
    zIndex: 20,
  },
  fixedHeader: {
    paddingTop: 60,
    paddingHorizontal: 16,
    paddingBottom: 10,
    zIndex: 10,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 2,
    borderRadius: 12,
    backgroundColor: 'rgba(26, 26, 26, 0.85)',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  headerIconsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
    gap: 12,
  },
  headerIcon: {
    padding: 4,
  },
  container: { 
    alignItems: 'center', 
    padding: 16,
    paddingTop: 10,
    paddingBottom: 40
  },
  titleContainer: {
    width: '100%',
    maxWidth: 720,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginBottom: 20,
    borderWidth: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  title: { 
    fontSize: 24, 
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  headerIconsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 'auto',
    gap: 12,
  },
  headerIcon: {
    padding: 4,
  },
  infoButton: {
    marginLeft: 12,
    padding: 4,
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
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginBottom: 16,
    width: '100%',
    maxWidth: 720,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 5,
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
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
    marginBottom: 2,
    opacity: 0.8,
  },
  statItemValue: {
    fontSize: 18,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
    color: '#fff',
  },
  statDivider: {
    width: 1,
    height: 35,
  },
  rankingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 720,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
    gap: 12,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 5,
  },
  rankingsIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankingsButtonContent: {
    flex: 1,
  },
  rankingsButtonTitle: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  rankingsButtonSubtitle: {
    fontSize: 12,
    fontFamily: FONT.REGULAR,
    marginTop: 2,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 12,
    width: '100%',
    maxWidth: 720,
    gap: 10,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 5,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    fontFamily: FONT.REGULAR,
  },
  toggleButtonsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    width: '100%',
    maxWidth: 720,
  },
  toggleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 5,
  },
  toggleButtonText: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  filterButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginBottom: 12,
    gap: 8,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 5,
  },
  filterButtonText: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
    flex: 1
  },
  filtersContainer: {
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
  },
  sortButtonText: {
    fontSize: 11,
    fontWeight: '600',
    fontFamily: FONT.BOLD,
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
    fontWeight: '600',
    fontFamily: FONT.BOLD,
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
    fontFamily: FONT.BOLD,
    marginTop: 16,
  },
  emptySubtext: {
    fontSize: 14,
    fontFamily: FONT.REGULAR,
    marginTop: 8
  },
  cardsScrollView: {
    flexGrow: 0,
    marginHorizontal: -16, // Offset the container padding to go edge-to-edge
  },
  cardsScrollContent: {
    alignItems: 'flex-start',
  },
  cardsPage: {
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  cardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    width: '100%',
  },
  swipeHintContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  swipeHintText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  pageIndicator: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    marginTop: 16,
    letterSpacing: 1,
  },
  cardContainer: {
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#1a1a2e',
    position: 'relative',
  },
  cardImage: {
    width: '100%',
    height: '100%',
    borderRadius: 6,
  },
  cardPlaceholder: {
    backgroundColor: '#1a1a2e',
    justifyContent: 'center',
    alignItems: 'center',
  },
  copiesContainer: {
    position: 'absolute',
    top: 3,
    right: 3,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 8,
    minWidth: 20,
    alignItems: 'center'
  },
  copiesText: {
    color: '#fff',
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    fontSize: 9
  },
  rarityIndicator: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
  },
  unownedCard: {
    opacity: 0.6,
    shadowColor: '#666',
    shadowOpacity: 0.3,
  },
  unownedCardImage: {
    opacity: 0.4,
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
    borderRadius: 6,
  },
  lockedText: {
    color: '#fff',
    fontSize: 8,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  fullscreenOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 50, // Add padding
  },
  fullscreenContainer: {
    width: '90%', // Adjust width
    height: 'auto', // Adjust height
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative', // Ensure close button is positioned correctly
  },
  fullscreenImage: {
    width: '100%', // Take full width of container
    aspectRatio: 5 / 7, // Maintain aspect ratio
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 20, // Space between image and info
  },
  fullscreenInfo: {
    position: 'relative', // No longer absolute
    bottom: 'auto',
    left: 'auto',
    right: 'auto',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    width: '100%', // Take full width
  },
  fullscreenName: {
    fontSize: 24,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    marginBottom: 8,
    textShadowColor: 'currentColor',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  fullscreenRarity: {
    fontSize: 14,
    fontWeight: '600',
    fontFamily: FONT.BOLD,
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
    fontFamily: FONT.BOLD,
    marginBottom: 8,
    textShadowColor: '#ffd700',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  fullscreenDescription: {
    fontSize: 14,
    fontFamily: FONT.REGULAR,
    color: '#fff',
    textAlign: 'center',
    lineHeight: 20
  },
  closeButton: {
    position: 'absolute',
    top: -20,
    right: -20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  infoOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  infoPopup: {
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
    transition: 'all 0.3s ease',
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
    fontSize: 18,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
    letterSpacing: 1.5,
    textAlign: 'center',
    textTransform: 'uppercase',
    textShadowColor: 'currentColor',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  slideContent: {
    fontSize: 13,
    fontFamily: FONT.REGULAR,
    lineHeight: 19,
    textAlign: 'center',
  },
  highlightedText: {
    fontWeight: '600',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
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
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  slideCounter: {
    fontSize: 15,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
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
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  popupCloseButton: {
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

  // ============================================
  // DISPLAY MODE TOGGLE
  // ============================================
  displayModeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 5,
  },
  displayModeButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  displayModeDivider: {
    width: 1,
    height: 20,
  },

  // ============================================
  // CAROUSEL VIEW STYLES
  // ============================================
  carouselContainer: {
    width: '100%',
    marginHorizontal: -16,
    paddingVertical: 4,
    alignItems: 'center',
  },
  carouselCard: {
    borderRadius: 10,
    borderWidth: 2,
    overflow: 'hidden',
    backgroundColor: '#1a1a2e',
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  carouselCardImage: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
  },
  carouselLockedOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },
  carouselRarityBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },
  carouselCopiesBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
    minWidth: 24,
    alignItems: 'center',
  },
  carouselCopiesText: {
    color: '#fff',
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    fontSize: 10,
  },
  carouselCardInfoBelow: {
    alignItems: 'center',
    paddingTop: 6,
    paddingHorizontal: 4,
    width: '100%',
  },
  carouselCardName: {
    fontSize: 12,
    fontWeight: '900',
    fontFamily: FONT.BLACK,
    letterSpacing: 0.5,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  carouselCardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  carouselCardRarity: {
    fontSize: 9,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  carouselPowerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  carouselPowerText: {
    fontSize: 9,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    color: '#ffd700',
  },
  carouselCounter: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
    marginTop: 6,
  },
});
