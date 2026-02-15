// screens/Auth/WelcomeScreen.js
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Dimensions, Image } from 'react-native';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { supabase, getCardImageUrl } from '../../Superbase/supabaseClient';
import { useBackground } from '../../BackgroundContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = 120;
const CARD_HEIGHT = 168;
const CARD_SPACING = 15;

// Consistent color palette
const COLORS = {
  primary: '#00d9ff',      // Cyan accent
  secondary: '#ffffff',    // White text
  muted: 'rgba(255,255,255,0.6)', // Muted text
  cardBg: 'rgba(0,0,0,0.4)',
  cardBorder: 'rgba(0,217,255,0.3)',
  buttonBg: 'rgba(0,0,0,0.5)',
};

export default function WelcomeScreen({ navigation }) {
  const bgContext = useBackground();
  const currentBackground = bgContext?.currentBackground || { id: 'minimal', accentColor: '#00d9ff' };
  
  // Detect light themes for text color adjustments
  const isPastelTheme = currentBackground?.id === 'pastel';
  const isMinimalWhite = currentBackground?.id === 'minimalWhite';
  const isLightTheme = isPastelTheme || isMinimalWhite;
  
  // Dynamic colors based on theme
  const accentColor = currentBackground?.accentColor || '#00d9ff';
  const textColor = isLightTheme ? '#000000' : '#ffffff';
  const mutedTextColor = isLightTheme ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.6)';

  const scrollX = useRef(new Animated.Value(0)).current;
  const [cards, setCards] = useState([]);
  
  // Load cards from database
  useEffect(() => {
    const fetchCards = async () => {
      try {
        const { data, error } = await supabase
          .from('cards')
          .select('id, card_name, pixel_art_url')
          .limit(20);
        
        if (error) throw error;
        
        if (data && data.length > 0) {
          setCards(data.map(card => ({
            id: card.id,
            name: card.card_name,
            image_url: getCardImageUrl(card.pixel_art_url)
          })));
        }
      } catch (error) {
        console.log('Error fetching cards for carousel:', error);
      }
    };
    
    fetchCards();
  }, []);
  
  // Auto-scroll animation
  useEffect(() => {
    if (cards.length === 0) return;
    
    const totalWidth = cards.length * (CARD_WIDTH + CARD_SPACING);
    
    const animate = () => {
      scrollX.setValue(0);
      Animated.timing(scrollX, {
        toValue: -totalWidth,
        duration: 60000, // 60 seconds for full loop (slow rotation)
        useNativeDriver: true,
      }).start(() => animate());
    };
    
    animate();
    
    return () => scrollX.stopAnimation();
  }, [cards]);

  // Render a single card
  const renderCard = (card, index) => {
    return (
      <View 
        key={`${card.id}-${index}`} 
        style={[styles.card, { marginRight: CARD_SPACING }]}
      >
        {card.image_url ? (
          <Image 
            source={{ uri: card.image_url }} 
            style={styles.cardImage}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.cardPlaceholder}>
            <Text style={styles.cardPlaceholderText}>?</Text>
          </View>
        )}
      </View>
    );
  };

  // Double the cards for seamless looping
  const doubledCards = [...cards, ...cards];

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.container}>
        {/* Logo Section */}
        <View style={styles.logoContainer}>
          <Text style={[styles.logo, { color: textColor, textShadowColor: accentColor }]}>Neuros</Text>
          <Text style={[styles.tagline, { color: mutedTextColor }]}>A Routine Focus App & TCG</Text>
        </View>
        
        {/* Card Carousel */}
        <View style={styles.carouselContainer}>
          {cards.length > 0 && (
            <Animated.View 
              style={[
                styles.carouselTrack,
                {
                  transform: [{ translateX: scrollX }],
                }
              ]}
            >
              {doubledCards.map((card, index) => renderCard(card, index))}
            </Animated.View>
          )}
        </View>
        
        {/* Buttons */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity 
            style={[styles.primaryButton, { backgroundColor: accentColor }]}
            onPress={() => navigation.navigate('SignUp')}
          >
            <Text style={[styles.primaryButtonText, { color: isLightTheme ? '#fff' : '#000' }]}>CREATE ACCOUNT</Text>
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.secondaryButton}
            onPress={() => navigation.navigate('Login')}
          >
            <Text style={[styles.secondaryButtonText, { color: mutedTextColor }]}>ALREADY HAVE AN ACCOUNT?</Text>
          </TouchableOpacity>
        </View>
      </View>
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingTop: 80,
    paddingBottom: 50,
  },
  
  // Logo Section
  logoContainer: {
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  logo: {
    fontSize: 64,
    fontFamily: 'Orbitron_700Bold',
    color: COLORS.secondary,
    textShadowColor: COLORS.primary,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 14,
    fontFamily: 'Orbitron_500Medium',
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 8,
    letterSpacing: 1,
  },
  
  // Card Carousel
  carouselContainer: {
    height: CARD_HEIGHT + 40,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  carouselTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
  },
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: COLORS.cardBg,
    borderWidth: 1,
    borderColor: COLORS.cardBorder,
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.cardBg,
  },
  cardPlaceholderText: {
    fontSize: 32,
    color: COLORS.muted,
    fontFamily: 'Orbitron_500Medium',
  },
  
  // Buttons
  buttonContainer: {
    width: '100%',
    paddingHorizontal: 20,
  },
  primaryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    marginBottom: 16,
  },
  primaryButtonText: {
    color: '#000000',
    fontSize: 16,
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  secondaryButton: {
    padding: 16,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: COLORS.muted,
    fontSize: 13,
    fontFamily: 'Orbitron_500Medium',
    letterSpacing: 0.5,
  },
});