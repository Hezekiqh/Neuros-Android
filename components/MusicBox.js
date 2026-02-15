import React, { useState } from 'react';
import { 
  View, 
  Text, 
  TouchableOpacity, 
  StyleSheet, 
  Animated 
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { useAudio } from './AudioContext';

const MusicBox = ({ currentBackground }) => {
  const { isPaused, isPlaying, togglePause } = useAudio();
  const [isExpanded, setIsExpanded] = useState(false);
  const accentColor = currentBackground?.accentColor || '#00d9ff';

  const toggleExpand = () => {
    setIsExpanded(!isExpanded);
  };

  return (
    <View style={[styles.container, { borderColor: accentColor }]}>
      {/* Header - Always Visible */}
      <TouchableOpacity 
        style={styles.header}
        onPress={toggleExpand}
        activeOpacity={0.8}
      >
        <View style={styles.headerLeft}>
          <FontAwesome5 
            name="music" 
            size={18} 
            color={accentColor} 
            solid 
          />
          <Text style={[styles.headerText, { color: accentColor }]}>
            MUSIC
          </Text>
        </View>
        
        <View style={styles.headerRight}>
          {/* Status Indicator */}
          <View style={styles.statusContainer}>
            <View 
              style={[
                styles.statusDot, 
                { 
                  backgroundColor: isPaused ? '#ff3333' : (isPlaying ? '#00ff00' : '#666')
                }
              ]} 
            />
            <Text style={[styles.statusText, { color: accentColor }]}>
              {isPaused ? 'PAUSED' : (isPlaying ? 'PLAYING' : 'STOPPED')}
            </Text>
          </View>
          
          {/* Dropdown Arrow */}
          <FontAwesome5 
            name={isExpanded ? 'chevron-up' : 'chevron-down'} 
            size={14} 
            color={accentColor} 
            style={{ marginLeft: 8 }}
          />
        </View>
      </TouchableOpacity>

      {/* Expanded Content */}
      {isExpanded && (
        <View style={styles.expandedContent}>
          <View style={[styles.divider, { backgroundColor: accentColor + '30' }]} />
          
          {/* Currently Playing */}
          <View style={styles.nowPlaying}>
            <Text style={[styles.nowPlayingLabel, { color: accentColor + '80' }]}>
              NOW PLAYING
            </Text>
            <Text style={[styles.trackName, { color: accentColor }]}>
              I Will Wait For You
            </Text>
            <Text style={[styles.artistName, { color: accentColor + '60' }]}>
              BlueSky
            </Text>
          </View>

          {/* Control Button */}
          <TouchableOpacity
            style={[
              styles.controlButton,
              { 
                backgroundColor: isPaused ? (accentColor + '20') : '#ff333320',
                borderColor: isPaused ? accentColor : '#ff3333'
              }
            ]}
            onPress={togglePause}
            activeOpacity={0.7}
          >
            <FontAwesome5 
              name={isPaused ? 'play' : 'pause'} 
              size={20} 
              color={isPaused ? accentColor : '#ff3333'} 
              solid 
            />
            <Text 
              style={[
                styles.controlButtonText, 
                { color: isPaused ? accentColor : '#ff3333' }
              ]}
            >
              {isPaused ? 'RESUME MUSIC' : 'PAUSE FOREVER'}
            </Text>
          </TouchableOpacity>

          {/* Info Text */}
          <Text style={[styles.infoText, { color: accentColor + '60' }]}>
            {isPaused 
              ? 'Music will remain paused until you resume it, even after closing the app.'
              : 'Pausing will stop the music across all sessions until you manually resume.'
            }
          </Text>
        </View>
      )}

      {/* Glow Effect */}
      <View 
        style={[
          styles.glow, 
          { backgroundColor: accentColor, opacity: isExpanded ? 0.15 : 0.05 }
        ]} 
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#000000E6',
    borderRadius: 16,
    borderWidth: 2,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  glow: {
    position: 'absolute',
    top: -20,
    left: -20,
    right: -20,
    bottom: -20,
    borderRadius: 30,
    zIndex: -1,
    shadowRadius: 20,
    shadowOpacity: 0.8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerText: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  expandedContent: {
    paddingHorizontal: 14,
    paddingBottom: 16,
  },
  divider: {
    height: 1,
    marginBottom: 14,
  },
  nowPlaying: {
    marginBottom: 16,
  },
  nowPlayingLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 6,
  },
  trackName: {
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 4,
  },
  artistName: {
    fontSize: 13,
    fontWeight: '600',
  },
  controlButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 2,
    marginBottom: 12,
  },
  controlButtonText: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
  infoText: {
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 16,
    textAlign: 'center',
    fontStyle: 'italic',
  },
});

export default MusicBox;
