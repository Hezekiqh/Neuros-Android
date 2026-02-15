// components/Premium/PaywallScreen.js
// Custom Paywall Screen for Neuros App

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import { LEGAL_URLS } from '../../constants/legal';
import { FontAwesome5 } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
// Native IAP for in-app purchases
import { useNativeIAP } from '../../hooks/useNativeIAP';
import { getPurchaseErrorMessage } from '../../utils/nativeIAP';
import { useBackground } from '../BackgroundContext';
import { useUser } from '../UserContext';
import DynamicBackgroundWrapper from '../DynamicBackgroundWrapper';
import { fonts } from '../../utils/fonts';
import * as Haptics from '../../utils/haptics';

const PaywallScreen = ({ navigation, onClose, onPurchaseSuccess }) => {
  const {
    isPremium,
    isLoading,
    offerings,
    purchaseMonthly,
    purchaseLifetime,
    restore,
    getMonthlyPrice,
    getLifetimePrice,
    error,
  } = useNativeIAP();

  const { updatePremiumStatus } = useUser();
  const bgContext = useBackground();
  const accentColor = bgContext?.currentBackground?.accentColor || '#00d9ff';
  
  // Detect light themes (Pastel Dreams and Minimal White)
  const currentBackground = bgContext?.currentBackground;
  const isPastelTheme = currentBackground?.id === 'pastel';
  const isMinimalWhite = currentBackground?.id === 'minimalWhite';
  const isLightTheme = isPastelTheme || isMinimalWhite;

  const [purchaseLoading, setPurchaseLoading] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState('lifetime');
  
  // Typewriter effect state
  const [typedTitle, setTypedTitle] = useState('');
  const typewriterInterval = useRef(null);
  const fullTitle = "Support the Creation of the Game!";
  
  // Typewriter effect
  useEffect(() => {
    let i = 0;
    setTypedTitle('');
    
    typewriterInterval.current = setInterval(() => {
      if (i < fullTitle.length) {
        setTypedTitle(fullTitle.substring(0, i + 1));
        i++;
      } else {
        clearInterval(typewriterInterval.current);
      }
    }, 60);
    
    return () => {
      if (typewriterInterval.current) {
        clearInterval(typewriterInterval.current);
      }
    };
  }, []);

  // If already premium, show success
  useEffect(() => {
    if (isPremium && onPurchaseSuccess) {
      onPurchaseSuccess();
    }
  }, [isPremium]);

  const handlePurchase = async () => {
    setPurchaseLoading(true);
    try {
      const result = selectedPlan === 'monthly' 
        ? await purchaseMonthly() 
        : await purchaseLifetime();

      if (result.success) {
        // ✅ CRITICAL: Update premium status in database
        const premiumType = selectedPlan === 'lifetime' ? 'lifetime' : 'monthly';
        console.log('💎 [PaywallScreen] Purchase successful, updating database...');
        await updatePremiumStatus(true, premiumType);
        console.log('✅ [PaywallScreen] Database updated with premium status');
        
        Alert.alert(
          'Welcome to Premium!',
          'Thank you for upgrading! You now have access to all premium features.',
          [{ text: 'Awesome!', onPress: () => onClose?.() }]
        );
        
        // Call success callback if provided
        onPurchaseSuccess?.();
      } else if (result.cancelled) {
        // User cancelled, do nothing
      } else if (result.error) {
        // Alert.alert('Purchase Failed', result.error);
        console.log('Purchase failed silently:', result.error);
      }
    } catch (err) {
      console.error('❌ [PaywallScreen] Purchase error:', err);
      Alert.alert('Error', 'Something went wrong. Please try again.');
    } finally {
      setPurchaseLoading(false);
    }
  };

  const handleRestore = async () => {
    setPurchaseLoading(true);
    try {
      const result = await restore();
      if (result.success && result.isPremium) {
        // ✅ CRITICAL: Update premium status in database after restore
        console.log('💎 [PaywallScreen] Restore successful, updating database...');
        await updatePremiumStatus(true, 'restored');
        console.log('✅ [PaywallScreen] Database updated with restored premium status');
        
        Alert.alert(
          'Purchases Restored!',
          'Your premium subscription has been restored.',
          [{ text: 'Great!', onPress: () => onClose?.() }]
        );
        
        // Call success callback if provided
        onPurchaseSuccess?.();
      } else {
        Alert.alert(
          'No Purchases Found',
          'We couldn\'t find any previous purchases to restore.'
        );
      }
    } catch (err) {
      console.error('❌ [PaywallScreen] Restore error:', err);
      Alert.alert('Error', 'Failed to restore purchases. Please try again.');
    } finally {
      setPurchaseLoading(false);
    }
  };

  if (isLoading && !offerings) {
    return (
      <DynamicBackgroundWrapper>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={accentColor} />
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </DynamicBackgroundWrapper>
    );
  }

  return (
    <DynamicBackgroundWrapper>
      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
        {/* Close Button */}
        {onClose && (
          <TouchableOpacity style={styles.closeButton} onPress={onClose}>
            <FontAwesome5 name="times" size={24} color={isLightTheme ? '#000' : '#fff'} />
          </TouchableOpacity>
        )}

        {/* Typed Header */}
        <View style={styles.typedHeaderContainer}>
          <Text style={[styles.typedHeaderText, { color: isLightTheme ? '#000' : '#fff' }]}>
            {typedTitle}
            <Text style={styles.cursor}>|</Text>
          </Text>
        </View>

        {/* Early Adopter Badge */}
        <View style={[styles.earlyAdopterBadge, { backgroundColor: '#FFD700' }]}>
          <FontAwesome5 name="star" size={14} color="#000" style={{ marginRight: 6 }} />
          <Text style={styles.earlyAdopterText}>🚀 EARLY ADOPTER DISCOUNT - Prices will increase!</Text>
        </View>

        {/* Description - Matching Onboarding Style */}
        <View style={[styles.descriptionContainer, { backgroundColor: isLightTheme ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.4)' }]}>
          <Text style={[styles.premiumOffersList, { color: isLightTheme ? '#000' : '#fff', fontFamily: fonts.orbitronBold }]}>
            ▸  Unlimited Objectives and Routines{'\n'}
            ▸  Double XP per Routine and Objective{'\n'}
            ▸  3 Daily Redeals & 1 Daily Reshuffle{'\n'}
            ▸  Unlock Premium Backgrounds, Cards, and Stats{'\n'}
            ▸  Early Access to New Features (Trading, Community Hub, and more coming soon!)
          </Text>
        </View>

        {/* Plan Selection */}
        <View style={styles.plansContainer}>
          {/* Monthly Plan */}
          <TouchableOpacity
            style={[
              styles.planCard,
              selectedPlan === 'monthly' && styles.planCardSelected,
              { 
                borderColor: selectedPlan === 'monthly' ? accentColor : (isLightTheme ? '#ccc' : '#333'),
                backgroundColor: isLightTheme ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.4)',
              }
            ]}
            onPress={() => setSelectedPlan('monthly')}
          >
            <View style={styles.planHeader}>
              <Text style={[styles.planName, { color: selectedPlan === 'monthly' ? accentColor : (isLightTheme ? '#000' : '#fff') }]}>
                Monthly
              </Text>
              {selectedPlan === 'monthly' && (
                <FontAwesome5 name="check-circle" size={20} color={accentColor} />
              )}
            </View>
            <Text style={[styles.planPrice, { color: isLightTheme ? '#000' : '#fff' }]}>{getMonthlyPrice().replace('/month', '')}</Text>
            <Text style={[styles.planPeriod, { color: isLightTheme ? '#555' : '#888' }]}>per month</Text>
          </TouchableOpacity>

          {/* Lifetime Plan */}
          <TouchableOpacity
            style={[
              styles.planCard,
              styles.lifetimePlan,
              selectedPlan === 'lifetime' && styles.planCardSelected,
              { 
                borderColor: selectedPlan === 'lifetime' ? '#FFD700' : (isLightTheme ? '#ccc' : '#333'),
                backgroundColor: isLightTheme ? 'rgba(255,215,0,0.15)' : 'rgba(0,0,0,0.4)',
              }
            ]}
            onPress={() => setSelectedPlan('lifetime')}
          >
            <View style={styles.bestValueBadge}>
              <Text style={styles.bestValueText}>BEST VALUE</Text>
            </View>
            <View style={styles.planHeader}>
              <Text style={[styles.planName, { color: selectedPlan === 'lifetime' ? '#FFD700' : (isLightTheme ? '#000' : '#fff') }]}>
                Lifetime
              </Text>
              {selectedPlan === 'lifetime' && (
                <FontAwesome5 name="check-circle" size={20} color="#FFD700" />
              )}
            </View>
            <Text style={[styles.planPrice, { color: '#FFD700' }]}>{getLifetimePrice()}</Text>
            <Text style={[styles.planPeriod, { color: isLightTheme ? '#555' : '#888' }]}>one-time payment</Text>
          </TouchableOpacity>
        </View>

        {/* Purchase Button */}
        <TouchableOpacity
          style={[
            styles.purchaseButton,
            { backgroundColor: selectedPlan === 'lifetime' ? '#FFD700' : accentColor }
          ]}
          onPress={handlePurchase}
          disabled={purchaseLoading}
        >
          {purchaseLoading ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={[styles.purchaseButtonText, { color: isLightTheme ? '#fff' : '#000' }]}>
              {selectedPlan === 'lifetime' ? 'Get Lifetime Access' : 'Subscribe Now'}
            </Text>
          )}
        </TouchableOpacity>

        {/* Restore Purchases */}
        <TouchableOpacity style={styles.restoreButton} onPress={handleRestore}>
          <Text style={[styles.restoreText, { color: isLightTheme ? '#000' : accentColor }]}>Restore Purchases</Text>
        </TouchableOpacity>

        {/* Legal Text */}
        <Text style={[styles.legalText, { color: isLightTheme ? '#555' : '#666' }]}>
          {selectedPlan === 'monthly' 
            ? 'Subscription automatically renews unless auto-renew is turned off at least 24-hours before the end of the current period.'
            : 'One-time purchase. No recurring charges.'}
        </Text>
        <Text style={[styles.legalText, { color: isLightTheme ? '#555' : '#666' }]}>
          Payment will be charged to your Apple ID account at confirmation of purchase.
        </Text>

        {/* Legal Links - Required by App Store */}
        <View style={styles.legalLinksContainer}>
          <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.PRIVACY_POLICY)}>
            <Text style={[styles.legalLink, { color: isLightTheme ? '#000' : accentColor }]}>Privacy Policy</Text>
          </TouchableOpacity>
          <Text style={[styles.legalSeparator, { color: isLightTheme ? '#555' : '#666' }]}>|</Text>
          <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.TERMS_OF_USE)}>
            <Text style={[styles.legalLink, { color: isLightTheme ? '#000' : accentColor }]}>Terms of Use</Text>
          </TouchableOpacity>
          <Text style={[styles.legalSeparator, { color: isLightTheme ? '#555' : '#666' }]}>|</Text>
          <TouchableOpacity onPress={() => Linking.openURL(LEGAL_URLS.EULA)}>
            <Text style={[styles.legalLink, { color: isLightTheme ? '#000' : accentColor }]}>EULA</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </DynamicBackgroundWrapper>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    padding: 20,
    paddingTop: 100,
    paddingBottom: 40,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#fff',
    marginTop: 12,
    fontSize: 16,
  },
  closeButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    zIndex: 10,
    padding: 10,
  },
  typedHeaderContainer: {
    alignItems: 'center',
    marginBottom: 20,
    minHeight: 36,
  },
  typedHeaderText: {
    fontSize: 22,
    fontFamily: fonts.orbitronBold,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  cursor: {
    color: '#FFD700',
    fontWeight: '300',
  },
  earlyAdopterBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 20,
    marginBottom: 16,
    alignSelf: 'center',
  },
  earlyAdopterText: {
    color: '#000',
    fontSize: 12,
    fontFamily: fonts.orbitronBold,
    letterSpacing: 0.5,
  },
  benefitsContainer: {
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  benefitIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  benefitText: {
    flex: 1,
  },
  benefitTitle: {
    color: '#fff',
    fontSize: 14,
    fontFamily: fonts.orbitronBold,
  },
  benefitDesc: {
    color: '#888',
    fontSize: 12,
    marginTop: 2,
    fontFamily: fonts.orbitronBold,
  },
  plansContainer: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  planCard: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 16,
    padding: 16,
    borderWidth: 2,
    alignItems: 'center',
  },
  planCardSelected: {
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  lifetimePlan: {
    position: 'relative',
  },
  bestValueBadge: {
    position: 'absolute',
    top: -10,
    backgroundColor: '#FFD700',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  bestValueText: {
    color: '#000',
    fontSize: 10,
    fontFamily: fonts.orbitronBold,
  },
  planHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  planName: {
    fontSize: 16,
    fontFamily: fonts.orbitronBold,
  },
  planPrice: {
    fontSize: 28,
    fontFamily: fonts.orbitronBold,
    color: '#fff',
    marginTop: 8,
  },
  planPeriod: {
    color: '#888',
    fontSize: 12,
    marginTop: 4,
    fontFamily: fonts.orbitronBold,
  },
  purchaseButton: {
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  purchaseButtonText: {
    color: '#000',
    fontSize: 16,
    fontFamily: fonts.orbitronBold,
  },
  restoreButton: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  restoreText: {
    fontSize: 14,
    fontFamily: fonts.orbitronBold,
  },
  legalText: {
    color: '#666',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 14,
    fontFamily: fonts.orbitronBold,
  },
  legalLinksContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
    paddingBottom: 20,
  },
  legalLink: {
    fontSize: 12,
    fontFamily: fonts.orbitronBold,
    textDecorationLine: 'underline',
  },
  legalSeparator: {
    color: '#666',
    fontSize: 12,
    marginHorizontal: 12,
  },
  descriptionContainer: {
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 16,
    padding: 20,
    marginBottom: 24,
  },
  descriptionText: {
    color: '#fff',
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    marginBottom: 16,
    fontFamily: fonts.orbitronBold,
  },
  yellowHighlight: {
    color: '#FFD700',
    fontFamily: fonts.orbitronBold,
  },
  premiumOffersList: {
    color: '#fff',
    fontSize: 15,
    lineHeight: 28,
    textAlign: 'left',
    paddingLeft: 8,
    fontFamily: fonts.orbitronBold,
  },
});

export default PaywallScreen;
