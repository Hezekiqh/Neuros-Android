import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  Animated,
  Vibration,
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import * as Haptics from '../../../utils/haptics';

const UNLOCK_DURATION = 10000; // 10 seconds
const PULSE_VIBRATION_INTERVAL = 600; // Vibrate every 600ms to sync with pulse animation (1200ms cycle / 2)

export default function FlameUnlockModal({
  visible,
  onClose,
  onUnlock,
  appName = 'Selected Apps',
  accentColor = '#ff6b35',
  stat = null, // e.g., { label: "Time this week", value: "4.2 hours" }
  unlockDuration = UNLOCK_DURATION,
  // Theme support props
  isLightTheme = false,
  themeColors = null, // { background, cardBg, textPrimary, textSecondary, border }
}) {
  // Theme-aware colors
  const colors = {
    overlay: isLightTheme ? 'rgba(255, 255, 255, 0.95)' : 'rgba(0, 0, 0, 0.95)',
    containerBg: themeColors?.cardBg || (isLightTheme ? '#ffffff' : '#1a1a1a'),
    textPrimary: themeColors?.textPrimary || (isLightTheme ? '#000000' : '#ffffff'),
    textSecondary: themeColors?.textSecondary || (isLightTheme ? '#555555' : '#888888'),
    border: themeColors?.border || (isLightTheme ? '#cccccc' : '#333333'),
    statBg: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)',
  };
  const [isHolding, setIsHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [unlocked, setUnlocked] = useState(false);

  // Use separate animated values - ALL with useNativeDriver: true
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowOpacity = useRef(new Animated.Value(0)).current;
  const glowScale = useRef(new Animated.Value(1)).current;
  
  const holdStartTime = useRef(null);
  const progressInterval = useRef(null);
  const pulseVibrationInterval = useRef(null); // For rhythmic pulse vibrations
  const pulseAnimation = useRef(null);
  const glowAnimation = useRef(null);

  // Reset when modal opens
  useEffect(() => {
    if (visible) {
      setProgress(0);
      setUnlocked(false);
      setIsHolding(false);
      pulseAnim.setValue(1);
      glowOpacity.setValue(0);
      glowScale.setValue(1);
    }
  }, [visible]);

  // Pulse animation when holding
  useEffect(() => {
    if (isHolding && !unlocked) {
      // Start pulsing flame
      pulseAnimation.current = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.3,
            duration: 1200,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1200,
            useNativeDriver: true,
          }),
        ])
      );
      pulseAnimation.current.start();

      // Glow grows over time - use native driver
      glowAnimation.current = Animated.parallel([
        Animated.timing(glowOpacity, {
          toValue: 0.8,
          duration: unlockDuration,
          useNativeDriver: true,
        }),
        Animated.timing(glowScale, {
          toValue: 1.5,
          duration: unlockDuration,
          useNativeDriver: true,
        }),
      ]);
      glowAnimation.current.start();
    } else {
      // Stop animations
      if (pulseAnimation.current) {
        pulseAnimation.current.stop();
      }
      if (glowAnimation.current) {
        glowAnimation.current.stop();
      }
      pulseAnim.setValue(1);
      if (!unlocked) {
        glowOpacity.setValue(0);
        glowScale.setValue(1);
      }
    }

    return () => {
      if (pulseAnimation.current) {
        pulseAnimation.current.stop();
      }
      if (glowAnimation.current) {
        glowAnimation.current.stop();
      }
    };
  }, [isHolding, unlocked]);

  // Handle hold progress
  useEffect(() => {
    if (isHolding && !unlocked) {
      holdStartTime.current = Date.now();

      // Immediate vibration on press start
      Vibration.vibrate(30);

      // Start rhythmic pulse vibrations synced with icon animation
      // Vibrate at the peak of each pulse (every 600ms, half of the 1200ms animation cycle)
      pulseVibrationInterval.current = setInterval(() => {
        // Gradually increase vibration intensity as progress increases
        const currentProgress = (Date.now() - holdStartTime.current) / unlockDuration;
        // Use direct Vibration.vibrate() for reliability in setInterval
        // Increase duration as progress increases: 20ms -> 30ms -> 50ms
        const vibrationDuration = currentProgress < 0.33 ? 20 : currentProgress < 0.66 ? 30 : 50;
        Vibration.vibrate(vibrationDuration);
      }, PULSE_VIBRATION_INTERVAL);

      progressInterval.current = setInterval(() => {
        const elapsed = Date.now() - holdStartTime.current;
        const newProgress = Math.min(elapsed / unlockDuration, 1);
        setProgress(newProgress);

        // Unlock!
        if (newProgress >= 1) {
          clearInterval(progressInterval.current);
          clearInterval(pulseVibrationInterval.current);
          setUnlocked(true);
          // Strong success vibration pattern - double tap
          Vibration.vibrate([0, 50, 100, 80]);

          setTimeout(() => {
            onUnlock?.();
          }, 500);
        }
      }, 50);
    } else {
      if (progressInterval.current) {
        clearInterval(progressInterval.current);
      }
      if (pulseVibrationInterval.current) {
        clearInterval(pulseVibrationInterval.current);
      }
      if (!unlocked) {
        setProgress(0);
      }
    }

    return () => {
      if (progressInterval.current) {
        clearInterval(progressInterval.current);
      }
      if (pulseVibrationInterval.current) {
        clearInterval(pulseVibrationInterval.current);
      }
    };
  }, [isHolding, unlocked]);

  const remainingSeconds = Math.ceil((unlockDuration / 1000) * (1 - progress));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.container, { 
          borderColor: accentColor,
          backgroundColor: colors.containerBg,
        }]}>
          {/* Header */}
          <View style={styles.header}>
            <FontAwesome5 name="shield-alt" size={20} color={accentColor} />
            <Text style={[styles.title, { color: accentColor }]}>APP BLOCKED</Text>
          </View>

          <Text style={[styles.appName, { color: colors.textPrimary }]}>{appName}</Text>

          {/* Brain Icon */}
          <View style={styles.flameContainer}>
            {/* Glow effect - separate animated values */}
            <Animated.View
              style={[
                styles.flameGlow,
                {
                  opacity: glowOpacity,
                  transform: [{ scale: glowScale }],
                },
              ]}
            />
            {/* Pulsing brain */}
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <FontAwesome5
                name="brain"
                size={80}
                color="#000000"
              />
            </Animated.View>
          </View>

          {/* Stat Display - shows warning when holding */}
          <View style={[styles.statContainer, { backgroundColor: colors.statBg }]}>
            {isHolding ? (
              <Text style={[styles.statMessage, { color: '#ff6b6b' }]}>
                ⚠️ Unless this is an emergency, complete a routine or objective to unlock your apps!
              </Text>
            ) : stat ? (
              stat.message ? (
                <Text style={[styles.statMessage, { color: accentColor }]}>{stat.message}</Text>
              ) : (
                <>
                  <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{stat.label}</Text>
                  <Text style={[styles.statValue, { color: accentColor }]}>{stat.value}</Text>
                </>
              )
            ) : (
              <Text style={[styles.statMessage, { color: colors.textSecondary }]}>
                Stay focused on your goals!
              </Text>
            )}
          </View>

          {/* Progress Bar */}
          <View style={styles.progressContainer}>
            <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${progress * 100}%`,
                    backgroundColor:
                      progress > 0.75 ? '#00ff88' : progress > 0.5 ? '#ffcc00' : accentColor,
                  },
                ]}
              />
            </View>
            <Text style={[styles.timerText, { color: accentColor }]}>
              {unlocked ? '✓' : `${remainingSeconds}s`}
            </Text>
          </View>

          {/* Hold to Unlock Button */}
          <Pressable
            onPressIn={() => !unlocked && setIsHolding(true)}
            onPressOut={() => setIsHolding(false)}
            style={[
              styles.holdButton,
              {
                borderColor: isHolding ? '#ffcc00' : accentColor,
                backgroundColor: isHolding 
                  ? (isLightTheme ? accentColor + '20' : accentColor + '30') 
                  : (isLightTheme ? 'rgba(0,0,0,0.05)' : 'transparent'),
              },
            ]}
          >
            <Text style={[styles.holdButtonText, { color: isHolding ? (isLightTheme ? '#cc9900' : '#ffcc00') : (isLightTheme ? colors.textPrimary : accentColor) }]}>
              {unlocked ? 'UNLOCKED!' : 'HOLD TO UNLOCK'}
            </Text>
          </Pressable>

          {/* Stay Focused Button */}
          {!unlocked && (
            <Pressable onPress={onClose} style={styles.stayFocusedButton}>
              <Text style={[styles.stayFocusedText, { color: isLightTheme ? colors.textPrimary : accentColor }]}>STAY FOCUSED</Text>
            </Pressable>
          )}

          {/* Warning */}
          <View style={[styles.warningContainer, { borderTopColor: colors.border }]}>
            <FontAwesome5 name="exclamation-triangle" size={12} color="#ff6b6b" />
            <Text style={[styles.warningText, { color: colors.textSecondary }]}>
              Do you really need to open this app right now?
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  container: {
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 320,
    alignItems: 'center',
    borderWidth: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  title: {
    fontSize: 16,
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 2,
  },
  appName: {
    fontSize: 22,
    fontFamily: 'Orbitron_700Bold',
    marginBottom: 20,
    textAlign: 'center',
  },
  flameContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
    height: 100,
  },
  flameGlow: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#ff6b35',
    shadowColor: '#ff6b35',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 30,
  },
  statContainer: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 20,
    width: '100%',
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 11,
    fontFamily: 'Orbitron_400Regular',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 18,
    fontFamily: 'Orbitron_700Bold',
  },
  statMessage: {
    fontSize: 14,
    fontFamily: 'Orbitron_400Regular',
    textAlign: 'center',
    lineHeight: 22,
  },
  progressContainer: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  timerText: {
    fontSize: 14,
    fontFamily: 'Orbitron_700Bold',
    width: 30,
    textAlign: 'right',
  },
  holdButton: {
    width: '100%',
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    marginBottom: 12,
  },
  holdButtonText: {
    fontSize: 14,
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  stayFocusedButton: {
    paddingVertical: 12,
    paddingHorizontal: 20,
  },
  stayFocusedText: {
    fontSize: 12,
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  warningContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  warningText: {
    fontSize: 11,
    flex: 1,
  },
});
