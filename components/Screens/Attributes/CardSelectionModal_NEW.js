import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  View, 
  Text, 
  Modal, 
  TouchableOpacity, 
  StyleSheet, 
  Image, 
  Animated,
  PanResponder,
  Dimensions,
  ScrollView,
  Alert
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { useCards } from '../../../CardContext';
import { fonts } from '../../../utils/fonts';

const CARD_BACK_URL = 'https://lefashqemgxgnksrrcuv.supabase.co/storage/v1/object/public/Card%20Back/CardBack.png';
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Constants for card dimensions and animations
const CARD_WIDTH = 100;
const CARD_HEIGHT = 143;
const SWIPE_THRESHOLD = 80;
const SWIPE_VELOCITY_THRESHOLD = 0.3;

// Phases of the card selection experience
const PHASES = {
  SHUFFLING: 'shuffling',
  DEALING: 'dealing',
  FLIPPING: 'flipping',
  SWIPING: 'swiping',
  CAROUSEL: 'carousel',
  FULLSCREEN: 'fullscreen'
};

export default function CardSelectionModal({ 
  visible, 
  cardChoices, 
  onCardSelected,
  currentBackground,
  rerollsRemaining = 0,
  onKeep,
  onReroll,
  onBuyReroll
}) {
  const { userCards } = useCards();
  
  // === PHASE STATE ===
  const [phase, setPhase] = useState(PHASES.SHUFFLING);
  
  // === CARD STATES ===
  const [flippedCards, setFlippedCards] = useState([false, false, false, false, false]);
  const [collectedCards, setCollectedCards] = useState([]); // Cards swiped off
  const [currentSwipeIndex, setCurrentSwipeIndex] = useState(0); // Which card is being swiped
  const [selectedCardIndex, setSelectedCardIndex] = useState(null);
  const [fullscreenCard, setFullscreenCard] = useState(null);
  
  // === ANIMATION VALUES ===
  // Shuffle deck animation
  const deckScale = useRef(new Animated.Value(0)).current;
  const deckRotation = useRef(new Animated.Value(0)).current;
  
  // Individual card position/rotation for shuffle effect
  const cardPositions = useRef(
    Array(5).fill(null).map(() => ({
      x: new Animated.Value(0),
      y: new Animated.Value(0),
      rotation: new Animated.Value(0),
      scale: new Animated.Value(0.8),
      opacity: new Animated.Value(0),
    }))
  ).current;
  
  // Flip animations for each card
  const flipAnims = useRef(
    Array(5).fill(null).map(() => new Animated.Value(0))
  ).current;
  
  // Swipe animation for current card
  const swipeAnim = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const swipeRotation = useRef(new Animated.Value(0)).current;
  const swipeOpacity = useRef(new Animated.Value(1)).current;
  
  // Glow pulse animation
  const glowPulse = useRef(new Animated.Value(1)).current;
  
  // Carousel animations
  const carouselScrollX = useRef(new Animated.Value(0)).current;
  
  // Typewriter effect
  const [typedTitle, setTypedTitle] = useState('');
  const typewriterInterval = useRef(null);

  // === RESET EVERYTHING WHEN MODAL OPENS ===
  useEffect(() => {
    if (visible && cardChoices && cardChoices.length > 0) {
      resetAllState();
      startShuffleSequence();
    }
  }, [visible, cardChoices]);

  const resetAllState = () => {
    setPhase(PHASES.SHUFFLING);
    setFlippedCards([false, false, false, false, false]);
    setCollectedCards([]);
    setCurrentSwipeIndex(0);
    setSelectedCardIndex(null);
    setFullscreenCard(null);
    setTypedTitle('');
    
    // Reset animations
    deckScale.setValue(0);
    deckRotation.setValue(0);
    swipeAnim.setValue({ x: 0, y: 0 });
    swipeRotation.setValue(0);
    swipeOpacity.setValue(1);
    
    cardPositions.forEach(card => {
      card.x.setValue(0);
      card.y.setValue(0);
      card.rotation.setValue(0);
      card.scale.setValue(0.8);
      card.opacity.setValue(0);
    });
    
    flipAnims.forEach(anim => anim.setValue(0));
  };

  // === GLOW ANIMATION (runs continuously) ===
  useEffect(() => {
    if (visible) {
      const glowAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(glowPulse, {
            toValue: 1.2,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(glowPulse, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      );
      glowAnimation.start();
      return () => glowAnimation.stop();
    }
  }, [visible]);

  // === TYPEWRITER EFFECT ===
  const startTypewriter = useCallback((text) => {
    if (typewriterInterval.current) {
      clearInterval(typewriterInterval.current);
    }
    setTypedTitle('');
    let i = 0;
    typewriterInterval.current = setInterval(() => {
      if (i < text.length) {
        setTypedTitle(text.substring(0, i + 1));
        i++;
      } else {
        clearInterval(typewriterInterval.current);
      }
    }, 80);
  }, []);

  useEffect(() => {
    return () => {
      if (typewriterInterval.current) {
        clearInterval(typewriterInterval.current);
      }
    };
  }, []);

  // === PHASE 1: SHUFFLE SEQUENCE ===
  const startShuffleSequence = () => {
    startTypewriter('Shuffling...');
    
    // Step 1: Deck appears and scales up
    Animated.sequence([
      // Deck fades in
      Animated.timing(deckScale, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
      // Deck shuffles (rotation wobble)
      Animated.loop(
        Animated.sequence([
          Animated.timing(deckRotation, {
            toValue: 1,
            duration: 100,
            useNativeDriver: true,
          }),
          Animated.timing(deckRotation, {
            toValue: -1,
            duration: 100,
            useNativeDriver: true,
          }),
        ]),
        { iterations: 8 }
      ),
      // Settle
      Animated.timing(deckRotation, {
        toValue: 0,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start(() => {
      // Move to dealing phase
      setTimeout(() => {
        startDealingSequence();
      }, 300);
    });
  };

  // === PHASE 2: DEALING SEQUENCE ===
  const startDealingSequence = () => {
    setPhase(PHASES.DEALING);
    startTypewriter('Your cards...');
    
    // Calculate final positions in a fan layout
    const centerX = 0;
    const spacing = 65;
    const arcHeight = 20;
    
    const finalPositions = [
      { x: -130, y: arcHeight * 2, rotation: -12 },
      { x: -65, y: arcHeight, rotation: -6 },
      { x: 0, y: 0, rotation: 0 },
      { x: 65, y: arcHeight, rotation: 6 },
      { x: 130, y: arcHeight * 2, rotation: 12 },
    ];
    
    // Deal cards one by one with stagger
    cardChoices.forEach((_, index) => {
      setTimeout(() => {
        // Card appears
        Animated.parallel([
          Animated.timing(cardPositions[index].opacity, {
            toValue: 1,
            duration: 200,
            useNativeDriver: true,
          }),
          Animated.spring(cardPositions[index].x, {
            toValue: finalPositions[index].x,
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.spring(cardPositions[index].y, {
            toValue: finalPositions[index].y,
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.spring(cardPositions[index].rotation, {
            toValue: finalPositions[index].rotation,
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.spring(cardPositions[index].scale, {
            toValue: 1,
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
        ]).start();
      }, index * 200);
    });
    
    // After all cards dealt, move to flipping phase
    setTimeout(() => {
      setPhase(PHASES.FLIPPING);
      startTypewriter('Tap to reveal!');
    }, cardChoices.length * 200 + 500);
  };

  // === PHASE 3: INDIVIDUAL CARD FLIP ===
  const handleCardFlip = (index) => {
    if (phase !== PHASES.FLIPPING) return;
    if (flippedCards[index]) return; // Already flipped
    
    // Flip this specific card
    const newFlipped = [...flippedCards];
    newFlipped[index] = true;
    setFlippedCards(newFlipped);
    
    Animated.spring(flipAnims[index], {
      toValue: 1,
      tension: 50,
      friction: 8,
      useNativeDriver: true,
    }).start();
    
    // Check if all cards are flipped
    const allFlipped = newFlipped.every(f => f);
    if (allFlipped) {
      setTimeout(() => {
        setPhase(PHASES.SWIPING);
        setCurrentSwipeIndex(0);
        startTypewriter('Swipe to collect!');
      }, 500);
    }
  };

  // === PHASE 4: SWIPE TO COLLECT ===
  const createPanResponder = (index) => {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => phase === PHASES.SWIPING && index === currentSwipeIndex,
      onMoveShouldSetPanResponder: () => phase === PHASES.SWIPING && index === currentSwipeIndex,
      
      onPanResponderMove: (_, gesture) => {
        swipeAnim.setValue({ x: gesture.dx, y: gesture.dy });
        swipeRotation.setValue(gesture.dx / 20);
      },
      
      onPanResponderRelease: (_, gesture) => {
        const swipedRight = gesture.dx > SWIPE_THRESHOLD || gesture.vx > SWIPE_VELOCITY_THRESHOLD;
        const swipedLeft = gesture.dx < -SWIPE_THRESHOLD || gesture.vx < -SWIPE_VELOCITY_THRESHOLD;
        
        if (swipedRight || swipedLeft) {
          // Swipe off screen
          const direction = swipedRight ? 1 : -1;
          
          Animated.parallel([
            Animated.timing(swipeAnim, {
              toValue: { x: direction * SCREEN_WIDTH, y: gesture.dy },
              duration: 300,
              useNativeDriver: true,
            }),
            Animated.timing(swipeOpacity, {
              toValue: 0,
              duration: 300,
              useNativeDriver: true,
            }),
          ]).start(() => {
            // Collect this card
            const collectedCard = cardChoices[index];
            setCollectedCards(prev => [...prev, collectedCard]);
            
            // Move to next card or carousel
            if (currentSwipeIndex < 4) {
              setCurrentSwipeIndex(prev => prev + 1);
              // Reset swipe animation for next card
              swipeAnim.setValue({ x: 0, y: 0 });
              swipeRotation.setValue(0);
              swipeOpacity.setValue(1);
            } else {
              // All cards collected, show carousel
              setTimeout(() => {
                setPhase(PHASES.CAROUSEL);
                startTypewriter('Select your card!');
              }, 300);
            }
          });
        } else {
          // Spring back
          Animated.parallel([
            Animated.spring(swipeAnim, {
              toValue: { x: 0, y: 0 },
              friction: 5,
              useNativeDriver: true,
            }),
            Animated.spring(swipeRotation, {
              toValue: 0,
              friction: 5,
              useNativeDriver: true,
            }),
          ]).start();
        }
      },
    });
  };

  // === UTILITY FUNCTIONS ===
  const getRarityColor = (rarity) => {
    const colors = {
      5: '#FFD700', // Gold - Legendary
      4: '#9d4edd', // Purple - Epic
      3: '#4d94ff', // Blue - Rare
      2: '#00ff88', // Green - Uncommon
      1: '#999999'  // Gray - Common
    };
    return colors[rarity] || '#808080';
  };

  const getRarityName = (rarity) => {
    const names = {
      5: 'LEGENDARY',
      4: 'EPIC',
      3: 'RARE',
      2: 'UNCOMMON',
      1: 'COMMON'
    };
    return names[rarity] || 'COMMON';
  };

  const handleKeepCard = () => {
    if (selectedCardIndex !== null && collectedCards[selectedCardIndex]) {
      if (onCardSelected) {
        onCardSelected(collectedCards[selectedCardIndex]);
      }
      if (onKeep) {
        onKeep();
      }
    }
  };

  const handleReroll = () => {
    if (rerollsRemaining > 0) {
      resetAllState();
      if (onReroll) onReroll();
    } else {
      Alert.alert(
        'Purchase Rerolls',
        'This will cost $0.50 for 3 rerolls. Continue?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Purchase', onPress: () => {
            if (onBuyReroll) onBuyReroll();
          }}
        ]
      );
    }
  };

  // === RENDER FUNCTIONS ===
  
  // Render the shuffle deck (Phase 1)
  const renderShuffleDeck = () => {
    if (phase !== PHASES.SHUFFLING) return null;
    
    const rotateInterpolate = deckRotation.interpolate({
      inputRange: [-1, 0, 1],
      outputRange: ['-5deg', '0deg', '5deg'],
    });
    
    return (
      <Animated.View style={[
        styles.shuffleDeck,
        {
          transform: [
            { scale: deckScale },
            { rotate: rotateInterpolate },
          ],
        }
      ]}>
        {/* Stack of card backs */}
        {[0, 1, 2, 3, 4].map((i) => (
          <View key={i} style={[styles.deckCard, { top: -i * 2, left: -i * 1 }]}>
            <Image source={{ uri: CARD_BACK_URL }} style={styles.deckCardImage} />
          </View>
        ))}
      </Animated.View>
    );
  };

  // Render individual card during dealing/flipping/swiping
  const renderCard = (card, index) => {
    if (phase === PHASES.SHUFFLING || phase === PHASES.CAROUSEL || phase === PHASES.FULLSCREEN) return null;
    
    // If this card has been swiped away in swiping phase
    if (phase === PHASES.SWIPING && index < currentSwipeIndex) return null;
    
    const position = cardPositions[index];
    const flipAnim = flipAnims[index];
    const isFlipped = flippedCards[index];
    const isCurrentSwipe = phase === PHASES.SWIPING && index === currentSwipeIndex;
    
    // Create pan responder for this card
    const panResponder = createPanResponder(index);
    
    // Flip interpolations
    const frontRotateY = flipAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['0deg', '180deg'],
    });
    const backRotateY = flipAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['180deg', '360deg'],
    });
    
    // Get owned copies
    const ownedCard = userCards?.find(c => c.id === card.id);
    const copies = ownedCard ? ownedCard.copies : 0;
    
    return (
      <Animated.View
        key={`card-${index}`}
        {...(isCurrentSwipe ? panResponder.panHandlers : {})}
        style={[
          styles.cardContainer,
          {
            transform: [
              { translateX: isCurrentSwipe ? Animated.add(position.x, swipeAnim.x) : position.x },
              { translateY: isCurrentSwipe ? Animated.add(position.y, swipeAnim.y) : position.y },
              { rotate: isCurrentSwipe 
                ? swipeRotation.interpolate({
                    inputRange: [-20, 0, 20],
                    outputRange: ['-20deg', `${position.rotation.__getValue()}deg`, '20deg'],
                  })
                : position.rotation.interpolate({
                    inputRange: [-20, 0, 20],
                    outputRange: ['-20deg', '0deg', '20deg'],
                  })
              },
              { scale: position.scale },
            ],
            opacity: isCurrentSwipe ? swipeOpacity : position.opacity,
            zIndex: isCurrentSwipe ? 100 : 5 - index,
          }
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => handleCardFlip(index)}
          disabled={phase !== PHASES.FLIPPING || isFlipped}
        >
          {/* Card Back */}
          <Animated.View style={[
            styles.cardFace,
            { transform: [{ rotateY: frontRotateY }] },
          ]}>
            <Image source={{ uri: CARD_BACK_URL }} style={styles.cardImage} />
            
            {/* Glow effect for rare cards (preview) */}
            {card.rarity >= 3 && !isFlipped && (
              <Animated.View style={[
                styles.glowBorder,
                {
                  borderColor: getRarityColor(card.rarity),
                  shadowColor: getRarityColor(card.rarity),
                  opacity: glowPulse.interpolate({
                    inputRange: [1, 1.2],
                    outputRange: [0.3, 0.6],
                  }),
                }
              ]} />
            )}
            
            {/* Tap hint */}
            {phase === PHASES.FLIPPING && !isFlipped && (
              <View style={[styles.tapHint, { backgroundColor: currentBackground?.accentColor || '#00ff88' }]}>
                <Text style={styles.tapHintText}>TAP</Text>
              </View>
            )}
          </Animated.View>
          
          {/* Card Front */}
          <Animated.View style={[
            styles.cardFace,
            styles.cardFront,
            { transform: [{ rotateY: backRotateY }] },
          ]}>
            {card.image_url ? (
              <Image source={{ uri: card.image_url }} style={styles.cardImage} />
            ) : (
              <View style={styles.fallbackCard}>
                <Text style={styles.fallbackName}>{card.name}</Text>
              </View>
            )}
            
            {/* Glow for revealed rare cards */}
            {card.rarity >= 2 && isFlipped && (
              <Animated.View style={[
                styles.glowBorder,
                {
                  borderColor: getRarityColor(card.rarity),
                  shadowColor: getRarityColor(card.rarity),
                  shadowOpacity: glowPulse.interpolate({
                    inputRange: [1, 1.2],
                    outputRange: [0.5, 1],
                  }),
                  shadowRadius: glowPulse.interpolate({
                    inputRange: [1, 1.2],
                    outputRange: [8, 15],
                  }),
                }
              ]} />
            )}
            
            {/* Copies badge */}
            {isFlipped && copies > 0 && (
              <View style={[styles.copiesBadge, { backgroundColor: getRarityColor(card.rarity) }]}>
                <Text style={styles.copiesText}>x{copies}</Text>
              </View>
            )}
          </Animated.View>
        </TouchableOpacity>
        
        {/* Swipe hint */}
        {isCurrentSwipe && (
          <View style={styles.swipeHint}>
            <FontAwesome5 name="hand-point-left" size={20} color="rgba(255,255,255,0.5)" />
            <Text style={styles.swipeHintText}>SWIPE</Text>
            <FontAwesome5 name="hand-point-right" size={20} color="rgba(255,255,255,0.5)" />
          </View>
        )}
      </Animated.View>
    );
  };

  // Render carousel (Phase 5)
  const renderCarousel = () => {
    if (phase !== PHASES.CAROUSEL) return null;
    
    return (
      <View style={styles.carouselContainer}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.carouselContent}
          onScroll={Animated.event(
            [{ nativeEvent: { contentOffset: { x: carouselScrollX } } }],
            { useNativeDriver: false }
          )}
          scrollEventThrottle={16}
        >
          {collectedCards.map((card, index) => {
            const inputRange = [
              (index - 1) * SCREEN_WIDTH * 0.7,
              index * SCREEN_WIDTH * 0.7,
              (index + 1) * SCREEN_WIDTH * 0.7,
            ];
            
            const scale = carouselScrollX.interpolate({
              inputRange,
              outputRange: [0.8, 1, 0.8],
              extrapolate: 'clamp',
            });
            
            const opacity = carouselScrollX.interpolate({
              inputRange,
              outputRange: [0.5, 1, 0.5],
              extrapolate: 'clamp',
            });
            
            const isSelected = selectedCardIndex === index;
            const ownedCard = userCards?.find(c => c.id === card.id);
            const copies = ownedCard ? ownedCard.copies : 0;
            
            return (
              <TouchableOpacity
                key={`carousel-${index}`}
                activeOpacity={0.9}
                onPress={() => {
                  if (selectedCardIndex === index) {
                    // Double tap - show fullscreen
                    setFullscreenCard(card);
                    setPhase(PHASES.FULLSCREEN);
                  } else {
                    setSelectedCardIndex(index);
                    if (onCardSelected) onCardSelected(card);
                  }
                }}
              >
                <Animated.View style={[
                  styles.carouselCard,
                  {
                    transform: [{ scale }],
                    opacity,
                  },
                  isSelected && styles.carouselCardSelected,
                ]}>
                  <Image source={{ uri: card.image_url }} style={styles.carouselImage} />
                  
                  {/* Glow for selected */}
                  {isSelected && (
                    <Animated.View style={[
                      styles.glowBorder,
                      {
                        borderColor: getRarityColor(card.rarity),
                        shadowColor: getRarityColor(card.rarity),
                        shadowOpacity: 0.8,
                        shadowRadius: 15,
                      }
                    ]} />
                  )}
                  
                  {/* Card info */}
                  <View style={styles.carouselInfo}>
                    <Text style={[styles.carouselName, { color: getRarityColor(card.rarity) }]} numberOfLines={1}>
                      {card.name}
                    </Text>
                    <Text style={[styles.carouselRarity, { color: getRarityColor(card.rarity) }]}>
                      {card.rarity}★ {getRarityName(card.rarity)}
                    </Text>
                  </View>
                  
                  {copies > 0 && (
                    <View style={[styles.copiesBadge, { backgroundColor: getRarityColor(card.rarity) }]}>
                      <Text style={styles.copiesText}>x{copies}</Text>
                    </View>
                  )}
                </Animated.View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        
        {/* Page indicators */}
        <View style={styles.pageIndicators}>
          {collectedCards.map((_, index) => (
            <View
              key={index}
              style={[
                styles.pageIndicator,
                selectedCardIndex === index && styles.pageIndicatorActive,
                { backgroundColor: selectedCardIndex === index ? (currentBackground?.accentColor || '#00ff88') : 'rgba(255,255,255,0.3)' }
              ]}
            />
          ))}
        </View>
        
        {/* Action buttons */}
        <View style={styles.carouselActions}>
          <TouchableOpacity
            style={[
              styles.keepButton,
              {
                backgroundColor: currentBackground?.accentColor + '30' || 'rgba(0,255,136,0.3)',
                borderColor: currentBackground?.accentColor || '#00ff88',
                opacity: selectedCardIndex !== null ? 1 : 0.5,
              }
            ]}
            onPress={handleKeepCard}
            disabled={selectedCardIndex === null}
          >
            <Text style={[styles.keepButtonText, { color: currentBackground?.accentColor || '#00ff88' }]}>
              ✓ KEEP THIS CARD
            </Text>
          </TouchableOpacity>
          
          <View style={styles.rerollSection}>
            <Text style={styles.rerollInfo}>Rerolls: {rerollsRemaining}</Text>
            <TouchableOpacity
              style={[styles.rerollButton, { opacity: rerollsRemaining > 0 ? 1 : 0.6 }]}
              onPress={handleReroll}
            >
              <Text style={styles.rerollButtonText}>
                {rerollsRemaining > 0 ? `🎲 REROLL (${rerollsRemaining})` : '✨ BUY REROLLS'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  // Render fullscreen card view (Phase 6)
  const renderFullscreen = () => {
    if (phase !== PHASES.FULLSCREEN || !fullscreenCard) return null;
    
    return (
      <TouchableOpacity
        style={styles.fullscreenOverlay}
        activeOpacity={1}
        onPress={() => {
          setPhase(PHASES.CAROUSEL);
          setFullscreenCard(null);
        }}
      >
        <View style={styles.fullscreenContainer}>
          <Image
            source={{ uri: fullscreenCard.image_url }}
            style={styles.fullscreenImage}
            resizeMode="contain"
          />
          
          <View style={styles.fullscreenInfo}>
            <Text style={[styles.fullscreenName, { color: getRarityColor(fullscreenCard.rarity) }]}>
              {fullscreenCard.name}
            </Text>
            <Text style={[styles.fullscreenRarity, { color: getRarityColor(fullscreenCard.rarity) }]}>
              {fullscreenCard.rarity}★ {getRarityName(fullscreenCard.rarity)}
            </Text>
            {fullscreenCard.points && (
              <Text style={styles.fullscreenPower}>Power: {fullscreenCard.points}</Text>
            )}
            {fullscreenCard.description && (
              <Text style={styles.fullscreenDescription}>{fullscreenCard.description}</Text>
            )}
          </View>
          
          <TouchableOpacity
            style={styles.closeButton}
            onPress={() => {
              setPhase(PHASES.CAROUSEL);
              setFullscreenCard(null);
            }}
          >
            <FontAwesome5 name="times" size={24} color="#fff" />
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    );
  };

  // Render progress indicator
  const renderProgressIndicator = () => {
    if (phase === PHASES.CAROUSEL || phase === PHASES.FULLSCREEN) return null;
    
    const flippedCount = flippedCards.filter(f => f).length;
    const collectedCount = collectedCards.length;
    
    let progress = '0/5';
    let label = 'Cards';
    
    if (phase === PHASES.FLIPPING) {
      progress = `${flippedCount}/5`;
      label = 'Revealed';
    } else if (phase === PHASES.SWIPING) {
      progress = `${collectedCount}/5`;
      label = 'Collected';
    }
    
    return (
      <View style={styles.progressContainer}>
        <Text style={styles.progressText}>{progress}</Text>
        <Text style={styles.progressLabel}>{label}</Text>
      </View>
    );
  };

  // Safety check
  if (!cardChoices || cardChoices.length === 0) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={() => {}}
    >
      <View style={styles.overlay}>
        {/* Title */}
        <Text style={[styles.title, { color: currentBackground?.accentColor || '#00ff88' }]}>
          {typedTitle}
        </Text>
        
        {/* Progress indicator */}
        {renderProgressIndicator()}
        
        {/* Cards area */}
        <View style={styles.cardsArea}>
          {renderShuffleDeck()}
          {cardChoices.map((card, index) => renderCard(card, index))}
        </View>
        
        {/* Carousel */}
        {renderCarousel()}
        
        {/* Fullscreen */}
        {renderFullscreen()}
        
        {/* Phase-specific instructions */}
        {phase === PHASES.DEALING && (
          <Text style={styles.instruction}>Watch your cards arrive...</Text>
        )}
        {phase === PHASES.FLIPPING && (
          <Text style={styles.instruction}>Tap each card to reveal!</Text>
        )}
        {phase === PHASES.SWIPING && (
          <Text style={styles.instruction}>Swipe to collect • {5 - currentSwipeIndex} remaining</Text>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  title: {
    fontSize: 28,
    fontFamily: fonts.orbitronBold,
    marginBottom: 20,
    textAlign: 'center',
    letterSpacing: 3,
    minHeight: 35,
    color: '#000000',
    textShadowColor: 'rgba(0,255,136,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  instruction: {
    fontSize: 14,
    color: '#000000',
    marginTop: 30,
    textAlign: 'center',
    fontWeight: '500',
  },
  progressContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  progressText: {
    fontSize: 24,
    color: '#fff',
    fontWeight: 'bold',
  },
  progressLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  
  // Shuffle deck styles
  shuffleDeck: {
    width: CARD_WIDTH + 20,
    height: CARD_HEIGHT + 20,
    position: 'relative',
  },
  deckCard: {
    position: 'absolute',
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 8,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  deckCardImage: {
    width: '100%',
    height: '100%',
  },
  
  // Cards area
  cardsArea: {
    width: '100%',
    height: CARD_HEIGHT + 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  // Individual card styles
  cardContainer: {
    position: 'absolute',
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  },
  cardFace: {
    position: 'absolute',
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 8,
    overflow: 'hidden',
    backfaceVisibility: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 5,
  },
  cardFront: {
    // backface for the flip
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  fallbackCard: {
    width: '100%',
    height: '100%',
    backgroundColor: '#333',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 10,
  },
  fallbackName: {
    color: '#fff',
    fontSize: 12,
    textAlign: 'center',
  },
  glowBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 8,
    borderWidth: 2,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  tapHint: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    paddingVertical: 4,
    borderRadius: 4,
    alignItems: 'center',
  },
  tapHintText: {
    color: '#000',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 2,
  },
  copiesBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  copiesText: {
    color: '#000',
    fontSize: 11,
    fontWeight: 'bold',
  },
  swipeHint: {
    position: 'absolute',
    bottom: -35,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  swipeHintText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 2,
  },
  
  // Carousel styles
  carouselContainer: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  carouselContent: {
    paddingHorizontal: SCREEN_WIDTH * 0.15,
    alignItems: 'center',
  },
  carouselCard: {
    width: SCREEN_WIDTH * 0.7,
    height: SCREEN_WIDTH * 1,
    marginHorizontal: 10,
    borderRadius: 15,
    overflow: 'hidden',
    backgroundColor: '#111',
  },
  carouselCardSelected: {
    borderWidth: 3,
    borderColor: '#00ff88',
  },
  carouselImage: {
    width: '100%',
    height: '80%',
  },
  carouselInfo: {
    padding: 12,
    alignItems: 'center',
  },
  carouselName: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  carouselRarity: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1,
  },
  pageIndicators: {
    flexDirection: 'row',
    marginTop: 20,
    gap: 8,
  },
  pageIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pageIndicatorActive: {
    width: 24,
  },
  carouselActions: {
    width: '100%',
    paddingHorizontal: 20,
    marginTop: 30,
    gap: 15,
  },
  keepButton: {
    width: '100%',
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
  },
  keepButtonText: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 2,
  },
  rerollSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 15,
  },
  rerollInfo: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 13,
    fontWeight: '600',
  },
  rerollButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#ff6b00',
    backgroundColor: 'rgba(255,107,0,0.2)',
    alignItems: 'center',
  },
  rerollButtonText: {
    color: '#ff6b00',
    fontSize: 13,
    fontWeight: '700',
  },
  
  // Fullscreen styles
  fullscreenOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  fullscreenContainer: {
    width: '95%',
    maxWidth: 400,
    alignItems: 'center',
  },
  fullscreenImage: {
    width: '100%',
    aspectRatio: 5 / 7,
    borderRadius: 15,
    marginBottom: 20,
  },
  fullscreenInfo: {
    backgroundColor: 'rgba(0,0,0,0.8)',
    padding: 15,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
  },
  fullscreenName: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  fullscreenRarity: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 1,
  },
  fullscreenPower: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
    marginTop: 10,
  },
  fullscreenDescription: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.8)',
    textAlign: 'center',
    marginTop: 12,
    fontStyle: 'italic',
  },
  closeButton: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
