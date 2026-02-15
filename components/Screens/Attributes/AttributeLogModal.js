import React, { useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  Modal, 
  TextInput, 
  TouchableOpacity, 
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  TouchableWithoutFeedback
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export default function AttributeLogModal({ 
  visible, 
  onClose, 
  onComplete, 
  attributeName, 
  attributeIcon 
}) {
  const [logText, setLogText] = useState('');
  const [characterCount, setCharacterCount] = useState(0);
  const maxCharacters = 280;

  const handleComplete = () => {
    if (logText.trim()) {
      onComplete(logText.trim());
      setLogText('');
      setCharacterCount(0);
    }
  };

  const handleCancel = () => {
    setLogText('');
    setCharacterCount(0);
    onClose();
  };

  const handleTextChange = (text) => {
    if (text.length <= maxCharacters) {
      setLogText(text);
      setCharacterCount(text.length);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={handleCancel}
    >
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView 
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={styles.keyboardView}
          >
            <View style={styles.modalContent}>
              <View style={styles.header}>
                <Text style={styles.attributeIcon}>{attributeIcon}</Text>
                <Text style={styles.title}>{attributeName} LOG</Text>
                <TouchableOpacity onPress={handleCancel} style={styles.closeButton}>
                  <Text style={styles.closeX}>×</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.instructions}>
                What did you do? Share your win or progress
              </Text>

              <View style={styles.inputContainer}>
                <TextInput
                  style={styles.textInput}
                  multiline
                  placeholder="I completed a 30-minute workout..."
                  placeholderTextColor="rgba(0,217,255,0.3)"
                  value={logText}
                  onChangeText={handleTextChange}
                  autoFocus
                />
                <Text style={styles.charCount}>
                  {characterCount}/{maxCharacters}
                </Text>
              </View>

              <View style={styles.xpPreview}>
                <Text style={styles.xpText}>Complete to earn</Text>
                <Text style={styles.xpAmount}>+100 XP</Text>
              </View>
;[p']
              <View style={styles.buttonContainer}>
                <TouchableOpacity 
                  style={styles.cancelButton} 
                  onPress={handleCancel}
                >
                  <Text style={styles.cancelText}>CANCEL</Text>
                </TouchableOpacity>

                <TouchableOpacity 
                  style={[
                    styles.completeButton,
                    !logText.trim() && styles.disabledButton
                  ]} 
                  onPress={handleComplete}
                  disabled={!logText.trim()}
                >
                  <LinearGradient
                    colors={['rgba(0,217,255,0.4)', 'rgba(138,43,226,0.3)']}
                    style={styles.gradientButton}
                  >
                    <Text style={styles.completeText}>COMPLETE LOG</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  keyboardView: {
    width: '100%',
    maxWidth: 400,
    paddingHorizontal: 20,
  },
  modalContent: {
    backgroundColor: 'rgba(10,25,47,0.98)',
    borderRadius: 20,
    padding: 20,
    borderWidth: 2,
    borderColor: 'rgba(0,180,255,0.4)',
    shadowColor: '#00d9ff',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  attributeIcon: {
    fontSize: 32,
  },
  title: {
    flex: 1,
    color: '#00d9ff',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    marginHorizontal: 10,
  },
  closeButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeX: {
    color: 'rgba(0,217,255,0.6)',
    fontSize: 28,
    fontWeight: '300',
  },
  instructions: {
    color: 'rgba(0,217,255,0.7)',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 15,
  },
  inputContainer: {
    backgroundColor: 'rgba(0,20,40,0.6)',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(0,180,255,0.3)',
    padding: 12,
    marginBottom: 15,
  },
  textInput: {
    color: '#00d9ff',
    fontSize: 16,
    minHeight: 100,
    textAlignVertical: 'top',
  },
  charCount: {
    color: 'rgba(0,217,255,0.5)',
    fontSize: 12,
    textAlign: 'right',
    marginTop: 8,
  },
  xpPreview: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    gap: 8,
  },
  xpText: {
    color: 'rgba(0,217,255,0.6)',
    fontSize: 14,
  },
  xpAmount: {
    color: '#00ff88',
    fontSize: 18,
    fontWeight: '700',
  },
  buttonContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: 'rgba(255,50,50,0.2)',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,80,80,0.3)',
  },
  cancelText: {
    color: '#ff6b6b',
    fontWeight: '700',
    fontSize: 14,
  },
  completeButton: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  gradientButton: {
    padding: 14,
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(0,180,255,0.6)',
  },
  completeText: {
    color: '#00d9ff',
    fontWeight: '700',
    fontSize: 14,
  },
  disabledButton: {
    opacity: 0.5,
  },
});
