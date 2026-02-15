import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Switch, TouchableOpacity, Alert, Linking } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useBackground, BACKGROUNDS } from '../BackgroundContext';
import DynamicBackgroundWrapper from '../DynamicBackgroundWrapper';
import { supabase } from '../Superbase/supabaseClient';
import { useUser } from '../UserContext';

export default function SettingsScreen() {
  const { profile, refreshUserData } = useUser();
  
  const { 
    currentBackground, 
    changeBackground, 
    isBackgroundUnlocked,
    allBackgrounds 
  } = useBackground();
  
  // Settings state
  const [settings, setSettings] = useState({
    darkMode: true,
  });

  const [expandedSection, setExpandedSection] = useState('theme');
  const [showSubscriptionDetails, setShowSubscriptionDetails] = useState(false);
  
  // Premium state from database
  const [isPremium, setIsPremium] = useState(false);
  const [premiumType, setPremiumType] = useState(null);
  const [loading, setLoading] = useState(false);

  // Check premium status on mount
  useEffect(() => {
    checkPremiumStatus();
  }, [profile?.id]);

  const checkPremiumStatus = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data, error } = await supabase
        .from('profiles')
        .select('is_premium, premium_type')
        .eq('id', user.id)
        .single();

      if (error) throw error;
      
      setIsPremium(data?.is_premium || false);
      setPremiumType(data?.premium_type || null);
    } catch (error) {
      console.error('Error checking premium status:', error);
    }
  };

  const toggleSetting = (key) => {
    setSettings(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const setSetting = (key, value) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const handleManageSubscription = () => {
    setShowSubscriptionDetails(!showSubscriptionDetails);
  };

  // PREMIUM PURCHASE HANDLER
  const handlePurchase = async (type) => {
    if (loading) return;
    
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        Alert.alert('Error', 'Please log in to purchase premium');
        return;
      }

      setLoading(true);

      // In production, this would integrate with App Store/Google Play
      // For now, we'll show a confirmation and activate
      Alert.alert(
        'Purchase Premium',
        `Ready to purchase ${type === 'monthly' ? 'Monthly Premium ($6.70/month)' : 'Lifetime Premium ($12.99 one-time)'}?`,
        [
          { 
            text: 'Cancel', 
            style: 'cancel',
            onPress: () => setLoading(false)
          },
          {
            text: 'Purchase',
            onPress: async () => {
              await activatePremium(type);
              setLoading(false);
            }
          }
        ],
        { cancelable: true, onDismiss: () => setLoading(false) }
      );
    } catch (error) {
      console.error('Purchase error:', error);
      Alert.alert('Error', 'Failed to process purchase. Please try again.');
      setLoading(false);
    }
  };

  // PREMIUM ACTIVATION LOGIC
  const activatePremium = async (type) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { error } = await supabase
        .from('profiles')
        .update({ 
          is_premium: true,
          premium_type: type,
          premium_activated_at: new Date().toISOString()
        })
        .eq('id', user.id);

      if (error) throw error;

      setIsPremium(true);
      setPremiumType(type);
      
      // Refresh UserContext to load new premium status
      await refreshUserData();
      console.log('âœ… UserContext refreshed with premium status');
      
      Alert.alert(
        'ðŸŽ‰ Premium Activated!',
        `You now have ${type === 'monthly' ? 'Monthly' : 'Lifetime'} premium!\n\nâœ¨ Benefits:\nâ€¢ 2x XP on all activities\nâ€¢ Better card drop rates\nâ€¢ Exclusive cards unlocked`,
        [{ text: 'Awesome!' }]
      );
      
      setShowSubscriptionDetails(false);
    } catch (error) {
      console.error('Activation error:', error);
      Alert.alert('Error', 'Failed to activate premium');
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'âš ï¸ Delete Account',
      'This will permanently delete your account and ALL data including:\n\nâ€¢ All progress and XP\nâ€¢ Card collection\nâ€¢ Activity logs\nâ€¢ Achievements\n\nThis action CANNOT be undone.',
      [
        { 
          text: 'Cancel', 
          style: 'cancel' 
        },
        { 
          text: 'Delete Forever', 
          style: 'destructive',
          onPress: () => confirmDeleteAccount()
        }
      ]
    );
  };

  const confirmDeleteAccount = () => {
    Alert.alert(
      'âš ï¸ Final Warning',
      'Are you absolutely sure? Type "DELETE" to confirm.',
      [
        { 
          text: 'Cancel', 
          style: 'cancel' 
        },
        { 
          text: 'I\'m Sure - Delete Everything', 
          style: 'destructive',
          onPress: async () => {
            try {
              const { data: { user } } = await supabase.auth.getUser();
              
              if (!user) {
                Alert.alert('Error', 'No user found');
                return;
              }

              const { error: deleteError } = await supabase
                .from('profiles')
                .delete()
                .eq('id', user.id);

              if (deleteError) {
                console.error('Error deleting profile:', deleteError);
                Alert.alert('Error', 'Failed to delete account data');
                return;
              }

              await supabase.auth.signOut();
              
              Alert.alert(
                'Account Deleted',
                'Your account has been permanently deleted.',
                [{ text: 'OK' }]
              );

            } catch (error) {
              console.error('Error deleting account:', error);
              Alert.alert('Error', 'Failed to delete account. Please try again.');
            }
          }
        }
      ]
    );
  };

  const sections = [
    {
      id: 'theme',
      title: 'ðŸŽ¨ THEME & BACKGROUND',
      settings: [
        { 
          key: 'background', 
          label: 'Background Theme', 
          type: 'background-selector'
        },
      ]
    },
    {
      id: 'notifications',
      title: 'ðŸ”” NOTIFICATIONS',
      comingSoon: true
    },
    {
      id: 'achievements',
      title: 'ðŸ† ACHIEVEMENTS',
      comingSoon: true
    }
  ];

  const renderSetting = (setting) => {
    switch (setting.type) {
      case 'background-selector':
        return (
          <View style={styles.bgSelectorContainer}>
            <Text style={[styles.settingLabel, { color: currentBackground.accentColor, marginBottom: 16 }]}>
              {setting.label}
            </Text>
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false} 
              style={styles.bgScrollView}
              contentContainerStyle={styles.bgScrollViewContent}
            >
              {Object.keys(allBackgrounds).map((bgKey) => {
                const bg = allBackgrounds[bgKey];
                const isUnlocked = isBackgroundUnlocked(bgKey);
                const isSelected = currentBackground.id === bgKey;
                
                return (
                  <TouchableOpacity
                    key={bgKey}
                    onPress={() => isUnlocked && changeBackground(bgKey)}
                    style={[
                      styles.bgThumb,
                      isSelected && styles.bgThumbSelected,
                      !isUnlocked && styles.bgThumbLocked
                    ]}
                    disabled={!isUnlocked}
                    activeOpacity={0.8}
                  >
                    <LinearGradient
                      colors={bg.colors}
                      style={styles.bgThumbGradient}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                    >
                      {!isUnlocked && (
                        <View style={styles.lockedOverlay}>
                          <Text style={styles.bgLockedBadge}>ðŸ”’</Text>
                        </View>
                      )}
                    </LinearGradient>
                    
                    <View style={styles.bgThumbNameContainer}>
                      <Text 
                        style={[styles.bgThumbName]} 
                        numberOfLines={2}
                        adjustsFontSizeToFit
                      >
                        {bg.name}
                      </Text>
                    </View>
                    
                    {isSelected && (
                      <View style={styles.selectedBadgeContainer}>
                        <Text style={styles.bgSelectedBadge}>âœ“</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        );
      default:
        return null;
    }
  };

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.container}>
        <ScrollView 
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Header */}
          <View style={styles.header}>
            <Text style={[styles.title, { color: currentBackground.accentColor }]}>
              âš™ï¸ SETTINGS
            </Text>
          </View>

          {/* Settings Sections */}
          {sections.map(section => (
            <View key={section.id} style={styles.section}>
              <TouchableOpacity
                onPress={() => !section.comingSoon && setExpandedSection(
                  expandedSection === section.id ? null : section.id
                )}
                style={[
                  styles.sectionHeader,
                  { borderColor: currentBackground.accentColor + '33' }
                ]}
                activeOpacity={0.7}
              >
                <Text style={[styles.sectionTitle, { color: currentBackground.accentColor }]}>
                  {section.title}
                </Text>
                {section.comingSoon && (
                  <View style={[styles.comingSoonBadge, { backgroundColor: currentBackground.accentColor + '33' }]}>
                    <Text style={[styles.comingSoonText, { color: currentBackground.accentColor }]}>
                      SOON
                    </Text>
                  </View>
                )}
                {!section.comingSoon && (
                  <Text style={[styles.expandIcon, { color: currentBackground.accentColor }]}>
                    {expandedSection === section.id ? 'â–¼' : 'â–¶'}
                  </Text>
                )}
              </TouchableOpacity>

              {expandedSection === section.id && section.settings && (
                <View style={styles.sectionContent}>
                  {section.settings.map(setting => (
                    <View key={setting.key}>
                      {renderSetting(setting)}
                    </View>
                  ))}
                </View>
              )}
            </View>
          ))}

          {/* Premium/Subscription Section */}
          <View style={styles.section}>
            <TouchableOpacity
              onPress={handleManageSubscription}
              style={[
                styles.subscriptionButton,
                { 
                  backgroundColor: isPremium 
                    ? 'rgba(255,215,0,0.2)' 
                    : currentBackground.accentColor + '33',
                  borderColor: isPremium ? '#FFD700' : currentBackground.accentColor
                }
              ]}
              activeOpacity={0.7}
            >
              <Text style={[
                styles.subscriptionButtonText,
                { color: isPremium ? '#FFD700' : currentBackground.accentColor }
              ]}>
                {isPremium ? 'âœ¨ PREMIUM ACTIVE' : 'âš¡ UPGRADE TO PREMIUM'}
              </Text>
            </TouchableOpacity>

            {showSubscriptionDetails && (
              <View style={styles.subscriptionDetails}>
                {isPremium ? (
                  // Already Premium
                  <View style={[styles.alreadyPremiumCard, { borderColor: '#FFD700' }]}>
                    <Text style={[styles.alreadyPremiumText, { color: '#FFD700' }]}>
                      ðŸŽ‰ You have {premiumType === 'monthly' ? 'Monthly' : 'Lifetime'} Premium!
                    </Text>
                  </View>
                ) : (
                  // Not Premium - Show Benefits & Pricing
                  <>
                    {/* Benefits */}
                    <View style={styles.benefitsContainer}>
                      <Text style={[styles.benefitsTitle, { color: currentBackground.accentColor }]}>
                        âœ¨ PREMIUM BENEFITS
                      </Text>
                      
                      <View style={styles.benefitRow}>
                        <Text style={styles.benefitIcon}>âš¡</Text>
                        <Text style={styles.benefitTextWhite}>
                          2x XP on all activities
                        </Text>
                      </View>
                      
                      <View style={styles.benefitRow}>
                        <Text style={styles.benefitIcon}>ðŸŽ´</Text>
                        <Text style={styles.benefitTextWhite}>
                          Better card drop rates
                        </Text>
                      </View>
                      
                      <View style={styles.benefitRow}>
                        <Text style={styles.benefitIcon}>ðŸŒŸ</Text>
                        <Text style={styles.benefitTextWhite}>
                          Access to exclusive cards
                        </Text>
                      </View>
                      
                      <View style={styles.benefitRow}>
                        <Text style={styles.benefitIcon}>ðŸŽ¨</Text>
                        <Text style={styles.benefitTextWhite}>
                          Unlock premium backgrounds
                        </Text>
                      </View>
                    </View>

                    {/* Drop Rates Comparison */}
                    <View style={styles.dropRatesSection}>
                      <Text style={[styles.benefitsTitle, { color: currentBackground.accentColor }]}>
                        ðŸ“Š CARD DROP RATES
                      </Text>
                      
                      <View style={styles.dropRatesContainer}>
                        <View style={styles.tierColumn}>
                          <Text style={[styles.tierLabel, { color: '#888' }]}>FREE</Text>
                          <View style={styles.rateRow}>
                            <Text style={styles.rarityText}>Common</Text>
                            <Text style={[styles.rateText, { color: '#888' }]}>60%</Text>
                          </View>
                          <View style={styles.rateRow}>
                            <Text style={styles.rarityText}>Uncommon</Text>
                            <Text style={[styles.rateText, { color: '#4CAF50' }]}>25%</Text>
                          </View>
                          <View style={styles.rateRow}>
                            <Text style={styles.rarityText}>Rare</Text>
                            <Text style={[styles.rateText, { color: '#2196F3' }]}>10%</Text>
                          </View>
                          <View style={styles.rateRow}>
                            <Text style={styles.rarityText}>Epic</Text>
                            <Text style={[styles.rateText, { color: '#9C27B0' }]}>4%</Text>
                          </View>
                          <View style={styles.rateRow}>
                            <Text style={styles.rarityText}>Legendary</Text>
                            <Text style={[styles.rateText, { color: '#FF9800' }]}>1%</Text>
                          </View>
                        </View>

                        <View style={styles.tierColumn}>
                          <Text style={[styles.tierLabel, { color: '#FFD700' }]}>PREMIUM</Text>
                          <View style={styles.rateRow}>
                            <Text style={styles.rarityText}>Common</Text>
                            <Text style={[styles.rateText, { color: '#888' }]}>45%</Text>
                          </View>
                          <View style={styles.rateRow}>
                            <Text style={styles.rarityText}>Uncommon</Text>
                            <Text style={[styles.rateText, { color: '#4CAF50' }]}>30%</Text>
                          </View>
                          <View style={styles.rateRow}>
                            <Text style={styles.rarityText}>Rare</Text>
                            <Text style={[styles.rateText, { color: '#2196F3' }]}>15%</Text>
                          </View>
                          <View style={styles.rateRow}>
                            <Text style={styles.rarityText}>Epic</Text>
                            <Text style={[styles.rateText, { color: '#9C27B0' }]}>7%</Text>
                          </View>
                          <View style={styles.rateRow}>
                            <Text style={styles.rarityText}>Legendary</Text>
                            <Text style={[styles.rateText, { color: '#FF9800' }]}>3%</Text>
                          </View>
                        </View>
                      </View>
                    </View>

                    {/* XP Bonus Card */}
                    <LinearGradient
                      colors={['rgba(255,215,0,0.2)', 'rgba(255,140,0,0.2)']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.xpBonusCard}
                    >
                      <Text style={[styles.xpBonusText, { color: '#FFD700' }]}>
                        âš¡ DOUBLE XP ON EVERYTHING âš¡
                      </Text>
                    </LinearGradient>

                    {/* Pricing */}
                    <View style={styles.pricingSection}>
                      {/* Monthly Plan */}
                      <TouchableOpacity
                        onPress={() => handlePurchase('monthly')}
                        style={[
                          styles.pricingCard,
                          { borderColor: currentBackground.accentColor }
                        ]}
                        activeOpacity={0.8}
                        disabled={loading}
                      >
                        <Text style={[styles.planName, { color: currentBackground.accentColor }]}>
                          MONTHLY
                        </Text>
                        <Text style={[styles.price, { color: currentBackground.accentColor }]}>
                          $6.70
                        </Text>
                        <Text style={[styles.pricePeriod, { color: currentBackground.textColor + 'AA' }]}>
                          per month
                        </Text>
                        <Text style={[styles.planDesc, { color: currentBackground.textColor + '88' }]}>
                          Cancel anytime
                        </Text>
                      </TouchableOpacity>

                      {/* Lifetime Plan */}
                      <TouchableOpacity
                        onPress={() => handlePurchase('lifetime')}
                        style={[
                          styles.pricingCard,
                          styles.lifetimeCard,
                          { borderColor: '#FFD700' }
                        ]}
                        activeOpacity={0.8}
                        disabled={loading}
                      >
                        <View style={styles.bestValueBadge}>
                          <Text style={styles.bestValueText}>BEST VALUE</Text>
                        </View>
                        <Text style={[styles.planName, { color: '#FFD700' }]}>
                          LIFETIME
                        </Text>
                        <Text style={[styles.price, { color: '#FFD700' }]}>
                          $12.99
                        </Text>
                        <Text style={[styles.pricePeriod, { color: currentBackground.textColor + 'AA' }]}>
                          one-time payment
                        </Text>
                        <Text style={[styles.planDesc, { color: currentBackground.textColor + '88' }]}>
                          Pay once, premium forever
                        </Text>
                      </TouchableOpacity>

                      <Text style={[styles.paymentNote, { color: currentBackground.textColor + '66' }]}>
                        Payments processed securely through App Store/Google Play
                      </Text>
                    </View>
                  </>
                )}
              </View>
            )}
          </View>

          {/* Account Section */}
          <View style={styles.section}>
            <TouchableOpacity
              onPress={async () => {
                await supabase.auth.signOut();
              }}
              style={[
                styles.accountButton,
                { 
                  backgroundColor: currentBackground.accentColor + '22',
                  borderWidth: 1,
                  borderColor: currentBackground.accentColor
                }
              ]}
              activeOpacity={0.7}
            >
              <Text style={[styles.accountButtonText, { color: currentBackground.accentColor }]}>
                ðŸšª SIGN OUT
              </Text>
            </TouchableOpacity>
          </View>

          {/* Danger Zone */}
          <View style={styles.dangerSection}>
            <Text style={styles.dangerTitle}>âš ï¸ DANGER ZONE</Text>
            <Text style={styles.dangerWarning}>
              Actions here cannot be undone
            </Text>
            
            <TouchableOpacity
              onPress={handleDeleteAccount}
              style={[styles.dangerButton, styles.deleteButton]}
              activeOpacity={0.7}
            >
              <Text style={styles.deleteButtonText}>
                ðŸ—‘ï¸ DELETE ACCOUNT
              </Text>
            </TouchableOpacity>
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <Text style={[styles.footerText, { color: currentBackground.textColor + '66' }]}>
              Phoenix â€¢ +1 The Win Tracker
            </Text>
            <Text style={[styles.footerText, { color: currentBackground.textColor + '44' }]}>
              v1.0.0
            </Text>
          </View>
        </ScrollView>
      </View>
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 60,
    paddingHorizontal: 16,
    paddingBottom: 100,
  },
  header: {
    marginBottom: 24,
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 2,
  },
  section: {
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderWidth: 2,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 1,
    flex: 1,
  },
  expandIcon: {
    fontSize: 12,
    fontWeight: '700',
  },
  comingSoonBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    marginLeft: 8,
  },
  comingSoonText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },
  sectionContent: {
    marginTop: 8,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 12,
    paddingHorizontal: 16,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  settingLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  subscriptionButton: {
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    marginBottom: 8,
  },
  subscriptionButtonText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
  },
  subscriptionDetails: {
    marginTop: 12,
    marginBottom: 8,
  },
  benefitsContainer: {
    backgroundColor: 'rgba(0,50,100,0.3)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  benefitsTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 12,
    letterSpacing: 1,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  benefitIcon: {
    fontSize: 18,
    marginRight: 10,
  },
  benefitText: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
    color: '#ffffff',
  },
  benefitTextWhite: {
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
    color: 'rgba(255,255,255,1)',
  },
  dropRatesSection: {
    backgroundColor: 'rgba(0,50,100,0.3)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  dropRatesContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    marginBottom: 12,
  },
  tierColumn: {
    flex: 1,
    marginHorizontal: 4,
  },
  tierLabel: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  rateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 4,
    padding: 6,
    marginBottom: 4,
  },
  rarityText: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.7)',
  },
  rateText: {
    fontSize: 11,
    fontWeight: '700',
  },
  xpBonusCard: {
    borderRadius: 6,
    padding: 10,
    alignItems: 'center',
    marginBottom: 12,
  },
  xpBonusText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  pricingSection: {
    backgroundColor: 'rgba(0,50,100,0.3)',
    borderRadius: 8,
    padding: 12,
  },
  pricingCard: {
    backgroundColor: 'rgba(0,100,200,0.1)',
    borderRadius: 8,
    padding: 12,
    marginBottom: 8,
    borderWidth: 2,
    position: 'relative',
  },
  lifetimeCard: {
    backgroundColor: 'rgba(255,215,0,0.05)',
  },
  bestValueBadge: {
    position: 'absolute',
    top: -6,
    right: 8,
    backgroundColor: '#FFD700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  bestValueText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#000',
    letterSpacing: 0.5,
  },
  planName: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 4,
  },
  price: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 4,
  },
  pricePeriod: {
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 8,
  },
  planDesc: {
    fontSize: 10,
  },
  paymentNote: {
    fontSize: 9,
    textAlign: 'center',
    marginTop: 8,
    letterSpacing: 0.3,
  },
  alreadyPremiumCard: {
    borderRadius: 8,
    padding: 16,
    marginBottom: 8,
    borderWidth: 2,
    alignItems: 'center',
    backgroundColor: 'rgba(255,215,0,0.1)',
  },
  alreadyPremiumText: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  accountButton: {
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 8,
  },
  accountButtonText: {
    fontWeight: '700',
    fontSize: 12,
  },
  dangerSection: {
    backgroundColor: 'rgba(255,71,87,0.1)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 2,
  },
  dangerTitle: {
    color: '#ff4757',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  dangerWarning: {
    color: '#ff4757',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 16,
    opacity: 0.8,
  },
  dangerButton: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255,71,87,0.2)',
    borderWidth: 1,
    borderColor: '#ff4757',
    alignItems: 'center',
    marginBottom: 8,
  },
  deleteButton: {
    backgroundColor: 'rgba(255,0,0,0.3)',
    borderColor: '#ff0000',
    marginBottom: 0,
  },
  deleteButtonText: {
    color: '#ff0000',
    fontWeight: '700',
    fontSize: 12,
  },
  footer: {
    alignItems: 'center',
    marginTop: 20,
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  footerText: {
    fontSize: 11,
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  // Background selector styles
  bgSelectorContainer: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  bgScrollView: {
    flexDirection: 'row',
  },
  bgScrollViewContent: {
    paddingRight: 16,
  },
  bgThumb: {
    width: 140,
    height: 160,
    marginRight: 12,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.2)',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  bgThumbSelected: {
    borderColor: '#00ff88',
    borderWidth: 3,
    shadowColor: '#00ff88',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 8,
  },
  bgThumbLocked: {
    opacity: 0.5,
  },
  bgThumbGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lockedOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  bgThumbNameContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  bgThumbName: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    color: '#fff',
  },
  selectedBadgeContainer: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#00ff88',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#00ff88',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
    elevation: 4,
  },
  bgSelectedBadge: {
    color: '#000',
    fontSize: 16,
    fontWeight: '700',
  },
  bgLockedBadge: {
    fontSize: 32,
  },
});