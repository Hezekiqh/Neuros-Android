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
  Dimensions,
  Alert,
  ScrollView,
  Linking,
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

const CARD_WIDTH = 130;
const CARD_HEIGHT = 190;

// ─── Pack-Opening Phases ───
const PHASES = {
  PACK_INTRO: 'pack_intro',
  PULL: 'pull',
  PICK: 'pick',
  RESULT: 'result',
};

// ─── Rarity Drama Config ───
const RARITY_DRAMA = {
  1: { preDelay: 300,  flipDuration: 350, liftY: -8,  liftScale: 1.05, shakeCount: 0, postHold: 400,  flashOpacity: 0,    bannerText: null },
  2: { preDelay: 500,  flipDuration: 400, liftY: -15, liftScale: 1.08, shakeCount: 0, postHold: 600,  flashOpacity: 0,    bannerText: null },
  3: { preDelay: 900,  flipDuration: 500, liftY: -30, liftScale: 1.15, shakeCount: 2, postHold: 900,  flashOpacity: 0.15, bannerText: '✨ RARE!' },
  4: { preDelay: 1300, flipDuration: 600, liftY: -45, liftScale: 1.25, shakeCount: 4, postHold: 1300, flashOpacity: 0.3,  bannerText: '🔥 EPIC!!' },
  5: { preDelay: 1800, flipDuration: 700, liftY: -60, liftScale: 1.35, shakeCount: 6, postHold: 1800, flashOpacity: 0.5,  bannerText: '💎 LEGENDARY!!!' },
};

// ─── Rarity Helpers ───
const getRarityColor = (rarity) => {
  const colors = { 5: '#FFD700', 4: '#c957ff', 3: '#00d4ff', 2: '#00ff88', 1: '#b0b0b0' };
  return colors[rarity] || '#808080';
};
const getRarityName = (rarity) => {
  const names = { 5: 'LEGENDARY', 4: 'EPIC', 3: 'RARE', 2: 'UNCOMMON', 1: 'COMMON' };
  return names[rarity] || 'COMMON';
};
const getRarityTextColor = (rarity) => {
  const tc = { 5: '#000', 4: '#fff', 3: '#000', 2: '#000', 1: '#fff' };
  return tc[rarity] || '#fff';
};

