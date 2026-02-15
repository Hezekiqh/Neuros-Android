// GameCalendar.js - Quest Timeline Style Calendar
import React, { useRef, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { useBackground } from '../../../BackgroundContext';
import * as Haptics from '../../../../utils/haptics';

export default function GameCalendar({ 
  selectedDate, 
  onDateSelect, 
  currentBackground,
  completionData = {} // { 'YYYY-MM-DD': { completed: 5, total: 10 } }
}) {
  const { theme: contextTheme } = useBackground();
  const theme = contextTheme || {};
  const accentColor = currentBackground?.accentColor || '#00d9ff';
  const scrollViewRef = useRef(null);
  const screenWidth = Dimensions.get('window').width;
  
  // Detect light themes (Pastel Dreams and Minimal White)
  const isLightTheme = currentBackground?.id === 'pastel' || currentBackground?.id === 'minimalWhite';
  
  // Dynamic colors for light/dark themes
  const scrollViewBg = isLightTheme ? 'rgba(255, 255, 255, 0.95)' : '#000';
  const futureGrayColor = isLightTheme ? '#ccc' : '#444';
  const inactiveTextColor = isLightTheme ? '#888' : '#555';
  const tileBorderDefault = isLightTheme ? 'rgba(0, 0, 0, 0.1)' : '#1a1a1a';
  
  // Generate 15 days: past 7 + today + future 7
  const generateDates = () => {
    const dates = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    for (let i = -7; i <= 7; i++) {
      const date = new Date(today);
      date.setDate(today.getDate() + i);
      dates.push(date);
    }
    return dates;
  };

  const dates = generateDates();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Auto-scroll to selected date
  useEffect(() => {
    if (scrollViewRef.current && dates.length > 0) {
      // Find index of selected date
      const selectedIndex = dates.findIndex(
        date => date.toDateString() === selectedDate.toDateString()
      );
      
      if (selectedIndex !== -1) {
        // Calculate scroll position to center the selected date
        // All tiles are now 55px wide + 6px gap
        const tileWidth = 55;
        const gap = 6;
        
        let scrollX = selectedIndex * (tileWidth + gap);
        
        // Center the tile by subtracting half the viewport width and adding half the tile width
        // Use actual screen width minus padding (account for container padding)
        const viewportWidth = screenWidth - 32; // Screen width minus horizontal padding
        scrollX = scrollX - (viewportWidth / 2) + (tileWidth / 2) + 6; // +6 for padding
        
        // Scroll with a slight delay to ensure layout is complete
        setTimeout(() => {
          scrollViewRef.current?.scrollTo({ x: Math.max(0, scrollX), animated: true });
        }, 150);
      }
    }
  }, [selectedDate, dates.length]);

  const getDayData = (date) => {
    const dateStr = date.toISOString().split('T')[0];
    return completionData[dateStr] || { completed: 0, total: 0 };
  };

  const getCompletionPercentage = (date) => {
    const data = getDayData(date);
    if (data.total === 0) return 0;
    return Math.round((data.completed / data.total) * 100);
  };

  const renderDayTile = (date, index) => {
    const isToday = date.toDateString() === today.toDateString();
    const isSelected = date.toDateString() === selectedDate.toDateString();
    const isPast = date < today;
    const isFuture = date > today;
    const completion = getCompletionPercentage(date);
    const data = getDayData(date);
    
    // Color logic for completion
    let completionColor = '#333';
    
    if (isPast || isToday) {
      // For past days and today: red if incomplete (< 100%), bright blue glow if 100% complete
      if (completion === 100) {
        completionColor = '#00d4ff'; // Bright blue for 100% perfect days
      } else if (data.total > 0) {
        completionColor = '#ff3333'; // Red for any incomplete past day with routines
      } else {
        completionColor = '#ff3333'; // Red for days with no routines at all
      }
    } else if (isFuture) {
      completionColor = '#444'; // Gray for future days
    }

    if (isToday) {
      // TODAY - Slightly larger tile
      return (
        <TouchableOpacity
          key={index}
          style={[
            styles.todayTile,
            {
              borderColor: theme.calendarTodayBorder,
              backgroundColor: isSelected ? theme.calendarSelectedBg + '15' : theme.cardBg,
            }
          ]}
          onPress={() => {
            Haptics.selectionAsync();
            onDateSelect(date);
          }}
        >
          {/* Corner indicators */}
          <View style={[styles.cornerTL, { borderTopColor: theme.calendarTodayBorder, borderLeftColor: theme.calendarTodayBorder }]} />
          <View style={[styles.cornerBR, { borderBottomColor: theme.calendarTodayBorder, borderRightColor: theme.calendarTodayBorder }]} />
          
          <Text style={[styles.todayDate, { 
            color: isSelected ? (theme.calendarSelectedBg || '#ffc2d4') : (theme.calendarTodayBorder || theme.calendarTextColor),
            fontWeight: isSelected ? '900' : '700', // Make selected today bold
          }]}>
            {date.getDate()}
          </Text>
          
          <Text style={[styles.todayWeekday, { color: theme.calendarTodayBorder }]}>
            {date.toLocaleDateString('en-US', { weekday: 'short' })[0]}
          </Text>
        </TouchableOpacity>
      );
    }

    // Determine border color for past/future days
    let borderColor = tileBorderDefault; // Default - uses dynamic color for light/dark
    if (isSelected) {
      borderColor = theme.calendarSelectedBg;
    } else if ((isPast || isToday) && data.total > 0) {
      // For days with routines: bright blue for 100%, green for >= 50%, red for < 50%
      if (completion === 100) {
        borderColor = '#00d4ff'; // Bright blue border for 100% perfect days
      } else if (completion >= 50) {
        borderColor = '#00ff88'; // Green border for >= 50% completion
      } else {
        borderColor = '#ff4757'; // Red border for < 50% completion
      }
    } else if (isFuture) {
      borderColor = tileBorderDefault;
    }

    // PAST/FUTURE DAYS - Compact tiles
    return (
      <TouchableOpacity
        key={index}
        style={[
          styles.dayTile,
          {
            borderColor: borderColor,
            backgroundColor: isSelected ? theme.calendarSelectedBg + '10' : theme.cardBg,
          }
        ]}
        onPress={() => {
          Haptics.selectionAsync();
          onDateSelect(date);
        }}
      >
        <Text style={[styles.dayNumber, { 
          color: isSelected ? (theme.calendarSelectedBg || '#ffc2d4') : theme.calendarTextColor,
          opacity: isFuture ? 0.5 : (isPast && completion === 0 ? 0.4 : 0.9),
          fontWeight: isSelected ? '900' : '700', // Make selected date bold
        }]}>
          {date.getDate()}
        </Text>
        
        <Text style={[styles.dayWeekday, { 
          color: isSelected ? (theme.calendarSelectedBg || '#ffc2d4') : (isFuture ? inactiveTextColor : theme.textSecondary),
          fontWeight: isSelected ? '700' : '500', // Make selected weekday bold
        }]}>
          {date.toLocaleDateString('en-US', { weekday: 'short' })[0]}
        </Text>

      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      {/* Compact Header */}
      <View style={styles.headerRow}>
        <Text style={[styles.dateText, { color: theme.calendarTodayBorder || theme.calendarSelectedBg || accentColor }]}>
          {selectedDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
        </Text>
        
        {selectedDate.toDateString() !== today.toDateString() && (
          <TouchableOpacity 
            style={[styles.todayButton, { borderColor: (theme.calendarTodayBorder || accentColor) + '60' }]}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              onDateSelect(today);
            }}
          >
            <Text style={[styles.todayButtonText, { color: theme.calendarTodayBorder || theme.calendarSelectedBg || accentColor }]}>
              TODAY
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Compact Timeline */}
      <ScrollView 
        ref={scrollViewRef}
        horizontal 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        style={[styles.scrollView, {
          borderColor: accentColor + '20',
          backgroundColor: scrollViewBg,
        }]}
      >
        {dates.map((date, index) => renderDayTile(date, index))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  dateText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  todayButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderRadius: 4,
  },
  todayButtonText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  scrollView: {
    borderRadius: 8,
    borderWidth: 1,
    // backgroundColor set dynamically via inline style
  },
  scrollContent: {
    paddingHorizontal: 6,
    paddingVertical: 8,
    gap: 6,
    flexDirection: 'row',
  },
  
  // TODAY TILE - Same size as other tiles
  todayTile: {
    width: 55,
    height: 60,
    borderRadius: 6,
    borderWidth: 2,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cornerTL: {
    position: 'absolute',
    top: -1,
    left: -1,
    width: 10,
    height: 10,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderTopLeftRadius: 6,
  },
  cornerBR: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 10,
    height: 10,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderBottomRightRadius: 6,
  },
  todayDate: {
    fontSize: 20,
    fontWeight: '900',
    fontFamily: 'Orbitron_700Bold',
    lineHeight: 22,
    marginBottom: 2,
  },
  todayWeekday: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  
  // PAST DAY TILES - Square with better spacing
  dayTile: {
    width: 55,
    height: 60,
    borderRadius: 6,
    borderWidth: 1,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  dayNumber: {
    fontSize: 20,
    fontWeight: '900',
    fontFamily: 'Orbitron_700Bold',
    lineHeight: 22,
    marginBottom: 2,
  },
  dayWeekday: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
});
