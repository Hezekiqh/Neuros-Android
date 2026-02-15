import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  View, 
  Text, 
  Modal, 
  TouchableOpacity, 
  StyleSheet, 
  Image, 
  Animated,
  Easing,
  PanResponder,
  Dimensions,
  FlatList,
  Alert,
  ScrollView,
  Linking
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import * as Haptics from '../../../utils/haptics';
import { useCards } from '../../../CardContext';
import { fonts } from '../../../utils/fonts';
import { supabase } from '../../Superbase/supabaseClient';
import { purchaseProduct, PRODUCT_IDS, getProducts, restorePurchases } from '../../../utils/nativeIAP';
import { LEGAL_URLS } from '../../../constants/legal';

const CARD_BACK_URL = 'https://lefashqemgxgnksrrcuv.supabase.co/storage/v1/object/public/Card%20Back/CardBack%20(1).png';
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Constants for card dimensions and animations
// Large base size to maintain quality when scaled to 2x
const CARD_WIDTH = 150;  // Even larger base for crystal-clear quality when scaled
const CARD_HEIGHT = 215; // Even larger base for crystal-clear quality when scaled
const SWIPE_THRESHOLD = 100;
const SWIPE_VELOCITY_THRESHOLD = 0.5;

// Phases of the card selection experience
const PHASES = {
  SHUFFLING: 'shuffling',
  DEALING: 'dealing',
  FLIPPING: 'flipping',
  SWIPING: 'swiping',
  REVEALING: 'revealing', // NEW: Scroll through hidden cards
  FINAL_REVIEW: 'final_review', // NEW: Show chosen vs passed cards
  CAROUSEL: 'carousel',
  FULLSCREEN: 'fullscreen'
};

