/**
 * Haptics utility using expo-haptics for proper iOS Taptic Engine support
 * 
 * ✅ iOS HAPTIC ENGINE:
 * - Uses expo-haptics which has native iOS Taptic Engine support
 * - Works on physical iOS devices (TestFlight & App Store)
 * - Note: Haptics do NOT work on iOS Simulator - only real devices!
 */
import * as ExpoHaptics from 'expo-haptics';

/**
 * Trigger impact feedback
 * @param {'light' | 'medium' | 'heavy'} style - Impact style
 */
export const impactAsync = async (style = 'light') => {
  try {
    // Map string style to expo-haptics ImpactFeedbackStyle
    // NOTE: Lowered intensity - 'medium' maps to Light, 'light' maps to Soft (selection)
    let impactStyle;
    const styleKey = typeof style === 'string' ? style.toLowerCase() : 'light';
    
    switch (styleKey) {
      case 'heavy':
        impactStyle = ExpoHaptics.ImpactFeedbackStyle.Medium; // Heavy -> Medium
        break;
      case 'medium':
        impactStyle = ExpoHaptics.ImpactFeedbackStyle.Light; // Medium -> Light
        break;
      case 'light':
      default:
        impactStyle = ExpoHaptics.ImpactFeedbackStyle.Light; // Light stays Light (softest impact)
        break;
    }
    
    await ExpoHaptics.impactAsync(impactStyle);
  } catch (error) {
    console.error('❌ HAPTICS impactAsync error:', error);
  }
};

/**
 * Trigger selection feedback (very light tap - softest option)
 */
export const selectionAsync = async () => {
  try {
    await ExpoHaptics.selectionAsync();
  } catch (error) {
    console.error('❌ HAPTICS selectionAsync error:', error);
  }
};

/**
 * Trigger notification feedback
 * @param {'success' | 'warning' | 'error'} type - Notification type
 */
export const notificationAsync = async (type = 'success') => {
  try {
    let notificationType;
    const typeKey = typeof type === 'string' ? type.toLowerCase() : 'success';
    
    switch (typeKey) {
      case 'warning':
        notificationType = ExpoHaptics.NotificationFeedbackType.Warning;
        break;
      case 'error':
        notificationType = ExpoHaptics.NotificationFeedbackType.Error;
        break;
      case 'success':
      default:
        notificationType = ExpoHaptics.NotificationFeedbackType.Success;
        break;
    }
    
    await ExpoHaptics.notificationAsync(notificationType);
  } catch (error) {
    console.error('❌ HAPTICS notificationAsync error:', error);
  }
};

// Constants to match expo-haptics API for easy migration
export const ImpactFeedbackStyle = {
  Light: 'light',
  Medium: 'medium',
  Heavy: 'heavy',
};

export const NotificationFeedbackType = {
  Success: 'success',
  Warning: 'warning',
  Error: 'error',
};

// Default export for drop-in replacement
export default {
  impactAsync,
  selectionAsync,
  notificationAsync,
  ImpactFeedbackStyle,
  NotificationFeedbackType,
};
