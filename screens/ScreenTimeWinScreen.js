import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Video } from 'expo-av';
import { supabase } from '../components/Superbase/supabaseClient';
import { useScreenTime } from '../components/Screens/ScreenTime/ScreenTimeContext';

const ScreenTimeWinScreen = ({ route }) => {
  const navigation = useNavigation();
  const [videoUrl, setVideoUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const videoRef = useRef(null);
  const { startSession } = useScreenTime();
  
  // Get minutes from route params
  const { minutes = 0 } = route.params || {};

  useEffect(() => {
    loadVideo();
  }, []);

  const loadVideo = async () => {
    try {
      
      // Array of celebration video filenames in your Supabase storage
      const videos = ['celebration-1.mp4', 'celebration-2.mp4'];
      
      // Randomly select one of the videos
      const selectedVideo = videos[Math.floor(Math.random() * videos.length)];
      
      // Get the public URL from Supabase Storage
      const { data, error } = supabase.storage
        .from('CreatureGifs')
        .getPublicUrl(selectedVideo);
      
      if (error) {
        console.error('❌ [ScreenTimeWin] Supabase error:', error);
      }
      
      if (data?.publicUrl) {
        setVideoUrl(data.publicUrl);
      } else {
      }
    } catch (error) {
      console.error('❌ [ScreenTimeWin] Error loading video:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStartEnjoying = async () => {
    setStarting(true);
    try {
      // Now actually start the session
      const result = await startSession(minutes);
      if (result.success) {
        // Navigate back to the screen time screen which will show active session
        navigation.goBack();
      } else {
        Alert.alert('Error', result.error || 'Failed to start session');
        navigation.goBack();
      }
    } catch (error) {
      console.error('Error starting session:', error);
      Alert.alert('Error', 'Failed to start session');
      navigation.goBack();
    } finally {
      setStarting(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Video Background from Supabase */}
      {videoUrl ? (
        <Video
          ref={videoRef}
          source={{ uri: videoUrl }}
          style={styles.videoBackground}
          resizeMode="cover"
          shouldPlay
          isLooping
          isMuted
          onError={(error) => console.error('❌ [ScreenTimeWin] Video failed to load:', error)}
        />
      ) : (
        <View style={styles.placeholderBackground} />
      )}
      
      {/* Semi-transparent overlay at bottom only for text readability */}
      <View style={styles.bottomOverlay} />
      
      {/* Compact content at bottom */}
      <View style={styles.contentContainer}>
        <Text style={styles.title}>SESSION STARTED!</Text>
        <Text style={styles.subtitle}>You've unlocked: <Text style={styles.minutesText}>{minutes}</Text> MINUTES</Text>
        
        <TouchableOpacity 
          style={styles.button} 
          onPress={handleStartEnjoying}
          disabled={starting}
        >
          <Text style={styles.buttonText}>
            {starting ? 'STARTING...' : 'START ENJOYING'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  videoBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    zIndex: 1,
  },
  placeholderBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    backgroundColor: '#1a1a2e',
    zIndex: 1,
  },
  bottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: '100%',
    height: '35%', // Only cover bottom portion for text readability
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    zIndex: 2,
  },
  contentContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 3,
    padding: 20,
    paddingBottom: 60,
  },
  title: {
    fontSize: 32,
    fontWeight: '900',
    color: '#00ff88',
    marginBottom: 8,
    textAlign: 'center',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 2,
    textShadowColor: '#00ff88',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 15,
  },
  subtitle: {
    fontSize: 16,
    color: '#fff',
    marginBottom: 6,
    textAlign: 'center',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  minutesText: {
    fontSize: 36,
    fontWeight: '900',
    color: '#00d9ff',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 2,
    textShadowColor: '#00d9ff',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
  },
  button: {
    backgroundColor: '#00ff88',
    paddingHorizontal: 40,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 10,
    shadowColor: '#00ff88',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 20,
    elevation: 10,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#000',
    textAlign: 'center',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 2,
  },
});

export default ScreenTimeWinScreen;
