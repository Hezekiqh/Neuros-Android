import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, Dimensions } from 'react-native';
import { fonts } from '../utils/fonts';
import { Ionicons } from '@expo/vector-icons';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IS_TABLET = SCREEN_WIDTH >= 768;

const CustomAlert = ({ 
  visible, 
  title, 
  message, 
  details, 
  icon, 
  iconColor = "#FFD700", 
  accentColor = "#00ffff", 
  backgroundColor, 
  buttons, 
  premiumButton, 
  onClose,
  // New theme props
  isLightTheme = false,
  textColor,
  secondaryTextColor,
}) => {
  if (!visible) return null;

  // Determine colors based on theme
  const bgColor = isLightTheme ? (backgroundColor || '#f5f5f5') : (backgroundColor || '#050508');
  const titleColor = textColor || accentColor;
  const messageColor = secondaryTextColor || (isLightTheme ? 'rgba(0, 0, 0, 0.85)' : 'rgba(255, 255, 255, 0.7)');
  const overlayColor = 'rgba(0, 0, 0, 0.4)';
  
  // Adaptive colors for borders, hints, separators based on theme
  const borderAlpha = isLightTheme ? 'rgba(0, 0, 0, 0.15)' : 'rgba(255, 255, 255, 0.1)';
  const titleBarBg = isLightTheme ? 'rgba(0, 0, 0, 0.05)' : 'rgba(255, 255, 255, 0.05)';
  const hintTextColor = isLightTheme ? 'rgba(0, 0, 0, 0.3)' : 'rgba(255, 255, 255, 0.3)';
  const cancelButtonColor = isLightTheme ? 'rgba(0, 0, 0, 0.4)' : 'rgba(255, 255, 255, 0.4)';
  const premiumTextColor = isLightTheme ? '#222' : '#fff';
  const bottomBarBg = isLightTheme ? 'rgba(0, 0, 0, 0.03)' : 'rgba(255, 255, 255, 0.02)';

  const renderMessage = () => {
    if (!message) return null;
    
    // If message is an array, render each item with its own styling
    if (Array.isArray(message)) {
      return (
        <Text style={[styles.message, { color: messageColor }]}>
          {message.map((item, index) => (
            <Text key={index} style={item.style || {}}>
              {item.text}
            </Text>
          ))}
        </Text>
      );
    }
    
    // If message is a string, render normally
    return <Text style={[styles.message, { color: messageColor }]}>{message}</Text>;
  };

  const renderPremiumButtons = () => {
    if (!premiumButton) return null;
    
    return (
      <View style={[styles.premiumButtonsContainer, { borderBottomColor: borderAlpha }]}>
        {premiumButton.badge && (
          <View style={[styles.ogBadge, { backgroundColor: accentColor }]}>
            <Text style={styles.ogBadgeText}>{premiumButton.badge}</Text>
          </View>
        )}
        <View style={styles.premiumButtonsRow}>
          <TouchableOpacity 
            style={[styles.menuButton, { borderColor: isLightTheme ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.3)' }]} 
            onPress={premiumButton.onMonthlyPress}
          >
            <Text style={[styles.selectArrow, { color: premiumTextColor }]}>▶</Text>
            <Text style={[styles.menuButtonText, { color: premiumTextColor }]}>{premiumButton.monthlyPrice}</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.menuButton, { borderColor: '#FFD700', backgroundColor: 'rgba(255,215,0,0.1)' }]} 
            onPress={premiumButton.onLifetimePress}
          >
            <Text style={[styles.selectArrow, { color: '#FFD700' }]}>▶</Text>
            <Ionicons name="star" size={IS_TABLET ? 14 : 12} color="#FFD700" style={{ marginRight: 6 }} />
            <Text style={[styles.menuButtonText, { color: '#FFD700' }]}>
              {premiumButton.lifetimePrice}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableOpacity 
        style={[styles.overlay, { backgroundColor: overlayColor }]}
        activeOpacity={1}
        onPress={onClose}
      >
        <View style={[styles.alertBox, { backgroundColor: bgColor, borderColor: accentColor + '60' }]} onStartShouldSetResponder={() => true}>
          {/* Title Bar - Video Game Style */}
          <View style={[styles.titleBar, { borderBottomColor: accentColor + '60', backgroundColor: titleBarBg }]}>
            <Text style={[styles.title, { color: titleColor }]}>
              ▸ {title?.toUpperCase()} ◂
            </Text>
          </View>
          
          {/* Content Area */}
          <View style={[styles.contentArea, { borderBottomColor: borderAlpha }]}>
            {renderMessage()}
            {details && <Text style={[styles.details, { color: accentColor }]}>{details}</Text>}
          </View>
          
          {renderPremiumButtons()}
          
          {/* Buttons as Menu Items */}
          <View style={styles.buttonsContainer}>
            {buttons && buttons.map((button, index) => {
              const isDestructive = button.style === 'destructive';
              const isCancel = button.style === 'cancel';
              const buttonColor = isDestructive ? '#ff4444' : (isCancel ? cancelButtonColor : accentColor);

              return (
                <TouchableOpacity 
                  key={index} 
                  style={[
                    styles.menuButton,
                    { borderColor: buttonColor + '60' },
                    index === 0 && !isDestructive && !isCancel && { backgroundColor: buttonColor + '15' },
                  ]} 
                  onPress={button.onPress}
                  activeOpacity={0.6}
                >
                  <Text style={[styles.selectArrow, { color: buttonColor }]}>▶</Text>
                  <Text style={[styles.menuButtonText, { color: buttonColor }]}>
                    {button.text?.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          
          {/* Bottom hint */}
          <View style={[styles.bottomBar, { borderTopColor: borderAlpha, backgroundColor: bottomBarBg }]}>
            <Text style={[styles.hintText, { color: hintTextColor }]}>TAP OUTSIDE TO CLOSE</Text>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  alertBox: {
    width: IS_TABLET ? 480 : 340,
    maxWidth: '90%',
    borderRadius: 4,
    borderWidth: 2,
    overflow: 'hidden',
  },
  titleBar: {
    paddingVertical: IS_TABLET ? 14 : 12,
    paddingHorizontal: IS_TABLET ? 18 : 16,
    borderBottomWidth: 2,
  },
  title: {
    fontSize: IS_TABLET ? 16 : 14,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 2,
    textAlign: 'center',
  },
  contentArea: {
    paddingVertical: IS_TABLET ? 16 : 14,
    paddingHorizontal: IS_TABLET ? 18 : 16,
    borderBottomWidth: 1,
  },
  message: {
    fontSize: IS_TABLET ? 13 : 12,
    fontFamily: fonts.orbitronRegular,
    textAlign: 'center',
    lineHeight: IS_TABLET ? 22 : 20,
  },
  details: {
    fontSize: IS_TABLET ? 14 : 12,
    fontFamily: fonts.orbitronBold,
    textAlign: 'center',
    marginTop: IS_TABLET ? 12 : 10,
    letterSpacing: 1,
  },
  buttonsContainer: {
    paddingVertical: IS_TABLET ? 10 : 8,
    paddingHorizontal: IS_TABLET ? 12 : 10,
    gap: IS_TABLET ? 6 : 4,
  },
  menuButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: IS_TABLET ? 14 : 12,
    paddingHorizontal: IS_TABLET ? 18 : 16,
    borderRadius: 4,
    borderWidth: 1,
  },
  selectArrow: {
    fontSize: IS_TABLET ? 12 : 10,
    marginRight: IS_TABLET ? 10 : 8,
    opacity: 0.8,
    fontFamily: fonts.orbitronBold,
  },
  menuButtonText: {
    fontSize: IS_TABLET ? 14 : 12,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 1.5,
  },
  bottomBar: {
    paddingVertical: IS_TABLET ? 8 : 6,
    paddingHorizontal: IS_TABLET ? 12 : 10,
  },
  hintText: {
    fontSize: IS_TABLET ? 8 : 7,
    fontWeight: '600',
    fontFamily: fonts.orbitronBold,
    letterSpacing: 1,
    textAlign: 'center',
  },
  premiumButtonsContainer: {
    paddingVertical: IS_TABLET ? 12 : 10,
    paddingHorizontal: IS_TABLET ? 12 : 10,
    borderBottomWidth: 1,
  },
  ogBadge: {
    paddingVertical: IS_TABLET ? 6 : 5,
    paddingHorizontal: IS_TABLET ? 14 : 12,
    borderRadius: 4,
    alignSelf: 'center',
    marginBottom: IS_TABLET ? 12 : 10,
  },
  ogBadgeText: {
    fontSize: IS_TABLET ? 10 : 9,
    fontWeight: '900',
    fontFamily: fonts.orbitronBold,
    color: '#000',
    letterSpacing: 1,
  },
  premiumButtonsRow: {
    gap: IS_TABLET ? 10 : 8,
  },
});

export default CustomAlert;
