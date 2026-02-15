import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Animated,
  Dimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { fonts } from '../../../utils/fonts';

const { width, height } = Dimensions.get('window');

const FONT = {
  TITLE: fonts.orbitronBold,
  BUTTON: fonts.orbitronBold,
  REGULAR: fonts.orbitronRegular,
  BLACK: fonts.orbitronBlack,
  BOLD: fonts.orbitronBold,
};

// Game mode configurations
const GAME_MODE_CONFIG = {
  screentime: {
    emoji: '⏱️',
    color: '#00bfff',
    glowColor: '#00bfff',
    icon: 'time-outline',
    title: 'Screen Time Earned!',
    celebrationEmoji: '🎉',
  },
  money: {
    emoji: '💰',
    color: '#66dd00',
    glowColor: '#66dd00',
    icon: 'cash-outline',
    title: 'Money Earned!',
    celebrationEmoji: '💸',
  },
  vice: {
    emoji: '💖',
    color: '#ff69b4',
    glowColor: '#ff69b4',
    icon: 'heart-outline',
    title: 'Vice Punch Earned!',
    celebrationEmoji: '🎊',
  },
  already_completed: {
    emoji: '⬜',
    color: '#ffffff',
    glowColor: '#ffffff',
    icon: 'checkmark-circle-outline',
    title: 'Already Completed!',
    celebrationEmoji: '✓',
  },
  daily_limit_reached: {
    emoji: '⛔',
    color: '#ff6b6b',
    glowColor: '#ff6b6b',
    icon: 'close-circle-outline',
    title: 'Daily Limit Reached!',
    celebrationEmoji: '🛑',
  },
};

