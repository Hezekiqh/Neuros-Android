import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Alert
} from 'react-native';
import { useUser } from '../../UserContext';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';

const DEFAULT_ATTRIBUTES = [
  { id: 'finances', name: 'FINANCES', icon: '💰', category: 'preset' },
  { id: 'career', name: 'CAREER/SCHOOL', icon: '💼', category: 'preset' },
  { id: 'physical', name: 'PHYSICAL', icon: '💪', category: 'preset' },
  { id: 'mental', name: 'MENTAL', icon: '🧠', category: 'preset' },
  { id: 'spiritual', name: 'SPIRITUAL', icon: '🔮', category: 'preset' },
  { id: 'emotional', name: 'EMOTIONAL', icon: '💭', category: 'preset' },
  { id: 'recreation', name: 'RECREATION', icon: '🎮', category: 'preset' },
  { id: 'relationships', name: 'RELATIONSHIPS', icon: '👥', category: 'preset' },
  { id: 'family', name: 'FAMILY', icon: '👨‍👩‍👧‍👦', category: 'preset' },
  { id: 'self-development', name: 'SELF DEVELOPMENT', icon: '📚', category: 'preset' },
  { id: 'hustle', name: 'HUSTLE', icon: '🚀', category: 'preset' },
];

const EMOJI_OPTIONS = ['❤️', '⭐', '🎯', '🌟', '⚡', '🔥', '💎', '🌈', '🎨', '🏆', '🌱', '✨'];

