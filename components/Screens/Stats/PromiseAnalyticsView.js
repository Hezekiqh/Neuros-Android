/**
 * PromiseAnalyticsView.js
 * 
 * Consolidated view for all promise/action analytics.
 * Mirrors EnhancedPromiseStatsCard to show promise completion stats and breakdown by location.
 */

import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, LayoutAnimation, Platform, UIManager } from 'react-native';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import EnhancedPromiseStatsCard from '../Attributes/components/EnhancedPromiseStatsCard';
import { useBackground } from '../../BackgroundContext';
import { fonts } from '../../../utils/fonts';
import * as Haptics from '../../../utils/haptics';

// Enable LayoutAnimation for Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const FONT = {
  TITLE: fonts.orbitronBold,
  REGULAR: fonts.orbitronRegular,
  BOLD: fonts.orbitronBold,
};

export default function PromiseAnalyticsView({ userId, neonColor }) {
  const { currentBackground } = useBackground();
  const [isExpanded, setIsExpanded] = useState(true);
  
  const accentColor = currentBackground?.accentColor || '#00d9ff';
  
  // Extract theme from currentBackground with fallback defaults
  const theme = currentBackground?.theme || {
    cardBg: 'rgba(0, 0, 0, 0.6)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    cardShadow: '#000',
    textPrimary: '#ffffff',
    textSecondary: '#888888',
  };

  // Reset expanded state when navigating away from the screen
  useFocusEffect(
    useCallback(() => {
      return () => {
        // When screen loses focus, reset to expanded (default open state)
        setIsExpanded(true);
      };
    }, [])
  );

  // Toggle section with animation
  const toggleExpanded = () => {
    Haptics.selectionAsync();
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setIsExpanded(!isExpanded);
  };

  return (
    <View style={[styles.container, { 
      backgroundColor: theme.cardBg,
      borderColor: accentColor,
      borderWidth: 1,
      borderRadius: 12,
    }]}>
      <TouchableOpacity 
        onPress={toggleExpanded} 
        style={styles.collapsibleHeader}
        activeOpacity={0.7}
      >
        <View style={styles.titleRow}>
          <FontAwesome5 name="chart-bar" size={14} color={accentColor} style={{ marginRight: 8 }} />
          <Text style={[styles.title, { color: accentColor }]}>
            PROMISE ANALYTICS
          </Text>
        </View>
        <Ionicons 
          name={isExpanded ? "chevron-up" : "chevron-down"} 
          size={20} 
          color={accentColor} 
        />
      </TouchableOpacity>

      {isExpanded && (
        <View style={styles.content}>
          <EnhancedPromiseStatsCard
            userId={userId}
            currentBackground={currentBackground}
            showAllPromises={true}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    marginBottom: 16,
  },
  collapsibleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    fontSize: 14,
    fontFamily: FONT.BOLD,
    letterSpacing: 1,
  },
  content: {
    marginTop: 16,
  },
});