export default function CardSelectionModal({ 
  visible, 
  cardChoices, 
  onCardSelected,
  currentBackground,
  rerollsRemaining = 0,
  reshufflesRemaining = 1, // Reshuffles get new cards (1 per day for premium)
  redealsRemaining = 3, // Redeals restart with same cards (3 per day for premium)
  isPremium = false, // 💎 Premium status from parent
  isDailyCardDrop = false, // 🔥 Daily card drop vs level up reward
  onKeep,
  onReroll,
  onReshuffle, // Handler to get completely new cards
  onRedeal, // Handler to notify parent of redeal usage
  onBuyReroll,
  onPremiumPurchased, // 💎 Callback when premium is purchased
}) {
  const { userCards } = useCards();
  
  // Detect Pastel Dreams theme for special styling
  const isPastelDreams = currentBackground?.id === 'pastel' || 
                         currentBackground?.name?.toLowerCase()?.includes('pastel');
  const isMinimalWhite = currentBackground?.id === 'minimal-white';
  const isMinimalDark = currentBackground?.id === 'minimal-dark';
  const isLightTheme = isPastelDreams || isMinimalWhite;
  
  // Button colors for light vs dark themes
  const buttonBgColor = isPastelDreams ? '#ec4899' : (currentBackground?.accentColor || '#00ff88');
  
  // Helper to check if a hex color is light (needs dark text)
  const isColorLight = (hexColor) => {
    if (!hexColor) return false;
    const hex = hexColor.replace('#', '');
    const r = parseInt(hex.substr(0, 2), 16);
    const g = parseInt(hex.substr(2, 2), 16);
    const b = parseInt(hex.substr(4, 2), 16);
    // Calculate luminance - if > 128, it's a light color
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b);
    return luminance > 128;
  };
  
  // Use black text on light button backgrounds
  const isLightButtonBg = isColorLight(buttonBgColor);
  const buttonTextColor = isLightButtonBg ? '#000000' : '#ffffff';
  const buttonBorderColor = isLightTheme ? 'rgba(0,0,0,0.5)' : '#ffffff';
  
  // === PHASE STATE ===
  const [phase, setPhase] = useState(PHASES.SHUFFLING);
  const [rerollCounter, setRerollCounter] = useState(0); // Counter to force useEffect trigger
  const [localReshuffles, setLocalReshuffles] = useState(reshufflesRemaining); // Track reshuffles locally
  const [localRedeals, setLocalRedeals] = useState(redealsRemaining); // Track redeals locally
  const [showPremiumPopup, setShowPremiumPopup] = useState(false); // Premium upsell popup
  const [premiumPopupType, setPremiumPopupType] = useState('reshuffle'); // 'reshuffle' or 'redeal'
  const [purchaseLoading, setPurchaseLoading] = useState(false); // Loading state for purchases
  
  // === CARD STATES ===
  const [flippedCards, setFlippedCards] = useState([false, false, false, false, false]);
  const [collectedCards, setCollectedCards] = useState([]); // Cards swiped off
  const [currentSwipeIndex, setCurrentSwipeIndex] = useState(0); // Which card is being swiped
  const [selectedCardIndices, setSelectedCardIndices] = useState([]); // Array of selected card indices (up to 3)
  const [fullscreenCard, setFullscreenCard] = useState(null);
  const [carouselData, setCarouselData] = useState([]);
  const [focusedCardIndex, setFocusedCardIndex] = useState(0); // Currently focused card in flipping phase
  const [currentRevealIndex, setCurrentRevealIndex] = useState(0); // NEW: Track which hidden card (0 or 1) is being revealed
  
  // === PRE-COMPUTED OWNERSHIP DATA ===
  // Store ownership counts upfront to avoid delay when card flips
  const [cardOwnership, setCardOwnership] = useState({});
  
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
      float: new Animated.Value(0), // For floating animation
      floatRotation: new Animated.Value(0), // For gentle rotation during float
    }))
  ).current;
  
  // Track floating animations so we can stop them
  const floatingAnimations = useRef([]).current;
  
  // Flip animations for each card
  const flipAnims = useRef(
    Array(5).fill(null).map(() => new Animated.Value(0))
  ).current;
  
  // Swipe animation for current card
  const swipeAnim = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const swipeRotation = useRef(new Animated.Value(0)).current;
  const swipeOpacity = useRef(new Animated.Value(1)).current;
  
  // Carousel animations
  const carouselScrollX = useRef(new Animated.Value(0)).current;
  const flatListRef = useRef(null);
  const isInfiniteLooping = useRef(false);
  
  // Floating animation for carousel cards (selected cards)
  const carouselFloatAnims = useRef(
    Array(3).fill(null).map(() => new Animated.Value(0))
  ).current;
  
  // Border pulse animations for carousel cards (selected cards)
  const carouselBorderPulseAnims = useRef(
    Array(3).fill(null).map(() => new Animated.Value(0))
  ).current;
  
  // Floating animation for missed cards
  const missedFloatAnims = useRef(
    Array(2).fill(null).map(() => new Animated.Value(0))
  ).current;
  
  // Border pulse animations for missed cards
  const missedBorderPulseAnims = useRef(
    Array(2).fill(null).map(() => new Animated.Value(0))
  ).current;
  
  // Glow pulse animations for flipped cards
  const glowPulseAnims = useRef(
    Array(5).fill(null).map(() => new Animated.Value(1))
  ).current;
  
  // Border pulse animations for ALL cards (slow pulsating rarity border)
  const borderPulseAnims = useRef(
    Array(5).fill(null).map(() => new Animated.Value(0))
  ).current;
  
  // Shimmer animation for floating unflipped cards
  const shimmerAnims = useRef(
    Array(5).fill(null).map(() => new Animated.Value(0))
  ).current;
  
  // Screen swipe gesture for navigating cards
  const screenSwipeX = useRef(new Animated.Value(0)).current;
  
  // Typewriter effect
  const [typedTitle, setTypedTitle] = useState('');
  const typewriterInterval = useRef(null);
  
  // Typewriter visual shake animation (no haptics)
  const typewriterShakeAnim = useRef(new Animated.Value(0)).current;

  // === SYNC FLIP ANIMATIONS WITH STATE ===
  // This ensures that when navigating between cards, the flip animation value
  // matches the flippedCards state (fixes the "first card doesn't flip" bug)
  useEffect(() => {
    if (phase === PHASES.FLIPPING || phase === PHASES.REVEALING) {
      flippedCards.forEach((isFlipped, index) => {
        // If card should be flipped but animation value might be at 0, set it to 1
        if (isFlipped) {
          flipAnims[index].setValue(1);
        }
      });
    }
  }, [focusedCardIndex, phase, flippedCards]);

  // Track if this is the first open (to know when to reset counts)
  const isFirstOpen = useRef(true);
  const hasInitializedCounts = useRef(false);

  // === SYNC LOCAL COUNTS WITH PROPS - ONLY INITIALIZE ONCE PER SESSION ===
  // The local counts should persist across multiple card selections until they're used
  // Only reset from props when component first mounts or when props actually change from parent
  useEffect(() => {
    if (visible) {
      // Only sync if we haven't initialized yet, or if props changed from a database update
      if (!hasInitializedCounts.current) {
        console.log(`🔄 [CardSelectionModal] Initializing counts from props - Redeals: ${redealsRemaining}, Reshuffles: ${reshufflesRemaining}`);
        setLocalReshuffles(reshufflesRemaining);
        setLocalRedeals(redealsRemaining);
        hasInitializedCounts.current = true;
      }
    }
  }, [visible]);
  
  // Update local state when props change (e.g., after database update completes)
  useEffect(() => {
    // Only update if the props actually changed to a different value
    // This handles the case where useRedeal/useReshuffle updates the profile
    if (hasInitializedCounts.current) {
      console.log(`🔄 [CardSelectionModal] Props changed - Syncing Redeals: ${redealsRemaining}, Reshuffles: ${reshufflesRemaining}`);
      setLocalReshuffles(reshufflesRemaining);
      setLocalRedeals(redealsRemaining);
    }
  }, [reshufflesRemaining, redealsRemaining]);

  // === PRE-COMPUTE OWNERSHIP DATA WHEN MODAL OPENS ===
  // This ensures ownership counts are ready BEFORE cards flip
  useEffect(() => {
    if (visible && cardChoices && cardChoices.length > 0) {
      const ownership = {};
      cardChoices.forEach(card => {
        if (card && card.id) {
          const ownedCard = userCards?.find(c => c.id === card.id);
          ownership[card.id] = ownedCard ? ownedCard.copies : 0;
        }
      });
      setCardOwnership(ownership);
    }
  }, [visible, cardChoices, userCards]);

  // === RESET EVERYTHING WHEN MODAL OPENS OR CARDS CHANGE ===
  useEffect(() => {
    if (visible && cardChoices && cardChoices.length > 0) {
      resetAllState();
      // Small delay to ensure state is reset before starting animations
      setTimeout(() => {
        startShuffleSequence();
      }, 100);
    }
  }, [visible, cardChoices, rerollCounter]); // Add rerollCounter to dependencies

  useEffect(() => {
    if (phase === PHASES.CAROUSEL) {
      const selected = selectedCardIndices.map(index => cardChoices[index]);
      if (selected.length > 1) {
        setCarouselData([selected[selected.length - 1], ...selected, selected[0]]);
      } else {
        setCarouselData(selected);
      }
      
      // Start floating animations for selected cards
      carouselFloatAnims.forEach((anim, index) => {
        // Stagger the start time for each card
        setTimeout(() => {
          Animated.loop(
            Animated.sequence([
              Animated.timing(anim, {
                toValue: -8,
                duration: 2000 + (index * 200), // Slightly different durations for variety
                easing: Easing.inOut(Easing.ease),
                useNativeDriver: true,
              }),
              Animated.timing(anim, {
                toValue: 0,
                duration: 2000 + (index * 200),
                easing: Easing.inOut(Easing.ease),
                useNativeDriver: true,
              }),
            ])
          ).start();
        }, index * 150); // Stagger start times
      });
      
      // Start floating animations for missed cards
      missedFloatAnims.forEach((anim, index) => {
        setTimeout(() => {
          Animated.loop(
            Animated.sequence([
              Animated.timing(anim, {
                toValue: -6,
                duration: 2200 + (index * 300),
                easing: Easing.inOut(Easing.ease),
                useNativeDriver: true,
              }),
              Animated.timing(anim, {
                toValue: 0,
                duration: 2200 + (index * 300),
                easing: Easing.inOut(Easing.ease),
                useNativeDriver: true,
              }),
            ])
          ).start();
        }, index * 200);
      });
      
      // 🌟 Start border pulse animations for selected cards
      carouselBorderPulseAnims.forEach((anim, index) => {
        setTimeout(() => {
          Animated.loop(
            Animated.sequence([
              Animated.timing(anim, {
                toValue: 1,
                duration: 1500,
                easing: Easing.inOut(Easing.ease),
                useNativeDriver: false,
              }),
              Animated.timing(anim, {
                toValue: 0,
                duration: 1500,
                easing: Easing.inOut(Easing.ease),
                useNativeDriver: false,
              }),
            ])
          ).start();
        }, index * 100);
      });
      
      // 🌟 Start border pulse animations for missed cards
      missedBorderPulseAnims.forEach((anim, index) => {
        setTimeout(() => {
          Animated.loop(
            Animated.sequence([
              Animated.timing(anim, {
                toValue: 1,
                duration: 1800,
                easing: Easing.inOut(Easing.ease),
                useNativeDriver: false,
              }),
              Animated.timing(anim, {
                toValue: 0,
                duration: 1800,
                easing: Easing.inOut(Easing.ease),
                useNativeDriver: false,
              }),
            ])
          ).start();
        }, index * 150);
      });
    }
  }, [phase]);

  const resetAllState = () => {
    setPhase(PHASES.SHUFFLING);
    setFlippedCards([false, false, false, false, false]);
    setCollectedCards([]);
    setCurrentSwipeIndex(0);
    setSelectedCardIndices([]); // Reset to empty array
    setFullscreenCard(null);
    setTypedTitle('');
    setCarouselData([]);
    setFocusedCardIndex(0); // Reset focused card
    
    // Reset animation lock
    isAnimatingRef.current = false;
    
    // Stop all floating animations
    floatingAnimations.forEach(anim => {
      if (anim) anim.stop();
    });
    floatingAnimations.length = 0;
    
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
      card.float.setValue(0);
      card.floatRotation.setValue(0);
    });
    
    flipAnims.forEach(anim => anim.setValue(0));
  };

  // === TYPEWRITER EFFECT ===
  const startTypewriter = useCallback((text, speed = 80) => {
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
    }, speed);
  }, []);

  useEffect(() => {
    return () => {
      if (typewriterInterval.current) {
        clearInterval(typewriterInterval.current);
      }
    };
  }, []);

  // Animation lock to prevent rapid taps from overlapping
  const isAnimatingRef = useRef(false);
  
  // === PHASE 1: SHUFFLE SEQUENCE ===
  const startShuffleSequence = () => {
    if (isDailyCardDrop) {
      // For daily card drops: Just show "Daily Card Drop" with extended display time
      startTypewriter('Daily Card Drop', 80); // Slower typewriter for more impact
    } else {
      // For level up rewards: Just show the single line
      startTypewriter('I wonder who you\'ll get?');
    }
    
    // Cards descend from above with magical sparkle effect
    cardChoices.forEach((_, index) => {
      // Start each card high above screen
      cardPositions[index].y.setValue(-200 - (index * 50)); // Stagger starting positions
      cardPositions[index].opacity.setValue(0);
      cardPositions[index].scale.setValue(0.5);
      
      setTimeout(() => {
        Animated.parallel([
          // Fade in
          Animated.timing(cardPositions[index].opacity, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
          // Descend from above with ease
          Animated.timing(cardPositions[index].y, {
            toValue: 0,
            duration: 1200,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          // Scale up
          Animated.spring(cardPositions[index].scale, {
            toValue: 1,
            tension: 30,
            friction: 7,
            useNativeDriver: true,
          }),
          // Gentle rotation during descent
          Animated.timing(cardPositions[index].rotation, {
            toValue: 0,
            duration: 1200,
            useNativeDriver: true,
          }),
        ]).start();
      }, index * 150); // Stagger each card
    });
    
    // After all cards descended, move to dealing phase
    setTimeout(() => {
      startDealingSequence();
    }, cardChoices.length * 150 + 1400);
  };

  // === PHASE 2: DEALING SEQUENCE ===
  const startDealingSequence = () => {
    setPhase(PHASES.DEALING);
    // Keep the same title from shuffling phase
    
    
    // Calculate horizontal positions for carousel (centered card with scaled down neighbors)
    const centerX = 0;
    const sideOffset = 160; // Spacing between cards
    
    // Move cards to carousel formation
    cardChoices.forEach((_, index) => {
      setTimeout(() => {
        // Position relative to focused card (initially 0)
        const relativePosition = index - focusedCardIndex;
        let finalX = centerX + (relativePosition * sideOffset);
        let finalScale = relativePosition === 0 ? 1.0 : 0.7; // Center card normal size, others smaller
        let finalY = relativePosition === 0 ? 0 : 30; // Center card centered, others slightly lower
        
        
        // Card appears with bounce into carousel position
        Animated.parallel([
          Animated.timing(cardPositions[index].opacity, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }),
          Animated.spring(cardPositions[index].x, {
            toValue: finalX,
            tension: 40,
            friction: 7,
            useNativeDriver: true,
          }),
          Animated.spring(cardPositions[index].y, {
            toValue: finalY,
            tension: 40,
            friction: 7,
            useNativeDriver: true,
          }),
          Animated.spring(cardPositions[index].rotation, {
            toValue: 0,
            tension: 40,
            friction: 7,
            useNativeDriver: true,
          }),
          Animated.spring(cardPositions[index].scale, {
            toValue: finalScale,
            tension: 40,
            friction: 7,
            useNativeDriver: true,
          }),
        ]).start();
      }, index * 250);
    });
    
    // After all cards dealt, move to flipping phase
    setTimeout(() => {
      setPhase(PHASES.FLIPPING);
      startTypewriter('Select 3 Cards');
      
      // Start floating animation for all unflipped cards
      startFloatingAnimations();
    }, cardChoices.length * 250 + 800);
  };
  
  // === FLOATING ANIMATION FOR UNSELECTED CARDS ===
  const startFloatingAnimations = () => {
    // Stop any existing floating animations
    floatingAnimations.forEach(anim => {
      if (anim) anim.stop();
    });
    floatingAnimations.length = 0;
    
    cardChoices.forEach((_, index) => {
      // Only animate cards that haven't been flipped yet
      if (!flippedCards[index]) {
        // Stagger the animation start for a more mystical effect
        const delay = index * 300;
        const floatDuration = 2500 + (index * 200); // Slower, smoother durations
        const shimmerDuration = 3000 + (index * 150);
        
        setTimeout(() => {
          // Vertical floating animation - smoother with longer duration
          const floatAnim = Animated.loop(
            Animated.sequence([
              Animated.timing(cardPositions[index].float, {
                toValue: -10, // Float up (slightly less distance)
                duration: floatDuration,
                easing: Easing.bezier(0.45, 0, 0.55, 1), // Smooth ease-in-out
                useNativeDriver: true,
              }),
              Animated.timing(cardPositions[index].float, {
                toValue: 6, // Float down slightly below start
                duration: floatDuration,
                easing: Easing.bezier(0.45, 0, 0.55, 1), // Smooth ease-in-out
                useNativeDriver: true,
              }),
            ])
          );
          floatAnim.start();
          floatingAnimations.push(floatAnim);
          
          // Shimmer glow pulse for mysterious effect - slower and smoother
          const shimmerAnim = Animated.loop(
            Animated.sequence([
              Animated.timing(shimmerAnims[index], {
                toValue: 1,
                duration: shimmerDuration,
                easing: Easing.bezier(0.45, 0, 0.55, 1),
                useNativeDriver: false,
              }),
              Animated.timing(shimmerAnims[index], {
                toValue: 0,
                duration: shimmerDuration,
                easing: Easing.bezier(0.45, 0, 0.55, 1),
                useNativeDriver: false,
              }),
            ])
          );
          shimmerAnim.start();
          floatingAnimations.push(shimmerAnim);
        }, delay);
      }
    });
  };

  // Navigate carousel left/right
  const navigateCarousel = useCallback((direction) => {
    // 🎮 Light haptic for card navigation
    Haptics.selectionAsync();
    
    // REVEALING phase: Navigate only between hidden cards
    if (phase === PHASES.REVEALING) {
      const unselectedIndices = cardChoices
        .map((_, idx) => idx)
        .filter(idx => !selectedCardIndices.includes(idx));
      
      const currentIndexInUnselected = unselectedIndices.indexOf(focusedCardIndex);
      let newIndexInUnselected = currentIndexInUnselected + direction;
      
      // Clamp to valid range (no wrapping in reveal mode)
      if (newIndexInUnselected < 0) newIndexInUnselected = 0;
      if (newIndexInUnselected >= unselectedIndices.length) newIndexInUnselected = unselectedIndices.length - 1;
      
      const targetIndex = unselectedIndices[newIndexInUnselected];
      setFocusedCardIndex(targetIndex);
      
      // Animate all cards - focus on new target
      cardChoices.forEach((_, cardIndex) => {
        if (cardIndex === targetIndex) {
          // Focus this hidden card
          Animated.parallel([
            Animated.spring(cardPositions[cardIndex].scale, {
              toValue: 1.2,
              tension: 50,
              friction: 8,
              useNativeDriver: true,
            }),
            Animated.spring(cardPositions[cardIndex].x, {
              toValue: 0, // Center
              tension: 50,
              friction: 8,
              useNativeDriver: true,
            }),
            Animated.spring(cardPositions[cardIndex].y, {
              toValue: -20,
              tension: 50,
              friction: 8,
              useNativeDriver: true,
            }),
            Animated.spring(cardPositions[cardIndex].opacity, {
              toValue: 1,
              tension: 50,
              friction: 8,
              useNativeDriver: true,
            }),
          ]).start();
        } else {
          // Dim other cards
          Animated.parallel([
            Animated.spring(cardPositions[cardIndex].scale, {
              toValue: 0.5,
              tension: 50,
              friction: 8,
              useNativeDriver: true,
            }),
            Animated.spring(cardPositions[cardIndex].opacity, {
              toValue: 0.3,
              tension: 50,
              friction: 8,
              useNativeDriver: true,
            }),
          ]).start();
        }
      });
      
      return;
    }
    
    // FLIPPING phase: Navigate through all cards (original logic)
    const newIndex = focusedCardIndex + direction;
    
    // Allow wrapping around - if at beginning and go left, wrap to end; if at end and go right, wrap to beginning
    let targetIndex;
    if (newIndex < 0) {
      targetIndex = cardChoices.length - 1; // Wrap to last card
    } else if (newIndex >= cardChoices.length) {
      targetIndex = 0; // Wrap to first card
    } else {
      targetIndex = newIndex;
    }
    
    setFocusedCardIndex(targetIndex);
    
    // Animate all cards to new positions
    const centerX = 0;
    const sideOffset = 160; // Match the dealing sequence offset
    
    cardChoices.forEach((_, index) => {
      const relativePosition = index - targetIndex;
      let finalX = centerX + (relativePosition * sideOffset);
      let finalScale = relativePosition === 0 ? 1.0 : 0.7; // Center card normal size, others 0.7x
      let finalY = relativePosition === 0 ? 0 : 30; // Adjust Y position for size difference
      let finalOpacity = Math.abs(relativePosition) > 2 ? 0 : 1; // Hide cards that are too far
      
      Animated.parallel([
        Animated.spring(cardPositions[index].x, {
          toValue: finalX,
          tension: 50,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.spring(cardPositions[index].y, {
          toValue: finalY,
          tension: 50,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.spring(cardPositions[index].scale, {
          toValue: finalScale,
          tension: 50,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.timing(cardPositions[index].opacity, {
          toValue: finalOpacity,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    });
  }, [phase, cardChoices, selectedCardIndices, focusedCardIndex, cardPositions]);

  // === SCREEN SWIPE PAN RESPONDER FOR CARD NAVIGATION ===
  // Use useMemo to recreate PanResponder when phase changes
  const screenPanResponder = React.useMemo(() => 
    PanResponder.create({
      onStartShouldSetPanResponder: () => false, // Don't capture on initial touch (allow taps through)
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponder: (_, gestureState) => {
        // Capture when user starts moving horizontally
        if (phase !== PHASES.FLIPPING && phase !== PHASES.REVEALING) return false;
        const isHorizontalSwipe = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) && Math.abs(gestureState.dx) > 5;
        return isHorizontalSwipe;
      },
      onMoveShouldSetPanResponderCapture: (_, gestureState) => {
        // Capture horizontal swipes even from children
        if (phase !== PHASES.FLIPPING && phase !== PHASES.REVEALING) return false;
        const isHorizontalSwipe = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) && Math.abs(gestureState.dx) > 5;
        return isHorizontalSwipe;
      },
      onPanResponderGrant: () => {
        screenSwipeX.setValue(0);
      },
      onPanResponderMove: (_, gestureState) => {
        screenSwipeX.setValue(gestureState.dx);
      },
      onPanResponderRelease: (_, gestureState) => {
        const swipeThreshold = 30;
        const velocityThreshold = 0.2;
        
        if (gestureState.dx > swipeThreshold || gestureState.vx > velocityThreshold) {
          // Swiped right - go to previous card
          Haptics.selectionAsync();
          navigateCarousel(-1);
        } else if (gestureState.dx < -swipeThreshold || gestureState.vx < -velocityThreshold) {
          // Swiped left - go to next card
          Haptics.selectionAsync();
          navigateCarousel(1);
        }
        
        // Reset swipe animation
        Animated.spring(screenSwipeX, {
          toValue: 0,
          tension: 50,
          friction: 8,
          useNativeDriver: true,
        }).start();
      },
      onPanResponderTerminationRequest: () => false, // Don't give up the responder
    }),
  [phase, navigateCarousel]);

  // === PHASE 3: INDIVIDUAL CARD FLIP ===
  const handleCardFlip = () => {
    const index = focusedCardIndex; // Always flip the centered card
    
    // Prevent rapid taps from overlapping animations
    if (isAnimatingRef.current) return;
    
    // Validate index is within bounds
    if (index < 0 || index >= cardChoices.length) {
      console.warn('Invalid focusedCardIndex:', index);
      return;
    }
    
    if (phase !== PHASES.FLIPPING && phase !== PHASES.REVEALING) return;
    
    // 🎮 Haptic feedback on card tap
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    // REVEALING phase: Reveal hidden cards
    if (phase === PHASES.REVEALING) {
      if (flippedCards[index]) return; // Already flipped
      
      // Lock animations during flip
      isAnimatingRef.current = true;
      
      // Reset flip animation to 0 first to ensure clean start
      flipAnims[index].setValue(0);
      
      // Flip animation with callback to verify completion
      Animated.spring(flipAnims[index], {
        toValue: 1,
        tension: 50,
        friction: 8,
        useNativeDriver: true,
      }).start(({ finished }) => {
        // Unlock animations after flip completes
        isAnimatingRef.current = false;
        // If animation didn't finish (interrupted), force the value
        if (!finished) {
          flipAnims[index].setValue(1);
        }
      });
      
      // Start pulsing glow animation for this card
      Animated.loop(
        Animated.sequence([
          Animated.timing(glowPulseAnims[index], {
            toValue: 1.3,
            duration: 1000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
          Animated.timing(glowPulseAnims[index], {
            toValue: 1,
            duration: 1000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
        ])
      ).start();
      
      // Flip this specific card
      const newFlipped = [...flippedCards];
      newFlipped[index] = true;
      setFlippedCards(newFlipped);
      
      // Get unselected indices
      const unselectedIndices = cardChoices
        .map((_, idx) => idx)
        .filter(idx => !selectedCardIndices.includes(idx));
      
      // Check if all hidden cards are now revealed
      const allHiddenRevealed = unselectedIndices.every(idx => newFlipped[idx]);
      
      if (allHiddenRevealed) {
        // All hidden cards revealed, transition to carousel
        setTimeout(() => {
          setPhase(PHASES.CAROUSEL);
          startTypewriter('Tap a card to view details!');
        }, 800);
      }
      
      return;
    }
    
    // FLIPPING phase: Original logic
    if (flippedCards[index]) return; // Already flipped
    
    // Check if user already selected 3 cards
    if (selectedCardIndices.length >= 3) return;
    
    // Lock animations during flip sequence
    isAnimatingRef.current = true;
    
    // Stop floating animation for this card
    cardPositions[index].float.stopAnimation();
    cardPositions[index].floatRotation.stopAnimation();
    
    // Reset float values to 0 for clean flip
    cardPositions[index].float.setValue(0);
    cardPositions[index].floatRotation.setValue(0);
    
    // Reset flip animation to 0 first to ensure clean start
    flipAnims[index].setValue(0);
    
    // DRAMATIC FLIP SEQUENCE
    // 1. First lift the card up and scale it slightly
    Animated.parallel([
      Animated.timing(cardPositions[index].y, {
        toValue: -30, // Lift up
        duration: 200,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(cardPositions[index].scale, {
        toValue: 1.15, // Scale up slightly
        duration: 200,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(() => {
      // 2. Then do the dramatic flip
      Animated.timing(flipAnims[index], {
        toValue: 1,
        duration: 600, // Smooth flip
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) {
          flipAnims[index].setValue(1);
        }
        
        // 🎮 Haptic feedback when card is revealed - intensity based on rarity
        // Rarity is a number: 1=Common, 2=Uncommon, 3=Rare, 4=Epic, 5=Legendary, 6=Mythic
        const revealedCard = cardChoices[index];
        const rarity = revealedCard?.rarity || 1;
        if (rarity >= 5) {
          // Legendary (5) or Mythic (6) - strong success haptic
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else if (rarity >= 3) {
          // Rare (3) or Epic (4) - heavy impact
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        } else {
          // Common (1) or Uncommon (2) - light impact
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        
        // 3. Settle back down with a bounce
        Animated.parallel([
          Animated.spring(cardPositions[index].y, {
            toValue: 0, // Back to original position
            tension: 40,
            friction: 6,
            useNativeDriver: true,
          }),
          Animated.spring(cardPositions[index].scale, {
            toValue: 1.0, // Back to normal scale
            tension: 40,
            friction: 6,
            useNativeDriver: true,
          }),
        ]).start(() => {
          // Unlock animations after flip sequence completes
          isAnimatingRef.current = false;
        });
      });
    });
    
    // DRAMATIC GLOW BURST: Start with intense flash then settle to pulse
    // Initial burst
    glowPulseAnims[index].setValue(2.0); // Start extra bright
    
    // Then transition to pulsing glow
    Animated.sequence([
      // Quick bright flash
      Animated.timing(glowPulseAnims[index], {
        toValue: 1.8,
        duration: 200,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
      // Settle to normal pulse
      Animated.timing(glowPulseAnims[index], {
        toValue: 1,
        duration: 300,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: false,
      }),
    ]).start(() => {
      // After burst, start continuous pulse
      Animated.loop(
        Animated.sequence([
          Animated.timing(glowPulseAnims[index], {
            toValue: 1.3,
            duration: 1000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
          Animated.timing(glowPulseAnims[index], {
            toValue: 1,
            duration: 1000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: false,
          }),
        ])
      ).start();
    });
    
    // 🌟 Start slow pulsating border animation for ALL cards
    Animated.loop(
      Animated.sequence([
        Animated.timing(borderPulseAnims[index], {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.timing(borderPulseAnims[index], {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
      ])
    ).start();
    
    // Flip this specific card - update state immediately
    const newFlipped = [...flippedCards];
    newFlipped[index] = true;
    setFlippedCards(newFlipped);
    
    // Add to selected cards
    const newSelected = [...selectedCardIndices, index];
    setSelectedCardIndices(newSelected);
    
    // Check if user selected 3 cards
    if (newSelected.length === 3) {
      // Transition to REVEALING phase to scroll through hidden cards
      setTimeout(() => {
        startTypewriter('Let\'s see what you passed on...');
        setPhase(PHASES.REVEALING);
        
        // Get the indices of unselected cards
        const unselectedIndices = cardChoices
          .map((_, idx) => idx)
          .filter(idx => !newSelected.includes(idx));
        
        // Navigate to the first hidden card
        const firstHiddenCardIndex = unselectedIndices[0];
        setFocusedCardIndex(firstHiddenCardIndex);
        setCurrentRevealIndex(0);
        
        // Position cards for revealing - focus on first hidden card
        cardChoices.forEach((_, cardIndex) => {
          if (cardIndex === firstHiddenCardIndex) {
            // Focus first hidden card - center and enlarge
            Animated.parallel([
              Animated.spring(cardPositions[cardIndex].scale, {
                toValue: 1.2,
                tension: 50,
                friction: 8,
                useNativeDriver: true,
              }),
              Animated.spring(cardPositions[cardIndex].x, {
                toValue: 0, // Center
                tension: 50,
                friction: 8,
                useNativeDriver: true,
              }),
              Animated.spring(cardPositions[cardIndex].y, {
                toValue: 60, // Move down so text is visible
                tension: 50,
                friction: 8,
                useNativeDriver: true,
              }),
              Animated.spring(cardPositions[cardIndex].opacity, {
                toValue: 1,
                tension: 50,
                friction: 8,
                useNativeDriver: true,
              }),
            ]).start();
          } else {
            // Dim other cards
            Animated.parallel([
              Animated.spring(cardPositions[cardIndex].scale, {
                toValue: 0.5,
                tension: 50,
                friction: 8,
                useNativeDriver: true,
              }),
              Animated.spring(cardPositions[cardIndex].opacity, {
                toValue: 0.3,
                tension: 50,
                friction: 8,
                useNativeDriver: true,
              }),
            ]).start();
          }
        });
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
      5: '#FFD700', // Gold - Legendary (brilliant gold)
      4: '#c957ff', // Purple - Epic (brighter vibrant purple)
      3: '#00d4ff', // Blue - Rare (brighter electric cyan)
      2: '#00ff88', // Green - Uncommon (vibrant neon green)
      1: '#b0b0b0'  // Gray - Common (subtle gray)
    };
    return colors[rarity] || '#808080';
  };
  
  // Get secondary glow color for multi-layer effects (higher rarities get fancier dual-tone glows)
  const getRaritySecondaryColor = (rarity) => {
    const colors = {
      5: '#FFF8DC', // Legendary: warm white-gold shimmer
      4: '#ff69b4', // Epic: pink accent for purple
      3: '#00ffff', // Rare: pure cyan accent
      2: '#7fff7f', // Uncommon: lighter green
      1: '#d0d0d0'  // Common: light gray
    };
    return colors[rarity] || '#808080';
  };
  
  // Get text color that contrasts with the rarity background
  // Light backgrounds (gold, green, cyan) need dark text
  const getRarityTextColor = (rarity) => {
    const textColors = {
      5: '#000000', // Gold background → black text
      4: '#ffffff', // Purple background → white text
      3: '#000000', // Cyan background → black text
      2: '#000000', // Green background → black text
      1: '#ffffff'  // Gray background → white text
    };
    return textColors[rarity] || '#ffffff';
  };
  
  // Get glow intensity multiplier based on rarity (higher = fancier)
  const getRarityGlowIntensity = (rarity) => {
    const intensities = {
      5: { shadowRadius: 60, borderWidth: 8, opacity: 1.0, layers: 3 },  // Legendary: MAXIMUM GLOW
      4: { shadowRadius: 45, borderWidth: 6, opacity: 0.95, layers: 2 }, // Epic: Very strong
      3: { shadowRadius: 30, borderWidth: 5, opacity: 0.85, layers: 2 }, // Rare: Strong
      2: { shadowRadius: 15, borderWidth: 3, opacity: 0.6, layers: 1 },  // Uncommon: Moderate
      1: { shadowRadius: 8, borderWidth: 2, opacity: 0.4, layers: 1 },   // Common: Subtle
    };
    return intensities[rarity] || intensities[1];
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

  // Check if card should have glow effect (ALL cards now glow, intensity varies by rarity)
  const shouldHaveGlow = (rarity) => {
    return rarity >= 2; // Uncommon and above get glow (Common gets subtle border pulse only)
  };
  
  // Check if card should have multi-layer fancy glow (Rare+)
  const shouldHaveFancyGlow = (rarity) => {
    return rarity >= 3;
  };

  // === NEW: REVEAL HIDDEN CARD HANDLER ===
  const handleRevealNextCard = () => {
    // Get unselected card indices
    const unselectedIndices = cardChoices
      .map((_, idx) => idx)
      .filter(idx => !selectedCardIndices.includes(idx));
    
    if (currentRevealIndex >= unselectedIndices.length) {
      // All hidden cards revealed, move to carousel
      setTimeout(() => {
        setPhase(PHASES.CAROUSEL);
        startTypewriter('Tap a card to view details!');
      }, 500);
      return;
    }
    
    const cardIndexToReveal = unselectedIndices[currentRevealIndex];
    
    // Scroll/focus on this card by moving it to center
    cardChoices.forEach((_, cardIndex) => {
      if (cardIndex === cardIndexToReveal) {
        // Center and enlarge this card
        Animated.parallel([
          Animated.spring(cardPositions[cardIndex].scale, {
            toValue: 1.2, // Larger for focus
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.spring(cardPositions[cardIndex].y, {
            toValue: 60, // Move down so text is visible
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.spring(cardPositions[cardIndex].opacity, {
            toValue: 1, // Full opacity for focused card
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
        ]).start();
      } else {
        // Dim other cards
        Animated.parallel([
          Animated.spring(cardPositions[cardIndex].scale, {
            toValue: 0.5, // Smaller
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.spring(cardPositions[cardIndex].opacity, {
            toValue: 0.3, // Dimmed
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
        ]).start();
      }
    });
    
    // Flip the card after scroll animation
    setTimeout(() => {
      const updatedFlipped = [...flippedCards];
      updatedFlipped[cardIndexToReveal] = true;
      setFlippedCards(updatedFlipped);
      
      Animated.spring(flipAnims[cardIndexToReveal], {
        toValue: 1,
        tension: 50,
        friction: 8,
        useNativeDriver: true,
      }).start();
      
      // Update reveal index
      setCurrentRevealIndex(prev => prev + 1);
    }, 300);
  };

  const handleKeepCard = () => {
    if (selectedCardIndices.length === 3) {
      // 🎮 Celebration haptic when keeping cards!
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      setTimeout(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }, 100);
      
      // Get the 3 selected cards
      const selectedCards = selectedCardIndices.map(index => cardChoices[index]);
      
      if (onCardSelected) {
        // Pass all 3 cards to parent
        onCardSelected(selectedCards);
      }
      if (onKeep) {
        // Pass the selected cards directly to onKeep as well
        onKeep(selectedCards);
      }
    }
  };

  // REDEAL: Restart the card selection with the SAME cards (just redistribute)
  const handleRedeal = async () => {
    console.log(`🎴 [CardSelectionModal] handleRedeal called. localRedeals: ${localRedeals}`);
    if (localRedeals > 0) {
      // 🎮 Haptic for redeal action
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      
      // Call parent's redeal handler first to persist to database
      let success = true;
      if (onRedeal) {
        console.log('🎴 [CardSelectionModal] Calling onRedeal (parent handler)...');
        const result = await onRedeal();
        console.log('🎴 [CardSelectionModal] onRedeal result:', JSON.stringify(result));
        success = result?.success !== false; // Allow both true and undefined as success
      }
      
      if (success) {
        console.log('🎴 [CardSelectionModal] Redeal successful, triggering reroll counter');
        // ✅ FIX: Don't manually decrement local state here!
        // The useEffect watching redealsRemaining prop will automatically sync
        // after the parent's profile state updates from the database
        setRerollCounter(prev => prev + 1);
      } else {
        console.log('🎴 [CardSelectionModal] Redeal failed');
      }
    } else {
      // No redeals left - show premium popup for more
      console.log('🎴 [CardSelectionModal] No redeals remaining, showing premium popup');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setPremiumPopupType('redeal');
      setShowPremiumPopup(true);
    }
  };

  // RESHUFFLE: Get completely NEW cards from the deck
  const handleReshuffle = async () => {
    console.log(`🔀 [CardSelectionModal] handleReshuffle called. localReshuffles: ${localReshuffles}`);
    if (localReshuffles > 0) {
      // 🎮 Heavy haptic for reshuffle - getting new cards!
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      
      // Call parent's reshuffle handler first to persist to database and get new cards
      let success = true;
      if (onReshuffle) {
        console.log('🔀 [CardSelectionModal] Calling onReshuffle (parent handler)...');
        const result = await onReshuffle();
        console.log('🔀 [CardSelectionModal] onReshuffle result:', JSON.stringify(result));
        success = result?.success !== false;
      } else if (onReroll) {
        // Fallback to onReroll if onReshuffle not provided
        console.log('🔀 [CardSelectionModal] Falling back to onReroll...');
        const result = await onReroll();
        success = result?.success !== false;
      }
      
      if (success) {
        console.log('🔀 [CardSelectionModal] Reshuffle successful, triggering reroll counter');
        // ✅ FIX: Don't manually decrement local state here!
        // The useEffect watching reshufflesRemaining prop will automatically sync
        // after the parent's profile state updates from the database
        setRerollCounter(prev => prev + 1);
      } else {
        console.log('🔀 [CardSelectionModal] Reshuffle failed');
      }
    } else {
      // No reshuffles left - show premium popup for more
      console.log('🔀 [CardSelectionModal] No reshuffles remaining, showing premium popup');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setPremiumPopupType('reshuffle');
      setShowPremiumPopup(true);
    }
  };

  // Handle premium purchase via Native IAP
  const handlePremiumPurchase = (type) => {
    if (purchaseLoading) return;
    
    const planName = type === 'monthly' ? 'Monthly ($7.99/mo)' : 'Lifetime ($24.99)';
    
    Alert.alert(
      `🌟 Confirm ${type === 'monthly' ? 'Subscription' : 'Purchase'}`,
      `You selected ${planName}.\n\nYou'll be taken to the App Store to complete your purchase.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue to App Store',
          onPress: async () => {
            try {
              const { data: { user } } = await supabase.auth.getUser();
              
              if (!user) {
                Alert.alert('Error', 'Please log in to purchase premium');
                return;
              }

              setPurchaseLoading(true);

              // Determine which product to purchase
              const productId = type === 'monthly' ? PRODUCT_IDS.MONTHLY : PRODUCT_IDS.LIFETIME;
              
              console.log('💎 [CardSelectionModal] Starting purchase for:', productId);
              const result = await purchaseProduct(productId);
              console.log('💎 [CardSelectionModal] Purchase result:', JSON.stringify(result));
              
              if (result.success) {
                // Purchase successful!
                Alert.alert(
                  '🎉 Premium Activated!',
                  `You now have ${type === 'monthly' ? 'Monthly' : 'Lifetime'} Premium!\n\n✨ Benefits unlocked:\n▸ Unlimited Routines & Objectives\n▸ Double XP per Routine and Objective\n▸ 3 Daily Redeals & 1 Daily Reshuffle\n▸ Unlock Premium Backgrounds, Cards, and Stats\n▸ Early Access to New Features`,
                  [{ 
                    text: 'Awesome!', 
                    onPress: () => {
                      setShowPremiumPopup(false);
                      // Reset the counts to premium levels
                      setLocalRedeals(3);
                      setLocalReshuffles(1);
                    }
                  }]
                );
                
                // 💎 Call parent callback to update premium status
                if (onPremiumPurchased) {
                  onPremiumPurchased(type);
                }
                  
              } else if (result.cancelled) {
                // User cancelled - do nothing
                console.log('ℹ️ [CardSelectionModal] Purchase cancelled by user');
              }
            } catch (error) {
              console.log('⚠️ Purchase note:', error.message);
            } finally {
              setPurchaseLoading(false);
            }
          },
        },
      ]
    );
  };

  // Handle restore purchases
  const handleRestorePurchases = async () => {
    if (purchaseLoading) return;
    
    try {
      setPurchaseLoading(true);
      const result = await restorePurchases();
      
      if (result.success && result.isPremium) {
        Alert.alert(
          '🎉 Premium Restored!',
          'Your premium subscription has been restored successfully!',
          [{ 
            text: 'Awesome!', 
            onPress: () => {
              setShowPremiumPopup(false);
              // Update premium status via callback
              if (onPremiumPurchased) {
                onPremiumPurchased('restored');
              }
            }
          }]
        );
      } else {
        Alert.alert(
          'No Purchases Found',
          'No previous premium purchases were found for this account.',
          [{ text: 'OK' }]
        );
      }
    } catch (error) {
      console.log('⚠️ Restore error:', error.message);
      Alert.alert('Restore Failed', 'Unable to restore purchases. Please try again later.');
    } finally {
      setPurchaseLoading(false);
    }
  };

  // === RENDER FUNCTIONS ===
  
  // Render the shuffle deck (Phase 1)
  const renderShuffleDeck = () => {
    if (phase !== PHASES.SHUFFLING) return null;
    
    const rotateInterpolate = deckRotation.interpolate({
      inputRange: [-1.5, 0, 1.5],
      outputRange: ['-8deg', '0deg', '8deg'],
    });
    
    return (
      <View style={styles.shuffleContainer}>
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
      </View>
    );
  };

  // Render individual card during dealing/flipping/swiping
  const renderCard = (card, index) => {
    if (phase === PHASES.CAROUSEL || phase === PHASES.FULLSCREEN) return null;
    
    // If this card has been swiped away in swiping phase
    if (phase === PHASES.SWIPING && index < currentSwipeIndex) return null;
    
    // During REVEALING phase, only show the currently focused card
    if (phase === PHASES.REVEALING && index !== focusedCardIndex) {
      return null;
    }
    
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
    
    // Get owned copies from pre-computed ownership data (fallback to userCards lookup)
    const copies = card?.id && cardOwnership[card.id] !== undefined 
      ? cardOwnership[card.id] 
      : (userCards?.find(c => c.id === card.id)?.copies || 0);
    
    // Determine if this card is tappable (during FLIPPING phase, not already flipped, and is the focused card)
    const isTappable = phase === PHASES.FLIPPING && !isFlipped && index === focusedCardIndex && selectedCardIndices.length < 3;
    
    // Handle tap on card to flip it
    const handleCardTap = () => {
      if (isTappable) {
        handleCardFlip();
      }
    };
    
    return (
      <Animated.View
        key={`card-${index}`}
        {...(isCurrentSwipe ? panResponder.panHandlers : {})}
        style={[
          styles.cardContainer,
          {
            transform: [
              { translateX: isCurrentSwipe 
                ? Animated.add(position.x, swipeAnim.x) 
                : (phase === PHASES.FLIPPING || phase === PHASES.REVEALING)
                  ? Animated.add(position.x, screenSwipeX)  // Follow finger during swipe gesture
                  : position.x 
              },
              { translateY: isCurrentSwipe 
                ? Animated.add(Animated.add(position.y, swipeAnim.y), position.float) 
                : Animated.add(position.y, position.float) 
              },
              { rotate: isCurrentSwipe 
                ? swipeRotation.interpolate({
                    inputRange: [-50, 0, 50],
                    outputRange: ['-50deg', '0deg', '50deg'],
                  })
                : '0deg'
              },
              { scale: position.scale },
            ],
            opacity: isCurrentSwipe ? swipeOpacity : position.opacity,
            zIndex: isCurrentSwipe ? 100 : 5 - index,
          }
        ]}
      >
        <TouchableOpacity
          activeOpacity={isTappable ? 0.8 : 1}
          onPress={handleCardTap}
          disabled={!isTappable}
          delayPressIn={150}
          style={{ 
            width: CARD_WIDTH,
            height: CARD_HEIGHT,
          }}
        >
          {/* Card Back */}
          <Animated.View style={[
            styles.cardFace,
            { transform: [{ rotateY: frontRotateY }] },
          ]}>
            <Image 
              source={{ uri: CARD_BACK_URL }} 
              style={styles.cardImage} 
              resizeMode="contain"
            />
            
            {/* Magical glow during shuffling phase */}
            {phase === PHASES.SHUFFLING && (
              <Animated.View style={[
                styles.glowBorder,
                {
                  borderColor: '#FFD700',
                  shadowColor: '#FFD700',
                  shadowOpacity: 1.0,
                  shadowRadius: 35,
                  borderWidth: 5,
                }
              ]} />
            )}
            
            {/* Mystical floating shimmer for unflipped cards during FLIPPING phase */}
            {phase === PHASES.FLIPPING && !isFlipped && (
              <Animated.View style={[
                styles.glowBorder,
                {
                  borderColor: shimmerAnims[index].interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: ['#4a00e0', '#8e2de2', '#00d4ff'],
                  }),
                  shadowColor: shimmerAnims[index].interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: ['#4a00e0', '#8e2de2', '#00d4ff'],
                  }),
                  shadowOpacity: shimmerAnims[index].interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [0.6, 1.0, 0.6],
                  }),
                  shadowRadius: shimmerAnims[index].interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [20, 40, 20],
                  }),
                  borderWidth: shimmerAnims[index].interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [3, 5, 3],
                  }),
                }
              ]} />
            )}
            
            {/* Glow effect for rare cards (preview) */}
            {card.rarity >= 4 && !isFlipped && phase !== PHASES.SHUFFLING && phase !== PHASES.FLIPPING && (
              <Animated.View style={[
                styles.glowBorder,
                {
                  borderColor: getRarityColor(card.rarity),
                  shadowColor: getRarityColor(card.rarity),
                  shadowOpacity: 0.8,
                  shadowRadius: 30,
                  borderWidth: 4,
                }
              ]} />
            )}
          </Animated.View>
          
          {/* Card Front */}
          <Animated.View style={[
            styles.cardFace,
            styles.cardFront,
            { transform: [{ rotateY: backRotateY }] },
          ]}>
            {card.image_url ? (
              <Image 
                source={{ uri: card.image_url }} 
                style={styles.cardImage} 
                resizeMode="contain"
              />
            ) : (
              <View style={styles.fallbackCard}>
                <Text style={styles.fallbackName}>{card.name}</Text>
              </View>
            )}
            
            {/* 🌟 Pulsating rarity border for ALL flipped cards */}
            {isFlipped && (() => {
              const intensity = getRarityGlowIntensity(card.rarity);
              const rarityColor = getRarityColor(card.rarity);
              const secondaryColor = getRaritySecondaryColor(card.rarity);
              
              return (
                <>
                  {/* Base pulsating border - ALL cards */}
                  <Animated.View style={[
                    styles.glowBorder,
                    {
                      borderColor: borderPulseAnims[index].interpolate({
                        inputRange: [0, 1],
                        outputRange: [rarityColor + '40', rarityColor],
                      }),
                      shadowColor: rarityColor,
                      shadowOpacity: borderPulseAnims[index].interpolate({
                        inputRange: [0, 1],
                        outputRange: [intensity.opacity * 0.3, intensity.opacity],
                      }),
                      shadowRadius: borderPulseAnims[index].interpolate({
                        inputRange: [0, 1],
                        outputRange: [intensity.shadowRadius * 0.3, intensity.shadowRadius],
                      }),
                      borderWidth: borderPulseAnims[index].interpolate({
                        inputRange: [0, 1],
                        outputRange: [intensity.borderWidth * 0.5, intensity.borderWidth],
                      }),
                    }
                  ]} />
                  
                  {/* Secondary glow layer for Uncommon+ */}
                  {card.rarity >= 2 && (
                    <Animated.View style={[
                      styles.glowBorder,
                      {
                        borderColor: 'transparent',
                        shadowColor: rarityColor,
                        shadowOpacity: glowPulseAnims[index].interpolate({
                          inputRange: [1, 1.3],
                          outputRange: [intensity.opacity * 0.5, intensity.opacity * 0.8],
                        }),
                        shadowRadius: glowPulseAnims[index].interpolate({
                          inputRange: [1, 1.3],
                          outputRange: [intensity.shadowRadius, intensity.shadowRadius * 1.5],
                        }),
                        borderWidth: 0,
                      }
                    ]} />
                  )}
                  
                  {/* Dual-tone glow for Rare+ (adds secondary color shimmer) */}
                  {card.rarity >= 3 && (
                    <Animated.View style={[
                      styles.glowBorder,
                      {
                        borderColor: 'transparent',
                        shadowColor: secondaryColor,
                        shadowOpacity: borderPulseAnims[index].interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.2, 0.5],
                        }),
                        shadowRadius: borderPulseAnims[index].interpolate({
                          inputRange: [0, 1],
                          outputRange: [intensity.shadowRadius * 0.8, intensity.shadowRadius * 1.2],
                        }),
                        borderWidth: 0,
                        top: -5,
                        left: -5,
                        right: -5,
                        bottom: -5,
                      }
                    ]} />
                  )}
                  
                  {/* Extra outer glow for Epic+ */}
                  {card.rarity >= 4 && (
                    <Animated.View style={[
                      styles.glowBorder,
                      {
                        borderColor: 'transparent',
                        shadowColor: rarityColor,
                        shadowOpacity: glowPulseAnims[index].interpolate({
                          inputRange: [1, 1.3],
                          outputRange: [0.4, 0.7],
                        }),
                        shadowRadius: glowPulseAnims[index].interpolate({
                          inputRange: [1, 1.3],
                          outputRange: [80, 110],
                        }),
                        borderWidth: 0,
                        top: -15,
                        left: -15,
                        right: -15,
                        bottom: -15,
                      }
                    ]} />
                  )}
                  
                  {/* LEGENDARY EXCLUSIVE: Triple-layer golden aura */}
                  {card.rarity === 5 && (
                    <>
                      <Animated.View style={[
                        styles.glowBorder,
                        {
                          borderColor: 'transparent',
                          shadowColor: '#FFF8DC', // Warm white-gold
                          shadowOpacity: borderPulseAnims[index].interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.3, 0.6],
                          }),
                          shadowRadius: borderPulseAnims[index].interpolate({
                            inputRange: [0, 1],
                            outputRange: [100, 140],
                          }),
                          borderWidth: 0,
                          top: -20,
                          left: -20,
                          right: -20,
                          bottom: -20,
                        }
                      ]} />
                      <Animated.View style={[
                        styles.glowBorder,
                        {
                          borderColor: glowPulseAnims[index].interpolate({
                            inputRange: [1, 1.3],
                            outputRange: ['#FFD700', '#FFEC8B'],
                          }),
                          shadowColor: '#FFD700',
                          shadowOpacity: 1.0,
                          shadowRadius: glowPulseAnims[index].interpolate({
                            inputRange: [1, 1.3],
                            outputRange: [50, 70],
                          }),
                          borderWidth: glowPulseAnims[index].interpolate({
                            inputRange: [1, 1.3],
                            outputRange: [6, 10],
                          }),
                        }
                      ]} />
                    </>
                  )}
                </>
              );
            })()}
          </Animated.View>
        </TouchableOpacity>
        
        {/* Owned count badge - shows when flipped, positioned below card */}
        {isFlipped && (
          <View style={[styles.ownedBadgeBelow, { 
            backgroundColor: copies > 0 ? getRarityColor(card.rarity) : '#ff3b30',
            borderWidth: copies > 0 ? 0 : 1,
            borderColor: copies > 0 ? 'transparent' : '#ff6b6b',
          }]}>
            <Text style={[styles.ownedText, { color: copies > 0 ? getRarityTextColor(card.rarity) : '#fff' }]}>
              {copies > 0 ? `Owned: ${copies}` : 'NEW!'}
            </Text>
          </View>
        )}
        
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

  // Render simple card display (Phase 5)
  const renderCarousel = () => {
    if (phase !== PHASES.CAROUSEL) return null;
    
    // Get only the 3 selected cards
    const selectedCards = selectedCardIndices.map(index => cardChoices[index]);
    
    // Get the 2 cards that weren't selected
    const missedCards = cardChoices.filter((_, index) => !selectedCardIndices.includes(index));
    
    selectedCards.forEach((c, i) => {
    });
    missedCards.forEach((c, i) => {
    });
    
    return (
      <ScrollView 
        style={styles.carouselScrollView}
        contentContainerStyle={styles.carouselScrollContent}
        showsVerticalScrollIndicator={false}
        bounces={true}
      >
        <View style={styles.carouselContainer}>
          {/* Selected Cards Section */}
          <View style={styles.selectedCardsSection}>
          <Text style={styles.selectedCardsTitle}>Your Selected Cards:</Text>
          <View style={styles.selectedCardsRow}>
            {selectedCards.map((card, index) => {
              // Get owned copies from pre-computed ownership data (fallback to userCards lookup)
              const copies = card?.id && cardOwnership[card.id] !== undefined 
                ? cardOwnership[card.id] 
                : (userCards?.find(c => c.id === card.id)?.copies || 0);
              
              const hasGlow = shouldHaveGlow(card.rarity);
              const hasFancyGlow = shouldHaveFancyGlow(card.rarity);
              const rarityColor = getRarityColor(card.rarity);
              const secondaryColor = getRaritySecondaryColor(card.rarity);
              const intensity = getRarityGlowIntensity(card.rarity);
              
              return (
                <TouchableOpacity
                  key={`selected-${card.id}-${index}`}
                  activeOpacity={0.9}
                  onPress={() => {
                    setFullscreenCard(card);
                    setPhase(PHASES.FULLSCREEN);
                  }}
                  style={styles.selectedCardWrapper}
                >
                  <Animated.View 
                    style={[
                      styles.selectedCard,
                      {
                        borderWidth: carouselBorderPulseAnims[index]?.interpolate({
                          inputRange: [0, 1],
                          outputRange: [intensity.borderWidth * 0.6, intensity.borderWidth],
                        }) || intensity.borderWidth,
                        borderColor: carouselBorderPulseAnims[index]?.interpolate({
                          inputRange: [0, 1],
                          outputRange: [rarityColor + '60', rarityColor],
                        }) || rarityColor,
                        shadowColor: rarityColor,
                        shadowOpacity: carouselBorderPulseAnims[index]?.interpolate({
                          inputRange: [0, 1],
                          outputRange: [intensity.opacity * 0.4, intensity.opacity],
                        }) || intensity.opacity,
                        shadowRadius: carouselBorderPulseAnims[index]?.interpolate({
                          inputRange: [0, 1],
                          outputRange: [intensity.shadowRadius * 0.5, intensity.shadowRadius],
                        }) || intensity.shadowRadius,
                        shadowOffset: { width: 0, height: 0 },
                        elevation: hasGlow ? 25 : 5,
                        transform: [{ translateY: carouselFloatAnims[index] || 0 }],
                      }
                    ]}
                  >
                    <Image 
                      source={{ uri: card.image_url }} 
                      style={styles.selectedCardImage}
                      resizeMode="contain" 
                    />
                    
                    {/* Secondary glow overlay for Rare+ cards */}
                    {hasFancyGlow && (
                      <Animated.View 
                        style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          right: 0,
                          bottom: 0,
                          borderRadius: 8,
                          shadowColor: secondaryColor,
                          shadowOpacity: carouselBorderPulseAnims[index]?.interpolate({
                            inputRange: [0, 1],
                            outputRange: [0.2, 0.5],
                          }) || 0.3,
                          shadowRadius: carouselBorderPulseAnims[index]?.interpolate({
                            inputRange: [0, 1],
                            outputRange: [20, 40],
                          }) || 30,
                          shadowOffset: { width: 0, height: 0 },
                        }}
                      />
                    )}
                  </Animated.View>
                  
                  {/* Show owned count - below card */}
                  <View style={[styles.ownedBadgeBelow, { 
                    backgroundColor: copies > 0 ? getRarityColor(card.rarity) : '#ff3b30',
                    borderWidth: copies > 0 ? 0 : 1,
                    borderColor: copies > 0 ? 'transparent' : '#ff6b6b',
                  }]}>
                    <Text style={[styles.ownedText, { color: copies > 0 ? getRarityTextColor(card.rarity) : '#fff' }]}>
                      {copies > 0 ? `Owned: ${copies}` : 'NEW!'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
        
        {/* Cards You Missed Section */}
        <View style={styles.missedCardsSection}>
          <Text style={styles.missedCardsTitle}>You passed on:</Text>
          <View style={styles.missedCardsRow}>
            {missedCards.map((card, index) => {
              // Get owned copies from pre-computed ownership data (fallback to userCards lookup)
              const copies = card?.id && cardOwnership[card.id] !== undefined 
                ? cardOwnership[card.id] 
                : (userCards?.find(c => c.id === card.id)?.copies || 0);
              
              const hasGlow = shouldHaveGlow(card.rarity);
              const rarityColor = getRarityColor(card.rarity);
              const intensity = getRarityGlowIntensity(card.rarity);
              
              return (
                <TouchableOpacity
                  key={`missed-${card.id}-${index}`}
                  activeOpacity={0.9}
                  onPress={() => {
                    setFullscreenCard(card);
                    setPhase(PHASES.FULLSCREEN);
                  }}
                  style={styles.missedCardWrapper}
                >
                  <Animated.View 
                    style={[
                      styles.missedCard,
                      {
                        transform: [{ translateY: missedFloatAnims[index] || 0 }],
                      }
                    ]}
                  >
                    <Image 
                      source={{ uri: card.image_url }} 
                      style={[
                        styles.missedCardImage,
                        {
                          borderWidth: missedBorderPulseAnims[index]?.interpolate({
                            inputRange: [0, 1],
                            outputRange: [intensity.borderWidth * 0.4, intensity.borderWidth * 0.7],
                          }) || intensity.borderWidth * 0.5,
                          borderColor: missedBorderPulseAnims[index]?.interpolate({
                            inputRange: [0, 1],
                            outputRange: [rarityColor + '50', rarityColor + 'B0'],
                          }) || rarityColor,
                          shadowColor: rarityColor,
                          shadowOpacity: missedBorderPulseAnims[index]?.interpolate({
                            inputRange: [0, 1],
                            outputRange: [intensity.opacity * 0.2, intensity.opacity * 0.5],
                          }) || intensity.opacity * 0.3,
                          shadowRadius: missedBorderPulseAnims[index]?.interpolate({
                            inputRange: [0, 1],
                            outputRange: [intensity.shadowRadius * 0.3, intensity.shadowRadius * 0.6],
                          }) || intensity.shadowRadius * 0.4,
                          shadowOffset: { width: 0, height: 0 },
                          elevation: hasGlow ? 10 : 2,
                          opacity: 0.75, // Slightly dimmed but still very visible
                        }
                      ]} 
                      resizeMode="contain"
                      onLoad={() => {
                      }}
                      onError={(error) => {
                      }}
                    />
                  </Animated.View>
                  
                  {/* Show owned count - below card */}
                  <View style={[styles.ownedBadgeBelow, { 
                    backgroundColor: copies > 0 ? getRarityColor(card.rarity) : '#ff3b30',
                    borderWidth: copies > 0 ? 0 : 1,
                    borderColor: copies > 0 ? 'transparent' : '#ff6b6b',
                  }]}>
                    <Text style={[styles.ownedText, { color: copies > 0 ? getRarityTextColor(card.rarity) : '#fff' }]}>
                      {copies > 0 ? `Owned: ${copies}` : 'NEW!'}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
        
        {/* Action buttons */}
        <View style={styles.carouselActions}>
          <TouchableOpacity
            style={[
              styles.keepButton,
              {
                backgroundColor: isPastelDreams ? '#a855f7' : (currentBackground?.accentColor || '#00ff88'),
                borderColor: isPastelDreams ? '#7c3aed' : '#ffffff',
              }
            ]}
            onPress={handleKeepCard}
          >
            <Text style={[styles.keepButtonText, { color: buttonTextColor }]}>
              KEEP THESE 3 CARDS
            </Text>
          </TouchableOpacity>
          
          <View style={styles.rerollSection}>
            {/* REDEAL Button - Same cards, restart selection */}
            <TouchableOpacity
              style={[styles.redealButton, { opacity: localRedeals > 0 ? 1 : 0.5 }]}
              onPress={handleRedeal}
            >
              <FontAwesome5 name="redo" size={14} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.redealButtonText}>REDEAL ({localRedeals})</Text>
            </TouchableOpacity>
            
            {/* RESHUFFLE Button - Get new cards */}
            <TouchableOpacity
              style={[styles.reshuffleButton, { opacity: localReshuffles > 0 ? 1 : 0.5 }]}
              onPress={handleReshuffle}
            >
              <FontAwesome5 name="random" size={14} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.reshuffleButtonText}>
                RESHUFFLE ({localReshuffles})
              </Text>
            </TouchableOpacity>
          </View>
          
          {/* Rarity Legend - Flashy horizontal display */}
          <View style={styles.rarityLegendContainer}>
            <Text style={[styles.rarityLegendHeader, { color: buttonBgColor }]}>
              <FontAwesome5 name="star" size={12} color={buttonBgColor} /> CARD RARITY
            </Text>
            <View style={styles.rarityLegendRow}>
              <View style={[styles.rarityLegendItem, { borderColor: '#9ca3af' }]}>
                <Text style={[styles.rarityLegendStar, { color: '#9ca3af' }]}>★</Text>
                <Text style={[styles.rarityLegendLabel, { color: '#9ca3af' }]}>Common</Text>
              </View>
              <View style={[styles.rarityLegendItem, { borderColor: '#22c55e' }]}>
                <Text style={[styles.rarityLegendStar, { color: '#22c55e' }]}>★★</Text>
                <Text style={[styles.rarityLegendLabel, { color: '#22c55e' }]}>Uncommon</Text>
              </View>
              <View style={[styles.rarityLegendItem, { borderColor: '#3b82f6' }]}>
                <Text style={[styles.rarityLegendStar, { color: '#3b82f6' }]}>★★★</Text>
                <Text style={[styles.rarityLegendLabel, { color: '#3b82f6' }]}>Rare</Text>
              </View>
              <View style={[styles.rarityLegendItem, { borderColor: '#a855f7' }]}>
                <Text style={[styles.rarityLegendStar, { color: '#a855f7' }]}>★★★★</Text>
                <Text style={[styles.rarityLegendLabel, { color: '#a855f7' }]}>Epic</Text>
              </View>
              <View style={[styles.rarityLegendItem, { borderColor: '#f59e0b' }]}>
                <Text style={[styles.rarityLegendStar, { color: '#f59e0b' }]}>★★★★★</Text>
                <Text style={[styles.rarityLegendLabel, { color: '#f59e0b' }]}>Legendary</Text>
              </View>
            </View>
          </View>
        </View>
      </View>
      </ScrollView>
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
        {/* Title with vibration effect */}
        <Animated.Text style={[
          phase === PHASES.CAROUSEL ? styles.titleSmall : styles.title, 
          { 
            color: isPastelDreams ? '#000000' : '#ffffff',
            transform: [{ translateX: typewriterShakeAnim }]
          }
        ]}>
          {typedTitle}
        </Animated.Text>
        
        {/* Progress indicator - hide during carousel */}
        {/* {phase !== PHASES.CAROUSEL && renderProgressIndicator()} */}
        
        {/* Cards area - show during flipping and revealing phases */}
        {(phase !== PHASES.CAROUSEL) && (
          <Animated.View 
            style={styles.cardsArea}
            {...((phase === PHASES.FLIPPING || phase === PHASES.REVEALING) ? screenPanResponder.panHandlers : {})}
          >
            {cardChoices.map((card, index) => renderCard(card, index))}
          </Animated.View>
        )}
        
        {/* Carousel */}
        {renderCarousel()}
        
        {/* Fullscreen */}
        {renderFullscreen()}
        
        {/* Phase-specific instructions */}
        {phase === PHASES.SWIPING && (
          <Text style={styles.instruction}>Swipe to collect • {5 - currentSwipeIndex} remaining</Text>
        )}
        
        {/* Carousel Navigation Controls */}
        {phase === PHASES.FLIPPING && (
          <View style={styles.carouselControls}>
            {/* Left Arrow */}
            <TouchableOpacity
              style={[styles.navArrow, styles.navArrowLeft]}
              onPress={() => navigateCarousel(-1)}
            >
              <FontAwesome5 name="chevron-left" size={32} color="#000" />
            </TouchableOpacity>
            
            {/* Card selection status indicator */}
            <View style={styles.selectionIndicator}>
              <Text style={[styles.selectionIndicatorText, { color: buttonBgColor }]}>
                {selectedCardIndices.length}/3 Selected
              </Text>
            </View>
            
            {/* Right Arrow */}
            <TouchableOpacity
              style={[styles.navArrow, styles.navArrowRight]}
              onPress={() => navigateCarousel(1)}
            >
              <FontAwesome5 name="chevron-right" size={32} color="#000" />
            </TouchableOpacity>
          </View>
        )}

        {/* Drop Rates Display - Bottom of screen during FLIPPING phase */}
        {phase === PHASES.FLIPPING && !isPremium && (
          <View style={styles.dropRatesBottomContainer}>
            <Text style={[styles.dropRatesHeader, { color: buttonBgColor }]}>
              <FontAwesome5 name="dice" size={12} color={buttonBgColor} /> DROP RATES
            </Text>
            <View style={styles.dropRatesRow}>
              <View style={[styles.dropRateItem, { borderColor: '#9ca3af' }]}>
                <Text style={[styles.dropRateStar, { color: '#9ca3af' }]}>★</Text>
                <Text style={[styles.dropRateLabel, { color: '#9ca3af' }]}>Common</Text>
                <Text style={[styles.dropRatePercent, { color: '#9ca3af' }]}>50%</Text>
              </View>
              <View style={[styles.dropRateItem, { borderColor: '#22c55e' }]}>
                <Text style={[styles.dropRateStar, { color: '#22c55e' }]}>★★</Text>
                <Text style={[styles.dropRateLabel, { color: '#22c55e' }]}>Uncommon</Text>
                <Text style={[styles.dropRatePercent, { color: '#22c55e' }]}>25%</Text>
              </View>
              <View style={[styles.dropRateItem, { borderColor: '#3b82f6' }]}>
                <Text style={[styles.dropRateStar, { color: '#3b82f6' }]}>★★★</Text>
                <Text style={[styles.dropRateLabel, { color: '#3b82f6' }]}>Rare</Text>
                <Text style={[styles.dropRatePercent, { color: '#3b82f6' }]}>15%</Text>
              </View>
              <View style={[styles.dropRateItem, { borderColor: '#a855f7' }]}>
                <Text style={[styles.dropRateStar, { color: '#a855f7' }]}>★★★★</Text>
                <Text style={[styles.dropRateLabel, { color: '#a855f7' }]}>Epic</Text>
                <Text style={[styles.dropRatePercent, { color: '#a855f7' }]}>8%</Text>
              </View>
              <View style={[styles.dropRateItem, { borderColor: '#f59e0b' }]}>
                <Text style={[styles.dropRateStar, { color: '#f59e0b' }]}>★★★★★</Text>
                <Text style={[styles.dropRateLabel, { color: '#f59e0b' }]}>Legendary</Text>
                <Text style={[styles.dropRatePercent, { color: '#f59e0b' }]}>2%</Text>
              </View>
            </View>
            {/* Premium upsell button */}
            <TouchableOpacity 
              style={styles.betterOddsButton}
              onPress={() => {
                setPremiumPopupType('betterOdds');
                setShowPremiumPopup(true);
              }}
              activeOpacity={0.7}
            >
              <Text style={[styles.betterOddsText, { color: buttonBgColor }]}>
                <FontAwesome5 name="crown" size={12} color={buttonBgColor} /> Want better odds at rarer cards?
              </Text>
            </TouchableOpacity>
          </View>
        )}
        
        {/* REVEALING Phase - Tap to reveal and next button */}
        {phase === PHASES.REVEALING && (
          <View style={styles.revealingControlsContainer}>
            {/* Tap to Reveal Button - only show when card is not yet revealed */}
            {!flippedCards[focusedCardIndex] && (
              <TouchableOpacity
                style={[
                  styles.revealButton,
                  { 
                    backgroundColor: 'transparent',
                    borderColor: buttonBorderColor,
                    borderWidth: 2,
                  }
                ]}
                onPress={handleCardFlip}
              >
                <Text style={[styles.revealButtonText, { color: '#ffffff' }]}>
                  TAP TO REVEAL
                </Text>
              </TouchableOpacity>
            )}
            
            {/* Next Button - show after current card is revealed */}
            {flippedCards[focusedCardIndex] && (
              <TouchableOpacity
                style={[
                  styles.nextButton,
                  { 
                    backgroundColor: buttonBgColor,
                  }
                ]}
                onPress={() => {
                  const unselectedIndices = cardChoices
                    .map((_, idx) => idx)
                    .filter(idx => !selectedCardIndices.includes(idx));
                  
                  const currentIndexInUnselected = unselectedIndices.indexOf(focusedCardIndex);
                  const nextIndexInUnselected = currentIndexInUnselected + 1;
                  
                  if (nextIndexInUnselected >= unselectedIndices.length) {
                    // All cards revealed, go directly to carousel
                    setPhase(PHASES.CAROUSEL);
                    startTypewriter('Tap a card to view details!');
                  } else {
                    // Move to next hidden card
                    const nextCardIndex = unselectedIndices[nextIndexInUnselected];
                    setFocusedCardIndex(nextCardIndex);
                    setCurrentRevealIndex(nextIndexInUnselected);
                    
                    // Animate to focus the next card
                    cardChoices.forEach((_, cardIndex) => {
                      if (cardIndex === nextCardIndex) {
                        // Focus this hidden card
                        Animated.parallel([
                          Animated.spring(cardPositions[cardIndex].scale, {
                            toValue: 1.2,
                            tension: 50,
                            friction: 8,
                            useNativeDriver: true,
                          }),
                          Animated.spring(cardPositions[cardIndex].x, {
                            toValue: 0, // Center
                            tension: 50,
                            friction: 8,
                            useNativeDriver: true,
                          }),
                          Animated.spring(cardPositions[cardIndex].y, {
                            toValue: 60, // Move down so text is visible
                            tension: 50,
                            friction: 8,
                            useNativeDriver: true,
                          }),
                          Animated.spring(cardPositions[cardIndex].opacity, {
                            toValue: 1, // Full opacity for focused card
                            tension: 50,
                            friction: 8,
                            useNativeDriver: true,
                          }),
                        ]).start();
                      }
                    });
                  }
                }}
              >
                <Text style={[styles.nextButtonText, { color: buttonTextColor }]}>
                  NEXT
                </Text>
                <FontAwesome5 name="arrow-right" size={20} color={buttonTextColor} style={{ marginLeft: 10 }} />
              </TouchableOpacity>
            )}
          </View>
        )}
        
        {/* Premium Upsell Popup */}
        {showPremiumPopup && (
          <View style={styles.premiumPopupOverlay}>
            <View style={[styles.premiumPopupContainer, { borderColor: buttonBgColor }]}>
              {/* Close button */}
              <TouchableOpacity
                style={styles.premiumCloseButton}
                onPress={() => setShowPremiumPopup(false)}
              >
                <FontAwesome5 name="times" size={20} color={isLightTheme ? '#000' : '#fff'} />
              </TouchableOpacity>
              
              {/* Header */}
              <View style={styles.premiumPopupHeader}>
                <FontAwesome5 name="crown" size={32} color={buttonBgColor} />
                <Text style={[styles.premiumPopupTitle, { color: buttonBgColor }]}>
                  {premiumPopupType === 'betterOdds' 
                    ? 'Better Drop Rates!' 
                    : premiumPopupType === 'redeal' 
                      ? 'Out of Redeals!' 
                      : 'Out of Reshuffles!'}
                </Text>
              </View>
              
              <Text style={styles.premiumPopupSubtitle}>
                {premiumPopupType === 'betterOdds'
                  ? 'Subscribe to Premium for Better Drop Rates and Daily Incentives!'
                  : 'Upgrade to Premium for more chances to get the cards you want!'}
              </Text>
              
              {/* Premium Drop Rates - Only for betterOdds popup */}
              {premiumPopupType === 'betterOdds' && (
                <View style={styles.premiumDropRatesBox}>
                  <Text style={[styles.premiumDropRatesTitle, { color: buttonBgColor }]}>
                    PREMIUM DROP RATES
                  </Text>
                  <View style={styles.premiumDropRatesGrid}>
                    <View style={styles.premiumDropRateRow}>
                      <Text style={[styles.premiumDropRateStar, { color: '#9ca3af' }]}>★</Text>
                      <Text style={styles.premiumDropRateLabel}>Common</Text>
                      <Text style={[styles.premiumDropRateValue, { color: '#9ca3af' }]}>35%</Text>
                    </View>
                    <View style={styles.premiumDropRateRow}>
                      <Text style={[styles.premiumDropRateStar, { color: '#22c55e' }]}>★★</Text>
                      <Text style={styles.premiumDropRateLabel}>Uncommon</Text>
                      <Text style={[styles.premiumDropRateValue, { color: '#22c55e' }]}>28%</Text>
                    </View>
                    <View style={styles.premiumDropRateRow}>
                      <Text style={[styles.premiumDropRateStar, { color: '#3b82f6' }]}>★★★</Text>
                      <Text style={styles.premiumDropRateLabel}>Rare</Text>
                      <Text style={[styles.premiumDropRateValue, { color: '#3b82f6' }]}>20%</Text>
                    </View>
                    <View style={styles.premiumDropRateRow}>
                      <Text style={[styles.premiumDropRateStar, { color: '#a855f7' }]}>★★★★</Text>
                      <Text style={styles.premiumDropRateLabel}>Epic</Text>
                      <Text style={[styles.premiumDropRateValue, { color: '#a855f7' }]}>12%</Text>
                    </View>
                    <View style={styles.premiumDropRateRow}>
                      <Text style={[styles.premiumDropRateStar, { color: '#f59e0b' }]}>★★★★★</Text>
                      <Text style={styles.premiumDropRateLabel}>Legendary</Text>
                      <Text style={[styles.premiumDropRateValue, { color: '#f59e0b' }]}>5%</Text>
                    </View>
                  </View>
                </View>
              )}

              {/* Benefits list - Only for redeal/reshuffle popups */}
              {premiumPopupType !== 'betterOdds' && (
                <View style={styles.premiumBenefitsList}>
                  <View style={styles.premiumBenefitRow}>
                    <FontAwesome5 name="infinity" size={14} color={buttonBgColor} style={{ width: 20 }} />
                    <Text style={styles.premiumBenefitText}>Unlimited Routines & Objectives</Text>
                  </View>
                  <View style={styles.premiumBenefitRow}>
                    <FontAwesome5 name="bolt" size={14} color={buttonBgColor} style={{ width: 20 }} />
                    <Text style={styles.premiumBenefitText}>Double XP per Routine and Objective</Text>
                  </View>
                  <View style={styles.premiumBenefitRow}>
                    <FontAwesome5 name="redo" size={14} color={buttonBgColor} style={{ width: 20 }} />
                    <Text style={styles.premiumBenefitText}>3 Daily Redeals & 1 Daily Reshuffle</Text>
                  </View>
                  <View style={styles.premiumBenefitRow}>
                    <FontAwesome5 name="gem" size={14} color={buttonBgColor} style={{ width: 20 }} />
                    <Text style={styles.premiumBenefitText}>Unlock Premium Backgrounds, Cards, and Stats</Text>
                  </View>
                  <View style={styles.premiumBenefitRow}>
                    <FontAwesome5 name="rocket" size={14} color={buttonBgColor} style={{ width: 20 }} />
                    <Text style={styles.premiumBenefitText}>Early Access to New Features</Text>
                  </View>
                </View>
              )}
              
              {/* Pricing buttons - side by side */}
              <View style={styles.premiumPricingRow}>
                {/* Monthly Plan */}
                <TouchableOpacity
                  onPress={() => handlePremiumPurchase('monthly')}
                  style={[styles.premiumPricingCard, { borderColor: buttonBgColor, backgroundColor: isPastelDreams ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.4)' }]}
                  activeOpacity={0.85}
                  disabled={purchaseLoading}
                >
                  <FontAwesome5 name="calendar-alt" size={20} color={isPastelDreams ? '#333' : buttonBgColor} />
                  <Text style={[styles.premiumPlanName, { color: isPastelDreams ? '#333' : buttonBgColor }]}>
                    MONTHLY
                  </Text>
                  <Text style={[styles.premiumPlanPrice, { color: isPastelDreams ? '#000' : '#fff' }]}>$7.99</Text>
                  <Text style={[styles.premiumPlanPeriod, { color: isPastelDreams ? '#555' : '#888' }]}>per month</Text>
                  <View style={[styles.premiumBuyButton, { backgroundColor: buttonBgColor }]}>
                    <Text style={[styles.premiumBuyButtonText, { color: isPastelDreams ? '#fff' : buttonTextColor }]}>SUBSCRIBE</Text>
                  </View>
                </TouchableOpacity>

                {/* Lifetime Plan */}
                <TouchableOpacity
                  onPress={() => handlePremiumPurchase('lifetime')}
                  style={[styles.premiumPricingCard, styles.premiumLifetimeCard, { borderColor: '#FFD700', backgroundColor: isPastelDreams ? 'rgba(255,215,0,0.15)' : 'rgba(255,215,0,0.1)' }]}
                  activeOpacity={0.85}
                  disabled={purchaseLoading}
                >
                  <View style={styles.premiumBestValueBadge}>
                    <Text style={styles.premiumBestValueText}>BEST VALUE</Text>
                  </View>
                  <FontAwesome5 name="infinity" size={20} color="#FFD700" />
                  <Text style={[styles.premiumPlanName, { color: '#FFD700' }]}>
                    LIFETIME
                  </Text>
                  <Text style={[styles.premiumPlanPrice, { color: '#FFD700' }]}>$24.99</Text>
                  <Text style={[styles.premiumPlanPeriod, { color: isPastelDreams ? '#555' : '#888' }]}>one-time</Text>
                  <View style={[styles.premiumBuyButton, { backgroundColor: '#FFD700' }]}>
                    <Text style={[styles.premiumBuyButtonText, { color: '#000' }]}>BUY NOW</Text>
                  </View>
                </TouchableOpacity>
              </View>
              
              <Text style={styles.premiumPaymentNote}>
                Payments processed securely via App Store / Google Play
              </Text>

              {/* Restore Purchases Button */}
              <TouchableOpacity
                onPress={handleRestorePurchases}
                style={{
                  alignItems: 'center',
                  paddingVertical: 12,
                  marginTop: 8,
                }}
                activeOpacity={0.7}
                disabled={purchaseLoading}
              >
                <Text style={{ 
                  color: 'rgba(255, 255, 255, 0.6)', 
                  fontSize: 13, 
                  textDecorationLine: 'underline' 
                }}>
                  {purchaseLoading ? 'Restoring...' : 'Restore Purchases'}
                </Text>
              </TouchableOpacity>

              {/* Legal Links */}
              <View style={styles.legalLinksContainer}>
                <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.PRIVACY_POLICY)}>
                  <Text style={[styles.legalLink, { color: buttonBgColor }]}>Privacy Policy</Text>
                </TouchableOpacity>
                <Text style={styles.legalSeparator}>|</Text>
                <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.TERMS_OF_USE)}>
                  <Text style={[styles.legalLink, { color: buttonBgColor }]}>Terms of Use</Text>
                </TouchableOpacity>
                <Text style={styles.legalSeparator}>|</Text>
                <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.EULA)}>
                  <Text style={[styles.legalLink, { color: buttonBgColor }]}>EULA</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  title: {
    fontSize: 32,
    fontFamily: fonts.orbitronBold,
    marginBottom: -200,
    textAlign: 'center',
    letterSpacing: 4,
    minHeight: 40,
    color: '#ffffff',
    textShadowColor: 'rgba(0,255,136,0.6)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 12,
  },
  titleSmall: {
    fontSize: 24,
    fontFamily: fonts.orbitronBold,
    marginBottom: 15,
    marginTop: 50,
    textAlign: 'center',
    letterSpacing: 3,
    color: '#ffffff',
    textShadowColor: 'rgba(0,255,136,0.6)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  instruction: {
    fontSize: 16,
    color: '#ffffff',
    marginTop: 15,
    textAlign: 'center',
    fontWeight: '700',
    letterSpacing: 1,
    textShadowColor: 'rgba(0,255,136,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  progressContainer: {
    alignItems: 'center',
    marginBottom: 15,
  },
  progressText: {
    fontSize: 28,
    color: '#ffffff',
    fontWeight: 'bold',
    fontFamily: fonts.orbitronBold,
    textShadowColor: 'rgba(0,255,136,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  progressLabel: {
    fontSize: 13,
    color: '#ffffff',
    textTransform: 'uppercase',
    letterSpacing: 3,
    marginTop: 4,
    fontWeight: '600',
    textShadowColor: 'rgba(0,255,136,0.4)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
  
  // Shuffle deck styles
  shuffleContainer: {
    width: CARD_WIDTH + 40,
    height: CARD_HEIGHT + 40,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shuffleDeck: {
    width: CARD_WIDTH + 20,
    height: CARD_HEIGHT + 20,
    position: 'relative',
  },
  deckCard: {
    position: 'absolute',
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 10,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 8,
  },
  deckCardImage: {
    width: '100%',
    height: '100%',
  },
  sparkle: {
    position: 'absolute',
    top: -20,
    fontSize: 40,
  },
  sparkleText: {
    fontSize: 40,
  },
  
  // Cards area
  cardsArea: {
    width: '100%',
    height: SCREEN_HEIGHT * 0.6, // 60% of screen height for easy swiping
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 0,
    marginTop: 40, // Push cards down below the title
  },
  
  // Individual card styles
  cardContainer: {
    position: 'absolute',
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    // Add perspective for 3D flip effect
    perspective: 1000,
  },
  cardFace: {
    position: 'absolute',
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 10,
    overflow: 'hidden',
    backfaceVisibility: 'hidden',
    backgroundColor: '#1a1a1a',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 15,
    elevation: 10,
  },
  cardFront: {
    // backface for the flip - needs backfaceVisibility for proper 3D effect
    backfaceVisibility: 'hidden',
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
    top: -5,
    left: -5,
    right: -5,
    bottom: -5,
    borderRadius: 10,
    borderWidth: 4,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1.0,
    shadowRadius: 30,
    elevation: 20,
  },
  tapHint: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    paddingVertical: 6,
    borderRadius: 6,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
  tapHintText: {
    color: '#000',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 3,
  },
  copiesBadge: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
  copiesText: {
    color: '#000',
    fontSize: 12,
    fontWeight: 'bold',
  },
  ownedBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 8,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
  ownedBadgeBelow: {
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    alignItems: 'center',
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
  ownedText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  swipeHint: {
    position: 'absolute',
    bottom: -45,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  swipeHintText: {
    color: 'rgba(0,0,0,0.7)',
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 3,
  },
  
  // Carousel styles
  carouselScrollView: {
    flex: 1,
    width: '100%',
  },
  carouselScrollContent: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  carouselContainer: {
    width: '100%',
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 20,
  },
  carouselContent: {
    paddingHorizontal: (SCREEN_WIDTH - (SCREEN_WIDTH * 0.6)) / 2, // Center the items
    alignItems: 'center',
  },
  carouselCardWrapper: {
    width: SCREEN_WIDTH * 0.6,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
  },
  carouselCard: {
    width: '100%',
    height: SCREEN_HEIGHT * 0.35,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  carouselImage: {
    width: '100%',
    height: '100%',
    borderRadius: 15,
    overflow: 'hidden',
  },
  selectionBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  selectionBadgeText: {
    color: '#fff',
    fontSize: 16,
    fontFamily: fonts.orbitronBold,
  },
  selectedCardsSection: {
    alignItems: 'center',
    marginBottom: 30,
  },
  selectedCardsTitle: {
    fontSize: 20,
    fontFamily: fonts.montserratBold,
    color: '#00ff88',
    marginBottom: 15,
    textAlign: 'center',
    textShadowColor: 'rgba(0,255,136,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  selectedCardsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 15,
  },
  selectedCardWrapper: {
    alignItems: 'center',
    width: '30%', // Each card takes ~30% of width
    maxWidth: 150,
  },
  selectedCard: {
    width: '100%',
    aspectRatio: 5 / 7, // Match fullscreen aspect ratio exactly
    borderRadius: 15,
    backgroundColor: 'transparent',
  },
  selectedCardImage: {
    width: '100%',
    height: '100%',
    borderRadius: 15, // Match fullscreen border radius
    overflow: 'hidden',
  },
  missedCardsSection: {
    marginTop: 20,
    alignItems: 'center',
  },
  missedCardsTitle: {
    fontSize: 18,
    fontFamily: fonts.montserratSemiBold,
    color: '#333',
    marginBottom: 15,
    textAlign: 'center',
  },
  missedCardsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  missedCardWrapper: {
    marginHorizontal: 10,
    alignItems: 'center',
  },
  missedCard: {
    width: 80,
    height: 115,
    borderRadius: 8,
    backgroundColor: 'transparent',
  },
  missedCardImage: {
    width: '100%',
    height: '100%',
    borderRadius: 8,
    overflow: 'hidden',
  },
  missedCardOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.2)', // Much lighter overlay to show cards better
  },
  carouselActions: {
    marginTop: 25,
    alignItems: 'center',
    width: '100%',
  },
  carouselInstruction: {
    fontSize: 18,
    fontFamily: fonts.montserratSemiBold,
    color: '#333',
    textAlign: 'center',
    marginBottom: 20,
    marginTop: 15, // Reduced from 60 to bring text closer to cards
  },
  keepButton: {
    paddingVertical: 15,
    paddingHorizontal: 30,
    borderRadius: 30,
    borderWidth: 2,
    marginBottom: 20,
  },
  keepButtonText: {
    fontSize: 18,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 2,
  },
  rerollSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  redealButton: {
    backgroundColor: '#6c757d',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
  },
  redealButtonText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: fonts.orbitronBold,
  },
  reshuffleButton: {
    backgroundColor: '#9d4edd',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
  },
  reshuffleButtonText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: fonts.orbitronBold,
  },
  rerollButton: {
    backgroundColor: '#f0ad4e',
    paddingVertical: 12,
    paddingHorizontal: 25,
    borderRadius: 25,
  },
  rerollButtonText: {
    color: '#fff',
    fontSize: 16,
    fontFamily: fonts.orbitronBold,
  },
  
  // Rarity Legend Styles - Flashy horizontal design
  rarityLegendContainer: {
    marginTop: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    width: '100%',
  },
  rarityLegendHeader: {
    fontSize: 11,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 2,
    textAlign: 'center',
    marginBottom: 10,
  },
  rarityLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  rarityLegendItem: {
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 6,
    borderWidth: 1,
    minWidth: 60,
  },
  rarityLegendStar: {
    fontSize: 10,
    fontFamily: fonts.orbitronBold,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 4,
  },
  rarityLegendLabel: {
    fontSize: 8,
    fontFamily: fonts.orbitronMedium,
    marginTop: 2,
  },

  // Fullscreen styles
  fullscreenOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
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
    backgroundColor: 'rgba(240,240,240,0.95)',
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
    color: 'rgba(0,0,0,0.8)',
    textAlign: 'center',
    marginTop: 12,
    fontStyle: 'italic',
  },
  closeButton: {
    position: 'absolute',
    top: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  // Carousel navigation controls
  carouselControls: {
    position: 'absolute',
    bottom: 250
  , // Moved up drastically
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  navArrow: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  navArrowLeft: {
    marginRight: 'auto',
  },
  navArrowRight: {
    marginLeft: 'auto',
  },
  selectionIndicator: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  selectionIndicatorText: {
    fontSize: 18,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  dropRatesBottomContainer: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  dropRatesHeader: {
    fontSize: 11,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 2,
    textAlign: 'center',
    marginBottom: 10,
  },
  dropRatesRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  dropRateItem: {
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 6,
    borderWidth: 1,
    minWidth: 60,
  },
  dropRateStar: {
    fontSize: 10,
    fontFamily: fonts.orbitronBold,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 4,
  },
  dropRateLabel: {
    fontSize: 8,
    fontFamily: fonts.orbitronMedium,
    marginTop: 1,
  },
  dropRatePercent: {
    fontSize: 9,
    fontFamily: fonts.orbitronBold,
    marginTop: 1,
  },
  betterOddsButton: {
    marginTop: 12,
    paddingVertical: 8,
    alignItems: 'center',
  },
  betterOddsText: {
    fontSize: 12,
    fontFamily: fonts.orbitronMedium,
    letterSpacing: 0.5,
    textDecorationLine: 'underline',
  },
  flipButton: {
    paddingVertical: 15,
    paddingHorizontal: 40,
    borderRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 10,
  },
  flipButtonText: {
    color: '#000',
    fontSize: 18,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 2,
  },
  
  // REVEALING Phase Styles
  revealingControlsContainer: {
    position: 'absolute',
    bottom: 200,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 20,
  },
  revealButton: {
    paddingVertical: 18,
    paddingHorizontal: 50,
    borderRadius: 35,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 15,
    borderWidth: 2,
    borderColor: '#ffffff',
    backgroundColor: 'transparent',
  },
  revealButtonText: {
    color: '#ffffff',
    fontSize: 20,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  nextButton: {
    paddingVertical: 15,
    paddingHorizontal: 40,
    borderRadius: 30,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 15,
    borderWidth: 3,
    borderColor: 'rgba(255,255,255,0.3)',
    flexDirection: 'row',
    alignItems: 'center',
  },
  nextButtonText: {
    color: '#000',
    fontSize: 18,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 2,
    textShadowColor: 'rgba(255,255,255,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  
  // Premium Popup Styles
  premiumPopupOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 100,
  },
  premiumPopupContainer: {
    width: '90%',
    maxWidth: 400,
    backgroundColor: '#0a0a0a',
    borderRadius: 20,
    borderWidth: 2,
    padding: 24,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 20,
    elevation: 30,
  },
  premiumCloseButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  premiumPopupHeader: {
    alignItems: 'center',
    marginBottom: 12,
  },
  premiumPopupTitle: {
    fontSize: 22,
    fontFamily: fonts.orbitronBold,
    marginTop: 10,
    textAlign: 'center',
    letterSpacing: 1,
  },
  premiumPopupSubtitle: {
    fontSize: 14,
    fontFamily: fonts.orbitronRegular,
    color: '#aaa',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 20,
  },
  premiumDropRatesBox: {
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  premiumDropRatesTitle: {
    fontSize: 12,
    fontFamily: fonts.orbitronBold,
    textAlign: 'center',
    letterSpacing: 1,
    marginBottom: 10,
  },
  premiumDropRatesGrid: {
    width: '100%',
  },
  premiumDropRateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  premiumDropRateStar: {
    fontSize: 12,
    fontFamily: fonts.orbitronBold,
    width: 70,
  },
  premiumDropRateLabel: {
    fontSize: 12,
    fontFamily: fonts.orbitronRegular,
    color: '#ccc',
    flex: 1,
  },
  premiumDropRateValue: {
    fontSize: 12,
    fontFamily: fonts.orbitronBold,
    width: 40,
    textAlign: 'right',
  },
  premiumBenefitsList: {
    width: '100%',
    marginBottom: 20,
  },
  premiumBenefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 10,
  },
  premiumBenefitText: {
    color: '#fff',
    fontSize: 13,
    fontFamily: fonts.orbitronRegular,
    flex: 1,
  },
  premiumPricingRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginBottom: 16,
  },
  premiumPricingCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 16,
    borderWidth: 2,
    padding: 16,
    alignItems: 'center',
  },
  premiumLifetimeCard: {
    position: 'relative',
  },
  premiumBestValueBadge: {
    position: 'absolute',
    top: -10,
    backgroundColor: '#FFD700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  premiumBestValueText: {
    fontSize: 9,
    fontFamily: fonts.orbitronBold,
    color: '#000',
    letterSpacing: 0.5,
  },
  premiumPlanName: {
    fontSize: 12,
    fontFamily: fonts.orbitronBold,
    marginTop: 8,
    letterSpacing: 1,
  },
  premiumPlanPrice: {
    fontSize: 20,
    fontFamily: fonts.orbitronBold,
    color: '#fff',
    marginTop: 4,
  },
  premiumPlanPeriod: {
    fontSize: 10,
    fontFamily: fonts.orbitronRegular,
    color: '#888',
    marginBottom: 10,
  },
  premiumBuyButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
  },
  premiumBuyButtonText: {
    fontSize: 11,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 0.5,
  },
  premiumPaymentNote: {
    fontSize: 10,
    fontFamily: fonts.orbitronRegular,
    color: '#666',
    textAlign: 'center',
  },
  legalLinksContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
    flexWrap: 'wrap',
  },
  legalLink: {
    fontSize: 11,
    fontFamily: fonts.orbitronRegular,
    textDecorationLine: 'underline',
  },
  legalSeparator: {
    color: '#666',
    fontSize: 11,
    marginHorizontal: 8,
  },
});
