import React, { useState, useEffect, useRef } from 'react';
import { 
  View, 
  Text, 
  Modal, 
  TouchableOpacity, 
  StyleSheet, 
  Image, 
  TouchableWithoutFeedback, 
  Animated,
  Alert
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons'; // Import icons
import { useCards } from '../../../CardContext';
import { fonts } from '../../../utils/fonts';

const CARD_BACK_URL = 'https://lefashqemgxgnksrrcuv.supabase.co/storage/v1/object/public/Card%20Back/CardBack.png';

export default function CardSelectionModal({ 
  visible, 
  cardChoices, 
  onCardSelected, // This prop is still useful to tell the parent what's selected
  currentBackground,
  rerollsRemaining = 0,
  onKeep,
  onReroll,
  onBuyReroll
}) {
  const { userCards } = useCards();
  
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [fullscreenCard, setFullscreenCard] = useState(null); // For fullscreen view
  const [flipped, setFlipped] = useState(false);
  const [showGlow, setShowGlow] = useState(false); // New state for glow
  const glowPulse = useRef(new Animated.Value(1)).current;
  const card1Float = useRef(new Animated.Value(0)).current;
  const card2Float = useRef(new Animated.Value(0)).current;
  const card3Float = useRef(new Animated.Value(0)).current;
  const card4Float = useRef(new Animated.Value(0)).current;
  const card5Float = useRef(new Animated.Value(0)).current;
  const arrowFloat = useRef(new Animated.Value(0)).current;
  const [typedTitle, setTypedTitle] = useState('');
  const typewriterInterval = useRef(null);
  // --- Animation values for the 3D flip ---
  const flipAnims = useRef([
    new Animated.Value(0), 
    new Animated.Value(0), 
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0)
  ]).current;
  // --- Scale animation for smooth size transition ---
  const scaleAnims = useRef([
    new Animated.Value(0.85), 
    new Animated.Value(0.85), 
    new Animated.Value(0.85),
    new Animated.Value(0.85),
    new Animated.Value(0.85)
  ]).current;


  // Reset flip state when new cards arrive (from reroll)
  useEffect(() => {
    if (visible && cardChoices && cardChoices.length > 0) {
      setFlipped(false);
      setSelectedIndex(null);
      setShowGlow(false); // Reset glow
      setFullscreenCard(null); // Reset fullscreen view
      setTypedTitle(''); // Reset typed title
      // Reset flip animations
      flipAnims.forEach(anim => anim.setValue(0));
      // Reset scale animations to small size
      scaleAnims.forEach(anim => anim.setValue(0.85));
    }
  }, [cardChoices, visible]);

  // Pulsing glow animation for high rarity cards
  useEffect(() => {
    // Start glow animation immediately when cards are visible, not just after flip
    if (visible && cardChoices && cardChoices.length > 0) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(glowPulse, {
            toValue: 1.15,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(glowPulse, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      ).start();
    }
  }, [visible, cardChoices]); // Start glow when visible

  // Floating hover animations with staggered timing
  useEffect(() => {
    if (visible) {  
      Animated.loop(
        Animated.sequence([
          Animated.timing(card1Float, {
            toValue: -8,
            duration: 1500,
            useNativeDriver: true,
          }),
          Animated.timing(card1Float, {
            toValue: 0,
            duration: 1500,
            useNativeDriver: true,
          }),
        ])
      ).start();

      setTimeout(() => {
        Animated.loop(
          Animated.sequence([
            Animated.timing(card2Float, {
              toValue: -8,
              duration: 1500,
              useNativeDriver: true,
            }),
            Animated.timing(card2Float, {
              toValue: 0,
              duration: 1500,
              useNativeDriver: true,
            }),
          ])
        ).start();
      }, 500);

      setTimeout(() => {
        Animated.loop(
          Animated.sequence([
            Animated.timing(card3Float, {
              toValue: -8,
              duration: 1500,
              useNativeDriver: true,
            }),
            Animated.timing(card3Float, {
              toValue: 0,
              duration: 1500,
              useNativeDriver: true,
            }),
          ])
        ).start();
      }, 1000);

      setTimeout(() => {
        Animated.loop(
          Animated.sequence([
            Animated.timing(card4Float, {
              toValue: -8,
              duration: 1500,
              useNativeDriver: true,
            }),
            Animated.timing(card4Float, {
              toValue: 0,
              duration: 1500,
              useNativeDriver: true,
            }),
          ])
        ).start();
      }, 1500);

      setTimeout(() => {
        Animated.loop(
          Animated.sequence([
            Animated.timing(card5Float, {
              toValue: -8,
              duration: 1500,
              useNativeDriver: true,
            }),
            Animated.timing(card5Float, {
              toValue: 0,
              duration: 1500,
              useNativeDriver: true,
            }),
          ])
        ).start();
      }, 2000);
    } else {
      card1Float.setValue(0);
      card2Float.setValue(0);
      card3Float.setValue(0);
      card4Float.setValue(0);
      card5Float.setValue(0);
    }
  }, [visible]);

  // Floating arrow animation
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(arrowFloat, {
          toValue: -10, // Move up
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(arrowFloat, {
          toValue: 0, // Move down
          duration: 600,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, []);

  // Typewriter effect for the title
  useEffect(() => {
    const startTyping = (text) => {
      if (typewriterInterval.current) {
        clearInterval(typewriterInterval.current);
      }
      let i = 0;
      setTypedTitle('');
      typewriterInterval.current = setInterval(() => {
        if (i < text.length) {
          setTypedTitle(text.substring(0, i + 1));
          i++;
        } else {
          clearInterval(typewriterInterval.current);
        }
      }, 100);
    };

    if (visible) {
      if (flipped) {
        startTyping('Make Your Selection');
      } else {
        startTyping('Choose Your Card');
      }
    }

    return () => {
      if (typewriterInterval.current) {
        clearInterval(typewriterInterval.current);
      }
    };
  }, [visible, flipped]);

  const handleCardPress = (card, index) => {
    
    if (!flipped) {
      // First press: flip all cards and scale them up
      setFlipped(true);
      setSelectedIndex(index); // Pre-select the tapped card
      
      // Animate all cards to full size and flip simultaneously
      Animated.parallel([
        Animated.stagger(100, 
          flipAnims.map(anim => 
            Animated.timing(anim, {
              toValue: 1,
              duration: 600,
              useNativeDriver: true,
            })
          )
        ),
        Animated.stagger(100, 
          scaleAnims.map(anim => 
            Animated.timing(anim, {
              toValue: 1,
              duration: 600,
              useNativeDriver: true,
            })
          )
        ),
      ]).start(() => {
        setShowGlow(true);
      });

      if (onCardSelected) {
        onCardSelected(card);
      }
    } else {
      // Cards are already flipped
      if (selectedIndex === index) {
        // If the same card is tapped again, show it in fullscreen
        setFullscreenCard(card);
      } else {
        // If a different card is tapped, just update the selection
        setSelectedIndex(index);
        if (onCardSelected) {
          onCardSelected(card);
        }
      }
    }
  };

  const handleKeep = () => {
    if (onKeep) onKeep(); // Parent handles closing the modal
  };

  // --- MERGED LOGIC IS HERE ---
  const handleReroll = () => {
    if (rerollsRemaining > 0) {
      // We have free rerolls, just call onReroll
      setSelectedIndex(null);
      setFlipped(false); // Reset to show card backs again
      setShowGlow(false); // Reset glow
      flipAnims.forEach(anim => anim.setValue(0)); // Reset flip
      scaleAnims.forEach(anim => anim.setValue(0.85)); // Reset scale to small
      if (onReroll) onReroll();
    } else {
      // No free rerolls, show purchase confirmation
      Alert.alert(
        'Purchase 3 Rerolls', // Updated title to match button
        'This will cost $0.50. Continue?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Purchase', onPress: () => {
              // Call the buy function
              if(onBuyReroll) onBuyReroll();
              
              // We don't reset the flip here, because the purchase
              // might fail. The parent component should handle
              // giving the new cards (which triggers a rerender)
              // and *then* we will reroll.
              // If onBuyReroll *is* the reroll, uncomment below:
              // setSelectedIndex(null);
              // setFlipped(false);
              // setShowGlow(false);
              // flipAnims.forEach(anim => anim.setValue(0));
            } 
          }
        ]
      );
    }
  };
  
  // --- UPDATED LOGIC FOR BUY BUTTON ---
  // The 'Buy' button will now just trigger the same handleReroll logic
  const handleBuyRerollPress = () => {
    // This just calls handleReroll, which already has the Alert logic
    handleReroll();
  };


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

  const renderCard = (card, index) => {
    const isSelected = selectedIndex === index;
    const showFront = flipped;
    const floatAnim = [card1Float, card2Float, card3Float, card4Float, card5Float][index];
    const flipAnim = flipAnims[index];
    const scaleAnim = scaleAnims[index];

    // Horizontal layout - no rotation
    const cardRotation = '0deg';
    const cardScale = index === 2 ? 1.05 : 1; // Middle card slightly larger
    const cardElevation = index === 2 ? -5 : 0; // Middle card slightly raised

    // Interpolations for 3D flip
    const frontInterpolate = flipAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['0deg', '180deg'],
    });
    const backInterpolate = flipAnim.interpolate({
      inputRange: [0, 1],
      outputRange: ['180deg', '360deg'],
    });

    const frontAnimatedStyle = {
      transform: [{ rotateY: frontInterpolate }],
    };
    const backAnimatedStyle = {
      transform: [{ rotateY: backInterpolate }],
    };

    const ownedCard = userCards.find(c => c.id === card.id);
    const copies = ownedCard ? ownedCard.copies : 0;

    return (
      <Animated.View
        key={`card-${index}`}
        style={[
          styles.cardWrapper,
          { 
            transform: [
              { translateY: floatAnim },
              { scale: scaleAnim.interpolate({
                inputRange: [0.85, 1],
                outputRange: [0.85, isSelected ? 1.15 : cardScale]
              })},
              { translateY: isSelected ? cardElevation - 15 : cardElevation }, // Selected card rises
            ],
            zIndex: isSelected ? 10 : (index === 2 ? 5 : 1), // Selected card always on top
          }
        ]}
      >
        {/* Floating Arrow */}
        {isSelected && flipped && (
          <Animated.View style={[styles.arrowContainer, { transform: [{ translateY: arrowFloat }] }]}>
            <FontAwesome5 name="chevron-down" size={24} color={currentBackground?.accentColor || '#00ff88'} />
          </Animated.View>
        )}
        <TouchableOpacity
          onPress={() => handleCardPress(card, index)}
          style={[
            styles.card,
            isSelected && flipped && styles.selectedIndicator
          ]}
        >
          {/* Card Back */}
          <Animated.View style={[styles.cardFace, styles.cardBack, frontAnimatedStyle]}>
            <Image 
              source={{ uri: CARD_BACK_URL }}
              style={styles.cardImage}
              resizeMode="cover"
            />
            
            {/* Pre-flip glow for rare cards (subtle hint) */}
            {(card.rarity >= 2) && !flipped && (
              <Animated.View 
                style={[
                  styles.glowBorder,
                  {
                    borderColor: getRarityColor(card.rarity),
                    shadowColor: getRarityColor(card.rarity),
                    shadowOpacity: glowPulse.interpolate({
                      inputRange: [1, 1.15],
                      outputRange: [0.3, 0.5],
                    }),
                    shadowRadius: glowPulse.interpolate({
                      inputRange: [1, 1.15],
                      outputRange: [8, 12],
                    }),
                  }
                ]}
              />
            )}
            
            {/* Pulsing color overlay for dramatic effect */}
            {(card.rarity >= 2) && !flipped && (
              <Animated.View 
                style={[
                  styles.colorOverlay,
                  {
                    backgroundColor: getRarityColor(card.rarity),
                    opacity: glowPulse.interpolate({
                      inputRange: [1, 1.15],
                      outputRange: [0.08, 0.15],
                    }),
                  }
                ]}
              />
            )}
            
            {!flipped && (
              <View style={[styles.tapHint, { backgroundColor: currentBackground?.accentColor + '90' || 'rgba(0,255,136,0.9)' }]}>
                <Text style={styles.tapHintText}>TAP</Text>
              </View>
            )}
          </Animated.View>

          {/* Card Front */}
          <Animated.View style={[styles.cardFace, backAnimatedStyle]}>
            {card.image_url ? (
              <Image 
                source={{ uri: card.image_url }}
                style={styles.cardImage}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.fallbackCard}>
                <Text style={styles.fallbackNumber}>{index + 1}</Text>
                <Text style={styles.fallbackName}>{card.name}</Text>
              </View>
            )}
            
            {/* Pulsating border glow for rare cards */}
            {(card.rarity >= 2) && showGlow && flipped && (
              <Animated.View 
                style={[
                  styles.glowBorder,
                  {
                    borderColor: getRarityColor(card.rarity),
                    shadowColor: getRarityColor(card.rarity),
                    shadowOpacity: glowPulse.interpolate({
                      inputRange: [1, 1.15],
                      outputRange: [0.6, 0.95],
                    }),
                    shadowRadius: glowPulse.interpolate({
                      inputRange: [1, 1.15],
                      outputRange: [10, 20],
                    }),
                  }
                ]}
              />
            )}
            
            {flipped && copies > 0 && (
              <View style={[styles.copiesContainer, { backgroundColor: getRarityColor(card.rarity) }]}>
                <Text style={styles.copiesText}>x{copies}</Text>
              </View>
            )}
          </Animated.View>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  // Safety check: Don't render if cardChoices is not available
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
      <TouchableWithoutFeedback>
        <View style={styles.overlay}>
          {/* Show fullscreen view OR card selection view */}
          {fullscreenCard ? (
            // Fullscreen Card View
            <TouchableOpacity 
              style={styles.fullscreenWrapper} 
              activeOpacity={1}
              onPress={() => setFullscreenCard(null)}
            >
              <View style={styles.fullscreenContainer}>
                <Image
                  source={{ uri: fullscreenCard.image_url }}
                  style={styles.fullscreenImage}
                  resizeMode="contain"
                />
                <View style={[styles.fullscreenInfo, { backgroundColor: 'rgba(0,0,0,0.8)' }]}>
                  <Text style={[styles.fullscreenName, { color: getRarityColor(fullscreenCard.rarity) }]}>
                    {fullscreenCard.name}
                  </Text>
                  <Text style={[styles.fullscreenRarity, { color: getRarityColor(fullscreenCard.rarity) }]}>
                    {`${fullscreenCard.rarity}★ ${['', 'COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'][fullscreenCard.rarity] || ''}`}
                  </Text>
                  {fullscreenCard.points && (
                    <Text style={styles.fullscreenPower}>
                      Power: {fullscreenCard.points}
                    </Text>
                  )}
                  {fullscreenCard.description && (
                    <Text style={styles.fullscreenDescription}>
                      {fullscreenCard.description}
                    </Text>
                  )}
                </View>
                <TouchableOpacity 
                  style={styles.closeButton}
                  onPress={() => setFullscreenCard(null)}
                >
                  <FontAwesome5 name="times" size={24} color="#fff" />
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          ) : (
            // Card Selection View
            <>
              <Text style={[styles.title, { color: currentBackground?.accentColor || '#00ff88' }]}>
                {typedTitle}
              </Text>
              
              <View style={styles.cardsContainer}>
                {cardChoices.map((card, index) => renderCard(card, index))}
              </View>

              {!flipped && (
                <Text style={styles.instruction}>
                  Tap a card to reveal all
                </Text>
              )}

              {flipped && (
                <>
                  <Text style={styles.zoomHint}>
                    Tap a card to zoom in on the art
                  </Text>
                  
                  <TouchableOpacity
                    onPress={handleKeep}
                    style={[styles.keepButton, { 
                      backgroundColor: currentBackground?.accentColor + '30' || 'rgba(0,255,136,0.3)',
                      borderColor: currentBackground?.accentColor || '#00ff88'
                    }]}
                  >
                    <Text style={[styles.keepButtonText, { color: currentBackground?.accentColor || '#00ff88' }]}>
                      ✓ KEEP CARD
                    </Text>
                  </TouchableOpacity>

                  <View style={styles.rerollSection}>
                    <Text style={styles.rerollInfo}>
                      Rerolls remaining: {rerollsRemaining}
                    </Text>
                    
                    {rerollsRemaining > 0 ? (
                      <TouchableOpacity
                        onPress={handleReroll}
                        style={styles.rerollButton}
                      >
                        <Text style={styles.rerollButtonText}>
                          🎲 REROLL ({rerollsRemaining} left)
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        onPress={() => Alert.alert('Coming Soon!', 'This feature is not yet available in the beta.')}
                        style={[styles.buyButton, { opacity: 0.6 }]}
                      >
                        <Text style={styles.buyButtonText}>
                          ✨ COMING SOON
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </>
              )}
            </>
          )}
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

// STYLES (No changes, just copy-pasted)
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontFamily: fonts.orbitronBold,
    marginBottom: 40, // Increased margin to create more space
    textAlign: 'center',
    letterSpacing: 2,
    minHeight: 30, // Added to prevent layout shift
  },
  instruction: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 30,
    textAlign: 'center',
  },
  zoomHint: {
    fontSize: 13,
    color: '#ffffff',
    marginBottom: 20,
    textAlign: 'center',
    fontWeight: '600',
    letterSpacing: 0.5,
    textShadowColor: '#00ff88',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  cardsContainer: {
    flexDirection: 'row',
    gap: 12, // Normal gap between cards
    justifyContent: 'center',
    marginBottom: 40,
    paddingHorizontal: 20,
  },
  cardWrapper: {
    alignItems: 'center',
  },
  arrowContainer: {
    position: 'absolute',
    top: -35, // Position above the card
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  card: {
    width: 110,
    height: 157,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 5,
  },
  selectedCard: {
    borderColor: '#00ff88',
    borderWidth: 3,
    shadowColor: '#00ff88',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 15,
  },
  selectedIndicator: {
    transform: [{ scale: 1.05 }],
    elevation: 15,
  },
  cardContent: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  cardFace: {
    width: '100%',
    height: '100%',
    position: 'absolute',
    backfaceVisibility: 'hidden',
  },
  cardBack: {
    // No specific styles needed here now
  },
  glowBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 6,
    borderWidth: 2,
    pointerEvents: 'none',
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  colorOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 6,
    pointerEvents: 'none',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  tapHint: {
    position: 'absolute',
    bottom: 12,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingVertical: 4,
  },
  tapHintText: {
    color: '#000',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 2,
  },
  fallbackCard: {
    width: '100%',
    height: '100%',
    backgroundColor: 'yellow',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 10,
  },
  fallbackNumber: {
    fontSize: 40,
    fontWeight: 'bold',
    color: 'black',
  },
  fallbackName: {
    fontSize: 10,
    color: 'black',
    marginTop: 8,
    textAlign: 'center',
  },
  keepButton: {
    width: '100%',
    maxWidth: 400,
    paddingVertical: 16,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    marginBottom: 20,
  },
  keepButtonText: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 2,
  },
  rerollSection: {
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    gap: 12,
  },
  rerollInfo: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
    fontWeight: '600',
  },
  rerollButton: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#ff6b00',
    backgroundColor: 'rgba(255,107,0,0.2)',
    alignItems: 'center',
  },
  rerollButtonText: {
    color: '#ff6b00',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 1,
  },
  buyButton: {
    width: '100%',
    paddingVertical: 14,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#ffd700',
    backgroundColor: 'rgba(255,215,0,0.2)',
    alignItems: 'center',
  },
  buyButtonText: {
    color: '#ffd700',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 1,
  },
  copiesContainer: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  copiesText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },
  // --- Fullscreen Modal Styles (from CommunityScreen) ---
  fullscreenWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 50, // Add padding
  },
  fullscreenContainer: {
    width: '90%',
    maxWidth: 400,
    alignItems: 'center',
    justifyContent: 'center', // Center content vertically
    position: 'relative',
  },
  fullscreenImage: {
    width: '100%',
    aspectRatio: 5 / 7, // Standard card aspect ratio
    borderRadius: 15,
    marginBottom: 20, // Add space between card and info
  },
  fullscreenInfo: {
    position: 'relative', // Changed from absolute
    bottom: 'auto', // Reset positioning
    left: 'auto',
    right: 'auto',
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
    width: '100%', // Ensure it takes full width
  },
  fullscreenName: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  fullscreenRarity: {
    fontSize: 14,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  fullscreenPower: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
    marginTop: 8,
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
    top: 0, // Adjust to be relative to the container
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
});