export default function CompletionRewardModal({
  visible,
  onClose,
  gameMode = 'screentime',
  taskType = 'routine', // 'routine' or 'action'
  taskName = '',
  rewardAmount = 0,
  xpEarned = 0,
  hpRecovered = 0, // HP recovered from late completion
  // Vice mode specific
  currentPunches = 0,
  requiredPunches = 0,
  routinePunches = 0,
  actionPunches = 0,
  routinesRequired = 0,
  actionsRequired = 0,
  // Already completed mode
  completedAt = null,
  alreadyCompleted = false,
  // Daily limit mode
  limitReached = false,
  completionCount = 0,
  dailyLimit = 10,
}) {
  const [typedText, setTypedText] = useState('');
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.5)).current;
  const navigation = useNavigation();

  const config = GAME_MODE_CONFIG[gameMode] || GAME_MODE_CONFIG.screentime;
  
  // Check if vice is ready to redeem
  const isViceReadyToRedeem = gameMode === 'vice' && 
    routinePunches >= routinesRequired && 
    actionPunches >= actionsRequired;

  // Format title based on task type
  const getFormattedTitle = () => {
    if (taskType === 'action') {
      return `Objective ${taskName} Complete`;
    }
    return taskName;
  };

  const formattedTitle = getFormattedTitle();

  useEffect(() => {
    if (visible) {
      // Reset animations
      fadeAnim.setValue(0);
      scaleAnim.setValue(0.5);
      setTypedText('');

      // Animate modal in
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 100,
          friction: 8,
          useNativeDriver: true,
        }),
      ]).start(() => {
        // Start typewriter effect for formatted title
        let currentIndex = 0;
        const interval = setInterval(() => {
          if (currentIndex <= formattedTitle.length) {
            setTypedText(formattedTitle.substring(0, currentIndex));
            currentIndex++;
          } else {
            clearInterval(interval);
          }
        }, 40);
      });
    }
  }, [visible, formattedTitle]);

  const handleContinue = () => {
    if (gameMode === 'vice') {
      // Navigate to Vice screen
      onClose();
      navigation.navigate('ScreenTime');
    } else {
      onClose();
    }
  };

  const getRewardItems = () => {
    const rewards = [];

    // Already completed or limit reached states
    if (gameMode === 'already_completed') {
      const completionTime = completedAt ? new Date(completedAt).toLocaleTimeString() : 'today';
      return [{
        text: `You already completed this ${taskType} at ${completionTime}.\n\nCome back tomorrow to complete it again!`,
        color: '#ffffff',
      }];
    }
    
    if (gameMode === 'daily_limit_reached') {
      return [{
        text: `You've completed the maximum of ${dailyLimit} tasks today.\n\nCome back tomorrow to earn more rewards!`,
        color: '#ffffff',
      }];
    }

    // Add main reward based on game mode
    if (gameMode === 'screentime' && rewardAmount > 0) {
      rewards.push({
        icon: 'time-outline',
        text: `${rewardAmount} ${rewardAmount === 1 ? 'minute' : 'minutes'} of screen time`,
        color: '#ffffff', // Neon white
      });
    } else if (gameMode === 'money' && rewardAmount > 0) {
      rewards.push({
        icon: 'cash-outline',
        text: `$${rewardAmount.toFixed(2)}`,
        color: '#ffffff', // Neon white
      });
    } else if (gameMode === 'vice') {
      rewards.push({
        icon: 'heart-outline',
        text: '1 Vice Point',
        color: '#ffffff', // Neon white
      });
    }

    // Add XP if earned
    if (xpEarned > 0) {
      rewards.push({
        icon: 'plus',
        text: `${xpEarned} XP`,
        color: '#00d9ff', // Light neon blue
        iconComponent: 'FontAwesome5',
      });
    }

    // Add HP for routines (always show standard HP award)
    if (taskType === 'routine') {
      rewards.push({
        icon: 'heart',
        text: `10 HP`,
        color: '#ff0000', // Red
        iconComponent: 'FontAwesome5',
      });
    }

    return rewards;
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="none"
      onRequestClose={onClose}
    >
      <Animated.View 
        style={[
          styles.overlay,
          {
            opacity: fadeAnim,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.modalContainer,
            {
              transform: [{ scale: scaleAnim }],
              borderColor: config.color,
              shadowColor: config.color,
            },
          ]}
        >
          {/* Title with typewriter effect - matching onboarding */}
          <View style={styles.titleBubble}>
            <Text style={styles.title}>
              {typedText}
              {typedText.length < formattedTitle.length && (
                <Text style={styles.cursor}>_</Text>
              )}
            </Text>
          </View>

          {/* Rewards List - Bullet points with different colors */}
          <View style={styles.rewardsContainer}>
            {getRewardItems().map((reward, index) => {
              // Handle special case for already completed / daily limit
              if (!reward.icon) {
                return (
                  <Text key={index} style={[styles.description, { color: reward.color }]}>
                    {reward.text}
                  </Text>
                );
              }

              // Render reward bullet points
              const IconComponent = reward.iconComponent === 'FontAwesome5' ? FontAwesome5 : Ionicons;
              return (
                <View key={index} style={styles.rewardItem}>
                  <IconComponent 
                    name={reward.icon} 
                    size={20} 
                    color={reward.color}
                    solid={reward.iconComponent === 'FontAwesome5'}
                  />
                  <Text style={[styles.rewardText, { color: reward.color }]}>
                    {reward.text}
                  </Text>
                </View>
              );
            })}
          </View>

          {/* Continue Button - matching onboarding exactly */}
          <TouchableOpacity
            onPress={handleContinue}
            style={styles.continueButton}
          >
            <LinearGradient
              colors={['#ffffff', '#cccccc']}
              style={styles.buttonGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
            >
              <Text style={[
                styles.continueText,
              ]}>
                CONTINUE
              </Text>
              <Ionicons 
                name="arrow-forward" 
                size={20} 
                color="#000" 
              />
            </LinearGradient>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContainer: {
    width: width * 0.85,
    maxWidth: 350,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 20,
  },
  titleBubble: {
    backgroundColor: 'rgba(26, 26, 26, 0.9)',
    paddingHorizontal: 32,
    paddingVertical: 20,
    borderRadius: 16,
    marginBottom: 24,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    width: '100%',
  },
  title: {
    fontSize: 22,
    fontFamily: FONT.BLACK,
    textAlign: 'center',
    color: '#00d9ff',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    textShadowColor: '#00d9ff',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 15,
  },
  descriptionBubble: {
    backgroundColor: 'rgba(26, 26, 26, 0.9)',
    paddingHorizontal: 28,
    paddingVertical: 24,
    borderRadius: 16,
    marginBottom: 24,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    width: '100%',
  },
  description: {
    fontSize: 16,
    fontFamily: FONT.REGULAR,
    color: 'rgba(255, 255, 255, 0.95)',
    textAlign: 'center',
    lineHeight: 26,
  },
  rewardsContainer: {
    backgroundColor: 'rgba(26, 26, 26, 0.9)',
    paddingHorizontal: 28,
    paddingVertical: 24,
    borderRadius: 16,
    marginBottom: 24,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    width: '100%',
    gap: 16,
  },
  rewardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rewardText: {
    fontSize: 16,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
    textShadowColor: 'currentColor',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  bonusContainer: {
    width: '100%',
    gap: 12,
    marginBottom: 24,
  },
  bonusItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    borderWidth: 2,
  },
  bonusText: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 0.5,
  },
  xpBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 215, 0, 0.1)',
    borderWidth: 3,
    marginBottom: 16,
    width: '100%',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 10,
    elevation: 10,
  },
  xpBadgeText: {
    fontSize: 24,
    fontFamily: FONT.BLACK,
    color: '#ffd700',
    letterSpacing: 1,
    textShadowColor: '#ffd700',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  hpBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 255, 136, 0.1)',
    borderWidth: 3,
    marginBottom: 16,
    width: '100%',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 10,
    elevation: 10,
  },
  hpBadgeText: {
    fontSize: 20,
    fontFamily: FONT.BLACK,
    color: '#00ff88',
    letterSpacing: 1,
    textShadowColor: '#00ff88',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  hpBadgeSubtext: {
    fontSize: 12,
    fontFamily: FONT.REGULAR,
    color: 'rgba(0, 255, 136, 0.7)',
    letterSpacing: 0.5,
  },
  cursor: {
    opacity: 0.8,
    color: '#ffffff',
    fontFamily: FONT.BOLD,
  },
  continueButton: {
    width: '100%',
    borderRadius: 50,
    overflow: 'hidden',
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.6,
    shadowRadius: 12,
    elevation: 15,
  },
  buttonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    paddingHorizontal: 32,
    gap: 12,
  },
  continueText: {
    fontSize: 16,
    fontFamily: FONT.BLACK,
    color: '#000',
    letterSpacing: 2,
    textTransform: 'uppercase',
  },
  redeemText: {
    color: '#fff',
  },
});
