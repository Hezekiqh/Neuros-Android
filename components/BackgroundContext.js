import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const BACKGROUNDS = {
  minimal: {
    id: 'minimal',
    name: 'Minimal Dark',
    colors: ['#0a0a0a', '#1a1a1a', '#0a0a0a', '#000'],
    accentColor: '#ffffff',
    particleColor: '#ffffff',
    gridColor: 'rgba(255,255,255,0.02)',
    cornerColor: 'rgba(255,255,255,0.1)',
    premium: false,
    hideParticles: true,
    hideGrid: true,
    theme: {
      // Card Styling
      cardBg: 'rgba(26, 26, 26, 0.85)',
      cardBorder: 'rgba(255, 255, 255, 0.15)',
      cardShadow: '#ffffff',
      cardRadius: 16,
      
      // Text Colors
      textPrimary: '#ffffff',
      textSecondary: '#a0a0a0',
      textAccent: '#ffffff',
      
      // Button/Interactive
      buttonBg: 'rgba(255, 255, 255, 0.2)',
      buttonText: '#ffffff',
      buttonShadow: '#ffffff',
      
      // Tab Bar
      tabBarBg: 'rgba(0, 0, 0, 0.95)',
      tabActiveColor: '#ffffff',
      tabInactiveColor: '#666666',
      
      // Calendar
      calendarSelectedBg: '#ffffff',
      calendarTodayBorder: '#ffffff',
      calendarTextColor: '#ffffff',
      
      // HeaderBlock
      headerBg: 'rgba(26, 26, 26, 0.9)',
      headerBorder: 'rgba(255, 255, 255, 0.2)',
      headerTextColor: '#ffffff',
    }
  },
  minimalWhite: {
    id: 'minimalWhite',
    name: 'Minimal White',
    colors: ['#ffffff', '#f5f5f5', '#ffffff', '#fafafa'],
    accentColor: '#000000',
    particleColor: '#000000',
    gridColor: 'rgba(0,0,0,0.02)',
    cornerColor: 'rgba(0,0,0,0.1)',
    premium: false,
    hideParticles: true,
    hideGrid: true,
    theme: {
      // Card Styling
      cardBg: 'rgba(255, 255, 255, 0.95)',
      cardBorder: 'rgba(0, 0, 0, 0.15)',
      cardShadow: '#000000',
      cardRadius: 16,
      
      // Text Colors
      textPrimary: '#000000',
      textSecondary: '#666666',
      textAccent: '#000000',
      
      // Button/Interactive
      buttonBg: 'rgba(0, 0, 0, 0.1)',
      buttonText: '#000000',
      buttonShadow: '#000000',
      
      // Tab Bar
      tabBarBg: 'rgba(255, 255, 255, 0.95)',
      tabActiveColor: '#000000',
      tabInactiveColor: '#999999',
      
      // Calendar
      calendarSelectedBg: '#000000',
      calendarTodayBorder: '#000000',
      calendarTextColor: '#000000',
      
      // HeaderBlock
      headerBg: 'rgba(255, 255, 255, 0.95)',
      headerBorder: 'rgba(0, 0, 0, 0.15)',
      headerTextColor: '#000000',
    }
  },
  videoNebula: {
    id: 'videoNebula',
    name: 'Nebula Dreams',
    type: 'video',
    videoUrl: 'https://your-supabase-url.supabase.co/storage/v1/object/public/backgrounds/nebula.mp4',
    accentColor: '#9d4edd',
    premium: false,
    hideParticles: true,
    hideGrid: true,
    theme: {
      cardBg: 'rgba(157, 78, 221, 0.15)',
      cardBorder: 'rgba(157, 78, 221, 0.4)',
      cardShadow: '#9d4edd',
      cardRadius: 20,
      
      textPrimary: '#ffffff',
      textSecondary: '#d4a5ff',
      textAccent: '#9d4edd',
      
      buttonBg: '#9d4edd',
      buttonText: '#ffffff',
      buttonShadow: '#9d4edd',
      
      tabBarBg: 'rgba(0, 0, 0, 0.9)',
      tabActiveColor: '#9d4edd',
      tabInactiveColor: '#8b6fa8',
      
      calendarSelectedBg: '#9d4edd',
      calendarTodayBorder: '#9d4edd',
      calendarTextColor: '#ffffff',
      
      headerBg: 'rgba(157, 78, 221, 0.2)',
      headerBorder: 'rgba(157, 78, 221, 0.4)',
      headerTextColor: '#ffffff',
    }
  },
  pixel: {
    id: 'pixel',
    name: 'Pixel Dreams',
    colors: ['#000000', '#000000', '#000000', '#000000'],
    accentColor: '#ffffff',
    particleColor: '#ffffff',
    gridColor: 'rgba(255,255,255,0.05)',
    cornerColor: 'rgba(255,255,255,0.2)',
    premium: false,
    theme: {
      cardBg: 'rgba(0, 0, 0, 0.9)',
      cardBorder: 'rgba(255, 255, 255, 0.5)',
      cardShadow: '#ffffff',
      cardRadius: 8,
      
      textPrimary: '#ffffff',
      textSecondary: '#ffffff',
      textAccent: '#ffffff',
      
      buttonBg: 'rgba(255, 255, 255, 0.2)',
      buttonText: '#ffffff',
      buttonShadow: '#ffffff',
      
      tabBarBg: 'rgba(0, 0, 0, 0.95)',
      tabActiveColor: '#ffffff',
      tabInactiveColor: '#666666',
      
      calendarSelectedBg: '#ffffff',
      calendarTodayBorder: '#ffffff',
      calendarTextColor: '#ffffff',
      
      headerBg: 'rgba(0, 0, 0, 0.95)',
      headerBorder: 'rgba(255, 255, 255, 0.5)',
      headerTextColor: '#ffffff',
    }
  },
  space: {
    id: 'space',
    name: 'Deep Space',
    colors: ['#0d0221', '#0f0e17', '#1a1423', '#0d0221'],
    accentColor: '#9d4edd',
    particleColor: '#ffffff',
    gridColor: 'rgba(157,78,221,0.05)',
    cornerColor: 'rgba(157,78,221,0.15)',
    premium: false,
    theme: {
      cardBg: 'rgba(15, 14, 23, 0.85)',
      cardBorder: 'rgba(157, 78, 221, 0.3)',
      cardShadow: '#9d4edd',
      cardRadius: 16,
      
      textPrimary: '#ffffff',
      textSecondary: '#b8a5d1',
      textAccent: '#9d4edd',
      
      buttonBg: '#9d4edd',
      buttonText: '#ffffff',
      buttonShadow: '#9d4edd',
      
      tabBarBg: 'rgba(13, 2, 33, 0.95)',
      tabActiveColor: '#9d4edd',
      tabInactiveColor: '#6b4a8f',
      
      calendarSelectedBg: '#9d4edd',
      calendarTodayBorder: '#9d4edd',
      calendarTextColor: '#ffffff',
      
      headerBg: 'rgba(15, 14, 23, 0.9)',
      headerBorder: 'rgba(157, 78, 221, 0.3)',
      headerTextColor: '#ffffff',
    }
  },
  spacetime: {
    id: 'spacetime',
    name: 'Spacetime',
    colors: ['#000033', '#001a4d', '#003366', '#000033'],
    accentColor: '#00d9ff',
    particleColor: '#00d9ff',
    gridColor: 'rgba(0,217,255,0.05)',
    cornerColor: 'rgba(0,217,255,0.2)',
    premium: false,
    theme: {
      cardBg: 'rgba(0, 26, 77, 0.75)',
      cardBorder: 'rgba(0, 217, 255, 0.4)',
      cardShadow: '#00d9ff',
      cardRadius: 18,
      
      textPrimary: '#ffffff',
      textSecondary: '#80edff',
      textAccent: '#00d9ff',
      
      buttonBg: '#00d9ff',
      buttonText: '#000033',
      buttonShadow: '#00d9ff',
      
      tabBarBg: 'rgba(0, 0, 51, 0.95)',
      tabActiveColor: '#00d9ff',
      tabInactiveColor: '#006b99',
      
      calendarSelectedBg: '#00d9ff',
      calendarTodayBorder: '#00d9ff',
      calendarTextColor: '#ffffff',
      
      headerBg: 'rgba(0, 26, 77, 0.85)',
      headerBorder: 'rgba(0, 217, 255, 0.4)',
      headerTextColor: '#ffffff',
    }
  },
  pastel: {
    id: 'pastel',
    name: 'Pastel Dream',
    colors: ['#fff5f7', '#f0e5ff', '#e5f4ff', '#fff0f5'], // Ultra soft Instagram pastels
    accentColor: '#000000', // Black for readability
    particleColor: '#ffc2d4', // Blush pink
    gridColor: 'rgba(255, 182, 193, 0.05)', // Very subtle grid
    cornerColor: 'rgba(255, 182, 193, 0.15)', // Soft corners
    premium: false,
    hideParticles: false,
    hideGrid: true, // Clean Instagram look - no grid
    theme: {
      // Card Styling - Instagram-inspired SOLID cards (no transparency)
      cardBg: '#e0bfff', // Solid lavender/purple - 100% opaque
      cardBorder: 'rgba(200, 170, 230, 0.8)', // Slightly darker lavender border
      cardShadow: '#e0bfff', // Lavender glow
      cardRadius: 20, // Instagram-style rounded corners
      
      // Font Styling - Clean Instagram fonts
      fontFamily: 'System', // Use system default (SF Pro on iOS, Roboto on Android)
      fontFamilyBold: 'System', // System bold
      fontFamilyHeavy: 'System', // System heavy/black
      textTransform: 'none', // No uppercase for clean Instagram look
      letterSpacing: 0, // Tighter letter spacing
      
      // Text Colors - BLACK for better readability
      textPrimary: '#000000', // Black for main text
      textSecondary: '#333333', // Dark gray for secondary
      textAccent: '#000000', // Black for accents
      
      // Badge/Label colors - ALL BLACK
      badgeTextColor: '#000000', // Black badge text
      labelColor: '#000000', // Black labels
      dateColor: '#000000', // Black date text
      
      // Repeat dots styling
      repeatDotBorder: '#000000', // Dark border for repeat dots
      repeatDotBorderWidth: 2, // Border width
      
      // Button/Interactive - Instagram pink aesthetic
      buttonBg: '#ffc2d4', // Soft pink buttons
      buttonText: '#000000', // Black text on pink
      buttonShadow: '#ffb3c6', // Soft glow
      
      // Tab Bar - Clean white Instagram style with pink accents
      tabBarBg: 'rgba(255, 255, 255, 0.98)', // Bright white
      tabActiveColor: '#ff9ebb', // Active pink (rose pink)
      tabInactiveColor: '#c99aad', // Muted dusty rose
      
      // Calendar - Consistent with routine cards (lavender background)
      calendarSelectedBg: '#ffc2d4', // Pink selected date
      calendarTodayBorder: '#ff9ebb', // Today's border
      calendarTextColor: '#000000', // Black date text
      calendarBlockBg: '#e0bfff', // Same lavender as cards
      
      // HeaderBlock - Consistent with routine cards (lavender background)
      headerBg: '#e0bfff', // Same lavender as cards
      headerBorder: 'rgba(200, 170, 230, 0.8)', // Same border as cards
      headerTextColor: '#000000', // Black text
    }
  },
};

