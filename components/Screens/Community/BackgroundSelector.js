import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { useBackground } from '../../BackgroundContext';

export default function BackgroundSelector({ navigation }) {
  const { currentBackground, changeBackground, allBackgrounds, isBackgroundUnlocked } = useBackground();
  const [selectedBgId, setSelectedBgId] = useState(currentBackground.id);

  const handleBackgroundSelect = (bgId) => {
    setSelectedBgId(bgId);
  };

  const handleSaveBackground = () => {
    const result = changeBackground(selectedBgId);
    if (result.success) {
      Alert.alert(
        '✓ Background Saved',
        `${allBackgrounds[selectedBgId].name} is now active!`,
        [
          {
            text: 'OK',
            onPress: () => navigation.goBack(),
          },
        ]
      );
    } else {
      Alert.alert('Error', result.message || 'Could not change background');
    }
  };

  const accentColor = currentBackground?.accentColor || '#00fff7';

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.overlay} />
      <View style={styles.container}>
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: accentColor + '30' }]}>
          <TouchableOpacity 
            onPress={() => navigation.goBack()} 
            style={styles.backButton}
          >
            <FontAwesome5 name="arrow-left" size={20} color={accentColor} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: accentColor }]}>BACKGROUNDS</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Background Grid */}
        <ScrollView 
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.subtitle}>Select a background theme:</Text>

          <View style={styles.backgroundGrid}>
            {Object.values(allBackgrounds).map((bg) => {
              const isSelected = selectedBgId === bg.id;
              const isCurrent = currentBackground.id === bg.id;
              const isLocked = !isBackgroundUnlocked(bg.id);

              return (
                <TouchableOpacity
                  key={bg.id}
                  style={[
                    styles.backgroundCard,
                    isSelected && { 
                      borderColor: accentColor, 
                      borderWidth: 3,
                      shadowColor: accentColor,
                      shadowOpacity: 0.6,
                      shadowRadius: 12,
                    },
                  ]}
                  onPress={() => !isLocked && handleBackgroundSelect(bg.id)}
                  disabled={isLocked}
                  activeOpacity={0.7}
                >
                  {/* Background Preview */}
                  <LinearGradient
                    colors={bg.colors}
                    style={styles.gradientPreview}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                  >
                    {/* Grid Pattern Preview */}
                    {!bg.hideGrid && (
                      <View style={[styles.gridPattern, { 
                        backgroundColor: bg.gridColor,
                        opacity: 0.3,
                      }]} />
                    )}

                    {/* Locked Overlay */}
                    {isLocked && (
                      <View style={styles.lockedOverlay}>
                        <FontAwesome5 name="lock" size={32} color="#fff" />
                      </View>
                    )}

                    {/* Current Badge */}
                    {isCurrent && (
                      <View style={[styles.currentBadge, { backgroundColor: accentColor }]}>
                        <FontAwesome5 name="check" size={12} color="#000" />
                        <Text style={styles.currentBadgeText}>ACTIVE</Text>
                      </View>
                    )}
                  </LinearGradient>

                  {/* Background Name */}
                  <View style={styles.cardFooter}>
                    <Text style={[
                      styles.backgroundName,
                      isSelected && { color: accentColor },
                    ]}>
                      {bg.name.toUpperCase()}
                    </Text>
                    {bg.premium && (
                      <FontAwesome5 name="crown" size={12} color="#ffd700" style={{ marginLeft: 6 }} />
                    )}
                  </View>

                  {/* Selection Indicator */}
                  {isSelected && (
                    <View style={[styles.selectionIndicator, { backgroundColor: accentColor }]}>
                      <FontAwesome5 name="check-circle" size={20} color="#000" />
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {/* Save Button */}
        <View style={styles.footer}>
          <TouchableOpacity
            style={[
              styles.saveButton,
              { 
                backgroundColor: selectedBgId !== currentBackground.id ? accentColor : accentColor + '40',
                borderColor: accentColor,
              },
            ]}
            onPress={handleSaveBackground}
            disabled={selectedBgId === currentBackground.id}
            activeOpacity={0.8}
          >
            <FontAwesome5 
              name="save" 
              size={18} 
              color={selectedBgId !== currentBackground.id ? '#000' : '#888'} 
              style={{ marginRight: 10 }}
            />
            <Text style={[
              styles.saveButtonText,
              { color: selectedBgId !== currentBackground.id ? '#000' : '#888' }
            ]}>
              {selectedBgId === currentBackground.id ? 'ALREADY ACTIVE' : 'SAVE BACKGROUND'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  container: {
    flex: 1,
    paddingTop: 60,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    letterSpacing: 2,
    textShadowColor: 'rgba(0, 255, 247, 0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 100,
  },
  subtitle: {
    fontSize: 14,
    color: '#888',
    marginBottom: 20,
    letterSpacing: 1,
  },
  backgroundGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  backgroundCard: {
    width: '48%',
    marginBottom: 20,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    overflow: 'hidden',
    position: 'relative',
  },
  gradientPreview: {
    width: '100%',
    height: 120,
    position: 'relative',
  },
  gridPattern: {
    ...StyleSheet.absoluteFillObject,
  },
  lockedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  currentBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  currentBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#000',
    marginLeft: 4,
    letterSpacing: 0.5,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  backgroundName: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#fff',
    letterSpacing: 1,
  },
  selectionIndicator: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    letterSpacing: 1,
  },
});