// ───────────────────────────────────────
//  COMPONENT
// ───────────────────────────────────────
export default function CardSelectionModal({
  visible,
  cardChoices,
  onCardSelected,
  currentBackground,
  rerollsRemaining = 0,
  reshufflesRemaining = 1,
  redealsRemaining = 3,
  isPremium = false,
  isDailyCardDrop = false,
  onKeep,
  onReroll,
  onReshuffle,
  onRedeal,
  onBuyReroll,
  onPremiumPurchased,
}) {
  const { userCards } = useCards();

  // ─── Theme Detection ───
  const isPastelDreams = currentBackground?.id === 'pastel' || currentBackground?.name?.toLowerCase()?.includes('pastel');
  const isMinimalWhite = currentBackground?.id === 'minimal-white';
  const isLightTheme = isPastelDreams || isMinimalWhite;
  const buttonBgColor = isPastelDreams ? '#ec4899' : (currentBackground?.accentColor || '#00ff88');
  const buttonTextColor = (() => {
    if (!buttonBgColor) return '#000';
    const hex = buttonBgColor.replace('#', '');
    const r = parseInt(hex.substring(0, 2), 16);
    const g = parseInt(hex.substring(2, 4), 16);
    const b = parseInt(hex.substring(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 > 128 ? '#000' : '#fff';
  })();

  // ─── State ───
  const [phase, setPhase] = useState(PHASES.PACK_INTRO);
  const [pullIndex, setPullIndex] = useState(0);
  const [revealedCards, setRevealedCards] = useState([]);
  const [showFront, setShowFront] = useState(false);        // Whether to show front image
  const [selectedIndices, setSelectedIndices] = useState([]);
  const [fullscreenCard, setFullscreenCard] = useState(null);
  const [showPremiumPopup, setShowPremiumPopup] = useState(false);
  const [premiumPopupType, setPremiumPopupType] = useState('redeal');
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  const [localRedeals, setLocalRedeals] = useState(redealsRemaining);
  const [localReshuffles, setLocalReshuffles] = useState(reshufflesRemaining);
  const [bannerText, setBannerText] = useState(null);

  // ─── Animated Values ───
  // Pack intro
  const packScale = useRef(new Animated.Value(1)).current;
  const packGlow = useRef(new Animated.Value(0.3)).current;
  const packShake = useRef(new Animated.Value(0)).current;
  const packOpacity = useRef(new Animated.Value(1)).current;
  const packTearProgress = useRef(new Animated.Value(0)).current; // 0 = sealed, 1 = ripped
  const cardFanAnims = useRef([0,1,2,3,4].map(() => ({
    translateY: new Animated.Value(0),
    translateX: new Animated.Value(0),
    rotate: new Animated.Value(0),
    opacity: new Animated.Value(0),
    scale: new Animated.Value(0.6),
  }))).current;

  // Screen flash
  const screenFlash = useRef(new Animated.Value(0)).current;

  // Pull phase
  const cardScaleX = useRef(new Animated.Value(1)).current;   // For the horizontal shrink/expand "flip"
  const cardLift = useRef(new Animated.Value(0)).current;
  const cardScale = useRef(new Animated.Value(1)).current;
  const glowRing = useRef(new Animated.Value(0)).current;
  const bannerOpacity = useRef(new Animated.Value(0)).current;
  const bannerScale = useRef(new Animated.Value(0.5)).current;
  const pullCardOpacity = useRef(new Animated.Value(0)).current;

  // Pick phase
  const pickCardAnims = useRef([0,1,2,3,4].map(() => new Animated.Value(0))).current;

  // Result phase
  const resultFade = useRef(new Animated.Value(0)).current;

  // ─── Refs ───
  const pulseAnimRef = useRef(null);

  // ─── Sync props → local state ───
  useEffect(() => { setLocalRedeals(redealsRemaining); }, [redealsRemaining]);
  useEffect(() => { setLocalReshuffles(reshufflesRemaining); }, [reshufflesRemaining]);

  // ─── Reset when modal opens ───
  useEffect(() => {
    if (visible && cardChoices?.length >= 5) {
      resetAll();
    }
  }, [visible, cardChoices]);

  const resetAll = () => {
    setPhase(PHASES.PACK_INTRO);
    setPullIndex(0);
    setRevealedCards([]);
    setShowFront(false);
    setSelectedIndices([]);
    setFullscreenCard(null);
    setShowPremiumPopup(false);
    setBannerText(null);
    packScale.setValue(1);
    packGlow.setValue(0.3);
    packShake.setValue(0);
    packOpacity.setValue(1);
    packTearProgress.setValue(0);
    screenFlash.setValue(0);
    cardScaleX.setValue(1);
    cardLift.setValue(0);
    cardScale.setValue(1);
    glowRing.setValue(0);
    bannerOpacity.setValue(0);
    bannerScale.setValue(0.5);
    pullCardOpacity.setValue(0);
    pickCardAnims.forEach(a => a.setValue(0));
    resultFade.setValue(0);
    cardFanAnims.forEach(a => {
      a.translateY.setValue(0);
      a.translateX.setValue(0);
      a.rotate.setValue(0);
      a.opacity.setValue(0);
      a.scale.setValue(0.6);
    });
    startPackPulse();
  };

  // ════════════════════════════════════════
  //  PACK INTRO ANIMATIONS
  // ════════════════════════════════════════

  const startPackPulse = () => {
    if (pulseAnimRef.current) pulseAnimRef.current.stop();
    packGlow.setValue(0.3);
    packScale.setValue(1);

    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(packGlow, { toValue: 0.9, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
        Animated.timing(packGlow, { toValue: 0.3, duration: 1000, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
      ])
    );
    const scaleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(packScale, { toValue: 1.04, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(packScale, { toValue: 1.0,  duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    pulseAnimRef.current = glowLoop;
    glowLoop.start();
    scaleLoop.start();
  };

  // ─── RIP OPEN THE PACK ───
  const ripOpenPack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    if (pulseAnimRef.current) pulseAnimRef.current.stop();

    // 1) Shake the pack rapidly
    Animated.sequence([
      Animated.timing(packShake, { toValue: 12,  duration: 40, useNativeDriver: true }),
      Animated.timing(packShake, { toValue: -12, duration: 40, useNativeDriver: true }),
      Animated.timing(packShake, { toValue: 10,  duration: 40, useNativeDriver: true }),
      Animated.timing(packShake, { toValue: -10, duration: 40, useNativeDriver: true }),
      Animated.timing(packShake, { toValue: 8,   duration: 40, useNativeDriver: true }),
      Animated.timing(packShake, { toValue: -8,  duration: 40, useNativeDriver: true }),
      Animated.timing(packShake, { toValue: 0,   duration: 40, useNativeDriver: true }),
    ]).start();

    // 2) Screen flash
    Animated.sequence([
      Animated.timing(screenFlash, { toValue: 0.9, duration: 100, useNativeDriver: true }),
      Animated.timing(screenFlash, { toValue: 0,   duration: 500, useNativeDriver: true }),
    ]).start();

    // 3) After shake, scale pack up and fade it, then fan cards out
    setTimeout(() => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

      // Pack zooms up and fades
      Animated.parallel([
        Animated.timing(packScale, { toValue: 1.5, duration: 400, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        Animated.timing(packOpacity, { toValue: 0,  duration: 400, useNativeDriver: true }),
      ]).start();

      // Fan the 5 cards out from center
      const fanPositions = [
        { x: -100, y: -40, rot: -12 },
        { x: -50,  y: -20, rot: -6 },
        { x: 0,    y: -10, rot: 0 },
        { x: 50,   y: -20, rot: 6 },
        { x: 100,  y: -40, rot: 12 },
      ];

      cardFanAnims.forEach((anim, i) => {
        const pos = fanPositions[i];
        const delay = i * 80;
        Animated.parallel([
          Animated.timing(anim.opacity, { toValue: 1, duration: 300, delay, useNativeDriver: true }),
          Animated.timing(anim.scale, { toValue: 1, duration: 400, delay, easing: Easing.out(Easing.back(1.3)), useNativeDriver: true }),
          Animated.timing(anim.translateX, { toValue: pos.x, duration: 500, delay, easing: Easing.out(Easing.back(1.1)), useNativeDriver: true }),
          Animated.timing(anim.translateY, { toValue: pos.y, duration: 500, delay, easing: Easing.out(Easing.back(1.1)), useNativeDriver: true }),
          Animated.timing(anim.rotate, { toValue: pos.rot, duration: 500, delay, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        ]).start();
      });

      // After fan-out, hold briefly, then collapse and start pull
      setTimeout(() => {
        // Collapse cards back to center and fade
        cardFanAnims.forEach((anim, i) => {
          Animated.parallel([
            Animated.timing(anim.translateX, { toValue: 0, duration: 300, useNativeDriver: true }),
            Animated.timing(anim.translateY, { toValue: 0, duration: 300, useNativeDriver: true }),
            Animated.timing(anim.scale, { toValue: 0.5, duration: 300, useNativeDriver: true }),
            Animated.timing(anim.opacity, { toValue: 0, duration: 300, useNativeDriver: true }),
          ]).start();
        });

        setTimeout(() => {
          setPhase(PHASES.PULL);
          setPullIndex(0);
          setRevealedCards([]);
          setShowFront(false);
          startPullSequence(0);
        }, 350);
      }, 1200); // Hold the fanned cards for 1.2s
    }, 350); // Start fan after shake
  };

  // ════════════════════════════════════════
  //  PULL SEQUENCE (one card at a time)
  // ════════════════════════════════════════

  const startPullSequence = (index) => {
    if (!cardChoices || index >= cardChoices.length) {
      // All 5 revealed → move to PICK
      setTimeout(() => {
        setPhase(PHASES.PICK);
        animatePickCards();
      }, 500);
      return;
    }

    const card = cardChoices[index];
    const drama = RARITY_DRAMA[card.rarity] || RARITY_DRAMA[1];

    // Reset pull animation values
    cardScaleX.setValue(1);
    cardLift.setValue(0);
    cardScale.setValue(1);
    glowRing.setValue(0);
    bannerOpacity.setValue(0);
    bannerScale.setValue(0.5);
    pullCardOpacity.setValue(0);
    packShake.setValue(0);
    setBannerText(null);
    setShowFront(false);

    setPullIndex(index);

    // Card fades in (card back visible)
    Animated.timing(pullCardOpacity, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();

    // Pre-delay suspense: build anticipation with optional shaking
    setTimeout(() => {
      // Shake for rare+ cards
      if (drama.shakeCount > 0) {
        const shakeAnim = buildShakeSequence(drama.shakeCount);
        Animated.sequence(shakeAnim).start();
      }

      // After shaking finishes, do the reveal "flip"
      const shakeTime = drama.shakeCount > 0 ? drama.shakeCount * 110 + 50 : 0;

      setTimeout(() => {
        doCardReveal(index, card, drama);
      }, shakeTime);

    }, drama.preDelay);
  };

  // ─── The actual reveal: scaleX shrink → swap image → scaleX expand ───
  const doCardReveal = (index, card, drama) => {
    const rarityColor = getRarityColor(card.rarity);

    // Haptic feedback
    if (card.rarity >= 4) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (card.rarity >= 3) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }

    // Screen flash for rare+
    if (drama.flashOpacity > 0) {
      Animated.sequence([
        Animated.timing(screenFlash, { toValue: drama.flashOpacity, duration: 80, useNativeDriver: true }),
        Animated.timing(screenFlash, { toValue: 0, duration: 600, useNativeDriver: true }),
      ]).start();
    }

    // STEP 1: Shrink scaleX to 0 (card becomes a thin line)
    const halfFlip = drama.flipDuration / 2;

    Animated.timing(cardScaleX, {
      toValue: 0,
      duration: halfFlip,
      easing: Easing.in(Easing.ease),
      useNativeDriver: true,
    }).start(() => {
      // STEP 2: At the midpoint, swap image to front
      setShowFront(true);
      setRevealedCards(prev => [...prev, index]);

      // STEP 3: Expand scaleX back to 1 (now showing front)
      Animated.timing(cardScaleX, {
        toValue: 1,
        duration: halfFlip,
        easing: Easing.out(Easing.back(1.4)),
        useNativeDriver: true,
      }).start();
    });

    // Lift & scale up (runs in parallel with the flip)
    Animated.parallel([
      Animated.timing(cardLift, {
        toValue: drama.liftY,
        duration: drama.flipDuration,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.timing(cardScale, {
        toValue: drama.liftScale,
        duration: drama.flipDuration,
        easing: Easing.out(Easing.back(1.2)),
        useNativeDriver: true,
      }),
    ]).start();

    // Glow ring for rare+
    if (card.rarity >= 3) {
      Animated.timing(glowRing, {
        toValue: 1,
        duration: drama.flipDuration + 200,
        useNativeDriver: false,
      }).start();
    }

    // Banner text for rare+
    if (drama.bannerText) {
      setTimeout(() => {
        setBannerText(drama.bannerText);
        Animated.parallel([
          Animated.timing(bannerOpacity, { toValue: 1, duration: 250, useNativeDriver: true }),
          Animated.spring(bannerScale, { toValue: 1, friction: 6, tension: 100, useNativeDriver: true }),
        ]).start();
      }, halfFlip);
    }

    // After post-hold, settle and move to next card
    setTimeout(() => {
      // Settle the card back down
      Animated.parallel([
        Animated.timing(cardLift, { toValue: 0, duration: 250, useNativeDriver: true }),
        Animated.timing(cardScale, { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.timing(bannerOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
        Animated.timing(pullCardOpacity, { toValue: 0, duration: 250, useNativeDriver: true }),
      ]).start(() => {
        // Move to next card
        setShowFront(false);
        startPullSequence(index + 1);
      });
    }, drama.postHold);
  };

  // ─── Build shake animation sequence ───
  const buildShakeSequence = (count) => {
    const shakes = [];
    for (let i = 0; i < count; i++) {
      const intensity = 5 + (i * 3);
      shakes.push(
        Animated.timing(packShake, { toValue: intensity, duration: 45, useNativeDriver: true }),
        Animated.timing(packShake, { toValue: -intensity, duration: 45, useNativeDriver: true }),
      );
    }
    shakes.push(Animated.timing(packShake, { toValue: 0, duration: 40, useNativeDriver: true }));
    return shakes;
  };

  // ════════════════════════════════════════
  //  PICK PHASE
  // ════════════════════════════════════════

  const animatePickCards = () => {
    pickCardAnims.forEach((a, i) => {
      a.setValue(0);
      Animated.timing(a, {
        toValue: 1,
        duration: 400,
        delay: i * 100,
        easing: Easing.out(Easing.back(1.2)),
        useNativeDriver: true,
      }).start();
    });
  };

  const toggleSelectCard = (index) => {
    setSelectedIndices(prev => {
      if (prev.includes(index)) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        return prev.filter(i => i !== index);
      }
      if (prev.length >= 3) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        return prev;
      }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      return [...prev, index];
    });
  };

  const confirmPicks = () => {
    if (selectedIndices.length !== 3) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const selectedCards = selectedIndices.map(i => cardChoices[i]);
    if (onCardSelected) {
      selectedCards.forEach(card => onCardSelected(card));
    }
    setPhase(PHASES.RESULT);
    Animated.timing(resultFade, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  };

  // ════════════════════════════════════════
  //  RESULT PHASE HANDLERS
  // ════════════════════════════════════════

  const handleKeep = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    if (onKeep) onKeep();
  };

  const handleRedeal = async () => {
    if (localRedeals > 0) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      if (onRedeal) {
        const result = await onRedeal();
        if (result?.success) {
          setLocalRedeals(prev => Math.max(0, prev - 1));
          resetAll();
        }
      }
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setPremiumPopupType('redeal');
      setShowPremiumPopup(true);
    }
  };

  const handleReshuffle = async () => {
    if (localReshuffles > 0) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      if (onReshuffle) {
        const result = await onReshuffle();
        if (result?.success) {
          setLocalReshuffles(prev => Math.max(0, prev - 1));
          resetAll();
        }
      }
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setPremiumPopupType('reshuffle');
      setShowPremiumPopup(true);
    }
  };

  // ════════════════════════════════════════
  //  PREMIUM IAP
  // ════════════════════════════════════════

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
              if (!user) { Alert.alert('Error', 'Please log in to purchase premium'); return; }
              setPurchaseLoading(true);
              const productId = type === 'monthly' ? PRODUCT_IDS.MONTHLY : PRODUCT_IDS.LIFETIME;
              const result = await purchaseProduct(productId);
              if (result.success) {
                Alert.alert(
                  '🎉 Premium Activated!',
                  `You now have ${type === 'monthly' ? 'Monthly' : 'Lifetime'} Premium!\n\n✨ Benefits unlocked:\n▸ Unlimited Routines & Objectives\n▸ Double XP per Routine and Objective\n▸ 3 Daily Redeals & 1 Daily Reshuffle\n▸ Unlock Premium Backgrounds, Cards, and Stats\n▸ Early Access to New Features`,
                  [{ text: 'Awesome!', onPress: () => { setShowPremiumPopup(false); setLocalRedeals(3); setLocalReshuffles(1); } }]
                );
                if (onPremiumPurchased) onPremiumPurchased(type);
              } else if (result.cancelled) {
                console.log('ℹ️ Purchase cancelled');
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

  const handleRestorePurchases = async () => {
    if (purchaseLoading) return;
    try {
      setPurchaseLoading(true);
      const result = await restorePurchases();
      if (result.success && result.isPremium) {
        Alert.alert('🎉 Premium Restored!', 'Your premium subscription has been restored successfully!',
          [{ text: 'Awesome!', onPress: () => { setShowPremiumPopup(false); if (onPremiumPurchased) onPremiumPurchased('restored'); } }]
        );
      } else {
        Alert.alert('No Purchases Found', 'No previous premium purchases were found for this account.', [{ text: 'OK' }]);
      }
    } catch (error) {
      Alert.alert('Restore Failed', 'Unable to restore purchases. Please try again later.');
    } finally {
      setPurchaseLoading(false);
    }
  };

  // ════════════════════════════════════════
  //  RENDER: PACK INTRO
  // ════════════════════════════════════════

  const renderPackIntro = () => {
    return (
      <View style={styles.centeredContainer}>
        <Text style={[styles.phaseTitle, { fontFamily: fonts.orbitronBold }]}>
          {isDailyCardDrop ? '🔥 DAILY CARD DROP' : '⭐ LEVEL UP REWARD'}
        </Text>
        <Text style={[styles.phaseSubtitle, { fontFamily: fonts.orbitronRegular }]}>
          5 cards await inside...
        </Text>

        <TouchableOpacity onPress={ripOpenPack} activeOpacity={0.9}>
          <Animated.View style={{
            alignItems: 'center',
            justifyContent: 'center',
            opacity: packOpacity,
            transform: [
              { scale: packScale },
              { translateX: packShake },
            ],
          }}>
            {/* Glow ring behind pack */}
            <Animated.View style={[styles.packGlowRing, {
              opacity: packGlow,
              borderColor: buttonBgColor,
              shadowColor: buttonBgColor,
            }]} />

            {/* Sealed pack wrapper */}
            <View style={styles.sealedPack}>
              {/* Foil wrapper background */}
              <View style={styles.packFoilOuter}>
                <View style={styles.packFoilInner}>
                  {/* Decorative top seal */}
                  <View style={[styles.packSeal, { backgroundColor: buttonBgColor }]}>
                    <Text style={[styles.packSealText, { fontFamily: fonts.orbitronBold, color: buttonTextColor }]}>
                      PHOENIX
                    </Text>
                  </View>

                  {/* Stack of card backs visible through "window" */}
                  <View style={styles.packWindow}>
                    {[0, 1, 2].map((i) => (
                      <View key={i} style={[styles.packWindowCard, {
                        top: 8 + i * 4,
                        left: 8 + i * 2,
                        transform: [{ rotate: `${(i - 1) * 3}deg` }],
                        zIndex: 3 - i,
                      }]}>
                        <Image source={{ uri: CARD_BACK_URL }} style={styles.packWindowCardImage} resizeMode="cover" />
                      </View>
                    ))}
                  </View>

                  {/* Card count badge */}
                  <View style={[styles.packCountBadge, { backgroundColor: buttonBgColor }]}>
                    <Text style={[styles.packCountText, { fontFamily: fonts.orbitronBold, color: buttonTextColor }]}>
                      ×5
                    </Text>
                  </View>
                </View>
              </View>

              {/* Foil shine overlay */}
              <Animated.View style={[styles.packShine, {
                opacity: packGlow.interpolate({
                  inputRange: [0.3, 0.9],
                  outputRange: [0.05, 0.25],
                }),
              }]} />
            </View>
          </Animated.View>

          {/* Fanned cards (initially hidden, shown after rip) */}
          <View style={styles.fanContainer} pointerEvents="none">
            {cardFanAnims.map((anim, i) => {
              const rotateStr = anim.rotate.interpolate({
                inputRange: [-15, 0, 15],
                outputRange: ['-15deg', '0deg', '15deg'],
              });
              return (
                <Animated.View key={i} style={[styles.fanCard, {
                  opacity: anim.opacity,
                  transform: [
                    { translateX: anim.translateX },
                    { translateY: anim.translateY },
                    { rotate: rotateStr },
                    { scale: anim.scale },
                  ],
                }]}>
                  <Image source={{ uri: CARD_BACK_URL }} style={styles.fanCardImage} resizeMode="cover" />
                </Animated.View>
              );
            })}
          </View>
        </TouchableOpacity>

        <Text style={[styles.tapHint, { fontFamily: fonts.orbitronRegular }]}>
          TAP TO RIP OPEN
        </Text>
      </View>
    );
  };

  // ════════════════════════════════════════
  //  RENDER: PULL (one at a time reveal)
  // ════════════════════════════════════════

  const renderPull = () => {
    if (!cardChoices || cardChoices.length === 0) return null;
    const card = cardChoices[pullIndex];
    if (!card) return null;

    const rarityColor = getRarityColor(card.rarity);

    // Glow ring animated border width
    const glowBorderWidth = glowRing.interpolate({
      inputRange: [0, 1],
      outputRange: [0, card.rarity >= 4 ? 6 : 4],
    });

    return (
      <View style={styles.centeredContainer}>
        {/* Card counter */}
        <Text style={[styles.pullCounter, { fontFamily: fonts.orbitronBold }]}>
          CARD {pullIndex + 1} / 5
        </Text>

        {/* Previously revealed mini cards */}
        <View style={styles.miniCardsRow}>
          {revealedCards.filter(i => i !== pullIndex).map(i => {
            const prevCard = cardChoices[i];
            if (!prevCard) return null;
            return (
              <View key={i} style={[styles.miniCard, { borderColor: getRarityColor(prevCard.rarity) }]}>
                <Image source={{ uri: prevCard.image_url }} style={styles.miniCardImage} resizeMode="cover" />
              </View>
            );
          })}
        </View>

        {/* Main card being revealed */}
        <Animated.View style={{
          opacity: pullCardOpacity,
          transform: [
            { translateY: cardLift },
            { scale: cardScale },
            { translateX: packShake },
            { scaleX: cardScaleX },
          ],
        }}>
          {/* Glow ring behind card (rare+) */}
          {card.rarity >= 3 && (
            <Animated.View style={[styles.pullGlowRing, {
              borderColor: rarityColor,
              shadowColor: rarityColor,
              borderWidth: glowBorderWidth,
              opacity: glowRing,
            }]} />
          )}

          <View style={[styles.pullCard, {
            borderColor: showFront ? rarityColor : '#444',
            shadowColor: showFront ? rarityColor : 'transparent',
            shadowOpacity: showFront ? 0.6 : 0,
            shadowRadius: showFront ? 20 : 0,
          }]}>
            <Image
              source={{ uri: showFront ? card.image_url : CARD_BACK_URL }}
              style={styles.pullCardImage}
              resizeMode="cover"
            />
            {showFront && (
              <View style={[styles.pullCardOverlay, { borderColor: rarityColor }]}>
                <Text style={[styles.pullCardName, { fontFamily: fonts.orbitronBold, color: '#fff' }]} numberOfLines={1}>
                  {card.name}
                </Text>
                <View style={[styles.pullRarityBadge, { backgroundColor: rarityColor }]}>
                  <Text style={[styles.pullRarityText, { fontFamily: fonts.orbitronBold, color: getRarityTextColor(card.rarity) }]}>
                    {card.rarity}★ {getRarityName(card.rarity)}
                  </Text>
                </View>
              </View>
            )}
          </View>
        </Animated.View>

        {/* Banner text for rare+ */}
        {bannerText && (
          <Animated.View style={[styles.bannerContainer, {
            opacity: bannerOpacity,
            transform: [{ scale: bannerScale }],
          }]}>
            <Text style={[styles.bannerText, {
              fontFamily: fonts.orbitronBlack || fonts.orbitronBold,
              color: getRarityColor(card.rarity),
            }]}>
              {bannerText}
            </Text>
          </Animated.View>
        )}

        {/* Drop info */}
        <View style={styles.dropRateContainer}>
          <Text style={[styles.dropRateText, { fontFamily: fonts.orbitronRegular }]}>
            {getRarityName(card.rarity)} • {card.points} pts
          </Text>
        </View>
      </View>
    );
  };

  // ════════════════════════════════════════
  //  RENDER: PICK (choose 3 of 5)
  // ════════════════════════════════════════

  const renderPick = () => {
    if (!cardChoices || cardChoices.length === 0) return null;

    return (
      <View style={styles.centeredContainer}>
        <Text style={[styles.phaseTitle, { fontFamily: fonts.orbitronBold }]}>
          CHOOSE 3 CARDS
        </Text>
        <Text style={[styles.phaseSubtitle, { fontFamily: fonts.orbitronRegular }]}>
          {selectedIndices.length}/3 selected
        </Text>

        <View style={styles.pickGrid}>
          {cardChoices.map((card, index) => {
            const isSelected = selectedIndices.includes(index);
            const rarityColor = getRarityColor(card.rarity);
            const copies = userCards?.filter(uc => uc.card_id === card.id)?.length || 0;

            return (
              <Animated.View
                key={card.id || index}
                style={{
                  opacity: pickCardAnims[index],
                  transform: [{
                    translateY: pickCardAnims[index].interpolate({
                      inputRange: [0, 1],
                      outputRange: [50, 0],
                    }),
                  }],
                }}
              >
                <TouchableOpacity
                  onPress={() => toggleSelectCard(index)}
                  onLongPress={() => setFullscreenCard(card)}
                  activeOpacity={0.8}
                  style={[styles.pickCard, {
                    borderColor: isSelected ? rarityColor : 'rgba(255,255,255,0.2)',
                    borderWidth: isSelected ? 3 : 1,
                    shadowColor: isSelected ? rarityColor : 'transparent',
                    shadowOpacity: isSelected ? 0.8 : 0,
                    shadowRadius: isSelected ? 12 : 0,
                  }]}
                >
                  <Image source={{ uri: card.image_url }} style={styles.pickCardImage} resizeMode="cover" />

                  {isSelected && (
                    <View style={[styles.checkBadge, { backgroundColor: rarityColor }]}>
                      <FontAwesome5 name="check" size={12} color={getRarityTextColor(card.rarity)} />
                    </View>
                  )}

                  {copies > 0 && (
                    <View style={[styles.ownedBadge, { backgroundColor: rarityColor }]}>
                      <Text style={[styles.ownedText, { color: getRarityTextColor(card.rarity), fontFamily: fonts.orbitronBold }]}>
                        x{copies}
                      </Text>
                    </View>
                  )}

                  <View style={styles.pickCardInfo}>
                    <Text style={[styles.pickCardName, { fontFamily: fonts.orbitronBold }]} numberOfLines={1}>
                      {card.name}
                    </Text>
                    <Text style={[styles.pickCardRarity, { color: rarityColor, fontFamily: fonts.orbitronRegular }]}>
                      {card.rarity}★ {getRarityName(card.rarity)}
                    </Text>
                  </View>
                </TouchableOpacity>
              </Animated.View>
            );
          })}
        </View>

        <TouchableOpacity
          onPress={confirmPicks}
          disabled={selectedIndices.length !== 3}
          style={[styles.confirmButton, {
            backgroundColor: selectedIndices.length === 3 ? buttonBgColor : 'rgba(255,255,255,0.15)',
            opacity: selectedIndices.length === 3 ? 1 : 0.5,
          }]}
          activeOpacity={0.8}
        >
          <FontAwesome5 name="check-double" size={18} color={selectedIndices.length === 3 ? buttonTextColor : '#888'} />
          <Text style={[styles.confirmButtonText, {
            color: selectedIndices.length === 3 ? buttonTextColor : '#888',
            fontFamily: fonts.orbitronBold,
          }]}>
            CONFIRM PICKS
          </Text>
        </TouchableOpacity>

        <Text style={[styles.tapHint, { fontFamily: fonts.orbitronRegular, marginTop: 8 }]}>
          Long-press to preview a card
        </Text>
      </View>
    );
  };

  // ════════════════════════════════════════
  //  RENDER: RESULT
  // ════════════════════════════════════════

  const renderResult = () => {
    if (!cardChoices || cardChoices.length === 0) return null;
    const pickedCards = selectedIndices.map(i => cardChoices[i]);
    const missedCards = cardChoices.filter((_, i) => !selectedIndices.includes(i));

    return (
      <Animated.View style={[styles.centeredContainer, { opacity: resultFade }]}>
        <ScrollView contentContainerStyle={styles.resultScroll} showsVerticalScrollIndicator={false}>

          <Text style={[styles.resultSectionTitle, { fontFamily: fonts.orbitronBold, color: '#00ff88' }]}>
            🎴 YOUR PULLS
          </Text>
          <View style={styles.resultCardsRow}>
            {pickedCards.map((card, idx) => {
              const rarityColor = getRarityColor(card.rarity);
              const copies = userCards?.filter(uc => uc.card_id === card.id)?.length || 0;
              return (
                <TouchableOpacity
                  key={card.id || idx}
                  onPress={() => setFullscreenCard(card)}
                  style={[styles.resultCard, { borderColor: rarityColor }]}
                  activeOpacity={0.8}
                >
                  <Image source={{ uri: card.image_url }} style={styles.resultCardImage} resizeMode="cover" />
                  <View style={[styles.resultCardRarityBar, { backgroundColor: rarityColor }]}>
                    <Text style={[styles.resultCardRarityText, { color: getRarityTextColor(card.rarity), fontFamily: fonts.orbitronBold }]}>
                      {card.rarity}★
                    </Text>
                  </View>
                  {copies > 0 && (
                    <View style={[styles.ownedBadge, { backgroundColor: rarityColor, top: 4, right: 4 }]}>
                      <Text style={[styles.ownedText, { color: getRarityTextColor(card.rarity), fontFamily: fonts.orbitronBold }]}>
                        x{copies}
                      </Text>
                    </View>
                  )}
                  <Text style={[styles.resultCardName, { fontFamily: fonts.orbitronRegular }]} numberOfLines={1}>
                    {card.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[styles.resultSectionTitle, { fontFamily: fonts.orbitronBold, color: '#ff4444', marginTop: 24 }]}>
            💨 YOU PASSED ON
          </Text>
          <View style={styles.resultCardsRow}>
            {missedCards.map((card, idx) => (
              <TouchableOpacity
                key={card.id || idx}
                onPress={() => setFullscreenCard(card)}
                style={[styles.resultCard, styles.resultMissedCard, { borderColor: 'rgba(255,255,255,0.15)' }]}
                activeOpacity={0.8}
              >
                <Image source={{ uri: card.image_url }} style={[styles.resultCardImage, { opacity: 0.5 }]} resizeMode="cover" />
                <View style={[styles.resultCardRarityBar, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
                  <Text style={[styles.resultCardRarityText, { color: '#999', fontFamily: fonts.orbitronBold }]}>
                    {card.rarity}★
                  </Text>
                </View>
                <Text style={[styles.resultCardName, { fontFamily: fonts.orbitronRegular, color: '#666' }]} numberOfLines={1}>
                  {card.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {missedCards.some(c => c.rarity >= 3) && (
            <Text style={[styles.fomoText, { fontFamily: fonts.orbitronRegular }]}>
              😬 You left behind a {getRarityName(Math.max(...missedCards.map(c => c.rarity)))} card...
            </Text>
          )}

          {/* Action Buttons */}
          <View style={styles.resultButtonsContainer}>
            <TouchableOpacity
              onPress={handleKeep}
              style={[styles.resultButton, { backgroundColor: buttonBgColor }]}
              activeOpacity={0.8}
            >
              <FontAwesome5 name="check" size={16} color={buttonTextColor} />
              <Text style={[styles.resultButtonText, { color: buttonTextColor, fontFamily: fonts.orbitronBold }]}>
                KEEP CARDS
              </Text>
            </TouchableOpacity>

            {(isPremium || localRedeals > 0) && (
              <TouchableOpacity
                onPress={handleRedeal}
                style={[styles.resultButton, {
                  backgroundColor: localRedeals > 0 ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.08)',
                }]}
                activeOpacity={0.8}
              >
                <FontAwesome5 name="redo" size={14} color={localRedeals > 0 ? '#fff' : '#666'} />
                <Text style={[styles.resultButtonText, {
                  color: localRedeals > 0 ? '#fff' : '#666', fontFamily: fonts.orbitronBold,
                }]}>
                  REDEAL ({localRedeals})
                </Text>
              </TouchableOpacity>
            )}

            {(isPremium || localReshuffles > 0) && (
              <TouchableOpacity
                onPress={handleReshuffle}
                style={[styles.resultButton, {
                  backgroundColor: localReshuffles > 0 ? 'rgba(255,165,0,0.2)' : 'rgba(255,255,255,0.08)',
                  borderColor: localReshuffles > 0 ? '#ff8800' : 'transparent',
                  borderWidth: localReshuffles > 0 ? 1 : 0,
                }]}
                activeOpacity={0.8}
              >
                <FontAwesome5 name="random" size={14} color={localReshuffles > 0 ? '#ff8800' : '#666'} />
                <Text style={[styles.resultButtonText, {
                  color: localReshuffles > 0 ? '#ff8800' : '#666', fontFamily: fonts.orbitronBold,
                }]}>
                  NEW CARDS ({localReshuffles})
                </Text>
              </TouchableOpacity>
            )}

            {!isPremium && (
              <TouchableOpacity
                onPress={() => { setPremiumPopupType('general'); setShowPremiumPopup(true); }}
                style={[styles.resultButton, {
                  backgroundColor: 'rgba(255,215,0,0.15)',
                  borderColor: '#FFD700', borderWidth: 1,
                }]}
                activeOpacity={0.8}
              >
                <FontAwesome5 name="crown" size={14} color="#FFD700" />
                <Text style={[styles.resultButtonText, { color: '#FFD700', fontFamily: fonts.orbitronBold }]}>
                  GO PREMIUM
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      </Animated.View>
    );
  };

  // ════════════════════════════════════════
  //  RENDER: FULLSCREEN CARD PREVIEW
  // ════════════════════════════════════════

  const renderFullscreen = () => {
    if (!fullscreenCard) return null;
    const rarityColor = getRarityColor(fullscreenCard.rarity);
    const copies = userCards?.filter(uc => uc.card_id === fullscreenCard.id)?.length || 0;

    return (
      <Modal visible={!!fullscreenCard} transparent animationType="fade" statusBarTranslucent>
        <TouchableOpacity style={styles.fullscreenOverlay} onPress={() => setFullscreenCard(null)} activeOpacity={1}>
          <View style={[styles.fullscreenCardContainer, { borderColor: rarityColor, shadowColor: rarityColor }]}>
            <Image source={{ uri: fullscreenCard.image_url }} style={styles.fullscreenImage} resizeMode="cover" />
          </View>
          <Text style={[styles.fullscreenName, { color: rarityColor, fontFamily: fonts.orbitronBold }]}>
            {fullscreenCard.name}
          </Text>
          <Text style={[styles.fullscreenRarity, { color: rarityColor, fontFamily: fonts.orbitronRegular }]}>
            {fullscreenCard.rarity}★ {getRarityName(fullscreenCard.rarity)}
          </Text>
          {fullscreenCard.description && (
            <Text style={[styles.fullscreenDesc, { fontFamily: fonts.orbitronRegular }]}>
              {fullscreenCard.description}
            </Text>
          )}
          <Text style={[styles.fullscreenPoints, { fontFamily: fonts.orbitronBold }]}>
            +{fullscreenCard.points} pts
          </Text>
          {copies > 0 && (
            <Text style={[styles.fullscreenOwned, { color: rarityColor, fontFamily: fonts.orbitronRegular }]}>
              Owned: x{copies}
            </Text>
          )}
          <Text style={[styles.tapHint, { fontFamily: fonts.orbitronRegular, marginTop: 20 }]}>
            Tap anywhere to close
          </Text>
        </TouchableOpacity>
      </Modal>
    );
  };

  // ════════════════════════════════════════
  //  RENDER: PREMIUM POPUP
  // ════════════════════════════════════════

  const renderPremiumPopup = () => {
    if (!showPremiumPopup) return null;
    const contextMessages = {
      redeal: 'Get 3 daily redeals to re-pick your cards!',
      reshuffle: 'Get 1 daily reshuffle for completely new cards!',
      general: 'Unlock the ultimate card experience!',
    };

    return (
      <Modal visible={showPremiumPopup} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.premiumOverlay}>
          <View style={[styles.premiumCard, { borderColor: buttonBgColor }]}>
            <TouchableOpacity
              onPress={() => setShowPremiumPopup(false)}
              style={styles.premiumClose}
              hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
            >
              <FontAwesome5 name="times" size={20} color="#fff" />
            </TouchableOpacity>

            <FontAwesome5 name="crown" size={40} color="#FFD700" style={{ marginBottom: 12 }} />
            <Text style={[styles.premiumTitle, { fontFamily: fonts.orbitronBold }]}>GO PREMIUM</Text>
            <Text style={[styles.premiumSubtitle, { fontFamily: fonts.orbitronRegular }]}>
              {contextMessages[premiumPopupType] || contextMessages.general}
            </Text>

            <View style={styles.premiumBenefits}>
              {[
                { icon: 'infinity', text: 'Unlimited Routines & Objectives' },
                { icon: 'bolt', text: 'Double XP for Everything' },
                { icon: 'redo', text: '3 Daily Redeals & 1 Daily Reshuffle' },
                { icon: 'gem', text: 'Premium Backgrounds, Cards & Stats' },
                { icon: 'rocket', text: 'Early Access to New Features' },
              ].map((b, i) => (
                <View key={i} style={styles.premiumBenefitRow}>
                  <FontAwesome5 name={b.icon} size={14} color={buttonBgColor} style={{ width: 20 }} />
                  <Text style={[styles.premiumBenefitText, { fontFamily: fonts.orbitronRegular }]}>{b.text}</Text>
                </View>
              ))}
            </View>

            <View style={styles.premiumPricingRow}>
              <TouchableOpacity
                onPress={() => handlePremiumPurchase('monthly')}
                style={[styles.premiumPricingCard, { borderColor: buttonBgColor }]}
                disabled={purchaseLoading}
                activeOpacity={0.85}
              >
                <FontAwesome5 name="calendar-alt" size={20} color={buttonBgColor} />
                <Text style={[styles.premiumPlanName, { color: buttonBgColor, fontFamily: fonts.orbitronBold }]}>MONTHLY</Text>
                <Text style={[styles.premiumPlanPrice, { fontFamily: fonts.orbitronBold }]}>$7.99</Text>
                <Text style={[styles.premiumPlanPeriod, { fontFamily: fonts.orbitronRegular }]}>per month</Text>
                <View style={[styles.premiumBuyButton, { backgroundColor: buttonBgColor }]}>
                  <Text style={[styles.premiumBuyButtonText, { color: buttonTextColor, fontFamily: fonts.orbitronBold }]}>SUBSCRIBE</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => handlePremiumPurchase('lifetime')}
                style={[styles.premiumPricingCard, { borderColor: '#FFD700', backgroundColor: 'rgba(255,215,0,0.1)' }]}
                disabled={purchaseLoading}
                activeOpacity={0.85}
              >
                <View style={styles.premiumBestValueBadge}>
                  <Text style={[styles.premiumBestValueText, { fontFamily: fonts.orbitronBold }]}>BEST VALUE</Text>
                </View>
                <FontAwesome5 name="infinity" size={20} color="#FFD700" />
                <Text style={[styles.premiumPlanName, { color: '#FFD700', fontFamily: fonts.orbitronBold }]}>LIFETIME</Text>
                <Text style={[styles.premiumPlanPrice, { color: '#FFD700', fontFamily: fonts.orbitronBold }]}>$24.99</Text>
                <Text style={[styles.premiumPlanPeriod, { fontFamily: fonts.orbitronRegular }]}>one-time</Text>
                <View style={[styles.premiumBuyButton, { backgroundColor: '#FFD700' }]}>
                  <Text style={[styles.premiumBuyButtonText, { color: '#000', fontFamily: fonts.orbitronBold }]}>BUY NOW</Text>
                </View>
              </TouchableOpacity>
            </View>

            <Text style={[styles.premiumPaymentNote, { fontFamily: fonts.orbitronRegular }]}>
              Payments processed securely via App Store / Google Play
            </Text>

            <TouchableOpacity onPress={handleRestorePurchases} style={{ paddingVertical: 12, marginTop: 8 }} disabled={purchaseLoading}>
              <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13, textDecorationLine: 'underline', fontFamily: fonts.orbitronRegular }}>
                {purchaseLoading ? 'Restoring...' : 'Restore Purchases'}
              </Text>
            </TouchableOpacity>

            <View style={styles.legalLinksContainer}>
              <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.PRIVACY_POLICY)}>
                <Text style={[styles.legalLink, { color: buttonBgColor, fontFamily: fonts.orbitronRegular }]}>Privacy Policy</Text>
              </TouchableOpacity>
              <Text style={styles.legalSeparator}>|</Text>
              <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.TERMS_OF_USE)}>
                <Text style={[styles.legalLink, { color: buttonBgColor, fontFamily: fonts.orbitronRegular }]}>Terms of Use</Text>
              </TouchableOpacity>
              <Text style={styles.legalSeparator}>|</Text>
              <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.EULA)}>
                <Text style={[styles.legalLink, { color: buttonBgColor, fontFamily: fonts.orbitronRegular }]}>EULA</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    );
  };

  // ════════════════════════════════════════
  //  MAIN RENDER
  // ════════════════════════════════════════

  if (!visible || !cardChoices || cardChoices.length < 5) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.overlay}>
        {/* Screen flash */}
        <Animated.View style={[styles.screenFlash, { opacity: screenFlash }]} pointerEvents="none" />

        {phase === PHASES.PACK_INTRO && renderPackIntro()}
        {phase === PHASES.PULL && renderPull()}
        {phase === PHASES.PICK && renderPick()}
        {phase === PHASES.RESULT && renderResult()}

        {renderFullscreen()}
        {renderPremiumPopup()}
      </View>
    </Modal>
  );
}

// ════════════════════════════════════════
//  STYLES
// ════════════════════════════════════════
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  screenFlash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#fff',
    zIndex: 100,
  },
  centeredContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    width: '100%',
  },

  // ─── Pack Intro ───
  phaseTitle: {
    fontSize: 24,
    color: '#fff',
    textAlign: 'center',
    marginBottom: 8,
    textShadowColor: 'rgba(0,0,0,0.8)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 6,
  },
  phaseSubtitle: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    marginBottom: 30,
  },
  packGlowRing: {
    position: 'absolute',
    width: 200,
    height: 280,
    borderRadius: 20,
    borderWidth: 3,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 30,
  },
  sealedPack: {
    width: 170,
    height: 250,
    borderRadius: 14,
    overflow: 'hidden',
  },
  packFoilOuter: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#666',
    backgroundColor: '#1a1a2e',
    overflow: 'hidden',
  },
  packFoilInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 10,
    // Diagonal gradient-like effect with background
    backgroundColor: '#0d0d1a',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
  },
  packSeal: {
    paddingHorizontal: 20,
    paddingVertical: 6,
    borderRadius: 8,
    marginBottom: 8,
  },
  packSealText: {
    fontSize: 14,
    letterSpacing: 3,
  },
  packWindow: {
    width: 110,
    height: 140,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    backgroundColor: 'rgba(0,0,0,0.4)',
    overflow: 'hidden',
    position: 'relative',
  },
  packWindowCard: {
    position: 'absolute',
    width: 90,
    height: 125,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  packWindowCardImage: {
    width: '100%',
    height: '100%',
  },
  packCountBadge: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 10,
    marginTop: 8,
  },
  packCountText: {
    fontSize: 16,
    letterSpacing: 1,
  },
  packShine: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#fff',
    borderRadius: 14,
  },
  tapHint: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.4)',
    textAlign: 'center',
    marginTop: 24,
    letterSpacing: 2,
  },

  // ─── Fan cards (during pack rip) ───
  fanContainer: {
    position: 'absolute',
    width: 300,
    height: 300,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fanCard: {
    position: 'absolute',
    width: 80,
    height: 115,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#555',
    backgroundColor: '#111',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
  },
  fanCardImage: {
    width: '100%',
    height: '100%',
  },

  // ─── Pull Phase ───
  pullCounter: {
    fontSize: 18,
    color: '#fff',
    marginBottom: 16,
    letterSpacing: 3,
  },
  miniCardsRow: {
    flexDirection: 'row',
    marginBottom: 20,
    gap: 8,
    minHeight: 58,
  },
  miniCard: {
    width: 40,
    height: 58,
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: 2,
  },
  miniCardImage: {
    width: '100%',
    height: '100%',
  },
  pullGlowRing: {
    position: 'absolute',
    top: -20,
    left: -20,
    right: -20,
    bottom: -20,
    borderRadius: 20,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 40,
  },
  pullCard: {
    width: CARD_WIDTH * 1.4,
    height: CARD_HEIGHT * 1.4,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 3,
    backgroundColor: '#111',
    shadowOffset: { width: 0, height: 0 },
  },
  pullCardImage: {
    width: '100%',
    height: '100%',
  },
  pullCardOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderTopWidth: 1,
  },
  pullCardName: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 4,
  },
  pullRarityBadge: {
    alignSelf: 'center',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
  },
  pullRarityText: {
    fontSize: 11,
    letterSpacing: 1,
  },
  bannerContainer: {
    position: 'absolute',
    top: SCREEN_HEIGHT * 0.15,
    alignSelf: 'center',
  },
  bannerText: {
    fontSize: 38,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 12,
  },
  dropRateContainer: {
    marginTop: 16,
  },
  dropRateText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
  },

  // ─── Pick Phase ───
  pickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 10,
    marginBottom: 20,
  },
  pickCard: {
    width: (SCREEN_WIDTH - 80) / 3,
    aspectRatio: 0.68,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#111',
  },
  pickCardImage: {
    width: '100%',
    height: '100%',
  },
  checkBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
  },
  ownedBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ownedText: {
    fontSize: 9,
  },
  pickCardInfo: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 6,
    backgroundColor: 'rgba(0,0,0,0.75)',
  },
  pickCardName: {
    fontSize: 10,
    color: '#fff',
    textAlign: 'center',
  },
  pickCardRarity: {
    fontSize: 8,
    textAlign: 'center',
    marginTop: 2,
  },
  confirmButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 12,
    gap: 10,
    marginTop: 8,
  },
  confirmButtonText: {
    fontSize: 16,
    letterSpacing: 1,
  },

  // ─── Result Phase ───
  resultScroll: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  resultSectionTitle: {
    fontSize: 18,
    letterSpacing: 2,
    marginBottom: 12,
  },
  resultCardsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  resultCard: {
    width: (SCREEN_WIDTH - 100) / 3,
    aspectRatio: 0.68,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 2,
    backgroundColor: '#111',
  },
  resultMissedCard: {
    opacity: 0.6,
  },
  resultCardImage: {
    width: '100%',
    height: '100%',
  },
  resultCardRarityBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingVertical: 3,
    alignItems: 'center',
  },
  resultCardRarityText: {
    fontSize: 10,
    letterSpacing: 1,
  },
  resultCardName: {
    fontSize: 9,
    color: '#ccc',
    textAlign: 'center',
    marginTop: 4,
  },
  fomoText: {
    fontSize: 13,
    color: '#ff8800',
    textAlign: 'center',
    marginTop: 16,
    fontStyle: 'italic',
  },
  resultButtonsContainer: {
    marginTop: 28,
    gap: 12,
    width: '100%',
    maxWidth: 320,
  },
  resultButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    gap: 10,
  },
  resultButtonText: {
    fontSize: 14,
    letterSpacing: 1,
  },

  // ─── Fullscreen Preview ───
  fullscreenOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
  },
  fullscreenCardContainer: {
    width: SCREEN_WIDTH * 0.7,
    aspectRatio: 0.68,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 3,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 30,
  },
  fullscreenImage: {
    width: '100%',
    height: '100%',
  },
  fullscreenName: {
    fontSize: 22,
    textAlign: 'center',
    marginTop: 16,
  },
  fullscreenRarity: {
    fontSize: 14,
    textAlign: 'center',
    marginTop: 4,
    letterSpacing: 2,
  },
  fullscreenDesc: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
    marginTop: 12,
    maxWidth: 280,
  },
  fullscreenPoints: {
    fontSize: 16,
    color: '#00ff88',
    textAlign: 'center',
    marginTop: 8,
  },
  fullscreenOwned: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },

  // ─── Premium Popup ───
  premiumOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  premiumCard: {
    backgroundColor: '#1a1a2e',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 380,
    alignItems: 'center',
    borderWidth: 2,
  },
  premiumClose: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 10,
  },
  premiumTitle: {
    fontSize: 22,
    color: '#FFD700',
    letterSpacing: 2,
    marginBottom: 4,
  },
  premiumSubtitle: {
    fontSize: 13,
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'center',
    marginBottom: 16,
  },
  premiumBenefits: {
    width: '100%',
    marginBottom: 16,
  },
  premiumBenefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 10,
  },
  premiumBenefitText: {
    color: '#fff',
    fontSize: 12,
    flex: 1,
  },
  premiumPricingRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
    marginBottom: 8,
  },
  premiumPricingCard: {
    flex: 1,
    borderWidth: 2,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  premiumPlanName: {
    fontSize: 12,
    letterSpacing: 1,
    marginTop: 6,
  },
  premiumPlanPrice: {
    fontSize: 22,
    color: '#fff',
    marginTop: 4,
  },
  premiumPlanPeriod: {
    fontSize: 11,
    color: '#888',
    marginBottom: 8,
  },
  premiumBuyButton: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 4,
  },
  premiumBuyButtonText: {
    fontSize: 12,
    letterSpacing: 1,
  },
  premiumBestValueBadge: {
    position: 'absolute',
    top: -10,
    backgroundColor: '#FFD700',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
    zIndex: 5,
  },
  premiumBestValueText: {
    fontSize: 9,
    color: '#000',
    letterSpacing: 1,
  },
  premiumPaymentNote: {
    fontSize: 10,
    color: '#666',
    textAlign: 'center',
    marginTop: 8,
  },
  legalLinksContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
    gap: 4,
  },
  legalLink: {
    fontSize: 11,
    textDecorationLine: 'underline',
  },
  legalSeparator: {
    color: '#666',
    fontSize: 11,
    marginHorizontal: 4,
  },
});
