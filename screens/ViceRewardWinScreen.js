import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Video } from 'expo-av';
import { supabase } from '../components/Superbase/supabaseClient';

const ViceRewardWinScreen = ({ route }) => {
  const navigation = useNavigation();
  const [videoUrl, setVideoUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const videoRef = useRef(null);
  // const { viceName } = route.params; // Example of getting params

  useEffect(() => {
    loadVideo();
  }, []);

  const loadVideo = async () => {
    try {
      
      // Array of video filenames in your Supabase storage
      // You'll need to upload MP4 versions of your GIFs
      const videos = ['celebration-1.mp4', 'celebration-2.mp4'];
      
      // Randomly select one of the two videos
      const selectedVideo = videos[Math.floor(Math.random() * videos.length)];
      
      // Get the public URL from Supabase Storage
      const { data, error } = supabase.storage
        .from('CreatureGifs') // Same bucket, just with MP4 files
        .getPublicUrl(selectedVideo);
      
      if (error) {
        console.error('❌ Supabase error:', error);
      }
      
      if (data?.publicUrl) {
        setVideoUrl(data.publicUrl);
      } else {
      }
    } catch (error) {
      console.error('❌ Error loading video:', error);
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
          onError={(error) => console.error('❌ Video failed to load:', error)}
        />
      ) : (
        <View style={styles.placeholderBackground} />
      )}
      
      {/* Semi-transparent overlay to make text more readable */}
      <View style={styles.overlay} />
      
      {/* Content on top of video */}
      <View style={styles.contentContainer}>
        <Text style={styles.title}>Congratulations!</Text>
        <Text style={styles.subtitle}>You've earned your vice reward:</Text>
        <Text style={styles.viceName}>{"Smoke Weed"}</Text> 
        
        <TouchableOpacity style={styles.button} onPress={() => navigation.goBack()}>
          <Text style={styles.buttonText}>Continue</Text>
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
    backgroundColor: '#1a1a1a',
    zIndex: 1,
  },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(0, 0, 0, 0.2)', // Light overlay so video shows through
    zIndex: 2,
  },
  contentContainer: {
    flex: 1,
    justifyContent: 'flex-end', // Move content to bottom
    alignItems: 'center',
    paddingBottom: 80, // Space from bottom
    zIndex: 10,
  },
  title: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 10,
    textShadowColor: 'rgba(0, 0, 0, 0.9)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  subtitle: {
    fontSize: 18,
    color: '#fff',
    marginBottom: 20,
    textShadowColor: 'rgba(0, 0, 0, 0.9)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  viceName: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#f0f',
    marginBottom: 30,
    textShadowColor: 'rgba(0, 0, 0, 0.9)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 10,
  },
  button: {
    backgroundColor: '#f0f',
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 25,
    shadowColor: '#f0f',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 20,
    elevation: 10,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
  },
});

export default ViceRewardWinScreen;
