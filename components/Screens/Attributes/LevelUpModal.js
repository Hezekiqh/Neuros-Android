import React, { useEffect, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  Modal, 
  Animated,
  TouchableOpacity 
} from 'react-native';
import { fonts } from '../../../utils/fonts';

export default function LevelUpModal({ visible, level, onComplete }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    if (visible) {
      fadeAnim.setValue(0);
      scaleAnim.setValue(0.8);
      
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 400,
          useNativeDriver: true
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 50,
          friction: 7,
          useNativeDriver: true
        })
      ]).start();
    }
  }, [visible]);

  return (
    <Modal
      visible={visible}
      animationType="none"
      transparent={true}
      statusBarTranslucent
    >
      <Animated.View style={[styles.overlay, { opacity: fadeAnim }]}>
        <Animated.View
          style={[
            styles.alertBox,
            {
              opacity: fadeAnim,
              transform: [{ scale: scaleAnim }]
            }
          ]}
        >
          <Text style={styles.title}>LEVEL UP!</Text>
          
          <Text style={styles.message}>
            You have reached <Text style={styles.levelText}>Level {level}</Text>!
          </Text>
          
          <Text style={styles.message}>
            A new card is available as a reward.
          </Text>

          <TouchableOpacity style={styles.button} onPress={onComplete}>
            <Text style={styles.buttonText}>CLAIM REWARD</Text>
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  alertBox: {
    width: '90%',
    maxWidth: 400,
    backgroundColor: '#000',
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#fff',
    padding: 24,
    alignItems: 'center',
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 15,
    elevation: 20,
  },
  title: {
    fontSize: 22,
    fontFamily: fonts.orbitronBold,
    color: '#fff',
    letterSpacing: 1,
    marginBottom: 16,
    textShadowColor: '#fff',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
    textAlign: 'center',
  },
  message: {
    fontSize: 16,
    fontFamily: fonts.orbitronRegular,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 24,
  },
  levelText: {
    color: '#00d9ff',
    fontWeight: 'bold',
    fontSize: 18,
  },
  button: {
    backgroundColor: '#fff',
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 8,
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 10,
    elevation: 15,
  },
  buttonText: {
    color: '#000',
    fontSize: 16,
    fontFamily: fonts.orbitronBold,
    fontWeight: '700',
  },
});