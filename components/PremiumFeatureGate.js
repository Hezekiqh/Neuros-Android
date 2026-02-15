/**
 * PremiumFeatureGate.js
 * 
 * A reusable component that wraps features requiring premium.
 * Shows faded overlay with lock icon for free users.
 * Displays premium popup when tapped.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Animated, Alert } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
// Native IAP for in-app purchases
import { purchaseProduct, PRODUCT_IDS, fetchProducts as getProducts } from '../utils/nativeIAP';
import { useUser } from './UserContext';
import { fonts } from '../utils/fonts';

const PremiumFeatureGate = ({ 
  children,
  isPremium = false,
  featureName = 'This Feature',
  accentColor = '#00d9ff',
  buttonTextColor = '#000',
  onPremiumPurchased,
  style,
  // If true, completely blocks interaction. If false, just shows overlay
  blockInteraction = true,
  // For light theme text visibility
  isLightTheme = false,
}) => {
  const { updatePremiumStatus } = useUser();
  const [showPremiumPopup, setShowPremiumPopup] = useState(false);
  const [purchaseLoading, setPurchaseLoading] = useState(false);

  // If user is premium, just render children normally
  if (isPremium) {
    return <View style={style}>{children}</View>;
  }

  // Handle premium purchase
  const handlePremiumPurchase = (plan) => {
    const planName = plan === 'monthly' ? 'Monthly ($7.99/mo)' : 'Lifetime ($24.99)';
    
    Alert.alert(
      `🌟 Confirm ${plan === 'monthly' ? 'Subscription' : 'Purchase'}`,
      `You selected ${planName}.\n\nYou'll be taken to the App Store to complete your purchase.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Continue to App Store',
          onPress: async () => {
            try {
              setPurchaseLoading(true);
              
              const productId = plan === 'monthly' 
                ? PRODUCT_IDS.MONTHLY 
                : PRODUCT_IDS.LIFETIME;
              
              console.log('💎 [PremiumFeatureGate] Starting purchase for:', productId);
              const result = await purchaseProduct(productId);
              console.log('💎 [PremiumFeatureGate] Purchase result:', JSON.stringify(result));
              
              if (result.success) {
                // ✅ CRITICAL: Update premium status in database
                console.log('💎 [PremiumFeatureGate] Purchase successful, updating database...');
                await updatePremiumStatus(true, plan);
                
                setShowPremiumPopup(false);
                Alert.alert('🎉 Premium Activated!', 'You now have access to all premium features!');
                
                if (onPremiumPurchased) {
                  onPremiumPurchased(plan);
                }
              } else if (result.cancelled) {
                console.log('ℹ️ [PremiumFeatureGate] User cancelled purchase');
              }
            } catch (error) {
              console.error('Purchase error:', error);
            } finally {
              setPurchaseLoading(false);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.container, style]}>
      {/* Render children with fade overlay */}
      <View style={styles.contentWrapper}>
        {children}
        
        {/* Faded overlay */}
        <TouchableOpacity 
          style={styles.fadeOverlay}
          activeOpacity={0.9}
          onPress={() => setShowPremiumPopup(true)}
        >
          <View style={styles.lockContainer}>
            <FontAwesome5 name="lock" size={20} color="#fff" />
            <Text style={styles.premiumLabel}>PREMIUM</Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Premium Popup Modal */}
      <Modal
        visible={showPremiumPopup}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowPremiumPopup(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.popupContainer, { borderColor: accentColor }]}>
            {/* Close button */}
            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowPremiumPopup(false)}
            >
              <FontAwesome5 name="times" size={20} color="#fff" />
            </TouchableOpacity>
            
            {/* Header */}
            <View style={styles.popupHeader}>
              <FontAwesome5 name="crown" size={32} color={accentColor} />
              <Text style={[styles.popupTitle, { color: accentColor }]}>
                Unlock {featureName}
              </Text>
            </View>
            
            <Text style={styles.popupSubtitle}>
              Support the Creation of the Game!
            </Text>
            
            {/* Benefits list */}
            <View style={styles.benefitsList}>
              <View style={styles.benefitRow}>
                <FontAwesome5 name="infinity" size={14} color={accentColor} style={{ width: 20 }} />
                <Text style={styles.benefitText}>Unlimited Routines & Objectives</Text>
              </View>
              <View style={styles.benefitRow}>
                <FontAwesome5 name="bolt" size={14} color={accentColor} style={{ width: 20 }} />
                <Text style={styles.benefitText}>Double XP per Routine and Objective</Text>
              </View>
              <View style={styles.benefitRow}>
                <FontAwesome5 name="redo" size={14} color={accentColor} style={{ width: 20 }} />
                <Text style={styles.benefitText}>3 Daily Redeals & 1 Daily Reshuffle</Text>
              </View>
              <View style={styles.benefitRow}>
                <FontAwesome5 name="gem" size={14} color={accentColor} style={{ width: 20 }} />
                <Text style={styles.benefitText}>Unlock Premium Backgrounds, Cards, and Stats</Text>
              </View>
              <View style={styles.benefitRow}>
                <FontAwesome5 name="rocket" size={14} color={accentColor} style={{ width: 20 }} />
                <Text style={styles.benefitText}>Early Access to New Features</Text>
              </View>
            </View>
            
            {/* Pricing buttons */}
            <View style={styles.pricingRow}>
              {/* Monthly Plan */}
              <TouchableOpacity
                onPress={() => handlePremiumPurchase('monthly')}
                style={[styles.pricingCard, { 
                  borderColor: accentColor,
                  backgroundColor: isLightTheme ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.4)'
                }]}
                activeOpacity={0.85}
                disabled={purchaseLoading}
              >
                <FontAwesome5 name="calendar-alt" size={18} color={accentColor} />
                <Text style={[styles.planName, { color: accentColor }]}>MONTHLY</Text>
                <Text style={[styles.planPrice, { color: isLightTheme ? '#000' : '#fff' }]}>$7.99</Text>
                <Text style={[styles.planPeriod, { color: isLightTheme ? '#333' : '#888' }]}>per month</Text>
                <View style={[styles.buyButton, { backgroundColor: accentColor }]}>
                  <Text style={[styles.buyButtonText, { color: buttonTextColor }]}>
                    {purchaseLoading ? '...' : 'SUBSCRIBE'}
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Lifetime Plan */}
              <TouchableOpacity
                onPress={() => handlePremiumPurchase('lifetime')}
                style={[styles.pricingCard, styles.lifetimeCard, { 
                  borderColor: '#FFD700',
                  backgroundColor: isLightTheme ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.4)'
                }]}
                activeOpacity={0.85}
                disabled={purchaseLoading}
              >
                <View style={styles.bestValueBadge}>
                  <Text style={styles.bestValueText}>BEST VALUE</Text>
                </View>
                <FontAwesome5 name="infinity" size={18} color="#FFD700" />
                <Text style={[styles.planName, { color: '#FFD700' }]}>LIFETIME</Text>
                <Text style={[styles.planPrice, { color: isLightTheme ? '#000' : '#fff' }]}>$24.99</Text>
                <Text style={[styles.planPeriod, { color: isLightTheme ? '#333' : '#888' }]}>one-time</Text>
                <View style={[styles.buyButton, { backgroundColor: '#FFD700' }]}>
                  <Text style={[styles.buyButtonText, { color: '#000' }]}>
                    {purchaseLoading ? '...' : 'BUY NOW'}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
            
            <Text style={styles.paymentNote}>
              Payments processed securely via App Store / Google Play
            </Text>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  contentWrapper: {
    position: 'relative',
  },
  fadeOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
  },
  lockContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 215, 0, 0.5)',
  },
  premiumLabel: {
    color: '#FFD700',
    fontSize: 12,
    fontFamily: fonts.orbitronBold,
    marginLeft: 8,
    letterSpacing: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  popupContainer: {
    backgroundColor: '#1a1a1a',
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 360,
    borderWidth: 2,
  },
  closeButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    padding: 8,
    zIndex: 10,
  },
  popupHeader: {
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 8,
  },
  popupTitle: {
    fontSize: 22,
    fontFamily: fonts.orbitronBold,
    marginTop: 12,
    textAlign: 'center',
    letterSpacing: 1,
  },
  popupSubtitle: {
    color: '#aaa',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
    fontFamily: fonts.orbitronBold,
  },
  benefitsList: {
    marginBottom: 20,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
    paddingLeft: 8,
  },
  benefitText: {
    color: '#fff',
    fontSize: 14,
    marginLeft: 12,
    fontFamily: fonts.orbitronBold,
  },
  pricingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  pricingCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
  },
  lifetimeCard: {
    position: 'relative',
  },
  bestValueBadge: {
    position: 'absolute',
    top: -10,
    backgroundColor: '#FFD700',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  bestValueText: {
    color: '#000',
    fontSize: 9,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 0.5,
  },
  planName: {
    fontSize: 14,
    fontFamily: fonts.orbitronBold,
    marginTop: 8,
    letterSpacing: 1,
  },
  planPrice: {
    color: '#fff',
    fontSize: 22,
    fontFamily: fonts.orbitronBold,
    marginTop: 4,
  },
  planPeriod: {
    color: '#888',
    fontSize: 11,
    marginTop: 2,
  },
  buyButton: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    width: '100%',
    alignItems: 'center',
  },
  buyButtonText: {
    fontSize: 12,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 1,
  },
  paymentNote: {
    color: '#666',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 4,
  },
});

export default PremiumFeatureGate;
