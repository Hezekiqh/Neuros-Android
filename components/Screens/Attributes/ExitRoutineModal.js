import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { fonts } from '../../../utils/fonts';

const ExitRoutineModal = ({ 
  visible, 
  onClose,
  tasksCompleted, 
  totalTasks,
  onKeepGoing,
  onContinueLater,
  onResetExit,
  accentColor = '#00ffff'
}) => {
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={[styles.alertBox, {
          borderColor: accentColor,
          shadowColor: accentColor,
        }]}>
          {/* Warning Icon */}
          <FontAwesome5 
            name="exclamation-triangle" 
            size={48} 
            color={accentColor}
            style={[styles.icon, {
              textShadowColor: accentColor,
            }]}
          />
          
          {/* Title */}
          <Text style={[styles.title, {
            textShadowColor: accentColor,
          }]}>
            ⚠️ EXIT ROUTINE?
          </Text>
          
          {/* Progress Message */}
          <Text style={styles.message}>
            You've completed{' '}
            <Text style={[styles.highlight, {
              color: accentColor,
              textShadowColor: accentColor,
            }]}>
              {tasksCompleted}/{totalTasks}
            </Text>
            {' '}tasks.
          </Text>
          
          <Text style={styles.subtitle}>
            What would you like to do?
          </Text>
          
          {/* Buttons */}
          <View style={styles.buttonsContainer}>
            {/* Keep Going - Cancel style */}
            <TouchableOpacity 
              style={[styles.button, styles.cancelButton]}
              onPress={onKeepGoing}
            >
              <FontAwesome5 name="play" size={14} color="#aaa" style={styles.buttonIcon} />
              <Text style={[styles.buttonText, styles.cancelButtonText]}>
                KEEP GOING
              </Text>
            </TouchableOpacity>

            {/* Continue Later - Primary style */}
            <TouchableOpacity 
              style={[styles.button, {
                borderColor: accentColor,
              }]}
              onPress={onContinueLater}
            >
              <FontAwesome5 name="save" size={14} color={accentColor} style={styles.buttonIcon} />
              <Text style={[styles.buttonText, {
                color: accentColor,
                textShadowColor: accentColor,
              }]}>
                CONTINUE LATER
              </Text>
            </TouchableOpacity>

            {/* Reset & Exit - Destructive style */}
            <TouchableOpacity 
              style={[styles.button, styles.destructiveButton]}
              onPress={onResetExit}
            >
              <FontAwesome5 name="trash" size={14} color="#ff3b30" style={styles.buttonIcon} />
              <Text style={[styles.buttonText, styles.destructiveButtonText]}>
                RESET & EXIT
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  alertBox: {
    width: '90%',
    maxWidth: 400,
    backgroundColor: '#0a0a0a',
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 15,
    elevation: 30,
  },
  icon: {
    marginBottom: 16,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 15,
  },
  title: {
    fontSize: 24,
    fontFamily: fonts.orbitronBold,
    color: '#fff',
    letterSpacing: 1.5,
    marginBottom: 20,
    textAlign: 'center',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  message: {
    fontSize: 16,
    fontFamily: fonts.orbitronRegular,
    color: 'rgba(255, 255, 255, 0.85)',
    textAlign: 'center',
    marginBottom: 12,
    lineHeight: 24,
  },
  highlight: {
    fontSize: 18,
    fontFamily: fonts.orbitronBold,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: fonts.orbitronRegular,
    color: 'rgba(255, 255, 255, 0.6)',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  buttonsContainer: {
    width: '100%',
    flexDirection: 'column',
    gap: 12,
  },
  button: {
    backgroundColor: 'transparent',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    borderWidth: 2,
    gap: 10,
  },
  buttonIcon: {
    marginRight: 4,
  },
  buttonText: {
    fontSize: 16,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 1,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  destructiveButton: {
    borderColor: '#ff3b30',
  },
  destructiveButtonText: {
    color: '#ff3b30',
    textShadowColor: '#ff3b30',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 5,
  },
  cancelButton: {
    borderColor: '#888',
  },
  cancelButtonText: {
    color: '#aaa',
    textShadowRadius: 0,
  },
});

export default ExitRoutineModal;