const BackgroundContext = createContext();

// Default theme for fallback
const DEFAULT_THEME = {
  cardBg: 'rgba(26, 26, 26, 0.85)',
  cardBorder: 'rgba(255, 255, 255, 0.15)',
  cardShadow: '#ffffff',
  cardRadius: 16,
  textPrimary: '#ffffff',
  textSecondary: '#a0a0a0',
  textAccent: '#ffffff',
  buttonBg: 'rgba(255, 255, 255, 0.2)',
  buttonText: '#ffffff',
  buttonShadow: '#ffffff',
  tabBarBg: 'rgba(0, 0, 0, 0.95)',
  tabActiveColor: '#ffffff',
  tabInactiveColor: '#666666',
  calendarSelectedBg: '#ffffff',
  calendarTodayBorder: '#ffffff',
  calendarTextColor: '#ffffff',
  headerBg: 'rgba(26, 26, 26, 0.9)',
  headerBorder: 'rgba(255, 255, 255, 0.2)',
  headerTextColor: '#ffffff',
};

export const BackgroundProvider = ({ children }) => {
  const [currentBackground, setCurrentBackground] = useState(BACKGROUNDS.minimal);
  const [unlockedBackgrounds, setUnlockedBackgrounds] = useState([
    'minimal', 'minimalWhite', 'pixel', 'space', 'spacetime', 'videoNebula', 'pastel'
  ]);
  const [isPremium, setIsPremium] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  // Load saved background on mount
  useEffect(() => {
    const loadSavedBackground = async () => {
      try {
        const savedBackgroundId = await AsyncStorage.getItem('selectedBackground');
        if (savedBackgroundId && BACKGROUNDS[savedBackgroundId]) {
          setCurrentBackground(BACKGROUNDS[savedBackgroundId]);
        }
      } catch (error) {
        console.error('Error loading saved background:', error);
      } finally {
        setIsLoading(false);
      }
    };
    
    loadSavedBackground();
  }, []);

  const changeBackground = (backgroundId) => {
    if (BACKGROUNDS[backgroundId]) {
      if (!unlockedBackgrounds.includes(backgroundId) && !isPremium) {
        return { success: false, message: 'Background is locked' };
      }
      setCurrentBackground(BACKGROUNDS[backgroundId]);
      
      // Save to AsyncStorage
      AsyncStorage.setItem('selectedBackground', backgroundId).catch(error => {
        console.error('Error saving background:', error);
      });
      
      return { success: true };
    }
    return { success: false, message: 'Background not found' };
  };

  const unlockBackground = (backgroundId) => {
    if (!unlockedBackgrounds.includes(backgroundId)) {
      const newUnlocked = [...unlockedBackgrounds, backgroundId];
      setUnlockedBackgrounds(newUnlocked);
      return true;
    }
    return false;
  };

  const isBackgroundUnlocked = (backgroundId) => {
    return isPremium || unlockedBackgrounds.includes(backgroundId);
  };

  const setPremiumStatus = (status) => {
    setIsPremium(status);
    if (status) {
      const allBackgrounds = Object.keys(BACKGROUNDS);
      setUnlockedBackgrounds(allBackgrounds);
    }
  };

  const value = {
    currentBackground,
    theme: currentBackground?.theme || DEFAULT_THEME,
    changeBackground,
    unlockBackground,
    setPremiumStatus,
    isBackgroundUnlocked,
    unlockedBackgrounds,
    isPremium,
    allBackgrounds: BACKGROUNDS,
  };

  return (
    <BackgroundContext.Provider value={value}>
      {children}
    </BackgroundContext.Provider>
  );
};

export const useBackground = () => {
  const context = useContext(BackgroundContext);
  if (!context) {
    console.error('🔴 useBackground called outside of BackgroundProvider!');
    console.error('🔴 Stack trace:', new Error().stack);
    throw new Error('useBackground must be used within a BackgroundProvider');
  }
  return context;
};

// Helper hook for theme-aware font styling
export const useThemeFont = () => {
  const { currentBackground } = useBackground();
  const isPastel = currentBackground?.id === 'pastel';
  
  if (isPastel) {
    return {
      fontFamily: undefined, // Use system default
      fontFamilyBold: undefined,
      fontFamilyHeavy: undefined,
      textTransform: 'none',
      letterSpacing: 0,
    };
  }
  
  // Default for all other themes
  return {
    fontFamily: 'Orbitron_700Bold',
    fontFamilyBold: 'Orbitron_700Bold',
    fontFamilyHeavy: 'Orbitron_900Black',
    textTransform: 'uppercase',
    letterSpacing: 1,
  };
};