import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Video } from 'expo-av';
import { supabase } from '../components/Superbase/supabaseClient';

const MoneyCashInScreen = ({ route }) => {
  const navigation = useNavigation();
  const [videoUrl, setVideoUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const videoRef = useRef(null);
  
  // Get amount spent and remaining from route params
  const { amountSpent = 0, remainingBalance = 0 } = route.params || {};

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
        console.error('❌ [MoneyCashIn] Supabase error:', error);
      }
      
      if (data?.publicUrl) {
        setVideoUrl(data.publicUrl);
      } else {
      }
    } catch (error) {
      console.error('❌ [MoneyCashIn] Error loading video:', error);
    } finally {
      setLoading(false);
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
          onError={(error) => console.error('❌ [MoneyCashIn] Video failed to load:', error)}
        />
      ) : (
        <View style={styles.placeholderBackground} />
      )}
      
      {/* Semi-transparent overlay at bottom only for text readability */}
      <View style={styles.bottomOverlay} />
      
      {/* Compact content at bottom */}
      <View style={styles.contentContainer}>
        <Text style={styles.title}>CASH IN! 💰</Text>
        <Text style={styles.subtitle}>You spent: <Text style={styles.amountText}>${amountSpent.toFixed(2)}</Text></Text>
        <Text style={styles.remainingText}>Remaining: ${remainingBalance.toFixed(2)}</Text>
        
        <TouchableOpacity 
          style={styles.button} 
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.buttonText}>CONTINUE</Text>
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
    color: '#66dd00',
    marginBottom: 8,
    textAlign: 'center',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 2,
    textShadowColor: '#66dd00',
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
  amountText: {
    fontSize: 36,
    fontWeight: '900',
    color: '#66dd00',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 2,
    textShadowColor: '#66dd00',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
  },
  remainingText: {
    fontSize: 14,
    color: '#fff',
    marginTop: 8,
    marginBottom: 12,
    textAlign: 'center',
    fontFamily: 'Orbitron_700Bold',
    opacity: 0.8,
  },
  button: {
    backgroundColor: '#66dd00',
    paddingHorizontal: 40,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 10,
    shadowColor: '#66dd00',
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

export default MoneyCashInScreen;
