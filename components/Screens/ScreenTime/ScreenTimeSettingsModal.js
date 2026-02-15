import React, { useState } from 'react';
import { View, Text, Modal, StyleSheet, TouchableOpacity, TextInput, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DynamicBackgroundWrapper from './DynamicBackgroundWrapper'; // Adjust the import based on your file structure

export default function ScreenTimeSettingsModal({ 
  visible, 
  onClose, 
  currentSettings,
  onSave 
}) {
  const [actionReward, setActionReward] = useState(currentSettings.actionRewardMinutes?.toString() || '5');
  const [routineReward, setRoutineReward] = useState(currentSettings.routineRewardMinutes?.toString() || '15');
  const [timeCap, setTimeCap] = useState(currentSettings.screenTimeCap?.toString() || '180');

  const handleSave = async () => {
    const actionVal = parseInt(actionReward);
    const routineVal = parseInt(routineReward);
    const capVal = parseInt(timeCap);

    // Validation
    if (isNaN(actionVal) || actionVal < 1 || actionVal > 60) {
      Alert.alert('Invalid Input', 'Action reward must be between 1 and 60 minutes');
      return;
    }

    if (isNaN(routineVal) || routineVal < 1 || routineVal > 120) {
      Alert.alert('Invalid Input', 'Routine reward must be between 1 and 120 minutes');
      return;
    }

    if (isNaN(capVal) || capVal < 30 || capVal > 1440) {
      Alert.alert('Invalid Input', 'Screen time cap must be between 30 and 1440 minutes (24 hours)');
      return;
    }

    if (actionVal > routineVal) {
      Alert.alert('Invalid Input', 'Action rewards should be less than routine rewards');
      return;
    }

    try {
      await onSave({
        actionRewardMinutes: actionVal,
        routineRewardMinutes: routineVal,
        screenTimeCap: capVal
      });
      Alert.alert('Success', 'Settings saved successfully');
      onClose();
    } catch (error) {
      Alert.alert('Error', 'Failed to save settings');
    }
  };

  const handleReset = () => {
    setActionReward('5');
    setRoutineReward('15');
    setTimeCap('180');
  };

  const formatCapDisplay = (capString) => {
    const cap = parseInt(capString || 0);
    const hours = Math.floor(cap / 60);
    const minutes = cap % 60;
    return `${hours}h ${minutes}m`;
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <DynamicBackgroundWrapper>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.header}>
              <Text style={styles.title}>Screen Time Settings</Text>
              <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                <Ionicons name="close" size={28} color="#fff" />
              </TouchableOpacity>
            </View>

            <View style={styles.settingsContainer}>
              {/* Action Reward Setting */}
              <View style={styles.settingRow}>
                <View style={styles.settingInfo}>
                  <View style={styles.settingLabelRow}>
                    <Ionicons name="flash" size={18} color="#00ff88" style={{ marginRight: 8 }} />
                    <Text style={styles.settingLabel}>Action Reward</Text>
                  </View>
                  <Text style={styles.settingDescription}>
                    Minutes earned per completed action
                  </Text>
                </View>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.input}
                    value={actionReward}
                    onChangeText={setActionReward}
                    keyboardType="number-pad"
                    maxLength={2}
                  />
                  <Text style={styles.inputUnit}>min</Text>
                </View>
              </View>

              {/* Routine Reward Setting */}
              <View style={styles.settingRow}>
                <View style={styles.settingInfo}>
                  <View style={styles.settingLabelRow}>
                    <Ionicons name="repeat" size={18} color="#4d94ff" style={{ marginRight: 8 }} />
                    <Text style={styles.settingLabel}>Routine Reward</Text>
                  </View>
                  <Text style={styles.settingDescription}>
                    Minutes earned per completed routine
                  </Text>
                </View>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.input}
                    value={routineReward}
                    onChangeText={setRoutineReward}
                    keyboardType="number-pad"
                    maxLength={3}
                  />
                  <Text style={styles.inputUnit}>min</Text>
                </View>
              </View>

              {/* Screen Time Cap Setting */}
              <View style={styles.settingRow}>
                <View style={styles.settingInfo}>
                  <View style={styles.settingLabelRow}>
                    <Ionicons name="shield-checkmark" size={18} color="#ff9800" style={{ marginRight: 8 }} />
                    <Text style={styles.settingLabel}>Daily Cap</Text>
                  </View>
                  <Text style={styles.settingDescription}>
                    Maximum banked screen time
                  </Text>
                </View>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.input}
                    value={timeCap}
                    onChangeText={setTimeCap}
                    keyboardType="number-pad"
                    maxLength={4}
                  />
                  <Text style={styles.inputUnit}>min</Text>
                </View>
              </View>

              {/* Info Box */}
              <View style={styles.infoBox}>
                <Ionicons name="information-circle" size={20} color="#4CAF50" />
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Current Daily Cap</Text>
                  <Text style={styles.infoValue}>
                    {timeCap} minutes ({formatCapDisplay(timeCap)})
                  </Text>
                </View>
              </View>
            </View>

            {/* Action Buttons */}
            <View style={styles.buttonContainer}>
              <TouchableOpacity 
                style={styles.resetButton}
                onPress={handleReset}
              >
                <Ionicons name="refresh" size={16} color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.resetButtonText}>Reset to Defaults</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.saveButton}
                onPress={handleSave}
              >
                <Ionicons name="checkmark-circle" size={16} color="#000" style={{ marginRight: 8 }} />
                <Text style={styles.saveButtonText}>Save Settings</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </DynamicBackgroundWrapper>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#1a1a1a',
    borderRadius: 16,
    width: '90%',
    maxWidth: 500,
    padding: 20,
    borderWidth: 1,
    borderColor: '#333',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    letterSpacing: 1,
  },
  closeButton: {
    padding: 4,
  },
  settingsContainer: {
    gap: 20,
    marginBottom: 24,
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#2a2a2a',
  },
  settingInfo: {
    flex: 1,
    paddingRight: 16,
  },
  settingLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  settingDescription: {
    fontSize: 13,
    color: '#888',
    marginTop: 4,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2a2a2a',
    borderRadius: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#00ff00',
  },
  input: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    width: 50,
    textAlign: 'center',
    paddingVertical: 8,
  },
  inputUnit: {
    color: '#888',
    fontSize: 14,
    marginLeft: 4,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(76, 175, 80, 0.1)',
    padding: 12,
    borderRadius: 8,
    gap: 12,
    marginTop: 8,
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    color: '#4CAF50',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  infoValue: {
    color: '#4CAF50',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  buttonContainer: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  resetButton: {
    flex: 1,
    backgroundColor: '#2a2a2a',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: '#444',
  },
  resetButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  saveButton: {
    flex: 1,
    backgroundColor: '#00ff00',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  saveButtonText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '700',
  },
});