export default function AttributeEditor({ onClose }) {
  const { saveUserAttributes } = useUser();
  const [availableAttributes, setAvailableAttributes] = useState(DEFAULT_ATTRIBUTES);
  const [selectedAttributes, setSelectedAttributes] = useState([]);
  const [customModalVisible, setCustomModalVisible] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customIcon, setCustomIcon] = useState('⭐');
  const [editingAttribute, setEditingAttribute] = useState(null);

  useEffect(() => {
    loadAttributes();
  }, []);

  const loadAttributes = async () => {
    try {
      // Load saved attributes
      const savedAttributes = await AsyncStorage.getItem('userAttributes');
      if (savedAttributes) {
        const parsed = JSON.parse(savedAttributes);
        setSelectedAttributes(parsed.selected || []);
        
        // Load custom attributes
        const customAttrs = parsed.custom || [];
        setAvailableAttributes([...DEFAULT_ATTRIBUTES, ...customAttrs]);
      }
    } catch (error) {
      console.error('Error loading attributes:', error);
    }
  };

  const saveAttributes = async () => {
    try {
      const customAttrs = availableAttributes.filter(attr => attr.category === 'custom');
      const data = {
        selected: selectedAttributes,
        custom: customAttrs
      };
      await saveUserAttributes(selectedAttributes);
      await AsyncStorage.setItem('userAttributes', JSON.stringify(data));
      Alert.alert(
        'Success', 
        'Your attributes have been saved!',
        [{ text: 'OK', onPress: () => onClose() }]
      );
    } catch (error) {
      console.error('Error saving attributes:', error);
      Alert.alert('Error', 'Failed to save attributes');
    }
  };

  const toggleAttribute = (attr) => {
    const isSelected = selectedAttributes.some(a => a.id === attr.id);
    
    if (isSelected) {
      setSelectedAttributes(selectedAttributes.filter(a => a.id !== attr.id));
    } else {
      if (selectedAttributes.length >= 6) {
        Alert.alert('Limit Reached', 'You can select up to 6 attributes per day');
        return;
      }
      setSelectedAttributes([...selectedAttributes, attr]);
    }
  };

  const addCustomAttribute = () => {
    if (!customName.trim()) {
      Alert.alert('Error', 'Please enter a name for your custom attribute');
      return;
    }

    const customId = `custom_${Date.now()}`;
    const newAttribute = {
      id: editingAttribute ? editingAttribute.id : customId,
      name: customName.toUpperCase(),
      icon: customIcon,
      category: 'custom'
    };

    if (editingAttribute) {
      // Update existing
      setAvailableAttributes(availableAttributes.map(attr => 
        attr.id === editingAttribute.id ? newAttribute : attr
      ));
      setSelectedAttributes(selectedAttributes.map(attr => 
        attr.id === editingAttribute.id ? newAttribute : attr
      ));
    } else {
      // Add new
      setAvailableAttributes([...availableAttributes, newAttribute]);
    }

    setCustomModalVisible(false);
    setCustomName('');
    setCustomIcon('⭐');
    setEditingAttribute(null);
  };

  const deleteCustomAttribute = (attr) => {
    Alert.alert(
      'Delete Attribute',
      `Are you sure you want to delete "${attr.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: () => {
            setAvailableAttributes(availableAttributes.filter(a => a.id !== attr.id));
            setSelectedAttributes(selectedAttributes.filter(a => a.id !== attr.id));
          }
        }
      ]
    );
  };

  const editCustomAttribute = (attr) => {
    setEditingAttribute(attr);
    setCustomName(attr.name);
    setCustomIcon(attr.icon);
    setCustomModalVisible(true);
  };

  return (
    <DynamicBackgroundWrapper>
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => onClose()} style={styles.backButton}>
            <Text style={styles.backText}>✕</Text>
          </TouchableOpacity>
          <Text style={styles.title}>CUSTOMIZE ATTRIBUTES</Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>SELECTED ({selectedAttributes.length}/6)</Text>
          <Text style={styles.sectionSubtitle}>Choose 1-6 attributes to focus on daily</Text>
          
          <View style={styles.selectedGrid}>
            {selectedAttributes.map((attr) => (
              <TouchableOpacity
                key={attr.id}
                style={styles.selectedCard}
                onPress={() => toggleAttribute(attr)}
              >
                <Text style={styles.selectedIcon}>{attr.icon}</Text>
                <Text style={styles.selectedName}>{attr.name}</Text>
                <View style={styles.checkmark}>
                  <Text style={styles.checkmarkText}>✓</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>AVAILABLE ATTRIBUTES</Text>
          
          <View style={styles.attributesList}>
            {availableAttributes.map((attr) => {
              const isSelected = selectedAttributes.some(a => a.id === attr.id);
              return (
                <TouchableOpacity
                  key={attr.id}
                  style={[styles.attributeItem, isSelected && styles.attributeSelected]}
                  onPress={() => toggleAttribute(attr)}
                  onLongPress={() => attr.category === 'custom' && editCustomAttribute(attr)}
                >
                  <View style={styles.attributeLeft}>
                    <Text style={styles.attributeIcon}>{attr.icon}</Text>
                    <Text style={[styles.attributeName, isSelected && styles.attributeNameSelected]}>
                      {attr.name}
                    </Text>
                  </View>
                  <View style={styles.attributeRight}>
                    {attr.category === 'custom' && (
                      <TouchableOpacity 
                        onPress={() => deleteCustomAttribute(attr)}
                        style={styles.deleteButton}
                      >
                        <Text style={styles.deleteText}>×</Text>
                      </TouchableOpacity>
                    )}
                    {isSelected && <Text style={styles.selectedIndicator}>✓</Text>}
                  </View>
                </TouchableOpacity>
              );
            })}
            
            <TouchableOpacity 
              style={styles.addCustomButton}
              onPress={() => setCustomModalVisible(true)}
            >
              <Text style={styles.addCustomIcon}>+</Text>
              <Text style={styles.addCustomText}>ADD CUSTOM</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity style={styles.saveButton} onPress={saveAttributes}>
          <LinearGradient
            colors={['rgba(0,217,255,0.3)', 'rgba(138,43,226,0.2)']}
            style={styles.saveGradient}
          >
            <Text style={styles.saveText}>SAVE ATTRIBUTES</Text>
          </LinearGradient>
        </TouchableOpacity>

        {/* Custom Attribute Modal */}
        <Modal
          visible={customModalVisible}
          transparent={true}
          animationType="slide"
        >
          <KeyboardAvoidingView 
            style={styles.modalContainer}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
          >
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>
                {editingAttribute ? 'EDIT ATTRIBUTE' : 'CREATE CUSTOM ATTRIBUTE'}
              </Text>
              
              <TextInput
                style={styles.input}
                placeholder="Attribute name..."
                placeholderTextColor="rgba(0,217,255,0.3)"
                value={customName}
                onChangeText={setCustomName}
                maxLength={20}
                autoCapitalize="characters"
              />
              
              <Text style={styles.iconLabel}>SELECT ICON</Text>
              <View style={styles.emojiGrid}>
                {EMOJI_OPTIONS.map((emoji) => (
                  <TouchableOpacity
                    key={emoji}
                    style={[styles.emojiOption, customIcon === emoji && styles.emojiSelected]}
                    onPress={() => setCustomIcon(emoji)}
                  >
                    <Text style={styles.emoji}>{emoji}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              
              <View style={styles.modalButtons}>
                <TouchableOpacity 
                  style={styles.modalCancel}
                  onPress={() => {
                    setCustomModalVisible(false);
                    setCustomName('');
                    setCustomIcon('⭐');
                    setEditingAttribute(null);
                  }}
                >
                  <Text style={styles.modalCancelText}>CANCEL</Text>
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={styles.modalConfirm}
                  onPress={addCustomAttribute}
                >
                  <Text style={styles.modalConfirmText}>
                    {editingAttribute ? 'UPDATE' : 'CREATE'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </ScrollView>
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 30,
    marginTop: 40,
  },
  backButton: {
    padding: 10,
    marginRight: 10,
  },
  backText: {
    color: '#00d9ff',
    fontSize: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#00d9ff',
    letterSpacing: 1,
  },
  section: {
    marginBottom: 30,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#00d9ff',
    letterSpacing: 1,
    marginBottom: 5,
  },
  sectionSubtitle: {
    fontSize: 12,
    color: 'rgba(0,217,255,0.6)',
    marginBottom: 15,
  },
  selectedGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  selectedCard: {
    backgroundColor: 'rgba(0,217,255,0.1)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(0,217,255,0.3)',
    alignItems: 'center',
    minWidth: 100,
  },
  selectedIcon: {
    fontSize: 24,
    marginBottom: 4,
  },
  selectedName: {
    fontSize: 10,
    color: '#00d9ff',
    fontWeight: '600',
  },
  checkmark: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#00ff88',
    borderRadius: 10,
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkmarkText: {
    fontSize: 10,
    color: '#000',
    fontWeight: '700',
  },
  attributesList: {
    gap: 10,
  },
  attributeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(0,30,60,0.3)',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(0,180,255,0.2)',
  },
  attributeSelected: {
    backgroundColor: 'rgba(0,217,255,0.1)',
    borderColor: 'rgba(0,217,255,0.4)',
  },
  attributeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  attributeIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  attributeName: {
    fontSize: 14,
    fontWeight: '600',
    color: 'rgba(0,217,255,0.8)',
  },
  attributeNameSelected: {
    color: '#00d9ff',
  },
  attributeRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deleteButton: {
    padding: 5,
  },
  deleteText: {
    color: '#ff4757',
    fontSize: 20,
  },
  selectedIndicator: {
    color: '#00ff88',
    fontSize: 16,
    fontWeight: '700',
  },
  addCustomButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(138,43,226,0.1)',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(138,43,226,0.3)',
    borderStyle: 'dashed',
  },
  addCustomIcon: {
    fontSize: 20,
    color: '#8a2be2',
    marginRight: 8,
  },
  addCustomText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#8a2be2',
  },
  saveButton: {
    marginTop: 20,
    marginBottom: 40,
    borderRadius: 12,
    overflow: 'hidden',
  },
  saveGradient: {
    padding: 18,
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(0,180,255,0.4)',
  },
  saveText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#00d9ff',
    letterSpacing: 1,
  },
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.9)',
  },
  modalContent: {
    width: '90%',
    backgroundColor: 'rgba(10,25,47,0.98)',
    borderRadius: 20,
    padding: 20,
    borderWidth: 2,
    borderColor: 'rgba(0,180,255,0.4)',
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#00d9ff',
    textAlign: 'center',
    marginBottom: 20,
  },
  input: {
    backgroundColor: 'rgba(0,20,40,0.6)',
    borderRadius: 8,
    padding: 12,
    color: '#00d9ff',
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(0,180,255,0.3)',
    marginBottom: 20,
  },
  iconLabel: {
    fontSize: 12,
    color: 'rgba(0,217,255,0.8)',
    marginBottom: 10,
  },
  emojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 20,
  },
  emojiOption: {
    width: 50,
    height: 50,
    borderRadius: 8,
    backgroundColor: 'rgba(0,30,60,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,180,255,0.2)',
  },
  emojiSelected: {
    backgroundColor: 'rgba(0,217,255,0.2)',
    borderColor: '#00d9ff',
  },
  emoji: {
    fontSize: 24,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancel: {
    flex: 1,
    backgroundColor: 'rgba(255,50,50,0.1)',
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,50,50,0.3)',
  },
  modalCancelText: {
    color: '#ff4757',
    fontWeight: '600',
  },
  modalConfirm: {
    flex: 1,
    backgroundColor: 'rgba(0,217,255,0.1)',
    borderRadius: 8,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(0,217,255,0.3)',
  },
  modalConfirmText: {
    color: '#00d9ff',
    fontWeight: '600',
  },
});